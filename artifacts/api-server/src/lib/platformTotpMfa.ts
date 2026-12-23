/**
 * Offline TOTP MFA (RFC 6238) + Replay Protection + VeriGate CRTA Receipts
 *
 * Implements CMMC Level 2 IA.L2-3.5.3 (Multifactor Authentication) and
 * IA.L2-3.5.4 (Replay-Resistant Authentication) for air-gapped / local Mac Hub
 * deployments with zero external network dependencies.
 *
 * Storage security:
 *   - TOTP shared secrets are encrypted at rest via AES-256-GCM (dbCrypto.ts).
 *   - Replay resistance is enforced atomically in PostgreSQL via last_used_step
 *     so the same 6-digit code cannot be accepted twice (even under concurrency).
 *   - Brute-force lockout pauses verification for 5 minutes after 5 consecutive
 *     failures.
 *   - Every MFA lifecycle and verification event emits a signed VeriGate CRTA
 *     receipt (PMFA-CR) when receipt signing is configured.
 */

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Request } from "express";
import { pool } from "@workspace/db";
import { decrypt, encrypt } from "./dbCrypto.js";
import { getMacHubReceiptSigningKey, signMacHubReceipt } from "./macHubReceiptSigning.js";
import { isLocalOperatorRequest } from "./localOperatorAccess.js";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_DIGITS = 6;
export const TOTP_WINDOW_STEPS = 1; // +/- 30 seconds clock skew tolerance
export const TOTP_MAX_FAILED_ATTEMPTS = 5;
export const TOTP_LOCKOUT_MS = 5 * 60 * 1000;

export type PlatformMfaMethod = "TOTP";
export type PlatformAccessScope = "local" | "network";

export interface PlatformMfaCrtaReceipt {
  receipt: "PMFA-CR";
  event: "enrolled" | "verified" | "rejected" | "replayed" | "locked" | "disabled";
  method: PlatformMfaMethod;
  accessScope: PlatformAccessScope;
  crtaTag: string | null;
  signed: boolean;
  recordedAt: string;
  cmmc: string[];
}

export interface PlatformMfaRecord {
  userId: string;
  method: PlatformMfaMethod;
  secretCiphertext: string;
  enabled: boolean;
  enrolledAt: Date;
  verifiedAt: Date | null;
  lastUsedStep: number | null;
  failedAttempts: number;
  lockedUntil: Date | null;
  lastCrtaTag: string | null;
}

export interface PlatformMfaStatus {
  enabled: boolean;
  pendingEnrollment: boolean;
  method: PlatformMfaMethod | null;
  enrolledAt: string | null;
  lastVerifiedAt: string | null;
  lastCrtaTag: string | null;
  cmmcEnforcementEnabled: boolean;
}

// ── Pure RFC 4648 Base32 + RFC 6238 TOTP (zero external dependencies) ─────────

export function encodeBase32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[\s=-]+/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error("Invalid Base32 character in TOTP secret");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  // 20 bytes = 160 bits (RFC 4226 / RFC 6238 recommended minimum for HMAC-SHA1)
  return encodeBase32(randomBytes(20));
}

export function computeTotpAtStep(secretBase32: string, step: number): string {
  const key = decodeBase32(secretBase32);
  const counter = Buffer.alloc(8);
  const high = Math.floor(step / 0x100000000);
  const low = step >>> 0;
  counter.writeUInt32BE(high, 0);
  counter.writeUInt32BE(low, 4);

  const hmac = createHmac("sha1", key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

export function verifyTotpCode(
  secretBase32: string,
  rawCode: string,
  opts: { nowMs?: number; lastUsedStep?: number | null; windowSteps?: number } = {},
): { ok: true; step: number } | { ok: false; reason: "invalid_format" | "invalid_code" | "replayed_code" } {
  const code = rawCode.replace(/[\s-]+/g, "");
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, reason: "invalid_format" };
  }
  const nowMs = opts.nowMs ?? Date.now();
  const currentStep = Math.floor(nowMs / 1000 / TOTP_PERIOD_SECONDS);
  const windowSteps = opts.windowSteps ?? TOTP_WINDOW_STEPS;
  const providedBuf = Buffer.from(code, "utf8");

  let matchedStep: number | null = null;
  for (let delta = -windowSteps; delta <= windowSteps; delta++) {
    const candidateStep = currentStep + delta;
    if (candidateStep < 0) continue;
    const expected = computeTotpAtStep(secretBase32, candidateStep);
    const expectedBuf = Buffer.from(expected, "utf8");
    if (expectedBuf.length === providedBuf.length && timingSafeEqual(expectedBuf, providedBuf)) {
      matchedStep = candidateStep;
      break;
    }
  }

  if (matchedStep === null) {
    return { ok: false, reason: "invalid_code" };
  }

  if (opts.lastUsedStep !== null && opts.lastUsedStep !== undefined && matchedStep <= opts.lastUsedStep) {
    return { ok: false, reason: "replayed_code" };
  }

  return { ok: true, step: matchedStep };
}

