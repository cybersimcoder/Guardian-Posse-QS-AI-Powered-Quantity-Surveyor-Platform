/**
 * Platform Authentication — local account system for offline / customer-owned deployments.
 *
 * Public endpoints (no auth required — must be in Clerk bypass list in app.ts):
 *   GET  /platform/setup-status      — { setupComplete, deploymentName }
 *   POST /platform/setup             — create first superAdmin (locked once any user exists)
 *   POST /platform/login             — scrypt verify → platform JWT
 *   POST /platform/accept-invite     — validate invite token, set name+password → JWT
 *
 * Authenticated endpoints (requirePlatformAuth):
 *   GET  /platform/me                — current user info
 *   POST /platform/change-password   — change own password
 *
 * Admin endpoints (requirePlatformAdmin):
 *   GET  /platform/users             — list all users
 *   POST /platform/invite            — create invite link (returns token URL)
 *   PATCH /platform/users/:id        — update role / active
 *   DELETE /platform/invites/:id     — revoke a pending invite
 */
import { Router } from "express";
import { sql } from "drizzle-orm";
import { localOperatorRuntimeEnabled, isLocalOperatorRequest, loadLocalOperatorIdentity, localOperatorUser } from "../lib/localOperatorAccess.js";
import { generateLocalOperatorToken } from "../middleware/security.js";
import { scrypt, randomBytes, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { db } from "@workspace/db";
import { platformUsersTable, platformInvitesTable, userSessionsTable } from "@workspace/db";
import { eq, count, and, gt, isNull } from "drizzle-orm";
import { createMacOwnerRouter } from "./mac-owner-auth.js";
import { guardCloudFirstAdmin } from "../middleware/cloudFirstAdminGuard.js";
import { logger } from "../lib/logger.js";
import {
  generatePlatformToken,
  generatePlatformMfaToken,
  verifyPlatformMfaToken,
  verifyPlatformToken,
  revokePlatformUserSessions,
  requirePlatformAuth,
  requirePlatformAdmin,
  requirePlatformSuperAdmin,
} from "../middleware/security.js";
import {
  buildOtpAuthUri,
  consumeRecoveryCode,
  decryptMfaSecret,
  encryptMfaSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  getPlatformMfaPolicy,
  isPrivilegedPlatformRole,
  PLATFORM_MFA_LOCKOUT_MS,
  PLATFORM_MFA_LOCKOUT_THRESHOLD,
  requiresPlatformMfaForRole,
  verifyTotpCode,
} from "../lib/platformMfa.js";
import { ensurePlatformMfaSchema } from "../lib/platformMfaSchema.js";

const router = Router();
router.use(createMacOwnerRouter());
const scryptAsync = promisify(scrypt);

const ROLE_ORDER = ["viewer", "operator", "admin", "superAdmin"] as const;
type Role = typeof ROLE_ORDER[number];
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// ── Password helpers ──────────────────────────────────────────────────────────

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hashHex] = stored.split(":");
  if (!salt || !hashHex) return false;
  try {
    const storedBuf = Buffer.from(hashHex, "hex");
    const derived = (await scryptAsync(password, salt, 64)) as Buffer;
    if (storedBuf.length !== derived.length) return false;
    return timingSafeEqual(storedBuf, derived);
  } catch {
    return false;
  }
}

