/**
 * PCM-XLVIII: Evidence Freshness Receipt (EFR)
 * ────────────────────────────────────────────────────────────────────────────
 * The stale-receipt problem: a HOR generated 6 months ago might still be
 * "valid" or might be well past its evidence window — but nothing in the
 * chain says which. An auditor has no way to distinguish a fresh receipt from
 * a stale one without knowing the system's internal policy.
 *
 * EFR binds a "valid-until" epoch + reevaluation trigger condition into any
 * existing compliance receipt (HOR, MRR, AAR, CLC, CAR, DDR, ICR). The sealed
 * tag proves "this evidence was certified fresh on issuedAt and expires on
 * validUntil" — a verifier can answer the freshness question without system access.
 *
 * Chain construction:
 *   EFR-n = HMAC(key,
 *     targetReceiptType ∥ targetReceiptId ∥ targetReceiptTag ∥
 *     validUntil ∥ reevaluationTrigger ∥ issuedAt ∥ prevEfrTag)
 *
 * HONESTY BOUNDARY:
 *   - EFR proves the validity window was DECLARED at issuedAt. It does not
 *     prevent the org from never renewing an expired EFR — an expired receipt
 *     is evidence of a compliance gap, not a hidden one. The chain tells the truth.
 *   - The reevaluationTrigger is a declared condition, not an enforced one.
 *   - Dormant-until-keyed.
 *
 * Invention family: evidence lifecycle bridge (PCM-XLVIII, GP-NP-68).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  evidenceFreshnessReceiptsTable,
  type EvidenceFreshnessReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_EFR_TAG = "0".repeat(64) as string;
const EFR_LOCK_KEY = 0x45465220n; // "EFR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function efrHmac(
  key: Buffer,
  payload: {
    targetReceiptType: string;
    targetReceiptId: number;
    targetReceiptTag: string;
    validUntil: string;
    reevaluationTrigger: string;
    issuedAt: string;
    prevEfrTag: string;
  },
): string {
  const msg = [
    payload.targetReceiptType,
    String(payload.targetReceiptId),
    payload.targetReceiptTag,
    payload.validUntil,
    payload.reevaluationTrigger,
    payload.issuedAt,
    payload.prevEfrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export type EfrTargetType = "hor" | "mrr" | "aar" | "clc" | "car" | "ddr" | "icr";
export type EfrReevaluationTrigger = "model_update" | "regulatory_change" | "drift_alert" | "periodic";

export async function recordEvidenceFreshness(input: {
  targetReceiptType: EfrTargetType;
  targetReceiptId: number;
  targetReceiptTag: string;
  validUntil: string;
  reevaluationTrigger: EfrReevaluationTrigger;
  issuedBy: string;
}): Promise<EvidenceFreshnessReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${EFR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(evidenceFreshnessReceiptsTable)
      .orderBy(desc(evidenceFreshnessReceiptsTable.efrSerial))
      .limit(1);

    const prevEfrTag = prev[0]?.efrTag ?? GENESIS_EFR_TAG;
    const nextSerial = (prev[0]?.efrSerial ?? 0) + 1;

    const efrTag = key
      ? efrHmac(key, {
          targetReceiptType: input.targetReceiptType,
          targetReceiptId: input.targetReceiptId,
          targetReceiptTag: input.targetReceiptTag,
          validUntil: input.validUntil,
          reevaluationTrigger: input.reevaluationTrigger,
          issuedAt,
          prevEfrTag,
        })
      : null;

    const [row] = await tx
      .insert(evidenceFreshnessReceiptsTable)
      .values({
        efrSerial: nextSerial,
        targetReceiptType: input.targetReceiptType,
        targetReceiptId: input.targetReceiptId,
        targetReceiptTag: input.targetReceiptTag,
        validUntil: input.validUntil,
        reevaluationTrigger: input.reevaluationTrigger,
        issuedBy: input.issuedBy,
        efrTag,
        prevEfrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getEfrChain(limit = 50): Promise<EvidenceFreshnessReceipt[]> {
  return db
    .select()
    .from(evidenceFreshnessReceiptsTable)
    .orderBy(desc(evidenceFreshnessReceiptsTable.efrSerial))
    .limit(limit);
}

export async function getExpiredReceipts(asOf?: string): Promise<EvidenceFreshnessReceipt[]> {
  const cutoff = asOf ?? new Date().toISOString().slice(0, 10);
  return db
    .select()
    .from(evidenceFreshnessReceiptsTable)
    .where(sql`${evidenceFreshnessReceiptsTable.validUntil} < ${cutoff}`)
    .orderBy(desc(evidenceFreshnessReceiptsTable.efrSerial));
}
