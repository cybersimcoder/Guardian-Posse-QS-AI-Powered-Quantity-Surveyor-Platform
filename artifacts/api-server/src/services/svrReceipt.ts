/**
 * PCM-XCVI: SDK Self-Verification Receipt (SVR) — rtosPCM FAM-Y
 * Closes the FAM-Y composition. selfVerifyHash = sha256(sdkBinaryHash ∥ spaTag ∥ vmrTag).
 * SVR-n = HMAC(key, selfVerifyHash ∥ issuedAt ∥ prevSvrTag)
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { svrReceiptsTable, type SvrReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_SVR_TAG = "0".repeat(64);
const SVR_LOCK_KEY = 0x53565200n;

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function svrHmac(key: Buffer, payload: {
  selfVerifyHash: string; issuedAt: string; prevSvrTag: string;
}): string {
  const msg = [payload.selfVerifyHash, payload.issuedAt, payload.prevSvrTag].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordSvrReceipt(input: {
  sdkBinaryHash: string; spaTag: string; vmrTag: string;
}): Promise<SvrReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const selfVerifyHash = createHash("sha256")
    .update([input.sdkBinaryHash, input.spaTag, input.vmrTag].join("\x00"))
    .digest("hex");
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${SVR_LOCK_KEY})`);
    const prev = await tx.select().from(svrReceiptsTable).orderBy(desc(svrReceiptsTable.svrSerial)).limit(1);
    const prevSvrTag = prev[0]?.svrTag ?? GENESIS_SVR_TAG;
    const nextSerial = (prev[0]?.svrSerial ?? 0) + 1;
    const svrTag = key ? svrHmac(key, { selfVerifyHash, issuedAt, prevSvrTag }) : null;
    const [row] = await tx.insert(svrReceiptsTable).values({
      svrSerial: nextSerial, sdkBinaryHash: input.sdkBinaryHash,
      selfVerifyHash, svrTag, prevSvrTag, keyed: !!key, issuedAt,
    }).returning();
    return row ?? null;
  });
}

export async function getSvrChain(limit = 50): Promise<SvrReceipt[]> {
  return db.select().from(svrReceiptsTable).orderBy(desc(svrReceiptsTable.svrSerial)).limit(limit);
}
