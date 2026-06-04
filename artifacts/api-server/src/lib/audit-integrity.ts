// ─── Audit-record authenticated origin (NIST 800-171 AU-3.3 / 3.3.8) ─────────
//
// The compliance audit trail is already chronological and citation-bearing, but
// each row's *origin* was previously unauthenticated: anyone with write access
// to the store could alter a record's content and it would read as genuine.
//
// This module binds every compliance record to a server-held key with an
// HMAC-SHA256 tag over the security-significant fields PLUS the integrity
// envelope's own identity (key id, per-record nonce, sign timestamp). A record
// whose content OR envelope is altered after signing fails verification.
//
// SCOPE — what this does and does NOT do (honest boundary):
//   * Detects after-the-fact alteration of a signed record's content or its
//     envelope identity by anyone without the key. ✓
//   * Does NOT provide replay / sequence integrity: a byte-for-byte copy of a
//     genuinely signed row re-inserted as a new row still verifies, because the
//     MAC cannot bind the DB-assigned row id at sign time. Detecting duplicate
//     or reordered records requires a hash-chained sequence (future work). ✗
//
// HONEST POSTURE — dormant until configured:
//   * The key (AUDIT_SIGNING_KEY) is provisioned out of band and lives only on
//     the server. It is NEVER shipped to a client and there is NO demo fallback
//     key — a fake key would authenticate nothing. Until the key is configured,
//     records are written with an explicit `keyed: false` marker so the absence
//     of authentication is itself on the record, not silently implied.
//   * HMAC-SHA256 here is from Node's crypto module; it is NOT a FIPS-140
//     validated cryptographic module. This evidences/supports AU-3.3, it does
//     not by itself satisfy it for a CUI enclave.

import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";

export const AUDIT_INTEGRITY_ALG = "HMAC-SHA256" as const;
const MAC_RE = /^[0-9a-f]{64}$/;

/** The integrity envelope stored inside an audit row's `metadata.integrity`. */
export interface AuditIntegrity {
  alg: typeof AUDIT_INTEGRITY_ALG | "none";
  /** Identifies which key signed the record, so keys can be rotated. */
  keyId: string;
  /** Per-record random nonce, bound into the MAC. Absent on unsigned records. */
  nonce?: string;
  /** ISO timestamp the record was signed, bound into the MAC. */
  signedAt?: string;
  /** Hex HMAC-SHA256 over the canonical record + envelope identity, or null. */
  mac: string | null;
  /** True only when a real key signed the record. */
  keyed: boolean;
  /** Why a record is unsigned (only present when keyed === false). */
  reason?: string;
}

/** The subset of an audit row whose authenticity the tag protects. */
export interface SignableAuditRecord {
  eventType: string;
  userEmail: string | null;
  ipAddress: string | null;
  method: string | null;
  path: string | null;
  statusCode: number | null;
  /** Full metadata; the `integrity` envelope (if any) is excluded from the MAC. */
  metadata: Record<string, unknown> | null;
}

export interface AuditVerifyResult {
  keyed: boolean;
  valid: boolean;
  reason: string;
}

/** Envelope identity fields bound into the MAC alongside record content. */
interface BoundEnvelope {
  keyId: string;
  nonce: string;
  signedAt: string;
}

function resolveKey(explicitKey?: string): { key: string | null; keyId: string } {
  const key = explicitKey ?? process.env.AUDIT_SIGNING_KEY ?? null;
  const keyId = process.env.AUDIT_SIGNING_KEY_ID ?? "env";
  return { key, keyId };
}

/** Stable JSON: sort object keys so the MAC is invariant to key order. */
function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: any): any {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((acc: Record<string, any>, k) => {
        acc[k] = sortKeys(value[k]);
        return acc;
      }, {});
  }
  return value;
}

/**
 * Reduce a record to the exact fields covered by the MAC. The `integrity`
 * envelope is stripped from metadata so signing and verifying are symmetric
 * whether or not the envelope has already been attached; the envelope's own
 * identity is re-bound separately via `bound`.
 */
