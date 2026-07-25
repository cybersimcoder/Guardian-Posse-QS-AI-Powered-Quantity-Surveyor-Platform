/**
 * SpiderClaw Model Shootout — Invention #9
 * Side-by-side benchmark of two local models on the same prompt.
 * Also owns the Prompt Vault (saved prompts library).
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";

const router = Router();

let tablesReady = false;
async function ready() {
  if (tablesReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sc_prompt_vault (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      prompt TEXT NOT NULL,
      model TEXT,
      domain_tag TEXT,
      win_count INTEGER DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  tablesReady = true;
}

async function callModel(
  baseUrl: string, apiKey: string, model: string, prompt: string
): Promise<{ content: string; ms: number; inputTokens: number; outputTokens: number; totalTokens: number }> {
  const start = Date.now();
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      max_tokens: 600,
    }),
    signal: AbortSignal.timeout(90_000),
  });
  const ms = Date.now() - start;
  if (!res.ok) throw new Error(`${model} responded ${res.status}: ${await res.text()}`);
  const data = await res.json() as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  };
  return {
    content: data.choices?.[0]?.message?.content ?? "",
    ms,
    inputTokens: data.usage?.prompt_tokens ?? 0,
    outputTokens: data.usage?.completion_tokens ?? 0,
    totalTokens: data.usage?.total_tokens ?? 0,
  };
}

// POST /api/spiderclaw/shootout/run
router.post("/shootout/run", async (req, res) => {
  try {
    const { prompt, modelA, modelB } = req.body as { prompt?: string; modelA?: string; modelB?: string };
    if (!prompt?.trim() || !modelA?.trim() || !modelB?.trim())
      return void res.status(400).json({ error: "prompt, modelA, modelB required" });

    const ep = resolveOpenAICompatEndpoint({ forceLocal: true });

    const [rA, rB] = await Promise.allSettled([
      callModel(ep.baseUrl, ep.apiKey, modelA, prompt),
      callModel(ep.baseUrl, ep.apiKey, modelB, prompt),
    ]);

    res.json({
      prompt,
      a: rA.status === "fulfilled"
        ? { model: modelA, ok: true, ...rA.value }
        : { model: modelA, ok: false, error: (rA as PromiseRejectedResult).reason?.message },
      b: rB.status === "fulfilled"
        ? { model: modelB, ok: true, ...rB.value }
        : { model: modelB, ok: false, error: (rB as PromiseRejectedResult).reason?.message },
    });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// GET /api/spiderclaw/shootout/models — list models installed in Ollama
router.get("/shootout/models", async (_req, res) => {
  try {
    const ep = resolveOpenAICompatEndpoint({ forceLocal: true });
    const ollamaBase = ep.baseUrl.replace(/\/v1\/?$/, "");
    const r = await fetch(`${ollamaBase}/api/tags`, { signal: AbortSignal.timeout(5_000) });
    if (!r.ok) return void res.json({ models: [] });
    const data = await r.json() as { models?: { name: string }[] };
    res.json({ models: (data.models ?? []).map(m => m.name) });
  } catch {
    res.json({ models: [] });
  }
});

// ── Prompt Vault ─────────────────────────────────────────────────────────────

router.get("/prompt-vault", async (_req, res) => {
  try {
    await ready();
    const { rows } = await pool.query(
      `SELECT * FROM sc_prompt_vault ORDER BY win_count DESC, created_at DESC`
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

router.post("/prompt-vault", async (req, res) => {
  try {
    await ready();
    const { title, prompt, model, domain_tag } = req.body as {
      title?: string; prompt?: string; model?: string; domain_tag?: string;
    };
    if (!title?.trim() || !prompt?.trim())
      return void res.status(400).json({ error: "title and prompt required" });
    const { rows: [row] } = await pool.query(
      `INSERT INTO sc_prompt_vault (title, prompt, model, domain_tag) VALUES ($1,$2,$3,$4) RETURNING *`,
      [title.trim(), prompt.trim(), model ?? null, domain_tag ?? null]
    );
    res.json(row);
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// PATCH — increment win count when user picks a winner
router.patch("/prompt-vault/:id/win", async (req, res) => {
  try {
    await ready();
    const { rows: [row] } = await pool.query(
      `UPDATE sc_prompt_vault SET win_count = win_count + 1 WHERE id = $1 RETURNING *`,
      [req.params.id]
    );
    res.json(row ?? { error: "not found" });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

router.delete("/prompt-vault/:id", async (req, res) => {
  try {
    await ready();
    await pool.query(`DELETE FROM sc_prompt_vault WHERE id = $1`, [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

export default router;
