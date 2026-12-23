/**
 * Offline WebAuthn / FIDO2 Verification (YubiKey FIPS & macOS Touch ID)
 * + Single-Use Challenge Store + Clone Detection + VeriGate CRTA Receipts
 *
 * Implements W3C WebAuthn Level 2 verification using only Node's built-in
 * `node:crypto` module — zero external network dependencies, 100% air-gapped.
 *
 * CMMC Level 2 alignment:
 *   - IA.L2-3.5.3: Phishing-resistant hardware key (possession) or platform
 *     biometric (inherence) second factor paired with local password.
 *   - IA.L2-3.5.4: Cryptographically random 32-byte single-use challenges +
 *     atomic monotonic signCount verification (clone / replay detection).
 *   - AU.L2-3.3.1: Every registration, assertion, rejection, rollback, and
 *     removal emits a signed PWBA-CR VeriGate CRTA receipt.
 */

import { createHash, createPublicKey, randomBytes, timingSafeEqual, verify as cryptoVerify } from "node:crypto";
import type { Request } from "express";
import { pool } from "@workspace/db";
import { getMacHubReceiptSigningKey, signMacHubReceipt } from "./macHubReceiptSigning.js";
import type { PlatformAccessScope } from "./platformTotpMfa.js";

export type WebAuthnAuthenticatorKind = "Hardware-Key" | "Biometric";
export type WebAuthnChallengePurpose = "register" | "authenticate" | "mission_auth";
export type SupportedCoseAlg = -7 | -8 | -257; // ES256 (P-256), EdDSA (Ed25519), RS256

export const SUPPORTED_COSE_ALGS: readonly SupportedCoseAlg[] = [-7, -8, -257];
export const WEBAUTHN_CHALLENGE_TTL_MS = 5 * 60 * 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface WebAuthnCrtaReceipt {
  receipt: "PWBA-CR";
  event: "registered" | "verified" | "rejected" | "replayed" | "clone_detected" | "removed";
  method: "WebAuthn";
  authenticatorKind: WebAuthnAuthenticatorKind;
  userVerified: boolean;
  signCount: number | null;
  accessScope: PlatformAccessScope;
  crtaTag: string | null;
  signed: boolean;
  recordedAt: string;
  cmmc: string[];
}

export interface StoredWebAuthnCredential {
  credentialId: string;
  userId: string;
  label: string;
  authenticatorKind: WebAuthnAuthenticatorKind;
  publicKeyPem: string;
  coseAlg: SupportedCoseAlg;
  signCount: number;
  createdAt: Date;
  lastUsedAt: Date | null;
  lastCrtaTag: string | null;
}

export interface WebAuthnRegistrationPayload {
  credentialId: string;
  label?: string;
  authenticatorKind?: WebAuthnAuthenticatorKind;
  clientDataJSON: string;     // base64url
  authenticatorData: string;  // base64url
  publicKeySpki: string;      // base64url DER SPKI (from response.getPublicKey())
  publicKeyAlgorithm?: number;
}

export interface WebAuthnAssertionPayload {
  credentialId: string;
  clientDataJSON: string;     // base64url
  authenticatorData: string;  // base64url
  signature: string;          // base64url
}

interface PendingChallenge {
  challenge: string;
  userId: string;
  purpose: WebAuthnChallengePurpose;
  rpId: string;
  expectedOrigin: string;
  expiresAtMs: number;
}

// ── Single-use in-memory challenge store (atomic consume-once) ────────────────

const pendingChallenges = new Map<string, PendingChallenge>();

function pruneExpiredChallenges(nowMs: number): void {
  for (const [key, item] of pendingChallenges.entries()) {
    if (item.expiresAtMs <= nowMs) pendingChallenges.delete(key);
  }
}

export function resolveWebAuthnRpContext(req: Request): { rpId: string; expectedOrigin: string; rpName: string } {
  const rpName = process.env.DEPLOYMENT_NAME ?? "Guardian Posse Hub";
  const originHeader = typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
  if (originHeader) {
    try {
      const parsed = new URL(originHeader);
      return {
        rpId: process.env.WEBAUTHN_RP_ID?.trim() || parsed.hostname,
        expectedOrigin: parsed.origin,
        rpName,
      };
    } catch {
      // fall through to host header
    }
  }
  const host = String(req.headers.host ?? "localhost").trim();
  const proto = String(req.headers["x-forwarded-proto"] ?? req.protocol ?? "http").split(",")[0].trim();
  const hostname = host.split(":")[0] || "localhost";
  return {
    rpId: process.env.WEBAUTHN_RP_ID?.trim() || hostname,
    expectedOrigin: `${proto}://${host}`,
    rpName,
  };
}

