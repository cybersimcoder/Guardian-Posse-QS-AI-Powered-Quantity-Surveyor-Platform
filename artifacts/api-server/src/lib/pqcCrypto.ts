// ─── Post-quantum crypto primitives (NIST FIPS 203/204) ─────────────────────
//
// Real ML-KEM-768 (FIPS 203, key encapsulation) and ML-DSA-65 (FIPS 204,
// digital signature) implementations from @noble/post-quantum — a pure-JS,
// independently audited library with no native/WASM dependency. This module
// is the standalone primitive layer; it does not by itself change any live
// signing path (see auditKeyAuthority.ts for the dormant-until-configured
// hybrid overlay that consumes it).
//
// HONEST SCOPE — what this is and is NOT:
//   * These ARE the NIST-standardized post-quantum algorithms (ML-KEM-768 /
//     ML-DSA-65), not a placeholder or a classical algorithm relabeled. Key
//     sizes and round-trip behavior match the FIPS 203/204 test vectors the
//     library ships with.
//   * @noble/post-quantum is NOT a FIPS-140 validated cryptographic MODULE.
//     No CMVP certificate exists for it. That is a distinct claim from "the
//     algorithm is the NIST PQC standard" — this module is honest about
//     which of those two claims it can make (the former, not the latter).
//   * This module has no state and touches no live audit/session data by
//     itself. It becomes part of the running system's authenticated-origin
//     path only where a caller explicitly wires it in (currently: the opt-in
//     hybrid overlay in auditKeyAuthority.ts, off by default).
//   * No key custody/rotation story exists yet for PQC keys beyond what the
//     caller provides — this module is the primitive, not a KMS.

import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";

export const PQC_KEM_ALG = "ML-KEM-768" as const;
export const PQC_SIG_ALG = "ML-DSA-65" as const;

export interface KemKeyPair {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

export interface SigKeyPair {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

export interface KemEncapResult {
  /** Ciphertext to send to the key-pair owner. */
  cipherText: Uint8Array;
  /** Shared secret derived by the encapsulating party. */
  sharedSecret: Uint8Array;
}

/** Generate a fresh ML-KEM-768 key encapsulation key pair. */
export function kemGenerateKeyPair(seed?: Uint8Array): KemKeyPair {
  const kp = seed ? ml_kem768.keygen(seed) : ml_kem768.keygen();
  return { publicKey: kp.publicKey, secretKey: kp.secretKey };
}

/** Encapsulate a fresh shared secret against a recipient's ML-KEM-768 public key. */
export function kemEncapsulate(recipientPublicKey: Uint8Array): KemEncapResult {
  const { cipherText, sharedSecret } = ml_kem768.encapsulate(recipientPublicKey);
  return { cipherText, sharedSecret };
}

/** Recover the shared secret from a ciphertext using the recipient's secret key. */
export function kemDecapsulate(cipherText: Uint8Array, secretKey: Uint8Array): Uint8Array {
  return ml_kem768.decapsulate(cipherText, secretKey);
}

/** Generate a fresh ML-DSA-65 signing key pair. */
export function sigGenerateKeyPair(seed?: Uint8Array): SigKeyPair {
  const kp = seed ? ml_dsa65.keygen(seed) : ml_dsa65.keygen();
  return { publicKey: kp.publicKey, secretKey: kp.secretKey };
}

/** Sign a message with ML-DSA-65. Returns the raw signature bytes. */
export function sigSign(message: Uint8Array, secretKey: Uint8Array): Uint8Array {
  return ml_dsa65.sign(message, secretKey);
}

/** Verify an ML-DSA-65 signature. Never throws — returns false on any malformed input. */
export function sigVerify(message: Uint8Array, signature: Uint8Array, publicKey: Uint8Array): boolean {
  try {
    return ml_dsa65.verify(signature, message, publicKey);
  } catch {
    return false;
  }
}

export function toHex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

export function fromHex(hex: string): Uint8Array {
  return new Uint8Array(Buffer.from(hex, "hex"));
}
