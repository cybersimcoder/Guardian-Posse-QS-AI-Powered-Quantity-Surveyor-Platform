/**
 * PCM-LXVIII browser-safe primitive: RTOS PQC KEM Round-Trip
 * ────────────────────────────────────────────────────────────
 * Runs a single ML-KEM-768 keygen + encapsulate + decapsulate round-trip and
 * returns the public key hash, shared-secret hash, and a random nonce.
 * The actual shared secret is never returned — only its sha256 hash.
 * Used by the Nucleus testbed runner for PCM-LXVIII RPKER property checks.
 */

import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";

function toHex(b: Uint8Array): string {
  return Array.from(b)
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256Hex(data: Uint8Array): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new Uint8Array(data));
  return toHex(new Uint8Array(buf));
}

async function randomHex(bytes: number): Promise<string> {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return toHex(buf);
}

export interface RpkerRoundResult {
  mlKemPublicKeyHash: string;  // sha256(publicKey bytes)
  sharedSecretHash: string;    // sha256(sharedSecret) — secret never returned
  kemNonce: string;            // random 16-byte hex, proves fresh KEM
  roundTripOk: boolean;        // encaps then decaps recovers same shared secret
}

export async function runMlKem768RoundTrip(): Promise<RpkerRoundResult> {
  const { secretKey, publicKey } = ml_kem768.keygen();
  const { cipherText, sharedSecret } = ml_kem768.encapsulate(publicKey);
  const recovered = ml_kem768.decapsulate(cipherText, secretKey);

  const mlKemPublicKeyHash = await sha256Hex(publicKey);
  const sharedSecretHash = await sha256Hex(sharedSecret);
  const kemNonce = await randomHex(16);
  const roundTripOk = toHex(recovered) === toHex(sharedSecret);

  return { mlKemPublicKeyHash, sharedSecretHash, kemNonce, roundTripOk };
}
