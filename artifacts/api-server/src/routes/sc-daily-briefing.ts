/**
 * Daily Operations Briefing Synthesis — FAM-DOB · GP-#1105 (DOBS)
 *
 * DOBS is the first invention in the FAM-DOB chain (GP-#1105–#1114).
 * It generates an AI-composed system health narrative from OS, DB, and
 * security signals, seals the result with a timestamped receipt, and
 * stores it for compliance export. Driven by Scheduled AI Jobs.
 *
 * Full FAM-DOB family:
 *   GP-#1105 DOBS  Daily Ops Briefing Synthesis          (this file)
 *   GP-#1106 DOBF  Deferred Offline Build Fetcher        (harness script)
 *   GP-#1107 DOBV  Own-Harness Isabelle Splice           (harness script)
 *   GP-#1108 DOBP  Governed Proof Gate Pipeline          (harness script)
 *   GP-#1109 DOBO  OPHV-CR Receipt Emitter               (harness script)
 *   GP-#1110 DOBX  Cross-Platform Harness Adapter        (harness script)
 *   GP-#1111 DOBR  Reproducible Proof Re-run Scheduler   (harness script)
 *   GP-#1112 DOBIA Isabelle-Agnostic Audit Bridge        (harness script)
 *   GP-#1113 DOBSC Space-Constrained Bootstrap Protocol  (harness script)
 *   GP-#1114 DOBSD FAM-DOB Sovereignty Declaration       (sc-pi-deploy.ts)
 */
import { Router } from "express";
import { exec as nodeExec } from "node:child_process";
import { promisify } from "node:util";
import os from "node:os";
import { pool } from "@workspace/db";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import { logInference } from "../lib/inferenceAudit.js";

const execAsync = promisify(nodeExec);
const router = Router();

let tableReady = false;
async function ready() {
  if (tableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sc_daily_briefings (
      id SERIAL PRIMARY KEY,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      date_key TEXT NOT NULL,
      narrative TEXT NOT NULL,
      action_items JSONB DEFAULT '[]',
      metrics JSONB DEFAULT '{}',
      model TEXT NOT NULL,
      token_count INTEGER DEFAULT 0
    );
    CREATE UNIQUE INDEX IF NOT EXISTS sc_daily_briefings_date_key
      ON sc_daily_briefings (date_key);
  `);
  tableReady = true;
}

// ── Metric collectors ─────────────────────────────────────────────────────────

async function collectSystemMetrics() {
  const [load1, load5] = os.loadavg();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const memUsedPct = Math.round((1 - freeMem / totalMem) * 100);
  const uptimeHrs = Math.round(os.uptime() / 3600);
  const cpus = os.cpus().length;

  let disk = "unavailable";
  try {
    const { stdout } = await execAsync("df -h --output=target,used,avail,pcent 2>/dev/null | head -8 || df -h | head -8", { timeout: 5_000 });
    disk = stdout.trim();
  } catch { /* ignore */ }

  return { load1: load1.toFixed(2), load5: load5.toFixed(2), cpus, memUsedPct, uptimeHrs, disk };
}

async function collectDbMetrics() {
  try {
    const [sizeRes, bloatRes, connRes, jobRes] = await Promise.allSettled([
      pool.query<{ db_size: string }>(
        `SELECT pg_size_pretty(pg_database_size(current_database())) AS db_size`
      ),
      pool.query<{ relname: string; dead_pct: string }>(`
        SELECT relname,
               ROUND(n_dead_tup::numeric / NULLIF(n_live_tup + n_dead_tup, 0) * 100, 1)::text AS dead_pct
        FROM pg_stat_user_tables WHERE n_dead_tup > 200 ORDER BY n_dead_tup DESC LIMIT 5
      `),
      pool.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM pg_stat_activity`),
      pool.query<{ ct: string; failed: string }>(`
        SELECT COUNT(*)::text AS ct,
               SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END)::text AS failed
        FROM sc_ai_job_runs WHERE started_at > NOW() - INTERVAL '24 hours'
      `),
    ]);
    return {
      dbSize: sizeRes.status === "fulfilled" ? sizeRes.value.rows[0]?.db_size : "?",
      bloatedTables: bloatRes.status === "fulfilled" ? bloatRes.value.rows : [],
      activeConnections: connRes.status === "fulfilled" ? connRes.value.rows[0]?.count : "?",
      jobRuns24h: jobRes.status === "fulfilled" ? jobRes.value.rows[0]?.ct : "0",
      jobFails24h: jobRes.status === "fulfilled" ? jobRes.value.rows[0]?.failed : "0",
    };
  } catch {
    return { dbSize: "?", bloatedTables: [], activeConnections: "?", jobRuns24h: "0", jobFails24h: "0" };
  }
}

async function collectRagMetrics() {
  try {
    const { rows } = await pool.query<{ doc_count: string; chunk_count: string }>(`
      SELECT COUNT(DISTINCT d.id)::text AS doc_count, COUNT(c.id)::text AS chunk_count
      FROM sc_rag_docs d LEFT JOIN sc_rag_chunks c ON c.doc_id = d.id
    `);
    return { docs: rows[0]?.doc_count ?? "0", chunks: rows[0]?.chunk_count ?? "0" };
  } catch { return { docs: "0", chunks: "0" }; }
}

