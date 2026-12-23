import type { Request, Response, NextFunction } from "express";
import { randomUUID } from "node:crypto";
import { db } from "@workspace/db";
import { auditLogsTable } from "@workspace/db";
import { isAdminEmail, isSuperAdminEmail } from "@workspace/admin-emails";
import { validMacOwnerClaims } from "../lib/macOwnerAccess.js";
import { beginApiOperation, retainApiOperation, deliverApiOperation } from "../services/apiOperationJournal.js";
import { recordApiOperation } from "../services/apiOperationEvidence.js";
import { apiAuditJournalEnabled } from "../services/auditCaptureConfig.js";
import { observeAuditCapture } from "../services/auditCollectionHealth.js";
import { auditFailureDiagnostics } from "../services/auditFailureDiagnostics.js";
import jwt from "jsonwebtoken";
import { validLocalOperatorClaims, isLocalOperatorRequest } from "../lib/localOperatorAccess.js";

const JWT_SECRET = process.env.SESSION_SECRET ?? null;
const TOKEN_EXPIRY = "30d";

if (!JWT_SECRET) {
  console.error("[security] CRITICAL: SESSION_SECRET env var is not set — session tokens will not work.");
}

// ── Token helpers ─────────────────────────────────────────────────────────────

export interface VerifiedSessionToken {
  email: string;
  isAdmin: boolean;
  verifiedClerkUserId?: string;
}

function isCanonicalClerkUserId(value: unknown): value is string {
  return typeof value === "string" && /^user_[A-Za-z0-9_-]+$/.test(value);
}

export function generateToken(email: string, isAdmin: boolean): string {
  if (!JWT_SECRET) throw new Error("SESSION_SECRET not configured");
  return jwt.sign({ email, isAdmin }, JWT_SECRET, { expiresIn: TOKEN_EXPIRY });
}

export function generateClerkExchangeToken(email: string, isAdmin: boolean, clerkUserId: string): string {
  if (!JWT_SECRET) throw new Error("SESSION_SECRET not configured");
  if (!isCanonicalClerkUserId(clerkUserId)) throw new Error("Canonical Clerk user ID required");
  return jwt.sign({ email, isAdmin, source: "clerk", clerkUserId }, JWT_SECRET, { expiresIn: TOKEN_EXPIRY });
}

export function generateActionToken(email: string, action: string): string {
  if (!JWT_SECRET) throw new Error("SESSION_SECRET not configured");
  return jwt.sign({ sub: email, action, purpose: "admin_action_otp" }, JWT_SECRET, { expiresIn: "5m" });
}

export function verifyToken(token: string): VerifiedSessionToken | null {
  if (!JWT_SECRET) return null;
  try {
    const payload = jwt.verify(token, JWT_SECRET) as Record<string, unknown>;
    if (payload.macOwner !== undefined) {
      if (!validMacOwnerClaims(payload)) return null;
      return { email: payload.email as string, isAdmin: true };
    }
    if (payload.localOperator !== undefined) {
      if (!validLocalOperatorClaims(payload)) return null;
      return { email: payload.email as string, isAdmin: false };
    }
    // Session tokens are the narrow `{ email, isAdmin }` legacy shape.
    // In particular, action/OTP tokens carry a `purpose` and `sub` but are
    // signed by the same secret; never treat their truthy verification as a
    // user session or offline deployment identity.
    if (
      typeof payload.email !== "string" ||
      !payload.email.trim() ||
      typeof payload.isAdmin !== "boolean" ||
      payload.purpose !== undefined ||
      payload.action !== undefined ||
      payload.sub !== undefined
    ) {
      return null;
    }
    return {
      email: payload.email,
      isAdmin: payload.isAdmin,
      ...(payload.source === "clerk" && isCanonicalClerkUserId(payload.clerkUserId)
        ? { verifiedClerkUserId: payload.clerkUserId }
        : {}),
    };
  } catch {
    return null;
  }
}

