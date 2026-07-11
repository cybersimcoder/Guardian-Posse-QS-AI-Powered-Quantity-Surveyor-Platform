/**
 * PCM-LXXXI: HAL Attestation Receipt (HAR)
 * ─────────────────────────────────────────────────────────────────────────────
 * rtosPCM FAM-V — Production Bridge. Binds firmware/HAL identity into the
 * rtosPCM chain at boot. Distinct from FAM-U hardware anchors (physical cell
 * state): HAR seals the firmware image identity and HAL version at the moment
 * the RTOS boots and first accesses the PCM bank.
 *
 * HAR-n = HMAC(key,
 *   firmwareHash ∥ halVersion ∥ bootEpoch ∥ cellBankId ∥ issuedAt ∥ prevHarTag)
 *
 * HAR.1: firmware binding — different firmwareHash → different tag
 * HAR.2: epoch binding — bootEpoch ties the receipt to a specific wear moment
 * HAR.3: bank binding — cellBankId scopes the receipt to a specific PCM bank
 *
 * Maps IEC 62443-4-2 SR 3.3 (hardware integrity), DO-178C §6.4.4 (executable
 * object code verification), and IEC 61508-3 §7.4.7 (version identification).
 *
 * HONESTY BOUNDARY:
 *   firmwareHash and bootEpoch are caller-asserted. No direct HAL access.
 *   Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import { harReceiptsTable, type HarReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_HAR_TAG = "0".repeat(64);
const HAR_LOCK_KEY = 0x48415200n; // "HAR\0"

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function harHmac(
  key: Buffer,
  payload: {
    firmwareHash: string;
    halVersion: string;
    bootEpoch: number;
    cellBankId: string;
    issuedAt: string;
    prevHarTag: string;
  },
): string {
  const msg = [
    payload.firmwareHash, payload.halVersion, String(payload.bootEpoch),
    payload.cellBankId, payload.issuedAt, payload.prevHarTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordHarReceipt(input: {
  firmwareHash: string;
  halVersion: string;
  bootEpoch: number;
  cellBankId: string;
}): Promise<HarReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${HAR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(harReceiptsTable)
      .orderBy(desc(harReceiptsTable.harSerial))
      .limit(1);

    const prevHarTag = prev[0]?.harTag ?? GENESIS_HAR_TAG;
    const nextSerial = (prev[0]?.harSerial ?? 0) + 1;

    const harTag = key
      ? harHmac(key, { ...input, issuedAt, prevHarTag })
      : null;

    const [row] = await tx
      .insert(harReceiptsTable)
      .values({
        harSerial: nextSerial,
        ...input,
        harTag,
        prevHarTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getHarChain(limit = 50): Promise<HarReceipt[]> {
  return db.select().from(harReceiptsTable).orderBy(desc(harReceiptsTable.harSerial)).limit(limit);
}
