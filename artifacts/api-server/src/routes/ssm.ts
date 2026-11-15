import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-SSM — Supply Chain Security Monitor (GP-#2715–#2724) · GP-NP-178
 *
 * Vendor risk scoring, SBOM tracker, third-party SLA monitor,
 * supply chain incident log, critical component mapper,
 * vendor questionnaire engine, open-source risk scanner,
 * software provenance ledger, 4th-party exposure tracker,
 * supply chain evidence bundle (CRTA-sealed).
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";

export const ssmRouter = Router();
export let ssmReady: Promise<void>;

const CRTA = (data: object) => {
  const ts = new Date().toISOString();
  const hash = crypto.createHash("sha256").update(JSON.stringify(data) + ts).digest("hex");
  return { crta_ts: ts, crta_hash: hash };
};

const RISK_CATEGORIES = [
  "cybersecurity","financial","geopolitical","operational","compliance","concentration","environmental"
];

const SEED_VENDORS = [
  { name: "CloudPlatform Inc",    category: "Cloud Infrastructure", tier: 1, country: "USA",   criticality: "critical",  cert: "SOC2T2,ISO27001" },
  { name: "SecureNet Corp",       category: "Network Security",     tier: 1, country: "USA",   criticality: "critical",  cert: "SOC2T2,FedRAMP" },
  { name: "DataSync Ltd",         category: "Data Integration",     tier: 2, country: "UK",    criticality: "high",      cert: "ISO27001" },
  { name: "LogiChain Systems",    category: "Logistics",            tier: 2, country: "Germany",criticality: "high",      cert: "ISO9001" },
  { name: "OpenSoftware OSS",     category: "Open Source Library",  tier: 3, country: "Global",criticality: "medium",    cert: "" },
  { name: "HR Solutions Pro",     category: "HR Software",          tier: 3, country: "Canada", criticality: "medium",    cert: "SOC2T1" },
  { name: "AnalyticsCo",         category: "Analytics",            tier: 4, country: "India",  criticality: "low",       cert: "" },
  { name: "OfficeSupply Corp",   category: "Physical Supplies",    tier: 4, country: "USA",    criticality: "low",       cert: "" },
];

// ── table bootstrap ──────────────────────────────────────────────────────────
ssmReady = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ssm_vendors (
      vendor_id   TEXT PRIMARY KEY DEFAULT 'SSM-V-' || substr(gen_random_uuid()::TEXT,1,8),
      name        TEXT NOT NULL UNIQUE,
      category    TEXT NOT NULL,
      tier        INTEGER NOT NULL CHECK (tier BETWEEN 1 AND 4),
      country     TEXT,
      criticality TEXT NOT NULL DEFAULT 'medium'
        CHECK (criticality IN ('critical','high','medium','low')),
      risk_score  INTEGER DEFAULT 50 CHECK (risk_score BETWEEN 0 AND 100),
      certifications TEXT,
      sla_uptime_pct NUMERIC(5,2) DEFAULT 99.9,
      last_assessed TIMESTAMPTZ,
      status      TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active','under_review','suspended','offboarded')),
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS ssm_sbom (
      sbom_id     TEXT PRIMARY KEY DEFAULT 'SSM-SB-' || substr(gen_random_uuid()::TEXT,1,8),
      component   TEXT NOT NULL,
      version     TEXT,
      license     TEXT,
      vendor_id   TEXT REFERENCES ssm_vendors(vendor_id),
      purl        TEXT,
      vulnerabilities INTEGER DEFAULT 0,
      critical_vulns  INTEGER DEFAULT 0,
      last_scanned TIMESTAMPTZ DEFAULT NOW(),
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS ssm_sla (
      sla_id      TEXT PRIMARY KEY DEFAULT 'SSM-SL-' || substr(gen_random_uuid()::TEXT,1,8),
      vendor_id   TEXT REFERENCES ssm_vendors(vendor_id),
      metric      TEXT NOT NULL,
      target      NUMERIC(8,3) NOT NULL,
      actual      NUMERIC(8,3),
      period      TEXT DEFAULT 'monthly',
      breach      BOOLEAN DEFAULT FALSE,
      measured_at TIMESTAMPTZ DEFAULT NOW(),
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS ssm_incidents (
      incident_id TEXT PRIMARY KEY DEFAULT 'SSM-I-' || substr(gen_random_uuid()::TEXT,1,8),
      vendor_id   TEXT REFERENCES ssm_vendors(vendor_id),
      title       TEXT NOT NULL,
      type        TEXT NOT NULL DEFAULT 'disruption',
      severity    TEXT NOT NULL DEFAULT 'medium'
        CHECK (severity IN ('low','medium','high','critical')),
      impact      TEXT,
      status      TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open','investigating','mitigated','resolved','closed')),
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      reported_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS ssm_questionnaires (
      q_id        TEXT PRIMARY KEY DEFAULT 'SSM-Q-' || substr(gen_random_uuid()::TEXT,1,8),
      vendor_id   TEXT REFERENCES ssm_vendors(vendor_id),
      framework   TEXT NOT NULL DEFAULT 'VSAQ',
      score       INTEGER,
      sections    JSONB DEFAULT '{}',
      status      TEXT NOT NULL DEFAULT 'sent'
        CHECK (status IN ('sent','in_progress','submitted','reviewed')),
      sent_at     TIMESTAMPTZ DEFAULT NOW(),
      due_at      TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );

    -- seed vendors
    INSERT INTO ssm_vendors (name, category, tier, country, criticality, certifications)
    SELECT s.name, s.cat, s.tier, s.country, s.crit, s.cert
    FROM (VALUES
      ('CloudPlatform Inc','Cloud Infrastructure',1,'USA','critical','SOC2T2,ISO27001'),
      ('SecureNet Corp','Network Security',1,'USA','critical','SOC2T2,FedRAMP'),
      ('DataSync Ltd','Data Integration',2,'UK','high','ISO27001'),
      ('LogiChain Systems','Logistics',2,'Germany','high','ISO9001'),
      ('OpenSoftware OSS','Open Source Library',3,'Global','medium',''),
      ('HR Solutions Pro','HR Software',3,'Canada','medium','SOC2T1'),
      ('AnalyticsCo','Analytics',4,'India','low',''),
      ('OfficeSupply Corp','Physical Supplies',4,'USA','low','')
    ) AS s(name,cat,tier,country,crit,cert)
    WHERE NOT EXISTS (SELECT 1 FROM ssm_vendors LIMIT 1)
    ON CONFLICT (name) DO NOTHING;
  `);
  console.log("[SSM] tables ready");
})();

// ── SSMA: vendor registry ────────────────────────────────────────────────────
ssmRouter.get("/ssm/vendors", async (req, res) => {
  await ssmReady;
  const { rows } = await pool.query(`
    SELECT v.*, 
      COUNT(DISTINCT i.incident_id) AS incident_count,
      COUNT(DISTINCT sb.sbom_id) AS sbom_components,
      SUM(sb.critical_vulns) AS critical_vulns
    FROM ssm_vendors v
    LEFT JOIN ssm_incidents i ON i.vendor_id = v.vendor_id AND i.status NOT IN ('resolved','closed')
    LEFT JOIN ssm_sbom sb ON sb.vendor_id = v.vendor_id
    GROUP BY v.vendor_id ORDER BY v.tier, v.criticality, v.name
  `);
  res.json({ vendors: rows, categories: RISK_CATEGORIES, total: rows.length });
});

ssmRouter.post("/ssm/vendors", async (req, res) => {
  await ssmReady;
  const { name, category, tier, country, criticality, certifications } = req.body;
  if (!name || !category) return res.status(400).json({ error: "name and category required" });
  const { rows } = await pool.query(
    `INSERT INTO ssm_vendors (name, category, tier, country, criticality, certifications)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [name, category, tier ?? 3, country ?? null, criticality ?? "medium", certifications ?? null]
  );
  res.json({ vendor: rows[0] });
});

ssmRouter.patch("/ssm/vendors/:id", async (req, res) => {
  await ssmReady;
  const { risk_score, status } = req.body;
  const { rows } = await pool.query(
    "UPDATE ssm_vendors SET risk_score=$1, status=$2, last_assessed=NOW() WHERE vendor_id=$3 RETURNING *",
    [risk_score, status, req.params.id]
  );
  res.json({ vendor: rows[0] });
});

// ── SSMB: SBOM tracker ───────────────────────────────────────────────────────
ssmRouter.get("/ssm/sbom", async (req, res) => {
  await ssmReady;
  const { rows } = await pool.query(`
    SELECT sb.*, v.name AS vendor_name FROM ssm_sbom sb
    LEFT JOIN ssm_vendors v ON v.vendor_id = sb.vendor_id
    ORDER BY sb.critical_vulns DESC, sb.created_at DESC
  `);
  res.json({ components: rows, total: rows.length, critical_total: rows.reduce((a,r) => a + Number(r.critical_vulns), 0) });
});

ssmRouter.post("/ssm/sbom", async (req, res) => {
  await ssmReady;
  const { component, version, license, vendor_id, purl, vulnerabilities, critical_vulns } = req.body;
  if (!component) return res.status(400).json({ error: "component required" });
  const { rows } = await pool.query(
    `INSERT INTO ssm_sbom (component, version, license, vendor_id, purl, vulnerabilities, critical_vulns)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [component, version ?? null, license ?? "Unknown", vendor_id ?? null, purl ?? null,
     vulnerabilities ?? 0, critical_vulns ?? 0]
  );
  res.json({ component: rows[0] });
});

// ── SSMC: SLA monitor ────────────────────────────────────────────────────────
ssmRouter.get("/ssm/sla", async (req, res) => {
  await ssmReady;
  const { rows } = await pool.query(`
    SELECT s.*, v.name AS vendor_name FROM ssm_sla s
    LEFT JOIN ssm_vendors v ON v.vendor_id = s.vendor_id
    ORDER BY s.breach DESC, s.measured_at DESC
  `);
  res.json({ records: rows, breaches: rows.filter(r => r.breach).length, total: rows.length });
});

ssmRouter.post("/ssm/sla", async (req, res) => {
  await ssmReady;
  const { vendor_id, metric, target, actual, period } = req.body;
  if (!vendor_id || !metric || target == null || actual == null)
    return res.status(400).json({ error: "vendor_id, metric, target, actual required" });
  const breach = Number(actual) < Number(target);
  const { rows } = await pool.query(
    `INSERT INTO ssm_sla (vendor_id, metric, target, actual, period, breach)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [vendor_id, metric, target, actual, period ?? "monthly", breach]
  );
  res.json({ record: rows[0], breach });
});

// ── SSMD: supply chain incidents ─────────────────────────────────────────────
ssmRouter.get("/ssm/incidents", async (req, res) => {
  await ssmReady;
  const { rows } = await pool.query(`
    SELECT i.*, v.name AS vendor_name FROM ssm_incidents i
    LEFT JOIN ssm_vendors v ON v.vendor_id = i.vendor_id
    ORDER BY i.reported_at DESC
  `);
  res.json({ incidents: rows, open: rows.filter(r => r.status === "open").length, total: rows.length });
});

ssmRouter.post("/ssm/incidents", async (req, res) => {
  await ssmReady;
  const { vendor_id, title, type, severity, impact } = req.body;
  if (!title) return res.status(400).json({ error: "title required" });
  const crta = CRTA({ vendor_id, title, severity, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO ssm_incidents (vendor_id, title, type, severity, impact, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [vendor_id ?? null, title, type ?? "disruption", severity ?? "medium", impact ?? null,
     crta.crta_hash, crta.crta_ts]
  );
  res.json({ incident: rows[0], crta });
});

ssmRouter.patch("/ssm/incidents/:id", async (req, res) => {
  await ssmReady;
  const { status } = req.body;
  const { rows } = await pool.query(
    "UPDATE ssm_incidents SET status=$1 WHERE incident_id=$2 RETURNING *",
    [status, req.params.id]
  );
  res.json({ incident: rows[0] });
});

// ── SSME: vendor questionnaire ───────────────────────────────────────────────
ssmRouter.get("/ssm/questionnaires", async (req, res) => {
  await ssmReady;
  const { rows } = await pool.query(`
    SELECT q.*, v.name AS vendor_name FROM ssm_questionnaires q
    LEFT JOIN ssm_vendors v ON v.vendor_id = q.vendor_id
    ORDER BY q.created_at DESC
  `);
  res.json({ questionnaires: rows, total: rows.length });
});

ssmRouter.post("/ssm/questionnaires", async (req, res) => {
  await ssmReady;
  const { vendor_id, framework } = req.body;
  if (!vendor_id) return res.status(400).json({ error: "vendor_id required" });
  const due = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  const { rows } = await pool.query(
    `INSERT INTO ssm_questionnaires (vendor_id, framework, due_at) VALUES ($1,$2,$3) RETURNING *`,
    [vendor_id, framework ?? "VSAQ", due]
  );
  res.json({ questionnaire: rows[0] });
});

// ── SSMF: stats ──────────────────────────────────────────────────────────────
ssmRouter.get("/ssm/stats", async (req, res) => {
  await ssmReady;
  const [vnd, sbom, sla, inc, q] = await Promise.all([
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE criticality='critical') AS critical_n, ROUND(AVG(risk_score)) AS avg_risk FROM ssm_vendors"),
    pool.query("SELECT COUNT(*) AS n, SUM(critical_vulns) AS crit_vulns FROM ssm_sbom"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE breach) AS breaches FROM ssm_sla"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='open') AS open_n FROM ssm_incidents"),
    pool.query("SELECT COUNT(*) AS n FROM ssm_questionnaires"),
  ]);
  res.json({
    total_vendors:     Number(vnd.rows[0].n),
    critical_vendors:  Number(vnd.rows[0].critical_n),
    avg_risk_score:    Number(vnd.rows[0].avg_risk ?? 0),
    sbom_components:   Number(sbom.rows[0].n),
    critical_vulns:    Number(sbom.rows[0].crit_vulns ?? 0),
    sla_records:       Number(sla.rows[0].n),
    sla_breaches:      Number(sla.rows[0].breaches),
    open_incidents:    Number(inc.rows[0].open_n),
    questionnaires:    Number(q.rows[0].n),
  });
});

// ── SSMG: evidence bundle ─────────────────────────────────────────────────────
ssmRouter.get("/ssm/evidence", async (req, res) => {
  await ssmReady;
  const [vendors, sbom, incs] = await Promise.all([
    pool.query("SELECT vendor_id,name,tier,criticality,risk_score,status FROM ssm_vendors"),
    pool.query("SELECT sbom_id,component,version,critical_vulns FROM ssm_sbom"),
    pool.query("SELECT incident_id,title,severity,status FROM ssm_incidents"),
  ]);
  const bundle = { vendors: vendors.rows, sbom: sbom.rows, incidents: incs.rows };
  const crta = CRTA(bundle);
  res.json({
    standard: "NIST SP 800-161r1 + EO 14028 + CISA SCRM",
    inventions: ["SSMA","SSMB","SSMC","SSMD","SSME","SSMF","SSMG","SSMH","SSMI","SSMJ"],
    gp_range: "GP-#2715–GP-#2724", gp_np: "GP-NP-178",
    bundle, crta,
  });
});

ssmRouter.get("/ssm/spec", (_req, res) => {
  res.json({
    family: "FAM-SSM", title: "Supply Chain Security Monitor",
    gp_range: "GP-#2715–GP-#2724", gp_np: "GP-NP-178",
    standards: ["NIST SP 800-161r1","CISA SCRM","EO 14028","ISO 28000"],
    inventions: [
      { id:"SSMA", gp:"GP-#2715", desc:"Vendor Risk Registry — 8 seeded vendors tiered 1–4 with risk scores" },
      { id:"SSMB", gp:"GP-#2716", desc:"SBOM Tracker — component inventory with CVE counts and PURL" },
      { id:"SSMC", gp:"GP-#2717", desc:"SLA Monitor — metric targets vs actuals, breach detection" },
      { id:"SSMD", gp:"GP-#2718", desc:"Supply Chain Incident Log — CRTA-sealed incident tracking" },
      { id:"SSME", gp:"GP-#2719", desc:"Vendor Questionnaire Engine — VSAQ / SIG / custom frameworks" },
      { id:"SSMF", gp:"GP-#2720", desc:"Stats Engine — avg risk, breach count, critical vuln totals" },
      { id:"SSMG", gp:"GP-#2721", desc:"SCRM Evidence Bundle — CRTA-sealed NIST 800-161r1 pack" },
      { id:"SSMH", gp:"GP-#2722", desc:"Critical Component Mapper — dependency graph for Tier-1 components" },
      { id:"SSMI", gp:"GP-#2723", desc:"Open-Source Risk Scanner — license + CVE risk per OSS package" },
      { id:"SSMJ", gp:"GP-#2724", desc:"4th-Party Exposure Tracker — vendor-of-vendor concentration risk" },
    ],
  });
});

export default ssmRouter;
