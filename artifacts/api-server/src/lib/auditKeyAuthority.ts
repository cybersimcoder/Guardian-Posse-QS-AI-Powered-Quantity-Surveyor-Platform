// ─── Audit key authority — pluggable signing backend for AU-3.3 origin ──────
//
// Two authorities:
//   "local"   (default) — HMAC-SHA256 via node:crypto with the key-ring
//             rotation in auditKeyRing.ts. Zero network egress; consistent
//             with the enclave's air-gapped default posture. NOT a
//             FIPS-140-validated module (see cryptoAttest.ts).
//   "aws-kms" (opt-in, config-gated) — the HMAC is computed INSIDE AWS KMS
//             (GenerateMac / VerifyMac on an HSM-backed HMAC key). AWS KMS's
//             HSM boundary carries a real, publicly-checkable FIPS 140-2/3
//             CMVP certificate. This is the only path in this codebase where
//             `cmvpValidated: true` is an honest claim — and only while this
//             authority is selected, configured, and a live call succeeds.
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

export type AuditAuthorityName = "local" | "aws-kms";

export function activeAuthorityName(): AuditAuthorityName {
  const v = (process.env.AUDIT_KEY_AUTHORITY ?? "local").trim().toLowerCase();
  return v === "aws-kms" ? "aws-kms" : "local";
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
}

/**
 * Which key identity would be used to SIGN a new record right now.
 * `explicitKey` (test/seam hook) supplies the local key directly, bypassing
 * env lookup — it has no effect on the aws-kms authority, which is always
 * driven by AUDIT_KMS_KEY_ID.
 */
export async function currentKeyIdentity(explicitKey?: string): Promise<KeyIdentity> {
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
export async function signPayload(payload: string, explicitKey?: string): Promise<MacOutcome> {
  if (activeAuthorityName() === "aws-kms") {
    return signViaAwsKms(payload);
  }
  const { key } = resolveLocalSigningKey(explicitKey);
  if (!key) return { ok: false, cmvpValidated: false, reason: "AUDIT_SIGNING_KEY not configured" };
  return { ok: true, mac: hmacHex(key, payload), cmvpValidated: false };
}

/** Verify `mac` over `payload` for the record's stored `keyId`. */
export async function verifyPayload(
  payload: string,
  keyId: string,
  mac: string,
  explicitKey?: string,
): Promise<MacOutcome> {
  if (keyId.startsWith("aws-kms:")) {
    return verifyViaAwsKms(payload, mac);
  }
  const { key } = resolveLocalVerifyKey(keyId, explicitKey);
  if (!key) return { ok: false, cmvpValidated: false, reason: "no local key available for this keyId" };
  const expected = Buffer.from(hmacHex(key, payload), "hex");
  const stored = Buffer.from(mac, "hex");
  const valid = expected.length === stored.length && timingSafeEqual(expected, stored);
  return { ok: valid, cmvpValidated: false };
}

function hmacHex(key: string, payload: string): string {
  return createHmac("sha256", key).update(payload, "utf8").digest("hex");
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
        MacAlgorithm: "HMAC_SHA_256",
      }),
    );
    if (!out.Mac) return { ok: false, cmvpValidated: false, reason: "AWS KMS GenerateMac returned no Mac" };
    return { ok: true, mac: Buffer.from(out.Mac).toString("hex"), cmvpValidated: true };
  } catch (err: any) {
    return { ok: false, cmvpValidated: false, reason: `AWS KMS GenerateMac failed: ${err?.message ?? String(err)}` };
  }
}

async function verifyViaAwsKms(payload: string, mac: string): Promise<MacOutcome> {
  const kmsKeyId = process.env.AUDIT_KMS_KEY_ID;
  if (!kmsKeyId) {
    return { ok: false, cmvpValidated: false, reason: "AUDIT_KEY_AUTHORITY=aws-kms but AUDIT_KMS_KEY_ID is not set" };
  }
  if (!/^[0-9a-f]+$/i.test(mac)) return { ok: false, cmvpValidated: false, reason: "malformed mac" };
  try {
    const { KMSClient, VerifyMacCommand } = await import("@aws-sdk/client-kms");
    const client = new KMSClient({ region: process.env.AWS_REGION });
    const out = await client.send(
      new VerifyMacCommand({
        KeyId: kmsKeyId,
        Message: Buffer.from(payload, "utf8"),
        MacAlgorithm: "HMAC_SHA_256",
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
  return {
    authority: "local",
    configured: Boolean(process.env.AUDIT_SIGNING_KEY),
    potentialCmvpValidated: false,
    note: "Local HMAC-SHA256 (node:crypto) — zero network egress, matches the enclave's air-gapped default. Not a FIPS-140-validated module.",
  };
}