// ── Request email resolution ──────────────────────────────────────────────────
// Priority: verified JWT > raw X-User-Email header (backward compat for public callers)
// If a token is present but invalid → returns null (rejects the claim)

export function getUserEmail(req: Request): string | null {
  const verifiedEmail = (req as any).verifiedEmail;
  if (typeof verifiedEmail === "string" && verifiedEmail.trim()) {
    return verifiedEmail.trim().toLowerCase();
  }
  const authHeader = req.headers["authorization"] as string | undefined;
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    const payload = verifyToken(token);
    // Token present but invalid/expired → do NOT fall back to header
    return payload ? payload.email : null;
  }
  // No token — honour X-User-Email header (legacy / public callers)
  // Prefix with "unverified:" so audit logs clearly distinguish claimed vs proven identity.
  const h = req.headers["x-user-email"];
  if (!h) return null;
  const raw = (Array.isArray(h) ? h[0] : h).trim().toLowerCase();
  return raw ? `unverified:${raw}` : null;
}

// ── requireAuth middleware ────────────────────────────────────────────────────
// Enforces a valid Bearer token. Attach req.verifiedEmail for downstream use.
// Use on routes that must not be reachable without an authenticated session.

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers["authorization"] as string | undefined;
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  const payload = verifyToken(authHeader.slice(7));
  if (!localOperatorTokenRequestAllowed(req, authHeader.slice(7))) {
    res.status(403).json({ error: "local_operator_loopback_required" });
    return;
  }
  if (!payload) {
    res.status(401).json({ error: "Session expired. Please sign in again." });
    return;
  }
  (req as any).verifiedEmail = payload.email;
  (req as any).verifiedIsAdmin = payload.isAdmin;
  next();
}

// ── requireAdmin middleware ───────────────────────────────────────────────────
// Chain AFTER `requireAuth`. Rejects with 403 if the verified JWT does not
// carry isAdmin === true. The token's isAdmin claim is set at sign-in time
// from ADMIN_EMAILS, so this is the canonical server-side admin gate.
//
// Usage:  router.use(requireAuth, requireAdmin, adminOnlyHandlers)
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const verified = (req as any).verifiedIsAdmin;
  const email = (req as any).verifiedEmail as string | undefined;
  if (verified !== true) {
    res.status(403).json({
      error: "Admin access required.",
      ...(email ? { signedInAs: email } : {}),
    });
    return;
  }
  next();
}

// ── requireSuperAdmin middleware ──────────────────────────────────────────────
// Chain AFTER `requireAuth`. Rejects with 403 unless the verified email is in
// SUPER_ADMINS (GP-#1139 NSAD — Nucleus Super Admin Delegation).
// Use for elevated-authority operations: cross-vertical field-server control,
// governance receipt signing authority delegation, platform-wide feature flags.
//
// Usage:  router.post("/route", requireAuth, requireSuperAdmin, handler)
export function requireSuperAdmin(req: Request, res: Response, next: NextFunction): void {
  const email = (req as any).verifiedEmail as string | undefined;
  if (!email || !isSuperAdminEmail(email)) {
    res.status(403).json({
      error:   "Super-admin access required.",
      ...(email ? { signedInAs: email } : {}),
    });
    return;
  }
  next();
}

