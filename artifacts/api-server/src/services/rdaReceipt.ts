/**
 * PCM-LXXVI: Read-Disturb Attestation Receipt (RDA)
 * ────────────────────────────────────────────────────────────────────────────
 * rtosPCM FAM-T — CRTA receipt detecting PCM read-disturb events: the physical
 * phenomenon where repeated reads of a PCM cell can alter its resistance state.
 *
 * RDA-n = HMAC(key,
 *   cellAddr ∥ readCount ∥ disturbThreshold ∥ disturbDetected ∥ disturbHash
 *   ∥ issuedAt ∥ prevRdaTag)
 * disturbHash = sha256(cellAddr ∥ readCount ∥ disturbDetected)
 *
 * RDA.1: disturb detection — readCount ≥ disturbThreshold ⇒ disturbDetected=true
 * RDA.2: count binding — inflating readCount changes disturbHash and HMAC tag
 * RDA.3: threshold binding — changing threshold changes the verdict bound in tag
 *
 * Maps IEC 61508 §7.4 SIL-2 hardware fault detection and ARINC 653 partition
 * memory diagnostics for PCM-based flight/safety systems.
 *
 * HONESTY BOUNDARY:
 *   readCount and disturbThreshold are caller-asserted.
 *   Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { rdaReceiptsTable, type RdaReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_RDA_TAG = "0".repeat(64);
const RDA_LOCK_KEY = 0x52444100n; // "RDA\0"

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function computeDisturbHash(cellAddr: string, readCount: number, disturbDetected: boolean): string {
  return createHash("sha256")
    .update([cellAddr, String(readCount), String(disturbDetected)].join("\x00"))
    .digest("hex");
}

function rdaHmac(
  key: Buffer,
  payload: {
    cellAddr: string;
    readCount: number;
    disturbThreshold: number;
    disturbDetected: boolean;
    disturbHash: string;
    issuedAt: string;
    prevRdaTag: string;
  },
): string {
  const msg = [
    payload.cellAddr, String(payload.readCount), String(payload.disturbThreshold),
    String(payload.disturbDetected), payload.disturbHash, payload.issuedAt, payload.prevRdaTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordRdaReceipt(input: {
  cellAddr: string;
  readCount: number;
  disturbThreshold: number;
}): Promise<RdaReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const disturbDetected = input.readCount >= input.disturbThreshold;
  const disturbHash = computeDisturbHash(input.cellAddr, input.readCount, disturbDetected);

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${RDA_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(rdaReceiptsTable)
      .orderBy(desc(rdaReceiptsTable.rdaSerial))
      .limit(1);

    const prevRdaTag = prev[0]?.rdaTag ?? GENESIS_RDA_TAG;
    const nextSerial = (prev[0]?.rdaSerial ?? 0) + 1;

    const rdaTag = key
      ? rdaHmac(key, { ...input, disturbDetected, disturbHash, issuedAt, prevRdaTag })
      : null;

    const [row] = await tx
      .insert(rdaReceiptsTable)
      .values({
        rdaSerial: nextSerial,
        ...input,
        disturbDetected,
        disturbHash,
        rdaTag,
        prevRdaTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getRdaChain(limit = 50): Promise<RdaReceipt[]> {
  return db.select().from(rdaReceiptsTable).orderBy(desc(rdaReceiptsTable.rdaSerial)).limit(limit);
}
