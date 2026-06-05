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
//   * Replay / sequence integrity is provided ONLY for records written through
//     the chained appender (see signAuditRecord's `prevMac` option and
//     verifyAuditChain below): each chained record binds the MAC of the record
//     before it, so deleting, reordering, or splicing in a copied row breaks the
//     chain. A record signed WITHOUT a prevMac carries content-origin integrity
//     only — a byte-for-byte copy of it still verifies in isolation. ✗ for
//     unchained rows, ✓ for the chained stream.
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
  /**
   * The `mac` of the immediately preceding record in the chained stream, bound
   * into THIS record's MAC. Present only on chained records; its presence is
   * what upgrades a record from content-origin integrity to sequence integrity.
   * The first record in a stream uses the genesis anchor (GENESIS_PREV_MAC).
   */
  prevMac?: string;
  /** True only when a real key signed the record. */
  keyed: boolean;
  /** Why a record is unsigned (only present when keyed === false). */
  reason?: string;
}

/** Anchor bound as `prevMac` for the first record of a chained stream. */
export const GENESIS_PREV_MAC =
  "0000000000000000000000000000000000000000000000000000000000000000";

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
  /** Chain link — omitted entirely for unchained records (backward compatible). */
  prevMac?: string;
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
  // Envelope identity — bound so altering keyId/nonce/signedAt breaks the MAC.
  // prevMac is included ONLY when present, so unchained records produce the exact
  // same payload (and MAC) as before this field existed — backward compatible.
  const env: Record<string, unknown> = {
    keyId: bound.keyId,
    nonce: bound.nonce,
    signedAt: bound.signedAt,
  };
  if (bound.prevMac !== undefined) env.prevMac = bound.prevMac;
  return {
    eventType: rec.eventType,
    userEmail: rec.userEmail ?? null,
    ipAddress: rec.ipAddress ?? null,
    method: rec.method ?? null,
    path: rec.path ?? null,
    statusCode: rec.statusCode ?? null,
    metadata: md,
    _env: env,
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
  /**
   * MAC of the previous record in the chained stream. Supply this (via the
   * chained appender) to gain sequence/replay integrity. Omit for a standalone
   * content-origin record. Use GENESIS_PREV_MAC for the first record.
   */
  prevMac?: string;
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
  const bound: BoundEnvelope = { keyId, nonce, signedAt };
  if (opts.prevMac !== undefined) bound.prevMac = opts.prevMac;
  const mac = computeMac(rec, key, bound);
  const env: AuditIntegrity = {
    alg: AUDIT_INTEGRITY_ALG,
    keyId,
    nonce,
    signedAt,
    mac,
    keyed: true,
  };
  if (opts.prevMac !== undefined) env.prevMac = opts.prevMac;
  return env;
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
  const bound: BoundEnvelope = {
    keyId: integrity.keyId,
    nonce: integrity.nonce,
    signedAt: integrity.signedAt,
  };
  if (integrity.prevMac !== undefined) bound.prevMac = integrity.prevMac;
  const expected = Buffer.from(computeMac(rec, key, bound), "hex");
  const stored = Buffer.from(integrity.mac, "hex");
  const valid = expected.length === stored.length && timingSafeEqual(expected, stored);
  return {
    keyed: true,
    valid,
    reason: valid ? "authenticated" : "MAC mismatch — record altered or signed with a different key",
  };
}

/** One link in a chained audit stream: the signable record + its stored envelope. */
export interface ChainedAuditEntry {
  /** Stable ordering key (e.g. the DB row id). Reported, not bound into the MAC. */
  id: number | string;
  record: SignableAuditRecord;
  integrity: AuditIntegrity;
}

export interface ChainVerification {
  /** True only when every link verifies AND the chain is intact end to end. */
  valid: boolean;
  /** Number of entries examined. */
  count: number;
  /** Index of the first broken link (0-based), or -1 when intact. */
  brokenAt: number;
  /** Human-readable reason. */
  reason: string;
}

/**
 * Verify an ORDERED sequence of chained audit records. Detects three classes of
 * tampering that per-record verification alone cannot:
 *   1. Content/origin alteration — each link's own MAC is re-derived.
 *   2. Reorder/splice/replay — each link must carry the previous link's MAC as
 *      its prevMac; the first must anchor to GENESIS_PREV_MAC.
 *   3. Deletion — a removed middle record breaks the prevMac linkage of its
 *      successor.
 *
 * HONESTY: this only certifies the chained stream you pass in. Records written
 * WITHOUT a prevMac are not part of any chain; verifying a mixed list will fail
 * at the first unchained record (reported, not hidden). Cross-process write
 * ordering must be serialized by the appender for the chain to be meaningful.
 *
 * @param entries records in ascending chain order (oldest first).
 */
export function verifyAuditChain(entries: ChainedAuditEntry[]): ChainVerification {
  if (entries.length === 0) {
    return { valid: true, count: 0, brokenAt: -1, reason: "empty chain" };
  }
  let expectedPrev = GENESIS_PREV_MAC;
  for (let i = 0; i < entries.length; i++) {
    const { record, integrity } = entries[i];
    if (!integrity.keyed || integrity.mac === null) {
      return {
        valid: false,
        count: entries.length,
        brokenAt: i,
        reason: `entry ${i} is unsigned — not part of a verifiable chain`,
      };
    }
    if (integrity.prevMac === undefined) {
      return {
        valid: false,
        count: entries.length,
        brokenAt: i,
        reason: `entry ${i} carries no prevMac — content-origin only, not chained`,
      };
    }
    if (integrity.prevMac !== expectedPrev) {
      return {
        valid: false,
        count: entries.length,
        brokenAt: i,
        reason:
          i === 0
            ? `entry 0 does not anchor to genesis — chain head missing or reordered`
            : `entry ${i} prevMac does not match entry ${i - 1} mac — reorder, splice, or deletion`,
      };
    }
    const link = verifyAuditRecord(record, integrity);
    if (!link.valid) {
      return {
        valid: false,
        count: entries.length,
        brokenAt: i,
        reason: `entry ${i}: ${link.reason}`,
      };
    }
    expectedPrev = integrity.mac;
  }
  return {
    valid: true,
    count: entries.length,
    brokenAt: -1,
    reason: "chain intact — all links authenticated and correctly sequenced",
  };
}
