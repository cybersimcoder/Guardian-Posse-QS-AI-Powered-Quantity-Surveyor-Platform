/**
 * PCM-XCI: Thermal Headroom Receipt (THR) — rtosPCM FAM-X
 * Thermal ceiling (°C below ceiling) and throttle level sealed into CRTA chain.
 * THR-n = HMAC(key, thermalHeadroomC ∥ throttleLevel ∥ issuedAt ∥ prevThrTag)
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import { thrReceiptsTable, type ThrReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_THR_TAG = "0".repeat(64);
const THR_LOCK_KEY = 0x54485200n;

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

type ThrLevel = "NOMINAL" | "WARM" | "THROTTLE" | "CRITICAL";

function deriveLevel(c: number): ThrLevel {
  if (c >= 30) return "NOMINAL";
  if (c >= 15) return "WARM";
  if (c >= 5)  return "THROTTLE";
  return "CRITICAL";
}

function thrHmac(key: Buffer, payload: {
  thermalHeadroomC: number; throttleLevel: string; issuedAt: string; prevThrTag: string;
}): string {
  const msg = [String(payload.thermalHeadroomC), payload.throttleLevel, payload.issuedAt, payload.prevThrTag].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordThrReceipt(input: { thermalHeadroomC: number }): Promise<ThrReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const throttleLevel = deriveLevel(input.thermalHeadroomC);
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${THR_LOCK_KEY})`);
    const prev = await tx.select().from(thrReceiptsTable).orderBy(desc(thrReceiptsTable.thrSerial)).limit(1);
    const prevThrTag = prev[0]?.thrTag ?? GENESIS_THR_TAG;
    const nextSerial = (prev[0]?.thrSerial ?? 0) + 1;
    const thrTag = key ? thrHmac(key, { thermalHeadroomC: input.thermalHeadroomC, throttleLevel, issuedAt, prevThrTag }) : null;
    const [row] = await tx.insert(thrReceiptsTable).values({
      thrSerial: nextSerial, thermalHeadroomC: input.thermalHeadroomC, throttleLevel,
      thrTag, prevThrTag, keyed: !!key, issuedAt,
    }).returning();
    return row ?? null;
  });
}

export async function getThrChain(limit = 50): Promise<ThrReceipt[]> {
  return db.select().from(thrReceiptsTable).orderBy(desc(thrReceiptsTable.thrSerial)).limit(limit);
}
