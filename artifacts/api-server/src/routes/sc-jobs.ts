/**
 * SpiderClaw Scheduled AI Jobs — Invention #8
 * Cron-style local AI task scheduler. Jobs run fully offline, results stored
 * with a content hash for lightweight tamper-evidence.
 */
import { Router } from "express";
import { createHash } from "node:crypto";
import { pool } from "@workspace/db";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import { requireAuth } from "../middleware/security.js";
import { requireSpiderclawLocalRuntime } from "../middleware/spiderclawLocalRuntime.js";

const router = Router();
router.use("/jobs", requireAuth, requireSpiderclawLocalRuntime);

// ── Schedule types ────────────────────────────────────────────────────────────
// interval_minutes: { minutes: number }
// daily:           { hour: number; minute: number }
// weekly:          { weekday: 0-6; hour: number; minute: number }

export function nextRunAt(scheduleType: string, config: Record<string, number>): Date {
  const now = new Date();
  if (scheduleType === "interval_minutes") {
    return new Date(now.getTime() + (config.minutes ?? 60) * 60_000);
  }
  if (scheduleType === "daily") {
    const next = new Date(now);
    next.setHours(config.hour ?? 9, config.minute ?? 0, 0, 0);
    if (next <= now) next.setDate(next.getDate() + 1);
    return next;
  }
  if (scheduleType === "weekly") {
    const next = new Date(now);
    next.setHours(config.hour ?? 9, config.minute ?? 0, 0, 0);
    const diff = (((config.weekday ?? 1) - now.getDay()) + 7) % 7;
    next.setDate(next.getDate() + diff);
    if (diff === 0 && next <= now) next.setDate(next.getDate() + 7);
    return next;
  }
  return new Date(now.getTime() + 3_600_000);
}

