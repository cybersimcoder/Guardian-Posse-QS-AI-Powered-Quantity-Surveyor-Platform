import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * Brand Logo Token Store
 *
 * Short-lived server-side storage for logo data URLs that are too large to
 * embed directly in a share-link query string.
 *
 * POST /api/brand-logo        — store a logo, get a 7-day token
 * GET  /api/brand-logo/:token — retrieve a stored logo (or 404/410)
 *
 * No authentication required — the tokens are unguessable UUIDs and the
 * payloads are brand preview logos, not sensitive data. A 4 MB hard cap
 * prevents abuse.
 */

import { Router } from "express";
import { randomUUID } from "crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const router = Router();

const MAX_BYTES = 4 * 1024 * 1024; // 4 MB hard cap
const TTL_DAYS = 7;

// ── Bootstrap DB table ────────────────────────────────────────────────────────

if (!CLOUD_PILOT_BUILD) void db.execute(sql`
  CREATE TABLE IF NOT EXISTS brand_logo_tokens (
    token       TEXT PRIMARY KEY,
    data_url    TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at  TIMESTAMPTZ NOT NULL
  )
`).catch(() => {});

// ── Routes ────────────────────────────────────────────────────────────────────

/**
 * POST /api/brand-logo
 * Body: { dataUrl: string }
 * Returns: { token: string, expiresAt: string }
 */
router.post("/api/brand-logo", async (req, res) => {
  try {
    const { dataUrl } = req.body ?? {};

    if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) {
      res.status(400).json({ error: "dataUrl must be a data: image URI" });
      return;
    }

    if (Buffer.byteLength(dataUrl, "utf8") > MAX_BYTES) {
      res.status(413).json({ error: `Logo must be under ${MAX_BYTES / 1024 / 1024} MB` });
      return;
    }

    const token = randomUUID();
    const expiresAt = new Date(Date.now() + TTL_DAYS * 24 * 60 * 60 * 1000);

    await db.execute(sql`
      INSERT INTO brand_logo_tokens (token, data_url, expires_at)
      VALUES (${token}, ${dataUrl}, ${expiresAt.toISOString()})
    `);

    // Opportunistically prune old rows (fire-and-forget)
    void db.execute(sql`
      DELETE FROM brand_logo_tokens WHERE expires_at < NOW()
    `).catch(() => {});

    res.json({ token, expiresAt: expiresAt.toISOString() });
  } catch (err) {
    console.error("[brand-logo] store error:", err);
    res.status(500).json({ error: "Failed to store logo" });
  }
});

/**
 * GET /api/brand-logo/:token
 * Returns: { dataUrl: string, expiresAt: string }
 */
router.get("/api/brand-logo/:token", async (req, res) => {
  try {
    const { token } = req.params;

    const rows = await db.execute(sql`
      SELECT data_url, expires_at
      FROM brand_logo_tokens
      WHERE token = ${token}
      LIMIT 1
    `);

    if (!rows.rows || rows.rows.length === 0) {
      res.status(404).json({ error: "Logo token not found" });
      return;
    }

    const row = rows.rows[0] as { data_url: string; expires_at: string };
    const expiresAt = new Date(row.expires_at);

    if (expiresAt < new Date()) {
      res.status(410).json({ error: "Logo token has expired" });
      return;
    }

    res.json({ dataUrl: row.data_url, expiresAt: row.expires_at });
  } catch (err) {
    console.error("[brand-logo] retrieve error:", err);
    res.status(500).json({ error: "Failed to retrieve logo" });
  }
});

export default router;