export function issueWebAuthnChallenge(params: {
  userId: string;
  purpose: WebAuthnChallengePurpose;
  rpId: string;
  expectedOrigin: string;
  nowMs?: number;
}): { challenge: string; expiresAt: string; rpId: string; expectedOrigin: string } {
  const nowMs = params.nowMs ?? Date.now();
  pruneExpiredChallenges(nowMs);
  const challenge = randomBytes(32).toString("base64url");
  const expiresAtMs = nowMs + WEBAUTHN_CHALLENGE_TTL_MS;
  pendingChallenges.set(challenge, {
    challenge,
    userId: params.userId,
    purpose: params.purpose,
    rpId: params.rpId,
    expectedOrigin: params.expectedOrigin,
    expiresAtMs,
  });
  return {
    challenge,
    expiresAt: new Date(expiresAtMs).toISOString(),
    rpId: params.rpId,
    expectedOrigin: params.expectedOrigin,
  };
}

function consumeWebAuthnChallenge(
  challenge: string,
  expectedUserId: string,
  expectedPurpose: WebAuthnChallengePurpose,
  nowMs: number,
): PendingChallenge | null {
  const entry = pendingChallenges.get(challenge);
  if (!entry) return null;
  // Consume immediately so even a failed verification attempt cannot replay the challenge
  pendingChallenges.delete(challenge);
  if (entry.expiresAtMs <= nowMs) return null;
  if (entry.userId !== expectedUserId) return null;
  if (entry.purpose !== expectedPurpose) return null;
  return entry;
}

// ── W3C WebAuthn binary & cryptographic helpers ──────────────────────────────

function fromBase64Url(input: string): Buffer {
  if (typeof input !== "string" || !input.trim()) throw new Error("empty_base64url");
  return Buffer.from(input.trim(), "base64url");
}

function sha256(data: Buffer | string): Buffer {
  return createHash("sha256").update(data).digest();
}

export interface ParsedAuthenticatorData {
  rpIdHash: Buffer;
  flags: number;
  userPresent: boolean;
  userVerified: boolean;
  signCount: number;
}

export function parseAuthenticatorData(authData: Buffer): ParsedAuthenticatorData {
  // W3C WebAuthn §6.1: rpIdHash (32) + flags (1) + signCount (4) = minimum 37 bytes
  if (authData.length < 37) {
    throw new Error("authenticator_data_too_short");
  }
  const rpIdHash = authData.subarray(0, 32);
  const flags = authData[32];
  const signCount = authData.readUInt32BE(33);
  return {
    rpIdHash,
    flags,
    userPresent: (flags & 0x01) !== 0,
    userVerified: (flags & 0x04) !== 0,
    signCount,
  };
}

function parseClientDataJson(clientDataB64Url: string): {
  raw: Buffer;
  type: string;
  challenge: string;
  origin: string;
} {
  const raw = fromBase64Url(clientDataB64Url);
  const parsed = JSON.parse(raw.toString("utf8")) as Record<string, unknown>;
  if (
    typeof parsed.type !== "string" ||
    typeof parsed.challenge !== "string" ||
    typeof parsed.origin !== "string"
  ) {
    throw new Error("invalid_client_data_json");
  }
  return {
    raw,
    type: parsed.type,
    challenge: parsed.challenge,
    origin: parsed.origin,
  };
}

function isSupportedAlg(alg: unknown): alg is SupportedCoseAlg {
  return alg === -7 || alg === -8 || alg === -257;
}

function verifyWebAuthnSignature(params: {
  publicKeyPem: string;
  coseAlg: SupportedCoseAlg;
  authenticatorData: Buffer;
  clientDataRaw: Buffer;
  signature: Buffer;
}): boolean {
  const clientDataHash = sha256(params.clientDataRaw);
  const signedData = Buffer.concat([params.authenticatorData, clientDataHash]);
  const key = createPublicKey(params.publicKeyPem);

  if (params.coseAlg === -8) {
    // Ed25519 (EdDSA) uses null digest algorithm in Node crypto.verify
    return cryptoVerify(null, signedData, key, params.signature);
  }
  // ES256 (-7) and RS256 (-257) both use SHA-256
  return cryptoVerify("sha256", signedData, key, params.signature);
}

