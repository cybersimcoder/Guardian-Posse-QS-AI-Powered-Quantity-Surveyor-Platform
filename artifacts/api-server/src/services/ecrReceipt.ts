/**
 * PCM-XCII: Efficiency Cascade Receipt (ECR) — rtosPCM FAM-X
 * Compound savings: compression × power × wear-life sealed in Q12 fixed-point.
 * ECR-n = HMAC(key, compFixed ∥ powerFixed ∥ wearFixed ∥ cascadeFixed ∥ issuedAt ∥ prevEcrTag)
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import { ecrReceiptsTable, type EcrReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_ECR_TAG = "0".repeat(64);
const ECR_LOCK_KEY = 0x45435200n;

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function ecrHmac(key: Buffer, payload: {
  compFixed: number; powerFixed: number; wearFixed: number; cascadeFixed: number;
  issuedAt: string; prevEcrTag: string;
}): string {
  const msg = [
    String(payload.compFixed), String(payload.powerFixed),
    String(payload.wearFixed), String(payload.cascadeFixed),
    payload.issuedAt, payload.prevEcrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordEcrReceipt(input: {
  compRatio: number; powerRatio: number; wearRatio: number;
}): Promise<EcrReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const cascadeScore = input.compRatio * input.powerRatio * input.wearRatio;
  const compFixed    = Math.round(input.compRatio  * 4096);
  const powerFixed   = Math.round(input.powerRatio * 4096);
  const wearFixed    = Math.round(input.wearRatio  * 4096);
  const cascadeFixed = Math.round(cascadeScore     * 4096);
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${ECR_LOCK_KEY})`);
    const prev = await tx.select().from(ecrReceiptsTable).orderBy(desc(ecrReceiptsTable.ecrSerial)).limit(1);
    const prevEcrTag = prev[0]?.ecrTag ?? GENESIS_ECR_TAG;
    const nextSerial = (prev[0]?.ecrSerial ?? 0) + 1;
    const ecrTag = key ? ecrHmac(key, { compFixed, powerFixed, wearFixed, cascadeFixed, issuedAt, prevEcrTag }) : null;
    const [row] = await tx.insert(ecrReceiptsTable).values({
      ecrSerial: nextSerial, compFixed, powerFixed, wearFixed, cascadeFixed,
      ecrTag, prevEcrTag, keyed: !!key, issuedAt,
    }).returning();
    return row ?? null;
  });
}

export async function getEcrChain(limit = 50): Promise<EcrReceipt[]> {
  return db.select().from(ecrReceiptsTable).orderBy(desc(ecrReceiptsTable.ecrSerial)).limit(limit);
}
