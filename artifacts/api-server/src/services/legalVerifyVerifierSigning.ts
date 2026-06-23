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
// This module is PURE (no key material, no I/O): it defines the one canonical
// message construction and a verify helper, shared by the signing script, the
// drift test, and the live endpoint so none of them can drift apart.

import { createPublicKey, verify as cryptoVerify } from "node:crypto";

export const VERIFIER_SIGNATURE_ALGORITHM = "ed25519" as const;

/** The wire-level shape of one verifier hash entry (file + sha256). */
export interface VerifierHashEntry {
  file: string;
  sha256: string;
}

/**
 * Build the EXACT bytes that get signed, deterministically, from the verifier
 * hash list. Auditors reconstruct this same string from the published
 * `verifiers` array to verify the signature offline, so the format is fixed and
 * documented: a domain tag, the format version, the algorithm, then one
 * `<file>=<sha256>` line per verifier sorted by file name, each line newline-
 * terminated. Sorting + lowercase hex make the message canonical regardless of
 * the order the entries happen to arrive in.
 */
export function buildVerifierHashesSigningMessage(entries: VerifierHashEntry[]): string {
  const lines = [
    "verified-legal-ai/offline-verifier-hashes",
    "formatVersion=1",
    `algorithm=sha256`,
    ...entries
      .map((e) => ({ file: e.file, sha256: e.sha256.toLowerCase() }))
      .sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0))
      .map((e) => `${e.file}=${e.sha256}`),
  ];
  return lines.map((l) => `${l}\n`).join("");
}

/** Human-readable description of the signed message format (served + documented). */
export const VERIFIER_SIGNING_MESSAGE_SPEC =
  "ed25519 detached signature over a canonical UTF-8 message: the line " +
  "'verified-legal-ai/offline-verifier-hashes', then 'formatVersion=1', then " +
  "'algorithm=sha256', then one '<file>=<sha256>' line per verifier sorted by " +
  "file name — every line newline-terminated. Verify the base64 signature " +
  "against the published ed25519 public key.";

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
