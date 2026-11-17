// ─── Audit-record authenticated origin (NIST 800-171 AU-3.3 / 3.3.8) ─────────
//
// The compliance audit trail is already chronological and citation-bearing, but
// each row's *origin* was previously unauthenticated: anyone with write access
// to the store could alter a record's content and it would read as genuine.
//
// This module binds every compliance record to a server-held key with an
// HMAC-SHA384 tag (CNSA 2.0 recommended minimum) over the security-significant
// fields PLUS the integrity envelope's own identity (key id, per-record nonce,
// sign timestamp). A record whose content OR envelope is altered after signing
// fails verification.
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

import { randomUUID } from "node:crypto";
import { currentKeyIdentity, signPayload, verifyPayload } from "./auditKeyAuthority.js";
import { readVerificationRegistry, verificationKeyTrust, type VerificationRegistry, type KeyTrustVerdict } from "./auditVerificationRegistry.js";
import {
  AUDIT_PQC_ALG,
  auditPqcRequired,
  pqcOverlayIdentity,
  signPqcOverlay,
  verifyPqcOverlay,
} from "./auditPqcOverlay.js";

export const AUDIT_INTEGRITY_ALG = "HMAC-SHA384" as const;
/**
 * All algorithms this module will accept in a stored `alg` field. SHA-384/512
 * are the CNSA 2.0 upgrade path (see auditKeyAuthority.ts's hash agility) —
 * additive, opt-in via AUDIT_HMAC_ALG. A record's `alg` is set from the real
 * outcome of signing/verifying it, never assumed, so SHA-256 records signed
 * before an operator opts in keep verifying exactly as before.
 */
export const AUDIT_INTEGRITY_ALGS = ["HMAC-SHA256", "HMAC-SHA384", "HMAC-SHA512"] as const;
type AuditHmacAlg = (typeof AUDIT_INTEGRITY_ALGS)[number];
// Bare 64 hex = legacy SHA-256 tag (unchanged format). `1:`/`2:` prefix marks
// a hash-agile SHA-384 (96 hex)/SHA-512 (128 hex) tag — see auditKeyAuthority.ts.
const MAC_SHAPES: Record<AuditHmacAlg, RegExp> = {
  "HMAC-SHA256": /^[0-9a-f]{64}$/,
  "HMAC-SHA384": /^1:[0-9a-f]{96}$/,
  "HMAC-SHA512": /^2:[0-9a-f]{128}$/,
};

/** The integrity envelope stored inside an audit row's `metadata.integrity`. */
export interface AuditIntegrity {
  alg: AuditHmacAlg | "none";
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
  /**
   * Independent post-quantum (ML-DSA-65 / FIPS 204) signature over the SAME
   * canonical payload as the HMAC above. Additive and optional — present only
   * when the overlay is configured at sign time (see auditPqcOverlay.ts).
   * Absence is honest (no overlay configured), never faked.
   */
  pqc?: {
    alg: typeof AUDIT_PQC_ALG;
    keyId: string;
    sig: string;
  };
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
  /** Authentication plus required PQC and explicitly configured key trust. */
  valid: boolean;
  reason: string;
  policy?: { pqcRequired: true; classicalValid: boolean; satisfied: boolean };
  /** Configured key trust is separate from signature validity and optional PQC. */
  trust?: {
    configured: true; registrySha256?: string; classicalValid: boolean; satisfied: boolean;
    classical: KeyTrustVerdict; pqc?: KeyTrustVerdict;
  };
  /**
   * Independent result of the additive ML-DSA-65 overlay, if the record
   * carries one. Undefined when the record has no `pqc` field. Advisory when
   * optional; required policy must pass both this and classical authentication.
   */
  pqc?: { present: boolean; valid: boolean; reason: string };
}