function sha256hex(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

function validatePassword(pw: string): string | null {
  if (pw.length < 12) return "Password must be at least 12 characters.";
  if (!/[A-Z]/.test(pw)) return "Password must contain at least one uppercase letter.";
  if (!/[0-9]/.test(pw)) return "Password must contain at least one number.";
  return null;
}

function isValidRole(r: string, max: Role = "admin"): r is Role {
  const maxIdx = ROLE_ORDER.indexOf(max);
  const idx = ROLE_ORDER.indexOf(r as Role);
  return idx >= 0 && idx <= maxIdx;
}

// ── GET /platform/setup-status ────────────────────────────────────────────────
router.get("/platform/setup-status", async (_req, res) => {
  try {
    const rows = await db.select({ n: count() }).from(platformUsersTable);
    const userCount = Number(rows[0]?.n ?? 0);
    return res.json({
      setupComplete: userCount > 0,
      deploymentName: process.env.DEPLOYMENT_NAME ?? "Guardian Posse Hub",
    });
  } catch (err) {
    logger.error({ err, event: "platform_setup_status_error" }, "[platform-auth] setup-status error");
    return res.status(500).json({ error: "database_unavailable" });
  }
});

// ── POST /platform/setup ──────────────────────────────────────────────────────
// Creates the first superAdmin. Locked after any user exists.
router.post("/platform/setup", guardCloudFirstAdmin, async (req, res) => {
  try {
    await ensurePlatformMfaSchema();
    const rows = await db.select({ n: count() }).from(platformUsersTable);
    if (Number(rows[0]?.n ?? 0) > 0) {
      return res.status(409).json({ error: "setup_already_complete", message: "Setup is already complete. Please log in." });
    }

    const { email, name, password, deploymentName } = req.body as {
      email?: string; name?: string; password?: string; deploymentName?: string;
    };

    if (!email || !name || !password) {
      return res.status(400).json({ error: "missing_fields", message: "email, name, and password are required." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "invalid_email" });
    }
    const pwErr = validatePassword(password);
    if (pwErr) return res.status(400).json({ error: "weak_password", message: pwErr });

    // Persist optional deployment name in env (best-effort — not critical if it fails)
    if (deploymentName) {
      process.env["DEPLOYMENT_NAME"] = deploymentName.trim().slice(0, 80);
    }

    const passwordHash = await hashPassword(password);
    const user = await db.transaction(async tx => {
      // Serialize public first-account creation; two empty-count requests must
      // never establish two independent first super-administrators.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(170237, 1)`);
      const current = await tx.select({ n: count() }).from(platformUsersTable);
      if (Number(current[0]?.n ?? 0) > 0) return null;
      const [created] = await tx.insert(platformUsersTable).values({
        email: email.toLowerCase().trim(),
        name: name.trim(),
        passwordHash,
        role: "superAdmin",
        active: true,
        createdBy: null,
      }).returning();
      if (!created) throw new Error("user_creation_failed");
      return created;
    });

    if (!user) return res.status(409).json({ error: "setup_already_complete" });

    logger.info({ event: "platform_first_superadmin_created", email: user.email }, "[platform-auth] First superAdmin created");

    if (requiresPlatformMfaForRole(user.role)) {
      const mfaEnrollToken = generatePlatformMfaToken(user, "mfa_enroll");
      return res.json({
        ok: true,
        mfaEnrollmentRequired: true,
        mfaEnrollToken,
        mfaPolicy: getPlatformMfaPolicy(),
        user: { id: user.id, email: user.email, name: user.name, role: user.role, mfaEnabled: false },
      });
    }

    const token = generatePlatformToken(user.id, user.email, user.name, user.role as Role);
    return res.json({ ok: true, token, user: { id: user.id, email: user.email, name: user.name, role: user.role, mfaEnabled: false } });
  } catch (err) {
    logger.error({ err, event: "platform_setup_error" }, "[platform-auth] setup error");
    return res.status(500).json({ error: "setup_failed" });
  }
});

// ── POST /platform/login ──────────────────────────────────────────────────────
router.post("/platform/login", async (req, res) => {
  try {
    await ensurePlatformMfaSchema();
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email || !password) {
      return res.status(400).json({ error: "missing_fields" });
    }

    const [user] = await db.select().from(platformUsersTable)
      .where(eq(platformUsersTable.email, email.toLowerCase().trim()))
      .limit(1);

    if (!user || !user.active) {
      // Constant-time dummy verify to prevent timing oracle on email existence
      await verifyPassword(password, "00000000000000000000000000000000:00".padEnd(145, "0"));
      return res.status(401).json({ error: "invalid_credentials" });
    }

    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: "invalid_credentials" });

    res.setHeader("Cache-Control", "private, no-store");

    // Step-up MFA check: always required if enrolled; mandatory enrollment when policy requires it for this role
    if (user.mfaEnabled === true && user.mfaSecretEncrypted) {
      const now = new Date();
      if (user.mfaLockedUntil && user.mfaLockedUntil > now) {
        const retryAfterSeconds = Math.max(1, Math.ceil((user.mfaLockedUntil.getTime() - now.getTime()) / 1000));
        return res.status(429).json({
          error: "mfa_locked",
          message: "Too many failed MFA attempts. Try again later or ask a superAdmin to reset MFA.",
          retryAfterSeconds,
        });
      }
      const mfaChallengeToken = generatePlatformMfaToken(user, "mfa_challenge");
      return res.json({
        ok: true,
        mfaRequired: true,
        mfaChallengeToken,
        user: { id: user.id, email: user.email, name: user.name, role: user.role, mfaEnabled: true },
      });
    }

    if (requiresPlatformMfaForRole(user.role)) {
      const mfaEnrollToken = generatePlatformMfaToken(user, "mfa_enroll");
      return res.json({
        ok: true,
        mfaEnrollmentRequired: true,
        mfaEnrollToken,
        mfaPolicy: getPlatformMfaPolicy(),
        user: { id: user.id, email: user.email, name: user.name, role: user.role, mfaEnabled: false },
      });
    }

    // Update last login time (non-blocking)
    db.update(platformUsersTable)
      .set({ lastLoginAt: new Date() })
      .where(eq(platformUsersTable.id, user.id))
      .catch(err => logger.error({ err, event: "platform_last_login_update_failed" }, "[platform-auth] lastLogin update failed"));

    // Record session in user_sessions for Admin Panel visibility (non-blocking)
    if (typeof (db as any)?.insert === "function") {
      const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim()
        ?? req.socket?.remoteAddress ?? null;
      const ua = req.headers["user-agent"] ?? null;
      const isAdminRole = isPrivilegedPlatformRole(user.role);
      db.insert(userSessionsTable).values({
        email: user.email,
        name: user.name ?? null,
        eventType: "platform_signin",
        success: true,
        isAdmin: isAdminRole,
        hasSubscription: isAdminRole,
        ipAddress: ip,
        userAgent: ua,
        referrer: null,
        utmSource: "platform",
        utmMedium: null,
        utmCampaign: null,
      }).catch(e => console.error("[platform-auth] session log failed:", e));
    }

    const token = generatePlatformToken(user.id, user.email, user.name, user.role as Role);
    return res.json({ ok: true, token, user: { id: user.id, email: user.email, name: user.name, role: user.role, mfaEnabled: Boolean(user.mfaEnabled) } });
  } catch (err) {
    logger.error({ err, event: "platform_login_error" }, "[platform-auth] login error");
    return res.status(500).json({ error: "login_failed" });
  }
});