// ── VeriGate PWBA-CR CRTA Receipt Emitter ────────────────────────────────────

export function emitWebAuthnCrtaReceipt(params: {
  event: WebAuthnCrtaReceipt["event"];
  userId: string;
  email: string;
  role: string;
  credentialId: string;
  authenticatorKind: WebAuthnAuthenticatorKind;
  userVerified: boolean;
  signCount: number | null;
  accessScope: PlatformAccessScope;
}): WebAuthnCrtaReceipt {
  const recordedAt = new Date().toISOString();
  const emailHash = createHash("sha256").update(params.email.toLowerCase().trim()).digest("hex").slice(0, 16);
  const credentialIdHash = createHash("sha256").update(params.credentialId).digest("hex").slice(0, 16);
  const key = getMacHubReceiptSigningKey();
  const crtaTag = key
    ? signMacHubReceipt({
        op: "PWBA-CR",
        event: params.event,
        userId: params.userId,
        emailHash,
        role: params.role,
        method: "WebAuthn",
        authenticatorKind: params.authenticatorKind,
        credentialIdHash,
        userVerified: params.userVerified,
        signCount: params.signCount,
        accessScope: params.accessScope,
        recordedAt,
      })
    : null;

  return {
    receipt: "PWBA-CR",
    event: params.event,
    method: "WebAuthn",
    authenticatorKind: params.authenticatorKind,
    userVerified: params.userVerified,
    signCount: params.signCount,
    accessScope: params.accessScope,
    crtaTag,
    signed: crtaTag !== null,
    recordedAt,
    cmmc: ["IA.L2-3.5.3", "IA.L2-3.5.4", "AU.L2-3.3.1"],
  };
}

// ── Lock-free lazy PostgreSQL bootstrap ──────────────────────────────────────

const ensuredPools = new WeakSet<object>();

const WEBAUTHN_CHECK_SQL = `SELECT to_regclass('public.platform_user_webauthn_credentials') AS tbl`;
const WEBAUTHN_DDL = `
  CREATE TABLE IF NOT EXISTS platform_user_webauthn_credentials (
    credential_id text PRIMARY KEY,
    user_id uuid NOT NULL,
    label text NOT NULL,
    authenticator_kind text NOT NULL DEFAULT 'Hardware-Key',
    public_key_pem text NOT NULL,
    cose_alg integer NOT NULL DEFAULT -7,
    sign_count bigint NOT NULL DEFAULT 0,
    created_at timestamp NOT NULL DEFAULT now(),
    last_used_at timestamp,
    last_crta_tag text
  );
  CREATE INDEX IF NOT EXISTS idx_platform_webauthn_user_id ON platform_user_webauthn_credentials(user_id);
`;

export async function ensurePlatformWebAuthnSchema(): Promise<boolean> {
  if (typeof (pool as any)?.query !== "function") return false;
  if (ensuredPools.has(pool)) return true;
  try {
    const check = await pool.query<{ tbl: string | null }>(WEBAUTHN_CHECK_SQL);
    if (check.rows[0]?.tbl) {
      ensuredPools.add(pool);
      return true;
    }
    await pool.query(WEBAUTHN_DDL);
    ensuredPools.add(pool);
    return true;
  } catch {
    return false;
  }
}

