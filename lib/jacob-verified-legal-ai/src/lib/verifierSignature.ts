// ─── In-browser verification of the published verifier-hash signature ─────────
//
// The /verify page already publishes the detached ed25519 signature, the public
// key, and a copy-paste Node command for offline checking. This module lets a
// non-technical auditor confirm the signature WITHOUT a terminal: it rebuilds the
// canonical signed message from the live hash list and verifies the signature
// with Web Crypto (SubtleCrypto Ed25519).
//
// HONESTY: the key used here is the COMMITTED public key bundled into this page
// at build time from version control (../../public/verifier-signing-key.pub.pem),
// NOT the `publicKeyPem` echoed by the live endpoint — trusting the served key
// would defeat the purpose. A PASS here confirms the SERVED hash list is signed
// by the committed key; it does NOT re-verify the bundled offline-verifier files
// themselves (you still recompute their sha256 to detect a doctored verifier).

import committedPublicKeyPemRaw from "../../public/verifier-signing-key.pub.pem?raw";
// The canonical signed-message construction is the SINGLE source of truth in the
// shared workspace lib, imported by the server signer/verifier too — so the
// in-browser verifier can never drift from the bytes the server actually signs.
import { buildVerifierHashesSigningMessage } from "@workspace/verifier-signing";
import type { VerifierHash, VerifierHashesSignature } from "./api";

// Re-export the canonical builder so the browser mirror is the single import
// surface for this module's consumers (and the drift test can compare it to the
// server builder byte-for-byte). It stays sourced from the shared workspace lib,
// so re-exporting here cannot introduce a second, drifting copy of the format.
export { buildVerifierHashesSigningMessage };

/** The version-controlled ed25519 public key, bundled at build (not served). */
export const COMMITTED_VERIFIER_PUBLIC_KEY_PEM = committedPublicKeyPemRaw.trim();

/** Normalize a PEM for comparison (strip whitespace, keep base64 body + armor). */
function normalizePem(pem: string): string {
  return pem.replace(/\r/g, "").trim();
}

/** True iff the live endpoint's echoed public key matches the committed one. */
export function servedKeyMatchesCommitted(servedPublicKeyPem: string): boolean {
  return normalizePem(servedPublicKeyPem) === normalizePem(COMMITTED_VERIFIER_PUBLIC_KEY_PEM);
}

function pemBodyToBytes(pem: string): Uint8Array {
  const body = pem
    .replace(/-----BEGIN [^-]+-----/g, "")
    .replace(/-----END [^-]+-----/g, "")
    .replace(/\s+/g, "");
  return base64ToBytes(body);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export type SignatureCheckStatus = "pass" | "fail" | "unsupported" | "error";

export interface SignatureCheckResult {
  status: SignatureCheckStatus;
  /** Whether the live endpoint's echoed key matched the committed key. */
  servedKeyMatches: boolean;
}

/**
 * Verify the detached ed25519 signature over the canonical message rebuilt from
 * `verifiers`, using the COMMITTED public key. Never throws: unsupported browsers
 * and malformed inputs map to "unsupported"/"error" so the caller can fall back
 * to the offline Node command.
 */
export async function verifySignatureWithCommittedKey(
  verifiers: VerifierHash[],
  signature: VerifierHashesSignature,
): Promise<SignatureCheckResult> {
  const servedKeyMatches = servedKeyMatchesCommitted(signature.publicKeyPem ?? "");
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    return { status: "unsupported", servedKeyMatches };
  }

  let key: CryptoKey;
  try {
    const der = pemBodyToBytes(COMMITTED_VERIFIER_PUBLIC_KEY_PEM);
    key = await subtle.importKey("spki", der as BufferSource, { name: "Ed25519" }, false, ["verify"]);
  } catch {
    // Older browsers don't implement Ed25519 in Web Crypto yet.
    return { status: "unsupported", servedKeyMatches };
  }

  try {
    const message = new TextEncoder().encode(
      buildVerifierHashesSigningMessage(verifiers),
    );
    const sig = base64ToBytes(signature.signature);
    if (sig.length === 0) return { status: "fail", servedKeyMatches };
    const ok = await subtle.verify("Ed25519", key, sig as BufferSource, message as BufferSource);
    return { status: ok ? "pass" : "fail", servedKeyMatches };
  } catch {
    return { status: "error", servedKeyMatches };
  }
}
