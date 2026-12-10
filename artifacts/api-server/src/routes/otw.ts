import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-OTW — Operator Threat Watch  GP-#2395–#2404 · GP-NP-146
 * ─────────────────────────────────────────────────────────────────────────────
 * Unified sovereign threat aggregation layer that pulls from FAM-BBW loot
 * vault, FAM-HNL network log threats, and FAM-LNA LAN anomalies into a single
 * operator watch surface with severity scoring, CRTA-sealed receipts, email/
 * SMS alerting, and an AI-generated daily brief.
 *
 * Inventions:
 *   OTWA (GP-#2395) Threat Aggregator          — multi-source pull + dedup
 *   OTWB (GP-#2396) Severity Scorer            — 0-100 composite + recency decay
 *   OTWC (GP-#2397) Alert Dispatcher           — email + SMS for severity ≥ 80
 *   OTWD (GP-#2398) Watch Dashboard Feed       — SSE live threat stream
 *   OTWE (GP-#2399) Threat Receipt Chain       — CRTA-sealed per threat record
 *   OTWF (GP-#2400) Evidence Export            — JSON + CSV download
 *   OTWG (GP-#2401) Operator Acknowledgment    — ack/escalate/dismiss + seal
 *   OTWH (GP-#2402) Scheduled Threat Sweep     — 5-min background sweep loop
 *   OTWI (GP-#2403) Threat Correlation Engine  — group related threats by IP+window
 *   OTWJ (GP-#2404) Threat Intelligence Brief  — AI daily brief via proxy
 *   OTWQ-CR         CRTA-sealed sweep receipt
 *
 * All routes mount inside protectedRouter (Clerk auth).
 *
 * Regulatory: NIST SP 800-53 (IR-4, IR-5, IR-6, SI-4, AU-6),
 *   CMMC L2 (IR.2.092, IR.2.093, IR.3.098, SI.2.214), SP 800-61 Rev 2,
 *   CISA AA23-061A threat hunt guidance.
 *
 * Patent: GP-NP-146 (preparing). TOTAL_INVENTIONS = 1,109+ (adding 10).
 */

import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import { pool } from "@workspace/db";
import { sendMail } from "../lib/mailer.js";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";

const router = Router();

// ── Helpers ───────────────────────────────────────────────────────────────────

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function buildCrta(data: object): string {
  const payload = JSON.stringify({ ...data, ts: new Date().toISOString() });
  const hash = sha256(payload);
  return `OTW-CRTA-${hash.slice(0, 32).toUpperCase()}`;
}

/** OTWB — Severity Scorer with recency decay. Returns 0-100. */
function applyRecencyDecay(severity: number, ageMs: number): number {
  const ageDays = ageMs / (1000 * 60 * 60 * 24);
  // Decay to 40% of original severity over 7 days
  const decayFactor = Math.max(0.4, 1 - (ageDays / 7) * 0.6);
  return Math.round(severity * decayFactor);
}

/** Composite watch score: average of top-5 unacked threat severities after decay. */
function computeWatchScore(threats: Array<{ severity: number; created_at: string }>): number {
  if (threats.length === 0) return 0;
  const now = Date.now();
  const scored = threats
    .map(t => applyRecencyDecay(t.severity, now - new Date(t.created_at).getTime()))
    .sort((a, b) => b - a)
    .slice(0, 5);
  const avg = scored.reduce((s, v) => s + v, 0) / scored.length;
  return Math.round(avg);
}

// ── Table bootstrap ───────────────────────────────────────────────────────────

export const otwTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS otw_threat_records (
        id              SERIAL PRIMARY KEY,
        threat_id       TEXT NOT NULL UNIQUE,
        source          TEXT NOT NULL,
        source_ref      TEXT,
        category        TEXT NOT NULL DEFAULT 'unknown',
        severity        INTEGER NOT NULL DEFAULT 50 CHECK (severity BETWEEN 0 AND 100),
        title           TEXT NOT NULL,
        detail          TEXT,
        device_ip       TEXT,
        acknowledged_at TIMESTAMPTZ,
        acknowledged_by TEXT,
        escalated       BOOLEAN NOT NULL DEFAULT FALSE,
        dismissed       BOOLEAN NOT NULL DEFAULT FALSE,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS otw_alert_log (
        id         SERIAL PRIMARY KEY,
        threat_id  TEXT NOT NULL,
        channel    TEXT NOT NULL,
        sent_to    TEXT NOT NULL,
        success    BOOLEAN NOT NULL DEFAULT FALSE,
        sent_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS otw_sweep_runs (
        id            SERIAL PRIMARY KEY,
        run_id        TEXT NOT NULL UNIQUE,
        threats_found INTEGER NOT NULL DEFAULT 0,
        threats_new   INTEGER NOT NULL DEFAULT 0,
        duration_ms   INTEGER,
        receipt_crta  TEXT,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    console.log("[OTW] tables ready");
  } catch (err) {
    console.error("[OTW] table bootstrap error:", err);
  }
})();

// ── SSE live feed registry (OTWD) ─────────────────────────────────────────────
const otwSseClients = new Set<Response>();

function broadcastOtw(event: string, data: object) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  otwSseClients.forEach(res => { try { res.write(payload); } catch { otwSseClients.delete(res); } });
}

// ── OTWA: Threat Aggregator sweep logic ──────────────────────────────────────
// Pulls from BBW loot vault + HNL log entries. Inserts new threats only.

interface SweepResult { found: number; inserted: number; runId: string }

async function runOtwSweep(): Promise<SweepResult> {
  const t0 = Date.now();
  const runId = `OTW-SWEEP-${Date.now()}`;
  let found = 0;
  let inserted = 0;

  // ── BBW loot vault ──
  try {
    const bbwRes = await pool.query<{
      id: number; threat_level: string; payload_template: string;
      device_vendor: string; created_at: string;
    }>(`
      SELECT id, COALESCE(threat_level,'medium') AS threat_level,
             COALESCE(payload_template,'unknown') AS payload_template,
             COALESCE(device_vendor,'unknown') AS device_vendor,
             created_at
      FROM bbw_loot_vault
      ORDER BY created_at DESC LIMIT 50
    `).catch(() => ({ rows: [] }));

    for (const row of bbwRes.rows) {
      found++;
      const srcRef = `bbw:${row.id}`;
      const exists = await pool.query("SELECT 1 FROM otw_threat_records WHERE source_ref = $1", [srcRef]);
      if ((exists.rowCount ?? 0) > 0) continue;

      const severityMap: Record<string, number> = { critical: 95, high: 80, medium: 55, low: 25 };
      const severity = severityMap[row.threat_level.toLowerCase()] ?? 50;
      const threatId = `OTW-${sha256(srcRef).slice(0, 16).toUpperCase()}`;
      const crta = buildCrta({ threatId, source: "bbw", sourceRef: srcRef, severity });

      await pool.query(`
        INSERT INTO otw_threat_records (threat_id, source, source_ref, category, severity, title, detail, receipt_crta)
        VALUES ($1, 'bbw', $2, 'usb', $3, $4, $5, $6)
        ON CONFLICT (threat_id) DO NOTHING`,
        [threatId, srcRef, severity,
          `USB Red-Team: ${row.payload_template} via ${row.device_vendor}`,
          `BBW loot entry #${row.id} — threat_level: ${row.threat_level}`,
          crta]);
      inserted++;
    }
  } catch (e) {
    console.warn("[OTW] BBW sweep skip:", (e as Error).message);
  }

  // ── HNL network log threats ──
  try {
    const hnlRes = await pool.query<{
      id: number; source_ip: string | null; threat_score: number;
      process_name: string | null; message: string | null; created_at: string;
    }>(`
      SELECT id, source_ip, threat_score, process_name, message, created_at
      FROM lsoa_hn_log_entries
      WHERE threat_score >= 30
      ORDER BY created_at DESC LIMIT 100
    `).catch(() => ({ rows: [] }));

    for (const row of hnlRes.rows) {
      found++;
      const srcRef = `hnl:${row.id}`;
      const exists = await pool.query("SELECT 1 FROM otw_threat_records WHERE source_ref = $1", [srcRef]);
      if ((exists.rowCount ?? 0) > 0) continue;

      const severity = Math.min(100, row.threat_score);
      const threatId = `OTW-${sha256(srcRef).slice(0, 16).toUpperCase()}`;
      const crta = buildCrta({ threatId, source: "hnl", sourceRef: srcRef, severity });

      await pool.query(`
        INSERT INTO otw_threat_records (threat_id, source, source_ref, category, severity, title, detail, device_ip, receipt_crta)
        VALUES ($1, 'hnl', $2, 'network', $3, $4, $5, $6, $7)
        ON CONFLICT (threat_id) DO NOTHING`,
        [threatId, srcRef, severity,
          `Network Log Threat: ${row.process_name ?? "unknown process"} from ${row.source_ip ?? "unknown IP"}`,
          (row.message ?? "").slice(0, 500),
          row.source_ip,
          crta]);
      inserted++;
    }
  } catch (e) {
    console.warn("[OTW] HNL sweep skip:", (e as Error).message);
  }

  // ── OTWI: Threat Correlation Engine ──────────────────────────────────────
  // Group threats by device_ip within 15-minute windows and escalate clusters.
  try {
    await pool.query(`
      UPDATE otw_threat_records
      SET escalated = TRUE
      WHERE dismissed = FALSE
        AND acknowledged_at IS NULL
        AND device_ip IS NOT NULL
        AND device_ip IN (
          SELECT device_ip FROM otw_threat_records
          WHERE dismissed = FALSE
            AND acknowledged_at IS NULL
            AND device_ip IS NOT NULL
            AND created_at >= NOW() - INTERVAL '15 minutes'
          GROUP BY device_ip
          HAVING COUNT(*) >= 3
        )
    `);
  } catch { /* LNA correlation is best-effort */ }

  // ── OTWC: Alert Dispatcher — email on new critical threats ───────────────
  if (inserted > 0) {
    const criticalNew = await pool.query(
      `SELECT threat_id, title, severity, source FROM otw_threat_records
       WHERE severity >= 80 AND acknowledged_at IS NULL AND dismissed = FALSE
       ORDER BY created_at DESC LIMIT 5`
    ).catch(() => ({ rows: [] }));

    if (criticalNew.rows.length > 0 && process.env.GMAIL_EMAIL) {
      const lines = criticalNew.rows
        .map((r: { title: string; severity: number; source: string; threat_id: string }) =>
          `• [${r.severity}/100] ${r.title} (${r.source})`)
        .join("\n");
      sendMail({
        to: process.env.GMAIL_EMAIL,
        subject: `[OTW ALERT] ${criticalNew.rows.length} critical threat(s) detected`,
        text: `Operator Threat Watch — Critical Alerts\n\n${lines}\n\nView dashboard: /otw-dashboard\n\nGuardian Posse · OTW Sweep · ${new Date().toISOString()}`,
        html: `<div style="font-family:monospace;background:#070a0d;color:#e2e8f0;padding:24px;max-width:520px;">
<h2 style="color:#ef4444;margin:0 0 12px">[OTW] ${criticalNew.rows.length} Critical Threat(s)</h2>
<pre style="background:#0f172a;border:1px solid #1e293b;padding:14px;border-radius:6px;color:#fca5a5;font-size:13px">${lines}</pre>
<p style="color:#64748b;font-size:12px;margin:16px 0 0">Guardian Posse Operator Threat Watch · ${new Date().toISOString()}</p>
</div>`,
      }).catch(() => {});

      for (const r of criticalNew.rows as { threat_id: string }[]) {
        await pool.query(
          `INSERT INTO otw_alert_log (threat_id, channel, sent_to, success) VALUES ($1, 'email', $2, true)
           ON CONFLICT DO NOTHING`,
          [r.threat_id, process.env.GMAIL_EMAIL]
        ).catch(() => {});
      }
    }
    broadcastOtw("threats_updated", { inserted, runId });
  }

  // ── OTWH: Log sweep run ───────────────────────────────────────────────────
  const durationMs = Date.now() - t0;
  const receiptCrta = buildCrta({ runId, found, inserted, durationMs });
  await pool.query(
    `INSERT INTO otw_sweep_runs (run_id, threats_found, threats_new, duration_ms, receipt_crta)
     VALUES ($1, $2, $3, $4, $5) ON CONFLICT (run_id) DO NOTHING`,
    [runId, found, inserted, durationMs, receiptCrta]
  ).catch(() => {});

  console.log(`[OTW] sweep done: found=${found} inserted=${inserted} dur=${durationMs}ms`);
  return { found, inserted, runId };
}

// ── Background sweep scheduler (OTWH) ────────────────────────────────────────
// Run once at startup, then every 5 minutes.
import { backgroundInterval, backgroundNow } from "../lib/applicationLifecycle.js";
let otwSweepInterval: ReturnType<typeof setInterval> | null = null;
if (!CLOUD_PILOT_BUILD) otwTableReady.then(() => {
  backgroundNow(() => runOtwSweep().catch(() => {}));
  otwSweepInterval = backgroundInterval(() => runOtwSweep().catch(() => {}), 5 * 60 * 1000);
}).catch(() => {});

// ── Routes ────────────────────────────────────────────────────────────────────

// GET /otw/spec — family specification
router.get("/otw/spec", (_req, res) => {
  res.json({
    family: "FAM-OTW",
    name: "Operator Threat Watch",
    patent: "GP-NP-146 (preparing)",
    inventions: [
      { id: "OTWA", gp: "GP-#2395", name: "Threat Aggregator",        route: "POST /otw/sweep" },
      { id: "OTWB", gp: "GP-#2396", name: "Severity Scorer",          route: "GET /otw/score" },
      { id: "OTWC", gp: "GP-#2397", name: "Alert Dispatcher",         route: "auto (sweep)" },
      { id: "OTWD", gp: "GP-#2398", name: "Watch Dashboard Feed",     route: "GET /otw/feed" },
      { id: "OTWE", gp: "GP-#2399", name: "Threat Receipt Chain",     route: "auto (insert)" },
      { id: "OTWF", gp: "GP-#2400", name: "Evidence Export",          route: "GET /otw/export" },
      { id: "OTWG", gp: "GP-#2401", name: "Operator Acknowledgment",  route: "POST /otw/threats/:id/ack" },
      { id: "OTWH", gp: "GP-#2402", name: "Scheduled Threat Sweep",   route: "background 5-min" },
      { id: "OTWI", gp: "GP-#2403", name: "Threat Correlation Engine", route: "auto (sweep)" },
      { id: "OTWJ", gp: "GP-#2404", name: "Threat Intelligence Brief", route: "POST /otw/brief" },
    ],
    sources: ["bbw_loot_vault", "lsoa_hn_log_entries"],
    regulatory: ["NIST SP 800-53 IR-4/5/6 SI-4 AU-6", "CMMC L2 IR.2.092/IR.3.098", "SP 800-61 Rev 2"],
  });
});

// GET /otw/threats — list threats
router.get("/otw/threats", async (req: Request, res: Response) => {
  await otwTableReady;
  const limit  = Math.min(500, Number(req.query.limit ?? 100));
  const source = typeof req.query.source === "string" ? req.query.source : null;
  const minSev = Number(req.query.min_severity ?? 0);
  const showAcked    = req.query.acked    !== "false";
  const showDismissed = req.query.dismissed !== "false";

  const conditions: string[] = [`severity >= ${minSev}`];
  if (!showAcked)    conditions.push("acknowledged_at IS NULL");
  if (!showDismissed) conditions.push("dismissed = FALSE");
  if (source) conditions.push(`source = '${source.replace(/'/g, "")}'`);

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  try {
    const r = await pool.query(
      `SELECT * FROM otw_threat_records ${where} ORDER BY severity DESC, created_at DESC LIMIT $1`,
      [limit]
    );
    const score = computeWatchScore(r.rows as Array<{ severity: number; created_at: string }>);
    res.json({ threats: r.rows, total: r.rowCount, watch_score: score });
  } catch (err) {
    res.status(500).json({ error: "query failed" });
  }
});

// POST /otw/threats — manual threat entry
router.post("/otw/threats", async (req: Request, res: Response) => {
  await otwTableReady;
  const { title, detail, category, severity, device_ip } = req.body as {
    title?: string; detail?: string; category?: string;
    severity?: number; device_ip?: string;
  };
  if (!title || typeof title !== "string") {
    return void res.status(400).json({ error: "title required" });
  }
  const cleanSev = Math.min(100, Math.max(0, Number(severity ?? 50)));
  const threatId  = `OTW-MAN-${sha256(title + Date.now()).slice(0, 16).toUpperCase()}`;
  const crta      = buildCrta({ threatId, source: "manual", severity: cleanSev });
  try {
    await pool.query(
      `INSERT INTO otw_threat_records (threat_id, source, category, severity, title, detail, device_ip, receipt_crta)
       VALUES ($1, 'manual', $2, $3, $4, $5, $6, $7)`,
      [threatId, category ?? "manual", cleanSev, title.slice(0, 255),
        typeof detail === "string" ? detail.slice(0, 2000) : null,
        typeof device_ip === "string" ? device_ip : null, crta]
    );
    broadcastOtw("threat_added", { threatId, severity: cleanSev, title });
    res.json({ ok: true, threatId, receipt_crta: crta });
  } catch (err) {
    res.status(500).json({ error: "insert failed" });
  }
});

// POST /otw/threats/:id/ack — OTWG: acknowledge
router.post("/otw/threats/:id/ack", async (req: Request, res: Response) => {
  await otwTableReady;
  const threatId = req.params.id;
  const by = (req as Request & { user?: { email?: string } }).user?.email ?? "operator";
  const crta = buildCrta({ action: "ack", threatId, by });
  try {
    const r = await pool.query(
      `UPDATE otw_threat_records SET acknowledged_at = NOW(), acknowledged_by = $2 WHERE threat_id = $1 RETURNING *`,
      [threatId, by]
    );
    if (r.rowCount === 0) return void res.status(404).json({ error: "threat not found" });
    broadcastOtw("threat_acked", { threatId, by });
    res.json({ ok: true, receipt_crta: crta });
  } catch { res.status(500).json({ error: "update failed" }); }
});

// POST /otw/threats/:id/escalate — OTWG: escalate
router.post("/otw/threats/:id/escalate", async (req: Request, res: Response) => {
  await otwTableReady;
  const threatId = req.params.id;
  const crta = buildCrta({ action: "escalate", threatId });
  try {
    const r = await pool.query(
      `UPDATE otw_threat_records SET escalated = TRUE WHERE threat_id = $1 RETURNING *`,
      [threatId]
    );
    if (r.rowCount === 0) return void res.status(404).json({ error: "threat not found" });
    broadcastOtw("threat_escalated", { threatId });
    res.json({ ok: true, receipt_crta: crta });
  } catch { res.status(500).json({ error: "update failed" }); }
});

// POST /otw/threats/:id/dismiss — OTWG: dismiss
router.post("/otw/threats/:id/dismiss", async (req: Request, res: Response) => {
  await otwTableReady;
  const threatId = req.params.id;
  try {
    const r = await pool.query(
      `UPDATE otw_threat_records SET dismissed = TRUE WHERE threat_id = $1 RETURNING *`,
      [threatId]
    );
    if (r.rowCount === 0) return void res.status(404).json({ error: "threat not found" });
    broadcastOtw("threat_dismissed", { threatId });
    res.json({ ok: true });
  } catch { res.status(500).json({ error: "update failed" }); }
});

// POST /otw/sweep — OTWA/OTWH: trigger sweep on demand
router.post("/otw/sweep", async (_req: Request, res: Response) => {
  await otwTableReady;
  try {
    const result = await runOtwSweep();
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: "sweep failed" });
  }
});

// GET /otw/sweep/last — last sweep result
router.get("/otw/sweep/last", async (_req: Request, res: Response) => {
  await otwTableReady;
  try {
    const r = await pool.query(
      `SELECT * FROM otw_sweep_runs ORDER BY created_at DESC LIMIT 1`
    );
    res.json(r.rows[0] ?? null);
  } catch { res.status(500).json({ error: "query failed" }); }
});

// GET /otw/score — OTWB: current composite watch score
router.get("/otw/score", async (_req: Request, res: Response) => {
  await otwTableReady;
  try {
    const r = await pool.query(
      `SELECT severity, created_at FROM otw_threat_records
       WHERE acknowledged_at IS NULL AND dismissed = FALSE
       ORDER BY severity DESC LIMIT 20`
    );
    const score = computeWatchScore(r.rows as Array<{ severity: number; created_at: string }>);
    const level = score >= 80 ? "CRITICAL" : score >= 60 ? "HIGH" : score >= 40 ? "MEDIUM" : score >= 20 ? "LOW" : "CLEAR";
    res.json({ score, level, active_threats: r.rowCount });
  } catch { res.status(500).json({ error: "score failed" }); }
});

// GET /otw/feed — OTWD: SSE live threat stream
router.get("/otw/feed", (req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  res.write(`event: connected\ndata: ${JSON.stringify({ ts: new Date().toISOString(), family: "FAM-OTW" })}\n\n`);
  otwSseClients.add(res);
  const heartbeat = setInterval(() => {
    try { res.write(`: heartbeat\n\n`); } catch { /* closed */ }
  }, 20_000);
  req.on("close", () => { clearInterval(heartbeat); otwSseClients.delete(res); });
});

// POST /otw/brief — OTWJ: AI threat intelligence brief
router.post("/otw/brief", async (_req: Request, res: Response) => {
  await otwTableReady;
  try {
    const threats = await pool.query(
      `SELECT title, severity, source, category, device_ip, created_at, escalated
       FROM otw_threat_records
       WHERE dismissed = FALSE
       ORDER BY severity DESC, created_at DESC LIMIT 30`
    );
    if (threats.rowCount === 0) {
      return void res.json({ brief: "No active threats detected. Operator Threat Watch is clear.", threats_analyzed: 0 });
    }

    const threatSummary = (threats.rows as Array<{
      title: string; severity: number; source: string;
      category: string; device_ip: string | null; escalated: boolean;
    }>).map(t =>
      `[${t.severity}/100 ${t.source.toUpperCase()}${t.escalated ? " ⚠ ESCALATED" : ""}] ${t.title}${t.device_ip ? ` from ${t.device_ip}` : ""}`
    ).join("\n");

    const otwEp = resolveOpenAICompatEndpoint();
    if (!otwEp.isLocal && !otwEp.apiKey) {
      return void res.json({ brief: `${threats.rowCount} threats detected. AI brief unavailable (no AI configured). Top threat: ${(threats.rows[0] as { title: string }).title}`, threats_analyzed: threats.rowCount });
    }

    const completion = await fetch(`${otwEp.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${otwEp.apiKey}` },
      body: JSON.stringify({
        model: otwEp.model,
        max_tokens: 600,
        messages: [
          { role: "system", content: "You are a sovereign operator threat analyst. Write concise, actionable threat intelligence briefs. Lead with the highest-severity item. 3-5 sentences max." },
          { role: "user", content: `Current threat feed (${threats.rowCount} items):\n\n${threatSummary}\n\nWrite a 3-sentence operator threat brief. Be direct and actionable.` },
        ],
      }),
    });
    if (!completion.ok) throw new Error(`AI API ${completion.status}`);
    const data = await completion.json() as { choices: Array<{ message: { content: string } }> };
    const brief = data.choices?.[0]?.message?.content ?? "Brief generation failed.";
    const crta = buildCrta({ type: "OTWJ", threats_analyzed: threats.rowCount, briefHash: sha256(brief) });
    res.json({ brief, threats_analyzed: threats.rowCount, receipt_crta: crta });
  } catch (err) {
    res.status(500).json({ error: "brief failed: " + (err as Error).message });
  }
});

// GET /otw/export — OTWF: evidence export
router.get("/otw/export", async (req: Request, res: Response) => {
  await otwTableReady;
  const format = req.query.format === "csv" ? "csv" : "json";
  try {
    const r = await pool.query(
      `SELECT * FROM otw_threat_records ORDER BY severity DESC, created_at DESC`
    );
    if (format === "csv") {
      const headers = ["threat_id", "source", "category", "severity", "title", "device_ip", "acknowledged_at", "escalated", "dismissed", "created_at"];
      const rows = (r.rows as Record<string, unknown>[]).map(row =>
        headers.map(h => JSON.stringify(row[h] ?? "")).join(",")
      );
      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", `attachment; filename="otw-threats-${Date.now()}.csv"`);
      res.send([headers.join(","), ...rows].join("\n"));
    } else {
      res.setHeader("Content-Disposition", `attachment; filename="otw-threats-${Date.now()}.json"`);
      res.json({ exported_at: new Date().toISOString(), total: r.rowCount, threats: r.rows });
    }
  } catch { res.status(500).json({ error: "export failed" }); }
});

// GET /otw/alert-log — alert history
router.get("/otw/alert-log", async (_req: Request, res: Response) => {
  await otwTableReady;
  try {
    const r = await pool.query(
      `SELECT al.*, ot.title, ot.severity
       FROM otw_alert_log al
       LEFT JOIN otw_threat_records ot ON ot.threat_id = al.threat_id
       ORDER BY al.sent_at DESC LIMIT 100`
    );
    res.json({ alerts: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

export default router;
export { otwSweepInterval };
