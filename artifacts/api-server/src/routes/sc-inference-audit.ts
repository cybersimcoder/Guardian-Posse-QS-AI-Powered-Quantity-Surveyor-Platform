/** Retained observations and real governance readback; never receiver admission. */
import { Router } from "express";
import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { ensureInferenceAuditTable, logInference, verifyInferenceRecord } from "../lib/inferenceAudit.js";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import { requireAuth } from "../middleware/security.js";
import { spiderclawInferenceActor } from "../lib/spiderclawIdentity.js";
import { authorizeSpiderclawInference } from "../lib/spiderclawInferencePolicy.js";

const router = Router();
// Keep this boundary even when the router is mounted without the command router.
router.use("/agent/inference-audit", requireAuth, (req, res, next) => {
  if (req.method !== "GET" && process.env.SPIDERCLAW_LOCAL_COMMANDS !== "1")
    return void res.status(503).json({ error: "Open the activated local Hub to inspect or run inference evidence." });
  next();
});
const actorFor = spiderclawInferenceActor;

router.get("/agent/inference-audit", async (req, res) => {
  const actor = actorFor(req);
  if (!actor) return void res.status(401).json({ error: "Verified operator required" });
  try {
    await ensureInferenceAuditTable();
    if (req.query.verifyId !== undefined) {
      if (!/^[1-9]\d{0,14}$/.test(String(req.query.verifyId)))
        return void res.status(400).json({ error: "Valid verification record required" });
      const { rows: [row] } = await pool.query(
        "SELECT * FROM sc_inference_audit WHERE id=$1 AND user_label=$2",
        [req.query.verifyId, actor]);
      if (!row) return void res.status(404).json({ error: "Observation not found in this operator scope" });
      return void res.json(await verifyInferenceRecord(row));
    }
    const limit = Number(req.query.limit ?? 50), offset = Number(req.query.offset ?? 0);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500 ||
        !Number.isSafeInteger(offset) || offset < 0 || offset > 1_000_000)
      return void res.status(400).json({ error: "Invalid audit page" });
    const conditions = ["user_label = $1"], params: (string | number)[] = [actor];
    if (req.query.model) { params.push(String(req.query.model).slice(0, 200)); conditions.push(`model=$${params.length}`); }
    if (req.query.route) { params.push(`%${String(req.query.route).slice(0, 200)}%`); conditions.push(`route ILIKE $${params.length}`); }
    const where = `WHERE ${conditions.join(" AND ")}`;
    const { rows } = await pool.query(
      `SELECT id,created_at,user_label,model,route,prompt_hash,response_hash,duration_ms,token_count,
              source_kind,event_id,receipt_hash,governance_row_id,receipt->>'outcome' AS outcome,
              receipt->'execution' AS execution
       FROM sc_inference_audit ${where} ORDER BY id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]);
    const { rows: [stats] } = await pool.query(
      `SELECT COUNT(*)::text AS total_records,
         COUNT(*) FILTER (WHERE source_kind='model')::text AS total_inferences,
         COUNT(*) FILTER (WHERE source_kind='deterministic')::text AS deterministic_outputs,
         COUNT(DISTINCT model) FILTER (WHERE source_kind='model')::text AS unique_models,
         COALESCE(ROUND(AVG(duration_ms) FILTER (WHERE source_kind='model')),0)::text AS avg_duration_ms,
         COALESCE(SUM(token_count) FILTER (WHERE source_kind='model'),0)::text AS total_tokens
       FROM sc_inference_audit ${where}`, params);
    res.json({ rows, total: Number(stats?.total_records ?? 0), stats,
      logging: "automatic-on-execution", rawContentRetained: false,
      provider: { isLocal: resolveOpenAICompatEndpoint().isLocal, model: resolveOpenAICompatEndpoint().model },
      receiverAdmission: "NOT_VERIFIED" });
  } catch {
    res.status(503).json({ error: "Audit storage unavailable. No empty history or successful verification is inferred." });
  }
});

router.post("/agent/inference-audit", async (req, res) => {
  const actor = actorFor(req);
  if (!actor) return void res.status(401).json({ error: "Verified operator required" });
  if (req.body?.operation === "run-check") {
    const ep = resolveOpenAICompatEndpoint();
    const actionId = randomUUID();
    let authorizationRequestId: string;
    const prompt = `Reply with the words Jacob audit check. Challenge: ${actionId}`;
    const requestBody = JSON.stringify({ model: ep.model, messages: [{ role: "user", content: prompt }], max_tokens: 40 });
    // This policy permits only a fixed, synthetic, time/token-bounded diagnostic
    // after verified operator access. It grants no command, document or device authority.
    // Retain its decision BEFORE contacting a provider; failure stops this action only.
    try {
      await ensureInferenceAuditTable();
      authorizationRequestId = await authorizeSpiderclawInference({
        actor, route: "sc-audit/model-check", requestBody,
        provider: ep.isLocal ? "local" : "configured-hosted",
      });
    } catch {
      return void res.status(503).json({ error: "Governance storage unavailable. The model was not called; restore the Hub database and retry." });
    }
    const started = Date.now();
    try {
      const response = await fetch(`${ep.baseUrl}/chat/completions`, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${ep.apiKey}` },
        body: requestBody,
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) throw Error("MODEL_REQUEST_FAILED");
      const data = await response.json() as { model?: string; choices?: { message?: { content?: string } }[]; usage?: { total_tokens?: number } };
      const output = data.choices?.[0]?.message?.content;
      if (typeof output !== "string" || !output.trim()) throw Error("MODEL_OUTPUT_MISSING");
      const evidence = await logInference({ userLabel: actor, model: data.model ?? ep.model,
        route: "sc-audit/model-check", prompt: requestBody, response: output, sourceKind: "model", authorizationRequestId,
        durationMs: Date.now() - started, tokenCount: data.usage?.total_tokens ?? 0 });
      return void res.status(evidence.status === "RECORDED" ? 200 : 503).json({
        ok: evidence.status === "RECORDED", evidence, model: data.model ?? ep.model,
        provider: ep.isLocal ? "local" : "configured-hosted",
        ...(evidence.status !== "RECORDED" ? { error: "The model answered, but audit persistence failed." } : {}),
      });
    } catch {
      const evidence = await logInference({ userLabel: actor, model: ep.model,
        route: "sc-audit/model-check", prompt: requestBody, response: "MODEL_CHECK_FAILED", authorizationRequestId,
        sourceKind: "model", outcome: "failed", durationMs: Date.now() - started });
      return void res.status(503).json({ error: "Configured model unavailable. Check the local model or approved provider connection, then retry.", evidence });
    }
  }
  const { model, route, prompt, response, durationMs = 0, tokenCount = 0 } = req.body ?? {};
  if ([model, route, prompt, response].some(v => typeof v !== "string" || !v.trim()) ||
      model.length > 200 || route.length > 200 ||
      !Number.isSafeInteger(durationMs) || durationMs < 0 || !Number.isSafeInteger(tokenCount) || tokenCount < 0)
    return void res.status(400).json({ error: "Valid reported inference metadata required" });
  const evidence = await logInference({ userLabel: actor, model, route, prompt, response, durationMs, tokenCount,
    sourceKind: "external-reported" });
  res.status(evidence.status === "RECORDED" ? 200 : 503).json({
    ok: evidence.status === "RECORDED", evidence, sourceKind: "external-reported",
  });
});

router.get("/agent/inference-audit/models", async (req, res) => {
  const actor = actorFor(req);
  if (!actor) return void res.status(401).json({ error: "Verified operator required" });
  try {
    await ensureInferenceAuditTable();
    const { rows } = await pool.query(
      "SELECT model,COUNT(*)::text AS count FROM sc_inference_audit WHERE user_label=$1 GROUP BY model ORDER BY count DESC", [actor]);
    res.json(rows);
  } catch { res.status(503).json({ error: "Audit model list unavailable" }); }
});

export default router;