// ── optionalAuth middleware ───────────────────────────────────────────────────
// Like requireAuth, but never rejects. If a valid Bearer token is present,
// attaches req.verifiedEmail / verifiedIsAdmin so downstream code can scope
// data to the signed-in user. If the header is missing or invalid, the
// request continues anonymously (handler decides what to do).
//
// Used by routes that are publicly reachable but still want to honor an
// existing session — e.g. the recruiting CRM, which is a free anonymous tool
// in kojie-tools but still surfaces a signed-in guardian-qs user's existing
// email-scoped contacts/pipeline/notes.
export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const authenticatedReq = req as Request & {
    verifiedEmail?: string;
    verifiedIsAdmin?: boolean;
    verifiedClerkUserId?: string;
  };
  // Never let request properties supplied by earlier untrusted middleware be
  // mistaken for claims verified from this request's signed API token.
  delete authenticatedReq.verifiedEmail;
  delete authenticatedReq.verifiedIsAdmin;
  delete authenticatedReq.verifiedClerkUserId;

  const authHeader = req.headers["authorization"] as string | undefined;
  if (authHeader?.startsWith("Bearer ")) {
    const payload = verifyToken(authHeader.slice(7));
    if (payload) {
      authenticatedReq.verifiedEmail = payload.email;
      authenticatedReq.verifiedIsAdmin = payload.isAdmin;
      if (payload.verifiedClerkUserId) {
        authenticatedReq.verifiedClerkUserId = payload.verifiedClerkUserId;
      }
    }
  }
  next();
}

export function isAdmin(email: string | null): boolean {
  return isAdminEmail(email);
}

// ── requireActionToken ────────────────────────────────────────────────────────
// Validates the X-Admin-Action-Token header issued by /api/admin/otp/action-verify.
// Must be chained AFTER requireAuth + requireAdmin. Binds the token to:
//   - the session's verified email  (prevents token reuse across sessions)
//   - the expected action type      (prevents reuse of one action's token for another)
//
// Usage: router.post("/route", requireAuth, requireAdmin, requireActionToken("update_ai_timeout"), handler)
export function requireActionToken(action: string) {
  return function(req: Request, res: Response, next: NextFunction): void {
    if (!JWT_SECRET) {
      res.status(503).json({ error: "Action tokens not configured" });
      return;
    }
    const header = req.headers["x-admin-action-token"] as string | undefined;
    if (!header) {
      res.status(403).json({
        error:   "action_token_required",
        message: "This action requires additional verification. Complete the OTP challenge first.",
        action,
      });
      return;
    }
    try {
      const payload = jwt.verify(header, JWT_SECRET) as Record<string, unknown>;
      if (payload.purpose !== "admin_action_otp") throw new Error("wrong_purpose");
      if (payload.action  !== action)              throw new Error("wrong_action");
      const sessionEmail = (req as any).verifiedEmail as string | undefined;
      if (payload.sub !== sessionEmail)            throw new Error("email_mismatch");
    } catch {
      res.status(403).json({
        error:   "invalid_action_token",
        message: "Verification token is invalid, expired, or not scoped to this action.",
      });
      return;
    }
    next();
  };
}

// ── Platform JWT (local account system — offline / customer deployments) ──────
//
// Platform users are stored in platform_users (Postgres). Their JWT is signed
// with the same SESSION_SECRET but carries source:"platform" so it is
// distinguishable from legacy session tokens. This lets the two auth systems
// (Clerk for cloud; platform-local for offline) coexist on the same server.
//
// Payload: { sub: userId, email, name, role, source: "platform", iat, exp }

const PLATFORM_TOKEN_EXPIRY = "7d";

const platformUserSessionEpoch = new Map<string, number>();

/** Immediately invalidates all previously issued platform JWTs for userId in this process. */
export function revokePlatformUserSessions(userId: string): void {
  platformUserSessionEpoch.set(userId, (platformUserSessionEpoch.get(userId) ?? 0) + 1);
}

export interface PlatformTokenMfaClaim {
  verified?: boolean;
  method?: string;
  verifiedAt?: string;
  crtaTag?: string | null;
  amr?: string[];
  mfaVerifiedAt?: string;
}

