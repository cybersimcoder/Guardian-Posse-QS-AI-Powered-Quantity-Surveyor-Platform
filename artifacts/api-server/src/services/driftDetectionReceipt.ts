/**
 * PCM-XLVI: Drift Detection Receipt (DDR)
 * ────────────────────────────────────────────────────────────────────────────
 * Distribution drift is the silent enemy of deployed AI — the model's inputs
 * shift over time, but since the model still returns outputs, nobody notices.
 * Currently, even if drift is detected externally, there is no record in the
 * compliance chain that proves it was detected, when, and what happened next.
 *
 * This module records each drift measurement (KL divergence, PSI, JS divergence)
 * as a CRTA-chained receipt. When alertRequired=true, the DDR flags the chain
 * so that the next MRR (Monitoring Review Receipt) must explicitly acknowledge
 * the alert before clearing — proving the drift was seen, not silently discarded.
 *
 * HONESTY BOUNDARY:
 *   - DDR records WHATEVER score is passed in. It does not compute drift itself.
 *     The score can come from an external monitoring system (e.g. Evidently,
 *     Whylogs, or a custom probe). The receipt is a cryptographic seal, not a
 *     measurement claim.
 *   - alertRequired is computed by the caller (score > threshold) — DDR binds
 *     that determination into the chain, not re-derives it.
 *   - Dormant-until-keyed.
 *
 * Invention family: AI monitoring evidence bridge (PCM-XLVI, GP-NP-66).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  driftDetectionReceiptsTable,
  type DriftDetectionReceipt,
} from "@workspace/db/schema";
import { desc, eq, sql } from "drizzle-orm";

export const GENESIS_DDR_TAG = "0".repeat(64) as string;
const DDR_LOCK_KEY = 0x44445220n; // "DDR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function ddrHmac(
  key: Buffer,
  payload: {
    measurementType: string;
    score: string;
    threshold: string;
    alertRequired: boolean;
    issuedAt: string;
    prevDdrTag: string;
  },
): string {
  const msg = [
    payload.measurementType,
    payload.score,
    payload.threshold,
    String(payload.alertRequired),
    payload.issuedAt,
    payload.prevDdrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordDriftMeasurement(input: {
  measurementType: "kl_divergence" | "psi" | "js_divergence";
  score: string;
  threshold: string;
}): Promise<DriftDetectionReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const alertRequired = parseFloat(input.score) > parseFloat(input.threshold);

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${DDR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(driftDetectionReceiptsTable)
      .orderBy(desc(driftDetectionReceiptsTable.ddrSerial))
      .limit(1);

    const prevDdrTag = prev[0]?.ddrTag ?? GENESIS_DDR_TAG;
    const nextSerial = (prev[0]?.ddrSerial ?? 0) + 1;

    const ddrTag = key
      ? ddrHmac(key, {
          measurementType: input.measurementType,
          score: input.score,
          threshold: input.threshold,
          alertRequired,
          issuedAt,
          prevDdrTag,
        })
      : null;

    const [row] = await tx
      .insert(driftDetectionReceiptsTable)
      .values({
        ddrSerial: nextSerial,
        measurementType: input.measurementType,
        score: input.score,
        threshold: input.threshold,
        alertRequired,
        ddrTag,
        prevDdrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function acknowledgeDriftAlert(
  ddrId: number,
  acknowledgedBy: string,
): Promise<DriftDetectionReceipt | null> {
  const acknowledgedAt = new Date().toISOString();
  const [row] = await db
    .update(driftDetectionReceiptsTable)
    .set({ acknowledgedAt, acknowledgedBy })
    .where(eq(driftDetectionReceiptsTable.id, ddrId))
    .returning();
  return row ?? null;
}

export async function getDriftChain(limit = 50): Promise<DriftDetectionReceipt[]> {
  return db
    .select()
    .from(driftDetectionReceiptsTable)
    .orderBy(desc(driftDetectionReceiptsTable.ddrSerial))
    .limit(limit);
}

export async function getUnacknowledgedAlerts(): Promise<DriftDetectionReceipt[]> {
  return db
    .select()
    .from(driftDetectionReceiptsTable)
    .where(
      sql`${driftDetectionReceiptsTable.alertRequired} = true AND ${driftDetectionReceiptsTable.acknowledgedBy} IS NULL`,
    )
    .orderBy(desc(driftDetectionReceiptsTable.ddrSerial));
}
