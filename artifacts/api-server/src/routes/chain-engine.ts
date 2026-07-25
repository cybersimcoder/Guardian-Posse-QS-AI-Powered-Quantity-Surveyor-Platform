/**
 * Model Chain Engine
 *
 * Stores and executes multi-step AI workflow chains. A chain is a sequence of
 * typed steps (fetch, classify, draft, enrich, send, condition, etc.) that run
 * in order, each receiving the previous step's output as input.
 *
 * Tables (created on init):
 *   automation_chains      — chain definitions (steps stored as JSONB)
 *   automation_chain_runs  — execution history with per-step output
 *
 * GET    /api/chains                 — list user's chains
 * POST   /api/chains                 — create chain
 * GET    /api/chains/:id             — get chain detail
 * PUT    /api/chains/:id             — update chain
 * DELETE /api/chains/:id             — delete chain
 * POST   /api/chains/:id/run         — execute chain (returns run result)
 * GET    /api/chains/:id/runs        — list recent runs for chain
 * GET    /api/chains/runs/:runId     — get single run detail
 */

import { Router } from "express";
import { pool } from "../lib/db.js";
import { requireAuth } from "../middleware/security.js";
import { aiClient } from "../lib/aiClient.js";

const router = Router();

// ── DB init ───────────────────────────────────────────────────────────────────
async function ensureTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS automation_chains (
      id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      name         TEXT NOT NULL,
      description  TEXT NOT NULL DEFAULT '',
      steps        JSONB NOT NULL DEFAULT '[]',
      trigger_type TEXT NOT NULL DEFAULT 'manual',
      trigger_config JSONB NOT NULL DEFAULT '{}',
      owner_email  TEXT NOT NULL,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS automation_chain_runs (
      id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      chain_id     TEXT NOT NULL,
      status       TEXT NOT NULL DEFAULT 'running',
      input        JSONB NOT NULL DEFAULT '{}',
      output       JSONB NOT NULL DEFAULT '{}',
      steps_output JSONB NOT NULL DEFAULT '[]',
      error        TEXT,
      started_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
      finished_at  TIMESTAMPTZ
    );

    CREATE INDEX IF NOT EXISTS automation_chains_owner_idx ON automation_chains(owner_email);
    CREATE INDEX IF NOT EXISTS automation_chain_runs_chain_idx ON automation_chain_runs(chain_id);
    CREATE INDEX IF NOT EXISTS automation_chain_runs_started_idx ON automation_chain_runs(started_at DESC);
  `);
}

ensureTables().catch(err => console.warn("[chain-engine] table init failed:", err?.message));

// ── Step execution engine ──────────────────────────────────────────────────────
// Each step type has an execute function that receives:
//   { step, input, context } and returns { output, log }
// Steps can call AI (aiClient) or pass data through.

type StepResult = { output: any; log: string };

async function executeStep(step: any, input: any): Promise<StepResult> {
  const type: string = step.type ?? "passthrough";

  switch (type) {
    // ── AI steps ────────────────────────────────────────────────────────────
    case "ai-classify": {
      const categories = step.config?.categories ?? ["positive", "negative", "neutral"];
      const text = typeof input === "string" ? input : JSON.stringify(input);
      const prompt = step.config?.prompt
        ? step.config.prompt.replace("{{input}}", text)
        : `Classify the following into one of: ${categories.join(", ")}.\n\nRespond with JSON: {"classification":"...","confidence":0.0,"reason":"..."}\n\nInput:\n${text}`;
      const resp = await aiClient.chat({ messages: [{ role: "user", content: prompt }], responseFormat: "json", timeoutMs: 20000 });
      const parsed = JSON.parse(resp.content ?? "{}");
      return { output: parsed, log: `Classified as: ${parsed.classification ?? "unknown"}` };
    }

    case "ai-draft": {
      const text = typeof input === "string" ? input : JSON.stringify(input);
      const prompt = step.config?.prompt
        ? step.config.prompt.replace("{{input}}", text)
        : `Draft a professional response to the following:\n\n${text}`;
      const resp = await aiClient.chat({ messages: [{ role: "user", content: prompt }], timeoutMs: 30000 });
      return { output: { draft: resp.content }, log: "Draft generated" };
    }

    case "ai-enrich": {
      const text = typeof input === "string" ? input : JSON.stringify(input);
      const fields = step.config?.fields ?? ["summary", "sentiment", "key_topics", "action_items"];
      const prompt = step.config?.prompt
        ? step.config.prompt.replace("{{input}}", text)
        : `Extract and enrich the following with these fields: ${fields.join(", ")}.\nReturn as JSON.\n\nInput:\n${text}`;
      const resp = await aiClient.chat({ messages: [{ role: "user", content: prompt }], responseFormat: "json", timeoutMs: 25000 });
      return { output: JSON.parse(resp.content ?? "{}"), log: `Enriched with: ${fields.join(", ")}` };
    }

    case "ai-extract": {
      const text = typeof input === "string" ? input : JSON.stringify(input);
      const schema = step.config?.schema ?? "extract all key structured fields";
      const prompt = `Extract structured data from the following. ${schema}.\nReturn JSON.\n\nInput:\n${text}`;
      const resp = await aiClient.chat({ messages: [{ role: "user", content: prompt }], responseFormat: "json", timeoutMs: 25000 });
      return { output: JSON.parse(resp.content ?? "{}"), log: "Data extracted" };
    }

    case "ai-summarize": {
      const text = typeof input === "string" ? input : JSON.stringify(input);
      const maxWords = step.config?.maxWords ?? 100;
      const resp = await aiClient.chat({
        messages: [{ role: "user", content: `Summarize the following in at most ${maxWords} words:\n\n${text}` }],
        timeoutMs: 20000,
      });
      return { output: { summary: resp.content }, log: "Summarized" };
    }

    case "ai-score": {
      const text = typeof input === "string" ? input : JSON.stringify(input);
      const criteria = step.config?.criteria ?? "quality and relevance";
      const prompt = `Score the following from 0–100 based on ${criteria}.\nReturn JSON: {"score":N,"rationale":"..."}\n\n${text}`;
      const resp = await aiClient.chat({ messages: [{ role: "user", content: prompt }], responseFormat: "json", timeoutMs: 20000 });
      return { output: JSON.parse(resp.content ?? "{}"), log: "Scored" };
    }

    case "ai-transform": {
      const text = typeof input === "string" ? input : JSON.stringify(input);
      const instruction = step.config?.instruction ?? "Transform this data into a structured format.";
      const resp = await aiClient.chat({
        messages: [{ role: "user", content: `${instruction}\n\nInput:\n${text}\n\nReturn the result as JSON.` }],
        responseFormat: "json",
        timeoutMs: 25000,
      });
      return { output: JSON.parse(resp.content ?? "{}"), log: "Transformed" };
    }

    // ── Data steps ──────────────────────────────────────────────────────────
    case "filter": {
      const items = Array.isArray(input) ? input : [input];
      const field  = step.config?.field ?? "classification";
      const values = step.config?.values ?? [];
      const filtered = values.length > 0 ? items.filter((i: any) => values.includes(i[field])) : items;
      return { output: filtered, log: `Filtered ${items.length} → ${filtered.length} items (${field} in [${values.join(",")}])` };
    }

    case "map": {
      const items = Array.isArray(input) ? input : [input];
      const pick  = step.config?.fields as string[] | undefined;
      const mapped = pick ? items.map((i: any) => Object.fromEntries(pick.map(f => [f, i[f]]))) : items;
      return { output: mapped, log: `Mapped ${items.length} items` };
    }

    case "merge": {
      const extra = step.config?.data ?? {};
      const merged = Array.isArray(input)
        ? input.map((i: any) => ({ ...i, ...extra }))
        : { ...input, ...extra };
      return { output: merged, log: "Merged with static data" };
    }

    case "condition": {
      const field     = step.config?.field ?? "classification";
      const operator  = step.config?.operator ?? "equals";
      const value     = step.config?.value ?? "";
      const val       = (input as any)?.[field];
      let passed = false;
      if (operator === "equals")       passed = val === value;
      else if (operator === "contains") passed = String(val ?? "").includes(String(value));
      else if (operator === "gt")       passed = Number(val) > Number(value);
      else if (operator === "lt")       passed = Number(val) < Number(value);
      return { output: { ...input, _condition_passed: passed, _condition_field: field, _condition_value: value }, log: `Condition (${field} ${operator} ${value}): ${passed ? "PASS" : "FAIL"}` };
    }

    case "passthrough":
    default:
      return { output: input, log: "Passed through" };
  }
}

// ── Chain execution ────────────────────────────────────────────────────────────
async function runChain(chain: any, inputData: any): Promise<{ output: any; stepsOutput: any[]; error?: string }> {
  const steps: any[] = Array.isArray(chain.steps) ? chain.steps : [];
  const stepsOutput: any[] = [];
  let current = inputData;

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const started = Date.now();
    try {
      const result = await executeStep(step, current);
      stepsOutput.push({
        stepIndex: i,
        stepType: step.type,
        stepName: step.name ?? step.type,
        status: "ok",
        input: current,
        output: result.output,
        log: result.log,
        durationMs: Date.now() - started,
      });
      current = result.output;
    } catch (err: any) {
      stepsOutput.push({
        stepIndex: i,
        stepType: step.type,
        stepName: step.name ?? step.type,
        status: "error",
        input: current,
        output: null,
        log: err?.message ?? "Step failed",
        durationMs: Date.now() - started,
      });
      return { output: null, stepsOutput, error: `Step ${i} (${step.type}) failed: ${err?.message ?? "unknown"}` };
    }
  }

  return { output: current, stepsOutput };
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function ownerEmail(req: any): string {
  return req.user?.email ?? req.auth?.email ?? "unknown";
}

// ── Routes ────────────────────────────────────────────────────────────────────

// GET /api/chains
router.get("/chains", requireAuth, async (req, res) => {
  const email = ownerEmail(req);
  try {
    const result = await pool.query(
      `SELECT id, name, description, trigger_type, steps, created_at, updated_at
       FROM automation_chains WHERE owner_email = $1 ORDER BY updated_at DESC`,
      [email]
    );
    res.json({ chains: result.rows });
  } catch (err: any) {
    res.status(500).json({ error: err?.message });
  }
});

// POST /api/chains
router.post("/chains", requireAuth, async (req, res) => {
  const email = ownerEmail(req);
  const { name, description = "", steps = [], trigger_type = "manual", trigger_config = {} } = req.body ?? {};
  if (!name) return res.status(400).json({ error: "name required" });
  try {
    const result = await pool.query(
      `INSERT INTO automation_chains (name, description, steps, trigger_type, trigger_config, owner_email)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [name, description, JSON.stringify(steps), trigger_type, JSON.stringify(trigger_config), email]
    );
    res.status(201).json({ chain: result.rows[0] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message });
  }
});