export async function listUserWebAuthnCredentials(userId: string): Promise<StoredWebAuthnCredential[]> {
  if (!UUID_RE.test(userId)) return [];
  const ready = await ensurePlatformWebAuthnSchema();
  if (!ready) return [];
  const res = await pool.query<{
    credential_id: string;
    user_id: string;
    label: string;
    authenticator_kind: string;
    public_key_pem: string;
    cose_alg: number;
    sign_count: string | number;
    created_at: Date;
    last_used_at: Date | null;
    last_crta_tag: string | null;
  }>(
    `SELECT credential_id, user_id, label, authenticator_kind, public_key_pem,
            cose_alg, sign_count, created_at, last_used_at, last_crta_tag
       FROM platform_user_webauthn_credentials
      WHERE user_id = $1
      ORDER BY created_at ASC`,
    [userId],
  );
  return res.rows.map((r) => ({
    credentialId: r.credential_id,
    userId: r.user_id,
    label: r.label,
    authenticatorKind: r.authenticator_kind === "Biometric" ? "Biometric" : "Hardware-Key",
    publicKeyPem: r.public_key_pem,
    coseAlg: isSupportedAlg(Number(r.cose_alg)) ? (Number(r.cose_alg) as SupportedCoseAlg) : -7,
    signCount: Number(r.sign_count ?? 0),
    createdAt: new Date(r.created_at),
    lastUsedAt: r.last_used_at ? new Date(r.last_used_at) : null,
    lastCrtaTag: r.last_crta_tag ?? null,
  }));
}

export async function getWebAuthnEnabledMap(userIds: string[]): Promise<Map<string, boolean>> {
  const map = new Map<string, boolean>();
  const validIds = userIds.filter((id) => UUID_RE.test(id));
  if (validIds.length === 0) return map;
  const ready = await ensurePlatformWebAuthnSchema();
  if (!ready) return map;
  const res = await pool.query<{ user_id: string }>(
    `SELECT DISTINCT user_id FROM platform_user_webauthn_credentials WHERE user_id = ANY($1::uuid[])`,
    [validIds],
  );
  for (const row of res.rows) {
    map.set(row.user_id, true);
  }
  return map;
}

// ── Registration & Assertion Verification ────────────────────────────────────

export async function verifyAndStoreWebAuthnRegistration(params: {
  userId: string;
  email: string;
  role: string;
  payload: WebAuthnRegistrationPayload;
  accessScope: PlatformAccessScope;
  nowMs?: number;
}): Promise<
  | { ok: true; credential: Omit<StoredWebAuthnCredential, "publicKeyPem">; crta: WebAuthnCrtaReceipt }
  | { ok: false; reason: string; crta: WebAuthnCrtaReceipt }
> {
  const nowMs = params.nowMs ?? Date.now();
  const authenticatorKind: WebAuthnAuthenticatorKind =
    params.payload.authenticatorKind === "Biometric" ? "Biometric" : "Hardware-Key";
  const credentialId = String(params.payload.credentialId ?? "").trim();

  const fail = (reason: string, event: WebAuthnCrtaReceipt["event"] = "rejected") => ({
    ok: false as const,
    reason,
    crta: emitWebAuthnCrtaReceipt({
      event,
      userId: params.userId,
      email: params.email,
      role: params.role,
      credentialId: credentialId || "unknown",
      authenticatorKind,
      userVerified: false,
      signCount: null,
      accessScope: params.accessScope,
    }),
  });

  if (!credentialId || !params.payload.clientDataJSON || !params.payload.authenticatorData || !params.payload.publicKeySpki) {
    return fail("missing_webauthn_fields");
  }

  let clientData: ReturnType<typeof parseClientDataJson>;
  let authData: ParsedAuthenticatorData;
  try {
    clientData = parseClientDataJson(params.payload.clientDataJSON);
    authData = parseAuthenticatorData(fromBase64Url(params.payload.authenticatorData));
  } catch {
    return fail("malformed_webauthn_payload");
  }

  if (clientData.type !== "webauthn.create") {
    return fail("invalid_client_data_type");
  }

  const pending = consumeWebAuthnChallenge(clientData.challenge, params.userId, "register", nowMs);
  if (!pending) {
    return fail("invalid_or_expired_challenge", "replayed");
  }

  if (clientData.origin !== pending.expectedOrigin) {
    return fail("origin_mismatch");
  }

  const expectedRpIdHash = sha256(pending.rpId);
  if (!timingSafeEqual(authData.rpIdHash, expectedRpIdHash)) {
    return fail("rp_id_hash_mismatch");
  }

  if (!authData.userPresent) {
    return fail("user_presence_required");
  }
  if (authenticatorKind === "Biometric" && !authData.userVerified) {
    return fail("user_verification_required");
  }

  const coseAlg: SupportedCoseAlg = isSupportedAlg(params.payload.publicKeyAlgorithm)
    ? params.payload.publicKeyAlgorithm
    : -7;

  let publicKeyPem: string;
  try {
    const spkiDer = fromBase64Url(params.payload.publicKeySpki);
    const keyObj = createPublicKey({ key: spkiDer, format: "der", type: "spki" });
    publicKeyPem = keyObj.export({ format: "pem", type: "spki" }).toString();
  } catch {
    return fail("invalid_public_key_spki");
  }

  const ready = await ensurePlatformWebAuthnSchema();
  if (!ready) return fail("webauthn_storage_unavailable");

  const label = (params.payload.label?.trim() || (authenticatorKind === "Biometric" ? "Touch ID / Platform" : "Hardware Security Key")).slice(0, 80);
  const crta = emitWebAuthnCrtaReceipt({
    event: "registered",
    userId: params.userId,
    email: params.email,
    role: params.role,
    credentialId,
    authenticatorKind,
    userVerified: authData.userVerified,
    signCount: authData.signCount,
    accessScope: params.accessScope,
  });

  await pool.query(
    `INSERT INTO platform_user_webauthn_credentials (
       credential_id, user_id, label, authenticator_kind, public_key_pem,
       cose_alg, sign_count, created_at, last_used_at, last_crta_tag
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW(), $8)
     ON CONFLICT (credential_id) DO UPDATE SET
       label = EXCLUDED.label,
       authenticator_kind = EXCLUDED.authenticator_kind,
       public_key_pem = EXCLUDED.public_key_pem,
       cose_alg = EXCLUDED.cose_alg,
       sign_count = EXCLUDED.sign_count,
       last_used_at = NOW(),
       last_crta_tag = EXCLUDED.last_crta_tag
     WHERE platform_user_webauthn_credentials.user_id = $2`,
    [credentialId, params.userId, label, authenticatorKind, publicKeyPem, coseAlg, authData.signCount, crta.crtaTag],
  );

  return {
    ok: true,
    credential: {
      credentialId,
      userId: params.userId,
      label,
      authenticatorKind,
      coseAlg,
      signCount: authData.signCount,
      createdAt: new Date(nowMs),
      lastUsedAt: new Date(nowMs),
      lastCrtaTag: crta.crtaTag,
    },
    crta,
  };
}

