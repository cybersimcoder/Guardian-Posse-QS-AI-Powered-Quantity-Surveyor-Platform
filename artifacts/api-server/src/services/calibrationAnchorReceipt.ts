/**
 * PCM-XLV: Calibration Anchor Receipt (CAR)
 * ────────────────────────────────────────────────────────────────────────────
 * AI confidence scores are only meaningful if the model is calibrated — i.e.,
 * when it says 80% confident, it is right ~80% of the time. Currently nothing
 * in the compliance chain proves that the model's confidence scores were
 * calibrated at deployment time.
 *
 * This module seals the model's calibration parameters (Expected Calibration
 * Error + confidence bin summary) into a CRTA-chained receipt at deployment.
 * Every inference that cites a confidence score can reference the deployment-time
 * CAR — making the claim "this score is calibrated" tamper-evident.
 *
 * HONESTY BOUNDARY:
 *   - CAR does NOT prove the model is well-calibrated — it proves that
 *     WHATEVER calibration parameters were recorded at deployment are the same
 *     ones the model is using. If the ECE is 0.25 (poor), that is what the
 *     receipt says. Auditors see the true calibration state.
 *   - Dormant-until-keyed: without COMPLIANCE_RECEIPT_KEY, receipts are
 *     recorded with keyed=false and carTag=null.
 *
 * Invention family: AI quality evidence bridge (PCM-XLV, GP-NP-65).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  calibrationAnchorReceiptsTable,
  type CalibrationAnchorReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_CAR_TAG = "0".repeat(64) as string;
const CAR_LOCK_KEY = 0x43415220n; // "CAR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function carHmac(
  key: Buffer,
  payload: {
    modelId: string;
    expectedCalibrationError: string;
    confidenceBinsSummaryHash: string;
    validUntil: string;
    issuedAt: string;
    prevCarTag: string;
  },
): string {
  const msg = [
    payload.modelId,
    payload.expectedCalibrationError,
    payload.confidenceBinsSummaryHash,
    payload.validUntil,
    payload.issuedAt,
    payload.prevCarTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordCalibrationAnchor(input: {
  modelId: string;
  expectedCalibrationError: string;
  confidenceBinsSummaryHash: string;
  validUntil: string;
}): Promise<CalibrationAnchorReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${CAR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(calibrationAnchorReceiptsTable)
      .orderBy(desc(calibrationAnchorReceiptsTable.carSerial))
      .limit(1);

    const prevCarTag = prev[0]?.carTag ?? GENESIS_CAR_TAG;
    const nextSerial = (prev[0]?.carSerial ?? 0) + 1;

    const carTag = key
      ? carHmac(key, {
          modelId: input.modelId,
          expectedCalibrationError: input.expectedCalibrationError,
          confidenceBinsSummaryHash: input.confidenceBinsSummaryHash,
          validUntil: input.validUntil,
          issuedAt,
          prevCarTag,
        })
      : null;

    const [row] = await tx
      .insert(calibrationAnchorReceiptsTable)
      .values({
        carSerial: nextSerial,
        modelId: input.modelId,
        expectedCalibrationError: input.expectedCalibrationError,
        confidenceBinsSummaryHash: input.confidenceBinsSummaryHash,
        validUntil: input.validUntil,
        carTag,
        prevCarTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getCalibrationAnchorChain(limit = 50): Promise<CalibrationAnchorReceipt[]> {
  return db
    .select()
    .from(calibrationAnchorReceiptsTable)
    .orderBy(desc(calibrationAnchorReceiptsTable.carSerial))
    .limit(limit);
}

export async function getLatestCalibrationAnchor(): Promise<CalibrationAnchorReceipt | null> {
  const rows = await db
    .select()
    .from(calibrationAnchorReceiptsTable)
    .orderBy(desc(calibrationAnchorReceiptsTable.carSerial))
    .limit(1);
  return rows[0] ?? null;
}
