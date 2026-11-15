import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-TVM — Third-Party Vendor Monitor  GP-#2565–#2574 · GP-NP-163
 * ─────────────────────────────────────────────────────────────────────────────
 * Full vendor risk lifecycle: vendor registry and tiering, security questionnaire
 * engine (20 questions), contract compliance tracker, fourth-party risk mapper,
 * vendor incident reporter, SLA performance monitor, vendor risk score engine,
 * regulatory alignment reporter (NIST SCRM / CMMC / PCI DSS), vendor exec risk
 * brief, CRTA-sealed vendor evidence bundle.
 *
 * Inventions:
 *   TVMA (GP-#2565) Vendor Registry & Tiering         — catalog + auto-tier (critical/high/medium/low)
 *   TVMB (GP-#2566) Security Questionnaire Engine      — 20-question scored assessment
 *   TVMC (GP-#2567) Contract Compliance Tracker        — SLA/security clauses + expiry alerts
 *   TVMD (GP-#2568) Fourth-Party Risk Mapper           — vendor sub-contractor cascade risk
 *   TVME (GP-#2569) Vendor Incident Reporter           — vendor-caused incident log
 *   TVMF (GP-#2570) SLA Performance Monitor           — uptime/response SLA tracking
 *   TVMG (GP-#2571) Vendor Risk Score Engine          — 0–100 composite score
 *   TVMH (GP-#2572) Regulatory Alignment Reporter     — NIST SP 800-161/CMMC/PCI per vendor
 *   TVMI (GP-#2573) Vendor Exec Risk Brief            — CRTA-sealed board-ready vendor brief
 *   TVMJ (GP-#2574) Vendor Evidence Bundle            — CRTA-sealed full vendor audit pack
 *   TVMQ-CR         CRTA-sealed vendor receipt
 *
 * Regulatory: NIST SP 800-161r1 (C-SCRM), CMMC L2 SR.1.016/SR.2.002,
 *   PCI DSS 12.8 (TPP management), NIST SP 800-53 SA-9/SA-12,
 *   ISO 27036 (supplier relationships), CISA SCRM Essentials.
 *
 * Patent: GP-NP-163 (preparing). TOTAL_INVENTIONS = 1,279+ (adding 10).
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
  return `TVM-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── TVMB: 20-question security questionnaire ──────────────────────────────────
const SQ_QUESTIONS: { id: string; text: string; weight: number; category: string }[] = [
  { id: "SQ01", text: "Does the vendor maintain a documented information security policy?",          weight: 5, category: "governance" },
  { id: "SQ02", text: "Is the vendor SOC 2 Type II, ISO 27001, or FedRAMP certified?",              weight: 10, category: "certification" },
  { id: "SQ03", text: "Does the vendor perform annual penetration testing?",                        weight: 8, category: "testing" },
  { id: "SQ04", text: "Does the vendor encrypt data at rest (AES-256) and in transit (TLS 1.2+)?", weight: 8, category: "cryptography" },
  { id: "SQ05", text: "Does the vendor enforce MFA for all privileged access?",                    weight: 7, category: "access_control" },
  { id: "SQ06", text: "Does the vendor have a documented incident response plan?",                  weight: 7, category: "incident_response" },
  { id: "SQ07", text: "Does the vendor perform background checks on employees with data access?",   weight: 5, category: "personnel" },
  { id: "SQ08", text: "Does the vendor have a business continuity / disaster recovery plan?",       weight: 6, category: "resilience" },
  { id: "SQ09", text: "Does the vendor conduct annual security awareness training?",                weight: 4, category: "training" },
  { id: "SQ10", text: "Does the vendor maintain a formal vulnerability management program?",        weight: 7, category: "vuln_mgmt" },
  { id: "SQ11", text: "Does the vendor provide breach notification within 72 hours?",               weight: 6, category: "incident_response" },
  { id: "SQ12", text: "Does the vendor restrict subcontractor access to your data?",                weight: 6, category: "fourth_party" },
  { id: "SQ13", text: "Does the vendor support CMMC or NIST 800-171 for CUI handling?",            weight: 8, category: "compliance" },
  { id: "SQ14", text: "Does the vendor provide audit log access upon request?",                     weight: 5, category: "audit" },
  { id: "SQ15", text: "Does the vendor have a formal secure software development lifecycle (SSDLC)?", weight: 5, category: "development" },
  { id: "SQ16", text: "Does the vendor publish a SLA uptime commitment ≥99.5%?",                  weight: 4, category: "availability" },
  { id: "SQ17", text: "Does the vendor allow right-to-audit clauses in contracts?",                weight: 5, category: "governance" },
  { id: "SQ18", text: "Does the vendor maintain a software bill of materials (SBOM)?",             weight: 4, category: "supply_chain" },
  { id: "SQ19", text: "Does the vendor have cyber insurance coverage?",                            weight: 3, category: "financial" },
  { id: "SQ20", text: "Does the vendor perform formal security reviews of major product changes?",  weight: 7, category: "development" },
];
const MAX_SQ_SCORE = SQ_QUESTIONS.reduce((s, q) => s + q.weight, 0); // 124

// ── Table bootstrap ───────────────────────────────────────────────────────────
export const tvmTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tvm_vendors (
        id              SERIAL PRIMARY KEY,
        vendor_id       TEXT NOT NULL UNIQUE,
        name            TEXT NOT NULL,
        category        TEXT NOT NULL DEFAULT 'software',  -- software|cloud|hardware|services|logistics|financial|legal|other
        tier            TEXT NOT NULL DEFAULT 'medium',    -- critical|high|medium|low
        data_access     TEXT[] DEFAULT '{}',   -- types of data vendor can access
        services        TEXT,
        contract_end    DATE,
        primary_contact TEXT,
        website         TEXT,
        is_active       BOOLEAN NOT NULL DEFAULT TRUE,
        risk_score      INTEGER NOT NULL DEFAULT 50,
        last_assessed   TIMESTAMPTZ,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS tvm_assessments (
        id              SERIAL PRIMARY KEY,
        assessment_id   TEXT NOT NULL UNIQUE,
        vendor_id       TEXT NOT NULL,
        assessor        TEXT,
        answers         JSONB NOT NULL DEFAULT '{}',  -- {SQ01: true/false/null, ...}
        score           INTEGER NOT NULL DEFAULT 0,
        max_score       INTEGER NOT NULL DEFAULT 124,
        pct             INTEGER NOT NULL DEFAULT 0,
        risk_band       TEXT NOT NULL DEFAULT 'unassessed', -- low|medium|high|critical|unassessed
        notes           TEXT,
        receipt_crta    TEXT,
        assessed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS tvm_contracts (
        id              SERIAL PRIMARY KEY,
        contract_id     TEXT NOT NULL UNIQUE,
        vendor_id       TEXT NOT NULL,
        title           TEXT NOT NULL,
        contract_type   TEXT NOT NULL DEFAULT 'MSA',  -- MSA|DPA|SLA|NDA|BAA|other
        sla_uptime_pct  NUMERIC(5,2),
        has_right_to_audit BOOLEAN NOT NULL DEFAULT FALSE,
        has_breach_notification BOOLEAN NOT NULL DEFAULT FALSE,
        has_security_clause BOOLEAN NOT NULL DEFAULT FALSE,
        expires_at      DATE,
        is_active       BOOLEAN NOT NULL DEFAULT TRUE,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS tvm_incidents (
        id              SERIAL PRIMARY KEY,
        incident_id     TEXT NOT NULL UNIQUE,
        vendor_id       TEXT NOT NULL,
        title           TEXT NOT NULL,
        severity        TEXT NOT NULL DEFAULT 'medium',  -- low|medium|high|critical
        description     TEXT,
        data_exposed    BOOLEAN NOT NULL DEFAULT FALSE,
        status          TEXT NOT NULL DEFAULT 'open',   -- open|investigating|resolved
        resolution      TEXT,
        discovered_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        resolved_at     TIMESTAMPTZ,
        receipt_crta    TEXT
      );
      CREATE TABLE IF NOT EXISTS tvm_fourth_parties (
        id              SERIAL PRIMARY KEY,
        vendor_id       TEXT NOT NULL,
        sub_vendor_name TEXT NOT NULL,
        service         TEXT,
        data_access     BOOLEAN NOT NULL DEFAULT FALSE,
        risk_level      TEXT NOT NULL DEFAULT 'medium',
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (vendor_id, sub_vendor_name)
      );
      CREATE TABLE IF NOT EXISTS tvm_sla_records (
        id              SERIAL PRIMARY KEY,
        vendor_id       TEXT NOT NULL,
        period          TEXT NOT NULL,  -- e.g. 2026-07
        uptime_pct      NUMERIC(5,2),
        response_time_ms INTEGER,
        incidents_count INTEGER NOT NULL DEFAULT 0,
        sla_breached    BOOLEAN NOT NULL DEFAULT FALSE,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS tvm_vendors_tier_idx        ON tvm_vendors (tier);
      CREATE INDEX IF NOT EXISTS tvm_assessments_vendor_idx  ON tvm_assessments (vendor_id);
      CREATE INDEX IF NOT EXISTS tvm_contracts_vendor_idx    ON tvm_contracts (vendor_id);
      CREATE INDEX IF NOT EXISTS tvm_incidents_vendor_idx    ON tvm_incidents (vendor_id);
      CREATE INDEX IF NOT EXISTS tvm_incidents_status_idx    ON tvm_incidents (status);
      CREATE INDEX IF NOT EXISTS tvm_fourth_parties_vendor_idx ON tvm_fourth_parties (vendor_id);
    `);
    console.log("[TVM] tables ready");
  } catch (err) {
    console.error("[TVM] table bootstrap error:", err);
  }
})();

// ── Helpers ───────────────────────────────────────────────────────────────────
function calcRiskBand(pct: number): string {
  if (pct >= 80) return "low";
  if (pct >= 60) return "medium";
  if (pct >= 40) return "high";
  return "critical";
}

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/tvm/spec", (_req, res) => {
  res.json({
    family: "FAM-TVM", name: "Third-Party Vendor Monitor", patent: "GP-NP-163 (preparing)",
    inventions: [
      { id: "TVMA", gp: "GP-#2565", name: "Vendor Registry & Tiering",       route: "GET/POST /tvm/vendors" },
      { id: "TVMB", gp: "GP-#2566", name: "Security Questionnaire Engine",   route: "GET/POST /tvm/assessments" },
      { id: "TVMC", gp: "GP-#2567", name: "Contract Compliance Tracker",     route: "GET/POST /tvm/contracts" },
      { id: "TVMD", gp: "GP-#2568", name: "Fourth-Party Risk Mapper",        route: "GET/POST /tvm/fourth-parties/:vendorId" },
      { id: "TVME", gp: "GP-#2569", name: "Vendor Incident Reporter",        route: "GET/POST /tvm/incidents" },
      { id: "TVMF", gp: "GP-#2570", name: "SLA Performance Monitor",         route: "GET/POST /tvm/sla/:vendorId" },
      { id: "TVMG", gp: "GP-#2571", name: "Vendor Risk Score Engine",        route: "POST /tvm/vendors/:id/score" },
      { id: "TVMH", gp: "GP-#2572", name: "Regulatory Alignment Reporter",   route: "GET /tvm/regulatory/:vendorId" },
      { id: "TVMI", gp: "GP-#2573", name: "Vendor Exec Risk Brief",          route: "GET /tvm/brief" },
      { id: "TVMJ", gp: "GP-#2574", name: "Vendor Evidence Bundle",          route: "GET /tvm/evidence/:vendorId" },
    ],
    questionnaire_questions: SQ_QUESTIONS.length,
    max_score: MAX_SQ_SCORE,
    regulatory: ["NIST SP 800-161r1 C-SCRM","CMMC SR.1.016/SR.2.002","PCI DSS 12.8","NIST SA-9/SA-12","ISO 27036"],
  });
});

// TVMB: questionnaire catalog
router.get("/tvm/questionnaire", (_req, res) => {
  res.json({ questions: SQ_QUESTIONS, max_score: MAX_SQ_SCORE, nist_ref: "SP 800-161r1 §3" });
});

// TVMA: vendor registry
router.post("/tvm/vendors", async (req: Request, res: Response) => {
  await tvmTableReady;
  const {
    name, category = "software", tier, data_access = [], services,
    contract_end, primary_contact, website,
  } = req.body as {
    name?: string; category?: string; tier?: string; data_access?: string[];
    services?: string; contract_end?: string; primary_contact?: string; website?: string;
  };
  if (!name) return void res.status(400).json({ error: "name required" });

  // Auto-tier if not provided
  const autoTier = tier ?? (
    data_access.some(d => ["PII","PHI","CUI","classified","financial"].includes(d)) ? "critical"
      : data_access.length > 0 ? "high" : "medium"
  );

  const vendorId = `VND-${sha256(name + (website ?? "")).slice(0,10).toUpperCase()}`;
  const crta = buildCrta({ vendorId, name, tier: autoTier });

  try {
    await pool.query(`
      INSERT INTO tvm_vendors (vendor_id, name, category, tier, data_access, services, contract_end, primary_contact, website, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (vendor_id) DO UPDATE SET name=EXCLUDED.name, tier=EXCLUDED.tier, updated_at=NOW()`,
      [vendorId, name, category, autoTier, data_access, services ?? null, contract_end ?? null, primary_contact ?? null, website ?? null, crta]
    );
    res.json({ vendor_id: vendorId, name, tier: autoTier, receipt_crta: crta });
  } catch { res.status(500).json({ error: "vendor creation failed" }); }
});

router.get("/tvm/vendors", async (req: Request, res: Response) => {
  await tvmTableReady;
  const tier  = req.query.tier as string | undefined;
  const limit = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const where = ["is_active=TRUE"];
    const vals: unknown[] = [];
    if (tier) { vals.push(tier); where.push(`tier=$${vals.length}`); }
    vals.push(limit);
    const r = await pool.query(
      `SELECT * FROM tvm_vendors WHERE ${where.join(" AND ")} ORDER BY tier DESC, risk_score DESC LIMIT $${vals.length}`, vals
    );
    res.json({ vendors: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// TVMB: security questionnaire assessment
router.post("/tvm/assessments", async (req: Request, res: Response) => {
  await tvmTableReady;
  const { vendor_id, answers, assessor, notes } = req.body as {
    vendor_id?: string; answers?: Record<string, boolean>; assessor?: string; notes?: string;
  };
  if (!vendor_id || !answers) return void res.status(400).json({ error: "vendor_id and answers required" });

  // Score: sum of weights for true answers
  let score = 0;
  for (const q of SQ_QUESTIONS) {
    if (answers[q.id] === true) score += q.weight;
  }
  const pct       = Math.round(score / MAX_SQ_SCORE * 100);
  const riskBand  = calcRiskBand(pct);
  const asmtId    = `ASMT-${vendor_id}-${Date.now()}`;
  const crta      = buildCrta({ asmtId, vendorId: vendor_id, score, pct, riskBand });

  try {
    await pool.query(`
      INSERT INTO tvm_assessments (assessment_id, vendor_id, assessor, answers, score, max_score, pct, risk_band, notes, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [asmtId, vendor_id, assessor ?? null, JSON.stringify(answers), score, MAX_SQ_SCORE, pct, riskBand, notes ?? null, crta]
    );
    await pool.query(`UPDATE tvm_vendors SET last_assessed=NOW(), risk_score=$1, updated_at=NOW() WHERE vendor_id=$2`,
      [100 - pct, vendor_id]); // risk_score = inverse of compliance pct
    res.json({ assessment_id: asmtId, vendor_id, score, max_score: MAX_SQ_SCORE, pct, risk_band: riskBand, receipt_crta: crta });
  } catch { res.status(500).json({ error: "assessment failed" }); }
});

router.get("/tvm/assessments/:vendorId", async (req: Request, res: Response) => {
  await tvmTableReady;
  try {
    const r = await pool.query(
      `SELECT * FROM tvm_assessments WHERE vendor_id=$1 ORDER BY assessed_at DESC LIMIT 5`, [req.params.vendorId]
    );
    res.json({ vendor_id: req.params.vendorId, assessments: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// TVMC: contract tracking
router.post("/tvm/contracts", async (req: Request, res: Response) => {
  await tvmTableReady;
  const {
    vendor_id, title, contract_type = "MSA", sla_uptime_pct,
    has_right_to_audit = false, has_breach_notification = false,
    has_security_clause = false, expires_at,
  } = req.body as {
    vendor_id?: string; title?: string; contract_type?: string; sla_uptime_pct?: number;
    has_right_to_audit?: boolean; has_breach_notification?: boolean;
    has_security_clause?: boolean; expires_at?: string;
  };
  if (!vendor_id || !title) return void res.status(400).json({ error: "vendor_id and title required" });

  const contractId = `CTR-${Date.now()}`;
  const crta = buildCrta({ contractId, vendorId: vendor_id, type: contract_type });
  try {
    await pool.query(`
      INSERT INTO tvm_contracts (contract_id, vendor_id, title, contract_type, sla_uptime_pct, has_right_to_audit, has_breach_notification, has_security_clause, expires_at, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [contractId, vendor_id, title, contract_type, sla_uptime_pct ?? null, has_right_to_audit, has_breach_notification, has_security_clause, expires_at ?? null, crta]
    );
    res.json({ contract_id: contractId, vendor_id, title, contract_type, receipt_crta: crta });
  } catch { res.status(500).json({ error: "contract creation failed" }); }
});

router.get("/tvm/contracts", async (req: Request, res: Response) => {
  await tvmTableReady;
  const vendor_id = req.query.vendor_id as string | undefined;
  const limit     = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(
      `SELECT c.*, v.name AS vendor_name FROM tvm_contracts c LEFT JOIN tvm_vendors v ON v.vendor_id=c.vendor_id
       ${vendor_id ? "WHERE c.vendor_id=$1 AND " : "WHERE "}c.is_active=TRUE ORDER BY c.expires_at ASC NULLS LAST LIMIT ${vendor_id ? "$2" : "$1"}`,
      vendor_id ? [vendor_id, limit] : [limit]
    );
    // Flag expiring soon (30d)
    const expiringSoon = r.rows.filter((c: { expires_at: string | null }) =>
      c.expires_at && (new Date(c.expires_at).getTime() - Date.now()) < 30 * 86_400_000
    );
    res.json({ contracts: r.rows, expiring_soon_count: expiringSoon.length });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// TVMD: fourth-party risk
router.post("/tvm/fourth-parties/:vendorId", async (req: Request, res: Response) => {
  await tvmTableReady;
  const { sub_vendor_name, service, data_access = false, risk_level = "medium" } = req.body as {
    sub_vendor_name?: string; service?: string; data_access?: boolean; risk_level?: string;
  };
  if (!sub_vendor_name) return void res.status(400).json({ error: "sub_vendor_name required" });
  try {
    await pool.query(`
      INSERT INTO tvm_fourth_parties (vendor_id, sub_vendor_name, service, data_access, risk_level)
      VALUES ($1,$2,$3,$4,$5) ON CONFLICT (vendor_id, sub_vendor_name) DO UPDATE SET service=EXCLUDED.service, risk_level=EXCLUDED.risk_level`,
      [req.params.vendorId, sub_vendor_name, service ?? null, data_access, risk_level]
    );
    res.json({ ok: true, vendor_id: req.params.vendorId, sub_vendor_name, risk_level });
  } catch { res.status(500).json({ error: "fourth-party mapping failed" }); }
});

router.get("/tvm/fourth-parties/:vendorId", async (req: Request, res: Response) => {
  await tvmTableReady;
  try {
    const r = await pool.query(`SELECT * FROM tvm_fourth_parties WHERE vendor_id=$1 ORDER BY risk_level DESC`, [req.params.vendorId]);
    res.json({ vendor_id: req.params.vendorId, fourth_parties: r.rows, nist_ref: "SP 800-161r1 §3.3 (Fourth-party risk)" });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// TVME: vendor incident
router.post("/tvm/incidents", async (req: Request, res: Response) => {
  await tvmTableReady;
  const { vendor_id, title, severity = "medium", description, data_exposed = false } = req.body as {
    vendor_id?: string; title?: string; severity?: string; description?: string; data_exposed?: boolean;
  };
  if (!vendor_id || !title) return void res.status(400).json({ error: "vendor_id and title required" });
  const incId = `VINC-${Date.now()}`;
  const crta  = buildCrta({ incId, vendorId: vendor_id, severity, dataExposed: data_exposed });
  try {
    await pool.query(`
      INSERT INTO tvm_incidents (incident_id, vendor_id, title, severity, description, data_exposed, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [incId, vendor_id, title, severity, description ?? null, data_exposed, crta]
    );
    res.json({ incident_id: incId, vendor_id, severity, data_exposed, receipt_crta: crta });
  } catch { res.status(500).json({ error: "incident creation failed" }); }
});

router.get("/tvm/incidents", async (req: Request, res: Response) => {
  await tvmTableReady;
  const vendor_id = req.query.vendor_id as string | undefined;
  const status    = req.query.status as string | undefined;
  const limit     = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const where: string[] = [];
    const vals: unknown[] = [];
    if (vendor_id) { vals.push(vendor_id); where.push(`i.vendor_id=$${vals.length}`); }
    if (status)    { vals.push(status);    where.push(`i.status=$${vals.length}`); }
    vals.push(limit);
    const r = await pool.query(
      `SELECT i.*, v.name AS vendor_name FROM tvm_incidents i LEFT JOIN tvm_vendors v ON v.vendor_id=i.vendor_id
       ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY i.discovered_at DESC LIMIT $${vals.length}`, vals
    );
    res.json({ incidents: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// TVMF: SLA performance
router.post("/tvm/sla/:vendorId", async (req: Request, res: Response) => {
  await tvmTableReady;
  const { period, uptime_pct, response_time_ms, incidents_count = 0 } = req.body as {
    period?: string; uptime_pct?: number; response_time_ms?: number; incidents_count?: number;
  };
  if (!period || uptime_pct === undefined) return void res.status(400).json({ error: "period and uptime_pct required" });

  const sla_breached = uptime_pct < 99.5;
  const crta = buildCrta({ vendorId: req.params.vendorId, period, uptime_pct, sla_breached });
  try {
    await pool.query(`
      INSERT INTO tvm_sla_records (vendor_id, period, uptime_pct, response_time_ms, incidents_count, sla_breached, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [req.params.vendorId, period, uptime_pct, response_time_ms ?? null, incidents_count, sla_breached, crta]
    );
    res.json({ ok: true, vendor_id: req.params.vendorId, period, uptime_pct, sla_breached, receipt_crta: crta });
  } catch { res.status(500).json({ error: "SLA record failed" }); }
});

router.get("/tvm/sla/:vendorId", async (req: Request, res: Response) => {
  await tvmTableReady;
  try {
    const r = await pool.query(
      `SELECT * FROM tvm_sla_records WHERE vendor_id=$1 ORDER BY period DESC LIMIT 12`, [req.params.vendorId]
    );
    const breached = r.rows.filter((s: { sla_breached: boolean }) => s.sla_breached).length;
    const avgUp = r.rows.length > 0
      ? Number((r.rows.reduce((s: number, row: { uptime_pct: string }) => s + Number(row.uptime_pct), 0) / r.rows.length).toFixed(2))
      : null;
    res.json({ vendor_id: req.params.vendorId, records: r.rows, avg_uptime_pct: avgUp, breach_count: breached });
  } catch { res.status(500).json({ error: "SLA query failed" }); }
});

// TVMG: vendor risk score
router.post("/tvm/vendors/:id/score", async (req: Request, res: Response) => {
  await tvmTableReady;
  try {
    const [asmt, inc, sla, fp] = await Promise.all([
      pool.query<{ pct: string; risk_band: string }>(
        `SELECT pct, risk_band FROM tvm_assessments WHERE vendor_id=$1 ORDER BY assessed_at DESC LIMIT 1`, [req.params.id]
      ),
      pool.query<{ open: string; data: string }>(
        `SELECT SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open, SUM(CASE WHEN data_exposed THEN 1 ELSE 0 END) AS data FROM tvm_incidents WHERE vendor_id=$1`,
        [req.params.id]
      ),
      pool.query<{ breaches: string }>(
        `SELECT SUM(CASE WHEN sla_breached THEN 1 ELSE 0 END) AS breaches FROM tvm_sla_records WHERE vendor_id=$1`, [req.params.id]
      ),
      pool.query<{ high: string }>(
        `SELECT SUM(CASE WHEN risk_level IN ('high','critical') THEN 1 ELSE 0 END) AS high FROM tvm_fourth_parties WHERE vendor_id=$1`, [req.params.id]
      ),
    ]);

    const asmtPenalty = asmt.rows.length ? 100 - Number(asmt.rows[0].pct) : 50;
    const incPenalty  = Number(inc.rows[0]?.open ?? 0) * 10 + Number(inc.rows[0]?.data ?? 0) * 20;
    const slaPenalty  = Number(sla.rows[0]?.breaches ?? 0) * 5;
    const fpPenalty   = Number(fp.rows[0]?.high ?? 0) * 5;
    const score = Math.min(100, asmtPenalty + Math.min(40, incPenalty) + Math.min(20, slaPenalty) + Math.min(15, fpPenalty));

    await pool.query(`UPDATE tvm_vendors SET risk_score=$1, updated_at=NOW() WHERE vendor_id=$2`, [Math.round(score), req.params.id]);
    const level = score >= 70 ? "critical" : score >= 50 ? "high" : score >= 30 ? "medium" : "low";
    res.json({ vendor_id: req.params.id, risk_score: Math.round(score), risk_level: level });
  } catch { res.status(500).json({ error: "scoring failed" }); }
});

// TVMH: regulatory alignment
router.get("/tvm/regulatory/:vendorId", async (req: Request, res: Response) => {
  await tvmTableReady;
  try {
    const [vendor, lastAsmt, contracts] = await Promise.all([
      pool.query(`SELECT * FROM tvm_vendors WHERE vendor_id=$1`, [req.params.vendorId]),
      pool.query<{ pct: string; answers: Record<string,boolean> }>(
        `SELECT pct, answers FROM tvm_assessments WHERE vendor_id=$1 ORDER BY assessed_at DESC LIMIT 1`, [req.params.vendorId]
      ),
      pool.query<{ has_right_to_audit: boolean; has_breach_notification: boolean; has_security_clause: boolean }>(
        `SELECT has_right_to_audit, has_breach_notification, has_security_clause FROM tvm_contracts WHERE vendor_id=$1 AND is_active=TRUE`, [req.params.vendorId]
      ),
    ]);
    if (!vendor.rows.length) return void res.status(404).json({ error: "vendor not found" });

    const pct      = Number(lastAsmt.rows[0]?.pct ?? 0);
    const hasAudit = contracts.rows.some((c: { has_right_to_audit: boolean }) => c.has_right_to_audit);
    const hasBN    = contracts.rows.some((c: { has_breach_notification: boolean }) => c.has_breach_notification);
    const hasSec   = contracts.rows.some((c: { has_security_clause: boolean }) => c.has_security_clause);
    const tier     = vendor.rows[0].tier as string;

    res.json({
      vendor_id: req.params.vendorId, vendor: vendor.rows[0],
      regulatory_alignment: {
        "NIST SP 800-161r1": pct >= 60 && hasSec ? "aligned" : "partial",
        "NIST SA-9 (External Systems)": hasSec && hasAudit ? "aligned" : "gap",
        "CMMC SR.1.016": pct >= 70 ? "aligned" : "partial",
        "CMMC SR.2.002": hasAudit && tier !== "critical" || (hasAudit && tier === "critical" && pct >= 80) ? "aligned" : "gap",
        "PCI DSS 12.8": hasBN && hasSec ? "aligned" : "gap",
        "ISO 27036": pct >= 70 && hasAudit ? "aligned" : "partial",
      },
      contract_controls: { has_right_to_audit: hasAudit, has_breach_notification: hasBN, has_security_clause: hasSec },
      assessment_pct: pct,
    });
  } catch { res.status(500).json({ error: "regulatory report failed" }); }
});

// TVMI: exec brief
router.get("/tvm/brief", async (_req: Request, res: Response) => {
  await tvmTableReady;
  try {
    const [vendors, incidents, contracts, sla] = await Promise.all([
      pool.query<{ total: string; critical: string; avg_risk: string; unassessed: string }>(
        `SELECT COUNT(*) AS total,
           SUM(CASE WHEN tier='critical' THEN 1 ELSE 0 END) AS critical,
           ROUND(AVG(risk_score),1) AS avg_risk,
           SUM(CASE WHEN last_assessed IS NULL THEN 1 ELSE 0 END) AS unassessed
         FROM tvm_vendors WHERE is_active=TRUE`
      ),
      pool.query<{ open: string; data_exposed: string }>(
        `SELECT SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open,
           SUM(CASE WHEN data_exposed THEN 1 ELSE 0 END) AS data_exposed FROM tvm_incidents`
      ),
      pool.query<{ expiring: string }>(
        `SELECT SUM(CASE WHEN expires_at BETWEEN NOW() AND NOW()+INTERVAL '30 days' THEN 1 ELSE 0 END) AS expiring FROM tvm_contracts WHERE is_active=TRUE`
      ),
      pool.query<{ breaches: string }>(
        `SELECT SUM(CASE WHEN sla_breached THEN 1 ELSE 0 END) AS breaches FROM tvm_sla_records WHERE created_at > NOW()-INTERVAL '90 days'`
      ),
    ]);
    const crta = buildCrta({ type: "TVMI" });
    res.json({
      total_vendors: Number(vendors.rows[0]?.total ?? 0),
      critical_tier_vendors: Number(vendors.rows[0]?.critical ?? 0),
      avg_risk_score: Number(vendors.rows[0]?.avg_risk ?? 0),
      unassessed_vendors: Number(vendors.rows[0]?.unassessed ?? 0),
      open_incidents: Number(incidents.rows[0]?.open ?? 0),
      data_exposed_incidents: Number(incidents.rows[0]?.data_exposed ?? 0),
      contracts_expiring_30d: Number(contracts.rows[0]?.expiring ?? 0),
      sla_breaches_90d: Number(sla.rows[0]?.breaches ?? 0),
      regulatory_refs: ["NIST SP 800-161r1 C-SCRM","CMMC SR.1.016/SR.2.002","PCI DSS 12.8","ISO 27036","CISA SCRM Essentials"],
      receipt_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "brief failed" }); }
});

// TVMJ: evidence bundle
router.get("/tvm/evidence/:vendorId", async (req: Request, res: Response) => {
  await tvmTableReady;
  try {
    const [vendor, assessments, contracts, incidents, fp, sla] = await Promise.all([
      pool.query(`SELECT * FROM tvm_vendors WHERE vendor_id=$1`, [req.params.vendorId]),
      pool.query(`SELECT * FROM tvm_assessments WHERE vendor_id=$1 ORDER BY assessed_at DESC LIMIT 3`, [req.params.vendorId]),
      pool.query(`SELECT * FROM tvm_contracts WHERE vendor_id=$1 AND is_active=TRUE`, [req.params.vendorId]),
      pool.query(`SELECT * FROM tvm_incidents WHERE vendor_id=$1 ORDER BY discovered_at DESC LIMIT 10`, [req.params.vendorId]),
      pool.query(`SELECT * FROM tvm_fourth_parties WHERE vendor_id=$1`, [req.params.vendorId]),
      pool.query(`SELECT * FROM tvm_sla_records WHERE vendor_id=$1 ORDER BY period DESC LIMIT 6`, [req.params.vendorId]),
    ]);
    if (!vendor.rows.length) return void res.status(404).json({ error: "vendor not found" });
    const crta = buildCrta({ type: "TVMJ", vendorId: req.params.vendorId });
    res.json({
      bundle_id: `EVID-TVM-${req.params.vendorId}`,
      vendor: vendor.rows[0], assessments: assessments.rows, contracts: contracts.rows,
      incidents: incidents.rows, fourth_parties: fp.rows, sla_records: sla.rows,
      nist_refs: ["SP 800-161r1 (C-SCRM)","SP 800-53 SA-9/SA-12"],
      cmmc_practices: ["SR.1.016","SR.2.002"],
      bundle_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence failed" }); }
});

// Stats
router.get("/tvm/stats", async (_req: Request, res: Response) => {
  await tvmTableReady;
  try {
    const [v, i, s] = await Promise.all([
      pool.query<{ total: string; critical: string; avg_risk: string; unassessed: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN tier='critical' THEN 1 ELSE 0 END) AS critical,
           ROUND(AVG(risk_score),1) AS avg_risk,
           SUM(CASE WHEN last_assessed IS NULL THEN 1 ELSE 0 END) AS unassessed
         FROM tvm_vendors WHERE is_active=TRUE`
      ),
      pool.query<{ open: string }>(`SELECT SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open FROM tvm_incidents`),
      pool.query<{ breaches: string }>(`SELECT SUM(CASE WHEN sla_breached THEN 1 ELSE 0 END) AS breaches FROM tvm_sla_records`),
    ]);
    res.json({
      total_vendors: Number(v.rows[0]?.total ?? 0),
      critical_vendors: Number(v.rows[0]?.critical ?? 0),
      avg_risk_score: Number(v.rows[0]?.avg_risk ?? 0),
      unassessed_vendors: Number(v.rows[0]?.unassessed ?? 0),
      open_incidents: Number(i.rows[0]?.open ?? 0),
      total_sla_breaches: Number(s.rows[0]?.breaches ?? 0),
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
