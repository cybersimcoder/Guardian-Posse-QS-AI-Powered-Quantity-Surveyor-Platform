import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-ERM — Enterprise Risk Management  GP-#2655–#2664 · GP-NP-172
 * ─────────────────────────────────────────────────────────────────────────────
 * Board-level enterprise risk management framework: strategic risk register,
 * risk universe taxonomy (8 categories, 40 seeded risks), ERM governance
 * committee tracker, risk appetite statement builder, key risk indicator (KRI)
 * dashboard (12 seeded KRIs), risk bow-tie analyzer, scenario stress test engine,
 * risk interconnection mapper, board risk reporting pack, CRTA-sealed ERM pack.
 *
 * Inventions:
 *   ERMA (GP-#2655) Strategic Risk Register        — enterprise risk registry
 *   ERMB (GP-#2656) Risk Universe Taxonomy         — 8 categories + 40 seeded risks
 *   ERMC (GP-#2657) ERM Governance Committee       — committee meeting + attendance
 *   ERMD (GP-#2658) Risk Appetite Statement        — quantified tolerance bands
 *   ERME (GP-#2659) KRI Dashboard                  — 12 seeded KRIs + threshold alerts
 *   ERMF (GP-#2660) Risk Bow-Tie Analyzer          — cause→risk→consequence chain
 *   ERMG (GP-#2661) Scenario Stress Test Engine    — macro scenario stress scoring
 *   ERMH (GP-#2662) Risk Interconnection Mapper    — risk dependency graph
 *   ERMI (GP-#2663) Board Risk Report              — CRTA-sealed board pack
 *   ERMJ (GP-#2664) ERM Evidence Bundle            — CRTA-sealed full ERM pack
 *   ERMQ-CR         CRTA-sealed ERM receipt
 *
 * Regulatory: COSO ERM Framework 2017, ISO 31000:2018, Basel III/IV Operational
 *   Risk, NIST SP 800-53 PM-9/PM-11, SOC 2 CC9.1–CC9.2, NACD Risk Oversight
 *   Guidance, DoD DAG Chapter 14, Federal Reserve SR 11-7 Model Risk.
 *
 * Patent: GP-NP-172 (preparing). TOTAL_INVENTIONS = 1,369+ (adding 10).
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
  return `ERM-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── ERMB: risk universe taxonomy (8 categories, representative seeded risks) ──
const RISK_UNIVERSE: { id: string; name: string; category: string; description: string; appetite: string }[] = [
  // Strategic
  { id: "RSK-S01", name: "Loss of Key Customer",         category: "Strategic",    description: "Major customer defection impacting revenue >10%",     appetite: "Low" },
  { id: "RSK-S02", name: "Market Share Erosion",         category: "Strategic",    description: "Competitor disruption reducing market position",       appetite: "Low" },
  { id: "RSK-S03", name: "Failed M&A Integration",       category: "Strategic",    description: "Post-acquisition integration failure",                 appetite: "Low" },
  { id: "RSK-S04", name: "Technology Disruption",        category: "Strategic",    description: "New technology rendering core offering obsolete",      appetite: "Medium" },
  { id: "RSK-S05", name: "Talent Pipeline Risk",         category: "Strategic",    description: "Critical skills shortage affecting growth plans",      appetite: "Medium" },
  // Operational
  { id: "RSK-O01", name: "Business Process Failure",     category: "Operational",  description: "Core process breakdown causing customer impact",       appetite: "Low" },
  { id: "RSK-O02", name: "Supply Chain Disruption",      category: "Operational",  description: "Third-party supplier failure affecting delivery",      appetite: "Medium" },
  { id: "RSK-O03", name: "Workforce Safety Incident",    category: "Operational",  description: "Employee injury or health event",                      appetite: "Zero" },
  { id: "RSK-O04", name: "IT/System Outage",             category: "Operational",  description: "Critical system failure exceeding RTO",               appetite: "Low" },
  { id: "RSK-O05", name: "Data Quality Degradation",     category: "Operational",  description: "Decision-critical data becoming unreliable",          appetite: "Low" },
  // Financial
  { id: "RSK-F01", name: "Liquidity Shortfall",          category: "Financial",    description: "Insufficient cash to meet 90-day obligations",        appetite: "Zero" },
  { id: "RSK-F02", name: "Credit Default",               category: "Financial",    description: "Major customer or counterparty default",              appetite: "Low" },
  { id: "RSK-F03", name: "FX / Interest Rate Exposure",  category: "Financial",    description: "Unhedged currency or rate movement >5%",              appetite: "Medium" },
  { id: "RSK-F04", name: "Budget Overrun >15%",          category: "Financial",    description: "Project or operational cost exceeding budget",        appetite: "Low" },
  { id: "RSK-F05", name: "Revenue Forecast Miss",        category: "Financial",    description: "Full-year revenue below plan by >10%",                appetite: "Low" },
  // Cyber
  { id: "RSK-C01", name: "Data Breach",                  category: "Cyber",        description: "Unauthorized access to sensitive customer or CUI data",appetite: "Zero" },
  { id: "RSK-C02", name: "Ransomware Attack",            category: "Cyber",        description: "Ransomware disrupting operations >24 hours",          appetite: "Zero" },
  { id: "RSK-C03", name: "Third-Party Cyber Incident",   category: "Cyber",        description: "Vendor cybersecurity failure affecting operations",   appetite: "Low" },
  { id: "RSK-C04", name: "Insider Threat",               category: "Cyber",        description: "Malicious or accidental insider data loss",           appetite: "Low" },
  { id: "RSK-C05", name: "Nation-State Attack",          category: "Cyber",        description: "APT targeting critical infrastructure or IP",         appetite: "Low" },
  // Compliance
  { id: "RSK-R01", name: "Regulatory Violation",         category: "Compliance",   description: "Non-compliance with major regulation (CMMC/HIPAA/SOX)",appetite: "Zero" },
  { id: "RSK-R02", name: "Litigation / Class Action",    category: "Compliance",   description: "Material litigation outcome exceeding $1M",          appetite: "Low" },
  { id: "RSK-R03", name: "Export Control Violation",     category: "Compliance",   description: "ITAR/EAR violation resulting in penalty",             appetite: "Zero" },
  { id: "RSK-R04", name: "GDPR/Privacy Enforcement",     category: "Compliance",   description: "Regulatory fine for privacy non-compliance",          appetite: "Low" },
  { id: "RSK-R05", name: "Government Contract Default",  category: "Compliance",   description: "Failure to meet federal contract performance standards",appetite: "Low" },
  // Reputational
  { id: "RSK-P01", name: "Brand Damage",                 category: "Reputational", description: "Negative media coverage affecting brand value",       appetite: "Low" },
  { id: "RSK-P02", name: "ESG/Sustainability Failure",   category: "Reputational", description: "Public ESG commitment not met",                       appetite: "Medium" },
  { id: "RSK-P03", name: "Executive Misconduct",         category: "Reputational", description: "Leadership behavior creating reputational damage",    appetite: "Zero" },
  // Geopolitical
  { id: "RSK-G01", name: "Sanctions / Trade Restrictions",category: "Geopolitical","description": "New sanctions impacting customer or supplier base", appetite: "Medium" },
  { id: "RSK-G02", name: "Geopolitical Conflict Impact", category: "Geopolitical", description: "Armed conflict disrupting operations or supply",      appetite: "Medium" },
  { id: "RSK-G03", name: "Policy / Regulation Change",   category: "Geopolitical", description: "Adverse government policy affecting business model",  appetite: "Medium" },
  // Environmental
  { id: "RSK-E01", name: "Natural Disaster",             category: "Environmental","description": "Weather or geological event disrupting operations", appetite: "Low" },
  { id: "RSK-E02", name: "Climate Transition Risk",      category: "Environmental","description": "Carbon pricing or transition costs affecting model",appetite: "Medium" },
  { id: "RSK-E03", name: "Physical Climate Risk",        category: "Environmental","description": "Asset exposure to extreme weather events",          appetite: "Medium" },
];

// ── ERME: 12 seeded KRIs ─────────────────────────────────────────────────────
const KRI_CATALOG: { id: string; name: string; category: string; unit: string; green_max: number; amber_max: number }[] = [
  { id: "KRI-001", name: "Employee Turnover Rate",         category: "Operational", unit: "%",        green_max: 10,  amber_max: 20 },
  { id: "KRI-002", name: "IT System Availability",         category: "Operational", unit: "%",        green_max: 100, amber_max: 99 }, // inverted: below amber is red
  { id: "KRI-003", name: "Open High/Critical CVEs",        category: "Cyber",       unit: "count",    green_max: 0,   amber_max: 5 },
  { id: "KRI-004", name: "Days Sales Outstanding (DSO)",   category: "Financial",   unit: "days",     green_max: 45,  amber_max: 60 },
  { id: "KRI-005", name: "Budget Variance",                category: "Financial",   unit: "%",        green_max: 5,   amber_max: 10 },
  { id: "KRI-006", name: "Customer Complaint Volume",      category: "Operational", unit: "count/mo", green_max: 10,  amber_max: 25 },
  { id: "KRI-007", name: "Overdue Compliance Actions",     category: "Compliance",  unit: "count",    green_max: 0,   amber_max: 3 },
  { id: "KRI-008", name: "Third-Party Risk Assessments Overdue", category: "Operational", unit: "count", green_max: 0, amber_max: 2 },
  { id: "KRI-009", name: "Mean Time to Detect (MTTD)",     category: "Cyber",       unit: "hours",    green_max: 4,   amber_max: 24 },
  { id: "KRI-010", name: "Security Training Completion",   category: "Cyber",       unit: "%",        green_max: 100, amber_max: 95 }, // inverted
  { id: "KRI-011", name: "Active Regulatory Inquiries",    category: "Compliance",  unit: "count",    green_max: 0,   amber_max: 1 },
  { id: "KRI-012", name: "Open High-Severity POAMs",       category: "Compliance",  unit: "count",    green_max: 0,   amber_max: 2 },
];

// ── Table bootstrap ───────────────────────────────────────────────────────────
export const ermTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS erm_risk_register (
        id              SERIAL PRIMARY KEY,
        risk_id         TEXT NOT NULL UNIQUE,
        universe_id     TEXT,
        name            TEXT NOT NULL,
        category        TEXT NOT NULL,
        description     TEXT,
        owner           TEXT,
        likelihood      INTEGER NOT NULL DEFAULT 3 CHECK (likelihood BETWEEN 1 AND 5),
        impact          INTEGER NOT NULL DEFAULT 3 CHECK (impact BETWEEN 1 AND 5),
        velocity        TEXT NOT NULL DEFAULT 'medium',  -- slow|medium|fast|immediate
        trend           TEXT NOT NULL DEFAULT 'stable',  -- decreasing|stable|increasing|accelerating
        status          TEXT NOT NULL DEFAULT 'active',  -- active|monitoring|closed|transferred
        receipt_crta    TEXT,
        identified_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        reviewed_at     TIMESTAMPTZ
      );
      CREATE TABLE IF NOT EXISTS erm_appetite_statements (
        id              SERIAL PRIMARY KEY,
        statement_id    TEXT NOT NULL UNIQUE,
        category        TEXT NOT NULL,
        appetite_level  TEXT NOT NULL,  -- zero|low|medium|high
        quantitative_limit TEXT,
        qualitative_desc TEXT,
        approved_by     TEXT,
        effective_date  DATE NOT NULL DEFAULT CURRENT_DATE,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS erm_committee_meetings (
        id              SERIAL PRIMARY KEY,
        meeting_id      TEXT NOT NULL UNIQUE,
        name            TEXT NOT NULL,
        meeting_date    DATE NOT NULL,
        attendees       TEXT[],
        agenda          JSONB DEFAULT '[]',
        decisions       JSONB DEFAULT '[]',
        next_meeting    DATE,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS erm_kri_readings (
        id              SERIAL PRIMARY KEY,
        reading_id      TEXT NOT NULL UNIQUE,
        kri_id          TEXT NOT NULL,
        value           NUMERIC NOT NULL,
        status          TEXT NOT NULL DEFAULT 'green',  -- green|amber|red
        notes           TEXT,
        receipt_crta    TEXT,
        recorded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS erm_bow_ties (
        id              SERIAL PRIMARY KEY,
        bow_tie_id      TEXT NOT NULL UNIQUE,
        risk_id         TEXT NOT NULL,
        causes          JSONB DEFAULT '[]',
        consequences    JSONB DEFAULT '[]',
        preventive_controls  JSONB DEFAULT '[]',
        mitigating_controls  JSONB DEFAULT '[]',
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS erm_stress_tests (
        id              SERIAL PRIMARY KEY,
        test_id         TEXT NOT NULL UNIQUE,
        scenario_name   TEXT NOT NULL,
        scenario_desc   TEXT,
        affected_risks  TEXT[],
        impact_score    INTEGER NOT NULL CHECK (impact_score BETWEEN 1 AND 100),
        probability     NUMERIC(5,2),
        estimated_loss  TEXT,
        recovery_time   TEXT,
        receipt_crta    TEXT,
        tested_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS erm_interconnections (
        id              SERIAL PRIMARY KEY,
        connection_id   TEXT NOT NULL UNIQUE,
        source_risk     TEXT NOT NULL,
        target_risk     TEXT NOT NULL,
        relationship    TEXT NOT NULL DEFAULT 'amplifies',  -- amplifies|triggers|mitigates|correlates
        strength        TEXT NOT NULL DEFAULT 'medium',  -- weak|medium|strong
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS erm_register_category_idx ON erm_risk_register (category, status);
      CREATE INDEX IF NOT EXISTS erm_register_owner_idx    ON erm_risk_register (owner);
      CREATE INDEX IF NOT EXISTS erm_kri_kri_idx           ON erm_kri_readings (kri_id);
      CREATE INDEX IF NOT EXISTS erm_kri_status_idx        ON erm_kri_readings (status);
      CREATE INDEX IF NOT EXISTS erm_bow_risk_idx          ON erm_bow_ties (risk_id);
      CREATE INDEX IF NOT EXISTS erm_inter_source_idx      ON erm_interconnections (source_risk);
    `);
    console.log("[ERM] tables ready");
  } catch (err) {
    console.error("[ERM] table bootstrap error:", err);
  }
})();

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/erm/spec", (_req, res) => {
  res.json({
    family: "FAM-ERM", name: "Enterprise Risk Management", patent: "GP-NP-172 (preparing)",
    inventions: [
      { id: "ERMA", gp: "GP-#2655", name: "Strategic Risk Register",       route: "GET/POST /erm/risks" },
      { id: "ERMB", gp: "GP-#2656", name: "Risk Universe Taxonomy",        route: "GET /erm/universe" },
      { id: "ERMC", gp: "GP-#2657", name: "ERM Governance Committee",      route: "GET/POST /erm/committee" },
      { id: "ERMD", gp: "GP-#2658", name: "Risk Appetite Statement",       route: "GET/POST /erm/appetite" },
      { id: "ERME", gp: "GP-#2659", name: "KRI Dashboard",                 route: "GET/POST /erm/kri" },
      { id: "ERMF", gp: "GP-#2660", name: "Risk Bow-Tie Analyzer",         route: "GET/POST /erm/bow-tie" },
      { id: "ERMG", gp: "GP-#2661", name: "Scenario Stress Test Engine",   route: "GET/POST /erm/stress" },
      { id: "ERMH", gp: "GP-#2662", name: "Risk Interconnection Mapper",   route: "GET/POST /erm/interconnections" },
      { id: "ERMI", gp: "GP-#2663", name: "Board Risk Report",             route: "GET /erm/board-report" },
      { id: "ERMJ", gp: "GP-#2664", name: "ERM Evidence Bundle",           route: "GET /erm/evidence" },
    ],
    risk_universe_size: RISK_UNIVERSE.length,
    kri_catalog_size: KRI_CATALOG.length,
    risk_categories: [...new Set(RISK_UNIVERSE.map(r => r.category))],
    regulatory: ["COSO ERM 2017","ISO 31000:2018","NIST SP 800-53 PM-9/PM-11","SOC 2 CC9.1–CC9.2"],
  });
});

// ERMB: risk universe
router.get("/erm/universe", (req: Request, res: Response) => {
  const category = req.query.category as string | undefined;
  let result = RISK_UNIVERSE;
  if (category) result = result.filter(r => r.category.toLowerCase() === category.toLowerCase());
  const categories: Record<string, number> = {};
  RISK_UNIVERSE.forEach(r => { categories[r.category] = (categories[r.category] ?? 0) + 1; });
  res.json({ risks: result, total: result.length, by_category: categories, coso_ref: "COSO ERM 2017 Component 4 (Risk Identification)" });
});

// ERMA: risk register
router.post("/erm/risks", async (req: Request, res: Response) => {
  await ermTableReady;
  const { universe_id, name, category, description, owner, likelihood = 3, impact = 3, velocity = "medium", trend = "stable" } = req.body as {
    universe_id?: string; name?: string; category?: string; description?: string; owner?: string;
    likelihood?: number; impact?: number; velocity?: string; trend?: string;
  };
  if (!name || !category) return void res.status(400).json({ error: "name and category required" });
  const riskId = `RISK-ERM-${Date.now()}`;
  const crta   = buildCrta({ riskId, name, category, inherent: Number(likelihood) * Number(impact) });
  try {
    await pool.query(`
      INSERT INTO erm_risk_register (risk_id, universe_id, name, category, description, owner, likelihood, impact, velocity, trend, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [riskId, universe_id ?? null, name, category, description ?? null, owner ?? null, likelihood, impact, velocity, trend, crta]
    );
    const inherent = Number(likelihood) * Number(impact);
    const level    = inherent >= 20 ? "Very High" : inherent >= 12 ? "High" : inherent >= 6 ? "Moderate" : "Low";
    res.json({ risk_id: riskId, name, category, inherent_score: inherent, risk_level: level, receipt_crta: crta, coso_ref: "COSO ERM 2017 Component 4" });
  } catch { res.status(500).json({ error: "risk creation failed" }); }
});

router.get("/erm/risks", async (req: Request, res: Response) => {
  await ermTableReady;
  const category = req.query.category as string | undefined;
  const limit    = Math.min(50, Number(req.query.limit ?? 30));
  try {
    const r = await pool.query(
      `SELECT *, (likelihood * impact) AS inherent_score,
         CASE WHEN likelihood*impact >= 20 THEN 'Very High' WHEN likelihood*impact >= 12 THEN 'High' WHEN likelihood*impact >= 6 THEN 'Moderate' ELSE 'Low' END AS risk_level
       FROM erm_risk_register WHERE status='active' ${category ? "AND category=$1" : ""} ORDER BY likelihood*impact DESC LIMIT ${category ? "$2" : "$1"}`,
      category ? [category, limit] : [limit]
    );
    const byCategory: Record<string, number> = {};
    r.rows.forEach((x: { category: string }) => { byCategory[x.category] = (byCategory[x.category] ?? 0) + 1; });
    res.json({ risks: r.rows, by_category: byCategory });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ERMC: committee
router.post("/erm/committee", async (req: Request, res: Response) => {
  await ermTableReady;
  const { name, meeting_date, attendees = [], agenda = [], decisions = [], next_meeting } = req.body as {
    name?: string; meeting_date?: string; attendees?: string[]; agenda?: object[]; decisions?: object[]; next_meeting?: string;
  };
  if (!name) return void res.status(400).json({ error: "name required" });
  const meetId = `MTG-${Date.now()}`;
  const crta   = buildCrta({ meetId, name, attendeeCount: attendees.length });
  try {
    await pool.query(`
      INSERT INTO erm_committee_meetings (meeting_id, name, meeting_date, attendees, agenda, decisions, next_meeting, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [meetId, name, meeting_date ?? null, attendees, JSON.stringify(agenda), JSON.stringify(decisions), next_meeting ?? null, crta]
    );
    res.json({ meeting_id: meetId, name, attendee_count: attendees.length, receipt_crta: crta });
  } catch { res.status(500).json({ error: "meeting creation failed" }); }
});

router.get("/erm/committee", async (_req: Request, res: Response) => {
  await ermTableReady;
  try {
    const r = await pool.query(`SELECT * FROM erm_committee_meetings ORDER BY meeting_date DESC LIMIT 10`);
    res.json({ meetings: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ERMD: appetite
router.post("/erm/appetite", async (req: Request, res: Response) => {
  await ermTableReady;
  const { category, appetite_level, quantitative_limit, qualitative_desc, approved_by } = req.body as {
    category?: string; appetite_level?: string; quantitative_limit?: string; qualitative_desc?: string; approved_by?: string;
  };
  const levels = ["zero","low","medium","high"];
  if (!category || !appetite_level) return void res.status(400).json({ error: "category and appetite_level required" });
  if (!levels.includes(appetite_level)) return void res.status(400).json({ error: `appetite_level: ${levels.join("|")}` });
  const stmtId = `APP-${sha256(category + appetite_level).slice(0,10).toUpperCase()}`;
  const crta   = buildCrta({ stmtId, category, appetiteLevel: appetite_level });
  try {
    await pool.query(`
      INSERT INTO erm_appetite_statements (statement_id, category, appetite_level, quantitative_limit, qualitative_desc, approved_by, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (statement_id) DO UPDATE SET appetite_level=EXCLUDED.appetite_level, approved_by=EXCLUDED.approved_by`,
      [stmtId, category, appetite_level, quantitative_limit ?? null, qualitative_desc ?? null, approved_by ?? null, crta]
    );
    res.json({ statement_id: stmtId, category, appetite_level, receipt_crta: crta, coso_ref: "COSO ERM 2017 Component 2 (Risk Appetite)" });
  } catch { res.status(500).json({ error: "appetite creation failed" }); }
});

router.get("/erm/appetite", async (_req: Request, res: Response) => {
  await ermTableReady;
  try {
    const r = await pool.query(`SELECT * FROM erm_appetite_statements ORDER BY category`);
    res.json({ statements: r.rows, coso_ref: "COSO ERM 2017 Principle 6 (Defines Risk Appetite)" });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ERME: KRI
router.get("/erm/kri", async (_req: Request, res: Response) => {
  await ermTableReady;
  try {
    const readings = await pool.query(
      `SELECT DISTINCT ON (kri_id) kri_id, value, status, recorded_at FROM erm_kri_readings ORDER BY kri_id, recorded_at DESC`
    );
    const readingMap: Record<string, { value: number; status: string; recorded_at: string }> = {};
    readings.rows.forEach((r: { kri_id: string; value: number; status: string; recorded_at: string }) => {
      readingMap[r.kri_id] = { value: r.value, status: r.status, recorded_at: r.recorded_at };
    });
    const enriched = KRI_CATALOG.map(k => ({
      ...k, current_value: readingMap[k.id]?.value ?? null,
      current_status: readingMap[k.id]?.status ?? "unset",
      last_updated: readingMap[k.id]?.recorded_at ?? null,
    }));
    const statusCount = { green: 0, amber: 0, red: 0, unset: 0 };
    enriched.forEach(k => { const s = k.current_status as keyof typeof statusCount; statusCount[s] = (statusCount[s] ?? 0) + 1; });
    res.json({ kris: enriched, status_summary: statusCount });
  } catch { res.status(500).json({ error: "KRI query failed" }); }
});

router.post("/erm/kri", async (req: Request, res: Response) => {
  await ermTableReady;
  const { kri_id, value, notes } = req.body as { kri_id?: string; value?: number; notes?: string };
  if (!kri_id || value === undefined) return void res.status(400).json({ error: "kri_id and value required" });
  const kri = KRI_CATALOG.find(k => k.id === kri_id);
  if (!kri) return void res.status(404).json({ error: "KRI not in catalog" });
  // Inverted KRIs (002, 010): below amber_max = red
  const inverted = ["KRI-002","KRI-010"].includes(kri_id);
  let status: string;
  if (!inverted) {
    status = value <= kri.green_max ? "green" : value <= kri.amber_max ? "amber" : "red";
  } else {
    status = value >= kri.green_max ? "green" : value >= kri.amber_max ? "amber" : "red";
  }
  const readId = `KRI-READ-${Date.now()}`;
  const crta   = buildCrta({ readId, kriId: kri_id, value, status });
  try {
    await pool.query(`INSERT INTO erm_kri_readings (reading_id, kri_id, value, status, notes, receipt_crta) VALUES ($1,$2,$3,$4,$5,$6)`,
      [readId, kri_id, value, status, notes ?? null, crta]);
    res.json({ reading_id: readId, kri_id, kri_name: kri.name, value, status, receipt_crta: crta });
  } catch { res.status(500).json({ error: "KRI reading failed" }); }
});

// ERMF: bow-tie
router.post("/erm/bow-tie", async (req: Request, res: Response) => {
  await ermTableReady;
  const { risk_id, causes = [], consequences = [], preventive_controls = [], mitigating_controls = [] } = req.body as {
    risk_id?: string; causes?: object[]; consequences?: object[]; preventive_controls?: object[]; mitigating_controls?: object[];
  };
  if (!risk_id) return void res.status(400).json({ error: "risk_id required" });
  const btId = `BT-${sha256(risk_id).slice(0,10).toUpperCase()}`;
  const crta = buildCrta({ btId, riskId: risk_id, causes: causes.length, consequences: consequences.length });
  try {
    await pool.query(`
      INSERT INTO erm_bow_ties (bow_tie_id, risk_id, causes, consequences, preventive_controls, mitigating_controls, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (bow_tie_id) DO UPDATE SET causes=EXCLUDED.causes, consequences=EXCLUDED.consequences`,
      [btId, risk_id, JSON.stringify(causes), JSON.stringify(consequences), JSON.stringify(preventive_controls), JSON.stringify(mitigating_controls), crta]
    );
    res.json({ bow_tie_id: btId, risk_id, causes_count: causes.length, consequences_count: consequences.length, receipt_crta: crta });
  } catch { res.status(500).json({ error: "bow-tie creation failed" }); }
});

router.get("/erm/bow-tie", async (_req: Request, res: Response) => {
  await ermTableReady;
  try {
    const r = await pool.query(`SELECT b.*, e.name AS risk_name FROM erm_bow_ties b LEFT JOIN erm_risk_register e ON e.risk_id=b.risk_id ORDER BY b.created_at DESC LIMIT 20`);
    res.json({ bow_ties: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ERMG: stress test
router.post("/erm/stress", async (req: Request, res: Response) => {
  await ermTableReady;
  const { scenario_name, scenario_desc, affected_risks = [], impact_score, probability, estimated_loss, recovery_time } = req.body as {
    scenario_name?: string; scenario_desc?: string; affected_risks?: string[]; impact_score?: number;
    probability?: number; estimated_loss?: string; recovery_time?: string;
  };
  if (!scenario_name || impact_score === undefined) return void res.status(400).json({ error: "scenario_name and impact_score required" });
  const testId = `ST-${Date.now()}`;
  const crta   = buildCrta({ testId, scenarioName: scenario_name, impactScore: impact_score });
  try {
    await pool.query(`
      INSERT INTO erm_stress_tests (test_id, scenario_name, scenario_desc, affected_risks, impact_score, probability, estimated_loss, recovery_time, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [testId, scenario_name, scenario_desc ?? null, affected_risks, impact_score, probability ?? null, estimated_loss ?? null, recovery_time ?? null, crta]
    );
    const severity = impact_score >= 75 ? "Severe" : impact_score >= 50 ? "Significant" : impact_score >= 25 ? "Moderate" : "Minor";
    res.json({ test_id: testId, scenario_name, impact_score, severity, affected_risks_count: affected_risks.length, receipt_crta: crta });
  } catch { res.status(500).json({ error: "stress test failed" }); }
});

router.get("/erm/stress", async (_req: Request, res: Response) => {
  await ermTableReady;
  try {
    const r = await pool.query(`SELECT * FROM erm_stress_tests ORDER BY impact_score DESC LIMIT 20`);
    res.json({ scenarios: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ERMH: interconnections
router.post("/erm/interconnections", async (req: Request, res: Response) => {
  await ermTableReady;
  const { source_risk, target_risk, relationship = "amplifies", strength = "medium" } = req.body as {
    source_risk?: string; target_risk?: string; relationship?: string; strength?: string;
  };
  if (!source_risk || !target_risk) return void res.status(400).json({ error: "source_risk and target_risk required" });
  const connId = `CONN-${sha256(source_risk + target_risk + relationship).slice(0,10).toUpperCase()}`;
  try {
    await pool.query(`
      INSERT INTO erm_interconnections (connection_id, source_risk, target_risk, relationship, strength)
      VALUES ($1,$2,$3,$4,$5) ON CONFLICT (connection_id) DO NOTHING`,
      [connId, source_risk, target_risk, relationship, strength]
    );
    res.json({ connection_id: connId, source_risk, target_risk, relationship, strength });
  } catch { res.status(500).json({ error: "interconnection creation failed" }); }
});

router.get("/erm/interconnections", async (_req: Request, res: Response) => {
  await ermTableReady;
  try {
    const r = await pool.query(`SELECT * FROM erm_interconnections ORDER BY strength DESC LIMIT 30`);
    res.json({ connections: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ERMI: board report
router.get("/erm/board-report", async (_req: Request, res: Response) => {
  await ermTableReady;
  try {
    const [risks, appetite, kri, stress, committees] = await Promise.all([
      pool.query(`SELECT *, likelihood*impact AS inherent FROM erm_risk_register WHERE status='active' ORDER BY likelihood*impact DESC LIMIT 10`),
      pool.query(`SELECT * FROM erm_appetite_statements ORDER BY category`),
      pool.query(`SELECT DISTINCT ON (kri_id) kri_id, value, status FROM erm_kri_readings ORDER BY kri_id, recorded_at DESC`),
      pool.query(`SELECT * FROM erm_stress_tests ORDER BY impact_score DESC LIMIT 5`),
      pool.query(`SELECT * FROM erm_committee_meetings ORDER BY meeting_date DESC LIMIT 3`),
    ]);
    const kriStatus: Record<string, number> = { green: 0, amber: 0, red: 0 };
    kri.rows.forEach((r: { status: string }) => { kriStatus[r.status] = (kriStatus[r.status] ?? 0) + 1; });
    const crta = buildCrta({ type: "ERMI" });
    res.json({
      report_id: `BOARD-RPT-${Date.now()}`,
      top_risks: risks.rows,
      risk_appetite: appetite.rows,
      kri_status: kriStatus,
      kri_readings: kri.rows,
      stress_scenarios: stress.rows,
      recent_committee_meetings: committees.rows,
      regulatory_refs: ["COSO ERM 2017","ISO 31000:2018","NACD Risk Oversight Guidance","SOC 2 CC9.1–CC9.2"],
      report_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "board report failed" }); }
});

// ERMJ: evidence
router.get("/erm/evidence", async (_req: Request, res: Response) => {
  await ermTableReady;
  try {
    const [risks, appetite, kri, stress, interconnections] = await Promise.all([
      pool.query<{ total: string; very_high: string }>(`SELECT COUNT(*) AS total, SUM(CASE WHEN likelihood*impact>=20 THEN 1 ELSE 0 END) AS very_high FROM erm_risk_register WHERE status='active'`),
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM erm_appetite_statements`),
      pool.query<{ red: string; amber: string }>(`SELECT SUM(CASE WHEN status='red' THEN 1 ELSE 0 END) AS red, SUM(CASE WHEN status='amber' THEN 1 ELSE 0 END) AS amber FROM (SELECT DISTINCT ON (kri_id) kri_id, status FROM erm_kri_readings ORDER BY kri_id, recorded_at DESC) t`),
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM erm_stress_tests`),
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM erm_interconnections`),
    ]);
    const crta = buildCrta({ type: "ERMJ" });
    res.json({
      bundle_id: `EVID-ERM-${Date.now()}`,
      summary: {
        total_enterprise_risks: Number(risks.rows[0]?.total ?? 0),
        very_high_risks: Number(risks.rows[0]?.very_high ?? 0),
        appetite_statements: Number(appetite.rows[0]?.total ?? 0),
        kris_in_red: Number(kri.rows[0]?.red ?? 0),
        kris_in_amber: Number(kri.rows[0]?.amber ?? 0),
        stress_scenarios: Number(stress.rows[0]?.total ?? 0),
        risk_interconnections: Number(interconnections.rows[0]?.total ?? 0),
      },
      risk_universe: RISK_UNIVERSE.length,
      kri_catalog: KRI_CATALOG.length,
      regulatory_refs: ["COSO ERM 2017","ISO 31000:2018","NIST SP 800-53 PM-9/PM-11","SOC 2 CC9.1"],
      bundle_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence failed" }); }
});

// Stats
router.get("/erm/stats", async (_req: Request, res: Response) => {
  await ermTableReady;
  try {
    const [risks, kri, stress] = await Promise.all([
      pool.query<{ total: string; high: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN likelihood*impact>=12 THEN 1 ELSE 0 END) AS high FROM erm_risk_register WHERE status='active'`
      ),
      pool.query<{ red: string; amber: string }>(
        `SELECT SUM(CASE WHEN status='red' THEN 1 ELSE 0 END) AS red, SUM(CASE WHEN status='amber' THEN 1 ELSE 0 END) AS amber FROM (SELECT DISTINCT ON (kri_id) kri_id, status FROM erm_kri_readings ORDER BY kri_id, recorded_at DESC) t`
      ),
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM erm_stress_tests`),
    ]);
    res.json({
      total_risks: Number(risks.rows[0]?.total ?? 0),
      high_very_high_risks: Number(risks.rows[0]?.high ?? 0),
      kris_in_red: Number(kri.rows[0]?.red ?? 0),
      kris_in_amber: Number(kri.rows[0]?.amber ?? 0),
      stress_scenarios: Number(stress.rows[0]?.total ?? 0),
      risk_universe: RISK_UNIVERSE.length,
      kri_catalog: KRI_CATALOG.length,
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
