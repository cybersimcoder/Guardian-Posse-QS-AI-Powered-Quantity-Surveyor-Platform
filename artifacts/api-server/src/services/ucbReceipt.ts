/**
 * PCM-XCV: Update Channel Binding Receipt (UCB) — rtosPCM FAM-Y
 * Authorized update channel identity sealed into CRTA chain.
 * UCB-n = HMAC(key, channelId ∥ channelKeyHash ∥ issuedAt ∥ prevUcbTag)
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import { ucbReceiptsTable, type UcbReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_UCB_TAG = "0".repeat(64);
const UCB_LOCK_KEY = 0x55434200n;

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function ucbHmac(key: Buffer, payload: {
  channelId: string; channelKeyHash: string; issuedAt: string; prevUcbTag: string;
}): string {
  const msg = [payload.channelId, payload.channelKeyHash, payload.issuedAt, payload.prevUcbTag].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordUcbReceipt(input: {
  channelId: string; channelKeyHash: string;
}): Promise<UcbReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${UCB_LOCK_KEY})`);
    const prev = await tx.select().from(ucbReceiptsTable).orderBy(desc(ucbReceiptsTable.ucbSerial)).limit(1);
    const prevUcbTag = prev[0]?.ucbTag ?? GENESIS_UCB_TAG;
    const nextSerial = (prev[0]?.ucbSerial ?? 0) + 1;
    const ucbTag = key ? ucbHmac(key, { channelId: input.channelId, channelKeyHash: input.channelKeyHash, issuedAt, prevUcbTag }) : null;
    const [row] = await tx.insert(ucbReceiptsTable).values({
      ucbSerial: nextSerial, channelId: input.channelId, channelKeyHash: input.channelKeyHash,
      ucbTag, prevUcbTag, keyed: !!key, issuedAt,
    }).returning();
    return row ?? null;
  });
}

export async function getUcbChain(limit = 50): Promise<UcbReceipt[]> {
  return db.select().from(ucbReceiptsTable).orderBy(desc(ucbReceiptsTable.ucbSerial)).limit(limit);
}