export function generatePlatformToken(
  userId: string,
  email: string,
  name: string,
  role: string,
  options?: PlatformTokenMfaClaim,
): string {
  if (!JWT_SECRET) throw new Error("SESSION_SECRET not configured");
  const pv = platformUserSessionEpoch.get(userId) ?? 0;
  const isMfaVerified = options?.verified === true || Boolean(options?.mfaVerifiedAt);
  const mfaTimestamp = options?.verifiedAt ?? options?.mfaVerifiedAt;
  return jwt.sign(
    {
      sub: userId,
      email,
      name,
      role,
      source: "platform",
      pv,
      ...(options?.amr ? { amr: options.amr } : {}),
      ...(mfaTimestamp ? { mfaVerifiedAt: mfaTimestamp } : {}),
      ...(isMfaVerified
        ? {
            mfaVerified: true,
            ...(options?.method ? { mfaMethod: options.method } : {}),
            ...(mfaTimestamp ? { mfaAt: mfaTimestamp } : {}),
            ...(options?.crtaTag ? { mfaCrtaTag: options.crtaTag } : {}),
          }
        : {}),
    },
    JWT_SECRET,
    { expiresIn: PLATFORM_TOKEN_EXPIRY },
  );
}

export type PlatformMfaTokenKind = "mfa_challenge" | "mfa_enroll";

/**
 * Issues a short-lived (5 min) token scoped strictly to completing Hub MFA
 * verification or initial MFA enrollment. Uses `source: "platform_mfa"` so
 * `verifyPlatformToken` unconditionally rejects it on all normal API routes.
 */
export function generatePlatformMfaToken(
  user: { id: string; email: string; name: string; role: string },
  kind: PlatformMfaTokenKind,
): string {
  if (!JWT_SECRET) throw new Error("SESSION_SECRET not configured");
  const pv = platformUserSessionEpoch.get(user.id) ?? 0;
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.name, role: user.role, source: "platform_mfa", purpose: kind, pv },
    JWT_SECRET,
    { expiresIn: "5m" },
  );
}

export function verifyPlatformMfaToken(
  token: string,
  expectedKind: PlatformMfaTokenKind,
): { userId: string; email: string; name: string; role: string; purpose: PlatformMfaTokenKind } | null {
  if (!JWT_SECRET) return null;
  try {
    const p = jwt.verify(token, JWT_SECRET) as Record<string, unknown>;
    if (p.source !== "platform_mfa" || p.purpose !== expectedKind) return null;
    if (!p.sub || !p.email || !p.role) return null;
    const requiredEpoch = platformUserSessionEpoch.get(p.sub as string) ?? 0;
    const tokenEpoch = typeof p.pv === "number" ? p.pv : 0;
    if (tokenEpoch < requiredEpoch) return null;
    return {
      userId: p.sub as string,
      email: p.email as string,
      name: (p.name as string) ?? "",
      role: p.role as string,
      purpose: expectedKind,
    };
  } catch {
    return null;
  }
}

export function generateLocalOperatorToken(user: { id: string; email: string; name: string; role: string; identityKind: string }): string {
  if (!JWT_SECRET) throw new Error("SESSION_SECRET not configured");
  const claims = { sub: user.id, email: user.email, name: user.name, role: user.role,
    source: "platform", localOperator: true, isAdmin: false, identityKind: user.identityKind, scope: "hub-computer-only" };
  if (!validLocalOperatorClaims(claims)) throw new Error("Local operator authority unavailable.");
  return jwt.sign(claims, JWT_SECRET, { expiresIn: "30m" });
}

export function generateMacOwnerToken(
  user: { id: string; email: string; name: string; role: string },
  pin: { installationId: string; keyId: string },
): string {
  if (!JWT_SECRET) throw new Error("SESSION_SECRET not configured");
  const claims = { sub: user.id, email: user.email, name: user.name, role: user.role,
    source: "platform", macOwner: true, isAdmin: true, installationId: pin.installationId, ownerKeyId: pin.keyId,
    identityKind: "authenticated-local-owner", scope: "installation-owner" };
  if (!validMacOwnerClaims(claims)) throw new Error("Native owner authority unavailable.");
  return jwt.sign(claims, JWT_SECRET, { expiresIn: "30m" });
}

