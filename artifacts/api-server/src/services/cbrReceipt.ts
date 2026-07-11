/**
 * PCM-LXXXIV: Cold-Boot Continuity Receipt (CBR)
 * ─────────────────────────────────────────────────────────────────────────────
 * rtosPCM FAM-V — Production Bridge. Resumes the rtosPCM chain after a power
 * cycle, resuming from the last committed RCP checkpoint. The cold-boot event
 * itself becomes a sealed chain link, preventing undetected power-loss gaps.
 *
 * checkpointHash = sha256(lastChainHead ∥ resumeEpoch)
 * CBR-n = HMAC(key,
 *   checkpointHash ∥ coldBootAt ∥ lastChainHead ∥ resumeEpoch
 *   ∥ issuedAt ∥ prevCbrTag)
 *
 * CBR.1: checkpoint binding — checkpointHash commits the pre-power-off state
 * CBR.2: resume binding — resumeEpoch is the wear epoch at first post-boot access
 * CBR.3: cold-boot uniqueness — coldBootAt prevents cold-boot receipt replay
 *
 * Maps IEC 61508-2 §7.4.5 (power cycle recovery), DO-178C §6.4.4 (software
 * initialization test), and NERC CIP-007 R1 (authenticated hardware state
 * continuity after unplanned interruption).
 *
 * HONESTY BOUNDARY:
 *   lastChainHead, resumeEpoch, and coldBootAt are caller-asserted.
 *   Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { cbrReceiptsTable, type CbrReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_CBR_TAG = "0".repeat(64);
const CBR_LOCK_KEY = 0x43425200n; // "CBR\0"

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function computeCheckpointHash(lastChainHead: string, resumeEpoch: number): string {
  return createHash("sha256")
    .update([lastChainHead, String(resumeEpoch)].join("\x00"))
    .digest("hex");
}

function cbrHmac(
  key: Buffer,
  payload: {
    checkpointHash: string;
    coldBootAt: string;
    lastChainHead: string;
    resumeEpoch: number;
    issuedAt: string;
    prevCbrTag: string;
  },
): string {
  const msg = [
    payload.checkpointHash, payload.coldBootAt, payload.lastChainHead,
    String(payload.resumeEpoch), payload.issuedAt, payload.prevCbrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordCbrReceipt(input: {
  lastChainHead: string;
  resumeEpoch: number;
  coldBootAt?: string;
}): Promise<CbrReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const coldBootAt = input.coldBootAt ?? issuedAt;
  const checkpointHash = computeCheckpointHash(input.lastChainHead, input.resumeEpoch);

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${CBR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(cbrReceiptsTable)
      .orderBy(desc(cbrReceiptsTable.cbrSerial))
      .limit(1);

    const prevCbrTag = prev[0]?.cbrTag ?? GENESIS_CBR_TAG;
    const nextSerial = (prev[0]?.cbrSerial ?? 0) + 1;

    const cbrTag = key
      ? cbrHmac(key, {
          checkpointHash, coldBootAt, lastChainHead: input.lastChainHead,
          resumeEpoch: input.resumeEpoch, issuedAt, prevCbrTag,
        })
      : null;

    const [row] = await tx
      .insert(cbrReceiptsTable)
      .values({
        cbrSerial: nextSerial,
        checkpointHash,
        coldBootAt,
        lastChainHead: input.lastChainHead,
        resumeEpoch: input.resumeEpoch,
        cbrTag,
        prevCbrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getCbrChain(limit = 50): Promise<CbrReceipt[]> {
  return db.select().from(cbrReceiptsTable).orderBy(desc(cbrReceiptsTable.cbrSerial)).limit(limit);
}
