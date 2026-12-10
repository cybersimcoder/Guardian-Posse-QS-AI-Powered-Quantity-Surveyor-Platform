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
import { createHash } from "node:crypto";
import { pool } from "@workspace/db";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import { logInference } from "../lib/inferenceAudit.js";
import { ensureSpiderclawSchema } from "../lib/spiderclawSchema.js";
import { spiderclawInferenceActor } from "../lib/spiderclawIdentity.js";
import { authorizeSpiderclawInference, InferencePolicyError } from "../lib/spiderclawInferencePolicy.js";
import { requireAuth } from "../middleware/security.js";

const execAsync = promisify(nodeExec);
const router = Router();
router.use("/agent/briefing", requireAuth, (_req, res, next) => {
  if (process.env.SPIDERCLAW_LOCAL_COMMANDS !== "1")
    return void res.status(503).json({ error: "Open the activated local Hub for briefing operations." });
  next();
});

async function ready() {
  await ensureSpiderclawSchema("daily-briefing-v2", `
    CREATE TABLE IF NOT EXISTS sc_daily_briefings (
      id SERIAL PRIMARY KEY,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      date_key TEXT NOT NULL,
      narrative TEXT NOT NULL,
      action_items JSONB DEFAULT '[]',
      metrics JSONB DEFAULT '{}',
      model TEXT NOT NULL,
      token_count INTEGER DEFAULT 0,
      output_hash TEXT,
      receipt_tag TEXT
    );
    ALTER TABLE sc_daily_briefings ADD COLUMN IF NOT EXISTS output_hash TEXT;
    ALTER TABLE sc_daily_briefings ADD COLUMN IF NOT EXISTS receipt_tag TEXT;
    CREATE UNIQUE INDEX IF NOT EXISTS sc_daily_briefings_date_key
      ON sc_daily_briefings (date_key);
    CREATE TABLE IF NOT EXISTS sc_daily_briefing_runs (
      id BIGSERIAL PRIMARY KEY, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      actor TEXT NOT NULL, date_key TEXT NOT NULL, result JSONB NOT NULL
    );
  `);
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

async function generateBriefing(dateKey: string, actor: string): Promise<{
  narrative: string; actionItems: string[]; metrics: object; model: string; tokens: number;
  inferenceInput?: string; inferenceOutput?: string; durationMs?: number;
  authorizationRequestId?: string;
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

  const deterministicFallback = () => {
    const actionItems: string[] = [];
    const failedJobs = Number(db.jobFails24h);
    if (sys.memUsedPct >= 85) actionItems.push(`Review memory pressure; measured utilization is ${sys.memUsedPct}%.`);
    if (failedJobs > 0) actionItems.push(`Review ${failedJobs} failed scheduled job run(s) from the last 24 hours.`);
    if ((db.bloatedTables as unknown[]).length > 0) actionItems.push("Review the reported database table bloat before scheduling maintenance.");
    if (Number(rag.docs) === 0) actionItems.push("Load an approved local RAG corpus before relying on document-grounded agent answers.");
    if (actionItems.length === 0) actionItems.push("No threshold breach was detected; continue routine monitoring and review this brief.");

    return {
      narrative: [
        `Local deterministic operations brief for ${dateKey}.`,
        `The Hub reports ${sys.cpus} CPU core(s), load ${sys.load1}/${sys.load5}, ${sys.memUsedPct}% memory use, and ${sys.uptimeHrs} hours of uptime.`,
        `The local database reports size ${db.dbSize}, ${db.activeConnections} active connection(s), and ${db.jobRuns24h} scheduled job run(s) in the last 24 hours with ${db.jobFails24h} failure(s).`,
        `The approved local RAG corpus contains ${rag.docs} document(s) and ${rag.chunks} chunk(s).`,
        "Ollama was unavailable, so this receipt contains metrics-based synthesis only and no model-generated conclusions.",
      ].join("\n\n"),
      actionItems,
      metrics: { system: sys, db, rag, generationMode: "deterministic-local-fallback" },
      model: "deterministic-local-health-v1",
      tokens: 0,
      inferenceInput: JSON.stringify({ context, mode: "deterministic-local-health-v1" }),
    };
  };

  const start = Date.now();
  let inferenceInput = "";
  let authorizationRequestId: string;
  let r: Response;
  inferenceInput = JSON.stringify({
        model: ep.model,
        messages: [
          {
            role: "system",
            content: `You are a senior cybersecurity and DevOps engineer producing a daily operational briefing for a governing AI platform. Write in a clear, professional tone. Identify risks, note what is healthy, and provide 3-5 specific action items. Keep the narrative under 400 words. End with a JSON block: {"action_items": ["item1","item2",...]}`,
          },
          { role: "user", content: `Generate today's operational briefing:\n\n${context}` },
        ],
        max_tokens: 800,
      });
  authorizationRequestId = await authorizeSpiderclawInference({
    actor, route: "sc-daily-briefing", requestBody: inferenceInput,
    provider: ep.isLocal ? "local" : "configured-hosted",
  });
  try {
    r = await fetch(`${ep.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ep.apiKey}` },
      body: inferenceInput,
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    await logInference({ userLabel: actor, model: ep.model, route: "sc-daily-briefing",
      prompt: inferenceInput, response: "MODEL_REQUEST_FAILED", sourceKind: "model",
      outcome: "failed", durationMs: Date.now() - start, authorizationRequestId });
    return deterministicFallback();
  }

  const data = await r.json().catch(() => null) as {
    error?: { message?: string } | string;
    choices?: { message?: { content?: string } }[];
    usage?: { total_tokens?: number };
  } | null;
  const raw = data?.choices?.[0]?.message?.content;
  if (!r.ok || typeof raw !== "string" || !raw.trim()) {
    await logInference({ userLabel: actor, model: ep.model, route: "sc-daily-briefing",
      prompt: inferenceInput, response: "MODEL_REQUEST_FAILED", sourceKind: "model",
      outcome: "failed", durationMs: Date.now() - start, authorizationRequestId });
    return deterministicFallback();
  }
  const tokens = data?.usage?.total_tokens ?? 0;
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

  return {
    narrative,
    actionItems,
    metrics: { system: sys, db, rag },
    model: ep.model,
    tokens,
    inferenceInput,
    inferenceOutput: raw,
    durationMs,
    authorizationRequestId,
  };
}

// ── Routes ─────────────────────────────────────────────────────────────────────

router.get("/agent/briefing/latest", async (req, res) => {
  try {
    await ready();
    const today = new Date().toISOString().slice(0, 10);

    const actor = spiderclawInferenceActor(req);
    if (!actor) return void res.status(401).json({ error: "Verified local operator required" });
    const { rows } = await pool.query(
      `SELECT id,created_at,result FROM sc_daily_briefing_runs WHERE date_key=$1 AND actor=$2 ORDER BY id DESC LIMIT 1`, [today, actor]
    );

    if (rows.length) return void res.json({ ...rows[0].result, id: `run-${rows[0].id}`, created_at: rows[0].created_at });
    res.status(204).end();
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

router.post("/agent/briefing/generate", async (req, res) => {
  try {
    await ready();
    const today = new Date().toISOString().slice(0, 10);
    const actor = spiderclawInferenceActor(req);
    if (!actor) return void res.status(401).json({ error: "Verified local operator required" });
    const b = await generateBriefing(today, actor);
    const inferenceAudit = await logInference({
      userLabel: actor, model: b.model, route: "sc-daily-briefing",
      prompt: "inferenceInput" in b && typeof b.inferenceInput === "string" ? b.inferenceInput : `Daily metrics briefing ${today}`,
      response: "inferenceOutput" in b && typeof b.inferenceOutput === "string" ? b.inferenceOutput : b.narrative,
      durationMs: "durationMs" in b && typeof b.durationMs === "number" ? b.durationMs : 0, tokenCount: b.tokens,
      sourceKind: b.model === "deterministic-local-health-v1" ? "deterministic" : "model",
      authorizationRequestId: b.authorizationRequestId,
    });
    if (inferenceAudit.status !== "RECORDED") return void res.status(503).json({
      error: "Briefing audit could not be retained. No governed briefing is released.", inferenceAudit,
    });
    const outputHash = createHash("sha256")
      .update(JSON.stringify({ dateKey: today, narrative: b.narrative, actionItems: b.actionItems, metrics: b.metrics, model: b.model }))
      .digest("hex");
    const receiptTag = `DOBS-CR-${today}-${outputHash.slice(0, 16)}`;
    const result = {
      date_key: today, narrative: b.narrative, action_items: b.actionItems,
      metrics: b.metrics, model: b.model, token_count: b.tokens,
      output_hash: outputHash, receipt_tag: receiptTag, inferenceAudit,
      created_at: new Date().toISOString(),
    };
    // Never overwrite prior runs or silently adopt the legacy unscoped table.
    const { rows: [saved] } = await pool.query(
      "INSERT INTO sc_daily_briefing_runs (actor,date_key,result) VALUES ($1,$2,$3) RETURNING id,created_at",
      [actor, today, JSON.stringify(result)]);
    if (!saved) throw new Error("Briefing retention unconfirmed");
    res.json({ ...result, id: `run-${saved.id}`, created_at: saved.created_at });
  } catch (e) {
    res.status(e instanceof InferencePolicyError ? e.status : 500).json({ error: (e as Error).message });
  }
});

router.get("/agent/briefing/history", async (req, res) => {
  try {
    await ready();
    const actor = spiderclawInferenceActor(req);
    if (!actor) return void res.status(401).json({ error: "Verified local operator required" });
    if (req.query.scope === "legacy") {
      if (!actor.startsWith("hub-owner:"))
        return void res.status(403).json({ error: "The pinned installation owner must review unattributed legacy briefing history." });
      const { rows } = await pool.query(
        "SELECT * FROM sc_daily_briefings ORDER BY created_at DESC LIMIT 30");
      return void res.json(rows.map(row => ({ ...row, id: `legacy-${row.id}`, legacyUnattributed: true })));
    }
    const { rows } = await pool.query(
      `SELECT id,created_at,result FROM sc_daily_briefing_runs WHERE actor=$1 ORDER BY id DESC LIMIT 30`, [actor]
    );
    res.json(rows.map(row => ({ ...row.result, id: `run-${row.id}`, created_at: row.created_at })));
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

export default router;
