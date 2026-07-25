import { Router } from "express";
import { pool } from "@workspace/db";
import { sealScorecardReceipt } from "../services/kevService.js";
import crypto from "node:crypto";

const router = Router();

// POST /api/scorecard/generate — create a shareable scorecard token
router.post("/generate", async (req, res) => {
  const { userId, projectId, label } = req.body ?? {};
  if (!userId) return res.status(400).json({ error: "userId required" });

  const token = crypto.randomBytes(20).toString("hex");
  const client = await pool.connect();
  try {
    await client.query(
      `INSERT INTO scorecard_tokens (token, user_id, project_id, label)
       VALUES ($1,$2,$3,$4)`,
      [token, userId, projectId ?? null, label ?? "Compliance Posture"]
    );
    res.json({ ok: true, token, url: `/score/${token}` });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// GET /api/scorecard/:token — public posture snapshot
router.get("/:token", async (req, res) => {
  const client = await pool.connect();
  try {
    const r = await client.query(
      `SELECT * FROM scorecard_tokens WHERE token = $1`,
      [req.params.token]
    );
    if (!r.rows[0]) return res.status(404).json({ error: "Scorecard not found" });
    const row = r.rows[0];
    res.json({
      token:        row.token,
      label:        row.label,
      project_id:   row.project_id,
      snapshot:     row.last_snapshot ?? null,
      receipt_hash: row.receipt_hash,
      updated_at:   row.updated_at,
      created_at:   row.created_at,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// PATCH /api/scorecard/:token/snapshot — update live posture snapshot
router.patch("/:token/snapshot", async (req, res) => {
  const { snapshot } = req.body ?? {};
  if (!snapshot) return res.status(400).json({ error: "snapshot required" });

  const receiptHash = sealScorecardReceipt(req.params.token, snapshot);
  const client = await pool.connect();
  try {
    const r = await client.query(
      `UPDATE scorecard_tokens
       SET last_snapshot = $1, receipt_hash = $2, updated_at = NOW()
       WHERE token = $3
       RETURNING token`,
      [JSON.stringify(snapshot), receiptHash, req.params.token]
    );
    if (!r.rows[0]) return res.status(404).json({ error: "Scorecard not found" });
    res.json({ ok: true, receipt_hash: receiptHash });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

export default router;
