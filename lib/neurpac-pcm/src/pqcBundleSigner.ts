/**
 * PCM-LXV browser-safe primitive: PQC Compliance Bundle Signer
 * ─────────────────────────────────────────────────────────────
 * Signs an arbitrary UTF-8 payload with ML-DSA-65 (FIPS 204).
 * Used by the NeurPac testbed runner for PCM-LXV PQCB property checks.
 *
 * Reuses the same ml_dsa65 primitive already present for PLPC/LWQP.
 */

import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";

function toHex(b: Uint8Array): string {
  return Array.from(b)
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}
function fromHex(h: string): Uint8Array {
  const buf = new Uint8Array(h.length / 2);
  for (let i = 0; i < h.length; i += 2) {
    buf[i / 2] = parseInt(h.slice(i, i + 2), 16);
  }
  return buf;
}

export interface PqcbBundle {
  cbChainHead: string;  // hex sha256 of CB chain state
  bundleDigest: string; // hex sha256 of all receipt IDs
  modelId: string;
  issuedAt: string;
}

export interface PqcbSignResult {
  sigHex: string;
  publicKeyHex: string;
  publicKeyHash: string; // sha256(publicKeyHex bytes)
  signedPayload: string; // JSON of bundle
}

export async function sha256Hex(msg: string): Promise<string> {
  const enc = new TextEncoder();
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(msg));
  return toHex(new Uint8Array(buf));
}

export function generatePqcbSigningKeypair(): {
  secretKey: Uint8Array;
  publicKey: Uint8Array;
} {
  return ml_dsa65.keygen();
}

export async function signPqcbBundle(
  bundle: PqcbBundle,
  secretKey: Uint8Array,
  publicKey: Uint8Array,
): Promise<PqcbSignResult> {
  const payload = JSON.stringify(bundle);
  const msgBytes = new TextEncoder().encode(payload);
  const sig = ml_dsa65.sign(msgBytes, secretKey);
  const publicKeyHex = toHex(publicKey);
  const publicKeyHash = await sha256Hex(publicKeyHex);
  return {
    sigHex: toHex(sig),
    publicKeyHex,
    publicKeyHash,
    signedPayload: payload,
  };
}

export function verifyPqcbBundle(
  payload: string,
  sigHex: string,
  publicKeyHex: string,
): boolean {
  try {
    const msg = new TextEncoder().encode(payload);
    const sig = fromHex(sigHex);
    const pk = fromHex(publicKeyHex);
    return ml_dsa65.verify(sig, msg, pk);
  } catch {
    return false;
  }
}
