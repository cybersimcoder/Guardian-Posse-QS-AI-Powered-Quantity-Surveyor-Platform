/**
 * PCM-XCIII: SDK Package Anchor (SPA) — rtosPCM FAM-Y
 * SDK binary hash sealed into CRTA chain at build time.
 * SPA-n = HMAC(key, sdkBinaryHash ∥ sdkVersion ∥ buildAt ∥ prevSpaTag)
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import { spaReceiptsTable, type SpaReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_SPA_TAG = "0".repeat(64);
const SPA_LOCK_KEY = 0x53504100n;

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function spaHmac(key: Buffer, payload: {
  sdkBinaryHash: string; sdkVersion: string; buildAt: string; prevSpaTag: string;
}): string {
  const msg = [payload.sdkBinaryHash, payload.sdkVersion, payload.buildAt, payload.prevSpaTag].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordSpaReceipt(input: {
  sdkBinaryHash: string; sdkVersion: string; buildAt?: string;
}): Promise<SpaReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const buildAt = input.buildAt ?? issuedAt;
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${SPA_LOCK_KEY})`);
    const prev = await tx.select().from(spaReceiptsTable).orderBy(desc(spaReceiptsTable.spaSerial)).limit(1);
    const prevSpaTag = prev[0]?.spaTag ?? GENESIS_SPA_TAG;
    const nextSerial = (prev[0]?.spaSerial ?? 0) + 1;
    const spaTag = key ? spaHmac(key, { sdkBinaryHash: input.sdkBinaryHash, sdkVersion: input.sdkVersion, buildAt, prevSpaTag }) : null;
    const [row] = await tx.insert(spaReceiptsTable).values({
      spaSerial: nextSerial, sdkBinaryHash: input.sdkBinaryHash,
      sdkVersion: input.sdkVersion, buildAt,
      spaTag, prevSpaTag, keyed: !!key, issuedAt,
    }).returning();
    return row ?? null;
  });
}

export async function getSpaChain(limit = 50): Promise<SpaReceipt[]> {
  return db.select().from(spaReceiptsTable).orderBy(desc(spaReceiptsTable.spaSerial)).limit(limit);
}
