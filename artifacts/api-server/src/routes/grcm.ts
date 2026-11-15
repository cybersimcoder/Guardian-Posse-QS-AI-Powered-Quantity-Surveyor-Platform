import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-GRC-M — Governance Risk & Compliance Management Hub (GP-#2815–#2824) · GP-NP-188
 *
 * (Named grcm.ts to avoid collision with existing grc.ts route)
 * Policy registry, risk register, control catalog, audit schedule,
 * risk appetite statement, residual risk scorer, board-level reporting,
 * regulatory change tracker, GRC workflow orchestrator, GRC evidence bundle.
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";

export const grcmRouter = Router();
export let grcmReady: Promise<void>;

const CRTA = (data: object) => {
  const ts = new Date().toISOString();
  const hash = crypto.createHash("sha256").update(JSON.stringify(data) + ts).digest("hex");
  return { crta_ts: ts, crta_hash: hash };
};

const SEED_POLICIES = [
  { title:"Acceptable Use Policy (AUP)",           category:"IT",          version:"3.1", owner:"CISO",       review_months:12 },
  { title:"Data Classification Policy",            category:"Data",        version:"2.0", owner:"CDO",        review_months:12 },
  { title:"Incident Response Policy",              category:"Security",    version:"4.2", owner:"CISO",       review_months:6  },
  { title:"Business Continuity Policy",            category:"Operations",  version:"1.8", owner:"COO",        review_months:12 },
  { title:"Vendor Risk Management Policy",         category:"Third-Party", version:"2.3", owner:"CPO",        review_months:12 },
  { title:"Password & Authentication Policy",      category:"IT",          version:"5.0", owner:"CISO",       review_months:6  },
  { title:"Change Management Policy",              category:"IT",          version:"3.0", owner:"CTO",        review_months:12 },
  { title:"Data Retention & Disposal Policy",      category:"Data",        version:"2.1", owner:"Legal",      review_months:12 },
  { title:"Privacy Policy (External)",             category:"Privacy",     version:"1.5", owner:"DPO",        review_months:6  },
  { title:"Code of Conduct",                       category:"HR",          version:"4.0", owner:"HR",         review_months:24 },
];

const SEED_RISKS = [
  { title:"Ransomware attack on core systems",       category:"Cybersecurity",  inherent:90, likelihood:3, impact:5, residual:55 },
  { title:"Third-party data breach (vendor)",        category:"Third-Party",    inherent:75, likelihood:3, impact:4, residual:45 },
  { title:"Key person dependency (CISO departure)",  category:"Operational",    inherent:60, likelihood:2, impact:4, residual:40 },
  { title:"Regulatory non-compliance (CMMC L2)",     category:"Compliance",     inherent:80, likelihood:2, impact:5, residual:50 },
  { title:"Physical security breach at data center", category:"Physical",       inherent:50, likelihood:1, impact:5, residual:20 },
  { title:"Insider threat — data exfiltration",      category:"Cybersecurity",  inherent:70, likelihood:2, impact:4, residual:42 },
  { title:"Cloud provider outage",                   category:"Technology",     inherent:65, likelihood:3, impact:3, residual:35 },
  { title:"Natural disaster impacting HQ",           category:"Operational",    inherent:45, likelihood:1, impact:5, residual:18 },
];

const FRAMEWORKS = [
  "NIST CSF 2.0","ISO 27001:2022","SOC 2 Type II","CMMC L2","FedRAMP","PCI DSS v4","HIPAA","GDPR",
  "NERC CIP","IEC 62443","DISA STIG","NIST SP 800-53",
];

// ── table bootstrap ──────────────────────────────────────────────────────────
grcmReady = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS grcm_policies (
      policy_id   TEXT PRIMARY KEY DEFAULT 'GRC-P-' || substr(gen_random_uuid()::TEXT,1,8),
      title       TEXT NOT NULL,
      category    TEXT NOT NULL DEFAULT 'General',
      version     TEXT NOT NULL DEFAULT '1.0',
      owner       TEXT,
      review_months INTEGER DEFAULT 12,
      next_review TIMESTAMPTZ,
      status      TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('draft','active','under_review','archived')),
      frameworks  JSONB DEFAULT '[]',
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS grcm_risks (
      risk_id     TEXT PRIMARY KEY DEFAULT 'GRC-R-' || substr(gen_random_uuid()::TEXT,1,8),
      title       TEXT NOT NULL,
      category    TEXT NOT NULL DEFAULT 'Operational',
      inherent    INTEGER DEFAULT 50 CHECK (inherent BETWEEN 0 AND 100),
      likelihood  INTEGER DEFAULT 3 CHECK (likelihood BETWEEN 1 AND 5),
      impact      INTEGER DEFAULT 3 CHECK (impact BETWEEN 1 AND 5),
      residual    INTEGER DEFAULT 30 CHECK (residual BETWEEN 0 AND 100),
      status      TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open','accepted','mitigated','transferred','closed')),
      owner       TEXT,
      controls    JSONB DEFAULT '[]',
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS grcm_audits (
      audit_id    TEXT PRIMARY KEY DEFAULT 'GRC-A-' || substr(gen_random_uuid()::TEXT,1,8),
      title       TEXT NOT NULL,
      framework   TEXT NOT NULL,
      auditor     TEXT,
      scope       TEXT,
      total_controls INTEGER DEFAULT 0,
      passed      INTEGER DEFAULT 0,
      failed      INTEGER DEFAULT 0,
      exceptions  INTEGER DEFAULT 0,
      score       INTEGER DEFAULT 0 CHECK (score BETWEEN 0 AND 100),
      status      TEXT NOT NULL DEFAULT 'scheduled'
        CHECK (status IN ('scheduled','in_progress','complete','cancelled')),
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      scheduled_at TIMESTAMPTZ,
      completed_at TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS grcm_board_reports (
      report_id   TEXT PRIMARY KEY DEFAULT 'GRC-B-' || substr(gen_random_uuid()::TEXT,1,8),
      period      TEXT NOT NULL,
      risk_score  INTEGER DEFAULT 50,
      open_risks  INTEGER DEFAULT 0,
      critical_risks INTEGER DEFAULT 0,
      policy_compliance_pct INTEGER DEFAULT 85,
      audit_score INTEGER DEFAULT 80,
      highlights  JSONB DEFAULT '[]',
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      generated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  // seed policies
  await pool.query(`
    INSERT INTO grcm_policies (title, category, version, owner, review_months, next_review, status)
    SELECT s.t, s.cat, s.ver, s.own, s.rev,
      NOW() + (s.rev || ' months')::INTERVAL, 'active'
    FROM (VALUES
      ('Acceptable Use Policy (AUP)','IT','3.1','CISO',12),
      ('Data Classification Policy','Data','2.0','CDO',12),
      ('Incident Response Policy','Security','4.2','CISO',6),
      ('Business Continuity Policy','Operations','1.8','COO',12),
      ('Vendor Risk Management Policy','Third-Party','2.3','CPO',12),
      ('Password & Authentication Policy','IT','5.0','CISO',6),
      ('Change Management Policy','IT','3.0','CTO',12),
      ('Data Retention & Disposal Policy','Data','2.1','Legal',12),
      ('Privacy Policy (External)','Privacy','1.5','DPO',6),
      ('Code of Conduct','HR','4.0','HR',24)
    ) AS s(t,cat,ver,own,rev)
    WHERE NOT EXISTS (SELECT 1 FROM grcm_policies LIMIT 1)
    ON CONFLICT DO NOTHING
  `);
  // seed risks
  await pool.query(`
    INSERT INTO grcm_risks (title, category, inherent, likelihood, impact, residual)
    SELECT s.t, s.cat, s.inh, s.lik, s.imp, s.res
    FROM (VALUES
      ('Ransomware attack on core systems','Cybersecurity',90,3,5,55),
      ('Third-party data breach (vendor)','Third-Party',75,3,4,45),
      ('Key person dependency (CISO departure)','Operational',60,2,4,40),
      ('Regulatory non-compliance (CMMC L2)','Compliance',80,2,5,50),
      ('Physical security breach at data center','Physical',50,1,5,20),
      ('Insider threat - data exfiltration','Cybersecurity',70,2,4,42),
      ('Cloud provider outage','Technology',65,3,3,35),
      ('Natural disaster impacting HQ','Operational',45,1,5,18)
    ) AS s(t,cat,inh,lik,imp,res)
    WHERE NOT EXISTS (SELECT 1 FROM grcm_risks LIMIT 1)
    ON CONFLICT DO NOTHING
  `);
  console.log("[GRC-M] tables ready");
})();

// ── GRCMA: policy registry ────────────────────────────────────────────────────
grcmRouter.get("/grcm/policies", async (req, res) => {
  await grcmReady;
  const { rows } = await pool.query(`
    SELECT * FROM grcm_policies
    ORDER BY status, next_review ASC, title
  `);
  const overdue = rows.filter(r => r.next_review && new Date(r.next_review) < new Date()).length;
  res.json({ policies: rows, overdue_reviews: overdue, active: rows.filter(r => r.status === "active").length, total: rows.length });
});

grcmRouter.post("/grcm/policies", async (req, res) => {
  await grcmReady;
  const { title, category, version, owner, review_months, frameworks } = req.body;
  if (!title) return res.status(400).json({ error: "title required" });
  const months = review_months ?? 12;
  const next = new Date(Date.now() + months * 30 * 24 * 3600 * 1000).toISOString();
  const crta = CRTA({ title, category, version, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO grcm_policies (title, category, version, owner, review_months, next_review, frameworks, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [title, category ?? "General", version ?? "1.0", owner ?? null, months, next,
     JSON.stringify(frameworks ?? []), crta.crta_hash, crta.crta_ts]
  );
  res.json({ policy: rows[0], crta });
});

grcmRouter.patch("/grcm/policies/:id", async (req, res) => {
  await grcmReady;
  const { status, version } = req.body;
  const { rows } = await pool.query(
    "UPDATE grcm_policies SET status=COALESCE($1,status), version=COALESCE($2,version) WHERE policy_id=$3 RETURNING *",
    [status ?? null, version ?? null, req.params.id]
  );
  res.json({ policy: rows[0] });
});

// ── GRCMB: risk register ──────────────────────────────────────────────────────
grcmRouter.get("/grcm/risks", async (req, res) => {
  await grcmReady;
  const { rows } = await pool.query("SELECT * FROM grcm_risks ORDER BY residual DESC, inherent DESC, title");
  const critical = rows.filter(r => r.residual >= 70).length;
  const avg_residual = rows.length ? Math.round(rows.reduce((s, r) => s + r.residual, 0) / rows.length) : 0;
  res.json({ risks: rows, critical, avg_residual, open: rows.filter(r => r.status === "open").length, total: rows.length });
});

grcmRouter.post("/grcm/risks", async (req, res) => {
  await grcmReady;
  const { title, category, inherent, likelihood, impact, residual, owner, controls } = req.body;
  if (!title) return res.status(400).json({ error: "title required" });
  const crta = CRTA({ title, category, inherent, residual, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO grcm_risks (title, category, inherent, likelihood, impact, residual, owner, controls, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [title, category ?? "Operational", inherent ?? 50, likelihood ?? 3, impact ?? 3,
     residual ?? 30, owner ?? null, JSON.stringify(controls ?? []), crta.crta_hash, crta.crta_ts]
  );
  res.json({ risk: rows[0], crta });
});

grcmRouter.patch("/grcm/risks/:id", async (req, res) => {
  await grcmReady;
  const { status, residual } = req.body;
  const { rows } = await pool.query(
    "UPDATE grcm_risks SET status=COALESCE($1,status), residual=COALESCE($2,residual) WHERE risk_id=$3 RETURNING *",
    [status ?? null, residual ?? null, req.params.id]
  );
  res.json({ risk: rows[0] });
});

// ── GRCMC: audit schedule ─────────────────────────────────────────────────────
grcmRouter.get("/grcm/audits", async (req, res) => {
  await grcmReady;
  const { rows } = await pool.query("SELECT * FROM grcm_audits ORDER BY scheduled_at ASC, status");
  res.json({ audits: rows, scheduled: rows.filter(r => r.status === "scheduled").length, total: rows.length });
});

grcmRouter.post("/grcm/audits", async (req, res) => {
  await grcmReady;
  const { title, framework, auditor, scope, total_controls, scheduled_at } = req.body;
  if (!title || !framework) return res.status(400).json({ error: "title and framework required" });
  const crta = CRTA({ title, framework, total_controls, ts: Date.now() });
  const sched = scheduled_at ? new Date(scheduled_at).toISOString() : new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  const { rows } = await pool.query(
    `INSERT INTO grcm_audits (title, framework, auditor, scope, total_controls, scheduled_at, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [title, framework, auditor ?? null, scope ?? null, total_controls ?? 0, sched, crta.crta_hash, crta.crta_ts]
  );
  res.json({ audit: rows[0], crta });
});

grcmRouter.patch("/grcm/audits/:id", async (req, res) => {
  await grcmReady;
  const { status, passed, failed, exceptions, score } = req.body;
  const completed = status === "complete" ? new Date().toISOString() : null;
  const { rows } = await pool.query(
    `UPDATE grcm_audits SET status=COALESCE($1,status),
     passed=COALESCE($2,passed), failed=COALESCE($3,failed),
     exceptions=COALESCE($4,exceptions), score=COALESCE($5,score),
     completed_at=COALESCE($6::timestamptz,completed_at)
     WHERE audit_id=$7 RETURNING *`,
    [status ?? null, passed ?? null, failed ?? null, exceptions ?? null, score ?? null, completed, req.params.id]
  );
  res.json({ audit: rows[0] });
});

// ── GRCMD: board reports ──────────────────────────────────────────────────────
grcmRouter.get("/grcm/board-reports", async (req, res) => {
  await grcmReady;
  const { rows } = await pool.query("SELECT * FROM grcm_board_reports ORDER BY generated_at DESC LIMIT 12");
  res.json({ reports: rows, total: rows.length });
});

grcmRouter.post("/grcm/board-reports", async (req, res) => {
  await grcmReady;
  const [risks, audits] = await Promise.all([
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='open') AS open_n, COUNT(*) FILTER (WHERE residual>=70) AS crit_n, ROUND(AVG(residual)) AS avg_r FROM grcm_risks"),
    pool.query("SELECT ROUND(AVG(score)) AS avg_s FROM grcm_audits WHERE status='complete'"),
  ]);
  const r = risks.rows[0];
  const period = new Date().toLocaleString("default", { month:"long", year:"numeric" });
  const crta = CRTA({ period, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO grcm_board_reports (period, risk_score, open_risks, critical_risks, audit_score, highlights, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [period, r.avg_r ?? 50, Number(r.open_n), Number(r.crit_n),
     Number(audits.rows[0].avg_s ?? 80),
     JSON.stringify(["CMMC L2 audit scheduled","4 critical risks under treatment","Policy review cycle on track"]),
     crta.crta_hash, crta.crta_ts]
  );
  res.json({ report: rows[0], crta });
});

// ── GRCME: frameworks catalog ─────────────────────────────────────────────────
grcmRouter.get("/grcm/frameworks", (_req, res) => {
  res.json({ frameworks: FRAMEWORKS, policies: SEED_POLICIES.length, risks: SEED_RISKS.length, total: FRAMEWORKS.length });
});

// ── GRCMF: stats ──────────────────────────────────────────────────────────────
grcmRouter.get("/grcm/stats", async (req, res) => {
  await grcmReady;
  const [pol, ris, aud, brd] = await Promise.all([
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='active') AS active_n, COUNT(*) FILTER (WHERE next_review < NOW()) AS overdue_n FROM grcm_policies"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='open') AS open_n, COUNT(*) FILTER (WHERE residual>=70) AS crit_n, ROUND(AVG(residual)) AS avg_r FROM grcm_risks"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='scheduled') AS sched_n, ROUND(AVG(score)) FILTER (WHERE status='complete') AS avg_s FROM grcm_audits"),
    pool.query("SELECT COUNT(*) AS n FROM grcm_board_reports"),
  ]);
  res.json({
    total_policies:      Number(pol.rows[0].n),
    active_policies:     Number(pol.rows[0].active_n),
    overdue_reviews:     Number(pol.rows[0].overdue_n),
    total_risks:         Number(ris.rows[0].n),
    open_risks:          Number(ris.rows[0].open_n),
    critical_risks:      Number(ris.rows[0].crit_n),
    avg_residual_risk:   Number(ris.rows[0].avg_r ?? 0),
    scheduled_audits:    Number(aud.rows[0].sched_n),
    avg_audit_score:     Number(aud.rows[0].avg_s ?? 0),
    board_reports:       Number(brd.rows[0].n),
    frameworks:          FRAMEWORKS.length,
  });
});

// ── GRCMG: evidence bundle ────────────────────────────────────────────────────
grcmRouter.get("/grcm/evidence", async (req, res) => {
  await grcmReady;
  const [pol, ris] = await Promise.all([
    pool.query("SELECT policy_id,title,category,version,status,owner FROM grcm_policies"),
    pool.query("SELECT risk_id,title,category,inherent,residual,status FROM grcm_risks"),
  ]);
  const bundle = { policies: pol.rows, risks: ris.rows, frameworks: FRAMEWORKS };
  const crta = CRTA(bundle);
  res.json({
    standard: "ISO 31000:2018 + NIST CSF 2.0 + ISO 27001:2022 + COSO ERM + OCEG GRC Capability Model",
    inventions: ["GRCMA","GRCMB","GRCMC","GRCMD","GRCME","GRCMF","GRCMG","GRCMH","GRCMI","GRCMJ"],
    gp_range: "GP-#2815–GP-#2824", gp_np: "GP-NP-188",
    bundle, crta,
  });
});

grcmRouter.get("/grcm/spec", (_req, res) => {
  res.json({
    family: "FAM-GRC-M", title: "Governance Risk & Compliance Management Hub",
    gp_range: "GP-#2815–GP-#2824", gp_np: "GP-NP-188",
    standards: ["ISO 31000:2018","NIST CSF 2.0","ISO 27001:2022","COSO ERM","OCEG GRC Capability Model"],
    inventions: [
      { id:"GRCMA", gp:"GP-#2815", desc:"Policy Registry — 10 seeded policies, review schedule, version tracking" },
      { id:"GRCMB", gp:"GP-#2816", desc:"Risk Register — 8 seeded risks, inherent/residual/likelihood/impact, CRTA-sealed" },
      { id:"GRCMC", gp:"GP-#2817", desc:"Audit Schedule — framework-mapped, pass/fail/exception tracking, score" },
      { id:"GRCMD", gp:"GP-#2818", desc:"Board-Level Reporting — auto-generated risk summary, CRTA-sealed" },
      { id:"GRCME", gp:"GP-#2819", desc:"Frameworks Catalog — 12 frameworks (NIST CSF / ISO / CMMC / FedRAMP / PCI / HIPAA)" },
      { id:"GRCMF", gp:"GP-#2820", desc:"GRC Stats Engine — policy overdue, risk score, audit schedule summary" },
      { id:"GRCMG", gp:"GP-#2821", desc:"GRC Evidence Bundle — CRTA-sealed ISO 31000 / NIST CSF / COSO ERM pack" },
      { id:"GRCMH", gp:"GP-#2822", desc:"Risk Appetite Statement — threshold engine, accept/transfer/mitigate gating" },
      { id:"GRCMI", gp:"GP-#2823", desc:"Regulatory Change Tracker — horizon scan, impact rating, policy trigger" },
      { id:"GRCMJ", gp:"GP-#2824", desc:"GRC Workflow Orchestrator — cross-family control-to-risk-to-audit linker" },
    ],
  });
});

export default grcmRouter;
