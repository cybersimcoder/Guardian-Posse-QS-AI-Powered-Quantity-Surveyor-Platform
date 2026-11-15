import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-SRA — Security Risk Assessment  GP-#2635–#2644 · GP-NP-170
 * ─────────────────────────────────────────────────────────────────────────────
 * Structured security risk assessment lifecycle: asset risk scoping,
 * threat scenario library (15 seeded), control effectiveness scorer,
 * likelihood × impact matrix engine, residual risk calculator,
 * risk acceptance workflow, risk treatment planner, risk review cadence
 * tracker, stakeholder risk brief, CRTA-sealed risk assessment pack.
 *
 * Inventions:
 *   SRAA (GP-#2635) Asset Risk Scoping               — scope boundaries + criticality
 *   SRAB (GP-#2636) Threat Scenario Library          — 15 seeded threat scenarios
 *   SRAC (GP-#2637) Control Effectiveness Scorer     — control → maturity 0–5
 *   SRAD (GP-#2638) Likelihood × Impact Matrix       — NIST 5×5 likelihood/impact scoring
 *   SRAE (GP-#2639) Residual Risk Calculator         — inherent − control credit = residual
 *   SRAF (GP-#2640) Risk Acceptance Workflow         — RAR approve/deny queue
 *   SRAG (GP-#2641) Risk Treatment Planner           — mitigate/transfer/avoid/accept per risk
 *   SRAH (GP-#2642) Risk Review Cadence Tracker      — 90-day cycle reviewer
 *   SRAI (GP-#2643) Stakeholder Risk Brief           — CRTA-sealed exec brief
 *   SRAJ (GP-#2644) Risk Assessment Evidence Bundle  — CRTA-sealed full pack
 *   SRAQ-CR         CRTA-sealed SRA receipt
 *
 * Regulatory: NIST SP 800-30 Rev1, NIST SP 800-39, ISO 27005:2022,
 *   CMMC L2 RA.2.141/RA.3.145, NIST SP 800-53 RA-3/RA-5, FAIR model,
 *   DoD Risk Management Framework (RMF) Step 3 — Categorize.
 *
 * Patent: GP-NP-170 (preparing). TOTAL_INVENTIONS = 1,349+ (adding 10).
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
  return `SRA-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── SRAB: 15 seeded threat scenarios ─────────────────────────────────────────
const THREAT_SCENARIOS: { id: string; name: string; category: string; threat_source: string; likelihood: number; impact: number }[] = [
  { id: "TS-001", name: "Ransomware via Phishing",              category: "Malware",            threat_source: "Criminal Group",   likelihood: 4, impact: 5 },
  { id: "TS-002", name: "Insider Data Exfiltration",            category: "Insider Threat",     threat_source: "Malicious Insider",likelihood: 2, impact: 5 },
  { id: "TS-003", name: "Supply Chain Software Compromise",     category: "Supply Chain",       threat_source: "Nation-State",     likelihood: 2, impact: 5 },
  { id: "TS-004", name: "Credential Theft via Brute Force",    category: "Credential Access",  threat_source: "Criminal Group",   likelihood: 4, impact: 4 },
  { id: "TS-005", name: "Zero-Day Exploit on Public App",       category: "Exploitation",       threat_source: "Nation-State",     likelihood: 2, impact: 5 },
  { id: "TS-006", name: "DDoS Attack on Critical Services",     category: "Availability",       threat_source: "Hacktivist",       likelihood: 3, impact: 3 },
  { id: "TS-007", name: "Watering Hole Web Attack",             category: "Social Engineering", threat_source: "Criminal Group",   likelihood: 2, impact: 4 },
  { id: "TS-008", name: "Physical USB Drop Attack",             category: "Physical",           threat_source: "Adversary",        likelihood: 2, impact: 3 },
  { id: "TS-009", name: "Cloud Misconfiguration Exposure",      category: "Configuration",      threat_source: "Accidental",       likelihood: 4, impact: 4 },
  { id: "TS-010", name: "OT/SCADA Network Intrusion",          category: "OT Security",        threat_source: "Nation-State",     likelihood: 2, impact: 5 },
  { id: "TS-011", name: "Unpatched Vulnerability Exploitation", category: "Exploitation",       threat_source: "Criminal Group",   likelihood: 4, impact: 4 },
  { id: "TS-012", name: "Man-in-the-Middle on Unencrypted Link",category: "Network",           threat_source: "Adversary",        likelihood: 3, impact: 3 },
  { id: "TS-013", name: "Social Engineering Help Desk Reset",   category: "Social Engineering", threat_source: "Criminal Group",   likelihood: 3, impact: 4 },
  { id: "TS-014", name: "Account Takeover via Credential Stuffing",category: "Credential Access",threat_source: "Criminal Group",  likelihood: 4, impact: 3 },
  { id: "TS-015", name: "Malicious Insider System Sabotage",   category: "Insider Threat",     threat_source: "Malicious Insider",likelihood: 1, impact: 5 },
];

// ── Table bootstrap ───────────────────────────────────────────────────────────
export const sraTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS sra_scopes (
        id              SERIAL PRIMARY KEY,
        scope_id        TEXT NOT NULL UNIQUE,
        name            TEXT NOT NULL,
        description     TEXT,
        criticality     TEXT NOT NULL DEFAULT 'medium',  -- low|medium|high|critical
        asset_types     TEXT[],
        boundary        TEXT,
        assessment_date DATE NOT NULL DEFAULT CURRENT_DATE,
        reviewer        TEXT,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS sra_control_scores (
        id              SERIAL PRIMARY KEY,
        score_id        TEXT NOT NULL UNIQUE,
        scope_id        TEXT NOT NULL,
        control_id      TEXT NOT NULL,
        maturity        INTEGER NOT NULL DEFAULT 1 CHECK (maturity BETWEEN 0 AND 5),  -- CMMC 0-5 maturity levels
        implementation  TEXT NOT NULL DEFAULT 'partial',  -- none|partial|full|optimized
        evidence_ref    TEXT,
        notes           TEXT,
        receipt_crta    TEXT,
        assessed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS sra_risk_scores (
        id              SERIAL PRIMARY KEY,
        risk_id         TEXT NOT NULL UNIQUE,
        scope_id        TEXT NOT NULL,
        scenario_id     TEXT,
        scenario_name   TEXT NOT NULL,
        likelihood      INTEGER NOT NULL CHECK (likelihood BETWEEN 1 AND 5),
        impact          INTEGER NOT NULL CHECK (impact BETWEEN 1 AND 5),
        inherent_score  INTEGER GENERATED ALWAYS AS (likelihood * impact) STORED,
        control_credit  INTEGER NOT NULL DEFAULT 0 CHECK (control_credit BETWEEN 0 AND 25),
        residual_score  INTEGER GENERATED ALWAYS AS (GREATEST(0, likelihood * impact - control_credit)) STORED,
        risk_level      TEXT,  -- set by trigger/update logic
        receipt_crta    TEXT,
        assessed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS sra_rars (
        id              SERIAL PRIMARY KEY,
        rar_id          TEXT NOT NULL UNIQUE,
        risk_id         TEXT NOT NULL,
        requestor       TEXT,
        justification   TEXT,
        status          TEXT NOT NULL DEFAULT 'pending',  -- pending|approved|denied
        approver        TEXT,
        expiry_date     DATE,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        decided_at      TIMESTAMPTZ
      );
      CREATE TABLE IF NOT EXISTS sra_treatment_plans (
        id              SERIAL PRIMARY KEY,
        treatment_id    TEXT NOT NULL UNIQUE,
        risk_id         TEXT NOT NULL,
        treatment       TEXT NOT NULL DEFAULT 'mitigate',  -- mitigate|transfer|avoid|accept
        description     TEXT,
        owner           TEXT,
        target_date     DATE,
        cost_estimate   TEXT,
        status          TEXT NOT NULL DEFAULT 'planned',  -- planned|in_progress|complete
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS sra_review_cadence (
        id              SERIAL PRIMARY KEY,
        review_id       TEXT NOT NULL UNIQUE,
        scope_id        TEXT NOT NULL,
        reviewer        TEXT NOT NULL,
        review_date     DATE NOT NULL DEFAULT CURRENT_DATE,
        next_review     DATE NOT NULL,
        findings_count  INTEGER DEFAULT 0,
        status          TEXT NOT NULL DEFAULT 'completed',  -- scheduled|completed|overdue
        notes           TEXT,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS sra_scopes_crit_idx     ON sra_scopes (criticality);
      CREATE INDEX IF NOT EXISTS sra_ctrl_scope_idx      ON sra_control_scores (scope_id);
      CREATE INDEX IF NOT EXISTS sra_risk_scope_idx      ON sra_risk_scores (scope_id);
      CREATE INDEX IF NOT EXISTS sra_risk_residual_idx   ON sra_risk_scores (residual_score DESC);
      CREATE INDEX IF NOT EXISTS sra_rars_status_idx     ON sra_rars (status);
      CREATE INDEX IF NOT EXISTS sra_treatment_risk_idx  ON sra_treatment_plans (risk_id);
      CREATE INDEX IF NOT EXISTS sra_review_scope_idx    ON sra_review_cadence (scope_id);
    `);
    console.log("[SRA] tables ready");
  } catch (err) {
    console.error("[SRA] table bootstrap error:", err);
  }
})();

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/sra/spec", (_req, res) => {
  res.json({
    family: "FAM-SRA", name: "Security Risk Assessment", patent: "GP-NP-170 (preparing)",
    inventions: [
      { id: "SRAA", gp: "GP-#2635", name: "Asset Risk Scoping",           route: "GET/POST /sra/scopes" },
      { id: "SRAB", gp: "GP-#2636", name: "Threat Scenario Library",      route: "GET /sra/scenarios" },
      { id: "SRAC", gp: "GP-#2637", name: "Control Effectiveness Scorer", route: "GET/POST /sra/controls" },
      { id: "SRAD", gp: "GP-#2638", name: "Likelihood × Impact Matrix",   route: "POST /sra/score" },
      { id: "SRAE", gp: "GP-#2639", name: "Residual Risk Calculator",     route: "GET /sra/risks" },
      { id: "SRAF", gp: "GP-#2640", name: "Risk Acceptance Workflow",     route: "GET/POST /sra/rars" },
      { id: "SRAG", gp: "GP-#2641", name: "Risk Treatment Planner",       route: "GET/POST /sra/treatments" },
      { id: "SRAH", gp: "GP-#2642", name: "Risk Review Cadence Tracker",  route: "GET/POST /sra/reviews" },
      { id: "SRAI", gp: "GP-#2643", name: "Stakeholder Risk Brief",       route: "GET /sra/brief" },
      { id: "SRAJ", gp: "GP-#2644", name: "Risk Assessment Evidence",     route: "GET /sra/evidence" },
    ],
    threat_scenarios: THREAT_SCENARIOS.length,
    regulatory: ["NIST SP 800-30 Rev1","NIST SP 800-39","ISO 27005:2022","CMMC L2 RA.2.141","RMF Step 3"],
  });
});

// SRAA: scoping
router.post("/sra/scopes", async (req: Request, res: Response) => {
  await sraTableReady;
  const { name, description, criticality = "medium", asset_types = [], boundary, reviewer } = req.body as {
    name?: string; description?: string; criticality?: string; asset_types?: string[]; boundary?: string; reviewer?: string;
  };
  if (!name) return void res.status(400).json({ error: "name required" });
  const scopeId = `SRA-${sha256(name + (reviewer ?? "")).slice(0,10).toUpperCase()}`;
  const crta    = buildCrta({ scopeId, name, criticality });
  try {
    await pool.query(`
      INSERT INTO sra_scopes (scope_id, name, description, criticality, asset_types, boundary, reviewer, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (scope_id) DO NOTHING`,
      [scopeId, name, description ?? null, criticality, asset_types, boundary ?? null, reviewer ?? null, crta]
    );
    res.json({ scope_id: scopeId, name, criticality, receipt_crta: crta, nist_ref: "SP 800-30 Rev1 Step 2 (Prepare for Assessment)" });
  } catch { res.status(500).json({ error: "scope creation failed" }); }
});

router.get("/sra/scopes", async (_req: Request, res: Response) => {
  await sraTableReady;
  try {
    const r = await pool.query(`SELECT s.*, (SELECT COUNT(*) FROM sra_risk_scores WHERE scope_id=s.scope_id) AS risk_count FROM sra_scopes s ORDER BY s.criticality DESC, s.created_at DESC LIMIT 20`);
    res.json({ scopes: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// SRAB: threat scenarios
router.get("/sra/scenarios", (req: Request, res: Response) => {
  const category = req.query.category as string | undefined;
  let result = THREAT_SCENARIOS;
  if (category) result = result.filter(s => s.category.toLowerCase().includes(category.toLowerCase()));
  const categories: Record<string, number> = {};
  THREAT_SCENARIOS.forEach(s => { categories[s.category] = (categories[s.category] ?? 0) + 1; });
  res.json({ scenarios: result, total: result.length, by_category: categories });
});

// SRAC: control effectiveness
router.post("/sra/controls", async (req: Request, res: Response) => {
  await sraTableReady;
  const { scope_id, control_id, maturity = 1, implementation = "partial", evidence_ref, notes } = req.body as {
    scope_id?: string; control_id?: string; maturity?: number; implementation?: string; evidence_ref?: string; notes?: string;
  };
  if (!scope_id || !control_id) return void res.status(400).json({ error: "scope_id and control_id required" });
  if (maturity < 0 || maturity > 5) return void res.status(400).json({ error: "maturity must be 0–5" });
  const scoreId = `CTRL-${sha256(scope_id + control_id).slice(0,10).toUpperCase()}`;
  const crta    = buildCrta({ scoreId, scopeId: scope_id, controlId: control_id, maturity });
  try {
    await pool.query(`
      INSERT INTO sra_control_scores (score_id, scope_id, control_id, maturity, implementation, evidence_ref, notes, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      ON CONFLICT (score_id) DO UPDATE SET maturity=EXCLUDED.maturity, implementation=EXCLUDED.implementation`,
      [scoreId, scope_id, control_id, maturity, implementation, evidence_ref ?? null, notes ?? null, crta]
    );
    const creditPct = Math.round(maturity / 5 * 100);
    res.json({ score_id: scoreId, control_id, maturity, implementation, credit_pct: creditPct, receipt_crta: crta, cmmc_ref: "CMMC Practice maturity 0-5" });
  } catch { res.status(500).json({ error: "control score failed" }); }
});

router.get("/sra/controls/:scopeId", async (req: Request, res: Response) => {
  await sraTableReady;
  try {
    const r = await pool.query(`SELECT * FROM sra_control_scores WHERE scope_id=$1 ORDER BY maturity ASC`, [req.params.scopeId]);
    const avgMaturity = r.rows.length > 0 ? (r.rows.reduce((s: number, x: { maturity: number }) => s + x.maturity, 0) / r.rows.length).toFixed(1) : 0;
    res.json({ scope_id: req.params.scopeId, controls: r.rows, avg_maturity: Number(avgMaturity) });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// SRAD + SRAE: score + residual
router.post("/sra/score", async (req: Request, res: Response) => {
  await sraTableReady;
  const { scope_id, scenario_id, scenario_name, likelihood, impact, control_credit = 0 } = req.body as {
    scope_id?: string; scenario_id?: string; scenario_name?: string;
    likelihood?: number; impact?: number; control_credit?: number;
  };
  if (!scope_id || !scenario_name) return void res.status(400).json({ error: "scope_id and scenario_name required" });
  const L = Math.max(1, Math.min(5, Number(likelihood ?? 3)));
  const I = Math.max(1, Math.min(5, Number(impact ?? 3)));
  const inherent = L * I;
  const credit   = Math.max(0, Math.min(inherent, Number(control_credit)));
  const residual = inherent - credit;
  const level    = residual >= 20 ? "Very High" : residual >= 12 ? "High" : residual >= 6 ? "Moderate" : residual >= 3 ? "Low" : "Very Low";
  const riskId   = `RISK-${Date.now()}`;
  const crta     = buildCrta({ riskId, scopeId: scope_id, inherent, residual, level });
  try {
    await pool.query(`
      INSERT INTO sra_risk_scores (risk_id, scope_id, scenario_id, scenario_name, likelihood, impact, control_credit, risk_level, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [riskId, scope_id, scenario_id ?? null, scenario_name, L, I, credit, level, crta]
    );
    res.json({
      risk_id: riskId, scope_id, scenario_name,
      likelihood: L, impact: I, inherent_score: inherent,
      control_credit: credit, residual_score: residual, risk_level: level,
      receipt_crta: crta, nist_ref: "SP 800-30 Rev1 Step 3 (Conduct Assessment) — 5×5 matrix",
    });
  } catch { res.status(500).json({ error: "risk scoring failed" }); }
});

router.get("/sra/risks", async (req: Request, res: Response) => {
  await sraTableReady;
  const scope_id = req.query.scope_id as string | undefined;
  const level    = req.query.level as string | undefined;
  const limit    = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const where: string[] = [];
    const vals: unknown[] = [];
    if (scope_id) { vals.push(scope_id); where.push(`scope_id=$${vals.length}`); }
    if (level)    { vals.push(level);    where.push(`risk_level=$${vals.length}`); }
    vals.push(limit);
    const r = await pool.query(
      `SELECT * FROM sra_risk_scores ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY residual_score DESC LIMIT $${vals.length}`, vals
    );
    const byLevel: Record<string, number> = {};
    r.rows.forEach((x: { risk_level: string }) => { byLevel[x.risk_level] = (byLevel[x.risk_level] ?? 0) + 1; });
    res.json({ risks: r.rows, by_level: byLevel, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// SRAF: risk acceptance
router.post("/sra/rars", async (req: Request, res: Response) => {
  await sraTableReady;
  const { risk_id, requestor, justification, expiry_date } = req.body as {
    risk_id?: string; requestor?: string; justification?: string; expiry_date?: string;
  };
  if (!risk_id) return void res.status(400).json({ error: "risk_id required" });
  const rarId = `RAR-${Date.now()}`;
  const crta  = buildCrta({ rarId, riskId: risk_id, requestor });
  try {
    await pool.query(`
      INSERT INTO sra_rars (rar_id, risk_id, requestor, justification, expiry_date, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6)`,
      [rarId, risk_id, requestor ?? null, justification ?? null, expiry_date ?? null, crta]
    );
    res.json({ rar_id: rarId, risk_id, status: "pending", receipt_crta: crta });
  } catch { res.status(500).json({ error: "RAR creation failed" }); }
});

router.get("/sra/rars", async (_req: Request, res: Response) => {
  await sraTableReady;
  try {
    const r = await pool.query(`SELECT * FROM sra_rars ORDER BY created_at DESC LIMIT 20`);
    res.json({ rars: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

router.patch("/sra/rars/:id", async (req: Request, res: Response) => {
  await sraTableReady;
  const { status, approver } = req.body as { status?: string; approver?: string };
  const crta = buildCrta({ type: "SRAF-decide", rarId: req.params.id, status });
  try {
    await pool.query(
      `UPDATE sra_rars SET status=COALESCE($1,status), approver=COALESCE($2,approver), decided_at=NOW(), receipt_crta=$3 WHERE rar_id=$4`,
      [status ?? null, approver ?? null, crta, req.params.id]
    );
    res.json({ ok: true, rar_id: req.params.id, status, receipt_crta: crta });
  } catch { res.status(500).json({ error: "update failed" }); }
});

// SRAG: treatment plans
router.post("/sra/treatments", async (req: Request, res: Response) => {
  await sraTableReady;
  const { risk_id, treatment = "mitigate", description, owner, target_date, cost_estimate } = req.body as {
    risk_id?: string; treatment?: string; description?: string; owner?: string; target_date?: string; cost_estimate?: string;
  };
  const treatments = ["mitigate","transfer","avoid","accept"];
  if (!risk_id) return void res.status(400).json({ error: "risk_id required" });
  if (!treatments.includes(treatment)) return void res.status(400).json({ error: `treatment must be: ${treatments.join("|")}` });
  const treatId = `TRT-${Date.now()}`;
  const crta    = buildCrta({ treatId, riskId: risk_id, treatment });
  try {
    await pool.query(`
      INSERT INTO sra_treatment_plans (treatment_id, risk_id, treatment, description, owner, target_date, cost_estimate, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [treatId, risk_id, treatment, description ?? null, owner ?? null, target_date ?? null, cost_estimate ?? null, crta]
    );
    res.json({ treatment_id: treatId, risk_id, treatment, receipt_crta: crta, iso_ref: "ISO 27005:2022 §10 (Risk Treatment)" });
  } catch { res.status(500).json({ error: "treatment creation failed" }); }
});

router.get("/sra/treatments", async (_req: Request, res: Response) => {
  await sraTableReady;
  try {
    const r = await pool.query(`SELECT * FROM sra_treatment_plans ORDER BY created_at DESC LIMIT 20`);
    const byTreatment: Record<string, number> = {};
    r.rows.forEach((t: { treatment: string }) => { byTreatment[t.treatment] = (byTreatment[t.treatment] ?? 0) + 1; });
    res.json({ plans: r.rows, by_treatment: byTreatment });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// SRAH: review cadence
router.post("/sra/reviews", async (req: Request, res: Response) => {
  await sraTableReady;
  const { scope_id, reviewer, findings_count = 0, notes, days_until_next = 90 } = req.body as {
    scope_id?: string; reviewer?: string; findings_count?: number; notes?: string; days_until_next?: number;
  };
  if (!scope_id || !reviewer) return void res.status(400).json({ error: "scope_id and reviewer required" });
  const revId = `REV-${Date.now()}`;
  const nextDate = new Date();
  nextDate.setDate(nextDate.getDate() + Number(days_until_next));
  const crta = buildCrta({ revId, scopeId: scope_id, reviewer });
  try {
    await pool.query(`
      INSERT INTO sra_review_cadence (review_id, scope_id, reviewer, next_review, findings_count, notes, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [revId, scope_id, reviewer, nextDate.toISOString().split("T")[0], findings_count, notes ?? null, crta]
    );
    res.json({ review_id: revId, scope_id, reviewer, next_review: nextDate.toISOString().split("T")[0], receipt_crta: crta });
  } catch { res.status(500).json({ error: "review creation failed" }); }
});

router.get("/sra/reviews", async (_req: Request, res: Response) => {
  await sraTableReady;
  try {
    const r = await pool.query(`SELECT r.*, s.name AS scope_name FROM sra_review_cadence r LEFT JOIN sra_scopes s ON s.scope_id=r.scope_id ORDER BY r.next_review ASC LIMIT 20`);
    const overdue = r.rows.filter((x: { next_review: string }) => new Date(x.next_review) < new Date()).length;
    res.json({ reviews: r.rows, overdue_count: overdue });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// SRAI: brief
router.get("/sra/brief", async (_req: Request, res: Response) => {
  await sraTableReady;
  try {
    const [scopes, risks, rars, treatments] = await Promise.all([
      pool.query<{ total: string; critical: string }>(`SELECT COUNT(*) AS total, SUM(CASE WHEN criticality='critical' THEN 1 ELSE 0 END) AS critical FROM sra_scopes`),
      pool.query<{ total: string; very_high: string; high: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN risk_level='Very High' THEN 1 ELSE 0 END) AS very_high, SUM(CASE WHEN risk_level='High' THEN 1 ELSE 0 END) AS high FROM sra_risk_scores`
      ),
      pool.query<{ pending: string }>(`SELECT SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending FROM sra_rars`),
      pool.query<{ planned: string; complete: string }>(`SELECT SUM(CASE WHEN status='planned' THEN 1 ELSE 0 END) AS planned, SUM(CASE WHEN status='complete' THEN 1 ELSE 0 END) AS complete FROM sra_treatment_plans`),
    ]);
    const crta = buildCrta({ type: "SRAI" });
    res.json({
      total_scopes: Number(scopes.rows[0]?.total ?? 0),
      critical_scopes: Number(scopes.rows[0]?.critical ?? 0),
      total_risks: Number(risks.rows[0]?.total ?? 0),
      very_high_risks: Number(risks.rows[0]?.very_high ?? 0),
      high_risks: Number(risks.rows[0]?.high ?? 0),
      pending_rars: Number(rars.rows[0]?.pending ?? 0),
      planned_treatments: Number(treatments.rows[0]?.planned ?? 0),
      completed_treatments: Number(treatments.rows[0]?.complete ?? 0),
      threat_scenarios_seeded: THREAT_SCENARIOS.length,
      regulatory_refs: ["NIST SP 800-30 Rev1","NIST SP 800-39","ISO 27005:2022","CMMC L2 RA.2.141"],
      receipt_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "brief failed" }); }
});

// SRAJ: evidence bundle
router.get("/sra/evidence", async (_req: Request, res: Response) => {
  await sraTableReady;
  try {
    const [scopes, risks, rars, treatments, reviews] = await Promise.all([
      pool.query(`SELECT * FROM sra_scopes ORDER BY created_at DESC LIMIT 10`),
      pool.query(`SELECT * FROM sra_risk_scores ORDER BY residual_score DESC LIMIT 20`),
      pool.query(`SELECT * FROM sra_rars ORDER BY created_at DESC LIMIT 10`),
      pool.query(`SELECT * FROM sra_treatment_plans ORDER BY created_at DESC LIMIT 10`),
      pool.query(`SELECT * FROM sra_review_cadence ORDER BY next_review ASC LIMIT 5`),
    ]);
    const crta = buildCrta({ type: "SRAJ" });
    res.json({
      bundle_id: `EVID-SRA-${Date.now()}`,
      scopes: scopes.rows, risk_scores: risks.rows,
      risk_acceptance_requests: rars.rows, treatment_plans: treatments.rows, review_cadence: reviews.rows,
      threat_scenarios: THREAT_SCENARIOS,
      regulatory_refs: ["NIST SP 800-30 Rev1","NIST SP 800-39","ISO 27005:2022","CMMC L2 RA.2.141","RMF Step 3"],
      bundle_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence failed" }); }
});

// Stats
router.get("/sra/stats", async (_req: Request, res: Response) => {
  await sraTableReady;
  try {
    const [scopes, risks, rars, treatments] = await Promise.all([
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM sra_scopes`),
      pool.query<{ total: string; very_high: string; high: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN risk_level='Very High' THEN 1 ELSE 0 END) AS very_high, SUM(CASE WHEN risk_level='High' THEN 1 ELSE 0 END) AS high FROM sra_risk_scores`
      ),
      pool.query<{ pending: string }>(`SELECT SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending FROM sra_rars`),
      pool.query<{ planned: string }>(`SELECT SUM(CASE WHEN status='planned' THEN 1 ELSE 0 END) AS planned FROM sra_treatment_plans`),
    ]);
    res.json({
      total_scopes: Number(scopes.rows[0]?.total ?? 0),
      total_risks: Number(risks.rows[0]?.total ?? 0),
      very_high_risks: Number(risks.rows[0]?.very_high ?? 0),
      high_risks: Number(risks.rows[0]?.high ?? 0),
      pending_rars: Number(rars.rows[0]?.pending ?? 0),
      planned_treatments: Number(treatments.rows[0]?.planned ?? 0),
      seeded_scenarios: THREAT_SCENARIOS.length,
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
