/**
 * Admin Action OTP — per-action identity re-verification
 *
 * Separate from sign-in OTP (auth.ts). This layer issues a short-lived
 * action token AFTER the admin is already authenticated, protecting
 * destructive operations against stolen session JWTs.
 *
 * POST /api/admin/otp/action-request  — generates + sends OTP for an action
 * POST /api/admin/otp/action-verify   — verifies code, returns action token
 *
 * Flow:
 *   1. Frontend calls action-request  → OTP sent to admin email
 *   2. Admin enters code in UI modal
 *   3. Frontend calls action-verify   → receives { token }
 *   4. Frontend retries original request with X-Admin-Action-Token: <token>
 *   5. Backend requireActionToken(action) middleware validates the token
 */

import { Router } from "express";
import { requireAuth, requireAdmin, getUserEmail } from "../middleware/security.js";
import { db, otpCodesTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import crypto from "crypto";
import jwt from "jsonwebtoken";

const router = Router();
router.use("/admin/otp", requireAuth, requireAdmin);

const ACTION_OTP_PREFIX = "_adm_:";
const TTL_MS       = 5 * 60 * 1000;   // 5 minutes
const RATE_LIMIT_S = 60;               // 1 minute between sends
const MAX_ATTEMPTS = 5;
export const ACTION_TOKEN_TTL_S = 5 * 60;

const JWT_SECRET = process.env.SESSION_SECRET ?? null;

function actionKey(email: string) { return `${ACTION_OTP_PREFIX}${email}`; }
function hashCode(code: string)   { return crypto.createHash("sha256").update(code).digest("hex"); }
function generateCode()           { return String(Math.floor(100_000 + Math.random() * 900_000)); }

export const ACTION_LABELS: Record<string, string> = {
  update_ai_timeout: "Update AI Timeout Setting",
  review_cmmc_policy: "Approve or Reject a CMMC Policy",
};

// ── POST /api/admin/otp/action-request ────────────────────────────────────────
router.post("/admin/otp/action-request", async (req, res) => {
  const email  = (req as any).verifiedEmail as string;
  const { action } = req.body as { action?: string };
  if (!action || typeof action !== "string") {
    return res.status(400).json({ error: "action is required" });
  }

  const key      = actionKey(email);
  const code     = generateCode();
  const codeHash = hashCode(code);
  const expiresAt = new Date(Date.now() + TTL_MS);

  // Upsert with cooldown — only update if last_sent_at is old enough
  const claimed = await db.insert(otpCodesTable)
    .values({ email: key, codeHash, expiresAt })
    .onConflictDoUpdate({
      target:   otpCodesTable.email,
      set:      { codeHash, expiresAt, attempts: 0, lastSentAt: new Date() },
      setWhere: sql`${otpCodesTable.lastSentAt} <= NOW() - make_interval(secs => ${RATE_LIMIT_S})`,
    })
    .returning({ email: otpCodesTable.email });

  if (claimed.length === 0) {
    return res.status(429).json({
      error:           "Please wait before requesting another code",
      cooldownSeconds: RATE_LIMIT_S,
    });
  }

  try {
    await sendActionOtpEmail(email, code, action);
  } catch (err) {
    console.error("[admin-otp] Failed to send OTP email:", err);
    return res.status(500).json({ error: "Failed to send verification email" });
  }

  return res.json({ ok: true, expiresInSeconds: Math.floor(TTL_MS / 1000) });
});

// ── POST /api/admin/otp/action-verify ─────────────────────────────────────────
router.post("/admin/otp/action-verify", async (req, res) => {
  if (!JWT_SECRET) return res.status(503).json({ error: "Action tokens not configured" });

  const email  = (req as any).verifiedEmail as string;
  const { code, action } = req.body as { code?: string; action?: string };
  if (!code || !action) return res.status(400).json({ error: "code and action are required" });

  const key = actionKey(email);

  // Atomic consume — transaction + FOR UPDATE prevents race conditions
  const result = await db.transaction(async (tx) => {
    const rows = await tx.execute(sql`
      SELECT code_hash, expires_at, attempts
      FROM   auth_otp
      WHERE  email = ${key}
      FOR UPDATE
    `);
    const row = (rows as any).rows?.[0] ?? (Array.isArray(rows) ? rows[0] : null);

    if (!row)                           return { error: "no_otp" as const };
    if (new Date(row.expires_at) < new Date()) {
      await tx.execute(sql`DELETE FROM auth_otp WHERE email = ${key}`);
      return { error: "expired" as const };
    }
    if (Number(row.attempts) >= MAX_ATTEMPTS) {
      await tx.execute(sql`DELETE FROM auth_otp WHERE email = ${key}`);
      return { error: "locked" as const };
    }
    if (row.code_hash !== hashCode(code)) {
      await tx.execute(sql`UPDATE auth_otp SET attempts = attempts + 1 WHERE email = ${key}`);
      return { error: "invalid" as const, attemptsLeft: MAX_ATTEMPTS - Number(row.attempts) - 1 };
    }

    // Valid — consume immediately (single-use)
    await tx.execute(sql`DELETE FROM auth_otp WHERE email = ${key}`);
    return { ok: true as const };
  });

  if (!result.ok) {
    const statusMap = { no_otp: 403, expired: 403, locked: 403, invalid: 401 } as const;
    const status = statusMap[result.error as keyof typeof statusMap] ?? 403;
    return res.status(status).json({
      error: result.error,
      ...(result.error === "invalid" && result.attemptsLeft !== undefined
        ? { attemptsLeft: result.attemptsLeft }
        : {}),
    });
  }

  const token = jwt.sign(
    { sub: email, action, purpose: "admin_action_otp" },
    JWT_SECRET,
    { expiresIn: ACTION_TOKEN_TTL_S },
  );

  return res.json({ ok: true, token });
});

// ── Email ─────────────────────────────────────────────────────────────────────
async function sendActionOtpEmail(to: string, code: string, action: string) {
  const { sendEmail } = await import("../emailService.js");
  const actionLabel = ACTION_LABELS[action] ?? action;

  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/>
<style>
body{margin:0;padding:0;background:#0a0f1c;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;}
.w{max-width:480px;margin:0 auto;background:#0a0f1c;}
.h{padding:32px 40px 24px;border-bottom:1px solid #1e293b;text-align:center;}
.logo{font-size:20px;font-weight:900;color:#fff;letter-spacing:2px;margin:0;}
.logo span{color:#22d3ee;}
.sub{color:#64748b;font-size:11px;margin:6px 0 0;font-family:monospace;text-transform:uppercase;letter-spacing:1px;}
.body{padding:40px;text-align:center;}
.pill{display:inline-block;font-size:10px;font-family:monospace;font-weight:700;color:#f97316;border:1px solid #f9731640;border-radius:20px;padding:3px 10px;text-transform:uppercase;letter-spacing:1px;margin:0 0 6px;}
.aname{font-size:14px;font-weight:600;color:#e2e8f0;margin:0 0 28px;}
.label{font-size:11px;font-weight:700;color:#64748b;font-family:monospace;text-transform:uppercase;letter-spacing:2px;margin:0 0 14px;}
.code-box{display:inline-block;background:#111827;border:2px solid #22d3ee20;border-radius:16px;padding:22px 44px;margin:0 0 18px;}
.code{font-size:38px;font-weight:900;letter-spacing:10px;color:#22d3ee;font-family:monospace;margin:0;}
.expiry{font-size:12px;color:#475569;margin:0 0 24px;}
.warn{font-size:11px;color:#64748b;background:#1e293b;border:1px solid #ef444420;border-radius:8px;padding:12px 16px;max-width:340px;margin:0 auto;line-height:1.6;}
.warn strong{color:#ef4444;}
.footer{padding:18px 40px;border-top:1px solid #1e293b;text-align:center;}
.ft{font-size:10px;color:#334155;margin:0;}
</style></head><body>
<div class="w">
  <div class="h">
    <p class="logo">GUARDIAN<span> POSSE</span></p>
    <p class="sub">Admin Action Verification</p>
  </div>
  <div class="body">
    <p class="pill">Authorizing action</p>
    <p class="aname">${actionLabel}</p>
    <p class="label">Verification code</p>
    <div class="code-box"><p class="code">${code}</p></div>
    <p class="expiry">Expires in <strong style="color:#e2e8f0">5 minutes</strong>. Single-use. Do not share.</p>
    <p class="warn"><strong>If you did not initiate this action</strong>, your admin session may be compromised. Do not enter this code — change your password immediately and contact your security team.</p>
  </div>
  <div class="footer">
    <p class="ft">Guardian Posse, LLC · Russellville, AR 72802 · kojie@guardianposse.com</p>
  </div>
</div>
</body></html>`.trim();

  await sendEmail({
    to,
    subject: `${code} — Admin Verification: ${actionLabel}`,
    html,
    text: `Guardian Posse Admin Action Verification\n\nAction: ${actionLabel}\nCode: ${code}\n\nExpires in 5 minutes. Single-use. Do not share.\n\nIf you did not initiate this action, your admin session may be compromised.`,
  });
}

export default router;