// GET /api/chains/:id
router.get("/chains/:id", requireAuth, async (req, res) => {
  const email = ownerEmail(req);
  try {
    const result = await pool.query(
      `SELECT * FROM automation_chains WHERE id = $1 AND owner_email = $2`,
      [req.params.id, email]
    );
    if (!result.rows[0]) return res.status(404).json({ error: "Chain not found" });
    res.json({ chain: result.rows[0] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message });
  }
});

// PUT /api/chains/:id
router.put("/chains/:id", requireAuth, async (req, res) => {
  const email = ownerEmail(req);
  const { name, description, steps, trigger_type, trigger_config } = req.body ?? {};
  try {
    const result = await pool.query(
      `UPDATE automation_chains
       SET name = COALESCE($1, name),
           description = COALESCE($2, description),
           steps = COALESCE($3, steps),
           trigger_type = COALESCE($4, trigger_type),
           trigger_config = COALESCE($5, trigger_config),
           updated_at = now()
       WHERE id = $6 AND owner_email = $7
       RETURNING *`,
      [name, description, steps ? JSON.stringify(steps) : null, trigger_type, trigger_config ? JSON.stringify(trigger_config) : null, req.params.id, email]
    );
    if (!result.rows[0]) return res.status(404).json({ error: "Chain not found" });
    res.json({ chain: result.rows[0] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message });
  }
});