/** Decode only to impose a restriction; decoded claims never authorize. */
export function localOperatorTokenRequestAllowed(req: Request, token: string): boolean {
  const claims = jwt.decode(token);
  if (claims && typeof claims === "object" && claims.macOwner !== undefined)
    return validMacOwnerClaims(claims as Record<string, unknown>) && isLocalOperatorRequest(req);
  return !(claims && typeof claims === "object" && claims.localOperator !== undefined) ||
    (validLocalOperatorClaims(claims as Record<string, unknown>) && isLocalOperatorRequest(req));
}

export function isVerifiedLocalOperatorRequest(req: Request): boolean {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  const p = token ? verifyPlatformToken(token) : null;
  return !!p && (p.localOperator === true || p.macOwner === true) && isLocalOperatorRequest(req);
}

export async function guardLocalOperatorToken(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (token && !localOperatorTokenRequestAllowed(req, token)) {
    res.status(403).json({ error: "local_operator_loopback_required" }); return;
  }
  const decoded = token && jwt.decode(token);
  if (decoded && typeof decoded === "object" && decoded.macOwner !== undefined) {
    const p = token ? verifyPlatformToken(token) : null;
    if (!p?.macOwner) { res.status(401).json({ error: "mac_owner_session_invalid" }); return; }
    try {
      const { db, platformUsersTable } = await import("@workspace/db");
      const { eq } = await import("drizzle-orm");
      const u = (await db.select().from(platformUsersTable).where(eq(platformUsersTable.id, p.userId)))[0];
      if (!u?.active || u.role !== p.role || u.email !== p.email || u.name !== p.name) {
        res.status(403).json({ error: "mac_owner_account_changed" }); return;
      }
    } catch { res.status(503).json({ error: "mac_owner_account_unavailable" }); return; }
  }
  next();
}

export function verifyPlatformToken(
  token: string,
): {
  userId: string;
  email: string;
  name: string;
  role: string;
  localOperator?: boolean;
  macOwner?: boolean;
  mfaVerified?: boolean;
  mfaMethod?: string;
  mfaAt?: string;
  mfaCrtaTag?: string;
} | null {
  if (!JWT_SECRET) return null;
  try {
    const p = jwt.verify(token, JWT_SECRET) as Record<string, unknown>;
    if (p.source !== "platform") return null;
    if (p.macOwner !== undefined && !validMacOwnerClaims(p)) return null;
    if (p.localOperator !== undefined && !validLocalOperatorClaims(p)) return null;
    if (!p.sub || !p.email || !p.role) return null;
    const requiredEpoch = platformUserSessionEpoch.get(p.sub as string) ?? 0;
    const tokenEpoch = typeof p.pv === "number" ? p.pv : 0;
    if (tokenEpoch < requiredEpoch) return null;
    const mfaAt = typeof p.mfaAt === "string" ? p.mfaAt : (typeof p.mfaVerifiedAt === "string" ? p.mfaVerifiedAt : undefined);
    const mfaVerified = p.mfaVerified === true || Boolean(mfaAt);
    return {
      userId: p.sub as string,
      email: p.email as string,
      name: (p.name as string) ?? "",
      role: p.role as string,
      ...(p.localOperator === true ? { localOperator: true } : {}),
      ...(p.macOwner === true ? { macOwner: true } : {}),
      ...(mfaVerified ? { mfaVerified: true } : {}),
      ...(typeof p.mfaMethod === "string" ? { mfaMethod: p.mfaMethod } : {}),
      ...(mfaAt ? { mfaAt } : {}),
      ...(typeof p.mfaCrtaTag === "string" ? { mfaCrtaTag: p.mfaCrtaTag } : {}),
    };
  } catch {
    return null;
  }
}

