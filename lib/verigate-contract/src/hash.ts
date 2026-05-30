import { canonicalize } from "./canonical.js";
import { sha256hex } from "./sha256.js";
import type { PayloadEnvelope, UnsignedReceipt } from "./schemas.js";

/** SHA-256 over the canonicalized decoded payload. */
export function hashInput(envelope: PayloadEnvelope): string {
  return sha256hex(canonicalize(envelope));
}

/**
 * Compute a receipt's integrity digest: SHA-256 over the canonicalized receipt
 * body (every field except the digest).
 *
 * IMPORTANT: this is a non-keyed checksum — tamper-EVIDENCE, not authentication.
 * It detects accidental corruption in transit, but anyone can recompute it, so
 * it is forgeable and must NOT be relied on as proof of origin. Real authenticity
 * (per-node Ed25519 signing) is future work. The core deep-check does not trust
 * this digest for its verdict; it re-derives the verdict from the payload.
 */
export function digestReceipt(body: UnsignedReceipt): string {
  return sha256hex(canonicalize(body));
}

/** True if a receipt's digest matches a fresh digest of its body (untampered). */
export function verifyReceiptDigest(
  receipt: { digest: string } & UnsignedReceipt,
): boolean {
  const { digest, ...body } = receipt;
  return digestReceipt(body) === digest;
}