export function buildTotpOtpAuthUri(params: {
  issuer: string;
  accountName: string;
  secretBase32: string;
}): string {
  const issuer = params.issuer.trim() || "Guardian Posse Hub";
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(params.accountName.trim())}`;
  const query = new URLSearchParams({
    secret: params.secretBase32,
    issuer,
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}

// ── CMMC IA.L2-3.5.3 Policy & VeriGate CRTA Receipt Helpers ──────────────────

const PRIVILEGED_ROLES = new Set(["admin", "superAdmin"]);

export function isPrivilegedPlatformRole(role: string | undefined | null): boolean {
  return Boolean(role && PRIVILEGED_ROLES.has(role));
}

export function isPlatformCmmcMfaEnforced(): boolean {
  const raw = (process.env.PLATFORM_ENFORCE_CMMC_MFA ?? "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

export function resolvePlatformAccessScope(req: Request): PlatformAccessScope {
  return isLocalOperatorRequest(req) ? "local" : "network";
}

/**
 * Evaluates CMMC Level 2 IA.L2-3.5.3 access policy:
 *   - Network access: MFA required for BOTH privileged and non-privileged accounts.
 *   - Local console access: MFA required for privileged accounts (admin/superAdmin).
 */
export function isMfaRequiredByCmmcPolicy(role: string, scope: PlatformAccessScope): boolean {
  if (scope === "network") return true;
  return isPrivilegedPlatformRole(role);
}

export function emitMfaCrtaReceipt(params: {
  event: PlatformMfaCrtaReceipt["event"];
  userId: string;
  email: string;
  role: string;
  accessScope: PlatformAccessScope;
  step?: number | null;
}): PlatformMfaCrtaReceipt {
  const recordedAt = new Date().toISOString();
  const emailHash = createHash("sha256").update(params.email.toLowerCase().trim()).digest("hex").slice(0, 16);
  const key = getMacHubReceiptSigningKey();
  const crtaTag = key
    ? signMacHubReceipt({
        op: "PMFA-CR",
        event: params.event,
        userId: params.userId,
        emailHash,
        role: params.role,
        method: "TOTP",
        accessScope: params.accessScope,
        step: params.step ?? null,
        recordedAt,
      })
    : null;

  return {
    receipt: "PMFA-CR",
    event: params.event,
    method: "TOTP",
    accessScope: params.accessScope,
    crtaTag,
    signed: crtaTag !== null,
    recordedAt,
    cmmc: ["IA.L2-3.5.3", "IA.L2-3.5.4", "AU.L2-3.3.1"],
  };
}

// ── Lock-free lazy schema bootstrap for platform_user_mfa ────────────────────

const ensuredPools = new WeakSet<object>();

const PLATFORM_MFA_CHECK_SQL = `SELECT to_regclass('public.platform_user_mfa') AS tbl`;

const PLATFORM_MFA_DDL = `
  CREATE TABLE IF NOT EXISTS platform_user_mfa (
    user_id uuid PRIMARY KEY,
    method text NOT NULL DEFAULT 'TOTP',
    secret_ciphertext text NOT NULL,
    enabled boolean NOT NULL DEFAULT false,
    enrolled_at timestamp NOT NULL DEFAULT now(),
    verified_at timestamp,
    last_used_step bigint,
    failed_attempts integer NOT NULL DEFAULT 0,
    locked_until timestamp,
    last_crta_tag text
  );