// ── POST /platform/accept-invite ──────────────────────────────────────────────
router.post("/platform/accept-invite", async (req, res) => {
  try {
    const { token, name, password } = req.body as { token?: string; name?: string; password?: string };
    if (!token || !name || !password) {
      return res.status(400).json({ error: "missing_fields" });
    }

    const pwErr = validatePassword(password);
    if (pwErr) return res.status(400).json({ error: "weak_password", message: pwErr });

    const tokenHash = sha256hex(token);
    const now = new Date();

    const [previewInvite] = await db.select({
      id: platformInvitesTable.id,
      usedAt: platformInvitesTable.usedAt,
    }).from(platformInvitesTable)
      .where(
        and(
          eq(platformInvitesTable.tokenHash, tokenHash),
          gt(platformInvitesTable.expiresAt, now),
        )
      ).limit(1);

    if (!previewInvite) {
      return res.status(400).json({ error: "invite_invalid_or_expired", message: "This invite link has expired or is invalid." });
    }
    if (previewInvite.usedAt) {
      return res.status(409).json({ error: "invite_already_used" });
    }

    const passwordHash = await hashPassword(password);

    const outcome = await db.transaction(async tx => {
      const [invite] = await tx.select().from(platformInvitesTable)
        .where(
          and(
            eq(platformInvitesTable.tokenHash, tokenHash),
            gt(platformInvitesTable.expiresAt, now),
          )
        ).limit(1);

      if (!invite) {
        return { status: 400 as const, error: "invite_invalid_or_expired", message: "This invite link has expired or is invalid." };
      }
      if (invite.usedAt) {
        return { status: 409 as const, error: "invite_already_used" };
      }

      // Check if email already has an account
      const existing = await tx.select({ id: platformUsersTable.id })
        .from(platformUsersTable)
        .where(eq(platformUsersTable.email, invite.email))
        .limit(1);
      if (existing.length > 0) {
        return { status: 409 as const, error: "email_already_registered" };
      }

      // Atomically claim the unused invite before creating the user
      const [claimed] = await tx.update(platformInvitesTable)
        .set({ usedAt: now })
        .where(
          and(
            eq(platformInvitesTable.id, invite.id),
            isNull(platformInvitesTable.usedAt),
          )
        )
        .returning({ id: platformInvitesTable.id });

      if (!claimed) {
        return { status: 409 as const, error: "invite_already_used" };
      }

      const [user] = await tx.insert(platformUsersTable).values({
        email: invite.email,
        name: name.trim(),
        passwordHash,
        role: invite.role,
        active: true,
        createdBy: invite.createdBy,
      }).returning();

      if (!user) throw new Error("user_creation_failed");
      return { status: 200 as const, user };
    });

    if (outcome.status !== 200) {
      return res.status(outcome.status).json(
        "message" in outcome && outcome.message
          ? { error: outcome.error, message: outcome.message }
          : { error: outcome.error }
      );
    }

    const { user } = outcome;
    const jwtToken = generatePlatformToken(user.id, user.email, user.name, user.role as Role);
    logger.info({ event: "platform_invite_accepted", email: user.email, role: user.role }, "[platform-auth] Invite accepted");

    return res.json({ ok: true, token: jwtToken, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  } catch (err) {
    const pgCode = (err as { code?: string; cause?: { code?: string } } | null)?.code
      ?? (err as { cause?: { code?: string } } | null)?.cause?.code;
    if (pgCode === "23505") {
      return res.status(409).json({ error: "email_already_registered" });
    }
    logger.error({ err, event: "platform_accept_invite_error" }, "[platform-auth] accept-invite error");
    return res.status(500).json({ error: "accept_failed" });
  }
});

// ── GET /platform/me ──────────────────────────────────────────────────────────
router.post("/platform/local-operator", async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  if (!localOperatorRuntimeEnabled()) return res.status(404).json({ error: "local_operator_unavailable" });
  if (!isLocalOperatorRequest(req, true)) return res.status(403).json({ error: "local_operator_loopback_required" });
  if (req.body && Object.keys(req.body).length) return res.status(400).json({ error: "local_operator_accepts_no_identity_claims" });
  try {
    const user = await loadLocalOperatorIdentity();
    return res.json({ token: generateLocalOperatorToken(user), user, loginFree: true, scope: "hub-computer-only" });
  } catch {
    return res.status(503).json({ error: "local_operator_state_unavailable", message: "Local operator state could not be verified. No session was issued." });
  }
});

router.get("/platform/me", requirePlatformAuth, async (req, res) => {
  const userId = (req as any).platformUserId as string;
  res.setHeader("Cache-Control", "private, no-store");
  if ((req as any).localOperator === true) {
    return res.json({ user: localOperatorUser(userId), loginFree: true, scope: "hub-computer-only" });
  }
  const [user] = await db.select({
    id: platformUsersTable.id,
    email: platformUsersTable.email,
    name: platformUsersTable.name,
    role: platformUsersTable.role,
    active: platformUsersTable.active,
    createdAt: platformUsersTable.createdAt,
    lastLoginAt: platformUsersTable.lastLoginAt,
  }).from(platformUsersTable).where(eq(platformUsersTable.id, userId)).limit(1);

  if (!user || !user.active) return res.status(401).json({ error: "user_inactive" });
  if ((req as any).macOwner === true) {
    return res.json({ user: { ...user, identityKind: "authenticated-local-owner" },
      scope: "installation-owner", loginFree: true });
  }
  return res.json({ user });
});

// ── POST /platform/change-password ───────────────────────────────────────────
router.post("/platform/change-password", requirePlatformAuth, async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  if ((req as any).localOperator === true)
    return res.status(403).json({ error: "human_account_required" });
  const userId = (req as any).platformUserId as string;
  const { currentPassword, newPassword } = req.body as { currentPassword?: string; newPassword?: string };
  if (typeof currentPassword !== "string" || typeof newPassword !== "string" ||
      !currentPassword || !newPassword) return res.status(400).json({ error: "missing_fields" });

  const pwErr = validatePassword(newPassword);
  if (pwErr) return res.status(400).json({ error: "weak_password", message: pwErr });

  const [user] = await db.select().from(platformUsersTable).where(eq(platformUsersTable.id, userId)).limit(1);
  if (!user || !user.active) return res.status(401).json({ error: "user_inactive" });

  const ok = await verifyPassword(currentPassword, user.passwordHash);
  if (!ok) return res.status(401).json({ error: "current_password_incorrect" });

  const passwordHash = await hashPassword(newPassword);
  await db.update(platformUsersTable).set({ passwordHash }).where(eq(platformUsersTable.id, userId));
  revokePlatformUserSessions(userId);
  const token = generatePlatformToken(user.id, user.email, user.name, user.role);

  return res.json({ ok: true, token, sessionsRevoked: true });
});

