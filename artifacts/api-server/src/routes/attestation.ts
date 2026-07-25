import { Router } from "express";
import { pool } from "@workspace/db";
import { sealAttestationReceipt } from "../services/kevService.js";
import crypto from "node:crypto";

const router = Router();

// POST /api/attestation/generate — issue attestation after FAM-PT all-pass
router.post("/generate", async (req, res) => {
  const { userId, projectId, gatesPassed, postureSnapshot } = req.body ?? {};
  if (!userId || !Array.isArray(gatesPassed) || !gatesPassed.length) {
    return res.status(400).json({ error: "userId and gatesPassed[] required" });
  }

  const receiptId = `ATT-${Date.now()}-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
  const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
  const receiptHash = sealAttestationReceipt(receiptId, userId, gatesPassed);

  const client = await pool.connect();
  try {
    await client.query(
      `INSERT INTO attestation_receipts
         (receipt_id, user_id, project_id, gates_passed, posture_snapshot, expires_at, receipt_hash)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        receiptId, userId, projectId ?? null,
        JSON.stringify(gatesPassed), JSON.stringify(postureSnapshot ?? {}),
        expiresAt, receiptHash,
      ]
    );
    res.json({ ok: true, receipt_id: receiptId, receipt_hash: receiptHash, expires_at: expiresAt });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// GET /api/attestation/verify/:receiptId — public badge verification
router.get("/verify/:receiptId", async (req, res) => {
  const client = await pool.connect();
  try {
    const r = await client.query(
      `SELECT * FROM attestation_receipts WHERE receipt_id = $1`,
      [req.params.receiptId]
    );
    if (!r.rows[0]) return res.status(404).json({ valid: false, error: "Attestation not found" });
    const att  = r.rows[0];
    const now  = new Date();
    const valid = !att.revoked_at && (!att.expires_at || new Date(att.expires_at) > now);
    res.json({
      valid,
      receipt_id:       att.receipt_id,
      issued_at:        att.issued_at,
      expires_at:       att.expires_at,
      revoked_at:       att.revoked_at ?? null,
      revoke_reason:    att.revoke_reason ?? null,
      gates_passed:     att.gates_passed,
      posture_snapshot: att.posture_snapshot,
      receipt_hash:     att.receipt_hash,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// POST /api/attestation/revoke/:receiptId — revoke (admin)
router.post("/revoke/:receiptId", async (req, res) => {
  const { reason } = req.body ?? {};
  const client = await pool.connect();
  try {
    const r = await client.query(
      `UPDATE attestation_receipts
       SET revoked_at = NOW(), revoke_reason = $1
       WHERE receipt_id = $2
       RETURNING receipt_id`,
      [reason ?? "Posture degraded", req.params.receiptId]
    );
    if (!r.rows[0]) return res.status(404).json({ error: "Attestation not found" });
    res.json({ ok: true, revoked: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

export default router;
