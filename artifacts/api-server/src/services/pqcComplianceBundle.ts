/**
 * PCM-LXV: PQC-Signed Compliance Bundle Receipt (PQCB)
 * ────────────────────────────────────────────────────────────────────────────
 * Bridges Family Q (post-quantum) and Family CB (AI governance compliance bridge).
 * Takes the active CB chain head + a bundle digest of all AI-governance receipt IDs,
 * signs the payload with ML-DSA-65 (FIPS 204), and seals the signature hash into a
 * HMAC CRTA chain.
 *
 * Chain construction:
 *   sigPayload = JSON({cbChainHead, bundleDigest, modelId, issuedAt, mlDsaPublicKey})
 *   mlDsaSignature = ML-DSA-65.sign(sigPayload bytes, secretKey)
 *   mlDsaPublicKeyHash = sha256(publicKey)
 *   PQCB-n = "2:" + HMAC(key,
 *     serial ∥ modelId ∥ cbChainHead ∥ bundleDigest ∥ publicKeyHash ∥ issuedAt
 *     ∥ prevTag ∥ signature ∥ full signed payload)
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

import { createHmac, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { sigGenerateKeyPair, sigSign, sigVerify } from "../lib/pqcCrypto.js";
import { db } from "@workspace/db";
import {
  pqcComplianceBundleReceiptsTable,
  type PqcComplianceBundleReceipt,
} from "@workspace/db/schema";
import { asc, desc, gt, sql } from "drizzle-orm";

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

export function validatePqcbKeyPair(
  secretHex: string,
  publicHex: string,
): { secretKey: Uint8Array; publicKey: Uint8Array } {
  const secretKey = fromHex(secretHex);
  const publicKey = fromHex(publicHex);
  if (secretKey.length !== 4032 || publicKey.length !== 1952) {
    throw new Error("configured PQCB key material does not match ML-DSA-65 key sizes");
  }
  const probe = Buffer.from("guardian-posse-pqcb-key-pair-check", "utf8");
  const signature = sigSign(probe, secretKey);
  if (!sigVerify(probe, signature, publicKey)) {
    throw new Error("configured PQCB public and secret keys are not a matching pair");
  }
  return { secretKey, publicKey };
}

function getPqcKeys(): { secretKey: Uint8Array; publicKey: Uint8Array } {
  const sk = process.env.PQCB_SECRET_KEY;
  const pk = process.env.PQCB_PUBLIC_KEY;
  if (!sk && !pk) {
    const productionPosture =
      process.env.NODE_ENV === "production"
      || (process.env.ENCLAVE_POSTURE_MODE ?? "").trim().toLowerCase() === "production";
    if (productionPosture || process.env.PQCB_REQUIRE_PERSISTENT_KEY === "1") {
      throw new Error("production PQCB signing requires PQCB_SECRET_KEY and PQCB_PUBLIC_KEY");
    }
    return sigGenerateKeyPair();
  }
  if (!sk || !pk) {
    throw new Error("PQCB_SECRET_KEY and PQCB_PUBLIC_KEY must be configured together");
  }
  return validatePqcbKeyPair(sk, pk);
}

function legacyPqcbHmac(
  key: Buffer,
  payload: Pick<
    PqcComplianceBundleReceipt,
    "modelId" | "cbChainHead" | "bundleDigest" | "mlDsaPublicKeyHash" | "issuedAt" | "prevPqcbTag"
  >,
): string {
  return createHmac("sha256", key).update([
    payload.modelId,
    payload.cbChainHead,
    payload.bundleDigest,
    payload.mlDsaPublicKeyHash,
    payload.issuedAt,
    payload.prevPqcbTag,
  ].join("\x00")).digest("hex");
}

function legacySnapshot(receipt: PqcComplianceBundleReceipt): Record<string, unknown> {
  return {
    pqcbSerial: receipt.pqcbSerial,
    modelId: receipt.modelId,
    cbChainHead: receipt.cbChainHead,
    bundleDigest: receipt.bundleDigest,
    sigPayload: receipt.sigPayload,
    mlDsaPublicKeyHash: receipt.mlDsaPublicKeyHash,
    mlDsaSignature: receipt.mlDsaSignature,
    pqcbTag: receipt.pqcbTag,
    prevPqcbTag: receipt.prevPqcbTag,
    keyed: receipt.keyed,
    issuedAt: receipt.issuedAt,
  };
}

function legacyHistoryDigest(receipts: PqcComplianceBundleReceipt[]): string {
  return sha256(JSON.stringify(receipts.map(legacySnapshot)));
}

function pqcbHmac(
  key: Buffer,
  payload: {
    pqcbSerial: number;
    modelId: string;
    cbChainHead: string;
    bundleDigest: string;
    mlDsaPublicKeyHash: string;
    issuedAt: string;
    prevPqcbTag: string;
    mlDsaSignature: string;
    sigPayload: string;
  },
): string {
  const msg = [
    String(payload.pqcbSerial),
    payload.modelId,
    payload.cbChainHead,
    payload.bundleDigest,
    payload.mlDsaPublicKeyHash,
    payload.issuedAt,
    payload.prevPqcbTag,
    payload.mlDsaSignature,
    payload.sigPayload,
  ].join("\x00");
  return `2:${createHmac("sha256", key).update(msg).digest("hex")}`;
}

export async function recordPqcComplianceBundle(input: {
  modelId: string;
  cbChainHead: string;
  bundleDigest: string;
}): Promise<PqcComplianceBundleReceipt | null> {
  const key = getHmacKey();
  const issuedAt = new Date().toISOString();
  const { secretKey, publicKey } = getPqcKeys();
  const publicKeyHex = toHex(publicKey);
  const mlDsaPublicKeyHash = sha256(publicKeyHex);

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${PQCB_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(pqcComplianceBundleReceiptsTable)
      .orderBy(desc(pqcComplianceBundleReceiptsTable.pqcbSerial))
      .limit(1);

    const prevPqcbTag = prev[0]?.pqcbTag ?? GENESIS_PQCB_TAG;
    const nextSerial = (prev[0]?.pqcbSerial ?? 0) + 1;
    let legacyTransition: { count: number; digest: string } | undefined;
    if (prev[0] && !prevPqcbTag.startsWith("2:")) {
      const legacyRows = await tx
        .select()
        .from(pqcComplianceBundleReceiptsTable)
        .orderBy(asc(pqcComplianceBundleReceiptsTable.pqcbSerial));
      legacyTransition = {
        count: legacyRows.length,
        digest: legacyHistoryDigest(legacyRows),
      };
    }
    const sigPayload = JSON.stringify({
      cbChainHead: input.cbChainHead,
      bundleDigest: input.bundleDigest,
      modelId: input.modelId,
      issuedAt,
      mlDsaPublicKey: publicKeyHex,
      ...(legacyTransition ? { legacyTransition } : {}),
    });
    const mlDsaSignature = toHex(sigSign(Buffer.from(sigPayload, "utf8"), secretKey));

    const pqcbTag = key
      ? pqcbHmac(key, {
          pqcbSerial: nextSerial,
          ...input,
          mlDsaPublicKeyHash,
          issuedAt,
          prevPqcbTag,
          mlDsaSignature,
          sigPayload,
        })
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

export interface PqcbChainVerification {
  valid: boolean;
  verifiable: boolean;
  count: number;
  brokenAt: number;
  truncated: boolean;
  headTag: string | null;
  legacyCount: number;
  assuranceStartSerial: number | null;
  fullyPqcVerified: boolean;
  legacyPqcStatus: "none" | "snapshot-bound-signatures-unverified";
  reason: string;
  scope: string;
}

const PQCB_CHAIN_SCOPE =
  "verifies serial continuity, genesis/previous-tag linkage, and every keyed HMAC; " +
  "external head anchoring is still required to detect removal of the newest rows";

export function verifyPqcbChain(
  receipts: PqcComplianceBundleReceipt[],
  explicitKey?: string,
): PqcbChainVerification {
  const ordered = [...receipts].sort((a, b) => a.pqcbSerial - b.pqcbSerial);
  const key = explicitKey && explicitKey.length >= 32 ? Buffer.from(explicitKey, "utf8") : getHmacKey();
  const base = {
    count: ordered.length,
    truncated: false,
    headTag: ordered.at(-1)?.pqcbTag ?? null,
    legacyCount: 0,
    assuranceStartSerial: null,
    fullyPqcVerified: false,
    legacyPqcStatus: "none" as const,
    scope: PQCB_CHAIN_SCOPE,
  };
  if (ordered.length === 0) {
    return { ...base, valid: false, verifiable: false, brokenAt: -1, reason: "PQCB chain is empty" };
  }
  if (!key) {
    return {
      ...base,
      valid: false,
      verifiable: false,
      brokenAt: -1,
      reason: "COMPLIANCE_RECEIPT_KEY is unavailable — PQCB HMAC chain cannot be verified",
    };
  }

  let expectedPrevTag = GENESIS_PQCB_TAG;
  let expectedSerial = 1;
  const legacyReceipts: PqcComplianceBundleReceipt[] = [];
  let sawV2 = false;
  let assuranceStartSerial: number | null = null;
  for (let i = 0; i < ordered.length; i += 1) {
    const receipt = ordered[i];
    if (receipt.pqcbSerial !== expectedSerial) {
      return {
        ...base,
        valid: false,
        verifiable: true,
        brokenAt: i,
        reason: `PQCB serial discontinuity: expected ${expectedSerial}, found ${receipt.pqcbSerial}`,
      };
    }
    if (!receipt.keyed || !receipt.pqcbTag) {
      return {
        ...base,
        valid: false,
        verifiable: true,
        brokenAt: i,
        reason: `PQCB-${receipt.pqcbSerial} is not keyed`,
      };
    }
    if (receipt.prevPqcbTag !== expectedPrevTag) {
      return {
        ...base,
        valid: false,
        verifiable: true,
        brokenAt: i,
        reason: `PQCB-${receipt.pqcbSerial} previous-tag linkage mismatch`,
      };
    }
    if (!receipt.pqcbTag.startsWith("2:")) {
      if (sawV2) {
        return {
          ...base,
          legacyCount: legacyReceipts.length,
          assuranceStartSerial,
          valid: false,
          verifiable: true,
          brokenAt: i,
          reason: `PQCB-${receipt.pqcbSerial} reverts to legacy chain tag v1 after v2 assurance began`,
        };
      }
      const expectedLegacyTag = legacyPqcbHmac(key, receipt);
      const expected = Buffer.from(expectedLegacyTag, "hex");
      const actual = /^[0-9a-f]{64}$/i.test(receipt.pqcbTag)
        ? Buffer.from(receipt.pqcbTag, "hex")
        : Buffer.alloc(0);
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
        return {
          ...base,
          legacyCount: legacyReceipts.length,
          assuranceStartSerial,
          valid: false,
          verifiable: true,
          brokenAt: i,
          reason: `PQCB-${receipt.pqcbSerial} legacy HMAC mismatch`,
        };
      }
      legacyReceipts.push(receipt);
      expectedPrevTag = receipt.pqcbTag;
      expectedSerial += 1;
      continue;
    }

    if (!sawV2) {
      sawV2 = true;
      assuranceStartSerial = receipt.pqcbSerial;
      if (legacyReceipts.length > 0) {
        let transition: unknown;
        try {
          transition = (JSON.parse(receipt.sigPayload) as Record<string, unknown>).legacyTransition;
        } catch {
          transition = null;
        }
        const expectedTransition = {
          count: legacyReceipts.length,
          digest: legacyHistoryDigest(legacyReceipts),
        };
        const actualTransition = transition as Partial<typeof expectedTransition> | null;
        if (
          !actualTransition
          || actualTransition.count !== expectedTransition.count
          || actualTransition.digest !== expectedTransition.digest
        ) {
          return {
            ...base,
            legacyCount: legacyReceipts.length,
            assuranceStartSerial,
            valid: false,
            verifiable: true,
            brokenAt: i,
            reason: `PQCB-${receipt.pqcbSerial} does not carry a valid signed v1-to-v2 history transition`,
          };
        }
      }
    }
    const expectedTag = pqcbHmac(key, {
      pqcbSerial: receipt.pqcbSerial,
      modelId: receipt.modelId,
      cbChainHead: receipt.cbChainHead,
      bundleDigest: receipt.bundleDigest,
      mlDsaPublicKeyHash: receipt.mlDsaPublicKeyHash,
      issuedAt: receipt.issuedAt,
      prevPqcbTag: receipt.prevPqcbTag,
      mlDsaSignature: receipt.mlDsaSignature ?? "",
      sigPayload: receipt.sigPayload,
    });
    const receiptVerification = verifyPqcbReceipt(receipt);
    if (!receiptVerification.valid) {
      return {
        ...base,
        valid: false,
        verifiable: true,
        brokenAt: i,
        reason: `PQCB-${receipt.pqcbSerial} signature evidence invalid: ${receiptVerification.reason}`,
      };
    }
    const expected = Buffer.from(expectedTag.slice(2), "hex");
    const actual = /^2:[0-9a-f]{64}$/i.test(receipt.pqcbTag)
      ? Buffer.from(receipt.pqcbTag.slice(2), "hex")
      : Buffer.alloc(0);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      return {
        ...base,
        valid: false,
        verifiable: true,
        brokenAt: i,
        reason: `PQCB-${receipt.pqcbSerial} HMAC mismatch`,
      };
    }
    expectedPrevTag = receipt.pqcbTag;
    expectedSerial += 1;
  }
  if (!sawV2) {
    return {
      ...base,
      legacyCount: legacyReceipts.length,
      assuranceStartSerial: null,
      fullyPqcVerified: false,
      legacyPqcStatus: "snapshot-bound-signatures-unverified",
      valid: false,
      verifiable: true,
      brokenAt: -1,
      reason: "PQCB history contains only legacy v1 tags; issue a v2 transition receipt before trusting it as full PQC evidence",
    };
  }
  return {
    ...base,
    legacyCount: legacyReceipts.length,
    assuranceStartSerial,
    fullyPqcVerified: legacyReceipts.length === 0,
    legacyPqcStatus: legacyReceipts.length > 0
      ? "snapshot-bound-signatures-unverified"
      : "none",
    valid: true,
    verifiable: true,
    brokenAt: -1,
    reason: legacyReceipts.length > 0
      ? `PQCB v2 assurance verified from serial ${assuranceStartSerial}; the transition binds a snapshot of ${legacyReceipts.length} legacy rows but does NOT retrospectively verify their PQC signatures`
      : `PQCB chain verified end to end (${ordered.length} v2 receipts)`,
  };
}

async function loadPqcbHistory(
  batchSize = 2000,
  hardMax = 200_000,
): Promise<{ receipts: PqcComplianceBundleReceipt[]; truncated: boolean }> {
  const receipts: PqcComplianceBundleReceipt[] = [];
  let lastSerial = 0;
  let truncated = false;
  for (;;) {
    const page = await db
      .select()
      .from(pqcComplianceBundleReceiptsTable)
      .where(gt(pqcComplianceBundleReceiptsTable.pqcbSerial, lastSerial))
      .orderBy(asc(pqcComplianceBundleReceiptsTable.pqcbSerial))
      .limit(batchSize);
    if (page.length === 0) break;
    receipts.push(...page);
    lastSerial = page[page.length - 1].pqcbSerial;
    if (page.length < batchSize) break;
    if (receipts.length >= hardMax) {
      truncated = true;
      break;
    }
  }
  return { receipts, truncated };
}

export interface PqcbChainState {
  count: number;
  headTag: string | null;
  tags: (string | null)[];
  truncated: boolean;
}

function stateFromHistory(
  receipts: PqcComplianceBundleReceipt[],
  truncated: boolean,
): PqcbChainState {
  return {
    count: receipts.length,
    headTag: receipts.at(-1)?.pqcbTag ?? null,
    tags: receipts.map((receipt) => receipt.pqcbTag),
    truncated,
  };
}

export async function loadPqcbChainState(
  batchSize = 2000,
  hardMax = 200_000,
): Promise<PqcbChainState> {
  const { receipts, truncated } = await loadPqcbHistory(batchSize, hardMax);
  return stateFromHistory(receipts, truncated);
}

export interface VerifiedPqcbSnapshot {
  verification: PqcbChainVerification;
  state: PqcbChainState;
}

export async function loadVerifiedPqcbSnapshot(
  batchSize = 2000,
  hardMax = 200_000,
): Promise<VerifiedPqcbSnapshot> {
  const { receipts, truncated } = await loadPqcbHistory(batchSize, hardMax);
  const state = stateFromHistory(receipts, truncated);
  const base = verifyPqcbChain(receipts);
  const verification = truncated
    ? {
        ...base,
        valid: false,
        truncated: true,
        reason: "PQCB chain exceeds the verification cap — partial history is indeterminate, not valid",
      }
    : base;
  return { verification, state };
}

export async function loadAndVerifyPqcbChain(
  batchSize = 2000,
  hardMax = 200_000,
): Promise<PqcbChainVerification> {
  return (await loadVerifiedPqcbSnapshot(batchSize, hardMax)).verification;
}

export interface PqcbVerificationResult {
  valid: boolean;
  signatureValid: boolean;
  keyBindingValid: boolean;
  payloadBindingValid: boolean;
  authoritative: boolean;
  trustLevel: "configured-authority" | "caller-supplied" | "self-signed";
  reason: string;
}

function trustedPqcbKeyHashes(): Set<string> {
  const hashes = new Set<string>();
  const candidates: string[] = [];
  if (process.env.PQCB_PUBLIC_KEY) candidates.push(process.env.PQCB_PUBLIC_KEY);
  const ring = process.env.PQCB_TRUSTED_PUBLIC_KEYS;
  if (ring) {
    try {
      const parsed = JSON.parse(ring) as unknown;
      if (Array.isArray(parsed)) {
        for (const value of parsed) if (typeof value === "string") candidates.push(value);
      }
    } catch {
      // Malformed trust configuration yields no additional trusted identities.
    }
  }
  for (const candidate of candidates) {
    try {
      const normalized = toHex(fromHex(candidate));
      if (normalized.length === 3904) hashes.add(sha256(normalized));
    } catch {
      // Ignore malformed verification-only keys; they never become trusted.
    }
  }
  return hashes;
}

function payloadMatchesReceipt(receipt: PqcComplianceBundleReceipt): boolean {
  try {
    const payload = JSON.parse(receipt.sigPayload) as Record<string, unknown>;
    return payload.cbChainHead === receipt.cbChainHead
      && payload.bundleDigest === receipt.bundleDigest
      && payload.modelId === receipt.modelId
      && payload.issuedAt === receipt.issuedAt;
  } catch {
    return false;
  }
}

/**
 * Verify the ML-DSA signature, bind the supplied public key to the fingerprint
 * persisted on the receipt, and confirm the signed payload matches the receipt
 * fields callers will rely on.
 */