// ── GET /platform/users ───────────────────────────────────────────────────────
router.get("/platform/users", requirePlatformAuth, requirePlatformAdmin, async (_req, res) => {
  const users = await db.select({
    id: platformUsersTable.id,
    email: platformUsersTable.email,
    name: platformUsersTable.name,
    role: platformUsersTable.role,
    active: platformUsersTable.active,
    createdAt: platformUsersTable.createdAt,
    lastLoginAt: platformUsersTable.lastLoginAt,
    createdBy: platformUsersTable.createdBy,
  }).from(platformUsersTable).orderBy(platformUsersTable.createdAt);

  // Also list pending invites
  const invites = await db.select({
    id: platformInvitesTable.id,
    email: platformInvitesTable.email,
    role: platformInvitesTable.role,
    createdBy: platformInvitesTable.createdBy,
    createdAt: platformInvitesTable.createdAt,
    expiresAt: platformInvitesTable.expiresAt,
    usedAt: platformInvitesTable.usedAt,
  }).from(platformInvitesTable)
    .where(and(
      isNull(platformInvitesTable.usedAt),
      gt(platformInvitesTable.expiresAt, new Date()),
    ));

  return res.json({ users, pendingInvites: invites });
});

// ── POST /platform/invite ─────────────────────────────────────────────────────
router.post("/platform/invite", requirePlatformAuth, requirePlatformAdmin, async (req, res) => {
  try {
    const adminRole = (req as any).platformRole as Role;
    const adminEmail = (req as any).platformEmail as string;
    const { email, role = "operator" } = req.body as { email?: string; role?: string };

    if (!email) return res.status(400).json({ error: "missing_email" });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "invalid_email" });

    // Admins can invite up to admin; only superAdmin can invite superAdmin
    const maxRole: Role = adminRole === "superAdmin" ? "admin" : "operator";
    if (!isValidRole(role, maxRole)) {
      return res.status(403).json({ error: "insufficient_privilege", message: `You can only invite users with role ≤ ${maxRole}.` });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const plainToken = randomBytes(32).toString("hex");
    const tokenHash = sha256hex(plainToken);
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

    const outcome = await db.transaction(async tx => {
      // Serialize concurrent invite replacement for the same email so overlapping
      // delete-then-insert requests cannot leave duplicate active invites.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(170238, hashtext(${normalizedEmail}))`);

      // Check if email already registered
      const existing = await tx.select({ id: platformUsersTable.id })
        .from(platformUsersTable)
        .where(eq(platformUsersTable.email, normalizedEmail))
        .limit(1);
      if (existing.length > 0) {
        return { error: "email_already_registered" as const };
      }

      // Invalidate any existing pending invite for this email
      await tx.delete(platformInvitesTable)
        .where(and(eq(platformInvitesTable.email, normalizedEmail), isNull(platformInvitesTable.usedAt)));

      await tx.insert(platformInvitesTable).values({
        email: normalizedEmail,
        role,
        tokenHash,
        createdBy: adminEmail,
        expiresAt,
      });

      return { ok: true as const };
    });

    if ("error" in outcome) {
      return res.status(409).json({ error: outcome.error });
    }

    // Return the invite token — admin presents or emails this to the invitee.
    // The URL is constructed client-side so it works on any hostname/port.
    logger.info({ event: "platform_invite_created", email, role, createdBy: adminEmail }, "[platform-auth] Invite created");
    return res.json({
      ok: true,
      inviteToken: plainToken,
      email,
      role,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (err) {
    logger.error({ err, event: "platform_invite_error" }, "[platform-auth] invite error");
    return res.status(500).json({ error: "invite_failed" });
  }
});

// ── PATCH /platform/users/:id ─────────────────────────────────────────────────
router.patch("/platform/users/:id", requirePlatformAuth, requirePlatformAdmin, async (req, res) => {
  const adminRole = (req as any).platformRole as Role;
  const adminEmail = (req as any).platformEmail as string;
  const { id } = req.params as { id: string };
  const { role, active } = req.body as { role?: string; active?: boolean };

  const [target] = await db.select().from(platformUsersTable).where(eq(platformUsersTable.id, id)).limit(1);
  if (!target) return res.status(404).json({ error: "user_not_found" });

  // Prevent modifying a superAdmin unless caller is also superAdmin
  if (target.role === "superAdmin" && adminRole !== "superAdmin") {
    return res.status(403).json({ error: "cannot_modify_super_admin" });
  }
  // Cannot deactivate yourself
  if (target.email === adminEmail && active === false) {
    return res.status(400).json({ error: "cannot_deactivate_self" });
  }
  // Role elevation ceiling
  if (role && !isValidRole(role, adminRole === "superAdmin" ? "superAdmin" : "admin")) {
    return res.status(403).json({ error: "cannot_assign_higher_role" });
  }

  const updates: Partial<typeof platformUsersTable.$inferInsert> = {};
  if (role !== undefined) updates.role = role;
  if (active !== undefined) updates.active = active;

  await db.update(platformUsersTable).set(updates).where(eq(platformUsersTable.id, id));
  if (active === false) {
    revokePlatformUserSessions(target.id);
  }
  return res.json({ ok: true, ...(active === false ? { sessionsRevoked: true } : {}) });
});

// ── POST /platform/users/:id/reset-password ───────────────────────────────────
router.post("/platform/users/:id/reset-password", requirePlatformAuth, requirePlatformAdmin, async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  if ((req as any).localOperator === true) {
    return res.status(403).json({ error: "human_account_required" });
  }
  const adminRole = (req as any).platformRole as Role;
  const { id } = req.params as { id: string };
  const { newPassword } = req.body as { newPassword?: string };

  if (typeof newPassword !== "string" || !newPassword) {
    return res.status(400).json({ error: "missing_fields" });
  }
  const pwErr = validatePassword(newPassword);
  if (pwErr) return res.status(400).json({ error: "weak_password", message: pwErr });

  const [target] = await db.select().from(platformUsersTable).where(eq(platformUsersTable.id, id)).limit(1);
  if (!target) return res.status(404).json({ error: "user_not_found" });

  if (target.role === "superAdmin" && adminRole !== "superAdmin") {
    return res.status(403).json({ error: "cannot_modify_super_admin" });
  }

  const passwordHash = await hashPassword(newPassword);
  await db.update(platformUsersTable).set({ passwordHash }).where(eq(platformUsersTable.id, id));
  revokePlatformUserSessions(target.id);

  return res.json({ ok: true, sessionsRevoked: true });
});

// ── DELETE /platform/invites/:id ──────────────────────────────────────────────
router.delete("/platform/invites/:id", requirePlatformAuth, requirePlatformAdmin, async (req, res) => {
  const { id } = req.params as { id: string };
  await db.delete(platformInvitesTable).where(eq(platformInvitesTable.id, id));
  return res.json({ ok: true });
});

// ── Offline RFC 6238 TOTP MFA (CMMC Level 2 IA.L2-3.5.3) ──────────────────────

function resolveMfaEnrollActor(req: import("express").Request): { userId: string } | null {
  const bodyToken = typeof (req.body as { mfaEnrollToken?: unknown })?.mfaEnrollToken === "string"
    ? (req.body as { mfaEnrollToken: string }).mfaEnrollToken
    : null;
  if (bodyToken) {
    const verified = verifyPlatformMfaToken(bodyToken, "mfa_enroll");
    return verified ? { userId: verified.userId } : null;
  }
  const authHeader = req.headers["authorization"] as string | undefined;
  if (authHeader?.startsWith("Bearer ")) {
    const payload = verifyPlatformToken(authHeader.slice(7));
    if (payload && payload.localOperator !== true) {
      return { userId: payload.userId };
    }
  }
  return null;
}

// POST /platform/mfa/enroll/start — generates encrypted TOTP secret + 8 offline recovery codes
router.post("/platform/mfa/enroll/start", async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    await ensurePlatformMfaSchema();
    const actor = resolveMfaEnrollActor(req);
    if (!actor) return res.status(401).json({ error: "mfa_enroll_auth_required" });

    const [user] = await db.select().from(platformUsersTable).where(eq(platformUsersTable.id, actor.userId)).limit(1);
    if (!user || !user.active) return res.status(401).json({ error: "user_inactive" });
    if (user.mfaEnabled === true) {
      return res.status(409).json({ error: "mfa_already_enabled", message: "MFA is already enabled for this account." });
    }

    const secretBase32 = generateTotpSecret();
    const secretEncrypted = encryptMfaSecret(secretBase32);
    const { plaintextCodes, hashes } = generateRecoveryCodes(8);
    const issuer = process.env.DEPLOYMENT_NAME ?? "Guardian Posse Hub";
    const otpauthUri = buildOtpAuthUri({ issuer, accountName: user.email, secretBase32 });

    await db.update(platformUsersTable).set({
      mfaSecretEncrypted: secretEncrypted,
      mfaRecoveryHashes: hashes,
      mfaEnabled: false,
      mfaFailedAttempts: 0,
      mfaLockedUntil: null,
    }).where(eq(platformUsersTable.id, user.id));

    return res.json({
      ok: true,
      manualEntryKey: secretBase32,
      otpauthUri,
      recoveryCodes: plaintextCodes,
    });
  } catch (err) {
    logger.error({ err, event: "platform_mfa_enroll_start_error" }, "[platform-auth] mfa enroll start error");
    return res.status(500).json({ error: "mfa_enroll_start_failed" });
  }
});