let tablesReady = false;
async function ready() {
  if (tablesReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sc_ai_jobs (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      schedule_type TEXT NOT NULL,
      schedule_config JSONB NOT NULL DEFAULT '{}',
      prompt TEXT NOT NULL,
      model TEXT,
      enabled BOOLEAN DEFAULT TRUE,
      last_run_at TIMESTAMPTZ,
      next_run_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS sc_ai_job_runs (
      id SERIAL PRIMARY KEY,
      job_id INTEGER REFERENCES sc_ai_jobs(id) ON DELETE CASCADE,
      started_at TIMESTAMPTZ DEFAULT NOW(),
      completed_at TIMESTAMPTZ,
      output TEXT,
      output_hash TEXT,
      status TEXT NOT NULL DEFAULT 'running',
      token_count INTEGER DEFAULT 0
    );
  `);
  tablesReady = true;
}

async function executeJob(jobId: number, prompt: string, model: string | null) {
  const ep = resolveOpenAICompatEndpoint({ forceLocal: true });
  const useModel = model ?? ep.model;

  const { rows: [run] } = await pool.query<{ id: number }>(
    `INSERT INTO sc_ai_job_runs (job_id, status) VALUES ($1, 'running') RETURNING id`,
    [jobId]
  );

  try {
    const res = await fetch(`${ep.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ep.apiKey}` },
      body: JSON.stringify({
        model: useModel,
        messages: [{ role: "user", content: prompt }],
        max_tokens: 1200,
      }),
      signal: AbortSignal.timeout(120_000),
    });

    const data = await res.json() as {
      choices?: { message?: { content?: string } }[];
      usage?: { total_tokens?: number };
    };
    if (!res.ok) throw new Error(`local_model_http_${res.status}`);
    const output = data.choices?.[0]?.message?.content ?? "";
    if (!output.trim()) throw new Error("local_model_empty_output");
    const outputHash = createHash("sha256").update(output).digest("hex");
    const tokens = data.usage?.total_tokens ?? 0;

    await pool.query(
      `UPDATE sc_ai_job_runs SET completed_at=NOW(), output=$1, output_hash=$2, status='completed', token_count=$3 WHERE id=$4`,
      [output, outputHash, tokens, run.id]
    );
    await pool.query(
      `UPDATE sc_ai_jobs SET last_run_at=NOW() WHERE id=$1`,
      [jobId]
    );
  } catch (e) {
    await pool.query(
      `UPDATE sc_ai_job_runs SET completed_at=NOW(), output=$1, status='failed' WHERE id=$2`,
      [(e as Error).message, run.id]
    );
  }
}

// ── Scheduler loop ─────────────────────────────────────────────────────────────
import { applicationLifecycle, backgroundInterval } from "../lib/applicationLifecycle.js";
let schedulerStarted = false;
function startScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;
  backgroundInterval(async () => {
    const executions: Promise<unknown>[] = [];
    try {
      await ready();
      const { rows: due } = await pool.query<{
        id: number; prompt: string; model: string | null;
        schedule_type: string; schedule_config: Record<string, number>;
      }>(
        `SELECT id, prompt, model, schedule_type, schedule_config FROM sc_ai_jobs
         WHERE enabled = TRUE AND next_run_at IS NOT NULL AND next_run_at <= NOW()`
      );
      for (const job of due) {
        if (applicationLifecycle.draining) break;
        const nxt = nextRunAt(job.schedule_type, job.schedule_config);
        const claimed = await pool.query(
          `UPDATE sc_ai_jobs SET next_run_at=$1 WHERE id=$2 AND enabled=TRUE AND next_run_at <= NOW() RETURNING id`,
          [nxt, job.id]);
        if (!claimed.rowCount) continue;
        executions.push(executeJob(job.id, job.prompt, job.model).catch(console.error));
      }
    } catch (e) {
      console.error("[sc-jobs scheduler]", (e as Error).message);
    } finally {
      // Preserve concurrent execution, but never let a claimed job outlive
      // its admitted scheduler tick or a later query failure.
      await Promise.allSettled(executions);
    }
  }, 60_000);
}

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/jobs", async (_req, res) => {
  try {
    await ready();
    const { rows } = await pool.query(
      `SELECT j.*, (SELECT COUNT(*)::int FROM sc_ai_job_runs r WHERE r.job_id = j.id) AS run_count
       FROM sc_ai_jobs j ORDER BY j.created_at DESC`
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

router.post("/jobs", async (req, res) => {
  try {
    await ready();
    const { name, schedule_type, schedule_config, prompt, model } = req.body as {
      name?: string; schedule_type?: string; schedule_config?: Record<string, number>;
      prompt?: string; model?: string;
    };
    if (typeof name !== "string" || !name.trim() || name.length > 160 ||
        typeof prompt !== "string" || !prompt.trim() || prompt.length > 16000 ||
        typeof schedule_type !== "string" ||
        (model !== undefined && model !== null && (typeof model !== "string" || model.length > 400)))
      return void res.status(400).json({ error: "name, schedule_type, prompt required" });

    const cfg = schedule_config ?? {};
    if (!["interval_minutes", "daily", "weekly"].includes(schedule_type) ||
        (schedule_type === "interval_minutes" && (!Number.isInteger(cfg.minutes) || cfg.minutes < 5 || cfg.minutes > 10080)) ||
        (schedule_type !== "interval_minutes" && (!Number.isInteger(cfg.hour) || cfg.hour < 0 || cfg.hour > 23 ||
          !Number.isInteger(cfg.minute) || cfg.minute < 0 || cfg.minute > 59)) ||
        (schedule_type === "weekly" && (!Number.isInteger(cfg.weekday) || cfg.weekday < 0 || cfg.weekday > 6))) {
      return void res.status(400).json({ error: "invalid_job_schedule" });
    }
    const nxt = nextRunAt(schedule_type, cfg);
    const { rows: [row] } = await pool.query(
      `INSERT INTO sc_ai_jobs (name, schedule_type, schedule_config, prompt, model, next_run_at, enabled)
       VALUES ($1,$2,$3,$4,$5,$6,FALSE) RETURNING *`,
      [name.trim(), schedule_type, JSON.stringify(cfg), prompt.trim(), model ?? null, nxt]
    );
    res.json(row);
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

router.patch("/jobs/:id", async (req, res) => {
  try {
    await ready();
    const { enabled } = req.body as { enabled?: boolean };
    if (typeof enabled !== "boolean") return void res.status(400).json({ error: "enabled_boolean_required" });
    const { rows: [row] } = await pool.query(
      `UPDATE sc_ai_jobs SET enabled=$1 WHERE id=$2 RETURNING *`,
      [enabled, req.params.id]
    );
    if (!row) return void res.status(404).json({ error: "job_not_found" });
    res.json(row);
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

router.delete("/jobs/:id", async (req, res) => {
  try {
    await ready();
    await pool.query(`DELETE FROM sc_ai_jobs WHERE id=$1`, [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

router.post("/jobs/:id/run-now", async (req, res) => {
  try {
    await ready();
    const { rows: [job] } = await pool.query<{ id: number; prompt: string; model: string | null }>(
      `SELECT id, prompt, model FROM sc_ai_jobs WHERE id=$1`, [req.params.id]
    );
    if (!job) return void res.status(404).json({ error: "job not found" });
    res.json({ ok: true, message: "Job triggered — check run history." });
    executeJob(job.id, job.prompt, job.model).catch(console.error);
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

router.get("/jobs/:id/runs", async (req, res) => {
  try {
    await ready();
    const { rows } = await pool.query(
      `SELECT * FROM sc_ai_job_runs WHERE job_id=$1 ORDER BY started_at DESC LIMIT 50`,
      [req.params.id]
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// Native supervisor restart restores the scheduler without a browser visit.
// Cloud startup cannot activate local-model work.
if (process.env.SPIDERCLAW_LOCAL_COMMANDS === "1") startScheduler();

export default router;