`;

export async function ensurePlatformMfaSchema(): Promise<boolean> {
  if (typeof (pool as any)?.query !== "function") return false;
  if (ensuredPools.has(pool)) return true;
  try {
    const check = await pool.query<{ tbl: string | null }>(PLATFORM_MFA_CHECK_SQL);
    if (check.rows[0]?.tbl) {
      ensuredPools.add(pool);
      return true;
    }
    await pool.query(PLATFORM_MFA_DDL);
    ensuredPools.add(pool);
    return true;
  } catch {
    return false;
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getPlatformMfaRecord(userId: string): Promise<PlatformMfaRecord | null> {
  if (!UUID_RE.test(userId)) return null;
  const ready = await ensurePlatformMfaSchema();
  if (!ready) return null;
  const res = await pool.query<{
    user_id: string;
    method: string;
    secret_ciphertext: string;
    enabled: boolean;
    enrolled_at: Date;
    verified_at: Date | null;
    last_used_step: string | number | null;
    failed_attempts: number;
    locked_until: Date | null;
    last_crta_tag: string | null;
  }>(
    `SELECT user_id, method, secret_ciphertext, enabled, enrolled_at, verified_at,
            last_used_step, failed_attempts, locked_until, last_crta_tag
       FROM platform_user_mfa
      WHERE user_id = $1
      LIMIT 1`,
    [userId],
  );
  const row = res.rows[0];
  if (!row) return null;
  return {
    userId: row.user_id,
    method: "TOTP",
    secretCiphertext: row.secret_ciphertext,
    enabled: row.enabled === true,
    enrolledAt: new Date(row.enrolled_at),
    verifiedAt: row.verified_at ? new Date(row.verified_at) : null,
    lastUsedStep: row.last_used_step === null || row.last_used_step === undefined ? null : Number(row.last_used_step),
    failedAttempts: Number(row.failed_attempts ?? 0),
    lockedUntil: row.locked_until ? new Date(row.locked_until) : null,
    lastCrtaTag: row.last_crta_tag ?? null,
  };
}

export async function getPlatformMfaEnabledMap(userIds: string[]): Promise<Map<string, boolean>> {
  const map = new Map<string, boolean>();
  const validIds = userIds.filter((id) => UUID_RE.test(id));
  if (validIds.length === 0) return map;
  const ready = await ensurePlatformMfaSchema();
  if (!ready) return map;
  const res = await pool.query<{ user_id: string; enabled: boolean }>(
    `SELECT user_id, enabled FROM platform_user_mfa WHERE user_id = ANY($1::uuid[])`,
    [validIds],
  );
  for (const row of res.rows) {
    map.set(row.user_id, row.enabled === true);
  }
  return map;
}

export async function getPlatformMfaStatus(userId: string): Promise<PlatformMfaStatus> {
  const rec = await getPlatformMfaRecord(userId);
  return {
    enabled: Boolean(rec?.enabled),
    pendingEnrollment: Boolean(rec && !rec.enabled),
    method: rec ? rec.method : null,
    enrolledAt: rec ? rec.enrolledAt.toISOString() : null,
    lastVerifiedAt: rec?.verifiedAt ? rec.verifiedAt.toISOString() : null,
    lastCrtaTag: rec?.lastCrtaTag ?? null,
    cmmcEnforcementEnabled: isPlatformCmmcMfaEnforced(),
  };
}

export async function beginPlatformTotpEnrollment(params: {
  userId: string;
  email: string;
  issuer?: string;
}): Promise<{ secret: string; otpauthUri: string; issuer: string; accountName: string }> {
  const ready = await ensurePlatformMfaSchema();
  if (!ready) throw new Error("platform_mfa_storage_unavailable");

  const secret = generateTotpSecret();
  const secretCiphertext = encrypt(secret);
  const issuer = params.issuer ?? (process.env.DEPLOYMENT_NAME ?? "Guardian Posse Hub");

  await pool.query(
    `INSERT INTO platform_user_mfa (
       user_id, method, secret_ciphertext, enabled, enrolled_at, verified_at,
       last_used_step, failed_attempts, locked_until, last_crta_tag
     )
     VALUES ($1, 'TOTP', $2, false, NOW(), NULL, NULL, 0, NULL, NULL)
     ON CONFLICT (user_id) DO UPDATE SET
       method = 'TOTP',
       secret_ciphertext = EXCLUDED.secret_ciphertext,
       enabled = false,
       enrolled_at = NOW(),
       verified_at = NULL,
       last_used_step = NULL,
       failed_attempts = 0,
       locked_until = NULL,
       last_crta_tag = NULL`,
    [params.userId, secretCiphertext],
  );

  return {
    secret,
    otpauthUri: buildTotpOtpAuthUri({ issuer, accountName: params.email, secretBase32: secret }),
    issuer,
    accountName: params.email,
  };
}

export type VerifyStoredTotpResult =
  | { ok: true; step: number; crta: PlatformMfaCrtaReceipt }
  | {
      ok: false;
      reason: "not_enrolled" | "locked" | "invalid_format" | "invalid_code" | "replayed_code";
      retryAfterSeconds?: number;
      crta: PlatformMfaCrtaReceipt;
    };

export async function verifyStoredPlatformTotp(params: {
  userId: string;
  email: string;
  role: string;
  code: string;
  accessScope: PlatformAccessScope;
  requireEnabled: boolean;
  activateOnSuccess?: boolean;
  nowMs?: number;
}): Promise<VerifyStoredTotpResult> {
  const nowMs = params.nowMs ?? Date.now();
  const rec = await getPlatformMfaRecord(params.userId);
  if (!rec || (params.requireEnabled && !rec.enabled)) {
    const crta = emitMfaCrtaReceipt({
      event: "rejected",
      userId: params.userId,
      email: params.email,
      role: params.role,
      accessScope: params.accessScope,
    });
    return { ok: false, reason: "not_enrolled", crta };
  }

  if (rec.lockedUntil && rec.lockedUntil.getTime() > nowMs) {
    const retryAfterSeconds = Math.max(1, Math.ceil((rec.lockedUntil.getTime() - nowMs) / 1000));
    const crta = emitMfaCrtaReceipt({
      event: "locked",
      userId: params.userId,
      email: params.email,
      role: params.role,
      accessScope: params.accessScope,
    });
    return { ok: false, reason: "locked", retryAfterSeconds, crta };
  }

  const secret = decrypt(rec.secretCiphertext);
  const check = verifyTotpCode(secret, params.code, {
    nowMs,
    lastUsedStep: rec.lastUsedStep,
  });

  if (!check.ok) {
    const nextAttempts = rec.failedAttempts + 1;
    const lockedUntil = nextAttempts >= TOTP_MAX_FAILED_ATTEMPTS ? new Date(nowMs + TOTP_LOCKOUT_MS) : null;
    const crta = emitMfaCrtaReceipt({
      event: lockedUntil ? "locked" : check.reason === "replayed_code" ? "replayed" : "rejected",
      userId: params.userId,
      email: params.email,
      role: params.role,
      accessScope: params.accessScope,
    });
    await pool.query(
      `UPDATE platform_user_mfa
          SET failed_attempts = $2,
              locked_until = $3,
              last_crta_tag = COALESCE($4, last_crta_tag)
        WHERE user_id = $1`,
      [params.userId, nextAttempts, lockedUntil, crta.crtaTag],
    );
    return {
      ok: false,
      reason: lockedUntil ? "locked" : check.reason,
      ...(lockedUntil ? { retryAfterSeconds: Math.ceil(TOTP_LOCKOUT_MS / 1000) } : {}),
      crta,
    };
  }

  const crta = emitMfaCrtaReceipt({
    event: params.activateOnSuccess ? "enrolled" : "verified",
    userId: params.userId,
    email: params.email,
    role: params.role,
    accessScope: params.accessScope,
    step: check.step,
  });

  // Atomic replay-resistance guard: only advance last_used_step if it is still < check.step
  const updated = await pool.query<{ user_id: string }>(
    `UPDATE platform_user_mfa
        SET enabled = CASE WHEN $4::boolean THEN true ELSE enabled END,
            verified_at = NOW(),
            last_used_step = $2,
            failed_attempts = 0,
            locked_until = NULL,
            last_crta_tag = COALESCE($3, last_crta_tag)
      WHERE user_id = $1
        AND (last_used_step IS NULL OR last_used_step < $2)
      RETURNING user_id`,
    [params.userId, check.step, crta.crtaTag, params.activateOnSuccess === true],
  );

  if (updated.rows.length === 0) {
    const replayCrta = emitMfaCrtaReceipt({
      event: "replayed",
      userId: params.userId,
      email: params.email,
      role: params.role,
      accessScope: params.accessScope,
      step: check.step,
    });
    return { ok: false, reason: "replayed_code", crta: replayCrta };
  }

  return { ok: true, step: check.step, crta };
}

export async function disablePlatformTotp(params: {
  userId: string;
  email: string;
  role: string;
  accessScope: PlatformAccessScope;
}): Promise<PlatformMfaCrtaReceipt> {
  const ready = await ensurePlatformMfaSchema();
  if (ready) {
    await pool.query(`DELETE FROM platform_user_mfa WHERE user_id = $1`, [params.userId]);
  }
  return emitMfaCrtaReceipt({
    event: "disabled",
    userId: params.userId,
    email: params.email,
    role: params.role,
    accessScope: params.accessScope,
  });
}