// POST /platform/mfa/enroll/confirm — verifies first 6-digit TOTP code and activates MFA
router.post("/platform/mfa/enroll/confirm", async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    await ensurePlatformMfaSchema();
    const actor = resolveMfaEnrollActor(req);
    if (!actor) return res.status(401).json({ error: "mfa_enroll_auth_required" });

    const { code } = req.body as { code?: string };
    if (typeof code !== "string" || !code.trim()) {
      return res.status(400).json({ error: "missing_mfa_code" });
    }

    const [user] = await db.select().from(platformUsersTable).where(eq(platformUsersTable.id, actor.userId)).limit(1);
    if (!user || !user.active) return res.status(401).json({ error: "user_inactive" });
    if (!user.mfaSecretEncrypted) {
      return res.status(400).json({ error: "mfa_enrollment_not_started" });
    }

    const secretBase32 = decryptMfaSecret(user.mfaSecretEncrypted);
    const check = verifyTotpCode({ secretBase32, code, lastUsedStep: user.mfaLastUsedStep });
    if (!check.valid || check.matchedStep === null) {
      return res.status(401).json({ error: "invalid_mfa_code", message: "Invalid 6-digit authenticator code." });
    }

    const now = new Date();
    await db.update(platformUsersTable).set({
      mfaEnabled: true,
      mfaEnrolledAt: now,
      mfaLastUsedStep: check.matchedStep,
      mfaFailedAttempts: 0,
      mfaLockedUntil: null,
      lastLoginAt: now,
    }).where(eq(platformUsersTable.id, user.id));

    const amr = ["pwd", "otp"];
    const token = generatePlatformToken(user.id, user.email, user.name, user.role as Role, {
      amr,
      mfaVerifiedAt: now.toISOString(),
    });
    logger.info({ event: "platform_mfa_enrolled", email: user.email, role: user.role }, "[platform-auth] Offline TOTP MFA enrolled");

    return res.json({
      ok: true,
      token,
      amr,
      user: { id: user.id, email: user.email, name: user.name, role: user.role, mfaEnabled: true },
    });
  } catch (err) {
    logger.error({ err, event: "platform_mfa_enroll_confirm_error" }, "[platform-auth] mfa enroll confirm error");
    return res.status(500).json({ error: "mfa_enroll_confirm_failed" });
  }
});

