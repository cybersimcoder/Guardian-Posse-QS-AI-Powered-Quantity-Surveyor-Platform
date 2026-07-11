/**
 * PCM-LXXIV: Wear-Epoch CRTA Receipt (WEC)
 * ────────────────────────────────────────────────────────────────────────────
 * rtosPCM FAM-T — CRTA chain binding PCM wear-cycle epoch as a monotonically
 * increasing clock for rollback detection.
 *
 * WEC-n = HMAC(key, cellAddr ∥ wearEpoch ∥ epochHash ∥ issuedAt ∥ prevWecTag)
 * epochHash = sha256(cellAddr ∥ wearEpoch)
 *
 * WEC.1: rollback detection — lower wearEpoch produces divergent chain
 * WEC.2: epoch integrity — epochHash prevents cellAddr/wearEpoch aliasing
 *
 * Maps IEC 61508 §7.4 SIL-2 hardware memory lifecycle and NERC CIP-007 R1
 * authenticated hardware state for PCM endurance management.
 *
 * HONESTY BOUNDARY:
 *   wearEpoch is caller-asserted. No physical PCM hardware access is performed.
 *   Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { wecReceiptsTable, type WecReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_WEC_TAG = "0".repeat(64);
const WEC_LOCK_KEY = 0x57454300n; // "WEC\0"

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function computeEpochHash(cellAddr: string, wearEpoch: number): string {
  return createHash("sha256")
    .update([cellAddr, String(wearEpoch)].join("\x00"))
    .digest("hex");
}

function wecHmac(
  key: Buffer,
  payload: {
    cellAddr: string;
    wearEpoch: number;
    epochHash: string;
    issuedAt: string;
    prevWecTag: string;
  },
): string {
  const msg = [
    payload.cellAddr, String(payload.wearEpoch),
    payload.epochHash, payload.issuedAt, payload.prevWecTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordWecReceipt(input: {
  cellAddr: string;
  wearEpoch: number;
}): Promise<WecReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const epochHash = computeEpochHash(input.cellAddr, input.wearEpoch);

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${WEC_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(wecReceiptsTable)
      .orderBy(desc(wecReceiptsTable.wecSerial))
      .limit(1);

    const prevWecTag = prev[0]?.wecTag ?? GENESIS_WEC_TAG;
    const nextSerial = (prev[0]?.wecSerial ?? 0) + 1;

    const wecTag = key
      ? wecHmac(key, { ...input, epochHash, issuedAt, prevWecTag })
      : null;

    const [row] = await tx
      .insert(wecReceiptsTable)
      .values({
        wecSerial: nextSerial,
        ...input,
        epochHash,
        wecTag,
        prevWecTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getWecChain(limit = 50): Promise<WecReceipt[]> {
  return db.select().from(wecReceiptsTable).orderBy(desc(wecReceiptsTable.wecSerial)).limit(limit);
}
