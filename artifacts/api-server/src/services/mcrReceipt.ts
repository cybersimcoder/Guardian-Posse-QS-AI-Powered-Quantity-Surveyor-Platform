/**
 * PCM-LXXV: Multi-Level Cell Receipt (MCR)
 * ────────────────────────────────────────────────────────────────────────────
 * rtosPCM FAM-T — CRTA receipt certifying the 2-bit MLC state of a PCM cell
 * within a hamming-distance epsilon of the expected state (ECC-aware gate).
 *
 * MCR-n = HMAC(key,
 *   cellAddr ∥ observedState ∥ expectedState ∥ hammingDist ∥ epsilon ∥ verdict
 *   ∥ issuedAt ∥ prevMcrTag)
 *
 * MCR.1: hamming gate — hammingDist(observed, expected) ≤ epsilon ⇒ PASS
 * MCR.2: verdict binding — forging PASS on a FAIL changes the HMAC tag
 * MCR.3: ECC-aware — epsilon=1 allows single-bit correction without false alarm
 *
 * Maps IEC 61508 §7.4 SIL-2 ECC/CRC hardware memory correctness and
 * DO-178C §6.3.4 partition memory integrity for PCM-based storage.
 *
 * HONESTY BOUNDARY:
 *   observedState and expectedState are caller-asserted.
 *   Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import { mcrReceiptsTable, type McrReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_MCR_TAG = "0".repeat(64);
const MCR_LOCK_KEY = 0x4D435200n; // "MCR\0"

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function mlcHammingDist(a: number, b: number): number {
  let diff = (a ^ b) & 0x3;
  let count = 0;
  while (diff) { count += diff & 1; diff >>= 1; }
  return count;
}

function mcrHmac(
  key: Buffer,
  payload: {
    cellAddr: string;
    observedState: number;
    expectedState: number;
    hammingDist: number;
    epsilonThreshold: number;
    verdict: string;
    issuedAt: string;
    prevMcrTag: string;
  },
): string {
  const msg = [
    payload.cellAddr, String(payload.observedState), String(payload.expectedState),
    String(payload.hammingDist), String(payload.epsilonThreshold), payload.verdict,
    payload.issuedAt, payload.prevMcrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordMcrReceipt(input: {
  cellAddr: string;
  observedState: number;
  expectedState: number;
  epsilonThreshold?: number;
}): Promise<McrReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const eps = input.epsilonThreshold ?? 1;
  const hd = mlcHammingDist(input.observedState, input.expectedState);
  const verdict = hd <= eps ? "PASS" : "FAIL";

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${MCR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(mcrReceiptsTable)
      .orderBy(desc(mcrReceiptsTable.mcrSerial))
      .limit(1);

    const prevMcrTag = prev[0]?.mcrTag ?? GENESIS_MCR_TAG;
    const nextSerial = (prev[0]?.mcrSerial ?? 0) + 1;

    const mcrTag = key
      ? mcrHmac(key, {
          cellAddr: input.cellAddr,
          observedState: input.observedState,
          expectedState: input.expectedState,
          hammingDist: hd,
          epsilonThreshold: eps,
          verdict,
          issuedAt,
          prevMcrTag,
        })
      : null;

    const [row] = await tx
      .insert(mcrReceiptsTable)
      .values({
        mcrSerial: nextSerial,
        cellAddr: input.cellAddr,
        observedState: input.observedState,
        expectedState: input.expectedState,
        hammingDist: hd,
        epsilonThreshold: eps,
        verdict,
        mcrTag,
        prevMcrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getMcrChain(limit = 50): Promise<McrReceipt[]> {
  return db.select().from(mcrReceiptsTable).orderBy(desc(mcrReceiptsTable.mcrSerial)).limit(limit);
}
