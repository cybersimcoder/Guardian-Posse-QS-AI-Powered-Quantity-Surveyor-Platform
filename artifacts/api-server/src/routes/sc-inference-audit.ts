/**
 * Inference Audit Trail — FAM-MGV · Invention MGVA (GP-#1118)
 * Read + write endpoint for the governed inference audit log.
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import { ensureInferenceAuditTable, logInference } from "../lib/inferenceAudit.js";

const router = Router();

// GET /api/spiderclaw/agent/inference-audit
router.get("/agent/inference-audit", async (req, res) => {
  try {
    await ensureInferenceAuditTable();
    const limit = Math.min(parseInt((req.query.limit as string) ?? "100"), 500);
    const offset = parseInt((req.query.offset as string) ?? "0");
    const model = (req.query.model as string) || null;
    const route = (req.query.route as string) || null;

    const conditions: string[] = [];
    const params: (string | number)[] = [];
    if (model) { params.push(model); conditions.push(`model = $${params.length}`); }
    if (route) { params.push(`%${route}%`); conditions.push(`route ILIKE $${params.length}`); }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    params.push(limit, offset);

    const { rows } = await pool.query(
      `SELECT id, created_at, user_label, model, route, prompt_hash, response_hash,
              duration_ms, token_count, flagged, flag_reason
       FROM sc_inference_audit
       ${where}
       ORDER BY created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    const { rows: [total] } = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM sc_inference_audit ${where}`,
      params.slice(0, -2)
    );

    // Aggregate stats
    const { rows: stats } = await pool.query<{
      total_inferences: string; unique_models: string; avg_duration_ms: string; total_tokens: string;
    }>(`
      SELECT COUNT(*)::text AS total_inferences,
             COUNT(DISTINCT model)::text AS unique_models,
             ROUND(AVG(duration_ms))::text AS avg_duration_ms,
             SUM(token_count)::text AS total_tokens
      FROM sc_inference_audit
    `);

    res.json({ rows, total: parseInt(total?.count ?? "0"), stats: stats[0] });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// POST /api/spiderclaw/agent/inference-audit (internal logging)
router.post("/agent/inference-audit", async (req, res) => {
  try {
    const { userLabel, model, route, prompt, response, durationMs, tokenCount } = req.body as {
      userLabel?: string; model?: string; route?: string; prompt?: string;
      response?: string; durationMs?: number; tokenCount?: number;
    };
    if (!model || !route || !prompt || !response)
      return void res.status(400).json({ error: "model, route, prompt, response required" });

    await logInference({
      userLabel: userLabel ?? "external",
      model, route,
      prompt, response,
      durationMs: durationMs ?? 0,
      tokenCount: tokenCount ?? 0,
    });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// GET /api/spiderclaw/agent/inference-audit/models — distinct model list
router.get("/agent/inference-audit/models", async (_req, res) => {
  try {
    await ensureInferenceAuditTable();
    const { rows } = await pool.query<{ model: string; count: string }>(
      `SELECT model, COUNT(*)::text AS count FROM sc_inference_audit GROUP BY model ORDER BY count DESC`
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

export default router;
