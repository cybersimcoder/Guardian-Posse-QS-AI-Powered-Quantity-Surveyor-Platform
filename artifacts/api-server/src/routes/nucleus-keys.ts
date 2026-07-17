/**
 * NUCLEUS^RTOS SDK key provisioning routes.
 *
 *   POST   /api/nucleus/keys/provision  — self-service key issuance (public)
 *   GET    /api/nucleus/keys            — admin: list all keys
 *   DELETE /api/nucleus/keys/:keyId     — admin: revoke a key
 *
 * Rate limits: 1 key per email per 24 h · 30 keys/hour global cap.
 *
 * Honesty: keys authenticate SDK calls to VPS³ nodes.  Provisioning a key
 * does not certify any RTOS device or compliance posture.
 */

import { Router } from "express";
import { pool } from "@workspace/db";
import { z } from "zod";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import {
  generateNucleusKey,
  generateEnvSnippet,
  generateNpmrc,
  NUCLEUS_ENDPOINTS,
} from "../lib/nucleusKeyProvisioner.js";

const router = Router();

// ── In-memory rate limiting ───────────────────────────────────────────────────

const EMAIL_WINDOW_MS  = 24 * 60 * 60 * 1000;
const EMAIL_MAX        = 1;
const GLOBAL_WINDOW_MS = 60 * 60 * 1000;
const GLOBAL_MAX       = 30;

const emailWindows = new Map<string, { count: number; resetAt: number }>();
let globalWindow   = { count: 0, resetAt: 0 };

function isRateLimited(email: string): boolean {
  const now = Date.now();
  if (now > globalWindow.resetAt) globalWindow = { count: 0, resetAt: now + GLOBAL_WINDOW_MS };
  globalWindow.count++;
  if (globalWindow.count > GLOBAL_MAX) return true;

  const key = email.toLowerCase();
  const b   = emailWindows.get(key);
  if (!b || now > b.resetAt) {
    emailWindows.set(key, { count: 1, resetAt: now + EMAIL_WINDOW_MS });
    return false;
  }
  b.count++;
  return b.count > EMAIL_MAX;
}

// ── Validation ────────────────────────────────────────────────────────────────

const ProvisionSchema = z.object({
  name:       z.string().min(1).max(120).trim(),
  email:      z.string().email().max(254).trim(),
  org:        z.string().min(1).max(160).trim(),
  rtosTarget: z.enum(["freertos", "vxworks", "qnx", "bare-metal", "linux-embedded", "other"]),
  useCase:    z.enum(["compliance-receipts", "iot-telemetry", "defense-uas", "industrial-ot", "evaluation", "other"]),
});

// ── POST /api/nucleus/keys/provision ─────────────────────────────────────────

router.post("/nucleus/keys/provision", async (req, res) => {
  const parsed = ProvisionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error:  "validation_failed",
      issues: parsed.error.issues.map((i: { path: (string | number)[]; message: string }) => ({
        path: i.path.join("."), message: i.message,
      })),
    });
  }

  const { name, email, org, rtosTarget, useCase } = parsed.data;

  if (isRateLimited(email)) {
    return res.status(429).json({
      error:  "rate_limited",
      detail: "One key per email per 24 hours. Contact kojie@guardianposse.com if you need more.",
    });
  }

  const { keyId, apiKey, apiKeyHash, npmToken, npmTokenHash } = generateNucleusKey();
  const issuedAt = new Date().toISOString();

  try {
    await pool.query(
      `INSERT INTO nucleus_api_keys
         (key_id, api_key_hash, npm_token_hash, name, email, org, rtos_target, use_case)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [keyId, apiKeyHash, npmTokenHash, name, email.toLowerCase(), org, rtosTarget, useCase],
    );
  } catch (err: any) {
    console.error("[nucleus-keys] insert error:", err?.message ?? err);
    return res.status(500).json({ error: "internal_error" });
  }

  const envSnippet  = generateEnvSnippet({ apiKey, npmToken, endpoints: NUCLEUS_ENDPOINTS });
  const npmrcSnippet = generateNpmrc(npmToken);

  return res.json({
    keyId,
    apiKey,
    npmToken,
    endpoints: NUCLEUS_ENDPOINTS,
    envSnippet,
    npmrcSnippet,
    issuedAt,
    note: "Your API key and npm token are shown ONCE and cannot be retrieved. Save them now.",
  });
});

// ── GET /api/nucleus/keys — admin list ────────────────────────────────────────

router.get("/nucleus/keys", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const { rows } = await pool.query<{
      key_id: string;
      name: string;
      email: string;
      org: string;
      rtos_target: string;
      use_case: string;
      revoked_at: string | null;
      last_used_at: string | null;
      created_at: string;
    }>(
      `SELECT key_id, name, email, org, rtos_target, use_case,
              revoked_at, last_used_at, created_at
       FROM nucleus_api_keys
       ORDER BY created_at DESC
       LIMIT 500`,
    );
    return res.json({ keys: rows, count: rows.length });
  } catch (err: any) {
    console.error("[nucleus-keys] list error:", err?.message ?? err);
    return res.status(500).json({ error: "internal_error" });
  }
});

// ── DELETE /api/nucleus/keys/:keyId — admin revoke ────────────────────────────

router.delete("/nucleus/keys/:keyId", requireAuth, requireAdmin, async (req, res) => {
  const keyId = String(req.params["keyId"] ?? "");
  if (!keyId.startsWith("npk_")) {
    return res.status(400).json({ error: "invalid_key_id" });
  }
  try {
    const result = await pool.query(
      `UPDATE nucleus_api_keys
       SET revoked_at = NOW()
       WHERE key_id = $1 AND revoked_at IS NULL
       RETURNING key_id`,
      [keyId],
    );
    if (!result.rowCount) {
      return res.status(404).json({ error: "key_not_found_or_already_revoked" });
    }
    return res.json({ ok: true, keyId, revokedAt: new Date().toISOString() });
  } catch (err: any) {
    console.error("[nucleus-keys] revoke error:", err?.message ?? err);
    return res.status(500).json({ error: "internal_error" });
  }
});

export default router;
