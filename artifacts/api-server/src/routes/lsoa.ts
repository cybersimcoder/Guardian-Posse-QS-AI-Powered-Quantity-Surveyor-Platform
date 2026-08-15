/**
 * FAM-LSOA — Local Sovereign Operator Agent
 * Public early-access signup endpoint. No auth required — anyone landing on
 * the public product page should be able to sign up.
 */
import { Router, Request, Response } from "express";
import { pool } from "@workspace/db";

const router = Router();

// POST /lsoa/early-access — store an early access request
router.post(
  ["/api/lsoa/early-access", "/api-server/api/lsoa/early-access"],
  async (req: Request, res: Response) => {
    try {
      const { name, email, os, usesOllama, notes } = req.body as {
        name?: unknown;
        email?: unknown;
        os?: unknown;
        usesOllama?: unknown;
        notes?: unknown;
      };

      // Basic validation
      if (!name || typeof name !== "string" || name.trim().length < 1) {
        res.status(400).json({ error: "name is required" });
        return;
      }
      if (!email || typeof email !== "string" || !email.includes("@")) {
        res.status(400).json({ error: "valid email is required" });
        return;
      }
      const allowedOs = ["windows", "macos", "linux"];
      const cleanOs = typeof os === "string" && allowedOs.includes(os) ? os : "unknown";
      const cleanOllama = Boolean(usesOllama);
      const cleanNotes = typeof notes === "string" ? notes.slice(0, 2000) : null;

      await pool.query(
        `INSERT INTO lsoa_early_access (name, email, os, uses_ollama, notes)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (email) DO UPDATE
           SET name = EXCLUDED.name,
               os   = EXCLUDED.os,
               uses_ollama = EXCLUDED.uses_ollama,
               notes = EXCLUDED.notes,
               updated_at = NOW()`,
        [name.trim(), email.trim().toLowerCase(), cleanOs, cleanOllama, cleanNotes],
      );

      console.log(`[LSOA] early-access signup: ${email.trim().toLowerCase()} os=${cleanOs}`);
      res.json({ ok: true });
    } catch (err) {
      console.error("[LSOA] early-access insert error:", err);
      res.status(500).json({ error: "failed to save signup" });
    }
  },
);

// GET /lsoa/early-access — admin-only list (requires x-admin-key header)
router.get(
  ["/api/lsoa/early-access", "/api-server/api/lsoa/early-access"],
  async (req: Request, res: Response) => {
    const key = req.headers["x-admin-key"];
    if (!key || key !== process.env.ADMIN_KEY) {
      res.status(403).json({ error: "forbidden" });
      return;
    }
    try {
      const result = await pool.query(
        `SELECT id, name, email, os, uses_ollama, notes, created_at, updated_at
         FROM lsoa_early_access
         ORDER BY created_at DESC
         LIMIT 500`,
      );
      res.json({ signups: result.rows, total: result.rowCount });
    } catch (err) {
      console.error("[LSOA] early-access list error:", err);
      res.status(500).json({ error: "query failed" });
    }
  },
);

export default router;
