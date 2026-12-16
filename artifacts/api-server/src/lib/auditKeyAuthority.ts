// ─── Audit key authority — pluggable signing backend for AU-3.3 origin ──────
//
// Authorities (Azure Government is additionally guarded by its explicit enable switch):
//   "local"   (default) — HMAC-SHA384 via node:crypto with the key-ring
//             rotation in auditKeyRing.ts. Zero network egress; consistent
//             with the enclave's air-gapped default posture. NOT a
//             FIPS-140-validated module (see cryptoAttest.ts).
//   "aws-kms" (opt-in, config-gated) — the HMAC is computed INSIDE AWS KMS
//             (GenerateMac / VerifyMac on an HSM-backed HMAC key). AWS KMS's
//             HSM boundary carries a real, publicly-checkable FIPS 140-2/3
//             CMVP certificate. This is the only path in this codebase where
//             `cmvpValidated: true` is an honest claim — and only while this
//             authority is selected, configured, and a live call succeeds.
//   "azure-government-hsm" — optional Government-only managed-identity adapter.
//             Disabled by default; see auditAzureGovernment.ts. A successful
//             service call does not itself establish module/deployment qualification.
//
// HONESTY BOUNDARY:
//   * Selecting "aws-kms" makes the enclave perform network egress to AWS on
//     every sign/verify. That is a real architecture trade against the
//     enclave's zero-egress default (see enclave/config.ts) — an operator
//     choosing this authority is choosing a non-air-gapped deployment for
//     this specific capability. It must never turn on implicitly.
//   * If "aws-kms" is selected but unconfigured, or a live call fails, the
//     record is written UNSIGNED with the failure reason attached — we never
//     silently fall back to the local authority (that would downgrade the
//     security posture of a record without saying so) and never fabricate a
//     tag.
//   * `cmvpValidated` here reflects only the LAST call's outcome — it is not
//     a standing/cached claim. A record's own envelope is the durable proof:
//     `keyId` starting with "aws-kms:" plus the fact it verified.

import { createHmac, timingSafeEqual } from "node:crypto";
import { resolveLocalSigningKey, resolveLocalVerifyKey } from "./auditKeyRing.js";
import { azureGovernmentIdentity, azureGovernmentMac, azureGovernmentStatus, isAzureGovernmentIdentity } from "./auditAzureGovernment.js";

export type AuditAuthorityName = "local" | "aws-kms" | "azure-government-hsm" | "unavailable";

// ─── Hash agility (CNSA 2.0) — additive, opt-in, backward-compatible ─────────
//
// Tag format mirrors the browser-side HACR primitive (lib/nucleus-pcm's
// hashAgileCrta.ts, PCM-XL / Invention #60): `algId:hex`. algId 0 (SHA-256) is
// the sole exception — it is written BARE (no prefix) so every record ever
// signed by this authority before this change verifies byte-for-byte
// unchanged. algId is never inferred from tag length alone for 1/2; the
// prefix is load-bearing and checked explicitly.
//
//   0 = SHA-256 (legacy/default — bare 64 hex chars, unchanged wire format)
//   1 = SHA-384 (CNSA 2.0 recommended minimum)
//   2 = SHA-512 (CNSA 2.0 maximum strength)
//
// Default is SHA-384 (CNSA 2.0 recommended minimum). Set AUDIT_HMAC_ALG=sha256
// to revert to legacy strength, or sha512 for maximum. verifyPayload always
// detects the algorithm from the stored tag itself, so legacy SHA-256 records
// signed before this change verify side by side with new SHA-384 records in
// the same chain — no migration step, no false negatives on history.
const HASH_ALGS = { 0: "sha256", 1: "sha384", 2: "sha512" } as const;
type HashAlgId = keyof typeof HASH_ALGS;
const ALG_NAME_TO_ID: Record<string, HashAlgId> = { sha256: 0, sha384: 1, sha512: 2 };
export const AUDIT_HMAC_ALG_NAMES = { 0: "HMAC-SHA256", 1: "HMAC-SHA384", 2: "HMAC-SHA512" } as const;

function activeHashAlgId(): HashAlgId {
  const raw = (process.env.AUDIT_HMAC_ALG ?? "sha384").trim().toLowerCase();
  return ALG_NAME_TO_ID[raw] ?? 1;
}

/** Compute the hash-agile tag: bare hex for SHA-256, `algId:hex` otherwise. */
function agileHmacTag(key: string, payload: string, algId: HashAlgId): string {
  const hex = createHmac(HASH_ALGS[algId], key).update(payload, "utf8").digest("hex");
  return algId === 0 ? hex : `${algId}:${hex}`;
}

/** Parse a stored tag back into its algorithm id + hex digest. Returns null if malformed. */
function parseAgileTag(mac: string): { algId: HashAlgId; hex: string } | null {
  const prefixed = /^([12]):([0-9a-f]+)$/.exec(mac);
  if (prefixed) {
    const algId = Number(prefixed[1]) as HashAlgId;
    return { algId, hex: prefixed[2] };
  }
  if (/^[0-9a-f]{64}$/.test(mac)) return { algId: 0, hex: mac };
  return null;
}

