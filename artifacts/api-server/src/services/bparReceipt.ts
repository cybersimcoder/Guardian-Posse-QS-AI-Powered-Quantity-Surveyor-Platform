/**
 * PCM-XCVII: Boot Posture Attestation Receipt (BPAR) — rtosPCM FAM-Z
 * Cross-family CMMC bridge: seals device identity (IA), firmware hash (SI),
 * CNSA 2.0 algorithm boundary (SC), task capability scope (AC), and boot
 * audit anchor (AU) into a single CRTA chain at RTOS boot time.
 *
 * BPAR-n = HMAC(key, bparRoot ∥ issuedAt ∥ prevBparTag)
 * bparRoot = sha256(deviceId ∥ firmwareHash ∥ sorted(cryptoAlgorithms) ∥ sorted(authorizedCapabilities))
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { bparReceiptsTable, type BparReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_BPAR_TAG = "0".repeat(64);
const BPAR_LOCK_KEY = 0x42504152n; // "BPAR"

const CNSA_2_0_ALLOWLIST = new Set([
  "HMAC-SHA-256", "HMAC-SHA-384", "HMAC-SHA-512",
  "SHA-256", "SHA-384", "SHA-512",
  "AES-128", "AES-256",
  "ECDSA-P384", "RSA-4096",
  "ML-KEM-768", "ML-DSA-65", "SLH-DSA-128s",
]);

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function buildBparRoot(
  deviceId: string,
  firmwareHash: string,
  cryptoAlgorithms: string[],
  authorizedCapabilities: string[],
): string {
  const sortedAlgos = [...cryptoAlgorithms].sort();
  const sortedCaps = [...authorizedCapabilities].sort();
  const parts = [deviceId, firmwareHash, ...sortedAlgos, ...sortedCaps];
  return createHash("sha256").update(parts.join("\x00")).digest("hex");
}

function bparHmac(key: Buffer, payload: {
  bparRoot: string; issuedAt: string; prevBparTag: string;
}): string {
  const msg = [payload.bparRoot, payload.issuedAt, payload.prevBparTag].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordBparReceipt(input: {
  deviceId: string;
  firmwareHash: string;
  cryptoAlgorithms: string[];
  authorizedCapabilities: string[];
}): Promise<BparReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const sortedAlgos = [...input.cryptoAlgorithms].sort();
  const sortedCaps = [...input.authorizedCapabilities].sort();
  const algorithmBoundaryViolations = sortedAlgos.filter(a => !CNSA_2_0_ALLOWLIST.has(a));
  const bparRoot = buildBparRoot(input.deviceId, input.firmwareHash, input.cryptoAlgorithms, input.authorizedCapabilities);

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${BPAR_LOCK_KEY})`);
    const prev = await tx.select().from(bparReceiptsTable).orderBy(desc(bparReceiptsTable.bparSerial)).limit(1);
    const prevBparTag = prev[0]?.bparTag ?? GENESIS_BPAR_TAG;
    const nextSerial = (prev[0]?.bparSerial ?? 0) + 1;
    const bparTag = key ? bparHmac(key, { bparRoot, issuedAt, prevBparTag }) : null;
    const [row] = await tx.insert(bparReceiptsTable).values({
      bparSerial: nextSerial,
      deviceId: input.deviceId,
      firmwareHash: input.firmwareHash,
      cryptoAlgorithms: sortedAlgos,
      authorizedCapabilities: sortedCaps,
      bparRoot,
      algorithmBoundaryViolations,
      bparTag,
      prevBparTag,
      keyed: !!key,
      issuedAt,
    }).returning();
    return row ?? null;
  });
}

export async function getBparChain(limit = 50): Promise<BparReceipt[]> {
  return db.select().from(bparReceiptsTable).orderBy(desc(bparReceiptsTable.bparSerial)).limit(limit);
}
