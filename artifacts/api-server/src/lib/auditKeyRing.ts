// ─── Local audit-signing key ring (rotation without breaking history) ───────
//
// The audit HMAC previously read exactly one key (AUDIT_SIGNING_KEY /
// AUDIT_SIGNING_KEY_ID). That meant rotating the key broke verification of
// every record signed under the old one — an operator either never rotated,
// or accepted that old records would go permanently unverifiable.
//
// This module adds a small VERIFY-ONLY key ring: retired keys, each still
// addressable by the keyId they signed under, so historical records keep
// verifying after the *current* signing key changes. Signing ALWAYS uses the
// current key only — the ring is never used to sign, only to verify.
//
// Provisioning (out of band, like AUDIT_SIGNING_KEY itself):
//   AUDIT_SIGNING_KEY_RING = '[{"keyId":"2026-q1","key":"<hex>"}, ...]'
// Rotation procedure: move the outgoing {keyId, key} pair into the ring, then
// set new values for AUDIT_SIGNING_KEY / AUDIT_SIGNING_KEY_ID.

export interface RetiredKey {
  keyId: string;
  key: string;
}

/** Parse the retired-key ring. Never throws — a malformed ring degrades to
 * empty (verification of ring-only records fails honestly) rather than
 * crashing the process that reads it. */
function decodeKeyRing(raw: string | undefined): Map<string, string> | null {
  const ring = new Map<string, string>();
  if (!raw || !raw.trim()) return ring;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      console.error("[audit-key-ring] CRITICAL: AUDIT_SIGNING_KEY_RING is not a JSON array — ignoring");
      return null;
    }
    for (const entry of parsed) {
      if (!entry || typeof entry.keyId !== "string" || !entry.keyId || typeof entry.key !== "string" || !entry.key || ring.has(entry.keyId)) throw new Error();
      ring.set(entry.keyId, entry.key);
    }
  } catch {
    // JSON parser diagnostics can include secret-bearing source snippets.
    console.error("[audit-key-ring] CRITICAL: invalid or ambiguous AUDIT_SIGNING_KEY_RING — verification unavailable");
    return null;
  }
  return ring;
}

export function parseKeyRing(raw: string | undefined = process.env.AUDIT_SIGNING_KEY_RING): Map<string, string> {
  return decodeKeyRing(raw) ?? new Map();
}

/** The key + keyId used to SIGN new records — always the current key only. */
export function resolveLocalSigningKey(explicitKey?: string): { key: string | null; keyId: string } {
  const key = explicitKey ?? process.env.AUDIT_SIGNING_KEY ?? null;
  const keyId = process.env.AUDIT_SIGNING_KEY_ID ?? "env";
  return { key, keyId };
}

/**
 * The key used to VERIFY a stored record by the keyId in its own envelope.
 * Rejects an ambiguous ring, then checks the current key and retired ring so
 * rotation doesn't strand historical records. `explicitKey` (test/seam hook)
 * always wins and bypasses the ring, matching prior single-key behavior.
 */
export function resolveLocalVerifyKey(keyId: string, explicitKey?: string): { key: string | null } {
  if (explicitKey) return { key: explicitKey };
  const current = resolveLocalSigningKey();
  const ring = decodeKeyRing(process.env.AUDIT_SIGNING_KEY_RING);
  if (!ring) return { key: null };
  if (current.key && keyId === current.keyId && ring.has(keyId) && ring.get(keyId) !== current.key) return { key: null };
  if (current.key && keyId === current.keyId) return { key: current.key };
  const retired = ring.get(keyId);
  return { key: retired ?? null };
}

/** Non-secret status for ops/posture surfaces: which key ids are live. */
export function auditKeyRingStatus(): { currentKeyId: string; currentKeyConfigured: boolean; retiredKeyIds: string[] } {
  const current = resolveLocalSigningKey();
  return {
    currentKeyId: current.keyId,
    currentKeyConfigured: Boolean(current.key),
    retiredKeyIds: [...parseKeyRing().keys()],
  };
}
