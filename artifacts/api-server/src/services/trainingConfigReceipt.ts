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
import { db } from "@workspace/db";
import {
  trainingConfigReceiptsTable,
  type TrainingConfigReceipt,
} from "@workspace/db/schema";
import { and, desc, eq, sql } from "drizzle-orm";

export const GENESIS_TCR_TAG = "0".repeat(64) as string;
const TCR_LOCK_KEY = 0x54435220n; // "TCR " in hex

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

export async function recordTrainingCertification(input: {
  modelId: string;
  datasetHash: string;
  hyperparamsHash: string;
  frameworkId: string;
  computeBudget: string;
  certifiedBy: string;
}): Promise<TrainingConfigReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${TCR_LOCK_KEY})`);
    // A request retry is the same certification identity, not a new training
    // run. The advisory lock makes this lookup/insert race-safe.
    const existing = await tx.select().from(trainingConfigReceiptsTable).where(and(
      eq(trainingConfigReceiptsTable.modelId, input.modelId),
      eq(trainingConfigReceiptsTable.datasetHash, input.datasetHash),
      eq(trainingConfigReceiptsTable.hyperparamsHash, input.hyperparamsHash),
      eq(trainingConfigReceiptsTable.frameworkId, input.frameworkId),
      eq(trainingConfigReceiptsTable.computeBudget, input.computeBudget),
      eq(trainingConfigReceiptsTable.certifiedBy, input.certifiedBy),
    )).limit(1);
    if (existing[0]) return existing[0];

    const prev = await tx
      .select()
      .from(trainingConfigReceiptsTable)
      .orderBy(desc(trainingConfigReceiptsTable.tcrSerial))
      .limit(1);

    const prevTcrTag = prev[0]?.tcrTag ?? GENESIS_TCR_TAG;
    const nextSerial = (prev[0]?.tcrSerial ?? 0) + 1;

    const tcrTag = key
      ? tcrHmac(key, { ...input, issuedAt, prevTcrTag })
      : null;

    const [row] = await tx
      .insert(trainingConfigReceiptsTable)
      .values({
        tcrSerial: nextSerial,
        ...input,
        tcrTag,
        prevTcrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getTcrChain(limit = 50): Promise<TrainingConfigReceipt[]> {
  return db
    .select()
    .from(trainingConfigReceiptsTable)
    .orderBy(desc(trainingConfigReceiptsTable.tcrSerial))
    .limit(limit);
}