export function verifyPqcbReceipt(
  receipt: PqcComplianceBundleReceipt,
  publicKeyHex?: string,
): PqcbVerificationResult {
  try {
    if (!receipt.mlDsaSignature) {
      return {
        valid: false,
        signatureValid: false,
        keyBindingValid: false,
        payloadBindingValid: payloadMatchesReceipt(receipt),
        authoritative: false,
        trustLevel: publicKeyHex ? "caller-supplied" : "self-signed",
        reason: "receipt carries no ML-DSA-65 signature",
      };
    }
    const payload = JSON.parse(receipt.sigPayload) as Record<string, unknown>;
    const embeddedPublicKey = typeof payload.mlDsaPublicKey === "string"
      ? payload.mlDsaPublicKey
      : undefined;
    const verificationPublicKeyHex =
      publicKeyHex
      ?? embeddedPublicKey
      ?? process.env.PQCB_PUBLIC_KEY;
    if (!verificationPublicKeyHex) {
      return {
        valid: false,
        signatureValid: false,
        keyBindingValid: false,
        payloadBindingValid: payloadMatchesReceipt(receipt),
        authoritative: false,
        trustLevel: publicKeyHex ? "caller-supplied" : "self-signed",
        reason: "receipt does not embed a verification key and none was supplied",
      };
    }
    if (publicKeyHex && embeddedPublicKey && toHex(fromHex(publicKeyHex)) !== toHex(fromHex(embeddedPublicKey))) {
      return {
        valid: false,
        signatureValid: false,
        keyBindingValid: false,
        payloadBindingValid: payloadMatchesReceipt(receipt),
        authoritative: false,
        trustLevel: "caller-supplied",
        reason: "supplied public key does not match the signed embedded verification key",
      };
    }
    const publicKey = fromHex(verificationPublicKeyHex);
    const sig = fromHex(receipt.mlDsaSignature);
    if (publicKey.length !== 1952 || sig.length !== 3309) {
      throw new Error("malformed ML-DSA-65 public key or signature");
    }
    const normalizedPublicKeyHex = toHex(publicKey);
    const keyBindingValid = sha256(normalizedPublicKeyHex) === receipt.mlDsaPublicKeyHash;
    const payloadBindingValid = payloadMatchesReceipt(receipt);
    const msg = Buffer.from(receipt.sigPayload, "utf8");
    const signatureValid = sigVerify(msg, sig, publicKey);
    const valid = signatureValid && keyBindingValid && payloadBindingValid;
    const authoritative = valid && trustedPqcbKeyHashes().has(receipt.mlDsaPublicKeyHash);
    const trustLevel = authoritative
      ? "configured-authority"
      : publicKeyHex
        ? "caller-supplied"
        : "self-signed";
    const failures = [
      !signatureValid && "ML-DSA-65 signature mismatch",
      !keyBindingValid && "public key does not match the receipt fingerprint",
      !payloadBindingValid && "signed payload does not match the receipt fields",
    ].filter(Boolean);
    return {
      valid,
      signatureValid,
      keyBindingValid,
      payloadBindingValid,
      authoritative,
      trustLevel,
      reason: valid
        ? authoritative
          ? "ML-DSA-65 signature, key fingerprint, payload binding, and configured signer identity verified"
          : `ML-DSA-65 signature is cryptographically self-consistent (${trustLevel}); signer identity is not pinned by server trust configuration`
        : failures.join("; "),
    };
  } catch {
    return {
      valid: false,
      signatureValid: false,
      keyBindingValid: false,
      payloadBindingValid: payloadMatchesReceipt(receipt),
      authoritative: false,
      trustLevel: publicKeyHex ? "caller-supplied" : "self-signed",
      reason: "malformed ML-DSA-65 public key or signature",
    };
  }
}

/** Backward-compatible boolean helper for existing callers. */
export function verifyPqcbSignature(receipt: PqcComplianceBundleReceipt, publicKeyHex: string): boolean {
  return verifyPqcbReceipt(receipt, publicKeyHex).valid;
}

export function generatePqcbKeypair(): { secretKeyHex: string; publicKeyHex: string } {
  const { secretKey, publicKey } = sigGenerateKeyPair();
  return { secretKeyHex: toHex(secretKey), publicKeyHex: toHex(publicKey) };
}