// POST /platform/mfa/verify — completes 2nd-factor login with TOTP code or single-use recovery code
router.post("/platform/mfa/verify", async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    await ensurePlatformMfaSchema();
    const { mfaChallengeToken, code, recoveryCode } = req.body as {
      mfaChallengeToken?: string;
      code?: string;
      recoveryCode?: string;
    };
    if (typeof mfaChallengeToken !== "string" || !mfaChallengeToken) {
      return res.status(401).json({ error: "mfa_challenge_required" });
    }
    const challenge = verifyPlatformMfaToken(mfaChallengeToken, "mfa_challenge");
    if (!challenge) {
      return res.status(401).json({ error: "mfa_challenge_invalid_or_expired" });
    }

    const [user] = await db.select().from(platformUsersTable).where(eq(platformUsersTable.id, challenge.userId)).limit(1);
    if (!user || !user.active) return res.status(401).json({ error: "user_inactive" });
    if (!user.mfaEnabled || !user.mfaSecretEncrypted) {
      return res.status(400).json({ error: "mfa_not_enabled" });
    }

    const now = new Date();
    if (user.mfaLockedUntil && user.mfaLockedUntil > now) {
      const retryAfterSeconds = Math.max(1, Math.ceil((user.mfaLockedUntil.getTime() - now.getTime()) / 1000));
      return res.status(429).json({ error: "mfa_locked", retryAfterSeconds });
    }

    let verifiedMethod: "otp" | "recovery" | null = null;
    let nextLastUsedStep = user.mfaLastUsedStep ?? null;
    let nextRecoveryHashes = Array.isArray(user.mfaRecoveryHashes) ? user.mfaRecoveryHashes : [];

    if (typeof code === "string" && code.trim()) {
      const secretBase32 = decryptMfaSecret(user.mfaSecretEncrypted);
      const check = verifyTotpCode({ secretBase32, code, lastUsedStep: user.mfaLastUsedStep });
      if (check.valid && check.matchedStep !== null) {
        verifiedMethod = "otp";
        nextLastUsedStep = check.matchedStep;
      }
    } else if (typeof recoveryCode === "string" && recoveryCode.trim()) {
      const consumed = consumeRecoveryCode(recoveryCode, nextRecoveryHashes);
      if (consumed.matched) {
        verifiedMethod = "recovery";
        nextRecoveryHashes = consumed.remainingHashes;
      }
    } else {
      return res.status(400).json({ error: "missing_mfa_code" });
    }

    if (!verifiedMethod) {
      const nextAttempts = (user.mfaFailedAttempts ?? 0) + 1;
      const lockedUntil = nextAttempts >= PLATFORM_MFA_LOCKOUT_THRESHOLD
        ? new Date(now.getTime() + PLATFORM_MFA_LOCKOUT_MS)
        : null;
      await db.update(platformUsersTable).set({
        mfaFailedAttempts: nextAttempts,
        ...(lockedUntil ? { mfaLockedUntil: lockedUntil } : {}),
      }).where(eq(platformUsersTable.id, user.id));
      return res.status(lockedUntil ? 429 : 401).json({
        error: lockedUntil ? "mfa_locked" : "invalid_mfa_code",
        ...(lockedUntil ? { retryAfterSeconds: Math.ceil(PLATFORM_MFA_LOCKOUT_MS / 1000) } : {}),
      });
    }

    await db.update(platformUsersTable).set({
      mfaLastUsedStep: nextLastUsedStep,
      mfaRecoveryHashes: nextRecoveryHashes,
      mfaFailedAttempts: 0,
      mfaLockedUntil: null,
      lastLoginAt: now,
    }).where(eq(platformUsersTable.id, user.id));

    if (typeof (db as any)?.insert === "function") {
      const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim()
        ?? req.socket?.remoteAddress ?? null;
      const ua = req.headers["user-agent"] ?? null;
      const isAdminRole = isPrivilegedPlatformRole(user.role);
      db.insert(userSessionsTable).values({
        email: user.email,
        name: user.name ?? null,
        eventType: verifiedMethod === "recovery" ? "platform_mfa_recovery_signin" : "platform_mfa_signin",
        success: true,
        isAdmin: isAdminRole,
        hasSubscription: isAdminRole,
        ipAddress: ip,
        userAgent: ua,
        referrer: null,
        utmSource: "platform",
        utmMedium: null,
        utmCampaign: null,
      }).catch(e => console.error("[platform-auth] mfa session log failed:", e));
    }

    const amr = ["pwd", verifiedMethod === "recovery" ? "mfa_recovery" : "otp"];
    const token = generatePlatformToken(user.id, user.email, user.name, user.role as Role, {
      amr,
      mfaVerifiedAt: now.toISOString(),
    });

    return res.json({
      ok: true,
      token,
      amr,
      remainingRecoveryCodes: nextRecoveryHashes.length,
      user: { id: user.id, email: user.email, name: user.name, role: user.role, mfaEnabled: true },
    });
  } catch (err) {
    logger.error({ err, event: "platform_mfa_verify_error" }, "[platform-auth] mfa verify error");
    return res.status(500).json({ error: "mfa_verify_failed" });
  }
});

