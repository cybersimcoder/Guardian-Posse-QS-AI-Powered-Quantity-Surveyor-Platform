/**
 * PCM-LXXXVI: Dual-Time Anchor (DTA)
 * ─────────────────────────────────────────────────────────────────────────────
 * rtosPCM FAM-W — Lifecycle & Compliance. Co-binds PCM wear-epoch
 * (hardware-monotonic) with wall-clock timestamp so that neither can be
 * independently forged in audit records: changing either changes
 * epochToWallBinding, and changing both requires a valid HMAC key.
 *
 * epochToWallBinding = sha256(wearEpoch ∥ wallClockTs)
 * DTA-n = HMAC(key,
 *   cellAddr ∥ wearEpoch ∥ wallClockTs ∥ epochToWallBinding
 *   ∥ issuedAt ∥ prevDtaTag)
 *
 * DTA.1: hardware binding — wearEpoch is bound in epochToWallBinding
 * DTA.2: wall-clock binding — wallClockTs is bound in epochToWallBinding
 * DTA.3: dual-forgery resistance — changing BOTH requires forging a valid HMAC
 *
 * Maps NERC CIP-007 R1 (authenticated hardware state with timestamp), IEC
 * 62443-4-2 SR 8.1 (audit log timestamps), and NRC 10 CFR 50 Appendix B
 * §XVII (calibration record timestamp requirements for nuclear facilities).
 *
 * HONESTY BOUNDARY:
 *   wearEpoch and wallClockTs are caller-asserted.
 *   Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { dtaReceiptsTable, type DtaReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_DTA_TAG = "0".repeat(64);
const DTA_LOCK_KEY = 0x44544100n; // "DTA\0"

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function computeEpochToWallBinding(wearEpoch: number, wallClockTs: string): string {
  return createHash("sha256")
    .update([String(wearEpoch), wallClockTs].join("\x00"))
    .digest("hex");
}

function dtaHmac(
  key: Buffer,
  payload: {
    cellAddr: string;
    wearEpoch: number;
    wallClockTs: string;
    epochToWallBinding: string;
    issuedAt: string;
    prevDtaTag: string;
  },
): string {
  const msg = [
    payload.cellAddr, String(payload.wearEpoch), payload.wallClockTs,
    payload.epochToWallBinding, payload.issuedAt, payload.prevDtaTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordDtaReceipt(input: {
  cellAddr: string;
  wearEpoch: number;
  wallClockTs: string;
}): Promise<DtaReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const epochToWallBinding = computeEpochToWallBinding(input.wearEpoch, input.wallClockTs);

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${DTA_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(dtaReceiptsTable)
      .orderBy(desc(dtaReceiptsTable.dtaSerial))
      .limit(1);

    const prevDtaTag = prev[0]?.dtaTag ?? GENESIS_DTA_TAG;
    const nextSerial = (prev[0]?.dtaSerial ?? 0) + 1;

    const dtaTag = key
      ? dtaHmac(key, { ...input, epochToWallBinding, issuedAt, prevDtaTag })
      : null;

    const [row] = await tx
      .insert(dtaReceiptsTable)
      .values({
        dtaSerial: nextSerial,
        ...input,
        epochToWallBinding,
        dtaTag,
        prevDtaTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getDtaChain(limit = 50): Promise<DtaReceipt[]> {
  return db.select().from(dtaReceiptsTable).orderBy(desc(dtaReceiptsTable.dtaSerial)).limit(limit);
}
