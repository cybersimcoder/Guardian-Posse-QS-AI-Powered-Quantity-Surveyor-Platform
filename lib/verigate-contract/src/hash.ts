import { canonicalize } from "./canonical.js";
import { sha256hex } from "./sha256.js";
import type { PayloadEnvelope, UnsignedReceipt } from "./schemas.js";

/** SHA-256 over the canonicalized decoded payload. */
export function hashInput(envelope: PayloadEnvelope): string {
  return sha256hex(canonicalize(envelope));
}

/**
 * Sign a receipt: SHA-256 over the canonicalized receipt body (every field
 * except the signature). Recomputing this from a received receipt and comparing
 * is how the core verifies a receipt was not tampered with in transit.
 */
export function signReceipt(body: UnsignedReceipt): string {
  return sha256hex(canonicalize(body));
}

/** True if a receipt's signature matches a fresh signature of its body. */
export function verifyReceiptSignature(receipt: {
  signature: string;
} & UnsignedReceipt): boolean {
  const { signature, ...body } = receipt;
  return signReceipt(body) === signature;
}
