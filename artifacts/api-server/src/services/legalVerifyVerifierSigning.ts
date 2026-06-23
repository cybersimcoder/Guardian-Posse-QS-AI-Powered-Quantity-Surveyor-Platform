// ─── Detached signing of the published offline-verifier hash list ─────────────
//
// The public `/api/legal-verify/verifier-hashes` surface lets an auditor detect a
// DOCTORED verifier by cross-checking sha256 hashes. Hashes alone, however, only
// help if you trust the surface that serves them: an attacker who controls the
// server could serve a doctored verifier AND matching doctored hashes. A DETACHED
// ed25519 signature over the canonical hash list closes that gap — forging the
// list now also requires the private signing key, whose PUBLIC half is published
// in version control (legalVerifyVerifierSignature.generated.ts) and at a fixed
// URL. An auditor verifies the signature against the version-controlled public
// key, so a quiet swap on the live server is caught even with full server access.
//
// HONESTY BOUNDARY: the strength of this rests on the PRIVATE key being held off
// the serving path. In this project the key lives ONLY in the development/build
// environment (it signs at codegen time) and is never present in production
// runtime — so a compromised production server cannot re-sign. The committed
// public key + signature are the version-controlled anchor an auditor trusts.
//
// The canonical MESSAGE construction (the exact signed bytes), its spec text, the
// algorithm name, and the entry type live in the shared workspace lib
// `@workspace/verifier-signing` so this server service, the codegen script, the
// drift test, AND the in-browser verifier all build byte-identical messages —
// the format can no longer drift between server and client. This module adds the
// Node-only verify primitive (node:crypto) on top of that shared format and
// re-exports the shared symbols so existing importers keep working unchanged.

import { createPublicKey, verify as cryptoVerify } from "node:crypto";

import {
  VERIFIER_SIGNATURE_ALGORITHM,
  VERIFIER_SIGNING_MESSAGE_SPEC,
  buildVerifierHashesSigningMessage,
  type VerifierHashEntry,
} from "@workspace/verifier-signing";

export {
  VERIFIER_SIGNATURE_ALGORITHM,
  VERIFIER_SIGNING_MESSAGE_SPEC,
  buildVerifierHashesSigningMessage,
};
export type { VerifierHashEntry };

/**
 * Verify a base64 ed25519 signature over the canonical message for `entries`,
 * using an SPKI-PEM public key. Returns false on any malformed input rather than
 * throwing, so callers can treat "couldn't verify" and "invalid" identically.
 */
export function verifyVerifierHashesSignature(
  entries: VerifierHashEntry[],
  signatureB64: string,
  publicKeyPem: string,
): boolean {
  try {
    const message = Buffer.from(buildVerifierHashesSigningMessage(entries), "utf8");
    const signature = Buffer.from(signatureB64, "base64");
    if (signature.length === 0) return false;
    const key = createPublicKey(publicKeyPem);
    return cryptoVerify(null, message, key, signature);
  } catch {
    return false;
  }
}
