/**
 * PCM-LXIV: Post-Market Monitoring Receipt (PMR)
 * ────────────────────────────────────────────────────────────────────────────
 * EU Art. 72 requires post-market surveillance for high-risk AI systems —
 * ongoing monitoring of real-world performance against declared thresholds.
 * NIST MEASURE 2.7 requires documented ongoing AI system monitoring. Both are
 * undermined by mutable monitoring records: a "fail" verdict can be suppressed,
 * the threshold can be quietly raised after a near-miss so the next check passes,
 * and the metric name can be substituted after a bad result.
 *
 * PMR seals post-market monitoring check results (metricName, measuredValue,
 * threshold, verdict, monitoredBy) into a CRTA chain at the moment of each
 * monitoring check. Suppressed failures produce a chain gap. Threshold creep
 * (threshold value changes between checks) is visible in adjacent chain entries.
 * Metric substitution (metricName changes) produces a divergent tag.
 *
 * Chain construction:
 *   PMR-n = HMAC(key,
 *     modelId ∥ metricName ∥ measuredValue ∥ threshold ∥ verdict ∥
 *     monitoredBy ∥ issuedAt ∥ prevPmrTag)
 *
 * HONESTY BOUNDARY:
 *   - PMR records DECLARED monitoring results at the time of each check. It
 *     does not independently re-measure the metric — the caller provides values.
 *   - measuredValue and threshold are strings for flexibility (handle any
 *     numeric precision without floating-point normalization issues).
 *   - verdict options: "pass" (measured ≥ threshold), "fail" (measured < threshold),
 *     "warn" (within a declared warning band above threshold).
 *   - Dormant-until-keyed.
 *
 * Invention family: AI post-market governance (PCM-LXIV, GP-NP-84).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  postMarketMonitoringReceiptsTable,
  type PostMarketMonitoringReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_PMR_TAG = "0".repeat(64) as string;
const PMR_LOCK_KEY = 0x504d5220n; // "PMR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function pmrHmac(
  key: Buffer,
  payload: {
    modelId: string;
    metricName: string;
    measuredValue: string;
    threshold: string;
    verdict: string;
    monitoredBy: string;
    issuedAt: string;
    prevPmrTag: string;
  },
): string {
  const msg = [
    payload.modelId,
    payload.metricName,
    payload.measuredValue,
    payload.threshold,
    payload.verdict,
    payload.monitoredBy,
    payload.issuedAt,
    payload.prevPmrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export type MonitoringVerdict = "pass" | "fail" | "warn";

export async function recordMonitoringCheck(input: {
  modelId: string;
  metricName: string;
  measuredValue: string;
  threshold: string;
  verdict: MonitoringVerdict;
  monitoredBy: string;
}): Promise<PostMarketMonitoringReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${PMR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(postMarketMonitoringReceiptsTable)
      .orderBy(desc(postMarketMonitoringReceiptsTable.pmrSerial))
      .limit(1);

    const prevPmrTag = prev[0]?.pmrTag ?? GENESIS_PMR_TAG;
    const nextSerial = (prev[0]?.pmrSerial ?? 0) + 1;

    const pmrTag = key
      ? pmrHmac(key, { ...input, issuedAt, prevPmrTag })
      : null;

    const [row] = await tx
      .insert(postMarketMonitoringReceiptsTable)
      .values({
        pmrSerial: nextSerial,
        ...input,
        pmrTag,
        prevPmrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getPmrChain(limit = 50): Promise<PostMarketMonitoringReceipt[]> {
  return db
    .select()
    .from(postMarketMonitoringReceiptsTable)
    .orderBy(desc(postMarketMonitoringReceiptsTable.pmrSerial))
    .limit(limit);
}