// DELETE /api/chains/:id
router.delete("/chains/:id", requireAuth, async (req, res) => {
  const email = ownerEmail(req);
  try {
    await pool.query(`DELETE FROM automation_chains WHERE id = $1 AND owner_email = $2`, [req.params.id, email]);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message });
  }
});

// POST /api/chains/:id/run
router.post("/chains/:id/run", requireAuth, async (req, res) => {
  const email = ownerEmail(req);
  const input = req.body?.input ?? {};

  let chain: any;
  try {
    const result = await pool.query(
      `SELECT * FROM automation_chains WHERE id = $1 AND owner_email = $2`,
      [req.params.id, email]
    );
    if (!result.rows[0]) return res.status(404).json({ error: "Chain not found" });
    chain = result.rows[0];
  } catch (err: any) {
    return res.status(500).json({ error: err?.message });
  }

  // Insert a "running" run record
  let runId: string;
  try {
    const ins = await pool.query(
      `INSERT INTO automation_chain_runs (chain_id, status, input) VALUES ($1, 'running', $2) RETURNING id`,
      [chain.id, JSON.stringify(input)]
    );
    runId = ins.rows[0].id;
  } catch (err: any) {
    return res.status(500).json({ error: err?.message });
  }

  // Execute chain
  const { output, stepsOutput, error } = await runChain(chain, input);
  const status = error ? "failed" : "completed";

  // Update run record
  try {
    await pool.query(
      `UPDATE automation_chain_runs
       SET status = $1, output = $2, steps_output = $3, error = $4, finished_at = now()
       WHERE id = $5`,
      [status, JSON.stringify(output ?? {}), JSON.stringify(stepsOutput), error ?? null, runId]
    );
  } catch { /* best-effort */ }

  res.json({ ok: !error, runId, status, output, stepsOutput, error: error ?? null, chainName: chain.name });
});

