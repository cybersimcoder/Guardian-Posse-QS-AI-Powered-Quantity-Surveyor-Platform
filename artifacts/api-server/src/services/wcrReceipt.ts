/**
 * PCM-XC: Wear-Cost Encoding Receipt (WCR) — rtosPCM FAM-X
 * Wear-cost-weighted codeword allocation sealed into CRTA chain (Q16 fixed-point).
 * WCR-n = HMAC(key, wearCostFixed ∥ preferredPatternCount ∥ codebookSize ∥ issuedAt ∥ prevWcrTag)
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import { wcrReceiptsTable, type WcrReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_WCR_TAG = "0".repeat(64);
const WCR_LOCK_KEY = 0x57435200n;

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function wcrHmac(key: Buffer, payload: {
  wearCostFixed: number; preferredPatternCount: number; codebookSize: number;
  issuedAt: string; prevWcrTag: string;
}): string {
  const msg = [
    String(payload.wearCostFixed), String(payload.preferredPatternCount),
    String(payload.codebookSize), payload.issuedAt, payload.prevWcrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordWcrReceipt(input: {
  wearCostWeight: number; codebookSize?: number;
}): Promise<WcrReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const codebookSize = input.codebookSize ?? 256;
  const wearCostFixed = Math.round(input.wearCostWeight * 65536);
  const preferredPatternCount = Math.floor(codebookSize * (1 - input.wearCostWeight));
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${WCR_LOCK_KEY})`);
    const prev = await tx.select().from(wcrReceiptsTable).orderBy(desc(wcrReceiptsTable.wcrSerial)).limit(1);
    const prevWcrTag = prev[0]?.wcrTag ?? GENESIS_WCR_TAG;
    const nextSerial = (prev[0]?.wcrSerial ?? 0) + 1;
    const wcrTag = key ? wcrHmac(key, { wearCostFixed, preferredPatternCount, codebookSize, issuedAt, prevWcrTag }) : null;
    const [row] = await tx.insert(wcrReceiptsTable).values({
      wcrSerial: nextSerial, wearCostFixed, codebookSize, preferredPatternCount,
      wcrTag, prevWcrTag, keyed: !!key, issuedAt,
    }).returning();
    return row ?? null;
  });
}

export async function getWcrChain(limit = 50): Promise<WcrReceipt[]> {
  return db.select().from(wcrReceiptsTable).orderBy(desc(wcrReceiptsTable.wcrSerial)).limit(limit);
}
