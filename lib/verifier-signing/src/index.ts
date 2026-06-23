// ─── Canonical signed-message format for the offline-verifier hash list ───────
//
// This is the SINGLE source of truth for the exact bytes that get signed when
// publishing the offline-verifier sha256 hash list. It is shared so the server
// (which signs + Node-verifies), the codegen script, the drift test, and the
// in-browser verifier all construct byte-IDENTICAL messages — a security format
// defined in two places invites silent drift, which would make an honest
// signature look forged (or vice versa).
//
// This module is INTENTIONALLY PURE: no key material, no I/O, no node:crypto and
// no Web Crypto — only a deterministic string builder, the format spec text, the
// algorithm name, and the entry type. That keeps it importable from both a
// Node service and a browser bundle. Each side layers its own verify primitive
// (node:crypto on the server, SubtleCrypto in the browser) on top of this.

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