export async function verifyStoredWebAuthnAssertion(params: {
  userId: string;
  email: string;
  role: string;
  purpose: "authenticate" | "mission_auth";
  assertion: WebAuthnAssertionPayload;
  accessScope: PlatformAccessScope;
  requiredKind?: WebAuthnAuthenticatorKind;
  requireUserVerification?: boolean;
  nowMs?: number;
}): Promise<
  | { ok: true; credentialId: string; authenticatorKind: WebAuthnAuthenticatorKind; signCount: number; userVerified: boolean; crta: WebAuthnCrtaReceipt }
  | { ok: false; reason: string; crta: WebAuthnCrtaReceipt }
> {
  const nowMs = params.nowMs ?? Date.now();
  const credentialId = String(params.assertion?.credentialId ?? "").trim();
  const defaultKind: WebAuthnAuthenticatorKind = params.requiredKind ?? "Hardware-Key";

  const fail = (
    reason: string,
    event: WebAuthnCrtaReceipt["event"] = "rejected",
    kind: WebAuthnAuthenticatorKind = defaultKind,
    signCount: number | null = null,
  ) => ({
    ok: false as const,
    reason,
    crta: emitWebAuthnCrtaReceipt({
      event,
      userId: params.userId,
      email: params.email,
      role: params.role,
      credentialId: credentialId || "unknown",
      authenticatorKind: kind,
      userVerified: false,
      signCount,
      accessScope: params.accessScope,
    }),
  });

  if (!credentialId || !params.assertion.clientDataJSON || !params.assertion.authenticatorData || !params.assertion.signature) {
    return fail("missing_assertion_fields");
  }

  let clientData: ReturnType<typeof parseClientDataJson>;
  let authDataBuf: Buffer;
  let authData: ParsedAuthenticatorData;
  let sigBuf: Buffer;
  try {
    clientData = parseClientDataJson(params.assertion.clientDataJSON);
    authDataBuf = fromBase64Url(params.assertion.authenticatorData);
    authData = parseAuthenticatorData(authDataBuf);
    sigBuf = fromBase64Url(params.assertion.signature);
  } catch {
    return fail("malformed_assertion_payload");
  }

  if (clientData.type !== "webauthn.get") {
    return fail("invalid_client_data_type");
  }

  const pending = consumeWebAuthnChallenge(clientData.challenge, params.userId, params.purpose, nowMs);
  if (!pending) {
    return fail("invalid_or_expired_challenge", "replayed");
  }

  if (clientData.origin !== pending.expectedOrigin) {
    return fail("origin_mismatch");
  }

  const expectedRpIdHash = sha256(pending.rpId);
  if (!timingSafeEqual(authData.rpIdHash, expectedRpIdHash)) {
    return fail("rp_id_hash_mismatch");
  }

  if (!authData.userPresent) {
    return fail("user_presence_required");
  }

  const creds = await listUserWebAuthnCredentials(params.userId);
  const cred = creds.find((c) => c.credentialId === credentialId);
  if (!cred) {
    return fail("credential_not_enrolled");
  }

  if (params.requiredKind && cred.authenticatorKind !== params.requiredKind) {
    return fail("authenticator_kind_mismatch", "rejected", cred.authenticatorKind);
  }

  if ((params.requireUserVerification || cred.authenticatorKind === "Biometric") && !authData.userVerified) {
    return fail("user_verification_required", "rejected", cred.authenticatorKind);
  }

  let sigValid = false;
  try {
    sigValid = verifyWebAuthnSignature({
      publicKeyPem: cred.publicKeyPem,
      coseAlg: cred.coseAlg,
      authenticatorData: authDataBuf,
      clientDataRaw: clientData.raw,
      signature: sigBuf,
    });
  } catch {
    sigValid = false;
  }

  if (!sigValid) {
    return fail("invalid_signature", "rejected", cred.authenticatorKind, authData.signCount);
  }

  // W3C WebAuthn §7.2 clone / replay counter check (IA.L2-3.5.4)
  if ((cred.signCount > 0 || authData.signCount > 0) && authData.signCount <= cred.signCount) {
    return fail("webauthn_sign_count_rollback", "clone_detected", cred.authenticatorKind, authData.signCount);
  }

  const crta = emitWebAuthnCrtaReceipt({
    event: "verified",
    userId: params.userId,
    email: params.email,
    role: params.role,
    credentialId: cred.credentialId,
    authenticatorKind: cred.authenticatorKind,
    userVerified: authData.userVerified,
    signCount: authData.signCount,
    accessScope: params.accessScope,
  });

  // Atomic DB update guarding against concurrent counter replay
  const updated = await pool.query<{ credential_id: string }>(
    `UPDATE platform_user_webauthn_credentials
        SET sign_count = $2,
            last_used_at = NOW(),
            last_crta_tag = COALESCE($3, last_crta_tag)
      WHERE credential_id = $1
        AND user_id = $4
        AND ((sign_count = 0 AND $2 = 0) OR sign_count < $2)
      RETURNING credential_id`,
    [cred.credentialId, authData.signCount, crta.crtaTag, params.userId],
  );

  if (updated.rows.length === 0) {
    return fail("webauthn_sign_count_rollback", "clone_detected", cred.authenticatorKind, authData.signCount);
  }

  return {
    ok: true,
    credentialId: cred.credentialId,
    authenticatorKind: cred.authenticatorKind,
    signCount: authData.signCount,
    userVerified: authData.userVerified,
    crta,
  };
}

export async function removeUserWebAuthnCredential(params: {
  userId: string;
  email: string;
  role: string;
  credentialId: string;
  accessScope: PlatformAccessScope;
}): Promise<{ removed: boolean; crta: WebAuthnCrtaReceipt }> {
  const ready = await ensurePlatformWebAuthnSchema();
  let removed = false;
  if (ready) {
    const res = await pool.query<{ credential_id: string }>(
      `DELETE FROM platform_user_webauthn_credentials
        WHERE credential_id = $1 AND user_id = $2
        RETURNING credential_id`,
      [params.credentialId, params.userId],
    );
    removed = res.rows.length > 0;
  }
  const crta = emitWebAuthnCrtaReceipt({
    event: "removed",
    userId: params.userId,
    email: params.email,
    role: params.role,
    credentialId: params.credentialId,
    authenticatorKind: "Hardware-Key",
    userVerified: false,
    signCount: null,
    accessScope: params.accessScope,
  });
  return { removed, crta };
}
