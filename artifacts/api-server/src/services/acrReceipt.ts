/**
 * PCM-LXXXII: Array Consensus Receipt (ACR)
 * ─────────────────────────────────────────────────────────────────────────────
 * rtosPCM FAM-V — Production Bridge. First system-level receipt: N-of-M
 * cell-array aggregate over a PCM bank. Caller provides per-cell state hashes;
 * this service derives arrayRoot and seals the quorum decision.
 *
 * ACR-n = HMAC(key,
 *   cellBankId ∥ cellCount ∥ quorum ∥ quorumThreshold ∥ quorumPassed
 *   ∥ arrayRoot ∥ issuedAt ∥ prevAcrTag)
 *
 * ACR.1: array binding — arrayRoot = sha256(cellStateHashes joined)
 * ACR.2: quorum gate — quorumPassed = (quorum >= quorumThreshold)
 * ACR.3: bank binding — cellBankId scopes to a specific PCM bank
 *
 * Maps IEC 61508-2 §7.4.3 (hardware fault tolerance), ARINC 653 Part 1 §3.2
 * (partition memory diagnostics), and DO-254 §5.3.3 (hardware item testing).
 *
 * HONESTY BOUNDARY:
 *   cellStateHashes are caller-asserted. No direct PCM array access.
 *   Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { acrReceiptsTable, type AcrReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_ACR_TAG = "0".repeat(64);
const ACR_LOCK_KEY = 0x41435200n; // "ACR\0"

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function computeArrayRoot(cellStateHashes: string[]): string {
  return createHash("sha256")
    .update(cellStateHashes.join("\x00"))
    .digest("hex");
}

function acrHmac(
  key: Buffer,
  payload: {
    cellBankId: string;
    cellCount: number;
    quorum: number;
    quorumThreshold: number;
    quorumPassed: boolean;
    arrayRoot: string;
    issuedAt: string;
    prevAcrTag: string;
  },
): string {
  const msg = [
    payload.cellBankId,
    String(payload.cellCount),
    String(payload.quorum),
    String(payload.quorumThreshold),
    String(payload.quorumPassed),
    payload.arrayRoot,
    payload.issuedAt,
    payload.prevAcrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordAcrReceipt(input: {
  cellBankId: string;
  cellStateHashes: string[];
  quorum: number;
  quorumThreshold: number;
}): Promise<AcrReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const cellCount = input.cellStateHashes.length;
  const quorumPassed = input.quorum >= input.quorumThreshold;
  const arrayRoot = computeArrayRoot(input.cellStateHashes);
  const cellStateHashesJson = JSON.stringify(input.cellStateHashes);

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${ACR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(acrReceiptsTable)
      .orderBy(desc(acrReceiptsTable.acrSerial))
      .limit(1);

    const prevAcrTag = prev[0]?.acrTag ?? GENESIS_ACR_TAG;
    const nextSerial = (prev[0]?.acrSerial ?? 0) + 1;

    const acrTag = key
      ? acrHmac(key, {
          cellBankId: input.cellBankId, cellCount, quorum: input.quorum,
          quorumThreshold: input.quorumThreshold, quorumPassed, arrayRoot, issuedAt, prevAcrTag,
        })
      : null;

    const [row] = await tx
      .insert(acrReceiptsTable)
      .values({
        acrSerial: nextSerial,
        cellBankId: input.cellBankId,
        cellCount,
        quorum: input.quorum,
        quorumThreshold: input.quorumThreshold,
        quorumPassed,
        cellStateHashesJson,
        arrayRoot,
        acrTag,
        prevAcrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getAcrChain(limit = 50): Promise<AcrReceipt[]> {
  return db.select().from(acrReceiptsTable).orderBy(desc(acrReceiptsTable.acrSerial)).limit(limit);
}