/** Attaches req.platformUserId / platformEmail / platformRole / platformMfa*. Rejects 401 if missing/invalid. */
export function requirePlatformAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers["authorization"] as string | undefined;
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ error: "platform_auth_required", message: "Please sign in to the Hub." });
    return;
  }
  const payload = verifyPlatformToken(authHeader.slice(7));
  if (!localOperatorTokenRequestAllowed(req, authHeader.slice(7))) {
    res.status(403).json({ error: "local_operator_loopback_required" }); return;
  }
  if (!payload) {
    res.status(401).json({ error: "platform_token_invalid", message: "Session expired — please sign in again." });
    return;
  }
  (req as any).platformUserId = payload.userId;
  (req as any).platformEmail  = payload.email;
  (req as any).platformName   = payload.name;
  (req as any).platformRole   = payload.role;
  (req as any).localOperator = payload.localOperator === true;
  (req as any).macOwner = payload.macOwner === true;
  (req as any).platformMfaVerified = payload.mfaVerified === true;
  (req as any).platformMfaMethod = payload.mfaMethod ?? null;
  (req as any).platformMfaAt = payload.mfaAt ?? null;
  (req as any).platformMfaCrtaTag = payload.mfaCrtaTag ?? null;
  next();
}

const ADMIN_ROLES = new Set(["admin", "superAdmin"]);

