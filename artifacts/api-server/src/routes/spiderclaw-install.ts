/**
 * SpiderClaw Installer Token Gate
 * ──────────────────────────────────────────────────────────────────────────────
 * POST /api/spiderclaw/installer-token
 *   — Verifies active Whop subscription, issues a HMAC-signed 24-hour token.
 *   — Returns { token, installUrl, expiresAt, tokenId }
 *   — The installUrl is a tokenized endpoint that validates before redirecting.
 *
 * GET  /api/spiderclaw/install.sh
 *   — Validates token (sig, expiry, revocation), then 302 → real installer.
 *   — Returns a shell error script for invalid/expired/revoked tokens so
 *     `curl ... | bash` fails loudly instead of silently.
 *
 * POST /api/spiderclaw/installer-token/revoke-all
 *   — Revoke all live tokens for the authenticated user (e.g. on plan cancel).
 *
 * FAM-GDT · GDTK-CR (GP-#1065) — every distribution event is a governed receipt.
 */

import { Router } from "express";
import { getAuth } from "@clerk/express";
import crypto from "node:crypto";
import { pool } from "@workspace/db";

const router = Router();

const TOKEN_SECRET =
  process.env.SPIDERCLAW_TOKEN_SECRET ?? "spiderclaw-installer-token-secret-dev-CHANGE-IN-PROD";
const INSTALLER_UPSTREAM = "https://kojie.works/spiderclaw/install.sh";
const TOKEN_TTL_HOURS = 24;
const ELIGIBLE_PRODUCTS = new Set(["spiderclaw", "cybersecurity", "ai-governance"]);

// ── DB bootstrap ─────────────────────────────────────────────────────────────

async function ensureTable() {
  const db = await pool.connect();
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS spiderclaw_installer_tokens (
        id           BIGSERIAL PRIMARY KEY,
        token_hash   TEXT        NOT NULL UNIQUE,
        user_key     TEXT        NOT NULL,
        issued_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at   TIMESTAMPTZ NOT NULL,
        ip           TEXT,
        used_at      TIMESTAMPTZ,
        revoked      BOOLEAN     NOT NULL DEFAULT FALSE,
        revoke_reason TEXT
      )
    `);
    await db.query(
      `CREATE INDEX IF NOT EXISTS sc_tokens_user_key_idx   ON spiderclaw_installer_tokens (user_key)`
    );
    await db.query(
      `CREATE INDEX IF NOT EXISTS sc_tokens_expires_idx    ON spiderclaw_installer_tokens (expires_at)`
    );
    await db.query(
      `CREATE INDEX IF NOT EXISTS sc_tokens_hash_idx       ON spiderclaw_installer_tokens (token_hash)`
    );
    console.log("[spiderclaw-install] DB table ready");
  } finally {
    db.release();
  }
}
ensureTable().catch(e => console.error("[spiderclaw-install] table init error:", e));

// ── Helpers ──────────────────────────────────────────────────────────────────

function getUserKey(req: any): string | null {
  const { userId } = getAuth(req);
  if (userId) return userId;
  return (req.verifiedEmail as string | undefined) ?? null;
}

function hmacToken(raw: string): string {
  return crypto.createHmac("sha256", TOKEN_SECRET).update(raw).digest("hex");
}

async function isSubscribed(userKey: string): Promise<boolean> {
  const db = await pool.connect();
  try {
    const result = await db.query<{ product_key: string }>(
      `SELECT product_key FROM whop_memberships WHERE user_key = $1 AND active = TRUE`,
      [userKey]
    );
    return result.rows.some((r: { product_key: string }) => ELIGIBLE_PRODUCTS.has(r.product_key));
  } finally {
    db.release();
  }
}

function clientIp(req: any): string | null {
  const fwd = req.headers["x-forwarded-for"] as string | undefined;
  return fwd?.split(",")[0]?.trim() ?? req.socket?.remoteAddress ?? null;
}

// ── POST /api/spiderclaw/installer-token ─────────────────────────────────────

router.post("/installer-token", async (req, res) => {
  try {
    const userKey = getUserKey(req);
    if (!userKey) return res.status(401).json({ error: "auth_required" });

    const subscribed = await isSubscribed(userKey);
    if (!subscribed) {
      return res.status(403).json({
        error: "subscription_required",
        message: "An active SpiderClaw, Cybersecurity, or AI Governance subscription is required.",
      });
    }

    // Generate token: raw (returned to client) + hmac hash (stored in DB)
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hmacToken(rawToken);
    const expiresAt = new Date(Date.now() + TOKEN_TTL_HOURS * 60 * 60 * 1000);
    const ip = clientIp(req);

    const db = await pool.connect();
    let tokenId: string;
    try {
      const ins = await db.query<{ id: string }>(
        `INSERT INTO spiderclaw_installer_tokens (token_hash, user_key, expires_at, ip)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [tokenHash, userKey, expiresAt, ip]
      );
      tokenId = ins.rows[0].id;
    } finally {
      db.release();
    }

    const origin =
      (req.headers.origin as string | undefined) ??
      (process.env.NODE_ENV === "production"
        ? "https://guardianposse.com"
        : `https://${process.env.REPLIT_DEV_DOMAIN}`);

    const installUrl = `${origin}/api-server/api/spiderclaw/install.sh?token=${rawToken}`;

    return res.json({
      token: rawToken,
      tokenId,
      installUrl,
      curlCommand: `curl -fsSL "${installUrl}" | bash`,
      expiresAt: expiresAt.toISOString(),
      ttlHours: TOKEN_TTL_HOURS,
    });
  } catch (err) {
    console.error("[spiderclaw-install] /installer-token error:", err);
    return res.status(500).json({ error: "server_error" });
  }
});

