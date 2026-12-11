/**
 * PCM-LXVIII: RTOS PQC Key-Encapsulation Receipt (RPKER)
 * ────────────────────────────────────────────────────────────────────────────
 * The first cross-family (Q × R) receipt: binds an ML-KEM-768 key encapsulation
 * operation to an RTOS task context from a prior RTCR chain. The shared secret
 * HASH is sealed — the secret itself is never stored or transmitted.
 *
 * Chain construction:
 *   { ciphertext, sharedSecret } = mlKem768.encaps(publicKey)
 *   recovered = mlKem768.decaps(ciphertext, secretKey)          // round-trip verify
 *   sharedSecretHash = sha256(sharedSecret)
 *   mlKemPublicKeyHash = sha256(publicKey bytes)
 *   kemNonce = hex(randomBytes(16))                             // proves fresh KEM
 *   RPKER-n = HMAC(key,
 *     taskId ∥ rtcrChainHead ∥ mlKemPublicKeyHash ∥ sharedSecretHash
 *     ∥ kemNonce ∥ issuedAt ∥ prevRpkerTag)
 *
 * RPKER.1: KEM-CRTA binding — shared-secret hash in HMAC material;
 *          secret itself is never stored.
 * RPKER.2: task-context binding — taskId and rtcrChainHead bind this receipt to
 *          a specific prior RTCR chain head.
 * RPKER.3: kemNonce distinguishes records. It is not independent proof of a
 *          fresh encapsulation, forward secrecy or a live encrypted channel.
 *
 * Maps EO 14144 (PQC migration), NSM-10 CNSA 2.0, IEC 61508 §12 cryptographic
 * key management for SIL-2 systems, DO-178C §6.3.4 partition crypto.
 *
 * HONESTY BOUNDARY:
 *   - taskId and rtcrChainHead are caller-asserted; the service does not re-query
 *     the RTCR table to verify that taskId matches.
 *   - An ephemeral ML-KEM-768 keypair is generated per call. No persistent
 *     recipient key or authenticated live RTOS channel is established here.
 *   - Dormant-until-keyed for the HMAC outer chain.
 */

import { createHmac, createHash, randomBytes } from "node:crypto";
import { kemDecapsulate, kemEncapsulate, kemGenerateKeyPair } from "../lib/pqcCrypto.js";
import { db } from "@workspace/db";
import {
  rtosPqcKemReceiptsTable,
  type RtosPqcKemReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_RPKER_TAG = "0".repeat(64) as string;
const RPKER_LOCK_KEY = 0x52504b45n; // "RPKE"

function toHex(b: Uint8Array): string {
  return Buffer.from(b).toString("hex");
}
function sha256(data: Uint8Array | string): string {
  return createHash("sha256").update(data).digest("hex");
}
function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

export interface RpkerKemResult {
  mlKemPublicKeyHash: string;
  sharedSecretHash: string;
  kemNonce: string;
  roundTripOk: boolean;
}

export async function runMlKemRoundTrip(): Promise<RpkerKemResult> {
  const { secretKey, publicKey } = kemGenerateKeyPair();
  const { cipherText, sharedSecret } = kemEncapsulate(publicKey);
  const recovered = kemDecapsulate(cipherText, secretKey);

  const kemNonce = randomBytes(16).toString("hex");
  const mlKemPublicKeyHash = sha256(publicKey);
  const sharedSecretHash = sha256(sharedSecret);
  const roundTripOk = toHex(recovered) === toHex(sharedSecret);

  return { mlKemPublicKeyHash, sharedSecretHash, kemNonce, roundTripOk };
}

function rpkerHmac(
  key: Buffer,
  payload: {
    taskId: string;
    rtcrChainHead: string;
    mlKemPublicKeyHash: string;
    sharedSecretHash: string;
    kemNonce: string;
    issuedAt: string;
    prevRpkerTag: string;
  },
): string {
  const msg = [
    payload.taskId,
    payload.rtcrChainHead,
    payload.mlKemPublicKeyHash,
    payload.sharedSecretHash,
    payload.kemNonce,
    payload.issuedAt,
    payload.prevRpkerTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordRtosPqcKem(input: {
  taskId: string;
  rtcrChainHead: string;
}): Promise<RtosPqcKemReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const kem = await runMlKemRoundTrip();
  if (!kem.roundTripOk) {
    throw new Error("ML-KEM-768 round-trip failed; no RTOS KEM receipt was recorded");
  }

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${RPKER_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(rtosPqcKemReceiptsTable)
      .orderBy(desc(rtosPqcKemReceiptsTable.rpkerSerial))
      .limit(1);

    const prevRpkerTag = prev[0]?.rpkerTag ?? GENESIS_RPKER_TAG;
    const nextSerial = (prev[0]?.rpkerSerial ?? 0) + 1;

    const rpkerTag = key
      ? rpkerHmac(key, { ...input, ...kem, issuedAt, prevRpkerTag })
      : null;

    const [row] = await tx
      .insert(rtosPqcKemReceiptsTable)
      .values({
        rpkerSerial: nextSerial,
        taskId: input.taskId,
        rtcrChainHead: input.rtcrChainHead,
        mlKemPublicKeyHash: kem.mlKemPublicKeyHash,
        sharedSecretHash: kem.sharedSecretHash,
        kemNonce: kem.kemNonce,
        rpkerTag,
        prevRpkerTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getRpkerChain(limit = 50): Promise<RtosPqcKemReceipt[]> {
  return db
    .select()
    .from(rtosPqcKemReceiptsTable)
    .orderBy(desc(rtosPqcKemReceiptsTable.rpkerSerial))
    .limit(limit);
}