function canonicalPayload(rec: SignableAuditRecord, bound: BoundEnvelope): Record<string, unknown> {
  let md: Record<string, unknown> | null = null;
  if (rec.metadata) {
    md = { ...rec.metadata };
    delete (md as Record<string, unknown>).integrity;
  }
  return {
    eventType: rec.eventType,
    userEmail: rec.userEmail ?? null,
    ipAddress: rec.ipAddress ?? null,
    method: rec.method ?? null,
    path: rec.path ?? null,
    statusCode: rec.statusCode ?? null,
    metadata: md,
    // Envelope identity — bound so altering keyId/nonce/signedAt breaks the MAC.
    _env: { keyId: bound.keyId, nonce: bound.nonce, signedAt: bound.signedAt },
  };
}

function computeMac(rec: SignableAuditRecord, key: string, bound: BoundEnvelope): string {
  return createHmac("sha256", key)
    .update(canonicalJson(canonicalPayload(rec, bound)), "utf8")
    .digest("hex");
}

/** Test/seam hook so callers can pin the nonce/timestamp for deterministic output. */
export interface SignOptions {
  nonce?: string;
  signedAt?: string;
}

/**
 * Produce the integrity envelope for a record. When no key is configured the
 * envelope honestly records that the row is unsigned rather than faking a tag.
 */
export function signAuditRecord(
  rec: SignableAuditRecord,
  explicitKey?: string,
  opts: SignOptions = {},
): AuditIntegrity {
  const { key, keyId } = resolveKey(explicitKey);
  if (!key) {
    return {
      alg: "none",
      keyId,
      mac: null,
      keyed: false,
      reason: "AUDIT_SIGNING_KEY not configured — record written without authenticated origin",
    };
  }
  const nonce = opts.nonce ?? randomUUID();
  const signedAt = opts.signedAt ?? new Date().toISOString();
  const mac = computeMac(rec, key, { keyId, nonce, signedAt });
  return { alg: AUDIT_INTEGRITY_ALG, keyId, nonce, signedAt, mac, keyed: true };
}

/**
 * Re-derive the MAC for a stored record and compare it (in constant time) to the
 * stored tag. The envelope is validated first (algorithm, well-formed mac,
 * required identity fields) so tampering the envelope cannot produce a false
 * "authentic" result. Returns an explicit, honest result for every case.
 */
export function verifyAuditRecord(
  rec: SignableAuditRecord,
  integrity: AuditIntegrity | null | undefined,
  explicitKey?: string,
): AuditVerifyResult {
  if (!integrity || integrity.keyed === false || !integrity.mac) {
    return {
      keyed: false,
      valid: false,
      reason: integrity?.reason ?? "record carries no keyed integrity tag",
    };
  }
  if (integrity.alg !== AUDIT_INTEGRITY_ALG) {
    return { keyed: true, valid: false, reason: `unexpected algorithm "${integrity.alg}"` };
  }
  if (!MAC_RE.test(integrity.mac) || !integrity.nonce || !integrity.signedAt) {
    return { keyed: true, valid: false, reason: "malformed integrity envelope" };
  }
  const { key } = resolveKey(explicitKey);
  if (!key) {
    return {
      keyed: true,
      valid: false,
      reason: "AUDIT_SIGNING_KEY not configured — cannot verify a keyed record",
    };
  }
  const expected = Buffer.from(
    computeMac(rec, key, { keyId: integrity.keyId, nonce: integrity.nonce, signedAt: integrity.signedAt }),
    "hex",
  );
  const stored = Buffer.from(integrity.mac, "hex");
  const valid = expected.length === stored.length && timingSafeEqual(expected, stored);
  return {
    keyed: true,
    valid,
    reason: valid ? "authenticated" : "MAC mismatch — record altered or signed with a different key",
  };
}
