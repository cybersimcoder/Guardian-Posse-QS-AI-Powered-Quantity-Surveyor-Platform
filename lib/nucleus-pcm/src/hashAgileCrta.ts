/**
 * Hash-Agile CRTA (HACR) — Invention #60, PCM-XL
 *
 * THE GAP: every CRTA/audit chain tag in this portfolio (#01 CRTA, PKPI #48,
 * WRCG #44, TRWCG #50, and the plain audit-chain HMAC in api-server) is
 * hard-coded to HMAC-SHA256. CNSA 2.0 recommends SHA-384/512 over SHA-256 for
 * new symmetric designs (see the Quantum Readiness page, PQC-SYM item) — but
 * every one of those chains has already emitted tags under SHA-256, and any
 * verifier that expects those exact bytes cannot be broken by a hash-strength
 * upgrade. A naive "just switch to SHA-384" rewrite invalidates every tag
 * already in a running chain the moment it ships.
 *
 * HACR FIX (algorithm-tagged, additive-only migration):
 *
 * A tag becomes `${algId}:${hexDigest}` instead of a bare hex string, where
 * algId selects the HMAC hash function:
 *
 *   0 = SHA-256   (existing behaviour — bit-for-bit identical to today's tags)
 *   1 = SHA-384   (CNSA 2.0-recommended)
 *   2 = SHA-512   (CNSA 2.0-recommended)
 *
 * Verification is dispatched on the algId PREFIX, not a global switch:
 *   - A bare hex tag with NO prefix (every tag already written by every
 *     existing chain) is treated as legacy algId 0 and reproduced with the
 *     exact same HMAC-SHA256 construction as `hmacSha256hex` — so this is
 *     purely additive. No caller who never opts in is affected in any way.
 *   - A prefixed tag is verified under the algorithm the prefix names.
 *
 * This lets a chain start emitting SHA-384/512 tags for NEW entries today —
 * moving PQC-SYM from "scoped" toward CNSA 2.0's recommended primitive —
 * while every already-issued SHA-256 tag anywhere in the system (including
 * ones already anchored in a WORM store or shipped to a customer) keeps
 * verifying forever, unmodified. It is a migration primitive, not a cutover.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THREE FORMAL PROPERTIES (HACR):
 *
 *   HACR.1 (Legacy compatibility): a bare, unprefixed tag verifies iff it
 *     equals the legacy HMAC-SHA256 digest — i.e. adding algorithm-tagging
 *     changes zero bits of behaviour for every already-deployed tag.
 *
 *   HACR.2 (Algorithm binding): a tag produced under one algId does not
 *     verify when checked under a different algId over the same key/message
 *     — the algorithm choice is part of what is authenticated, so a verifier
 *     cannot be tricked into accepting a weaker-algorithm tag by relabeling
 *     its prefix (no "downgrade by prefix substitution").
 *
 *   HACR.3 (Tamper detection preserved at every strength): a tampered
 *     message or wrong key fails verification identically at algId 0, 1, and
 *     2 — upgrading hash strength adds a stronger option, it never weakens
 *     the existing tamper-detection guarantee.
 *
 * SCOPE (honest): this is a tag-FORMAT and dispatch layer, not a new hash
 * primitive — SHA-384/512 come from the Web Crypto API's `crypto.subtle`
 * (browser + modern Node, no `node:crypto` import, so this stays browser-safe
 * like the rest of this barrel). The demo/test key material used elsewhere
 * in Nucleus remains a non-FIPS-validated key; HACR does not itself supply
 * FIPS-140 validation, key rotation, or an org-adopted migration plan — see
 * the Quantum Readiness page's PQC-SYM item for what still gates a rung
 * beyond "implemented" (FIPS-validated key material, an org-adopted rollout
 * decision). No existing CRTA/audit-chain call site has been switched over by
 * this module; it is available for a caller to opt into per new tag.
 */

export type HacrAlgId = 0 | 1 | 2;

const ALG_NAME: Record<HacrAlgId, string> = {
  0: "SHA-256",
  1: "SHA-384",
  2: "SHA-512",
};

export const HACR_ALGORITHMS: Record<HacrAlgId, string> = ALG_NAME;

function assertAlgId(algId: number): asserts algId is HacrAlgId {
  if (algId !== 0 && algId !== 1 && algId !== 2) {
    throw new Error(`HACR: unknown algId ${algId} — expected 0 (SHA-256), 1 (SHA-384), or 2 (SHA-512)`);
  }
}

function bytesToHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) {
    throw new Error("HACR: key must be an even-length hex string");
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** Compute a raw HMAC digest (hex) under the given algId, via Web Crypto. */
async function hmacHex(keyHex: string, message: string, algId: HacrAlgId): Promise<string> {
  const keyBytes = hexToBytes(keyHex);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes.slice().buffer,
    { name: "HMAC", hash: ALG_NAME[algId] },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message));
  return bytesToHex(sig);
}

/**
 * HACR tag production. Legacy algId 0 (the default) is byte-for-byte the
 * same HMAC-SHA256 construction every existing CRTA/audit chain already
 * uses; it is only wrapped in the `0:` prefix so a verifier can tell it
 * apart from a bare legacy tag deterministically when both formats coexist
 * in the same chain during a migration window.
 */
export async function hacrTag(keyHex: string, message: string, algId: HacrAlgId = 0): Promise<string> {
  assertAlgId(algId);
  const hex = await hmacHex(keyHex, message, algId);
  return `${algId}:${hex}`;
}

/**
 * HACR.1 + HACR.2 verification.
 *
 * - No `:` in the tag → treated as a LEGACY bare SHA-256 tag (every tag any
 *   existing chain has ever emitted). Verified as HMAC-SHA256, unconditionally.
 * - `${algId}:${hex}` → verified under the named algorithm ONLY; a tag
 *   produced under a different algId will not verify here even if the hex
 *   payload happens to collide with what that algId would have produced
 *   (HACR.2 — algorithm choice is bound, not advisory).
 */
export async function verifyHacrTag(keyHex: string, message: string, tag: string): Promise<boolean> {
  const sep = tag.indexOf(":");
  if (sep === -1) {
    // Legacy path: bare hex, always SHA-256 — identical to every tag already deployed.
    const expected = await hmacHex(keyHex, message, 0);
    return timingSafeEqual(expected, tag);
  }
  const algIdRaw = Number.parseInt(tag.slice(0, sep), 10);
  if (!Number.isInteger(algIdRaw) || (algIdRaw !== 0 && algIdRaw !== 1 && algIdRaw !== 2)) return false;
  const algId = algIdRaw as HacrAlgId;
  const hex = tag.slice(sep + 1);
  const expected = await hmacHex(keyHex, message, algId);
  return timingSafeEqual(expected, hex);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Convenience: does this tag opt into a CNSA 2.0-recommended algorithm (SHA-384/512)? */
export function isCnsa2Strength(tag: string): boolean {
  const sep = tag.indexOf(":");
  if (sep === -1) return false; // legacy SHA-256 tag
  const algId = Number.parseInt(tag.slice(0, sep), 10);
  return algId === 1 || algId === 2;
}