// POST /platform/users/:id/reset-mfa — admin/superAdmin break-glass reset (forces re-enrollment)
router.post("/platform/users/:id/reset-mfa", requirePlatformAuth, requirePlatformAdmin, async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  if ((req as any).localOperator === true) {
    return res.status(403).json({ error: "human_account_required" });
  }
  const adminRole = (req as any).platformRole as Role;
  const adminEmail = (req as any).platformEmail as string;
  const { id } = req.params as { id: string };

  const [target] = await db.select().from(platformUsersTable).where(eq(platformUsersTable.id, id)).limit(1);
  if (!target) return res.status(404).json({ error: "user_not_found" });

  if (target.role === "superAdmin" && adminRole !== "superAdmin") {
    return res.status(403).json({ error: "cannot_modify_super_admin" });
  }

  await db.update(platformUsersTable).set({
    mfaEnabled: false,
    mfaSecretEncrypted: null,
    mfaEnrolledAt: null,
    mfaLastUsedStep: null,
    mfaRecoveryHashes: [],
    mfaFailedAttempts: 0,
    mfaLockedUntil: null,
  }).where(eq(platformUsersTable.id, id));
  revokePlatformUserSessions(target.id);
  logger.info({ event: "platform_mfa_reset", targetEmail: target.email, resetBy: adminEmail }, "[platform-auth] Offline TOTP MFA reset");

  return res.json({ ok: true, sessionsRevoked: true });
});

export default router;