/** Envelope identity fields bound into the MAC alongside record content. */
interface BoundEnvelope {
  keyId: string;
  nonce: string;
  signedAt: string;
  /** Chain link — omitted entirely for unchained records (backward compatible). */
  prevMac?: string;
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

function serializedPayload(rec: SignableAuditRecord, bound: BoundEnvelope): string {
  return canonicalJson(canonicalPayload(rec, bound));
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
export async function signAuditRecord(
  rec: SignableAuditRecord,
  explicitKey?: string,
  opts: SignOptions = {},
): Promise<AuditIntegrity> {
  const pqcRequired = auditPqcRequired();
  const identity = await currentKeyIdentity(explicitKey);
  if (identity.unavailable) {
    if (pqcRequired) {
      throw new Error(`AUDIT_REQUIRE_PQC=1 requires hybrid audit signing but classical signing is unavailable: ${identity.unavailable}`);
    }
    return {
      alg: "none",
      keyId: identity.keyId,
      mac: null,
      keyed: false,
      reason: `${identity.unavailable} — record written without authenticated origin`,
    };
  }
  const { keyId } = identity;
  const nonce = opts.nonce ?? randomUUID();
  const signedAt = opts.signedAt ?? new Date().toISOString();
  const bound: BoundEnvelope = { keyId, nonce, signedAt };
  if (opts.prevMac !== undefined) bound.prevMac = opts.prevMac;
  const outcome = await signPayload(serializedPayload(rec, bound), explicitKey);
  if (!outcome.ok || !outcome.mac) {
    if (pqcRequired) {
      throw new Error(`AUDIT_REQUIRE_PQC=1 requires hybrid audit signing but classical signing failed: ${outcome.reason ?? "unknown error"}`);
    }
    return {
      alg: "none",
      keyId,
      mac: null,
      keyed: false,
      reason: `${outcome.reason ?? "signing failed"} — record written without authenticated origin`,
    };
  }
  const env: AuditIntegrity = {
    // Record the algorithm this specific MAC was actually signed with (honest,
    // never assumed) — SHA-256 by default, or SHA-384/512 when an operator has
    // opted into AUDIT_HMAC_ALG for CNSA 2.0 strength.
    alg: (outcome.algName as AuditHmacAlg | undefined) ?? AUDIT_INTEGRITY_ALG,
    keyId,
    nonce,
    signedAt,
    mac: outcome.mac,
    keyed: true,
  };
  if (opts.prevMac !== undefined) env.prevMac = opts.prevMac;
  // Additive PQC overlay — signs the exact same canonical payload as the HMAC
  // above. Dormant unless AUDIT_PQC_SECRET_KEY is configured; absence of the
  // `pqc` field on a record is honest (no overlay configured), never faked.
  const pqcOutcome = signPqcOverlay(serializedPayload(rec, bound));
  if (pqcOutcome.ok && pqcOutcome.sig) {
    const pqcIdentity = pqcOverlayIdentity();
    env.pqc = { alg: AUDIT_PQC_ALG, keyId: pqcIdentity.keyId, sig: pqcOutcome.sig };
  } else if (pqcRequired) {
    throw new Error(`AUDIT_REQUIRE_PQC=1 but ML-DSA-65 signing is unavailable: ${pqcOutcome.reason ?? "unknown error"}`);
  }
  return env;
}

/**
 * Independently check the additive `pqc` overlay field, if present. Never
 * throws. The caller applies required policy separately from the HMAC result.
 */
function verifyPqcField(
  rec: SignableAuditRecord,
  bound: BoundEnvelope,
  integrity: AuditIntegrity,
  registry: VerificationRegistry,
): { present: boolean; valid: boolean; reason: string } | undefined {
  if (!integrity.pqc) return undefined;
  if (integrity.pqc.alg !== AUDIT_PQC_ALG) {
    return { present: true, valid: false, reason: `unexpected pqc algorithm "${integrity.pqc.alg}"` };
  }
  const outcome = verifyPqcOverlay(serializedPayload(rec, bound), integrity.pqc.sig, integrity.pqc.keyId, registry);
  return { present: true, valid: outcome.ok, reason: outcome.ok ? "authenticated (ML-DSA-65)" : outcome.reason ?? "invalid" };
}

/**
 * Re-derive the MAC for a stored record and compare it (in constant time) to the
 * stored tag. The envelope is validated first (algorithm, well-formed mac,
 * required identity fields) so tampering the envelope cannot produce a false
 * "authentic" result. Returns an explicit, honest result for every case.
 */
export async function verifyAuditRecord(
  rec: SignableAuditRecord,
  integrity: AuditIntegrity | null | undefined,
  explicitKey?: string,
): Promise<AuditVerifyResult> {
  const required = auditPqcRequired();
  const registry = readVerificationRegistry();
  const finish = (result: AuditVerifyResult): AuditVerifyResult => {
    const classicalValid = result.valid;
    if (required) {
      const satisfied = classicalValid && result.pqc?.valid === true;
      result = { ...result, valid: satisfied, policy: { pqcRequired: true, classicalValid, satisfied },
        reason: classicalValid && !satisfied ? "required PQC authentication missing or invalid" : result.reason };
    }
    if (registry.configured) {
      const classical = verificationKeyTrust(registry, integrity?.keyId, integrity?.alg, "local", integrity?.signedAt);
      const pqc = integrity?.pqc ? verificationKeyTrust(registry, integrity.pqc.keyId, integrity.pqc.alg, "pqc", integrity.signedAt) : undefined;
      const satisfied = classical.trusted && (!required || pqc?.trusted === true);
      result = { ...result, valid: result.valid && satisfied,
        trust: { configured: true, registrySha256: registry.valid ? registry.digest : undefined, classicalValid, satisfied, classical, pqc },
        reason: result.valid && !satisfied ? "verification key trust policy not satisfied" : result.reason };
    }
    return result;
  };
  if (!integrity || integrity.keyed === false || !integrity.mac) {
    return finish({
      keyed: false,
      valid: false,
      reason: integrity?.reason ?? "record carries no keyed integrity tag",
    });
  }
  if (!(AUDIT_INTEGRITY_ALGS as readonly string[]).includes(integrity.alg)) {
    return finish({ keyed: true, valid: false, reason: `unexpected algorithm "${integrity.alg}"` });
  }
  // KMS has always stored raw SHA384 bytes; preserve that contract without
  // accepting a local tag under a different algorithm label.
  if (typeof integrity.keyId !== "string" || !integrity.keyId || typeof integrity.mac !== "string") {
    return finish({ keyed: true, valid: false, reason: "malformed integrity envelope" });
  }
  const legacyKms = integrity.keyId.startsWith("aws-kms:") && integrity.alg === "HMAC-SHA384"
    && /^[0-9a-f]{96}$/.test(integrity.mac);
  if ((!MAC_SHAPES[integrity.alg].test(integrity.mac) && !legacyKms)
      || typeof integrity.nonce !== "string" || !integrity.nonce
      || typeof integrity.signedAt !== "string" || !integrity.signedAt) {
    return finish({ keyed: true, valid: false, reason: "malformed integrity envelope or algorithm/tag mismatch" });
  }
  if (registry.configured && integrity.keyId.startsWith("aws-kms:")) {
    return finish({ keyed: true, valid: false, reason: "historical KMS routing is not supported by this verification registry" });
  }
  const bound: BoundEnvelope = {
    keyId: integrity.keyId,
    nonce: integrity.nonce,
    signedAt: integrity.signedAt,
  };
  if (integrity.prevMac !== undefined) bound.prevMac = integrity.prevMac;
  const outcome = await verifyPayload(serializedPayload(rec, bound), integrity.keyId, integrity.mac, explicitKey);
  const pqc = verifyPqcField(rec, bound, integrity, registry);
  if (!outcome.ok && outcome.reason) {
    return finish({ keyed: true, valid: false, reason: `cannot verify — ${outcome.reason}`, pqc });
  }
  return finish({
    keyed: true,
    valid: outcome.ok,
    reason: outcome.ok ? "authenticated" : "MAC mismatch — record altered or signed with a different key",
    pqc,
  });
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
export async function verifyAuditChain(
  entries: ChainedAuditEntry[],
  explicitKey?: string,
): Promise<ChainVerification> {
  if (entries.length === 0) {
    if (auditPqcRequired()) return { valid: false, count: 0, brokenAt: -1, reason: "required PQC evidence absent — empty chain" };
    if (readVerificationRegistry().configured) return { valid: false, count: 0, brokenAt: -1, reason: "configured key-trust evidence absent — empty chain" };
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
    const link = await verifyAuditRecord(record, integrity, explicitKey);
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
