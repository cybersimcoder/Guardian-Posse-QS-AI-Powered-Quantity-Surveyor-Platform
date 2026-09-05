/**
 * PCM-LVIII: Training Configuration Receipt (TCR)
 * ────────────────────────────────────────────────────────────────────────────
 * When an AI model is certified for production, the certifier evaluates it
 * based on a declared training configuration. But the training config — the
 * dataset used, the hyperparameters applied, the framework version, the compute
 * budget — is currently recorded only in mutable internal systems. There is
 * nothing preventing the declared training config from being retroactively
 * altered to make a non-compliant training run look compliant.
 *
 * TCR seals the full training configuration (datasetHash, hyperparamsHash,
 * frameworkId, computeBudget, certifiedBy) at the moment of certification into
 * a CRTA chain. Any discrepancy between the sealed config and the actual
 * training run (different dataset, altered hyperparams, different framework)
 * causes the chain to diverge.
 *
 * Chain construction:
 *   TCR-n = HMAC(key,
 *     modelId ∥ datasetHash ∥ hyperparamsHash ∥ frameworkId ∥
 *     computeBudget ∥ certifiedBy ∥ issuedAt ∥ prevTcrTag)
 *
 * HONESTY BOUNDARY:
 *   - TCR records DECLARED training config at certification. It does not
 *     re-run the training or verify the dataset independently.
 *   - datasetHash and hyperparamsHash must be sha256 of their respective
 *     manifests/configs, computed by the caller before submission.
 *   - Dormant-until-keyed.
 *
 * Invention family: AI training governance (PCM-LVIII, GP-NP-78).
 */

import { createHmac } from "node:crypto";
import { pool } from "@workspace/db";
import {
  type TrainingConfigReceipt,
} from "@workspace/db/schema";

export const GENESIS_TCR_TAG = "0".repeat(64) as string;
export const TCR_LOCK_KEY = 0x54435220n; // "TCR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function tcrHmac(
  key: Buffer,
  payload: {
    modelId: string;
    datasetHash: string;
    hyperparamsHash: string;
    frameworkId: string;
    computeBudget: string;
    certifiedBy: string;
    issuedAt: string;
    prevTcrTag: string;
  },
): string {
  const msg = [
    payload.modelId,
    payload.datasetHash,
    payload.hyperparamsHash,
    payload.frameworkId,
    payload.computeBudget,
    payload.certifiedBy,
    payload.issuedAt,
    payload.prevTcrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export type TrainingCertificationInput = {
  modelId: string;
  datasetHash: string;
  hyperparamsHash: string;
  frameworkId: string;
  computeBudget: string;
  certifiedBy: string;
};
export type TrainingCertificationTransaction = {
  query(text: string, values?: unknown[]): Promise<{ rows: any[] }>;
};

const TCR_COLUMNS = `id,tcr_serial AS "tcrSerial",model_id AS "modelId",dataset_hash AS "datasetHash",
  hyperparams_hash AS "hyperparamsHash",framework_id AS "frameworkId",compute_budget AS "computeBudget",
  certified_by AS "certifiedBy",tcr_tag AS "tcrTag",prev_tcr_tag AS "prevTcrTag",keyed,
  issued_at AS "issuedAt",created_at AS "createdAt"`;

/**
 * Issues/reuses a TCR inside the caller's PostgreSQL transaction. The caller
 * owns BEGIN/COMMIT/ROLLBACK, allowing a governed job and its receipt to cross
 * the durability boundary atomically.
 */
export async function recordTrainingCertificationInTransaction(
  client: TrainingCertificationTransaction,
  input: TrainingCertificationInput,
): Promise<TrainingConfigReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  await client.query("SELECT pg_advisory_xact_lock($1)", [TCR_LOCK_KEY.toString()]);
  const existing = await client.query(`SELECT ${TCR_COLUMNS} FROM training_config_receipts
    WHERE model_id=$1 AND dataset_hash=$2 AND hyperparams_hash=$3 AND framework_id=$4
      AND compute_budget=$5 AND certified_by=$6 LIMIT 1`,
  [input.modelId, input.datasetHash, input.hyperparamsHash, input.frameworkId, input.computeBudget, input.certifiedBy]);
  if (existing.rows[0]) return existing.rows[0] as TrainingConfigReceipt;
  const previous = await client.query(`SELECT tcr_serial AS "tcrSerial",tcr_tag AS "tcrTag"
    FROM training_config_receipts ORDER BY tcr_serial DESC LIMIT 1`);
  const prevTcrTag = previous.rows[0]?.tcrTag ?? GENESIS_TCR_TAG;
  const nextSerial = Number(previous.rows[0]?.tcrSerial ?? 0) + 1;
  const tcrTag = key ? tcrHmac(key, { ...input, issuedAt, prevTcrTag }) : null;
  const inserted = await client.query(`INSERT INTO training_config_receipts
    (tcr_serial,model_id,dataset_hash,hyperparams_hash,framework_id,compute_budget,certified_by,tcr_tag,prev_tcr_tag,keyed,issued_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING ${TCR_COLUMNS}`,
  [nextSerial, input.modelId, input.datasetHash, input.hyperparamsHash, input.frameworkId,
    input.computeBudget, input.certifiedBy, tcrTag, prevTcrTag, !!key, issuedAt]);
  return inserted.rows[0] as TrainingConfigReceipt ?? null;
}

/** Standalone API behavior: own a transaction around the same atomic issuer. */
export async function recordTrainingCertification(input: TrainingCertificationInput): Promise<TrainingConfigReceipt | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const receipt = await recordTrainingCertificationInTransaction(client, input);
    await client.query("COMMIT");
    return receipt;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getTcrChain(limit = 50): Promise<TrainingConfigReceipt[]> {
  const result = await pool.query(`SELECT ${TCR_COLUMNS} FROM training_config_receipts ORDER BY tcr_serial DESC LIMIT $1`, [limit]);
  return result.rows as TrainingConfigReceipt[];
}
