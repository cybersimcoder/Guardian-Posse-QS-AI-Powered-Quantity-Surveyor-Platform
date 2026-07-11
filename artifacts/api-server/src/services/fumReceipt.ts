/**
 * PCM-LXXXVII: Firmware Update Migration Receipt (FUM)
 * ─────────────────────────────────────────────────────────────────────────────
 * rtosPCM FAM-W — Lifecycle & Compliance. Bridges the rtosPCM chain across a
 * HAL/firmware upgrade event. Without a FUM receipt, a firmware update creates
 * an undetectable gap in the chain — an auditor cannot tell if the upgrade was
 * authorized or if it concealed a tampering event.
 *
 * migrationHash = sha256(oldFirmwareHash ∥ newFirmwareHash ∥ lastChainHead)
 * FUM-n = HMAC(key,
 *   oldFirmwareHash ∥ newFirmwareHash ∥ lastChainHead ∥ migrationHash
 *   ∥ migrationId ∥ issuedAt ∥ prevFumTag)
 *
 * FUM.1: old-firmware binding — oldFirmwareHash commits the pre-upgrade firmware
 * FUM.2: new-firmware binding — newFirmwareHash commits the post-upgrade firmware
 * FUM.3: chain continuity — lastChainHead is the RCP bridgeHash at migration time
 *
 * Maps IEC 62443-4-2 SR 3.3 (software/firmware integrity during updates),
 * DO-178C §6.4.4 (executable object code change impact analysis), and
 * NRC 10 CFR 50.59 (plant change documentation requirements).
 *
 * HONESTY BOUNDARY:
 *   firmwareHashes and lastChainHead are caller-asserted.
 *   Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { fumReceiptsTable, type FumReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_FUM_TAG = "0".repeat(64);
const FUM_LOCK_KEY = 0x46554d00n; // "FUM\0"

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function computeMigrationHash(
  oldFirmwareHash: string,
  newFirmwareHash: string,
  lastChainHead: string,
): string {
  return createHash("sha256")
    .update([oldFirmwareHash, newFirmwareHash, lastChainHead].join("\x00"))
    .digest("hex");
}

function fumHmac(
  key: Buffer,
  payload: {
    oldFirmwareHash: string;
    newFirmwareHash: string;
    lastChainHead: string;
    migrationHash: string;
    migrationId: string;
    issuedAt: string;
    prevFumTag: string;
  },
): string {
  const msg = [
    payload.oldFirmwareHash, payload.newFirmwareHash, payload.lastChainHead,
    payload.migrationHash, payload.migrationId, payload.issuedAt, payload.prevFumTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordFumReceipt(input: {
  oldFirmwareHash: string;
  newFirmwareHash: string;
  lastChainHead: string;
  migrationId: string;
}): Promise<FumReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const migrationHash = computeMigrationHash(
    input.oldFirmwareHash,
    input.newFirmwareHash,
    input.lastChainHead,
  );

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${FUM_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(fumReceiptsTable)
      .orderBy(desc(fumReceiptsTable.fumSerial))
      .limit(1);

    const prevFumTag = prev[0]?.fumTag ?? GENESIS_FUM_TAG;
    const nextSerial = (prev[0]?.fumSerial ?? 0) + 1;

    const fumTag = key
      ? fumHmac(key, { ...input, migrationHash, issuedAt, prevFumTag })
      : null;

    const [row] = await tx
      .insert(fumReceiptsTable)
      .values({
        fumSerial: nextSerial,
        ...input,
        migrationHash,
        fumTag,
        prevFumTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getFumChain(limit = 50): Promise<FumReceipt[]> {
  return db.select().from(fumReceiptsTable).orderBy(desc(fumReceiptsTable.fumSerial)).limit(limit);
}