function isPlatformCmmcMfaEnforcedEnv(): boolean {
  const raw = (process.env.PLATFORM_ENFORCE_CMMC_MFA ?? "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

/** Chain AFTER requirePlatformAuth. Rejects 403 unless the session carries an MFA-verified claim. */
export function requirePlatformMfa(req: Request, res: Response, next: NextFunction): void {
  if ((req as any).platformMfaVerified !== true) {
    res.status(403).json({
      error: "platform_mfa_required",
      cmmcPractice: "IA.L2-3.5.3",
      message: "Multifactor authentication is required for this action.",
    });
    return;
  }
  next();
}

const DEFAULT_MFA_STEPUP_TTL_SECONDS = 900; // 15 minutes

export function getPlatformMfaStepUpTtlSeconds(): number {
  const parsed = Number(process.env.PLATFORM_MFA_STEPUP_TTL_SECONDS ?? DEFAULT_MFA_STEPUP_TTL_SECONDS);
  return Number.isFinite(parsed) && parsed >= 30 ? Math.floor(parsed) : DEFAULT_MFA_STEPUP_TTL_SECONDS;
}

/**
 * Chain AFTER requirePlatformAuth. Enforces a fresh MFA verification within
 * maxAgeSeconds (default 15 minutes) for privileged PCM / Pi / enclave actions.
 */
export function requireFreshPlatformMfa(maxAgeSeconds?: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ttlSeconds = maxAgeSeconds ?? getPlatformMfaStepUpTtlSeconds();
    const verified = (req as any).platformMfaVerified === true;
    const mfaAtRaw = (req as any).platformMfaAt as string | null | undefined;
    const mfaAtMs = typeof mfaAtRaw === "string" ? Date.parse(mfaAtRaw) : NaN;
    const ageMs = Number.isFinite(mfaAtMs) ? Date.now() - mfaAtMs : Infinity;

    if (!verified || !Number.isFinite(mfaAtMs) || ageMs < 0 || ageMs > ttlSeconds * 1000) {
      res.status(403).json({
        error: "platform_mfa_stepup_required",
        cmmcPractice: "IA.L2-3.5.3",
        maxAgeSeconds: ttlSeconds,
        message: "Privileged PCM/Pi execution requires a fresh MFA verification within the step-up policy window.",
      });
      return;
    }
    next();
  };
}

/** Chain AFTER requirePlatformAuth. Rejects 403 if role is viewer or operator, or lacks MFA when enforced. */
export function requirePlatformAdmin(req: Request, res: Response, next: NextFunction): void {
  const role = (req as any).platformRole as string | undefined;
  if (!role || !ADMIN_ROLES.has(role)) {
    res.status(403).json({ error: "platform_admin_required" });
    return;
  }
  if (isPlatformCmmcMfaEnforcedEnv() && (req as any).platformMfaVerified !== true) {
    res.status(403).json({
      error: "platform_mfa_required",
      cmmcPractice: "IA.L2-3.5.3",
      message: "Privileged Hub administration requires a verified MFA session.",
    });
    return;
  }
  next();
}

/** Chain AFTER requirePlatformAuth. Rejects 403 if role is not superAdmin, or lacks MFA when enforced. */
export function requirePlatformSuperAdmin(req: Request, res: Response, next: NextFunction): void {
  if ((req as any).platformRole !== "superAdmin") {
    res.status(403).json({ error: "platform_super_admin_required" });
    return;
  }
  if (isPlatformCmmcMfaEnforcedEnv() && (req as any).platformMfaVerified !== true) {
    res.status(403).json({
      error: "platform_mfa_required",
      cmmcPractice: "IA.L2-3.5.3",
      message: "Super-admin Hub actions require a verified MFA session.",
    });
    return;
  }
  next();
}

// ── requireApiKey middleware ──────────────────────────────────────────────────
// Server-to-server / programmatic access gate. Validates the key against
// KOJIE_API_KEY using a constant-time comparison. Accepted in two forms:
//   • x-api-key: <key>           (preferred — machine-to-machine / shell scripts)
//   • Authorization: Bearer <key> (browser clients using apiHeaders() pattern)
// Fail-closed: if KOJIE_API_KEY is unset, every request is rejected.
const KOJIE_API_KEY = process.env.KOJIE_API_KEY ?? null;
if (!KOJIE_API_KEY) {
  console.warn("[security] KOJIE_API_KEY not set — requireApiKey routes will reject all requests.");
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function requireApiKey(req: Request, res: Response, next: NextFunction): void {
  if (!KOJIE_API_KEY) {
    res.status(503).json({ error: "api_key_not_configured" });
    return;
  }

  // Accept either:
  //   x-api-key: <key>              (direct API / test clients)
  //   Authorization: Bearer <key>   (loot-sync.sh, LootViewer, kojie-hub.ts clients)
  let provided: string | undefined;

  const xApiKey = req.headers["x-api-key"];
  if (xApiKey) {
    provided = Array.isArray(xApiKey) ? xApiKey[0] : xApiKey;
  } else {
    const auth = req.headers["authorization"] as string | undefined;
    if (auth?.startsWith("Bearer ")) {
      provided = auth.slice(7);
    }
  }

  if (!provided || !constantTimeEqual(provided, KOJIE_API_KEY)) {
    res.status(401).json({ error: "invalid_api_key" });
    return;
  }
  next();
}

// ── requireParentOrigin middleware ────────────────────────────────────────────
// Restricts access to the intelligence-layer endpoints to:
//   • Browser requests from gpcybersecurity.com (or www.) over https
//   • Server-to-server callers with no Origin header
// NOTE: the Origin header is trivially set by non-browser clients, so this is
// a defense-in-depth control layered on top of `requireApiKey`, not a
// standalone trust boundary.
const PARENT_ORIGIN_RE = /^https?:\/\/(www\.)?gpcybersecurity\.com$/;

export function requireParentOrigin(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers["origin"] as string | undefined;
  if (!origin) return next(); // server-to-server
  if (PARENT_ORIGIN_RE.test(origin)) return next();
  res.status(403).json({ error: "origin_not_allowed" });
}

// ── Audit middleware ──────────────────────────────────────────────────────────

let auditRequestsInFlight = 0;
export function auditMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  const monotonicStart = performance.now();
  const path = req.path.split("?")[0]!.split("#")[0]!;
  if (path === "/health" || path === "/api/health") return next();
  observeAuditCapture("started");
  const requestId = randomUUID();
  res.setHeader?.("X-GP-Audit-Correlation-ID", requestId);
  const warn = (phase: "capacity" | "admission" | "terminal" | "delivery-pending" | "non-durable-delivery", error?: unknown) => {
    observeAuditCapture(phase, requestId);
    const warning = { component: "audit-evidence", phase, requestId, ...auditFailureDiagnostics(error) };
    if (req.log) req.log.error(warning, "API audit capture is not confirmed; review the request journal");
    else process.emitWarning(JSON.stringify({ ...warning, collectionConfirmed: false }), { code: "GP_AUDIT_COLLECTION_FAILED" });
  };
  if (auditRequestsInFlight >= 128) { warn("capacity"); return next(); }
  auditRequestsInFlight++;
  // Proxy headers are caller-controlled unless separately authenticated; preserve the real peer.
  const ip = req.socket?.remoteAddress || null;
  const observation = { requestId, method: req.method, path, ipAddress: ip,
    userAgent: null, startedAt: new Date(start) };
  const journalEnabled = apiAuditJournalEnabled();
  const admitted = journalEnabled
    ? beginApiOperation(observation).catch(error => { warn("admission", error); })
    : Promise.resolve();
  let observed = false;
  const terminal = (completion: "completed" | "interrupted") => {
    if (observed) return;
    observed = true;
    observeAuditCapture(completion);
    res.removeListener("finish", finished);
    res.removeListener("close", interrupted);
    req.removeListener?.("aborted", interrupted);
    // Resolve after endpoint authentication, not before optionalAuth has populated identity.
    const userEmail = getUserEmail(req);
    const latencyMs = Math.max(0, Math.round(performance.now() - monotonicStart));
    const input = { ...observation, userEmail, terminalAt: new Date(), completion,
      statusCode: completion === "completed" ? res.statusCode : null, latencyMs,
      actor: getApiAuditActor(req, userEmail) };
    void admitted.then(async () => {
      if (!journalEnabled) {
        try { await recordApiOperation(input); } catch (error) { warn("non-durable-delivery", error); }
        return;
      }
      try { await retainApiOperation(input); } catch (error) { warn("terminal", error); return; }
      try { await deliverApiOperation(requestId); } catch (error) { warn("delivery-pending", error); }
    }).finally(() => { auditRequestsInFlight--; });

    if (res.statusCode >= 400) {
      const level = res.statusCode >= 500 ? "SERVER_ERROR" : "CLIENT_ERROR";
      console.warn(
        JSON.stringify({
          ts: new Date().toISOString(),
          type: level,
          method: req.method,
          path,
          status: res.statusCode,
          user: userEmail ?? "anon",
          ip,
          latencyMs,
        })
      );
    }
  };
  const finished = () => terminal("completed");
  const interrupted = () => terminal("interrupted");
  res.once("finish", finished);
  res.once("close", interrupted);
  req.once?.("aborted", interrupted);
  next();
}

/** Classify verified account/device provenance without treating a Hub installation as a human. */
export function getApiAuditActor(req: Request, email = getUserEmail(req)): import("../services/apiOperationEvidence.js").ApiAuditActor {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  const platform = token ? verifyPlatformToken(token) : null;
  if (platform && email === platform.email.trim().toLowerCase() && localOperatorTokenRequestAllowed(req, token!)) {
    return { kind: platform.localOperator ? "installation-operator" : "authenticated-account",
      subject: platform.userId, source: "platform-session", humanIdentityEstablished: false };
  }
  const verified = !!email && !email.startsWith("unverified:");
  return { kind: verified ? "authenticated-account" : email ? "unverified-claim" : "anonymous",
    subject: verified ? ((req as Request & { verifiedClerkUserId?: string }).verifiedClerkUserId ?? email) : null,
    source: verified ? "verified-account" : "none", humanIdentityEstablished: false };
}
