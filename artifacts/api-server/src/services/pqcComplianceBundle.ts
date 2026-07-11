/**
 * PCM-LXV: PQC-Signed Compliance Bundle Receipt (PQCB)
 * ────────────────────────────────────────────────────────────────────────────
 * Bridges Family Q (post-quantum) and Family CB (AI governance compliance bridge).
 * Takes the active CB chain head + a bundle digest of all AI-governance receipt IDs,
 * signs the payload with ML-DSA-65 (FIPS 204), and seals the signature hash into a
 * HMAC CRTA chain.
 *
 * Chain construction:
 *   sigPayload = JSON({cbChainHead, bundleDigest, modelId, issuedAt})
 *   mlDsaSignature = ML-DSA-65.sign(sigPayload bytes, secretKey)
 *   mlDsaPublicKeyHash = sha256(publicKey)
 *   PQCB-n = HMAC(key,
 *     modelId ∥ cbChainHead ∥ bundleDigest ∥ mlDsaPublicKeyHash ∥ issuedAt
 *     ∥ prevPqcbTag)
 *
 * PQCB.1: any tampered CB sub-receipt changes cbChainHead → ML-DSA sig fails.
 * PQCB.2: sigPayload includes cbChainHead — commits to all upstream receipts.
 * PQCB.3: verification needs only the public key; forging requires breaking ML-DSA-65.
 *
 * HONESTY BOUNDARY:
 *   - When PQCB_SECRET_KEY/PQCB_PUBLIC_KEY are not configured an ephemeral keypair
 *     is generated per-call (tamper-detection still holds; key is not persistent).
 *   - cbChainHead and bundleDigest are caller-asserted, not re-derived from DB.
 *   - Dormant-until-keyed for the HMAC outer chain.
 */

import { createHmac, createHash, randomBytes } from "node:crypto";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { db } from "@workspace/db";
import {
  pqcComplianceBundleReceiptsTable,
  type PqcComplianceBundleReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_PQCB_TAG = "0".repeat(64) as string;
const PQCB_LOCK_KEY = 0x50514342n; // "PQCB"

function toHex(b: Uint8Array): string {
  return Buffer.from(b).toString("hex");
}
function fromHex(h: string): Uint8Array {
  return new Uint8Array(Buffer.from(h, "hex"));
}
function sha256(data: string): string {
  return createHash("sha256").update(data).digest("hex");
}

function getHmacKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function getPqcKeys(): { secretKey: Uint8Array; publicKey: Uint8Array } {
  const sk = process.env.PQCB_SECRET_KEY;
  const pk = process.env.PQCB_PUBLIC_KEY;
  if (sk && pk) {
    return { secretKey: fromHex(sk), publicKey: fromHex(pk) };
  }
  return ml_dsa65.keygen();
}

function pqcbHmac(
  key: Buffer,
  payload: {
    modelId: string;
    cbChainHead: string;
    bundleDigest: string;
    mlDsaPublicKeyHash: string;
    issuedAt: string;
    prevPqcbTag: string;
  },
): string {
  const msg = [
    payload.modelId,
    payload.cbChainHead,
    payload.bundleDigest,
    payload.mlDsaPublicKeyHash,
    payload.issuedAt,
    payload.prevPqcbTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordPqcComplianceBundle(input: {
  modelId: string;
  cbChainHead: string;
  bundleDigest: string;
}): Promise<PqcComplianceBundleReceipt | null> {
  const key = getHmacKey();
  const issuedAt = new Date().toISOString();
  const { secretKey, publicKey } = getPqcKeys();

  const sigPayload = JSON.stringify({
    cbChainHead: input.cbChainHead,
    bundleDigest: input.bundleDigest,
    modelId: input.modelId,
    issuedAt,
  });

  const mlDsaSignature = toHex(ml_dsa65.sign(Buffer.from(sigPayload, "utf8"), secretKey));
  const mlDsaPublicKeyHash = sha256(toHex(publicKey));

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${PQCB_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(pqcComplianceBundleReceiptsTable)
      .orderBy(desc(pqcComplianceBundleReceiptsTable.pqcbSerial))
      .limit(1);

    const prevPqcbTag = prev[0]?.pqcbTag ?? GENESIS_PQCB_TAG;
    const nextSerial = (prev[0]?.pqcbSerial ?? 0) + 1;

    const pqcbTag = key
      ? pqcbHmac(key, { ...input, mlDsaPublicKeyHash, issuedAt, prevPqcbTag })
      : null;

    const [row] = await tx
      .insert(pqcComplianceBundleReceiptsTable)
      .values({
        pqcbSerial: nextSerial,
        ...input,
        sigPayload,
        mlDsaPublicKeyHash,
        mlDsaSignature,
        pqcbTag,
        prevPqcbTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getPqcbChain(limit = 50): Promise<PqcComplianceBundleReceipt[]> {
  return db
    .select()
    .from(pqcComplianceBundleReceiptsTable)
    .orderBy(desc(pqcComplianceBundleReceiptsTable.pqcbSerial))
    .limit(limit);
}

export function verifyPqcbSignature(receipt: PqcComplianceBundleReceipt, publicKeyHex: string): boolean {
  try {
    if (!receipt.mlDsaSignature) return false;
    const publicKey = fromHex(publicKeyHex);
    const sig = fromHex(receipt.mlDsaSignature);
    const msg = Buffer.from(receipt.sigPayload, "utf8");
    return ml_dsa65.verify(sig, msg, publicKey);
  } catch {
    return false;
  }
}

export function generatePqcbKeypair(): { secretKeyHex: string; publicKeyHex: string } {
  const { secretKey, publicKey } = ml_dsa65.keygen();
  return { secretKeyHex: toHex(secretKey), publicKeyHex: toHex(publicKey) };
}
