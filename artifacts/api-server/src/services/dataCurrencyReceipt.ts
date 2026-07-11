/**
 * PCM-LXIII: Data Currency Receipt (DCR)
 * ────────────────────────────────────────────────────────────────────────────
 * EU Art. 10 requires AI training data to be "relevant, sufficiently representative
 * and to the best extent possible, free of errors and complete." Data staleness
 * is a key dimension of this — a model trained on 3-year-old data deployed into
 * a rapidly changing domain (fraud, medical, financial markets) may be dangerously
 * out-of-distribution. Current practice: a mutable database row saying "dataset
 * vintage: 2023-01". That row can be altered after the fact, and the staleness
 * threshold can be quietly raised to retroactively justify a deployment.
 *
 * DCR seals the data freshness assessment (datasetVintage, stalenessThresholdDays,
 * dataAgeAtDeploymentDays, verdict, approvedBy) at the moment of deployment
 * authorization into a CRTA chain. Staleness threshold creep (threshold raised
 * after a near-miss), vintage falsification (data is older than declared), and
 * suppressed "stale-blocked" verdicts are all chain-detectable.
 *
 * Chain construction:
 *   DCR-n = HMAC(key,
 *     modelId ∥ datasetVintage ∥ stalenessThresholdDays ∥
 *     dataAgeAtDeploymentDays ∥ verdict ∥ approvedBy ∥ issuedAt ∥ prevDcrTag)
 *
 * HONESTY BOUNDARY:
 *   - DCR records DECLARED data currency at deployment authorization. It does
 *     not independently verify the dataset vintage — the caller computes it.
 *   - dataAgeAtDeploymentDays must be computed from datasetVintage and the
 *     deployment timestamp by the caller. DCR binds what was declared.
 *   - verdict options: "fresh" (within threshold), "stale-approved" (exceeded
 *     threshold but approved with documented justification), "stale-blocked"
 *     (exceeded threshold, deployment blocked).
 *   - Dormant-until-keyed.
 *
 * Invention family: AI data quality governance (PCM-LXIII, GP-NP-83).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  dataCurrencyReceiptsTable,
  type DataCurrencyReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_DCR_TAG = "0".repeat(64) as string;
const DCR_LOCK_KEY = 0x44435220n; // "DCR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function dcrHmac(
  key: Buffer,
  payload: {
    modelId: string;
    datasetVintage: string;
    stalenessThresholdDays: number;
    dataAgeAtDeploymentDays: number;
    verdict: string;
    approvedBy: string;
    issuedAt: string;
    prevDcrTag: string;
  },
): string {
  const msg = [
    payload.modelId,
    payload.datasetVintage,
    String(payload.stalenessThresholdDays),
    String(payload.dataAgeAtDeploymentDays),
    payload.verdict,
    payload.approvedBy,
    payload.issuedAt,
    payload.prevDcrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export type DataCurrencyVerdict = "fresh" | "stale-approved" | "stale-blocked";

export async function recordDataCurrency(input: {
  modelId: string;
  datasetVintage: string;
  stalenessThresholdDays: number;
  dataAgeAtDeploymentDays: number;
  verdict: DataCurrencyVerdict;
  approvedBy: string;
}): Promise<DataCurrencyReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${DCR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(dataCurrencyReceiptsTable)
      .orderBy(desc(dataCurrencyReceiptsTable.dcrSerial))
      .limit(1);

    const prevDcrTag = prev[0]?.dcrTag ?? GENESIS_DCR_TAG;
    const nextSerial = (prev[0]?.dcrSerial ?? 0) + 1;

    const dcrTag = key
      ? dcrHmac(key, { ...input, issuedAt, prevDcrTag })
      : null;

    const [row] = await tx
      .insert(dataCurrencyReceiptsTable)
      .values({
        dcrSerial: nextSerial,
        ...input,
        dcrTag,
        prevDcrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getDcrChain(limit = 50): Promise<DataCurrencyReceipt[]> {
  return db
    .select()
    .from(dataCurrencyReceiptsTable)
    .orderBy(desc(dataCurrencyReceiptsTable.dcrSerial))
    .limit(limit);
}
