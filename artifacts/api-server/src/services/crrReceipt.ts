/**
 * PCM-LXXXV: Cell Retirement Receipt (CRR)
 * ─────────────────────────────────────────────────────────────────────────────
 * rtosPCM FAM-W — Lifecycle & Compliance. Cryptographically retires a PCM cell
 * that has exceeded its endurance budget, sealing the final state into the chain
 * so auditors can verify the retirement was performed — not silently skipped.
 *
 * finalStateHash = sha256(cellAddr ∥ finalCellState ∥ finalWearEpoch)
 * CRR-n = HMAC(key,
 *   cellAddr ∥ finalWearEpoch ∥ finalStateHash ∥ retirementReason
 *   ∥ issuedAt ∥ prevCrrTag)
 *
 * CRR.1: cell binding — finalStateHash commits the last-known state before retirement
 * CRR.2: epoch binding — finalWearEpoch documents the endurance count at retirement
 * CRR.3: reason binding — retirementReason is sealed (WEAR_EXHAUSTION|ERROR_RATE|PLANNED|FAULT)
 *
 * Maps IEC 61508-2 §7.4.3 (hardware obsolescence handling), DO-254 §9.5
 * (hardware life-cycle data retention), and NERC CIP-007 R1 (hardware
 * component decommission audit trail).
 *
 * HONESTY BOUNDARY:
 *   cellAddr, finalCellState, and finalWearEpoch are caller-asserted.
 *   Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { crrReceiptsTable, type CrrReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_CRR_TAG = "0".repeat(64);
const CRR_LOCK_KEY = 0x43525200n; // "CRR\0"

export type RetirementReason = "WEAR_EXHAUSTION" | "ERROR_RATE" | "PLANNED" | "FAULT";

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function computeFinalStateHash(cellAddr: string, finalCellState: number, finalWearEpoch: number): string {
  return createHash("sha256")
    .update([cellAddr, String(finalCellState), String(finalWearEpoch)].join("\x00"))
    .digest("hex");
}

function crrHmac(
  key: Buffer,
  payload: {
    cellAddr: string;
    finalWearEpoch: number;
    finalStateHash: string;
    retirementReason: string;
    issuedAt: string;
    prevCrrTag: string;
  },
): string {
  const msg = [
    payload.cellAddr, String(payload.finalWearEpoch),
    payload.finalStateHash, payload.retirementReason,
    payload.issuedAt, payload.prevCrrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordCrrReceipt(input: {
  cellAddr: string;
  finalCellState: number;
  finalWearEpoch: number;
  retirementReason: RetirementReason;
}): Promise<CrrReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const finalStateHash = computeFinalStateHash(input.cellAddr, input.finalCellState, input.finalWearEpoch);

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${CRR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(crrReceiptsTable)
      .orderBy(desc(crrReceiptsTable.crrSerial))
      .limit(1);

    const prevCrrTag = prev[0]?.crrTag ?? GENESIS_CRR_TAG;
    const nextSerial = (prev[0]?.crrSerial ?? 0) + 1;

    const crrTag = key
      ? crrHmac(key, { ...input, finalStateHash, issuedAt, prevCrrTag })
      : null;

    const [row] = await tx
      .insert(crrReceiptsTable)
      .values({
        crrSerial: nextSerial,
        ...input,
        finalStateHash,
        crrTag,
        prevCrrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getCrrChain(limit = 50): Promise<CrrReceipt[]> {
  return db.select().from(crrReceiptsTable).orderBy(desc(crrReceiptsTable.crrSerial)).limit(limit);
}