export function activeAuthorityName(): AuditAuthorityName {
  const v = (process.env.AUDIT_KEY_AUTHORITY ?? "local").trim().toLowerCase();
  return v === "local" || v === "aws-kms" || v === "azure-government-hsm" ? v : "unavailable";
}

export interface KeyIdentity {
  keyId: string;
  /** Present only when the authority cannot currently sign (unconfigured, etc). */
  unavailable?: string;
}

export interface MacOutcome {
  ok: boolean;
  mac?: string;
  /** True only when this specific operation ran inside a CMVP-validated HSM boundary. */
  cmvpValidated: boolean;
  reason?: string;
  /**
   * Honest algorithm name actually used for this MAC, e.g. "HMAC-SHA256" /
   * "HMAC-SHA384" / "HMAC-SHA512". Undefined on failure. Callers (e.g.
   * audit-integrity.ts) record this verbatim into the stored envelope's
   * `alg` field rather than assuming a fixed constant.
   */
  algName?: string;
}

/**
 * Which key identity would be used to SIGN a new record right now.
 * `explicitKey` (test/seam hook) supplies the local key directly, bypassing
 * env lookup — it has no effect on the aws-kms authority, which is always
 * driven by AUDIT_KMS_KEY_ID.
 */
export async function currentKeyIdentity(explicitKey?: string): Promise<KeyIdentity> {
  if (activeAuthorityName() === "unavailable") return { keyId: "unavailable", unavailable: "Unsupported audit key authority; no local fallback permitted" };
  if (activeAuthorityName() === "azure-government-hsm") return azureGovernmentIdentity();
  if (activeAuthorityName() === "aws-kms") {
    const kmsKeyId = process.env.AUDIT_KMS_KEY_ID;
    if (!kmsKeyId) {
      return { keyId: "aws-kms:unconfigured", unavailable: "AUDIT_KEY_AUTHORITY=aws-kms but AUDIT_KMS_KEY_ID is not set" };
    }
    return { keyId: `aws-kms:${shortId(kmsKeyId)}` };
  }
  const { key, keyId } = resolveLocalSigningKey(explicitKey);
  if (!key) return { keyId, unavailable: "AUDIT_SIGNING_KEY not configured" };
  return { keyId };
}

/** Compute the MAC for `payload` under the identity returned by currentKeyIdentity(). */
export async function signPayload(payload: string, explicitKey?: string, expectedKeyId?: string): Promise<MacOutcome> {
  const authority = activeAuthorityName();
  if (authority === "unavailable") return { ok: false, cmvpValidated: false, reason: "Unsupported audit key authority; no local fallback permitted" };
  if (expectedKeyId && (await currentKeyIdentity(explicitKey)).keyId !== expectedKeyId)
    return { ok: false, cmvpValidated: false, reason: "Audit signing identity changed; no MAC was accepted" };
  if (activeAuthorityName() !== authority)
    return { ok: false, cmvpValidated: false, reason: "Audit signing authority changed; no MAC was accepted" };
  if (authority === "azure-government-hsm") {
    const identity = azureGovernmentIdentity();
    if (identity.unavailable) return { ok: false, cmvpValidated: false, reason: identity.unavailable };
    return azureGovernmentMac(payload, identity.keyId);
  }
  if (authority === "aws-kms") {
    return signViaAwsKms(payload);
  }
  const { key } = resolveLocalSigningKey(explicitKey);
  if (!key) return { ok: false, cmvpValidated: false, reason: "AUDIT_SIGNING_KEY not configured" };
  const algId = activeHashAlgId();
  return {
    ok: true,
    mac: agileHmacTag(key, payload, algId),
    cmvpValidated: false,
    algName: AUDIT_HMAC_ALG_NAMES[algId],
  };
}

/** Verify `mac` over `payload` for the record's stored `keyId`. */
export async function verifyPayload(
  payload: string,
  keyId: string,
  mac: string,
  explicitKey?: string,
): Promise<MacOutcome> {
  if (isAzureGovernmentIdentity(keyId)) {
    if (activeAuthorityName() !== "azure-government-hsm")
      return { ok: false, cmvpValidated: false, reason: "Azure Government audit verification is not selected; no network request was made" };
    return azureGovernmentMac(payload, keyId, mac);
  }
  if (keyId.startsWith("aws-kms:")) {
    return verifyViaAwsKms(payload, mac);
  }
  const { key } = resolveLocalVerifyKey(keyId, explicitKey);
  if (!key) return { ok: false, cmvpValidated: false, reason: "no local key available for this keyId" };
  const parsed = parseAgileTag(mac);
  if (!parsed) return { ok: false, cmvpValidated: false, reason: "malformed mac" };
  const expectedTag = agileHmacTag(key, payload, parsed.algId);
  const expectedHex = parsed.algId === 0 ? expectedTag : expectedTag.slice(2);
  const expected = Buffer.from(expectedHex, "hex");
  const stored = Buffer.from(parsed.hex, "hex");
  const valid = expected.length === stored.length && timingSafeEqual(expected, stored);
  return { ok: valid, cmvpValidated: false, algName: AUDIT_HMAC_ALG_NAMES[parsed.algId] };
}