// GET /api/chains/:id/runs
router.get("/chains/:id/runs", requireAuth, async (req, res) => {
  const email = ownerEmail(req);
  try {
    // Verify ownership
    const own = await pool.query(`SELECT id FROM automation_chains WHERE id = $1 AND owner_email = $2`, [req.params.id, email]);
    if (!own.rows[0]) return res.status(404).json({ error: "Chain not found" });

    const result = await pool.query(
      `SELECT id, status, started_at, finished_at, error,
              jsonb_array_length(steps_output) AS step_count
       FROM automation_chain_runs WHERE chain_id = $1 ORDER BY started_at DESC LIMIT 20`,
      [req.params.id]
    );
    res.json({ runs: result.rows });
  } catch (err: any) {
    res.status(500).json({ error: err?.message });
  }
});

// GET /api/chains/runs/:runId
router.get("/chains/runs/:runId", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT acr.*, ac.name AS chain_name, ac.owner_email
       FROM automation_chain_runs acr
       JOIN automation_chains ac ON ac.id = acr.chain_id
       WHERE acr.id = $1`,
      [req.params.runId]
    );
    const run = result.rows[0];
    if (!run) return res.status(404).json({ error: "Run not found" });
    const email = ownerEmail(req);
    if (run.owner_email !== email) return res.status(403).json({ error: "Forbidden" });
    res.json({ run });
  } catch (err: any) {
    res.status(500).json({ error: err?.message });
  }
});

// GET /api/chains/step-types — return all available step types with metadata
router.get("/chains/step-types", requireAuth, (_req, res) => {
  res.json({
    stepTypes: [
      { type: "ai-classify",  label: "AI Classify",  icon: "tag",        group: "AI",   description: "Classify input into categories using AI" },
      { type: "ai-draft",     label: "AI Draft",     icon: "pen",        group: "AI",   description: "Generate a draft reply or document" },
      { type: "ai-enrich",    label: "AI Enrich",    icon: "sparkles",   group: "AI",   description: "Extract fields and enrich data with AI" },
      { type: "ai-extract",   label: "AI Extract",   icon: "scissors",   group: "AI",   description: "Extract structured data from text" },
      { type: "ai-summarize", label: "AI Summarize", icon: "align-left",  group: "AI",   description: "Summarize input to a concise version" },
      { type: "ai-score",     label: "AI Score",     icon: "star",        group: "AI",   description: "Score input 0–100 on custom criteria" },
      { type: "ai-transform", label: "AI Transform", icon: "shuffle",     group: "AI",   description: "Transform data structure using AI" },
      { type: "filter",       label: "Filter",       icon: "filter",      group: "Data", description: "Keep only items matching a condition" },
      { type: "map",          label: "Map Fields",   icon: "columns",     group: "Data", description: "Pick specific fields from each item" },
      { type: "merge",        label: "Merge Data",   icon: "git-merge",   group: "Data", description: "Merge static data into each item" },
      { type: "condition",    label: "Condition",    icon: "git-branch",  group: "Logic","description": "Branch based on a field value" },
      { type: "passthrough",  label: "Pass Through", icon: "arrow-right", group: "Util", description: "Pass input unchanged to next step" },
    ],
  });
});

export default router;
