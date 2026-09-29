/**
 * VeriGate device-key routes.
 *
 *   POST   /api/verigate/keys          — admin: issue a new device key
 *   GET    /api/verigate/keys          — admin: list all keys (no secrets ever)
 *   DELETE /api/verigate/keys/:keyId   — admin: revoke a key
 *
 * Key issuance requires an authenticated admin session; a key authorizes
 * outbound receipt delivery, so public self-service enrollment is unsafe.
 * It is also rate-limited: 1 key per email per 24 h, plus a global hourly cap.
 *
 * Admin list/revoke is gated behind requireAuth + requireAdmin (JWT).
 *
 * Honesty boundary: issuing a key proves nothing about the device's code.
 * The curl test command proves the endpoint accepts the key and schema format.
 * Compiling/running the generated C code is the developer's responsibility.
 */

import { Router } from "express";
import { pool } from "@workspace/db";
import { z } from "zod";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import {
  generateDeviceKey,
  generateCFile,
  generateTestReceipt,
} from "../lib/verigateKeyProvisioner.js";

const router = Router();

// ── Rate limiting ─────────────────────────────────────────────────────────────

const EMAIL_RATE_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 h
const EMAIL_RATE_MAX       = 1;                     // 1 key per email per window
const GLOBAL_RATE_WINDOW_MS = 60 * 60 * 1000;      // 1 h
const GLOBAL_RATE_MAX       = 30;                   // 30 keys per hour total

const emailWindows = new Map<string, { count: number; resetAt: number }>();
let globalIssueWindow = { count: 0, resetAt: 0 };

function isRateLimited(email: string): boolean {
  const now = Date.now();

  // Global backstop
  if (now > globalIssueWindow.resetAt) {
    globalIssueWindow = { count: 0, resetAt: now + GLOBAL_RATE_WINDOW_MS };
  }
  globalIssueWindow.count++;
  if (globalIssueWindow.count > GLOBAL_RATE_MAX) return true;

  // Per-email window
  const lower = email.toLowerCase();
  const b = emailWindows.get(lower);
  if (!b || now > b.resetAt) {
    emailWindows.set(lower, { count: 1, resetAt: now + EMAIL_RATE_WINDOW_MS });
    return false;
  }
  b.count++;
  return b.count > EMAIL_RATE_MAX;
}

// ── Validation ────────────────────────────────────────────────────────────────

const IssueKeySchema = z.object({
  email: z.string().email("Valid email address required"),
  label: z
    .string()
    .min(1, "Device label is required")
    .max(80, "Label must be 80 characters or fewer")
    .regex(/^[\w\s\-.:]+$/, "Label may only contain letters, digits, spaces, and - . :"),
});

// ── POST /api/verigate/keys — admin-issued device enrollment ───────────────────

router.post("/verigate/keys", requireAuth, requireAdmin, async (req, res) => {
  const parsed = IssueKeySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "validation_failed",
      issues: parsed.error.issues.map((i: { path: (string|number)[]; message: string }) => ({ path: i.path.join("."), message: i.message })),
    });
  }

  const { email, label } = parsed.data;

  if (isRateLimited(email)) {
    return res.status(429).json({
      error: "rate_limited",
      detail: "One key per email per 24 hours. Contact us if you need more.",
    });
  }

  const { keyId, secret, keyHash, sourceNode, streamSeed } = generateDeviceKey();

  // Determine the public-facing endpoint URL from forwarded headers.
  // VERIGATE_PUBLIC_ENDPOINT env var overrides (useful in production).
  const endpoint =
    process.env.VERIGATE_PUBLIC_ENDPOINT ??
    (() => {
      const proto = (req.headers["x-forwarded-proto"] as string | undefined) ?? req.protocol;
      const host  = (req.headers["x-forwarded-host"] as string | undefined) ?? req.get("host") ?? "localhost";
      return `${proto}://${host}/api/verigate/receipts`;
    })();

  const issuedAt = new Date().toISOString();

  const cFile     = generateCFile({ label, sourceNode, secret, endpoint, streamSeed, issuedAt });
  const { curlVerify } = generateTestReceipt({ sourceNode, endpoint, secret });

  try {
    await pool.query(
      `INSERT INTO verigate_device_keys
         (key_id, key_hash, source_node, stream_seed, label, email)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [keyId, keyHash, sourceNode, streamSeed, label, email.toLowerCase()],
    );
  } catch (err: any) {
    console.error("[verigate-keys] insert error:", err?.message ?? err);
    return res.status(500).json({ error: "internal_error" });
  }

  return res.json({
    keyId,
    secret,
    sourceNode,
    endpoint,
    issuedAt,
    cFile,
    curlVerify,
    note: "Your secret key is shown ONCE and cannot be retrieved. Save it now.",
  });
});

// ── GET /api/verigate/keys — admin: list all keys ─────────────────────────────

router.get("/verigate/keys", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const { rows } = await pool.query<{
      key_id: string;
      source_node: string;
      stream_seed: string;
      label: string;
      email: string;
      revoked_at: string | null;
      last_seen_at: string | null;
      receipt_count: number;
      created_at: string;
    }>(
      `SELECT key_id, source_node, stream_seed, label, email,
              revoked_at, last_seen_at, receipt_count, created_at
       FROM verigate_device_keys
       ORDER BY created_at DESC
       LIMIT 200`,
    );
    return res.json({ keys: rows, count: rows.length });
  } catch (err: any) {
    console.error("[verigate-keys] list error:", err?.message ?? err);
    return res.status(500).json({ error: "internal_error" });
  }
});

// ── DELETE /api/verigate/keys/:keyId — admin: revoke ─────────────────────────

router.delete("/verigate/keys/:keyId", requireAuth, requireAdmin, async (req, res) => {
  const keyId = String(req.params["keyId"] ?? "");
  if (!keyId || !keyId.startsWith("vgk_")) {
    return res.status(400).json({ error: "invalid_key_id" });
  }
  try {
    const result = await pool.query(
      `UPDATE verigate_device_keys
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
    console.error("[verigate-keys] revoke error:", err?.message ?? err);
    return res.status(500).json({ error: "internal_error" });
  }
});

export default router;
