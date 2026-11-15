import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-SCM — Supply Chain Security Monitor  GP-#2515–#2524 · GP-NP-158
 * ─────────────────────────────────────────────────────────────────────────────
 * End-to-end supply chain risk management: vendor risk register, SBOM ingestion
 * and analysis, third-party dependency scanner, software provenance attestation,
 * vendor security assessment questionnaire, critical vendor tiering, supply chain
 * incident tracker, CISA SCRM guidance mapping, executive supply chain brief,
 * and CRTA-sealed evidence bundle.
 *
 * Inventions:
 *   SCMA (GP-#2515) Vendor Risk Register         — catalog vendors with risk tier
 *   SCMB (GP-#2516) SBOM Ingestion & Analyzer    — SPDX/CycloneDX component ingest
 *   SCMC (GP-#2517) Dependency Vulnerability Linker — map SBOM components → CVEs
 *   SCMD (GP-#2518) Software Provenance Attestation — CRTA-sealed provenance receipt
 *   SCME (GP-#2519) Vendor Security Questionnaire — scored assessment (0–100)
 *   SCMF (GP-#2520) Critical Vendor Tiering Engine — tier 1/2/3 assignment + justification
 *   SCMG (GP-#2521) Supply Chain Incident Tracker — vendor-linked incident lifecycle
 *   SCMH (GP-#2522) CISA SCRM Guidance Mapper    — map vendors to CISA SP 1800-34 practices
 *   SCMI (GP-#2523) Supply Chain Exec Brief       — board-ready CRTA-sealed supply chain posture
 *   SCMJ (GP-#2524) Evidence Bundle               — CRTA-sealed full supply chain audit pack
 *   SCMQ-CR         CRTA-sealed supply chain receipt
 *
 * Regulatory: NIST SP 800-161r1 (C-SCRM), EO 14028 §4 (Software Supply Chain),
 *   CMMC L2 SR.2.111/SR.2.119, CISA SCRM Guidance, FISMA 2014 §3555,
 *   ISO 28000 (Supply Chain Security), NERC CIP-013 (vendor risk management).
 *
 * Patent: GP-NP-158 (preparing). TOTAL_INVENTIONS = 1,229+ (adding 10).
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
  return `SCM-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── SCMF: Vendor tier scoring ─────────────────────────────────────────────────
function assignTier(score: number, isCritical: boolean): 1 | 2 | 3 {
  if (isCritical || score >= 70) return 1;
  if (score >= 40) return 2;
  return 3;
}

// ── Table bootstrap ───────────────────────────────────────────────────────────
export const scmTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS scm_vendors (
        id               SERIAL PRIMARY KEY,
        vendor_id        TEXT NOT NULL UNIQUE,
        name             TEXT NOT NULL,
        category         TEXT NOT NULL DEFAULT 'software',  -- software|hardware|service|cloud|msp
        tier             INTEGER NOT NULL DEFAULT 3 CHECK (tier BETWEEN 1 AND 3),
        risk_score       INTEGER NOT NULL DEFAULT 0,
        is_critical      BOOLEAN NOT NULL DEFAULT FALSE,
        country          TEXT,
        contracts        TEXT[],
        poc_email        TEXT,
        assessment_score INTEGER,
        last_assessed    TIMESTAMPTZ,
        nist_status      TEXT NOT NULL DEFAULT 'not_assessed',  -- not_assessed|partial|compliant
        cisa_mapped      BOOLEAN NOT NULL DEFAULT FALSE,
        receipt_crta     TEXT,
        created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS scm_sbom_components (
        id            SERIAL PRIMARY KEY,
        component_id  TEXT NOT NULL UNIQUE,
        vendor_id     TEXT,
        name          TEXT NOT NULL,
        version       TEXT,
        purl          TEXT,
        license       TEXT,
        sbom_format   TEXT NOT NULL DEFAULT 'cyclonedx',  -- spdx | cyclonedx
        cve_refs      TEXT[] DEFAULT '{}',
        risk_flag     BOOLEAN NOT NULL DEFAULT FALSE,
        provenance    JSONB,
        receipt_crta  TEXT,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS scm_assessments (
        id             SERIAL PRIMARY KEY,
        assessment_id  TEXT NOT NULL UNIQUE,
        vendor_id      TEXT NOT NULL,
        total_score    INTEGER NOT NULL,
        answers        JSONB,
        assessor       TEXT,
        next_review    DATE,
        receipt_crta   TEXT,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS scm_incidents (
        id              SERIAL PRIMARY KEY,
        incident_id     TEXT NOT NULL UNIQUE,
        vendor_id       TEXT NOT NULL,
        title           TEXT NOT NULL,
        description     TEXT,
        severity        TEXT NOT NULL DEFAULT 'medium',
        status          TEXT NOT NULL DEFAULT 'open',   -- open|investigating|resolved|closed
        affected_systems TEXT[] DEFAULT '{}',
        receipt_crta    TEXT,
        opened_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        closed_at       TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS scm_vendors_tier_idx      ON scm_vendors (tier);
      CREATE INDEX IF NOT EXISTS scm_vendors_risk_idx      ON scm_vendors (risk_score DESC);
      CREATE INDEX IF NOT EXISTS scm_sbom_vendor_idx       ON scm_sbom_components (vendor_id);
      CREATE INDEX IF NOT EXISTS scm_sbom_risk_idx         ON scm_sbom_components (risk_flag);
      CREATE INDEX IF NOT EXISTS scm_incidents_vendor_idx  ON scm_incidents (vendor_id);
      CREATE INDEX IF NOT EXISTS scm_incidents_status_idx  ON scm_incidents (status);
    `);
    console.log("[SCM] tables ready");
  } catch (err) {
    console.error("[SCM] table bootstrap error:", err);
  }
})();

// ── SCMH: CISA SCRM practice catalog ─────────────────────────────────────────
const CISA_SCRM_PRACTICES = [
  { id: "SCRM-1",  practice: "Identify and prioritize critical products and services" },
  { id: "SCRM-2",  practice: "Establish vendor risk assessment process" },
  { id: "SCRM-3",  practice: "Require SBOMs from vendors" },
  { id: "SCRM-4",  practice: "Verify software provenance and integrity" },
  { id: "SCRM-5",  practice: "Monitor for supply chain compromise indicators" },
  { id: "SCRM-6",  practice: "Require vendors to disclose security incidents" },
  { id: "SCRM-7",  practice: "Include security requirements in contracts" },
  { id: "SCRM-8",  practice: "Conduct on-site assessments of critical vendors" },
  { id: "SCRM-9",  practice: "Maintain vendor contingency plans" },
  { id: "SCRM-10", practice: "Test response to supply chain incidents" },
];

// ── SCME: Questionnaire template ──────────────────────────────────────────────
const QUESTIONNAIRE = [
  { q: "Does vendor maintain a documented SBOM?",               weight: 15 },
  { q: "Is vendor SOC 2 Type II or ISO 27001 certified?",       weight: 20 },
  { q: "Does vendor have a vulnerability disclosure program?",  weight: 10 },
  { q: "Does vendor notify you of security incidents ≤24h?",    weight: 15 },
  { q: "Does vendor require MFA for privileged access?",        weight: 10 },
  { q: "Does vendor conduct annual pen testing?",               weight: 10 },
  { q: "Does vendor encrypt data in transit and at rest?",      weight: 10 },
  { q: "Does vendor have a supply chain risk management plan?", weight: 10 },
];

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/scm/spec", (_req, res) => {
  res.json({
    family: "FAM-SCM", name: "Supply Chain Security Monitor", patent: "GP-NP-158 (preparing)",
    inventions: [
      { id: "SCMA", gp: "GP-#2515", name: "Vendor Risk Register",                  route: "POST/GET /scm/vendors" },
      { id: "SCMB", gp: "GP-#2516", name: "SBOM Ingestion & Analyzer",             route: "POST /scm/sbom" },
      { id: "SCMC", gp: "GP-#2517", name: "Dependency Vulnerability Linker",       route: "POST /scm/sbom/:id/link-cve" },
      { id: "SCMD", gp: "GP-#2518", name: "Software Provenance Attestation",       route: "POST /scm/provenance" },
      { id: "SCME", gp: "GP-#2519", name: "Vendor Security Questionnaire",         route: "POST /scm/assessments" },
      { id: "SCMF", gp: "GP-#2520", name: "Critical Vendor Tiering Engine",        route: "POST /scm/vendors/:id/tier" },
      { id: "SCMG", gp: "GP-#2521", name: "Supply Chain Incident Tracker",         route: "GET/POST /scm/incidents" },
      { id: "SCMH", gp: "GP-#2522", name: "CISA SCRM Guidance Mapper",             route: "GET /scm/cisa-scrm" },
      { id: "SCMI", gp: "GP-#2523", name: "Supply Chain Exec Brief",               route: "GET /scm/brief" },
      { id: "SCMJ", gp: "GP-#2524", name: "Evidence Bundle",                       route: "GET /scm/evidence" },
    ],
    regulatory: ["NIST SP 800-161r1", "EO 14028 §4", "CMMC SR.2.111/SR.2.119", "CISA SCRM", "NERC CIP-013"],
  });
});

// SCMA: vendor register
router.post("/scm/vendors", async (req: Request, res: Response) => {
  await scmTableReady;
  const { name, category = "software", is_critical = false, country, poc_email, contracts = [] } = req.body as {
    name?: string; category?: string; is_critical?: boolean; country?: string; poc_email?: string; contracts?: string[];
  };
  if (!name) return void res.status(400).json({ error: "name required" });

  const vendorId = `VND-${Date.now()}`;
  const tier = assignTier(0, Boolean(is_critical));
  const crta = buildCrta({ vendorId, name, tier });

  try {
    await pool.query(`
      INSERT INTO scm_vendors (vendor_id, name, category, tier, is_critical, country, poc_email, contracts, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [vendorId, name, category, tier, is_critical, country ?? null, poc_email ?? null, contracts, crta]
    );
    res.json({ vendor_id: vendorId, tier, receipt_crta: crta });
  } catch { res.status(500).json({ error: "vendor insert failed" }); }
});

router.get("/scm/vendors", async (req: Request, res: Response) => {
  await scmTableReady;
  const tier   = req.query.tier ? Number(req.query.tier) : undefined;
  const limit  = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(
      `SELECT * FROM scm_vendors ${tier !== undefined ? "WHERE tier=$1 " : ""} ORDER BY tier ASC, risk_score DESC LIMIT ${tier !== undefined ? "$2" : "$1"}`,
      tier !== undefined ? [tier, limit] : [limit]
    );
    res.json({ vendors: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// SCMB: SBOM ingestion
router.post("/scm/sbom", async (req: Request, res: Response) => {
  await scmTableReady;
  const { vendor_id, components, sbom_format = "cyclonedx" } = req.body as {
    vendor_id?: string; components?: Array<{ name: string; version?: string; purl?: string; license?: string }>; sbom_format?: string;
  };
  if (!components?.length) return void res.status(400).json({ error: "components array required" });

  const inserted: string[] = [];
  for (const comp of components) {
    const cid = `COMP-${sha256(comp.name + (comp.version ?? "") + (vendor_id ?? "")).slice(0,12).toUpperCase()}`;
    const crta = buildCrta({ cid, name: comp.name, version: comp.version });
    await pool.query(`
      INSERT INTO scm_sbom_components (component_id, vendor_id, name, version, purl, license, sbom_format, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (component_id) DO NOTHING`,
      [cid, vendor_id ?? null, comp.name, comp.version ?? null, comp.purl ?? null, comp.license ?? null, sbom_format, crta]
    ).catch(() => {});
    inserted.push(cid);
  }
  res.json({ inserted: inserted.length, component_ids: inserted, vendor_id });
});

// SCMC: link CVEs to component
router.post("/scm/sbom/:id/link-cve", async (req: Request, res: Response) => {
  await scmTableReady;
  const { cve_refs } = req.body as { cve_refs?: string[] };
  if (!cve_refs?.length) return void res.status(400).json({ error: "cve_refs array required" });
  try {
    await pool.query(
      `UPDATE scm_sbom_components SET cve_refs=cve_refs||$1, risk_flag=TRUE WHERE component_id=$2`,
      [cve_refs, req.params.id]
    );
    res.json({ ok: true, component_id: req.params.id, cve_refs });
  } catch { res.status(500).json({ error: "link failed" }); }
});

router.get("/scm/sbom", async (req: Request, res: Response) => {
  await scmTableReady;
  const vendor  = req.query.vendor_id as string | undefined;
  const risky   = req.query.risk_flag === "true";
  const limit   = Math.min(100, Number(req.query.limit ?? 30));
  try {
    const where: string[] = [];
    const vals: unknown[] = [];
    if (vendor) { vals.push(vendor); where.push(`vendor_id=$${vals.length}`); }
    if (risky)  where.push("risk_flag=TRUE");
    vals.push(limit);
    const r = await pool.query(
      `SELECT * FROM scm_sbom_components ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY risk_flag DESC, created_at DESC LIMIT $${vals.length}`, vals
    );
    res.json({ components: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// SCMD: provenance attestation
router.post("/scm/provenance", async (req: Request, res: Response) => {
  await scmTableReady;
  const { component_id, source_url, build_hash, signed_by } = req.body as {
    component_id?: string; source_url?: string; build_hash?: string; signed_by?: string;
  };
  if (!component_id) return void res.status(400).json({ error: "component_id required" });
  const provenance = { source_url, build_hash, signed_by, attested_at: new Date().toISOString() };
  const crta = buildCrta({ type: "SCMD", component_id, build_hash });
  try {
    await pool.query(
      `UPDATE scm_sbom_components SET provenance=$1, receipt_crta=$2 WHERE component_id=$3`,
      [JSON.stringify(provenance), crta, component_id]
    );
    res.json({ component_id, provenance, receipt_crta: crta });
  } catch { res.status(500).json({ error: "attestation failed" }); }
});

// SCME: vendor security questionnaire
router.post("/scm/assessments", async (req: Request, res: Response) => {
  await scmTableReady;
  const { vendor_id, answers, assessor } = req.body as {
    vendor_id?: string; answers?: boolean[]; assessor?: string;
  };
  if (!vendor_id) return void res.status(400).json({ error: "vendor_id required" });
  if (!answers?.length) return void res.status(400).json({ error: "answers array required (8 boolean values)" });

  let total = 0;
  const answerMap: Record<string, boolean> = {};
  for (let i = 0; i < QUESTIONNAIRE.length; i++) {
    const q = QUESTIONNAIRE[i];
    const ans = answers[i] ?? false;
    if (ans) total += q.weight;
    answerMap[`q${i + 1}`] = ans;
  }

  const assId = `ASMT-${Date.now()}`;
  const nextReview = new Date(Date.now() + 365 * 86_400_000).toISOString().split("T")[0];
  const crta = buildCrta({ assId, vendorId: vendor_id, score: total });

  try {
    await pool.query(`
      INSERT INTO scm_assessments (assessment_id, vendor_id, total_score, answers, assessor, next_review, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [assId, vendor_id, total, JSON.stringify(answerMap), assessor ?? null, nextReview, crta]
    );
    // Update vendor assessment score + tier
    const tier = assignTier(total, false);
    await pool.query(
      `UPDATE scm_vendors SET assessment_score=$1, last_assessed=NOW(), tier=$2, risk_score=(100-$1), nist_status=$3, updated_at=NOW() WHERE vendor_id=$4`,
      [total, tier, total >= 80 ? "compliant" : total >= 50 ? "partial" : "not_assessed", vendor_id]
    ).catch(() => {});
    res.json({ assessment_id: assId, total_score: total, tier, receipt_crta: crta });
  } catch { res.status(500).json({ error: "assessment failed" }); }
});

// SCMF: force tier re-assignment
router.post("/scm/vendors/:id/tier", async (req: Request, res: Response) => {
  await scmTableReady;
  const { is_critical, justification } = req.body as { is_critical?: boolean; justification?: string };
  const crta = buildCrta({ vendorId: req.params.id, isCritical: is_critical, justification });
  try {
    const vend = await pool.query<{ risk_score: number }>(
      `SELECT risk_score FROM scm_vendors WHERE vendor_id=$1`, [req.params.id]
    );
    const score = vend.rows[0]?.risk_score ?? 0;
    const tier = assignTier(score, Boolean(is_critical));
    await pool.query(
      `UPDATE scm_vendors SET tier=$1, is_critical=$2, updated_at=NOW(), receipt_crta=$3 WHERE vendor_id=$4`,
      [tier, is_critical, crta, req.params.id]
    );
    res.json({ vendor_id: req.params.id, tier, is_critical, justification, receipt_crta: crta });
  } catch { res.status(500).json({ error: "tier update failed" }); }
});

// SCMG: incident tracker
router.post("/scm/incidents", async (req: Request, res: Response) => {
  await scmTableReady;
  const { vendor_id, title, description, severity = "medium", affected_systems = [] } = req.body as {
    vendor_id?: string; title?: string; description?: string; severity?: string; affected_systems?: string[];
  };
  if (!vendor_id || !title) return void res.status(400).json({ error: "vendor_id and title required" });

  const incId = `INC-SCM-${Date.now()}`;
  const crta = buildCrta({ incId, vendorId: vendor_id, title, severity });
  try {
    await pool.query(`
      INSERT INTO scm_incidents (incident_id, vendor_id, title, description, severity, affected_systems, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [incId, vendor_id, title, description ?? null, severity, affected_systems, crta]
    );
    // Escalate vendor risk score on incident
    await pool.query(
      `UPDATE scm_vendors SET risk_score=LEAST(100, risk_score+20), updated_at=NOW() WHERE vendor_id=$1`,
      [vendor_id]
    ).catch(() => {});
    res.json({ incident_id: incId, vendor_id, receipt_crta: crta });
  } catch { res.status(500).json({ error: "incident insert failed" }); }
});

router.get("/scm/incidents", async (req: Request, res: Response) => {
  await scmTableReady;
  const status = req.query.status as string | undefined;
  const limit  = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(
      `SELECT i.*, v.name AS vendor_name, v.tier FROM scm_incidents i LEFT JOIN scm_vendors v ON v.vendor_id=i.vendor_id ${status ? "WHERE i.status=$1 " : ""} ORDER BY i.opened_at DESC LIMIT ${status ? "$2" : "$1"}`,
      status ? [status, limit] : [limit]
    );
    res.json({ incidents: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

router.patch("/scm/incidents/:id", async (req: Request, res: Response) => {
  await scmTableReady;
  const { status } = req.body as { status?: string };
  const valid = ["open","investigating","resolved","closed"];
  if (!status || !valid.includes(status)) return void res.status(400).json({ error: `status must be: ${valid.join("|")}` });
  try {
    await pool.query(
      `UPDATE scm_incidents SET status=$1 ${status === "closed" ? ", closed_at=NOW()" : ""} WHERE incident_id=$2`,
      [status, req.params.id]
    );
    res.json({ ok: true, incident_id: req.params.id, status });
  } catch { res.status(500).json({ error: "update failed" }); }
});

// SCMH: CISA SCRM guidance mapper
router.get("/scm/cisa-scrm", async (_req: Request, res: Response) => {
  await scmTableReady;
  try {
    const vendors = await pool.query<{ cnt: string; mapped: string }>(
      `SELECT COUNT(*) AS cnt, SUM(CASE WHEN cisa_mapped THEN 1 ELSE 0 END) AS mapped FROM scm_vendors`
    );
    const total   = Number(vendors.rows[0]?.cnt ?? 0);
    const mapped  = Number(vendors.rows[0]?.mapped ?? 0);
    res.json({
      practices: CISA_SCRM_PRACTICES,
      vendor_stats: { total, mapped, unmapped: total - mapped, coverage_pct: total ? Math.round(mapped / total * 100) : 0 },
      nist_refs: ["SP 800-161r1 §3.3", "CISA SP 1800-34"],
      cmmc_practices: ["SR.2.111","SR.2.119","SR.3.169"],
    });
  } catch { res.status(500).json({ error: "mapping failed" }); }
});

// SCMI: exec brief
router.get("/scm/brief", async (_req: Request, res: Response) => {
  await scmTableReady;
  try {
    const [vendors, sbom, incidents, asmt] = await Promise.all([
      pool.query<{ total: string; t1: string; t2: string; t3: string; critical: string; avg_risk: string }>(
        `SELECT COUNT(*) AS total,
           SUM(CASE WHEN tier=1 THEN 1 ELSE 0 END) AS t1,
           SUM(CASE WHEN tier=2 THEN 1 ELSE 0 END) AS t2,
           SUM(CASE WHEN tier=3 THEN 1 ELSE 0 END) AS t3,
           SUM(CASE WHEN is_critical THEN 1 ELSE 0 END) AS critical,
           ROUND(AVG(risk_score),1) AS avg_risk
         FROM scm_vendors`
      ),
      pool.query<{ total: string; risky: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN risk_flag THEN 1 ELSE 0 END) AS risky FROM scm_sbom_components`
      ),
      pool.query<{ total: string; open: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open FROM scm_incidents`
      ),
      pool.query<{ avg_score: string }>(
        `SELECT ROUND(AVG(total_score),1) AS avg_score FROM scm_assessments`
      ),
    ]);

    const v = vendors.rows[0]; const s = sbom.rows[0];
    const inc = incidents.rows[0]; const a = asmt.rows[0];

    const crta = buildCrta({ type: "SCMI", totalVendors: v?.total });
    res.json({
      vendors: {
        total: Number(v?.total ?? 0), tier1: Number(v?.t1 ?? 0), tier2: Number(v?.t2 ?? 0),
        tier3: Number(v?.t3 ?? 0), critical: Number(v?.critical ?? 0), avg_risk_score: Number(v?.avg_risk ?? 0),
      },
      sbom: { total_components: Number(s?.total ?? 0), risky_components: Number(s?.risky ?? 0) },
      incidents: { total: Number(inc?.total ?? 0), open: Number(inc?.open ?? 0) },
      assessment: { avg_score: Number(a?.avg_score ?? 0) },
      overall_posture: Number(inc?.open ?? 0) > 0 || Number(v?.avg_risk ?? 0) > 60 ? "at_risk" : "monitored",
      regulatory_refs: ["NIST SP 800-161r1","EO 14028 §4","CMMC SR.2.111","CISA SCRM","NERC CIP-013"],
      receipt_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "brief failed" }); }
});

// SCMJ: evidence bundle
router.get("/scm/evidence", async (_req: Request, res: Response) => {
  await scmTableReady;
  try {
    const [vendors, sbom, incidents, assessments] = await Promise.all([
      pool.query(`SELECT * FROM scm_vendors ORDER BY tier ASC, risk_score DESC LIMIT 20`),
      pool.query(`SELECT * FROM scm_sbom_components WHERE risk_flag=TRUE LIMIT 20`),
      pool.query(`SELECT * FROM scm_incidents ORDER BY opened_at DESC LIMIT 10`),
      pool.query(`SELECT * FROM scm_assessments ORDER BY created_at DESC LIMIT 10`),
    ]);
    const crta = buildCrta({ type: "SCMJ", totalVendors: vendors.rowCount });
    res.json({
      bundle_id: `EVID-SCM-${Date.now()}`,
      vendors: vendors.rows, risky_components: sbom.rows,
      incidents: incidents.rows, assessments: assessments.rows,
      nist_refs: ["SP 800-161r1","SP 800-53 SR-2/SR-3/SR-4"],
      cmmc_practices: ["SR.2.111","SR.2.119","SR.3.169"],
      bundle_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence failed" }); }
});

// GET /scm/stats
router.get("/scm/stats", async (_req: Request, res: Response) => {
  await scmTableReady;
  try {
    const [v, s, i] = await Promise.all([
      pool.query<{ total: string; tier1: string; critical: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN tier=1 THEN 1 ELSE 0 END) AS tier1, SUM(CASE WHEN is_critical THEN 1 ELSE 0 END) AS critical FROM scm_vendors`
      ),
      pool.query<{ total: string; risky: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN risk_flag THEN 1 ELSE 0 END) AS risky FROM scm_sbom_components`
      ),
      pool.query<{ total: string; open: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open FROM scm_incidents`
      ),
    ]);
    res.json({
      total_vendors: Number(v.rows[0]?.total ?? 0),
      tier1_vendors: Number(v.rows[0]?.tier1 ?? 0),
      critical_vendors: Number(v.rows[0]?.critical ?? 0),
      sbom_components: Number(s.rows[0]?.total ?? 0),
      risky_components: Number(s.rows[0]?.risky ?? 0),
      total_incidents: Number(i.rows[0]?.total ?? 0),
      open_incidents: Number(i.rows[0]?.open ?? 0),
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

// GET /scm/questionnaire — template
router.get("/scm/questionnaire", (_req, res) => {
  res.json({ questions: QUESTIONNAIRE.map((q, i) => ({ index: i, ...q })) });
});

export default router;