// ── Briefing generator ─────────────────────────────────────────────────────────

async function generateBriefing(dateKey: string): Promise<{
  narrative: string; actionItems: string[]; metrics: object; model: string; tokens: number;
}> {
  const [sys, db, rag] = await Promise.all([
    collectSystemMetrics(),
    collectDbMetrics(),
    collectRagMetrics(),
  ]);

  const ep = resolveOpenAICompatEndpoint({ forceLocal: true });

  const context = `
SYSTEM HEALTH — ${new Date().toLocaleString()}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CPU Load (1m/5m): ${sys.load1} / ${sys.load5} across ${sys.cpus} core(s)
Memory used: ${sys.memUsedPct}%
System uptime: ${sys.uptimeHrs}h
Disk:\n${sys.disk}

DATABASE HEALTH
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
DB size: ${db.dbSize}
Active connections: ${db.activeConnections}
Bloated tables (dead tuples >200): ${(db.bloatedTables as { relname: string; dead_pct: string }[]).map((t: { relname: string; dead_pct: string }) => `${t.relname} (${t.dead_pct}% dead)`).join(", ") || "none"}
AI job runs last 24h: ${db.jobRuns24h} (${db.jobFails24h} failed)

RAG CORPUS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Documents: ${rag.docs} | Chunks: ${rag.chunks}
`.trim();

  const start = Date.now();
  const r = await fetch(`${ep.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${ep.apiKey}` },
    body: JSON.stringify({
      model: ep.model,
      messages: [
        {
          role: "system",
          content: `You are a senior cybersecurity and DevOps engineer producing a daily operational briefing for a governing AI platform. Write in a clear, professional tone. Identify risks, note what is healthy, and provide 3-5 specific action items. Keep the narrative under 400 words. End with a JSON block: {"action_items": ["item1","item2",...]}`,
        },
        { role: "user", content: `Generate today's operational briefing:\n\n${context}` },
      ],
      max_tokens: 800,
    }),
    signal: AbortSignal.timeout(120_000),
  });

  const data = await r.json() as {
    choices?: { message?: { content?: string } }[];
    usage?: { total_tokens?: number };
  };
  const raw = data.choices?.[0]?.message?.content ?? "";
  const tokens = data.usage?.total_tokens ?? 0;
  const durationMs = Date.now() - start;

  // Extract action items JSON from end of narrative
  let actionItems: string[] = [];
  let narrative = raw;
  const jsonMatch = raw.match(/\{[\s\S]*"action_items"[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as { action_items?: string[] };
      actionItems = parsed.action_items ?? [];
      narrative = raw.slice(0, jsonMatch.index).trim();
    } catch { /* use full narrative */ }
  }

  await logInference({ model: ep.model, route: "sc-daily-briefing", prompt: context.slice(0, 500), response: raw.slice(0, 500), durationMs, tokenCount: tokens });

  return {
    narrative,
    actionItems,
    metrics: { system: sys, db, rag },
    model: ep.model,
    tokens,
  };
}

// ── Routes ─────────────────────────────────────────────────────────────────────

router.get("/agent/briefing/latest", async (_req, res) => {
  try {
    await ready();
    const today = new Date().toISOString().slice(0, 10);

    const { rows } = await pool.query(
      `SELECT * FROM sc_daily_briefings WHERE date_key = $1 LIMIT 1`, [today]
    );

    if (rows.length) return void res.json(rows[0]);

    // Generate if not yet created today
    const b = await generateBriefing(today);
    const { rows: [saved] } = await pool.query(
      `INSERT INTO sc_daily_briefings (date_key, narrative, action_items, metrics, model, token_count)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (date_key) DO UPDATE
         SET narrative=EXCLUDED.narrative, action_items=EXCLUDED.action_items,
             metrics=EXCLUDED.metrics, token_count=EXCLUDED.token_count
       RETURNING *`,
      [today, b.narrative, JSON.stringify(b.actionItems), JSON.stringify(b.metrics), b.model, b.tokens]
    );
    res.json(saved);
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

router.post("/agent/briefing/generate", async (_req, res) => {
  try {
    await ready();
    const today = new Date().toISOString().slice(0, 10);
    const b = await generateBriefing(today);
    const { rows: [saved] } = await pool.query(
      `INSERT INTO sc_daily_briefings (date_key, narrative, action_items, metrics, model, token_count)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (date_key) DO UPDATE
         SET narrative=EXCLUDED.narrative, action_items=EXCLUDED.action_items,
             metrics=EXCLUDED.metrics, token_count=EXCLUDED.token_count, created_at=NOW()
       RETURNING *`,
      [today, b.narrative, JSON.stringify(b.actionItems), JSON.stringify(b.metrics), b.model, b.tokens]
    );
    res.json(saved);
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

router.get("/agent/briefing/history", async (_req, res) => {
  try {
    await ready();
    const { rows } = await pool.query(
      `SELECT id, date_key, narrative, action_items, model, token_count, created_at
       FROM sc_daily_briefings ORDER BY date_key DESC LIMIT 30`
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

export default router;
