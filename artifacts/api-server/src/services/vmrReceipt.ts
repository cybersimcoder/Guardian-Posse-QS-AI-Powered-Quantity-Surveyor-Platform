/**
 * PCM-XCIV: SDK Version Matrix Receipt (VMR) — rtosPCM FAM-Y
 * Version × capability matrix sealed: vmrRoot = sha256(version ∥ capabilities joined).
 * VMR-n = HMAC(key, vmrRoot ∥ issuedAt ∥ prevVmrTag)
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { vmrReceiptsTable, type VmrReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_VMR_TAG = "0".repeat(64);
const VMR_LOCK_KEY = 0x564d5200n;

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function vmrHmac(key: Buffer, payload: {
  vmrRoot: string; issuedAt: string; prevVmrTag: string;
}): string {
  const msg = [payload.vmrRoot, payload.issuedAt, payload.prevVmrTag].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordVmrReceipt(input: {
  versionVector: string; capabilities: string[];
}): Promise<VmrReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const capMsg = [input.versionVector, ...input.capabilities].join("\x00");
  const vmrRoot = createHash("sha256").update(capMsg).digest("hex");
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${VMR_LOCK_KEY})`);
    const prev = await tx.select().from(vmrReceiptsTable).orderBy(desc(vmrReceiptsTable.vmrSerial)).limit(1);
    const prevVmrTag = prev[0]?.vmrTag ?? GENESIS_VMR_TAG;
    const nextSerial = (prev[0]?.vmrSerial ?? 0) + 1;
    const vmrTag = key ? vmrHmac(key, { vmrRoot, issuedAt, prevVmrTag }) : null;
    const [row] = await tx.insert(vmrReceiptsTable).values({
      vmrSerial: nextSerial, versionVector: input.versionVector,
      vmrRoot, capabilityCount: input.capabilities.length,
      vmrTag, prevVmrTag, keyed: !!key, issuedAt,
    }).returning();
    return row ?? null;
  });
}

export async function getVmrChain(limit = 50): Promise<VmrReceipt[]> {
  return db.select().from(vmrReceiptsTable).orderBy(desc(vmrReceiptsTable.vmrSerial)).limit(limit);
}
