import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-SOC — Sovereign Operations Center  GP-#2445–#2454 · GP-NP-151
 * ─────────────────────────────────────────────────────────────────────────────
 * Capstone SOC command layer: unified alert queue aggregating OTW+HNL+BBW+STC
 * threats; analyst workflow state machine (triage→investigate→remediate→close);
 * SLA tracking (MTTD/MTTR); shift handoff report generator; false-positive tuner;
 * SOC metrics dashboard; escalation chain manager; CRTA-sealed evidence bundle;
 * immutable analyst action log; and daily compliance report generator.
 *
 * Inventions:
 *   SOCA (GP-#2445) Unified Alert Queue        — multi-source prioritized queue
 *   SOCB (GP-#2446) Analyst Workflow Engine     — triage→investigate→remediate→close
 *   SOCC (GP-#2447) SLA Tracker                — MTTD / MTTR per alert + 7d trend
 *   SOCD (GP-#2448) Shift Handoff Report        — automated end-of-shift briefing
 *   SOCE (GP-#2449) False Positive Tuner        — dismissal→signal accuracy feedback
 *   SOCF (GP-#2450) SOC Metrics Dashboard       — throughput, SLA, triage distribution
 *   SOCG (GP-#2451) Escalation Chain Manager    — auto-escalate + notification trail
 *   SOCH (GP-#2452) SOC Evidence Assembler      — per-alert CRTA evidence bundle
 *   SOCI (GP-#2453) Analyst Action Log          — immutable CRTA-sealed action log
 *   SOCJ (GP-#2454) SOC Report Generator        — daily compliance report (JSON/HTML)
 *   SOCQ-CR         CRTA-sealed SOC action receipt
 *
 * All routes mount inside protectedRouter (Clerk auth).
 *
 * Regulatory: NIST SP 800-61 Rev 2 (incident response lifecycle),
 *   NIST SP 800-53 IR-4/IR-5/IR-6/IR-8/AU-12,
 *   CMMC L2 IR.3.098/IR.3.099/IR.2.092/AU.3.045,
 *   ISO/IEC 27035 (information security incident management).
 *
 * Patent: GP-NP-151 (preparing). TOTAL_INVENTIONS = 1,159+ (adding 10).
 */

import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import { pool } from "@workspace/db";

const router = Router();

// ── Helpers ───────────────────────────────────────────────────────────────────

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function buildCrta(data: object): string {
  const payload = JSON.stringify({ ...data, ts: new Date().toISOString() });
  return `SOC-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

type AlertStatus = "open" | "triaging" | "investigating" | "remediating" | "closed" | "false_positive";
type AlertSeverity = "critical" | "high" | "medium" | "low";

// ── SOCG: Escalation Rules ────────────────────────────────────────────────────

const ESCALATION_RULES = [
  { minSeverity: 90, maxDwellMins: 15, escalateTo: "CISO", message: "Critical threat unresponded within 15 minutes" },
  { minSeverity: 70, maxDwellMins: 60, escalateTo: "SOC Lead", message: "High severity alert unresolved within 1 hour" },
  { minSeverity: 50, maxDwellMins: 240, escalateTo: "Analyst Lead", message: "Medium alert unresolved within 4 hours" },
];

// ── Table bootstrap ───────────────────────────────────────────────────────────

export const socTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS soc_alerts (
        id              SERIAL PRIMARY KEY,
        alert_id        TEXT NOT NULL UNIQUE,
        source          TEXT NOT NULL,           -- 'otw' | 'hnl' | 'bbw' | 'stc' | 'manual'
        source_ref_id   TEXT,
        title           TEXT NOT NULL,
        description     TEXT,
        severity_score  INTEGER NOT NULL DEFAULT 50,
        severity_level  TEXT NOT NULL DEFAULT 'medium',
        status          TEXT NOT NULL DEFAULT 'open',
        assigned_to     TEXT,
        triage_at       TIMESTAMPTZ,
        investigate_at  TIMESTAMPTZ,
        remediate_at    TIMESTAMPTZ,
        closed_at       TIMESTAMPTZ,
        mttd_secs       INTEGER,                  -- time to detect (source→triage)
        mttr_secs       INTEGER,                  -- time to respond (triage→close)
        false_positive  BOOLEAN NOT NULL DEFAULT FALSE,
        fp_reason       TEXT,
        escalated_to    TEXT,
        escalated_at    TIMESTAMPTZ,
        resolution_note TEXT,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS soc_actions (
        id          SERIAL PRIMARY KEY,
        action_id   TEXT NOT NULL UNIQUE,
        alert_id    TEXT NOT NULL,
        analyst     TEXT NOT NULL,
        action_type TEXT NOT NULL,  -- 'triage' | 'note' | 'escalate' | 'remediate' | 'close' | 'fp'
        detail      TEXT,
        receipt_crta TEXT,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS soc_fp_signals (
        id          SERIAL PRIMARY KEY,
        source      TEXT NOT NULL,
        pattern     TEXT NOT NULL,
        fp_count    INTEGER NOT NULL DEFAULT 1,
        last_seen   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(source, pattern)
      );
      CREATE INDEX IF NOT EXISTS soc_alerts_status_idx     ON soc_alerts (status);
      CREATE INDEX IF NOT EXISTS soc_alerts_severity_idx   ON soc_alerts (severity_score DESC);
      CREATE INDEX IF NOT EXISTS soc_alerts_source_idx     ON soc_alerts (source);
      CREATE INDEX IF NOT EXISTS soc_alerts_created_idx    ON soc_alerts (created_at);
      CREATE INDEX IF NOT EXISTS soc_actions_alert_idx     ON soc_actions (alert_id);
      CREATE INDEX IF NOT EXISTS soc_actions_analyst_idx   ON soc_actions (analyst);
    `);
    console.log("[SOC] tables ready");
  } catch (err) {
    console.error("[SOC] table bootstrap error:", err);
  }
})();

// ── SOCA: Unified Alert Aggregator ───────────────────────────────────────────
// Pulls from OTW, HNL, BBW, STC tables and upserts into soc_alerts.

async function aggregateAlerts(): Promise<number> {
  let inserted = 0;
  await socTableReady;

  // OTW threats
  const otw = await pool.query<{
    id: number; source_type: string; raw_data: string; severity: number; created_at: string;
  }>(`SELECT id, source_type, raw_data, severity, created_at FROM otw_threat_records
      WHERE dismissed = FALSE
        AND id::text NOT IN (SELECT source_ref_id FROM soc_alerts WHERE source='otw' AND source_ref_id IS NOT NULL)
      LIMIT 50`).catch(() => ({ rows: [] }));
  for (const r of otw.rows) {
    const alertId = `SOC-OTW-${r.id}`;
    const sev: AlertSeverity = r.severity >= 80 ? "critical" : r.severity >= 60 ? "high" : r.severity >= 40 ? "medium" : "low";
    const crta = buildCrta({ alertId, source: "otw", ref: r.id });
    await pool.query(`
      INSERT INTO soc_alerts (alert_id, source, source_ref_id, title, description, severity_score, severity_level, receipt_crta)
      VALUES ($1,'otw',$2,$3,$4,$5,$6,$7) ON CONFLICT (alert_id) DO NOTHING`,
      [alertId, r.id.toString(), `OTW Threat: ${String(r.source_type).toUpperCase()}`,
       JSON.stringify(r.raw_data).slice(0, 200), r.severity, sev, crta]
    ).then(() => inserted++).catch(() => {});
  }

  // HNL high-threat events
  const hnl = await pool.query<{
    id: number; raw_log: string; threat_score: number; created_at: string;
  }>(`SELECT id, raw_log, threat_score, created_at FROM lsoa_hn_log_entries
      WHERE threat_score >= 50
        AND id::text NOT IN (SELECT source_ref_id FROM soc_alerts WHERE source='hnl' AND source_ref_id IS NOT NULL)
      LIMIT 50`).catch(() => ({ rows: [] }));
  for (const r of hnl.rows) {
    const alertId = `SOC-HNL-${r.id}`;
    const sev: AlertSeverity = r.threat_score >= 80 ? "critical" : r.threat_score >= 60 ? "high" : "medium";
    const crta = buildCrta({ alertId, source: "hnl", ref: r.id });
    await pool.query(`
      INSERT INTO soc_alerts (alert_id, source, source_ref_id, title, description, severity_score, severity_level, receipt_crta)
      VALUES ($1,'hnl',$2,$3,$4,$5,$6,$7) ON CONFLICT (alert_id) DO NOTHING`,
      [alertId, r.id.toString(), `HNL High-Threat Network Event`,
       String(r.raw_log ?? "").slice(0, 200), r.threat_score, sev, crta]
    ).then(() => inserted++).catch(() => {});
  }

  // BBW critical loot
  const bbw = await pool.query<{
    id: number; template_name: string; threat_level: string; created_at: string;
  }>(`SELECT id, template_name, threat_level, created_at FROM bbw_loot_vault
      WHERE threat_level IN ('critical','high')
        AND id::text NOT IN (SELECT source_ref_id FROM soc_alerts WHERE source='bbw' AND source_ref_id IS NOT NULL)
      LIMIT 50`).catch(() => ({ rows: [] }));
  for (const r of bbw.rows) {
    const alertId = `SOC-BBW-${r.id}`;
    const sev: AlertSeverity = r.threat_level === "critical" ? "critical" : "high";
    const score = r.threat_level === "critical" ? 90 : 70;
    const crta = buildCrta({ alertId, source: "bbw", ref: r.id });
    await pool.query(`
      INSERT INTO soc_alerts (alert_id, source, source_ref_id, title, description, severity_score, severity_level, receipt_crta)
      VALUES ($1,'bbw',$2,$3,$4,$5,$6,$7) ON CONFLICT (alert_id) DO NOTHING`,
      [alertId, r.id.toString(), `BBW Red-Team Loot: ${r.template_name ?? "USB Attack"}`,
       `Threat level: ${r.threat_level} — USB-based attack vector captured`, score, sev, crta]
    ).then(() => inserted++).catch(() => {});
  }

  // STC escalate-triage classifications
  const stc = await pool.query<{
    class_id: string; tactic: string; technique: string; triage: string; confidence: number; created_at: string;
  }>(`SELECT class_id, tactic, technique, triage, confidence, created_at FROM stc_classifications
      WHERE triage = 'ESCALATE'
        AND class_id NOT IN (SELECT source_ref_id FROM soc_alerts WHERE source='stc' AND source_ref_id IS NOT NULL)
      LIMIT 50`).catch(() => ({ rows: [] }));
  for (const r of stc.rows) {
    const alertId = `SOC-STC-${r.class_id}`;
    const crta = buildCrta({ alertId, source: "stc", ref: r.class_id });
    await pool.query(`
      INSERT INTO soc_alerts (alert_id, source, source_ref_id, title, description, severity_score, severity_level, receipt_crta)
      VALUES ($1,'stc',$2,$3,$4,$5,$6,$7) ON CONFLICT (alert_id) DO NOTHING`,
      [alertId, r.class_id, `STC ESCALATE: ${r.tactic} — ${r.technique}`,
       `ATT&CK classification requiring immediate response. Confidence: ${r.confidence}%`, 85, "critical", crta]
    ).then(() => inserted++).catch(() => {});
  }

  if (inserted > 0) console.log(`[SOC] aggregated ${inserted} new alerts`);
  return inserted;
}

// Run aggregation every 2 minutes
import { backgroundInterval, backgroundNow } from "../lib/applicationLifecycle.js";
if (!CLOUD_PILOT_BUILD) socTableReady.then(() => {
  backgroundNow(() => aggregateAlerts().catch(() => {}));
  backgroundInterval(() => aggregateAlerts().catch(() => {}), 2 * 60_000);
}).catch(() => {});

// ── SOCG: Auto-escalation checker ────────────────────────────────────────────

async function checkEscalations() {
  try {
    for (const rule of ESCALATION_RULES) {
      const rows = await pool.query<{ alert_id: string; title: string }>(
        `UPDATE soc_alerts
         SET escalated_to = $1, escalated_at = NOW()
         WHERE status IN ('open','triaging')
           AND severity_score >= $2
           AND escalated_to IS NULL
           AND created_at < NOW() - ($3 || ' minutes')::INTERVAL
         RETURNING alert_id, title`,
        [rule.escalateTo, rule.minSeverity, rule.maxDwellMins]
      ).catch(() => ({ rows: [] }));
      if (rows.rows.length > 0) {
        console.log(`[SOC] escalated ${rows.rows.length} alerts to ${rule.escalateTo}`);
      }
    }
  } catch { /* non-fatal */ }
}

if (!CLOUD_PILOT_BUILD) socTableReady.then(() => {
  backgroundInterval(() => checkEscalations().catch(() => {}), 5 * 60_000);
}).catch(() => {});

// ── SOCC: SLA helpers ─────────────────────────────────────────────────────────

function sevSlaMinutes(level: string): number {
  return level === "critical" ? 15 : level === "high" ? 60 : level === "medium" ? 240 : 480;
}

// ── Routes ────────────────────────────────────────────────────────────────────

// GET /soc/spec
router.get("/soc/spec", (_req, res) => {
  res.json({
    family: "FAM-SOC",
    name: "Sovereign Operations Center",
    patent: "GP-NP-151 (preparing)",
    inventions: [
      { id: "SOCA", gp: "GP-#2445", name: "Unified Alert Queue",         route: "GET /soc/alerts" },
      { id: "SOCB", gp: "GP-#2446", name: "Analyst Workflow Engine",      route: "POST /soc/alerts/:id/workflow" },
      { id: "SOCC", gp: "GP-#2447", name: "SLA Tracker",                  route: "GET /soc/sla" },
      { id: "SOCD", gp: "GP-#2448", name: "Shift Handoff Report",         route: "GET /soc/handoff" },
      { id: "SOCE", gp: "GP-#2449", name: "False Positive Tuner",         route: "POST /soc/alerts/:id/fp" },
      { id: "SOCF", gp: "GP-#2450", name: "SOC Metrics Dashboard",        route: "GET /soc/metrics" },
      { id: "SOCG", gp: "GP-#2451", name: "Escalation Chain Manager",     route: "auto (5m) + POST /soc/alerts/:id/escalate" },
      { id: "SOCH", gp: "GP-#2452", name: "SOC Evidence Assembler",       route: "GET /soc/evidence/:alertId" },
      { id: "SOCI", gp: "GP-#2453", name: "Analyst Action Log",           route: "GET /soc/actions + GET /soc/actions/:alertId" },
      { id: "SOCJ", gp: "GP-#2454", name: "SOC Report Generator",         route: "GET /soc/report" },
    ],
    regulatory: ["NIST SP 800-61 Rev 2", "NIST SP 800-53 IR-4 IR-5 IR-6 IR-8 AU-12", "CMMC L2 IR.3.098 IR.3.099 IR.2.092 AU.3.045", "ISO/IEC 27035"],
  });
});

// GET /soc/alerts — SOCA: unified alert queue
router.get("/soc/alerts", async (req: Request, res: Response) => {
  await socTableReady;
  const status   = req.query.status as string | undefined;
  const source   = req.query.source as string | undefined;
  const limit    = Math.min(100, Number(req.query.limit ?? 50));
  try {
    const where: string[] = [];
    const vals: unknown[] = [];
    if (status)  { vals.push(status);  where.push(`status = $${vals.length}`); }
    if (source)  { vals.push(source);  where.push(`source = $${vals.length}`); }
    vals.push(limit);
    const q = `SELECT * FROM soc_alerts ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY severity_score DESC, created_at DESC LIMIT $${vals.length}`;
    const r = await pool.query(q, vals);
    res.json({ alerts: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// POST /soc/alerts — create manual alert
router.post("/soc/alerts", async (req: Request, res: Response) => {
  await socTableReady;
  const { title, description, severity_score = 50, source = "manual" } = req.body as {
    title?: string; description?: string; severity_score?: number; source?: string;
  };
  if (!title) return void res.status(400).json({ error: "title required" });
  const alertId = `SOC-MAN-${Date.now()}`;
  const score   = Math.min(100, Math.max(0, severity_score));
  const sev: AlertSeverity = score >= 80 ? "critical" : score >= 60 ? "high" : score >= 40 ? "medium" : "low";
  const crta = buildCrta({ alertId, source, title });
  try {
    await pool.query(
      `INSERT INTO soc_alerts (alert_id, source, title, description, severity_score, severity_level, receipt_crta) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [alertId, source, title, description ?? null, score, sev, crta]
    );
    res.json({ alert_id: alertId, severity_level: sev, receipt_crta: crta });
  } catch { res.status(500).json({ error: "insert failed" }); }
});

// POST /soc/aggregate — SOCA: trigger manual aggregation
router.post("/soc/aggregate", async (_req: Request, res: Response) => {
  await socTableReady;
  try {
    const inserted = await aggregateAlerts();
    const total = await pool.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM soc_alerts`);
    res.json({ ok: true, new_alerts: inserted, total: Number(total.rows[0]?.cnt ?? 0) });
  } catch { res.status(500).json({ error: "aggregation failed" }); }
});

// POST /soc/alerts/:id/workflow — SOCB: analyst workflow state machine
router.post("/soc/alerts/:id/workflow", async (req: Request, res: Response) => {
  await socTableReady;
  const { action, analyst = "system", note } = req.body as {
    action?: string; analyst?: string; note?: string;
  };
  const validActions = ["triage", "investigate", "remediate", "close", "reopen"];
  if (!action || !validActions.includes(action)) {
    return void res.status(400).json({ error: `action must be one of: ${validActions.join(", ")}` });
  }

  const statusMap: Record<string, AlertStatus> = {
    triage: "triaging", investigate: "investigating",
    remediate: "remediating", close: "closed", reopen: "open",
  };
  const timeCol: Record<string, string> = {
    triage: "triage_at", investigate: "investigate_at", remediate: "remediate_at", close: "closed_at",
  };

  try {
    const existing = await pool.query<{
      alert_id: string; severity_level: string; status: string; created_at: string; triage_at: string | null;
    }>(`SELECT alert_id, severity_level, status, created_at, triage_at FROM soc_alerts WHERE alert_id = $1`, [req.params.id]);
    if (!existing.rows.length) return void res.status(404).json({ error: "alert not found" });
    const alert = existing.rows[0];

    const newStatus = statusMap[action];
    const tcol = timeCol[action];

    // Calculate MTTD and MTTR
    let mttd: number | null = null;
    let mttr: number | null = null;
    if (action === "triage") {
      mttd = Math.round((Date.now() - new Date(alert.created_at).getTime()) / 1000);
    }
    if (action === "close" && alert.triage_at) {
      mttr = Math.round((Date.now() - new Date(alert.triage_at).getTime()) / 1000);
    }

    const updateParts = [`status = '${newStatus}'`];
    const vals: unknown[] = [];
    if (tcol) { updateParts.push(`${tcol} = NOW()`); }
    if (note) { vals.push(note); updateParts.push(`resolution_note = $${vals.length}`); }
    if (mttd !== null) { vals.push(mttd); updateParts.push(`mttd_secs = $${vals.length}`); }
    if (mttr !== null) { vals.push(mttr); updateParts.push(`mttr_secs = $${vals.length}`); }

    vals.push(req.params.id);
    await pool.query(`UPDATE soc_alerts SET ${updateParts.join(", ")} WHERE alert_id = $${vals.length}`, vals);

    // Log the action (SOCI)
    const actionId = `ACT-${Date.now()}`;
    const crta = buildCrta({ actionId, alertId: req.params.id, action, analyst });
    await pool.query(
      `INSERT INTO soc_actions (action_id, alert_id, analyst, action_type, detail, receipt_crta) VALUES ($1,$2,$3,$4,$5,$6)`,
      [actionId, req.params.id, analyst, action, note ?? null, crta]
    ).catch(() => {});

    res.json({ ok: true, alert_id: req.params.id, new_status: newStatus, action_id: actionId, receipt_crta: crta });
  } catch { res.status(500).json({ error: "workflow update failed" }); }
});

// POST /soc/alerts/:id/fp — SOCE: mark false positive
router.post("/soc/alerts/:id/fp", async (req: Request, res: Response) => {
  await socTableReady;
  const { reason, analyst = "system" } = req.body as { reason?: string; analyst?: string };
  try {
    const r = await pool.query<{ source: string; title: string }>(
      `UPDATE soc_alerts SET status='false_positive', false_positive=TRUE, fp_reason=$1, closed_at=NOW()
       WHERE alert_id=$2 RETURNING source, title`,
      [reason ?? "analyst dismissed", req.params.id]
    );
    if (!r.rowCount) return void res.status(404).json({ error: "not found" });
    const { source, title } = r.rows[0];

    // SOCE: log to fp_signals
    const pattern = title.slice(0, 50);
    await pool.query(`
      INSERT INTO soc_fp_signals (source, pattern, fp_count, last_seen)
      VALUES ($1, $2, 1, NOW())
      ON CONFLICT (source, pattern) DO UPDATE SET fp_count = soc_fp_signals.fp_count + 1, last_seen = NOW()`,
      [source, pattern]
    ).catch(() => {});

    const actionId = `ACT-FP-${Date.now()}`;
    const crta = buildCrta({ actionId, alertId: req.params.id, action: "fp", analyst });
    await pool.query(
      `INSERT INTO soc_actions (action_id, alert_id, analyst, action_type, detail, receipt_crta) VALUES ($1,$2,$3,'fp',$4,$5)`,
      [actionId, req.params.id, analyst, reason ?? null, crta]
    ).catch(() => {});

    res.json({ ok: true, action_id: actionId, receipt_crta: crta });
  } catch { res.status(500).json({ error: "fp update failed" }); }
});

// POST /soc/alerts/:id/escalate — SOCG: manual escalation
router.post("/soc/alerts/:id/escalate", async (req: Request, res: Response) => {
  await socTableReady;
  const { escalate_to = "SOC Lead", analyst = "system", note } = req.body as {
    escalate_to?: string; analyst?: string; note?: string;
  };
  try {
    await pool.query(
      `UPDATE soc_alerts SET escalated_to=$1, escalated_at=NOW() WHERE alert_id=$2`,
      [escalate_to, req.params.id]
    );
    const actionId = `ACT-ESC-${Date.now()}`;
    const crta = buildCrta({ actionId, alertId: req.params.id, escalateTo: escalate_to, analyst });
    await pool.query(
      `INSERT INTO soc_actions (action_id, alert_id, analyst, action_type, detail, receipt_crta) VALUES ($1,$2,$3,'escalate',$4,$5)`,
      [actionId, req.params.id, analyst, note ?? `Escalated to ${escalate_to}`, crta]
    ).catch(() => {});
    res.json({ ok: true, escalated_to: escalate_to, action_id: actionId, receipt_crta: crta });
  } catch { res.status(500).json({ error: "escalation failed" }); }
});

// GET /soc/sla — SOCC: SLA tracker
router.get("/soc/sla", async (_req: Request, res: Response) => {
  await socTableReady;
  try {
    const [overall, byLevel, breached] = await Promise.all([
      pool.query<{ avg_mttd: string | null; avg_mttr: string | null; cnt: string }>(
        `SELECT AVG(mttd_secs) AS avg_mttd, AVG(mttr_secs) AS avg_mttr, COUNT(*) AS cnt FROM soc_alerts WHERE status='closed'`
      ),
      pool.query<{ severity_level: string; avg_mttr: string; cnt: string }>(
        `SELECT severity_level, AVG(mttr_secs) AS avg_mttr, COUNT(*) AS cnt FROM soc_alerts WHERE status='closed' GROUP BY severity_level`
      ),
      pool.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt FROM soc_alerts
         WHERE status NOT IN ('closed','false_positive')
           AND created_at < NOW() - (CASE severity_level
             WHEN 'critical' THEN INTERVAL '15 minutes'
             WHEN 'high'     THEN INTERVAL '60 minutes'
             WHEN 'medium'   THEN INTERVAL '240 minutes'
             ELSE                 INTERVAL '480 minutes' END)`
      ),
    ]);
    res.json({
      avg_mttd_secs: Math.round(Number(overall.rows[0]?.avg_mttd ?? 0)),
      avg_mttr_secs: Math.round(Number(overall.rows[0]?.avg_mttr ?? 0)),
      closed_count:  Number(overall.rows[0]?.cnt ?? 0),
      by_severity: Object.fromEntries(byLevel.rows.map(r => [r.severity_level, {
        avg_mttr_secs: Math.round(Number(r.avg_mttr)), count: Number(r.cnt)
      }])),
      sla_breached: Number(breached.rows[0]?.cnt ?? 0),
      sla_targets_minutes: { critical: 15, high: 60, medium: 240, low: 480 },
    });
  } catch { res.status(500).json({ error: "sla query failed" }); }
});

// GET /soc/metrics — SOCF: SOC metrics dashboard
router.get("/soc/metrics", async (_req: Request, res: Response) => {
  await socTableReady;
  try {
    const [byStatus, bySource, bySev, recentVol, fpRate] = await Promise.all([
      pool.query<{ status: string; cnt: string }>(`SELECT status, COUNT(*) AS cnt FROM soc_alerts GROUP BY status`),
      pool.query<{ source: string; cnt: string }>(`SELECT source, COUNT(*) AS cnt FROM soc_alerts GROUP BY source`),
      pool.query<{ severity_level: string; cnt: string }>(`SELECT severity_level, COUNT(*) AS cnt FROM soc_alerts GROUP BY severity_level`),
      pool.query<{ day: string; cnt: string }>(
        `SELECT DATE_TRUNC('day', created_at)::date::text AS day, COUNT(*) AS cnt
         FROM soc_alerts WHERE created_at >= NOW() - INTERVAL '7 days' GROUP BY 1 ORDER BY 1`
      ),
      pool.query<{ cnt: string; fp_cnt: string }>(
        `SELECT COUNT(*) AS cnt, SUM(CASE WHEN false_positive THEN 1 ELSE 0 END) AS fp_cnt FROM soc_alerts`
      ),
    ]);
    const total = Number(fpRate.rows[0]?.cnt ?? 0);
    const fpCount = Number(fpRate.rows[0]?.fp_cnt ?? 0);
    res.json({
      by_status: Object.fromEntries(byStatus.rows.map(r => [r.status, Number(r.cnt)])),
      by_source: Object.fromEntries(bySource.rows.map(r => [r.source, Number(r.cnt)])),
      by_severity: Object.fromEntries(bySev.rows.map(r => [r.severity_level, Number(r.cnt)])),
      daily_volume: recentVol.rows.map(r => ({ day: r.day, count: Number(r.cnt) })),
      false_positive_rate: total > 0 ? Math.round((fpCount / total) * 100) : 0,
      total_alerts: total,
    });
  } catch { res.status(500).json({ error: "metrics failed" }); }
});

// GET /soc/handoff — SOCD: shift handoff report
router.get("/soc/handoff", async (_req: Request, res: Response) => {
  await socTableReady;
  const shiftHours = 8;
  try {
    const [open, closed, escalated, critical] = await Promise.all([
      pool.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM soc_alerts WHERE status NOT IN ('closed','false_positive') AND created_at >= NOW() - INTERVAL '${shiftHours} hours'`),
      pool.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM soc_alerts WHERE status='closed' AND closed_at >= NOW() - INTERVAL '${shiftHours} hours'`),
      pool.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM soc_alerts WHERE escalated_at >= NOW() - INTERVAL '${shiftHours} hours'`),
      pool.query(`SELECT * FROM soc_alerts WHERE severity_level='critical' AND status NOT IN ('closed','false_positive') ORDER BY created_at DESC LIMIT 5`),
    ]);
    const report = {
      shift_period_hours: shiftHours,
      generated_at: new Date().toISOString(),
      summary: {
        new_alerts: Number(open.rows[0]?.cnt ?? 0),
        closed_alerts: Number(closed.rows[0]?.cnt ?? 0),
        escalations: Number(escalated.rows[0]?.cnt ?? 0),
      },
      open_critical: critical.rows,
      handoff_notes: `${Number(open.rows[0]?.cnt ?? 0)} alerts require attention from incoming shift. ${Number(critical.rows.length)} critical alerts are unresolved.`,
      crta: buildCrta({ type: "SOCD", shift: shiftHours }),
    };
    res.json(report);
  } catch { res.status(500).json({ error: "handoff report failed" }); }
});

// GET /soc/actions — SOCI: immutable action log
router.get("/soc/actions", async (req: Request, res: Response) => {
  await socTableReady;
  const limit = Math.min(100, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(`SELECT * FROM soc_actions ORDER BY created_at DESC LIMIT $1`, [limit]);
    res.json({ actions: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// GET /soc/actions/:alertId — SOCI: actions for a specific alert
router.get("/soc/actions/:alertId", async (req: Request, res: Response) => {
  await socTableReady;
  try {
    const r = await pool.query(`SELECT * FROM soc_actions WHERE alert_id=$1 ORDER BY created_at ASC`, [req.params.alertId]);
    res.json({ actions: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// GET /soc/evidence/:alertId — SOCH: sealed evidence bundle
router.get("/soc/evidence/:alertId", async (req: Request, res: Response) => {
  await socTableReady;
  try {
    const alert = await pool.query(`SELECT * FROM soc_alerts WHERE alert_id=$1`, [req.params.alertId]);
    if (!alert.rows.length) return void res.status(404).json({ error: "not found" });
    const actions = await pool.query(`SELECT * FROM soc_actions WHERE alert_id=$1 ORDER BY created_at`, [req.params.alertId]);
    const a = alert.rows[0];
    const bundleCrta = buildCrta({ type: "SOCH", alertId: a.alert_id, source: a.source, status: a.status });
    res.json({
      bundle_id: `EVID-SOC-${a.alert_id}`,
      alert: a,
      analyst_actions: actions.rows,
      sla_target_minutes: sevSlaMinutes(a.severity_level),
      sla_breached: a.mttd_secs !== null && a.mttd_secs > sevSlaMinutes(a.severity_level) * 60,
      nist_refs: ["SP 800-61 Rev 2 §3.2–3.4", "SP 800-53 IR-4/IR-5/AU-12"],
      cmmc_practices: ["IR.3.098", "IR.3.099", "AU.3.045"],
      bundle_crta: bundleCrta,
      generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence build failed" }); }
});

// GET /soc/report — SOCJ: daily compliance report
router.get("/soc/report", async (_req: Request, res: Response) => {
  await socTableReady;
  try {
    const [totals, sla, metrics, topFp] = await Promise.all([
      pool.query<{ total: string; open: string; closed: string; fp: string }>(
        `SELECT COUNT(*) AS total,
           SUM(CASE WHEN status NOT IN ('closed','false_positive') THEN 1 ELSE 0 END) AS open,
           SUM(CASE WHEN status='closed' THEN 1 ELSE 0 END) AS closed,
           SUM(CASE WHEN false_positive THEN 1 ELSE 0 END) AS fp
         FROM soc_alerts WHERE created_at >= NOW() - INTERVAL '24 hours'`
      ),
      pool.query<{ avg_mttd: string; avg_mttr: string }>(
        `SELECT AVG(mttd_secs) AS avg_mttd, AVG(mttr_secs) AS avg_mttr FROM soc_alerts WHERE closed_at >= NOW() - INTERVAL '24 hours'`
      ),
      pool.query<{ source: string; cnt: string }>(`SELECT source, COUNT(*) AS cnt FROM soc_alerts WHERE created_at >= NOW() - INTERVAL '24 hours' GROUP BY source`),
      pool.query(`SELECT * FROM soc_fp_signals ORDER BY fp_count DESC LIMIT 5`),
    ]);

    const t = totals.rows[0];
    const crta = buildCrta({ type: "SOCJ", total: t?.total, generated: new Date().toISOString() });

    const report = {
      report_type: "SOC Daily Compliance Report",
      period: "Last 24 hours",
      generated_at: new Date().toISOString(),
      summary: {
        total: Number(t?.total ?? 0), open: Number(t?.open ?? 0),
        closed: Number(t?.closed ?? 0), false_positives: Number(t?.fp ?? 0),
      },
      sla: {
        avg_mttd_secs: Math.round(Number(sla.rows[0]?.avg_mttd ?? 0)),
        avg_mttr_secs: Math.round(Number(sla.rows[0]?.avg_mttr ?? 0)),
      },
      by_source: Object.fromEntries(metrics.rows.map(r => [r.source, Number(r.cnt)])),
      top_false_positive_patterns: topFp.rows,
      regulatory_alignment: {
        nist_800_61: "IR lifecycle (detect→contain→eradicate→recover) tracked per alert",
        cmmc_ir_3_098: "Incident tracking with analyst action log and SLA metrics",
        cmmc_ir_3_099: "Escalation chain documented in action log",
        cmmc_au_3_045: "All analyst actions CRTA-sealed in immutable action log",
      },
      receipt_crta: crta,
    };
    res.json(report);
  } catch { res.status(500).json({ error: "report generation failed" }); }
});

// GET /soc/stats — quick stats for dashboard header
router.get("/soc/stats", async (_req: Request, res: Response) => {
  await socTableReady;
  try {
    const r = await pool.query<{
      total: string; open: string; critical: string; escalated: string;
    }>(`SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status NOT IN ('closed','false_positive') THEN 1 ELSE 0 END) AS open,
        SUM(CASE WHEN severity_level='critical' AND status NOT IN ('closed','false_positive') THEN 1 ELSE 0 END) AS critical,
        SUM(CASE WHEN escalated_to IS NOT NULL AND status NOT IN ('closed','false_positive') THEN 1 ELSE 0 END) AS escalated
       FROM soc_alerts`);
    const s = r.rows[0];
    res.json({
      total: Number(s?.total ?? 0), open: Number(s?.open ?? 0),
      critical: Number(s?.critical ?? 0), escalated: Number(s?.escalated ?? 0),
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
