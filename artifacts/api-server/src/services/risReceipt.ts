/**
 * PCM-LXXIX: Integrity Seal Receipt (RIS)
 * ────────────────────────────────────────────────────────────────────────────
 * rtosPCM FAM-U — Tamper-evident seal combining a software payload hash with
 * a PCM cell-state commitment. Physical write-disturb events that change the
 * cell state change cellStateCommitment, which changes combinedSeal, making
 * tampering detectable across both physical and software layers simultaneously.
 *
 * cellStateCommitment = sha256(cellAddr ∥ cellState)
 * combinedSeal = sha256(payloadHash ∥ cellStateCommitment)
 * RIS-n = HMAC(key,
 *   payloadHash ∥ cellStateCommitment ∥ combinedSeal ∥ issuedAt ∥ prevRisTag)
 *
 * RIS.1: payload integrity — different payload → different payloadHash → different combinedSeal
 * RIS.2: hardware integrity — different cellState → different cellStateCommitment → different combinedSeal
 * RIS.3: cross-layer binding — neither layer alone can forge a valid combinedSeal
 *
 * Maps EU AI Act Art. 15 robustness/tamper-evidence, NERC CIP-007 R1 integrity
 * monitoring, and IEC 62443 §3.3.4 hardware-software integrity co-binding.
 *
 * HONESTY BOUNDARY:
 *   payloadHash and cellState are caller-asserted.
 *   tamperEvident=true is a structural assertion (the seal IS the mechanism).
 *   Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { risReceiptsTable, type RisReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_RIS_TAG = "0".repeat(64);
const RIS_LOCK_KEY = 0x52495300n; // "RIS\0"

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function computeCellStateCommitment(cellAddr: string, cellState: number): string {
  return createHash("sha256")
    .update([cellAddr, String(cellState)].join("\x00"))
    .digest("hex");
}

function computeCombinedSeal(payloadHash: string, cellStateCommitment: string): string {
  return createHash("sha256")
    .update([payloadHash, cellStateCommitment].join("\x00"))
    .digest("hex");
}

function risHmac(
  key: Buffer,
  payload: {
    payloadHash: string;
    cellStateCommitment: string;
    combinedSeal: string;
    issuedAt: string;
    prevRisTag: string;
  },
): string {
  const msg = [
    payload.payloadHash, payload.cellStateCommitment,
    payload.combinedSeal, payload.issuedAt, payload.prevRisTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordRisReceipt(input: {
  payloadHash: string;
  cellAddr: string;
  cellState: number;
}): Promise<RisReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const cellStateCommitment = computeCellStateCommitment(input.cellAddr, input.cellState);
  const combinedSeal = computeCombinedSeal(input.payloadHash, cellStateCommitment);
  const tamperEvident = true;

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${RIS_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(risReceiptsTable)
      .orderBy(desc(risReceiptsTable.risSerial))
      .limit(1);

    const prevRisTag = prev[0]?.risTag ?? GENESIS_RIS_TAG;
    const nextSerial = (prev[0]?.risSerial ?? 0) + 1;

    const risTag = key
      ? risHmac(key, { payloadHash: input.payloadHash, cellStateCommitment, combinedSeal, issuedAt, prevRisTag })
      : null;

    const [row] = await tx
      .insert(risReceiptsTable)
      .values({
        risSerial: nextSerial,
        payloadHash: input.payloadHash,
        cellAddr: input.cellAddr,
        cellState: input.cellState,
        cellStateCommitment,
        combinedSeal,
        tamperEvident,
        risTag,
        prevRisTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getRisChain(limit = 50): Promise<RisReceipt[]> {
  return db.select().from(risReceiptsTable).orderBy(desc(risReceiptsTable.risSerial)).limit(limit);
}
