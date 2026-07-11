/**
 * PCM-LIX: Bias Assessment Receipt (BAR)
 * ────────────────────────────────────────────────────────────────────────────
 * EU Art. 10 requires non-discriminatory AI training data; NIST MEASURE 2.5
 * requires documented bias and fairness evaluation. Both are frequently
 * satisfied with a narrative claim — "our model passes fairness thresholds" —
 * backed only by a mutable database row. Demographic parity deltas can be
 * retroactively adjusted, unfavorable equalized-odds results can be omitted,
 * and the evaluation dataset can be swapped for a more favorable one.
 *
 * BAR seals bias evaluation results (demographicParityDelta, equalizedOddsDelta,
 * evalDatasetHash, metricsHash, assessedBy) into a CRTA chain at the moment
 * results are submitted. Score inflation and selective metric omission both
 * produce a divergent chain — "our certified bias metrics are what we measured"
 * is now tamper-evident.
 *
 * Chain construction:
 *   BAR-n = HMAC(key,
 *     modelId ∥ evalDatasetHash ∥ demographicParityDelta ∥ equalizedOddsDelta ∥
 *     metricsHash ∥ assessedBy ∥ issuedAt ∥ prevBarTag)
 *
 * HONESTY BOUNDARY:
 *   - BAR proves that the DECLARED metrics were submitted by the named assessor
 *     at the declared time. It does not re-run the bias evaluation.
 *   - metricsHash must be sha256(JSON.stringify(fullMetricsObject)) computed
 *     by the caller. BAR binds the hash; selective metric reporting changes
 *     the hash.
 *   - Dormant-until-keyed.
 *
 * Invention family: AI fairness governance (PCM-LIX, GP-NP-79).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  biasAssessmentReceiptsTable,
  type BiasAssessmentReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_BAR_TAG = "0".repeat(64) as string;
const BAR_LOCK_KEY = 0x42415220n; // "BAR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function barHmac(
  key: Buffer,
  payload: {
    modelId: string;
    evalDatasetHash: string;
    demographicParityDelta: string;
    equalizedOddsDelta: string;
    metricsHash: string;
    assessedBy: string;
    issuedAt: string;
    prevBarTag: string;
  },
): string {
  const msg = [
    payload.modelId,
    payload.evalDatasetHash,
    payload.demographicParityDelta,
    payload.equalizedOddsDelta,
    payload.metricsHash,
    payload.assessedBy,
    payload.issuedAt,
    payload.prevBarTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordBiasAssessment(input: {
  modelId: string;
  evalDatasetHash: string;
  demographicParityDelta: string;
  equalizedOddsDelta: string;
  metricsHash: string;
  assessedBy: string;
}): Promise<BiasAssessmentReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${BAR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(biasAssessmentReceiptsTable)
      .orderBy(desc(biasAssessmentReceiptsTable.barSerial))
      .limit(1);

    const prevBarTag = prev[0]?.barTag ?? GENESIS_BAR_TAG;
    const nextSerial = (prev[0]?.barSerial ?? 0) + 1;

    const barTag = key
      ? barHmac(key, { ...input, issuedAt, prevBarTag })
      : null;

    const [row] = await tx
      .insert(biasAssessmentReceiptsTable)
      .values({
        barSerial: nextSerial,
        ...input,
        barTag,
        prevBarTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getBarChain(limit = 50): Promise<BiasAssessmentReceipt[]> {
  return db
    .select()
    .from(biasAssessmentReceiptsTable)
    .orderBy(desc(biasAssessmentReceiptsTable.barSerial))
    .limit(limit);
}
