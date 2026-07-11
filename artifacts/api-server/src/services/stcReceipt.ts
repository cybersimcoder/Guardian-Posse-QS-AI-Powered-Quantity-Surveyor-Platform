/**
 * PCM-LXXIII: State-Transition CRTA Receipt (STC)
 * ────────────────────────────────────────────────────────────────────────────
 * rtosPCM FAM-T — CRTA chain sealing PCM MLC cell state transitions.
 *
 * STC-n = HMAC(key,
 *   cellAddr ∥ prevState ∥ nextState ∥ stateDelta ∥ issuedAt ∥ prevStcTag)
 * stateDelta = sha256(cellAddr ∥ prevState ∥ nextState)
 *
 * STC.1: substitution detection — STC(s₁→s₂) ≠ STC(s₁→s₃) for s₂ ≠ s₃
 * STC.2: chain integrity — prevStcTag binds prior transition
 * STC.3: address binding — cellAddr change produces divergent tag
 *
 * Maps IEC 61508 §7.4 SIL-2 PCM state integrity and DO-178C §6.3.4
 * partition memory correctness for RTOS-scheduled PCM write operations.
 *
 * HONESTY BOUNDARY:
 *   prevState, nextState, cellAddr are caller-asserted. No physical PCM
 *   hardware access is performed by this service.
 *   Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { stcReceiptsTable, type StcReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_STC_TAG = "0".repeat(64);
const STC_LOCK_KEY = 0x53544300n; // "STC\0"

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function computeStateDelta(cellAddr: string, prevState: number, nextState: number): string {
  return createHash("sha256")
    .update([cellAddr, String(prevState), String(nextState)].join("\x00"))
    .digest("hex");
}

function stcHmac(
  key: Buffer,
  payload: {
    cellAddr: string;
    prevState: number;
    nextState: number;
    stateDelta: string;
    issuedAt: string;
    prevStcTag: string;
  },
): string {
  const msg = [
    payload.cellAddr, String(payload.prevState), String(payload.nextState),
    payload.stateDelta, payload.issuedAt, payload.prevStcTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordStcReceipt(input: {
  cellAddr: string;
  prevState: number;
  nextState: number;
}): Promise<StcReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const stateDelta = computeStateDelta(input.cellAddr, input.prevState, input.nextState);

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${STC_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(stcReceiptsTable)
      .orderBy(desc(stcReceiptsTable.stcSerial))
      .limit(1);

    const prevStcTag = prev[0]?.stcTag ?? GENESIS_STC_TAG;
    const nextSerial = (prev[0]?.stcSerial ?? 0) + 1;

    const stcTag = key
      ? stcHmac(key, { ...input, stateDelta, issuedAt, prevStcTag })
      : null;

    const [row] = await tx
      .insert(stcReceiptsTable)
      .values({
        stcSerial: nextSerial,
        ...input,
        stateDelta,
        stcTag,
        prevStcTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getStcChain(limit = 50): Promise<StcReceipt[]> {
  return db.select().from(stcReceiptsTable).orderBy(desc(stcReceiptsTable.stcSerial)).limit(limit);
}
