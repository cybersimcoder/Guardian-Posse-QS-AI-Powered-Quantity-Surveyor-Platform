/**
 * PCM-LXXXIX: Power Budget Receipt (PBR) — rtosPCM FAM-X
 * Real-time power headroom sealed into CRTA chain. Encoding tier derived from headroom.
 * PBR-n = HMAC(key, powerHeadroom ∥ encodingTier ∥ issuedAt ∥ prevPbrTag)
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import { pbrReceiptsTable, type PbrReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_PBR_TAG = "0".repeat(64);
const PBR_LOCK_KEY = 0x50425200n;

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

type PbrTier = "HIGH" | "MED" | "LOW" | "EMERGENCY";

function deriveTier(h: number): PbrTier {
  if (h >= 75) return "HIGH";
  if (h >= 40) return "MED";
  if (h >= 15) return "LOW";
  return "EMERGENCY";
}

function pbrHmac(key: Buffer, payload: {
  powerHeadroom: number; encodingTier: string; issuedAt: string; prevPbrTag: string;
}): string {
  const msg = [String(payload.powerHeadroom), payload.encodingTier, payload.issuedAt, payload.prevPbrTag].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordPbrReceipt(input: { powerHeadroom: number }): Promise<PbrReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const encodingTier = deriveTier(input.powerHeadroom);
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${PBR_LOCK_KEY})`);
    const prev = await tx.select().from(pbrReceiptsTable).orderBy(desc(pbrReceiptsTable.pbrSerial)).limit(1);
    const prevPbrTag = prev[0]?.pbrTag ?? GENESIS_PBR_TAG;
    const nextSerial = (prev[0]?.pbrSerial ?? 0) + 1;
    const pbrTag = key ? pbrHmac(key, { powerHeadroom: input.powerHeadroom, encodingTier, issuedAt, prevPbrTag }) : null;
    const [row] = await tx.insert(pbrReceiptsTable).values({
      pbrSerial: nextSerial, powerHeadroom: input.powerHeadroom, encodingTier,
      pbrTag, prevPbrTag, keyed: !!key, issuedAt,
    }).returning();
    return row ?? null;
  });
}

export async function getPbrChain(limit = 50): Promise<PbrReceipt[]> {
  return db.select().from(pbrReceiptsTable).orderBy(desc(pbrReceiptsTable.pbrSerial)).limit(limit);
}