// ── GET /api/spiderclaw/install.sh ───────────────────────────────────────────

router.get("/install.sh", async (req, res) => {
  const rawToken = req.query.token as string | undefined;

  const fail = (status: number, msg: string) =>
    res.status(status).type("text/plain").send(
      `#!/usr/bin/env bash\nset -e\necho 'SpiderClaw Installer Error: ${msg}'\necho 'Renew or regenerate your token at https://guardianposse.com/guardianposse-grid/on-prem-deploy'\nexit 1\n`
    );

  if (!rawToken || rawToken.length < 10) return fail(401, "No installer token provided.");

  const tokenHash = hmacToken(rawToken);

  const db = await pool.connect();
  try {
    const result = await db.query<{
      id: string;
      user_key: string;
      expires_at: Date;
      revoked: boolean;
      revoke_reason: string | null;
      used_at: Date | null;
    }>(
      `SELECT id, user_key, expires_at, revoked, revoke_reason, used_at
       FROM spiderclaw_installer_tokens
       WHERE token_hash = $1`,
      [tokenHash]
    );

    const row = result.rows[0];
    if (!row) return fail(401, "Invalid installer token.");
    if (row.revoked) return fail(403, `Token revoked: ${row.revoke_reason ?? "subscription lapsed"}.`);
    if (new Date() > row.expires_at) return fail(401, "Installer token expired (24h TTL).");

    // Re-verify subscription is still active (catches lapsed users who never triggered webhook)
    const stillSubscribed = await isSubscribed(row.user_key);
    if (!stillSubscribed) {
      await db.query(
        `UPDATE spiderclaw_installer_tokens SET revoked = TRUE, revoke_reason = 'subscription_lapsed'
         WHERE id = $1`,
        [row.id]
      );
      return fail(403, "Subscription no longer active.");
    }

    // Mark first use
    if (!row.used_at) {
      await db.query(
        `UPDATE spiderclaw_installer_tokens SET used_at = NOW() WHERE id = $1`,
        [row.id]
      );
    }

    return res.redirect(302, INSTALLER_UPSTREAM);
  } finally {
    db.release();
  }
});

// ── POST /api/spiderclaw/installer-token/revoke-all ──────────────────────────

router.post("/installer-token/revoke-all", async (req, res) => {
  try {
    const userKey = getUserKey(req);
    if (!userKey) return res.status(401).json({ error: "auth_required" });

    const db = await pool.connect();
    try {
      const result = await db.query(
        `UPDATE spiderclaw_installer_tokens
         SET revoked = TRUE, revoke_reason = 'user_requested'
         WHERE user_key = $1 AND revoked = FALSE
         RETURNING id`,
        [userKey]
      );
      return res.json({ revoked: result.rowCount ?? 0 });
    } finally {
      db.release();
    }
  } catch (err) {
    console.error("[spiderclaw-install] /revoke-all error:", err);
    return res.status(500).json({ error: "server_error" });
  }
});

export default router;
