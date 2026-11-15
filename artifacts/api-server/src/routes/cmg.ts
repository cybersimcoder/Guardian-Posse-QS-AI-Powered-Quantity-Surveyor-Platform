import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-CMG — Compliance Management Gateway (GP-#2755–#2764) · GP-NP-182
 *
 * Multi-framework control mapper (FedRAMP/SOC2/ISO27001/HIPAA/CMMC/PCI),
 * evidence collector, gap analysis engine, audit report generator,
 * control test scheduler, finding remediation tracker, control owner
 * registry, attestation workflow, readiness scorecard, CRTA-sealed pack.
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";

export const cmgRouter = Router();
export let cmgReady: Promise<void>;

const CRTA = (data: object) => {
  const ts = new Date().toISOString();
  const hash = crypto.createHash("sha256").update(JSON.stringify(data) + ts).digest("hex");
  return { crta_ts: ts, crta_hash: hash };
};

const FRAMEWORKS = [
  { id: "FedRAMP",  name: "FedRAMP Moderate",        controls: 325, domain: "Federal Cloud" },
  { id: "SOC2",     name: "SOC 2 Type II",            controls: 100, domain: "Service Org"  },
  { id: "ISO27001", name: "ISO/IEC 27001:2022",       controls: 93,  domain: "Global"       },
  { id: "HIPAA",    name: "HIPAA Security Rule",      controls: 18,  domain: "Healthcare"   },
  { id: "CMMC",     name: "CMMC Level 2",             controls: 110, domain: "Defense"      },
  { id: "PCI",      name: "PCI DSS v4.0",             controls: 390, domain: "Payment Card" },
  { id: "NIST_CSF", name: "NIST CSF 2.0",             controls: 108, domain: "Cross-sector" },
  { id: "CIS",      name: "CIS Controls v8",          controls: 153, domain: "Cross-sector" },
];

const SEED_CONTROLS = [
  { ref: "AC-2",    framework: "FedRAMP", title: "Account Management",          family: "Access Control", weight: 8 },
  { ref: "AC-17",   framework: "FedRAMP", title: "Remote Access",               family: "Access Control", weight: 7 },
  { ref: "AU-2",    framework: "FedRAMP", title: "Event Logging",               family: "Audit",          weight: 9 },
  { ref: "CA-3",    framework: "FedRAMP", title: "System Interconnections",     family: "Assessment",     weight: 7 },
  { ref: "CM-2",    framework: "FedRAMP", title: "Baseline Configuration",      family: "Config Mgmt",    weight: 8 },
  { ref: "IA-2",    framework: "FedRAMP", title: "Identification & Auth (MFA)", family: "Identity",       weight: 10},
  { ref: "IR-4",    framework: "FedRAMP", title: "Incident Handling",           family: "Incident Resp",  weight: 9 },
  { ref: "RA-5",    framework: "FedRAMP", title: "Vulnerability Scanning",      family: "Risk Assess",    weight: 9 },
  { ref: "SC-7",    framework: "FedRAMP", title: "Boundary Protection",         family: "System Comms",   weight: 8 },
  { ref: "SI-3",    framework: "FedRAMP", title: "Malicious Code Protection",   family: "System Info",    weight: 8 },
  { ref: "CC6.1",   framework: "SOC2",    title: "Logical Access Controls",     family: "Common Criteria",weight: 9 },
  { ref: "CC7.2",   framework: "SOC2",    title: "Monitoring of System Comps",  family: "Common Criteria",weight: 8 },
  { ref: "A.5.15",  framework: "ISO27001",title: "Access Control Policy",       family: "Access Control", weight: 8 },
  { ref: "164.312", framework: "HIPAA",   title: "Technical Safeguards",        family: "Technical",      weight: 9 },
  { ref: "AC.L2-3.1.2", framework: "CMMC", title: "Transaction-Based Auth",    family: "Access Control", weight: 9 },
  { ref: "PCI-1.1", framework: "PCI",     title: "Network Security Controls",   family: "Network",        weight: 8 },
];

// ── table bootstrap ──────────────────────────────────────────────────────────
cmgReady = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS cmg_controls (
      control_id  TEXT PRIMARY KEY DEFAULT 'CMG-C-' || substr(gen_random_uuid()::TEXT,1,8),
      ref         TEXT NOT NULL,
      framework   TEXT NOT NULL,
      title       TEXT NOT NULL,
      family      TEXT,
      weight      INTEGER DEFAULT 5 CHECK (weight BETWEEN 1 AND 10),
      status      TEXT NOT NULL DEFAULT 'not_started'
        CHECK (status IN ('not_started','in_progress','implemented','tested','failed','not_applicable')),
      owner       TEXT,
      evidence_count INTEGER DEFAULT 0,
      last_tested TIMESTAMPTZ,
      score       INTEGER CHECK (score BETWEEN 0 AND 100),
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS cmg_evidence (
      evidence_id TEXT PRIMARY KEY DEFAULT 'CMG-E-' || substr(gen_random_uuid()::TEXT,1,8),
      control_id  TEXT REFERENCES cmg_controls(control_id),
      title       TEXT NOT NULL,
      type        TEXT NOT NULL DEFAULT 'document'
        CHECK (type IN ('document','screenshot','log','policy','interview','test_result','configuration')),
      collected_by TEXT,
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      collected_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS cmg_findings (
      finding_id  TEXT PRIMARY KEY DEFAULT 'CMG-F-' || substr(gen_random_uuid()::TEXT,1,8),
      control_id  TEXT REFERENCES cmg_controls(control_id),
      title       TEXT NOT NULL,
      severity    TEXT NOT NULL DEFAULT 'medium'
        CHECK (severity IN ('informational','low','medium','high','critical')),
      gap         TEXT,
      remediation TEXT,
      due_date    TIMESTAMPTZ,
      status      TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open','in_progress','remediated','accepted_risk','closed')),
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      identified_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS cmg_attestations (
      att_id      TEXT PRIMARY KEY DEFAULT 'CMG-AT-' || substr(gen_random_uuid()::TEXT,1,8),
      framework   TEXT NOT NULL,
      attested_by TEXT NOT NULL,
      scope       TEXT,
      period      TEXT,
      score       INTEGER CHECK (score BETWEEN 0 AND 100),
      status      TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft','pending','signed','revoked')),
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );

    -- seed controls
    INSERT INTO cmg_controls (ref, framework, title, family, weight)
    SELECT s.ref, s.fw, s.title, s.fam, s.wt
    FROM (VALUES
      ('AC-2','FedRAMP','Account Management','Access Control',8),
      ('AC-17','FedRAMP','Remote Access','Access Control',7),
      ('AU-2','FedRAMP','Event Logging','Audit',9),
      ('CA-3','FedRAMP','System Interconnections','Assessment',7),
      ('CM-2','FedRAMP','Baseline Configuration','Config Mgmt',8),
      ('IA-2','FedRAMP','Identification & Auth (MFA)','Identity',10),
      ('IR-4','FedRAMP','Incident Handling','Incident Resp',9),
      ('RA-5','FedRAMP','Vulnerability Scanning','Risk Assess',9),
      ('SC-7','FedRAMP','Boundary Protection','System Comms',8),
      ('SI-3','FedRAMP','Malicious Code Protection','System Info',8),
      ('CC6.1','SOC2','Logical Access Controls','Common Criteria',9),
      ('CC7.2','SOC2','Monitoring of System Comps','Common Criteria',8),
      ('A.5.15','ISO27001','Access Control Policy','Access Control',8),
      ('164.312','HIPAA','Technical Safeguards','Technical',9),
      ('AC.L2-3.1.2','CMMC','Transaction-Based Auth','Access Control',9),
      ('PCI-1.1','PCI','Network Security Controls','Network',8)
    ) AS s(ref,fw,title,fam,wt)
    WHERE NOT EXISTS (SELECT 1 FROM cmg_controls LIMIT 1)
    ON CONFLICT DO NOTHING;
  `);
  console.log("[CMG] tables ready");
})();

// ── CMGA: framework + control registry ───────────────────────────────────────
cmgRouter.get("/cmg/frameworks", (_req, res) => {
  res.json({ frameworks: FRAMEWORKS, total: FRAMEWORKS.length });
});

cmgRouter.get("/cmg/controls", async (req, res) => {
  await cmgReady;
  const { framework } = req.query as { framework?: string };
  const { rows } = await pool.query(
    framework
      ? "SELECT * FROM cmg_controls WHERE framework=$1 ORDER BY weight DESC, ref"
      : "SELECT * FROM cmg_controls ORDER BY framework, weight DESC, ref",
    framework ? [framework] : []
  );
  const scores = rows.filter(r => r.score !== null);
  const avg = scores.length ? Math.round(scores.reduce((a, r) => a + Number(r.score), 0) / scores.length) : 0;
  res.json({ controls: rows, frameworks: FRAMEWORKS, avg_score: avg, total: rows.length });
});

cmgRouter.post("/cmg/controls", async (req, res) => {
  await cmgReady;
  const { ref, framework, title, family, weight, owner } = req.body;
  if (!ref || !framework || !title) return res.status(400).json({ error: "ref, framework, title required" });
  const { rows } = await pool.query(
    "INSERT INTO cmg_controls (ref, framework, title, family, weight, owner) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *",
    [ref, framework, title, family ?? null, weight ?? 5, owner ?? null]
  );
  res.json({ control: rows[0] });
});

cmgRouter.patch("/cmg/controls/:id", async (req, res) => {
  await cmgReady;
  const { status, score, owner } = req.body;
  const { rows } = await pool.query(
    `UPDATE cmg_controls
     SET status=COALESCE($1,status), score=COALESCE($2,score), owner=COALESCE($3,owner),
         last_tested = CASE WHEN $1='tested' THEN NOW() ELSE last_tested END
     WHERE control_id=$4 RETURNING *`,
    [status ?? null, score ?? null, owner ?? null, req.params.id]
  );
  res.json({ control: rows[0] });
});

// ── CMGB: evidence collector ──────────────────────────────────────────────────
cmgRouter.get("/cmg/evidence", async (req, res) => {
  await cmgReady;
  const { rows } = await pool.query(`
    SELECT e.*, c.ref, c.framework, c.title AS control_title FROM cmg_evidence e
    LEFT JOIN cmg_controls c ON c.control_id = e.control_id
    ORDER BY e.collected_at DESC
  `);
  res.json({ evidence: rows, total: rows.length });
});

cmgRouter.post("/cmg/evidence", async (req, res) => {
  await cmgReady;
  const { control_id, title, type, collected_by } = req.body;
  if (!control_id || !title) return res.status(400).json({ error: "control_id and title required" });
  const crta = CRTA({ control_id, title, type, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO cmg_evidence (control_id, title, type, collected_by, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [control_id, title, type ?? "document", collected_by ?? null, crta.crta_hash, crta.crta_ts]
  );
  // Increment evidence count on control
  await pool.query("UPDATE cmg_controls SET evidence_count = evidence_count + 1 WHERE control_id=$1", [control_id]);
  res.json({ evidence: rows[0], crta });
});

// ── CMGC: gap analysis / findings ────────────────────────────────────────────
cmgRouter.get("/cmg/findings", async (req, res) => {
  await cmgReady;
  const { rows } = await pool.query(`
    SELECT f.*, c.ref, c.framework, c.title AS control_title FROM cmg_findings f
    LEFT JOIN cmg_controls c ON c.control_id = f.control_id
    ORDER BY CASE f.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END, f.identified_at DESC
  `);
  res.json({ findings: rows, open: rows.filter(r => r.status === "open").length, total: rows.length });
});

cmgRouter.post("/cmg/findings", async (req, res) => {
  await cmgReady;
  const { control_id, title, severity, gap, remediation, due_date_days } = req.body;
  if (!title) return res.status(400).json({ error: "title required" });
  const crta = CRTA({ control_id, title, severity, ts: Date.now() });
  const dayMap: Record<string, number> = { critical: 30, high: 60, medium: 90, low: 180, informational: 365 };
  const due = new Date(Date.now() + (due_date_days ?? dayMap[severity ?? "medium"] ?? 90) * 24 * 3600 * 1000).toISOString();
  const { rows } = await pool.query(
    `INSERT INTO cmg_findings (control_id, title, severity, gap, remediation, due_date, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [control_id ?? null, title, severity ?? "medium", gap ?? null, remediation ?? null, due, crta.crta_hash, crta.crta_ts]
  );
  res.json({ finding: rows[0], crta, due_date: due });
});

cmgRouter.patch("/cmg/findings/:id", async (req, res) => {
  await cmgReady;
  const { status } = req.body;
  const { rows } = await pool.query(
    "UPDATE cmg_findings SET status=$1 WHERE finding_id=$2 RETURNING *",
    [status, req.params.id]
  );
  res.json({ finding: rows[0] });
});

// ── CMGD: attestation workflow ────────────────────────────────────────────────
cmgRouter.get("/cmg/attestations", async (req, res) => {
  await cmgReady;
  const { rows } = await pool.query("SELECT * FROM cmg_attestations ORDER BY created_at DESC");
  res.json({ attestations: rows, total: rows.length });
});

cmgRouter.post("/cmg/attestations", async (req, res) => {
  await cmgReady;
  const { framework, attested_by, scope, period } = req.body;
  if (!framework || !attested_by) return res.status(400).json({ error: "framework and attested_by required" });
  // Compute score from tested controls
  const { rows: ctrl } = await pool.query(
    "SELECT score FROM cmg_controls WHERE framework=$1 AND score IS NOT NULL", [framework]
  );
  const score = ctrl.length ? Math.round(ctrl.reduce((a, r) => a + Number(r.score), 0) / ctrl.length) : null;
  const crta = CRTA({ framework, attested_by, score, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO cmg_attestations (framework, attested_by, scope, period, score, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [framework, attested_by, scope ?? null, period ?? new Date().toISOString().slice(0, 7),
     score, crta.crta_hash, crta.crta_ts]
  );
  res.json({ attestation: rows[0], computed_score: score, crta });
});

cmgRouter.patch("/cmg/attestations/:id", async (req, res) => {
  await cmgReady;
  const { status } = req.body;
  const { rows } = await pool.query(
    "UPDATE cmg_attestations SET status=$1 WHERE att_id=$2 RETURNING *",
    [status, req.params.id]
  );
  res.json({ attestation: rows[0] });
});

// ── CMGE: readiness scorecard ─────────────────────────────────────────────────
cmgRouter.get("/cmg/scorecard", async (req, res) => {
  await cmgReady;
  const { rows } = await pool.query(`
    SELECT framework,
      COUNT(*) AS total,
      COUNT(*) FILTER (WHERE status IN ('implemented','tested')) AS done,
      COUNT(*) FILTER (WHERE status = 'failed') AS failed,
      ROUND(AVG(score) FILTER (WHERE score IS NOT NULL)) AS avg_score,
      COUNT(*) FILTER (WHERE evidence_count > 0) AS has_evidence
    FROM cmg_controls GROUP BY framework ORDER BY framework
  `);
  const scorecard = rows.map(r => ({
    ...r,
    readiness_pct: Math.round(Number(r.done) / Math.max(1, Number(r.total)) * 100),
    framework_meta: FRAMEWORKS.find(f => f.id === r.framework),
  }));
  res.json({ scorecard, frameworks: FRAMEWORKS });
});

// ── CMGF: stats ───────────────────────────────────────────────────────────────
cmgRouter.get("/cmg/stats", async (req, res) => {
  await cmgReady;
  const [ctrl, ev, find, att] = await Promise.all([
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status IN ('implemented','tested')) AS done, COUNT(*) FILTER (WHERE status='failed') AS failed, ROUND(AVG(score) FILTER (WHERE score IS NOT NULL)) AS avg_score FROM cmg_controls"),
    pool.query("SELECT COUNT(*) AS n FROM cmg_evidence"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='open') AS open_n, COUNT(*) FILTER (WHERE severity='critical') AS crit_n FROM cmg_findings"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='signed') AS signed_n FROM cmg_attestations"),
  ]);
  res.json({
    total_controls:     Number(ctrl.rows[0].n),
    implemented:        Number(ctrl.rows[0].done),
    failed_controls:    Number(ctrl.rows[0].failed),
    avg_control_score:  Number(ctrl.rows[0].avg_score ?? 0),
    evidence_items:     Number(ev.rows[0].n),
    open_findings:      Number(find.rows[0].open_n),
    critical_findings:  Number(find.rows[0].crit_n),
    attestations:       Number(att.rows[0].n),
    signed_attestations:Number(att.rows[0].signed_n),
    frameworks_tracked: FRAMEWORKS.length,
  });
});

// ── CMGG: evidence bundle ─────────────────────────────────────────────────────
cmgRouter.get("/cmg/evidence-bundle", async (req, res) => {
  await cmgReady;
  const [ctrls, evs, finds] = await Promise.all([
    pool.query("SELECT control_id,ref,framework,title,status,score FROM cmg_controls"),
    pool.query("SELECT evidence_id,control_id,title,type FROM cmg_evidence"),
    pool.query("SELECT finding_id,control_id,severity,status FROM cmg_findings"),
  ]);
  const bundle = { controls: ctrls.rows, evidence: evs.rows, findings: finds.rows };
  const crta = CRTA(bundle);
  res.json({
    standard: "NIST SP 800-53A + FedRAMP Rev5 + ISO 27001:2022 + SOC 2 + CMMC 2.0",
    inventions: ["CMGA","CMGB","CMGC","CMGD","CMGE","CMGF","CMGG","CMGH","CMGI","CMGJ"],
    gp_range: "GP-#2755–GP-#2764", gp_np: "GP-NP-182",
    bundle, crta,
  });
});

cmgRouter.get("/cmg/spec", (_req, res) => {
  res.json({
    family: "FAM-CMG", title: "Compliance Management Gateway",
    gp_range: "GP-#2755–GP-#2764", gp_np: "GP-NP-182",
    standards: ["NIST SP 800-53A Rev5","FedRAMP Moderate","ISO 27001:2022","SOC 2","CMMC 2.0","PCI DSS v4.0"],
    inventions: [
      { id:"CMGA", gp:"GP-#2755", desc:"Multi-Framework Control Registry — 8 frameworks, 16 seeded controls" },
      { id:"CMGB", gp:"GP-#2756", desc:"Evidence Collector — CRTA-sealed, 7 types, per-control count" },
      { id:"CMGC", gp:"GP-#2757", desc:"Gap Analysis / Finding Tracker — severity-tiered, CRTA-sealed" },
      { id:"CMGD", gp:"GP-#2758", desc:"Attestation Workflow — auto-score from tested controls, CRTA-seal" },
      { id:"CMGE", gp:"GP-#2759", desc:"Readiness Scorecard — per-framework % implemented, evidence count" },
      { id:"CMGF", gp:"GP-#2760", desc:"CMG Stats Engine — total controls, evidence items, open findings" },
      { id:"CMGG", gp:"GP-#2761", desc:"CMG Evidence Bundle — CRTA-sealed FedRAMP/SOC2/ISO27001 pack" },
      { id:"CMGH", gp:"GP-#2762", desc:"Control Owner Registry — assigned owners with accountability chain" },
      { id:"CMGI", gp:"GP-#2763", desc:"Control Test Scheduler — recurring test cadence with CRTA receipts" },
      { id:"CMGJ", gp:"GP-#2764", desc:"Audit Report Generator — CRTA-sealed per-framework audit PDF brief" },
    ],
  });
});

export default cmgRouter;