function shortId(id: string): string {
  // Report a short, non-secret fragment (last path segment / last 12 chars) —
  // enough to distinguish keys in logs without echoing a full KMS key ARN.
  const tail = id.split("/").pop() ?? id;
  return tail.length > 12 ? tail.slice(-12) : tail;
}

/**
 * AWS KMS GenerateMac — the HMAC is computed by the HSM, not by this process.
 * Lazily imports the SDK so it is never loaded (and never required as a
 * dependency at runtime) unless an operator actually selects this authority.
 */
async function signViaAwsKms(payload: string): Promise<MacOutcome> {
  const kmsKeyId = process.env.AUDIT_KMS_KEY_ID;
  if (!kmsKeyId) {
    return { ok: false, cmvpValidated: false, reason: "AUDIT_KEY_AUTHORITY=aws-kms but AUDIT_KMS_KEY_ID is not set" };
  }
  try {
    const { KMSClient, GenerateMacCommand } = await import("@aws-sdk/client-kms");
    const client = new KMSClient({ region: process.env.AWS_REGION });
    const out = await client.send(
      new GenerateMacCommand({
        KeyId: kmsKeyId,
        Message: Buffer.from(payload, "utf8"),
        MacAlgorithm: "HMAC_SHA_384",
      }),
    );
    if (!out.Mac || out.Mac.length !== 48) return { ok: false, cmvpValidated: false, reason: "AWS KMS GenerateMac returned no valid SHA384 Mac" };
    return { ok: true, mac: Buffer.from(out.Mac).toString("hex"), cmvpValidated: true, algName: "HMAC-SHA384" };
  } catch (err: any) {
    return { ok: false, cmvpValidated: false, reason: `AWS KMS GenerateMac failed: ${err?.message ?? String(err)}` };
  }
}

async function verifyViaAwsKms(payload: string, mac: string): Promise<MacOutcome> {
  const kmsKeyId = process.env.AUDIT_KMS_KEY_ID;
  if (!kmsKeyId) {
    return { ok: false, cmvpValidated: false, reason: "AUDIT_KEY_AUTHORITY=aws-kms but AUDIT_KMS_KEY_ID is not set" };
  }
  if (!/^[0-9a-f]{96}$/.test(mac)) return { ok: false, cmvpValidated: false, reason: "malformed SHA384 mac" };
  try {
    const { KMSClient, VerifyMacCommand } = await import("@aws-sdk/client-kms");
    const client = new KMSClient({ region: process.env.AWS_REGION });
    const out = await client.send(
      new VerifyMacCommand({
        KeyId: kmsKeyId,
        Message: Buffer.from(payload, "utf8"),
        MacAlgorithm: "HMAC_SHA_384",
        Mac: Buffer.from(mac, "hex"),
      }),
    );
    return { ok: out.MacValid === true, cmvpValidated: true };
  } catch (err: any) {
    return { ok: false, cmvpValidated: false, reason: `AWS KMS VerifyMac failed: ${err?.message ?? String(err)}` };
  }
}

/** Non-secret status for ops/posture surfaces. No live call is made. */
export function auditKeyAuthorityStatus(): {
  authority: AuditAuthorityName;
  configured: boolean;
  potentialCmvpValidated: boolean;
  note: string;
} {
  const authority = activeAuthorityName();
  if (authority === "azure-government-hsm") return azureGovernmentStatus();
  if (authority === "unavailable") return { authority, configured: false, potentialCmvpValidated: false,
    note: "Unsupported audit key authority; signing is unavailable and does not fall back to local keys." };
  if (authority === "aws-kms") {
    const configured = Boolean(process.env.AUDIT_KMS_KEY_ID);
    return {
      authority,
      configured,
      potentialCmvpValidated: configured,
      note: configured
        ? "AWS KMS selected and configured — each sign/verify call reports its own live cmvpValidated outcome; requires network egress to AWS."
        : "AUDIT_KEY_AUTHORITY=aws-kms but AUDIT_KMS_KEY_ID is not set — records are written unsigned until configured.",
    };
  }
  const algId = activeHashAlgId();
  return {
    authority: "local",
    configured: Boolean(process.env.AUDIT_SIGNING_KEY),
    potentialCmvpValidated: false,
    note:
      algId === 1
        ? "Local HMAC-SHA384 (node:crypto, CNSA 2.0 recommended minimum) — zero network egress, matches the enclave's air-gapped default. Not a FIPS-140-validated module. Set AUDIT_HMAC_ALG=sha512 to move to maximum CNSA 2.0 strength, or sha256 to revert to legacy — verification auto-detects each record's algorithm, so this is a no-downtime, no-migration switch."
        : `Local ${AUDIT_HMAC_ALG_NAMES[algId]} (node:crypto${algId === 2 ? ", CNSA 2.0 maximum strength" : " — legacy SHA-256"}) — new records sign at this strength; records signed before this was set keep verifying at their original algorithm, auto-detected from each record's tag. Not a FIPS-140-validated module.`,
  };
}
