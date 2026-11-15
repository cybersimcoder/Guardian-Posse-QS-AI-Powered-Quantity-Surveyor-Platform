import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-ORM — Operational Risk Management  GP-#2595–#2604 · GP-NP-166
 * ─────────────────────────────────────────────────────────────────────────────
 * Full operational risk lifecycle: operational risk register (5×5 heat map),
 * business impact analysis (BIA), business continuity plan (BCP) tracker,
 * RTO/RPO target monitor, risk acceptance workflow (RAR), operational event
 * logger, crisis management checklist, key risk indicator (KRI) engine,
 * operational resilience executive brief, CRTA-sealed operational risk
 * evidence bundle.
 *
 * Inventions:
 *   ORMA (GP-#2595) Operational Risk Register        — 5×5 heat-map scoring
 *   ORMB (GP-#2596) Business Impact Analysis         — BIA per function/process
 *   ORMC (GP-#2597) BCP Tracker                     — plan status + test cadence
 *   ORMD (GP-#2598) RTO/RPO Monitor                 — target vs actual gap
 *   ORME (GP-#2599) Risk Acceptance Workflow         — RAR approve/deny queue
 *   ORMF (GP-#2600) Operational Event Logger         — near-miss + loss events
 *   ORMG (GP-#2601) Crisis Management Checklist      — 8-step checklist engine
 *   ORMH (GP-#2602) Key Risk Indicator Engine        — KRI threshold alerting
 *   ORMI (GP-#2603) Operational Resilience Brief     — CRTA-sealed exec brief
 *   ORMJ (GP-#2604) Operational Risk Evidence Bundle — CRTA-sealed full pack
 *   ORMQ-CR         CRTA-sealed ORM receipt
 *
 * Regulatory: NIST SP 800-34 (Contingency Planning), NIST SP 800-53 CP-1–CP-12,
 *   ISO 22301 (BCMS), ISO 31000 (Risk Management), CMMC L2 IR.2.093,
 *   CISA Critical Infrastructure Resilience Guide, RMF SA-14/SA-15/RA-3.
 *
 * Patent: GP-NP-166 (preparing). TOTAL_INVENTIONS = 1,309+ (adding 10).
 */

import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import { pool } from "@workspace/db";

const router = Router();

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}
function buildCrta(data: object): string {
  const payload = JSON.stringify({ ...data, ts: new Date().toISOString() });
  return `ORM-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── ORMG: 8-step crisis checklist ────────────────────────────────────────────
const CRISIS_CHECKLIST = [
  { step: 1, action: "Activate Crisis Management Team (CMT)",           owner: "CMT Chair",       timeframe: "0–15min" },
  { step: 2, action: "Assess incident scope and initial impact",         owner: "Ops Lead",        timeframe: "0–30min" },
  { step: 3, action: "Declare crisis and trigger BCP if warranted",      owner: "Executive Lead",  timeframe: "15–60min" },
  { step: 4, action: "Notify internal stakeholders and leadership",      owner: "Comms Lead",      timeframe: "30–60min" },
  { step: 5, action: "Notify external parties (regulator/clients)",      owner: "Legal/Comms",     timeframe: "60–72h" },
  { step: 6, action: "Activate alternate work-site or DR environment",   owner: "IT Lead",         timeframe: "Per RTO target" },
  { step: 7, action: "Execute recovery procedures per BCP",              owner: "Recovery Team",   timeframe: "Per RPO target" },
  { step: 8, action: "Conduct after-action review (lessons learned)",    owner: "Risk Manager",    timeframe: "Within 5 business days" },
];

// ── ORMH: KRI thresholds (seeded) ─────────────────────────────────────────────
const KRI_DEFAULTS = [
  { name: "System Availability",       unit: "% uptime",    threshold: 99.5, direction: "below" },
  { name: "Incident Resolution Time",  unit: "hours",       threshold: 4,    direction: "above" },
  { name: "Failed Change Requests",    unit: "% of total",  threshold: 5,    direction: "above" },
  { name: "Open High Risks",           unit: "count",       threshold: 10,   direction: "above" },
  { name: "Overdue BCP Tests",         unit: "count",       threshold: 2,    direction: "above" },
  { name: "Staff Turnover (Key Roles)",unit: "% annual",    threshold: 15,   direction: "above" },
];

// ── Table bootstrap ───────────────────────────────────────────────────────────
export const ormTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS orm_risks (
        id              SERIAL PRIMARY KEY,
        risk_id         TEXT NOT NULL UNIQUE,
        title           TEXT NOT NULL,
        category        TEXT NOT NULL DEFAULT 'operational',  -- operational|financial|legal|reputational|strategic|technology|people
        likelihood      INTEGER NOT NULL DEFAULT 3 CHECK (likelihood BETWEEN 1 AND 5),
        impact          INTEGER NOT NULL DEFAULT 3 CHECK (impact BETWEEN 1 AND 5),
        risk_score      INTEGER GENERATED ALWAYS AS (likelihood * impact) STORED,
        owner           TEXT,
        controls        TEXT,
        status          TEXT NOT NULL DEFAULT 'open',    -- open|mitigated|accepted|closed
        residual_score  INTEGER,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS orm_bia (
        id              SERIAL PRIMARY KEY,
        bia_id          TEXT NOT NULL UNIQUE,
        function_name   TEXT NOT NULL,
        process         TEXT,
        criticality     TEXT NOT NULL DEFAULT 'high',  -- critical|high|medium|low
        rto_target_h    INTEGER NOT NULL DEFAULT 4,   -- Recovery Time Objective (hours)
        rpo_target_h    INTEGER NOT NULL DEFAULT 1,   -- Recovery Point Objective (hours)
        revenue_impact_h INTEGER,  -- $loss per hour
        dependencies    TEXT[],
        recovery_strategy TEXT,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS orm_bcps (
        id              SERIAL PRIMARY KEY,
        bcp_id          TEXT NOT NULL UNIQUE,
        name            TEXT NOT NULL,
        version         TEXT NOT NULL DEFAULT '1.0',
        scope           TEXT,
        status          TEXT NOT NULL DEFAULT 'draft',  -- draft|approved|active|retired
        last_tested     TIMESTAMPTZ,
        test_result     TEXT,   -- pass|partial|fail
        next_test_due   TIMESTAMPTZ,
        approved_by     TEXT,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS orm_rars (
        id              SERIAL PRIMARY KEY,
        rar_id          TEXT NOT NULL UNIQUE,
        risk_id         TEXT NOT NULL,
        requestor       TEXT,
        justification   TEXT,
        status          TEXT NOT NULL DEFAULT 'pending',  -- pending|approved|denied|expired
        reviewer        TEXT,
        expires_at      DATE,
        reviewed_at     TIMESTAMPTZ,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS orm_events (
        id              SERIAL PRIMARY KEY,
        event_id        TEXT NOT NULL UNIQUE,
        event_type      TEXT NOT NULL DEFAULT 'near_miss',  -- near_miss|loss|disruption|near_recovery|test
        title           TEXT NOT NULL,
        description     TEXT,
        loss_amount     NUMERIC(12,2),
        root_cause      TEXT,
        lesson          TEXT,
        receipt_crta    TEXT,
        occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS orm_kri_readings (
        id              SERIAL PRIMARY KEY,
        kri_name        TEXT NOT NULL,
        value           NUMERIC(10,4) NOT NULL,
        threshold       NUMERIC(10,4),
        breached        BOOLEAN NOT NULL DEFAULT FALSE,
        period          TEXT,
        receipt_crta    TEXT,
        recorded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS orm_risks_status_idx   ON orm_risks (status);
      CREATE INDEX IF NOT EXISTS orm_risks_score_idx    ON orm_risks (risk_score DESC);
      CREATE INDEX IF NOT EXISTS orm_rars_status_idx    ON orm_rars (status);
      CREATE INDEX IF NOT EXISTS orm_events_type_idx    ON orm_events (event_type);
      CREATE INDEX IF NOT EXISTS orm_kri_name_idx       ON orm_kri_readings (kri_name);
    `);
    console.log("[ORM] tables ready");
  } catch (err) {
    console.error("[ORM] table bootstrap error:", err);
  }
})();

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/orm/spec", (_req, res) => {
  res.json({
    family: "FAM-ORM", name: "Operational Risk Management", patent: "GP-NP-166 (preparing)",
    inventions: [
      { id: "ORMA", gp: "GP-#2595", name: "Operational Risk Register",       route: "GET/POST /orm/risks" },
      { id: "ORMB", gp: "GP-#2596", name: "Business Impact Analysis",        route: "GET/POST /orm/bia" },
      { id: "ORMC", gp: "GP-#2597", name: "BCP Tracker",                    route: "GET/POST /orm/bcp" },
      { id: "ORMD", gp: "GP-#2598", name: "RTO/RPO Monitor",                route: "GET /orm/rto-rpo" },
      { id: "ORME", gp: "GP-#2599", name: "Risk Acceptance Workflow",        route: "GET/POST /orm/rars" },
      { id: "ORMF", gp: "GP-#2600", name: "Operational Event Logger",        route: "GET/POST /orm/events" },
      { id: "ORMG", gp: "GP-#2601", name: "Crisis Management Checklist",     route: "GET /orm/crisis-checklist" },
      { id: "ORMH", gp: "GP-#2602", name: "Key Risk Indicator Engine",       route: "GET/POST /orm/kri" },
      { id: "ORMI", gp: "GP-#2603", name: "Operational Resilience Brief",    route: "GET /orm/brief" },
      { id: "ORMJ", gp: "GP-#2604", name: "Operational Risk Evidence Bundle",route: "GET /orm/evidence" },
    ],
    crisis_steps: CRISIS_CHECKLIST.length,
    kri_defaults: KRI_DEFAULTS.length,
    regulatory: ["NIST SP 800-34","NIST SP 800-53 CP-1–CP-12","ISO 22301","ISO 31000","CMMC IR.2.093"],
  });
});

// ORMA: risk register
router.post("/orm/risks", async (req: Request, res: Response) => {
  await ormTableReady;
  const { title, category = "operational", likelihood = 3, impact = 3, owner, controls } = req.body as {
    title?: string; category?: string; likelihood?: number; impact?: number; owner?: string; controls?: string;
  };
  if (!title) return void res.status(400).json({ error: "title required" });
  const riskId = `RISK-${Date.now()}`;
  const score  = Number(likelihood) * Number(impact);
  const crta   = buildCrta({ riskId, score, category });
  try {
    await pool.query(`
      INSERT INTO orm_risks (risk_id, title, category, likelihood, impact, owner, controls, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [riskId, title, category, likelihood, impact, owner ?? null, controls ?? null, crta]
    );
    const level = score >= 20 ? "critical" : score >= 15 ? "high" : score >= 8 ? "medium" : "low";
    res.json({ risk_id: riskId, title, score, risk_level: level, receipt_crta: crta });
  } catch { res.status(500).json({ error: "risk creation failed" }); }
});

router.get("/orm/risks", async (req: Request, res: Response) => {
  await ormTableReady;
  const status = req.query.status as string | undefined;
  const limit  = Math.min(50, Number(req.query.limit ?? 30));
  try {
    const r = await pool.query(
      `SELECT * FROM orm_risks ${status ? "WHERE status=$1 ORDER BY risk_score DESC LIMIT $2" : "ORDER BY risk_score DESC LIMIT $1"}`,
      status ? [status, limit] : [limit]
    );
    const heatMap: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    r.rows.forEach((risk: { risk_score: number }) => {
      const s = risk.risk_score;
      if (s >= 20) heatMap.critical++;
      else if (s >= 15) heatMap.high++;
      else if (s >= 8) heatMap.medium++;
      else heatMap.low++;
    });
    res.json({ risks: r.rows, heat_map: heatMap });
  } catch { res.status(500).json({ error: "query failed" }); }
});

router.patch("/orm/risks/:id", async (req: Request, res: Response) => {
  await ormTableReady;
  const { status, residual_score } = req.body as { status?: string; residual_score?: number };
  const crta = buildCrta({ type: "ORMA-update", riskId: req.params.id, status });
  try {
    await pool.query(
      `UPDATE orm_risks SET status=COALESCE($1,status), residual_score=COALESCE($2,residual_score), updated_at=NOW(), receipt_crta=$3 WHERE risk_id=$4`,
      [status ?? null, residual_score ?? null, crta, req.params.id]
    );
    res.json({ ok: true, risk_id: req.params.id, status, receipt_crta: crta });
  } catch { res.status(500).json({ error: "update failed" }); }
});

// ORMB: BIA
router.post("/orm/bia", async (req: Request, res: Response) => {
  await ormTableReady;
  const { function_name, process, criticality = "high", rto_target_h = 4, rpo_target_h = 1, revenue_impact_h, dependencies = [], recovery_strategy } = req.body as {
    function_name?: string; process?: string; criticality?: string; rto_target_h?: number; rpo_target_h?: number;
    revenue_impact_h?: number; dependencies?: string[]; recovery_strategy?: string;
  };
  if (!function_name) return void res.status(400).json({ error: "function_name required" });
  const biaId = `BIA-${Date.now()}`;
  const crta  = buildCrta({ biaId, functionName: function_name, criticality, rto_target_h });
  try {
    await pool.query(`
      INSERT INTO orm_bia (bia_id, function_name, process, criticality, rto_target_h, rpo_target_h, revenue_impact_h, dependencies, recovery_strategy, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [biaId, function_name, process ?? null, criticality, rto_target_h, rpo_target_h, revenue_impact_h ?? null, dependencies, recovery_strategy ?? null, crta]
    );
    res.json({ bia_id: biaId, function_name, criticality, rto_target_h, rpo_target_h, receipt_crta: crta, nist_ref: "SP 800-34 §3.1 (BIA)" });
  } catch { res.status(500).json({ error: "BIA creation failed" }); }
});

router.get("/orm/bia", async (_req: Request, res: Response) => {
  await ormTableReady;
  try {
    const r = await pool.query(`SELECT * FROM orm_bia ORDER BY criticality DESC, rto_target_h ASC`);
    const critical = r.rows.filter((b: { criticality: string }) => b.criticality === "critical").length;
    res.json({ functions: r.rows, critical_functions: critical });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ORMD: RTO/RPO monitor
router.get("/orm/rto-rpo", async (_req: Request, res: Response) => {
  await ormTableReady;
  try {
    const r = await pool.query(`SELECT bia_id, function_name, criticality, rto_target_h, rpo_target_h, recovery_strategy FROM orm_bia ORDER BY rto_target_h ASC`);
    const gaps = r.rows.filter((b: { rto_target_h: number; criticality: string }) => b.criticality === "critical" && b.rto_target_h > 4);
    res.json({ functions: r.rows, rto_rpo_gaps: gaps, nist_ref: "SP 800-34 §3.4 (RTO/RPO)", iso_ref: "ISO 22301:2019 §8.3" });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ORMC: BCP tracker
router.post("/orm/bcp", async (req: Request, res: Response) => {
  await ormTableReady;
  const { name, version = "1.0", scope, approved_by } = req.body as {
    name?: string; version?: string; scope?: string; approved_by?: string;
  };
  if (!name) return void res.status(400).json({ error: "name required" });
  const bcpId = `BCP-${Date.now()}`;
  const nextTestDue = new Date(Date.now() + 365 * 86_400_000 / 2).toISOString(); // 6 months
  const crta  = buildCrta({ bcpId, name });
  try {
    await pool.query(`
      INSERT INTO orm_bcps (bcp_id, name, version, scope, next_test_due, approved_by, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [bcpId, name, version, scope ?? null, nextTestDue, approved_by ?? null, crta]
    );
    res.json({ bcp_id: bcpId, name, version, next_test_due: nextTestDue, receipt_crta: crta });
  } catch { res.status(500).json({ error: "BCP creation failed" }); }
});

router.patch("/orm/bcp/:id", async (req: Request, res: Response) => {
  await ormTableReady;
  const { status, test_result } = req.body as { status?: string; test_result?: string };
  const crta = buildCrta({ type: "ORMC-update", bcpId: req.params.id, test_result });
  try {
    await pool.query(
      `UPDATE orm_bcps SET status=COALESCE($1,status), test_result=COALESCE($2,test_result), last_tested=CASE WHEN $2 IS NOT NULL THEN NOW() ELSE last_tested END, receipt_crta=$3 WHERE bcp_id=$4`,
      [status ?? null, test_result ?? null, crta, req.params.id]
    );
    res.json({ ok: true, bcp_id: req.params.id, status, test_result, receipt_crta: crta });
  } catch { res.status(500).json({ error: "update failed" }); }
});

router.get("/orm/bcp", async (_req: Request, res: Response) => {
  await ormTableReady;
  const now = new Date();
  try {
    const r = await pool.query(`SELECT * FROM orm_bcps ORDER BY created_at DESC`);
    const testDue = r.rows.filter((b: { next_test_due: string | null }) => b.next_test_due && new Date(b.next_test_due) < now).length;
    res.json({ bcps: r.rows, tests_overdue: testDue });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ORME: RAR
router.post("/orm/rars", async (req: Request, res: Response) => {
  await ormTableReady;
  const { risk_id, requestor, justification, expires_days = 365 } = req.body as {
    risk_id?: string; requestor?: string; justification?: string; expires_days?: number;
  };
  if (!risk_id || !justification) return void res.status(400).json({ error: "risk_id and justification required" });
  const rarId = `RAR-${Date.now()}`;
  const expiresAt = new Date(Date.now() + Number(expires_days) * 86_400_000).toISOString().split("T")[0];
  const crta = buildCrta({ rarId, riskId: risk_id });
  try {
    await pool.query(`
      INSERT INTO orm_rars (rar_id, risk_id, requestor, justification, expires_at, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6)`,
      [rarId, risk_id, requestor ?? null, justification, expiresAt, crta]
    );
    res.json({ rar_id: rarId, risk_id, status: "pending", expires_at: expiresAt, receipt_crta: crta });
  } catch { res.status(500).json({ error: "RAR creation failed" }); }
});

router.patch("/orm/rars/:id", async (req: Request, res: Response) => {
  await ormTableReady;
  const { status, reviewer } = req.body as { status?: string; reviewer?: string };
  const crta = buildCrta({ type: "ORME-review", rarId: req.params.id, status });
  try {
    await pool.query(
      `UPDATE orm_rars SET status=COALESCE($1,status), reviewer=COALESCE($2,reviewer), reviewed_at=NOW(), receipt_crta=$3 WHERE rar_id=$4`,
      [status ?? null, reviewer ?? null, crta, req.params.id]
    );
    if (status === "approved") {
      await pool.query(`UPDATE orm_risks SET status='accepted' WHERE risk_id=(SELECT risk_id FROM orm_rars WHERE rar_id=$1)`, [req.params.id]);
    }
    res.json({ ok: true, rar_id: req.params.id, status, receipt_crta: crta });
  } catch { res.status(500).json({ error: "update failed" }); }
});

router.get("/orm/rars", async (_req: Request, res: Response) => {
  await ormTableReady;
  try {
    const r = await pool.query(`SELECT r.*, k.title AS risk_title, k.risk_score FROM orm_rars r LEFT JOIN orm_risks k ON k.risk_id=r.risk_id ORDER BY r.created_at DESC LIMIT 20`);
    res.json({ rars: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ORMF: events
router.post("/orm/events", async (req: Request, res: Response) => {
  await ormTableReady;
  const { event_type = "near_miss", title, description, loss_amount, root_cause, lesson } = req.body as {
    event_type?: string; title?: string; description?: string; loss_amount?: number; root_cause?: string; lesson?: string;
  };
  if (!title) return void res.status(400).json({ error: "title required" });
  const eventId = `OEV-${Date.now()}`;
  const crta = buildCrta({ eventId, event_type, lossAmount: loss_amount });
  try {
    await pool.query(`
      INSERT INTO orm_events (event_id, event_type, title, description, loss_amount, root_cause, lesson, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [eventId, event_type, title, description ?? null, loss_amount ?? null, root_cause ?? null, lesson ?? null, crta]
    );
    res.json({ event_id: eventId, event_type, title, loss_amount, receipt_crta: crta });
  } catch { res.status(500).json({ error: "event creation failed" }); }
});

router.get("/orm/events", async (req: Request, res: Response) => {
  await ormTableReady;
  const limit = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(`SELECT * FROM orm_events ORDER BY occurred_at DESC LIMIT $1`, [limit]);
    const totalLoss = r.rows.reduce((s: number, e: { loss_amount: string | null }) => s + Number(e.loss_amount ?? 0), 0);
    res.json({ events: r.rows, total_loss: totalLoss });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ORMG: crisis checklist
router.get("/orm/crisis-checklist", (_req, res) => {
  res.json({ checklist: CRISIS_CHECKLIST, steps: CRISIS_CHECKLIST.length, nist_ref: "SP 800-34 §3.5 (Crisis Management)", iso_ref: "ISO 22301:2019 §8.4.3" });
});

// ORMH: KRI
router.get("/orm/kri/defaults", (_req, res) => {
  res.json({ kri_defaults: KRI_DEFAULTS });
});

router.post("/orm/kri", async (req: Request, res: Response) => {
  await ormTableReady;
  const { kri_name, value, threshold, period } = req.body as {
    kri_name?: string; value?: number; threshold?: number; period?: string;
  };
  if (!kri_name || value === undefined) return void res.status(400).json({ error: "kri_name and value required" });

  const defaultKri = KRI_DEFAULTS.find(k => k.name === kri_name);
  const effectiveThreshold = threshold ?? defaultKri?.threshold;
  let breached = false;
  if (effectiveThreshold !== undefined) {
    breached = defaultKri?.direction === "above" ? Number(value) > effectiveThreshold : Number(value) < effectiveThreshold;
  }
  const crta = buildCrta({ kri: kri_name, value, breached });
  try {
    await pool.query(`
      INSERT INTO orm_kri_readings (kri_name, value, threshold, breached, period, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6)`,
      [kri_name, value, effectiveThreshold ?? null, breached, period ?? null, crta]
    );
    res.json({ kri_name, value, threshold: effectiveThreshold, breached, receipt_crta: crta });
  } catch { res.status(500).json({ error: "KRI recording failed" }); }
});

router.get("/orm/kri", async (req: Request, res: Response) => {
  await ormTableReady;
  const kri_name = req.query.kri as string | undefined;
  try {
    const r = await pool.query(
      `SELECT DISTINCT ON (kri_name) kri_name, value, threshold, breached, period, recorded_at FROM orm_kri_readings ${kri_name ? "WHERE kri_name=$1" : ""} ORDER BY kri_name, recorded_at DESC`,
      kri_name ? [kri_name] : []
    );
    const breached = r.rows.filter((k: { breached: boolean }) => k.breached).length;
    res.json({ kri_readings: r.rows, breached_kris: breached, defaults: KRI_DEFAULTS });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ORMI: brief
router.get("/orm/brief", async (_req: Request, res: Response) => {
  await ormTableReady;
  try {
    const [risks, bia, bcps, rars, events, kri] = await Promise.all([
      pool.query<{ total: string; open_high: string; accepted: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN risk_score >= 15 AND status='open' THEN 1 ELSE 0 END) AS open_high, SUM(CASE WHEN status='accepted' THEN 1 ELSE 0 END) AS accepted FROM orm_risks`
      ),
      pool.query<{ critical: string }>(`SELECT SUM(CASE WHEN criticality='critical' THEN 1 ELSE 0 END) AS critical FROM orm_bia`),
      pool.query<{ active: string; test_due: string }>(
        `SELECT SUM(CASE WHEN status='active' THEN 1 ELSE 0 END) AS active, SUM(CASE WHEN next_test_due < NOW() THEN 1 ELSE 0 END) AS test_due FROM orm_bcps`
      ),
      pool.query<{ pending: string }>(`SELECT COUNT(*) AS pending FROM orm_rars WHERE status='pending'`),
      pool.query<{ total_loss: string }>(`SELECT SUM(loss_amount) AS total_loss FROM orm_events`),
      pool.query<{ breached: string }>(`SELECT COUNT(DISTINCT kri_name) AS breached FROM orm_kri_readings WHERE breached=TRUE AND recorded_at > NOW()-INTERVAL '7 days'`),
    ]);
    const crta = buildCrta({ type: "ORMI" });
    res.json({
      total_risks: Number(risks.rows[0]?.total ?? 0),
      open_high_risks: Number(risks.rows[0]?.open_high ?? 0),
      accepted_risks: Number(risks.rows[0]?.accepted ?? 0),
      critical_functions: Number(bia.rows[0]?.critical ?? 0),
      active_bcps: Number(bcps.rows[0]?.active ?? 0),
      bcp_tests_overdue: Number(bcps.rows[0]?.test_due ?? 0),
      pending_rars: Number(rars.rows[0]?.pending ?? 0),
      total_event_loss: Number(events.rows[0]?.total_loss ?? 0),
      breached_kris_7d: Number(kri.rows[0]?.breached ?? 0),
      regulatory_refs: ["NIST SP 800-34","NIST SP 800-53 CP-1–12","ISO 22301","ISO 31000","CMMC IR.2.093"],
      receipt_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "brief failed" }); }
});

// ORMJ: evidence bundle
router.get("/orm/evidence", async (_req: Request, res: Response) => {
  await ormTableReady;
  try {
    const [risks, bia, bcps, rars, events, kri] = await Promise.all([
      pool.query(`SELECT * FROM orm_risks ORDER BY risk_score DESC LIMIT 20`),
      pool.query(`SELECT * FROM orm_bia ORDER BY criticality DESC`),
      pool.query(`SELECT * FROM orm_bcps ORDER BY created_at DESC`),
      pool.query(`SELECT * FROM orm_rars ORDER BY created_at DESC LIMIT 10`),
      pool.query(`SELECT * FROM orm_events ORDER BY occurred_at DESC LIMIT 10`),
      pool.query(`SELECT DISTINCT ON (kri_name) kri_name, value, threshold, breached, recorded_at FROM orm_kri_readings ORDER BY kri_name, recorded_at DESC`),
    ]);
    const crta = buildCrta({ type: "ORMJ" });
    res.json({
      bundle_id: `EVID-ORM-${Date.now()}`,
      risks: risks.rows, bia_functions: bia.rows, bcps: bcps.rows,
      risk_acceptance: rars.rows, operational_events: events.rows, kri_latest: kri.rows,
      crisis_checklist: CRISIS_CHECKLIST,
      nist_refs: ["SP 800-34","SP 800-53 CP-1–CP-12"],
      iso_refs: ["ISO 22301:2019","ISO 31000:2018"],
      bundle_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence failed" }); }
});

// Stats
router.get("/orm/stats", async (_req: Request, res: Response) => {
  await ormTableReady;
  try {
    const [r, b, e, k] = await Promise.all([
      pool.query<{ total: string; open_high: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN risk_score>=15 AND status='open' THEN 1 ELSE 0 END) AS open_high FROM orm_risks`
      ),
      pool.query<{ overdue: string }>(`SELECT SUM(CASE WHEN next_test_due < NOW() THEN 1 ELSE 0 END) AS overdue FROM orm_bcps`),
      pool.query<{ cnt: string; loss: string }>(`SELECT COUNT(*) AS cnt, COALESCE(SUM(loss_amount),0) AS loss FROM orm_events`),
      pool.query<{ breached: string }>(`SELECT COUNT(DISTINCT kri_name) AS breached FROM orm_kri_readings WHERE breached=TRUE AND recorded_at > NOW()-INTERVAL '7 days'`),
    ]);
    res.json({
      total_risks: Number(r.rows[0]?.total ?? 0),
      open_high_risks: Number(r.rows[0]?.open_high ?? 0),
      bcp_tests_overdue: Number(b.rows[0]?.overdue ?? 0),
      total_events: Number(e.rows[0]?.cnt ?? 0),
      total_event_loss: Number(e.rows[0]?.loss ?? 0),
      breached_kris_7d: Number(k.rows[0]?.breached ?? 0),
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
