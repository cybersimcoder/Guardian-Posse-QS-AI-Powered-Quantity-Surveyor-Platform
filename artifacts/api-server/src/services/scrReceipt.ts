/**
 * PCM-LXXXIII: Scrub-Cycle Receipt (SCR)
 * ─────────────────────────────────────────────────────────────────────────────
 * rtosPCM FAM-V — Production Bridge. Attests a completed background ECC
 * scrub cycle over the PCM bank. Scrub is a required IEC 61508 SIL-2 and
 * ARINC 653 background diagnostic — this receipt seals its results.
 *
 * scrubHash = sha256(scrubId ∥ errorsFound ∥ errorsCorrected)
 * SCR-n = HMAC(key,
 *   scrubId ∥ cellsScrubbedCount ∥ errorsFound ∥ errorsCorrected
 *   ∥ scrubHash ∥ wearEpoch ∥ issuedAt ∥ prevScrTag)
 *
 * SCR.1: count binding — inflating errorsFound/Corrected changes scrubHash
 * SCR.2: epoch binding — wearEpoch ties the scrub to a specific wear moment
 * SCR.3: scrub uniqueness — scrubId prevents scrub-receipt replay
 *
 * Maps IEC 61508-2 §7.4.3 diagnostic coverage, ARINC 653 §3.2 background
 * BIT (built-in test), and DO-254 §5.3.3 test evidence requirements.
 *
 * HONESTY BOUNDARY:
 *   scrubId, errorCounts, and wearEpoch are caller-asserted.
 *   Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { scrReceiptsTable, type ScrReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_SCR_TAG = "0".repeat(64);
const SCR_LOCK_KEY = 0x53435200n; // "SCR\0"

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function computeScrubHash(scrubId: string, errorsFound: number, errorsCorrected: number): string {
  return createHash("sha256")
    .update([scrubId, String(errorsFound), String(errorsCorrected)].join("\x00"))
    .digest("hex");
}

function scrHmac(
  key: Buffer,
  payload: {
    scrubId: string;
    cellsScrubbedCount: number;
    errorsFound: number;
    errorsCorrected: number;
    scrubHash: string;
    wearEpoch: number;
    issuedAt: string;
    prevScrTag: string;
  },
): string {
  const msg = [
    payload.scrubId,
    String(payload.cellsScrubbedCount),
    String(payload.errorsFound),
    String(payload.errorsCorrected),
    payload.scrubHash,
    String(payload.wearEpoch),
    payload.issuedAt,
    payload.prevScrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordScrReceipt(input: {
  scrubId: string;
  cellsScrubbedCount: number;
  errorsFound: number;
  errorsCorrected: number;
  wearEpoch: number;
}): Promise<ScrReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const scrubHash = computeScrubHash(input.scrubId, input.errorsFound, input.errorsCorrected);

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${SCR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(scrReceiptsTable)
      .orderBy(desc(scrReceiptsTable.scrSerial))
      .limit(1);

    const prevScrTag = prev[0]?.scrTag ?? GENESIS_SCR_TAG;
    const nextSerial = (prev[0]?.scrSerial ?? 0) + 1;

    const scrTag = key
      ? scrHmac(key, { ...input, scrubHash, issuedAt, prevScrTag })
      : null;

    const [row] = await tx
      .insert(scrReceiptsTable)
      .values({
        scrSerial: nextSerial,
        ...input,
        scrubHash,
        scrTag,
        prevScrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getScrChain(limit = 50): Promise<ScrReceipt[]> {
  return db.select().from(scrReceiptsTable).orderBy(desc(scrReceiptsTable.scrSerial)).limit(limit);
}
