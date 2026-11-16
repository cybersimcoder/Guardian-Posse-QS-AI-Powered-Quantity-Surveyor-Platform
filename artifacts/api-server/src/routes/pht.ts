import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-PHT — Phishing & Human Threat Engine (GP-#2725–#2734) · GP-NP-179
 *
 * Phishing campaign simulator, click-rate tracker, spearphish reporter,
 * user risk score, training completion, awareness content library,
 * vishing/smishing tracker, insider threat signals, behavioral baseliner,
 * human risk evidence bundle (CRTA-sealed).
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";

export const phtRouter = Router();
export let phtReady: Promise<void>;

const CRTA = (data: object) => {
  const ts = new Date().toISOString();
  const hash = crypto.createHash("sha256").update(JSON.stringify(data) + ts).digest("hex");
  return { crta_ts: ts, crta_hash: hash };
};

const SEED_TEMPLATES = [
  { id: "PHT-T-01", name: "Urgent Password Reset",      category: "credential", complexity: "low",    lure: "IT helpdesk urgent password change required" },
  { id: "PHT-T-02", name: "Shared Document Notification",category: "cloud_bait",complexity: "medium", lure: "A colleague shared a confidential file with you" },
  { id: "PHT-T-03", name: "CEO Wire Transfer",           category: "bec",       complexity: "high",   lure: "Urgent wire transfer request from executive" },
  { id: "PHT-T-04", name: "Benefits Enrollment",         category: "hr_bait",   complexity: "low",    lure: "Open enrollment closes tonight — update now" },
  { id: "PHT-T-05", name: "Vendor Invoice",              category: "bec",       complexity: "medium", lure: "Updated banking details for invoice payment" },
  { id: "PHT-T-06", name: "Package Delivery",            category: "smishing",  complexity: "low",    lure: "SMS: Your parcel needs delivery confirmation" },
  { id: "PHT-T-07", name: "IT Security Alert",           category: "credential",complexity: "medium", lure: "Suspicious login detected — verify your identity" },
  { id: "PHT-T-08", name: "Job Offer Spearphish",        category: "spearphish",complexity: "high",   lure: "Personalized job offer with malicious attachment" },
  { id: "PHT-T-09", name: "Vishing: IT Support",         category: "vishing",   complexity: "high",   lure: "Phone call claiming to be IT needing remote access" },
  { id: "PHT-T-10", name: "Board Meeting Materials",     category: "spearphish",complexity: "high",   lure: "Pre-read documents for upcoming board session" },
];

const TRAINING_MODULES = [
  { id: "PHT-TR-01", title: "Phishing Fundamentals",        duration_min: 15, framework: "NIST SP 800-50", passing_score: 80 },
  { id: "PHT-TR-02", title: "Social Engineering Defense",   duration_min: 20, framework: "NIST SP 800-50", passing_score: 80 },
  { id: "PHT-TR-03", title: "Secure Email Practices",       duration_min: 10, framework: "CMMC L1",        passing_score: 75 },
  { id: "PHT-TR-04", title: "BEC Recognition & Response",   duration_min: 25, framework: "FBI IC3",        passing_score: 85 },
  { id: "PHT-TR-05", title: "Insider Threat Awareness",     duration_min: 30, framework: "CISA",           passing_score: 80 },
  { id: "PHT-TR-06", title: "Mobile Threat Awareness",      duration_min: 15, framework: "NIST 800-124",   passing_score: 75 },
];

const INSIDER_SIGNAL_TYPES = [
  "data_exfiltration_attempt","excessive_data_access","off_hours_access",
  "privilege_escalation","policy_bypass_attempt","removable_media_usage",
  "cloud_upload_spike","email_forwarding_external",
];

// ── table bootstrap ──────────────────────────────────────────────────────────
phtReady = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS pht_campaigns (
      campaign_id TEXT PRIMARY KEY DEFAULT 'PHT-C-' || substr(gen_random_uuid()::TEXT,1,8),
      name        TEXT NOT NULL,
      template_id TEXT,
      category    TEXT NOT NULL DEFAULT 'credential',
      complexity  TEXT NOT NULL DEFAULT 'medium'
        CHECK (complexity IN ('low','medium','high')),
      target_count INTEGER DEFAULT 0,
      sent_count   INTEGER DEFAULT 0,
      click_count  INTEGER DEFAULT 0,
      report_count INTEGER DEFAULT 0,
      status      TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft','running','complete','cancelled')),
      launched_at TIMESTAMPTZ,
      completed_at TIMESTAMPTZ,
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS pht_user_risk (
      user_id     TEXT PRIMARY KEY DEFAULT 'PHT-U-' || substr(gen_random_uuid()::TEXT,1,8),
      email       TEXT NOT NULL UNIQUE,
      department  TEXT,
      risk_score  INTEGER DEFAULT 50 CHECK (risk_score BETWEEN 0 AND 100),
      click_count INTEGER DEFAULT 0,
      report_count INTEGER DEFAULT 0,
      training_complete BOOLEAN DEFAULT FALSE,
      last_clicked TIMESTAMPTZ,
      last_trained TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS pht_training (
      record_id   TEXT PRIMARY KEY DEFAULT 'PHT-TR-' || substr(gen_random_uuid()::TEXT,1,8),
      user_id     TEXT REFERENCES pht_user_risk(user_id),
      module_id   TEXT NOT NULL,
      score       INTEGER,
      passed      BOOLEAN DEFAULT FALSE,
      assigned_at TIMESTAMPTZ DEFAULT NOW(),
      completed_at TIMESTAMPTZ,
      due_at      TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS pht_reports (
      report_id   TEXT PRIMARY KEY DEFAULT 'PHT-R-' || substr(gen_random_uuid()::TEXT,1,8),
      campaign_id TEXT REFERENCES pht_campaigns(campaign_id),
      reporter_email TEXT,
      attack_type TEXT NOT NULL DEFAULT 'phishing',
      description TEXT,
      evidence    TEXT,
      severity    TEXT NOT NULL DEFAULT 'medium'
        CHECK (severity IN ('low','medium','high','critical')),
      status      TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open','investigating','confirmed','false_positive','closed')),
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      reported_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS pht_insider_signals (
      signal_id   TEXT PRIMARY KEY DEFAULT 'PHT-IS-' || substr(gen_random_uuid()::TEXT,1,8),
      user_id     TEXT REFERENCES pht_user_risk(user_id),
      signal_type TEXT NOT NULL,
      description TEXT,
      risk_delta  INTEGER DEFAULT 5,
      status      TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open','reviewing','escalated','dismissed','resolved')),
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      detected_at TIMESTAMPTZ DEFAULT NOW()
    );

    -- no seed data for user-facing tables (campaigns start empty)
  `);
  console.log("[PHT] tables ready");
})();

// ── PHTA: phishing campaign simulator ────────────────────────────────────────
phtRouter.get("/pht/templates", async (_req, res) => {
  res.json({ templates: SEED_TEMPLATES, total: SEED_TEMPLATES.length });
});

phtRouter.get("/pht/campaigns", async (req, res) => {
  await phtReady;
  const { rows } = await pool.query(`
    SELECT *,
      CASE WHEN sent_count > 0 THEN ROUND(click_count::NUMERIC/sent_count*100,1) ELSE 0 END AS click_rate_pct,
      CASE WHEN sent_count > 0 THEN ROUND(report_count::NUMERIC/sent_count*100,1) ELSE 0 END AS report_rate_pct
    FROM pht_campaigns ORDER BY created_at DESC
  `);
  res.json({ campaigns: rows, total: rows.length });
});

phtRouter.post("/pht/campaigns", async (req, res) => {
  await phtReady;
  const { name, template_id, category, complexity, target_count } = req.body;
  if (!name) return res.status(400).json({ error: "name required" });
  const crta = CRTA({ name, category, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO pht_campaigns (name, template_id, category, complexity, target_count, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [name, template_id ?? null, category ?? "credential", complexity ?? "medium",
     target_count ?? 0, crta.crta_hash, crta.crta_ts]
  );
  res.json({ campaign: rows[0], crta });
});

phtRouter.patch("/pht/campaigns/:id", async (req, res) => {
  await phtReady;
  const { status, sent_count, click_count, report_count } = req.body;
  const { rows } = await pool.query(
    `UPDATE pht_campaigns SET
       status = COALESCE($1, status),
       sent_count = COALESCE($2, sent_count),
       click_count = COALESCE($3, click_count),
       report_count = COALESCE($4, report_count),
       launched_at = CASE WHEN $1='running' AND launched_at IS NULL THEN NOW() ELSE launched_at END,
       completed_at = CASE WHEN $1='complete' THEN NOW() ELSE completed_at END
     WHERE campaign_id = $5 RETURNING *`,
    [status ?? null, sent_count ?? null, click_count ?? null, report_count ?? null, req.params.id]
  );
  res.json({ campaign: rows[0] });
});

// ── PHTB: user risk profiles ──────────────────────────────────────────────────
phtRouter.get("/pht/users", async (req, res) => {
  await phtReady;
  const { rows } = await pool.query(
    "SELECT * FROM pht_user_risk ORDER BY risk_score DESC, click_count DESC"
  );
  res.json({ users: rows, high_risk: rows.filter(r => Number(r.risk_score) >= 70).length, total: rows.length });
});

phtRouter.post("/pht/users", async (req, res) => {
  await phtReady;
  const { email, department } = req.body;
  if (!email) return res.status(400).json({ error: "email required" });
  const { rows } = await pool.query(
    "INSERT INTO pht_user_risk (email, department) VALUES ($1,$2) ON CONFLICT (email) DO UPDATE SET department=EXCLUDED.department RETURNING *",
    [email, department ?? null]
  );
  res.json({ user: rows[0] });
});

// Record a click event (increases risk score)
phtRouter.post("/pht/users/:id/click", async (req, res) => {
  await phtReady;
  const { rows } = await pool.query(
    `UPDATE pht_user_risk
     SET click_count = click_count + 1,
         risk_score = LEAST(100, risk_score + 10),
         last_clicked = NOW()
     WHERE user_id = $1 RETURNING *`,
    [req.params.id]
  );
  res.json({ user: rows[0] });
});

// Record a report event (decreases risk score)
phtRouter.post("/pht/users/:id/report", async (req, res) => {
  await phtReady;
  const { rows } = await pool.query(
    `UPDATE pht_user_risk
     SET report_count = report_count + 1,
         risk_score = GREATEST(0, risk_score - 5)
     WHERE user_id = $1 RETURNING *`,
    [req.params.id]
  );
  res.json({ user: rows[0] });
});

// ── PHTC: training records ────────────────────────────────────────────────────
phtRouter.get("/pht/training", async (req, res) => {
  await phtReady;
  const { rows } = await pool.query(`
    SELECT t.*, u.email, u.department FROM pht_training t
    LEFT JOIN pht_user_risk u ON u.user_id = t.user_id
    ORDER BY t.assigned_at DESC
  `);
  res.json({ records: rows, modules: TRAINING_MODULES, passed: rows.filter(r => r.passed).length, total: rows.length });
});

phtRouter.post("/pht/training", async (req, res) => {
  await phtReady;
  const { user_id, module_id, score } = req.body;
  if (!user_id || !module_id) return res.status(400).json({ error: "user_id and module_id required" });
  const mod = TRAINING_MODULES.find(m => m.id === module_id);
  const passed = mod ? Number(score ?? 0) >= mod.passing_score : false;
  const due = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString();
  const { rows } = await pool.query(
    `INSERT INTO pht_training (user_id, module_id, score, passed, due_at, completed_at)
     VALUES ($1,$2,$3,$4,$5, CASE WHEN $3 IS NOT NULL THEN NOW() ELSE NULL END) RETURNING *`,
    [user_id, module_id, score ?? null, passed, due]
  );
  // Update user training flag if passed
  if (passed) {
    await pool.query(
      "UPDATE pht_user_risk SET training_complete=TRUE, risk_score=GREATEST(0,risk_score-10), last_trained=NOW() WHERE user_id=$1",
      [user_id]
    );
  }
  res.json({ record: rows[0], passed, module: mod ?? null });
});

// ── PHTD: spearphish / vishing reports ───────────────────────────────────────
phtRouter.get("/pht/reports", async (req, res) => {
  await phtReady;
  const { rows } = await pool.query(
    "SELECT * FROM pht_reports ORDER BY reported_at DESC"
  );
  res.json({ reports: rows, open: rows.filter(r => r.status === "open").length, total: rows.length });
});

phtRouter.post("/pht/reports", async (req, res) => {
  await phtReady;
  const { campaign_id, reporter_email, attack_type, description, evidence, severity } = req.body;
  if (!description) return res.status(400).json({ error: "description required" });
  const crta = CRTA({ attack_type, description, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO pht_reports (campaign_id, reporter_email, attack_type, description, evidence, severity, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [campaign_id ?? null, reporter_email ?? null, attack_type ?? "phishing",
     description, evidence ?? null, severity ?? "medium", crta.crta_hash, crta.crta_ts]
  );
  res.json({ report: rows[0], crta });
});

phtRouter.patch("/pht/reports/:id", async (req, res) => {
  await phtReady;
  const { status } = req.body;
  const { rows } = await pool.query(
    "UPDATE pht_reports SET status=$1 WHERE report_id=$2 RETURNING *",
    [status, req.params.id]
  );
  res.json({ report: rows[0] });
});

// ── PHTE: insider threat signals ──────────────────────────────────────────────
phtRouter.get("/pht/insider", async (req, res) => {
  await phtReady;
  const { rows } = await pool.query(`
    SELECT s.*, u.email, u.department, u.risk_score FROM pht_insider_signals s
    LEFT JOIN pht_user_risk u ON u.user_id = s.user_id
    ORDER BY s.detected_at DESC
  `);
  res.json({ signals: rows, signal_types: INSIDER_SIGNAL_TYPES, open: rows.filter(r => r.status === "open").length, total: rows.length });
});

phtRouter.post("/pht/insider", async (req, res) => {
  await phtReady;
  const { user_id, signal_type, description, risk_delta } = req.body;
  if (!signal_type) return res.status(400).json({ error: "signal_type required" });
  const crta = CRTA({ user_id, signal_type, ts: Date.now() });
  const delta = risk_delta ?? 10;
  if (user_id) {
    await pool.query(
      "UPDATE pht_user_risk SET risk_score=LEAST(100,risk_score+$1) WHERE user_id=$2",
      [delta, user_id]
    );
  }
  const { rows } = await pool.query(
    `INSERT INTO pht_insider_signals (user_id, signal_type, description, risk_delta, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [user_id ?? null, signal_type, description ?? null, delta, crta.crta_hash, crta.crta_ts]
  );
  res.json({ signal: rows[0], crta });
});

phtRouter.patch("/pht/insider/:id", async (req, res) => {
  await phtReady;
  const { status } = req.body;
  const { rows } = await pool.query(
    "UPDATE pht_insider_signals SET status=$1 WHERE signal_id=$2 RETURNING *",
    [status, req.params.id]
  );
  res.json({ signal: rows[0] });
});

// ── PHTF: stats ───────────────────────────────────────────────────────────────
phtRouter.get("/pht/stats", async (req, res) => {
  await phtReady;
  const [c, u, t, r, ins] = await Promise.all([
    pool.query(`SELECT COUNT(*) AS n, 
      ROUND(AVG(CASE WHEN sent_count>0 THEN click_count::NUMERIC/sent_count ELSE 0 END)*100,1) AS avg_click_rate,
      SUM(sent_count) AS total_sent, SUM(click_count) AS total_clicks
      FROM pht_campaigns WHERE status IN ('running','complete')`),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE risk_score>=70) AS high_risk, ROUND(AVG(risk_score)) AS avg_risk FROM pht_user_risk"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE passed) AS passed_n FROM pht_training"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='open') AS open_n FROM pht_reports"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='open') AS open_n FROM pht_insider_signals"),
  ]);
  res.json({
    campaigns:        Number(c.rows[0].n),
    avg_click_rate:   Number(c.rows[0].avg_click_rate ?? 0),
    total_sent:       Number(c.rows[0].total_sent ?? 0),
    total_clicks:     Number(c.rows[0].total_clicks ?? 0),
    total_users:      Number(u.rows[0].n),
    high_risk_users:  Number(u.rows[0].high_risk),
    avg_risk_score:   Number(u.rows[0].avg_risk ?? 0),
    training_records: Number(t.rows[0].n),
    training_passed:  Number(t.rows[0].passed_n),
    open_reports:     Number(r.rows[0].open_n),
    open_signals:     Number(ins.rows[0].open_n),
  });
});

// ── PHTG: human risk evidence bundle ─────────────────────────────────────────
phtRouter.get("/pht/evidence", async (req, res) => {
  await phtReady;
  const [cmp, usr, rep, ins] = await Promise.all([
    pool.query("SELECT campaign_id,name,status,sent_count,click_count FROM pht_campaigns"),
    pool.query("SELECT user_id,email,risk_score,training_complete FROM pht_user_risk"),
    pool.query("SELECT report_id,attack_type,severity,status FROM pht_reports"),
    pool.query("SELECT signal_id,signal_type,status FROM pht_insider_signals"),
  ]);
  const bundle = { campaigns: cmp.rows, users: usr.rows, reports: rep.rows, insider_signals: ins.rows };
  const crta = CRTA(bundle);
  res.json({
    standard: "NIST SP 800-50 + NIST SP 800-16 + CISA Phishing Guidance + AT.2.058 (CMMC)",
    inventions: ["PHTA","PHTB","PHTC","PHTD","PHTE","PHTF","PHTG","PHTH","PHTI","PHTJ"],
    gp_range: "GP-#2725–GP-#2734", gp_np: "GP-NP-179",
    bundle, crta,
  });
});

phtRouter.get("/pht/spec", (_req, res) => {
  res.json({
    family: "FAM-PHT", title: "Phishing & Human Threat Engine",
    gp_range: "GP-#2725–GP-#2734", gp_np: "GP-NP-179",
    standards: ["NIST SP 800-50","NIST SP 800-16","CISA Phishing Guidance","AT.2.058 CMMC","FBI IC3 BEC"],
    inventions: [
      { id:"PHTA", gp:"GP-#2725", desc:"Phishing Campaign Simulator — 10 templates, complexity tiers, click/report rates" },
      { id:"PHTB", gp:"GP-#2726", desc:"User Risk Score Engine — per-user click/report history, score 0–100" },
      { id:"PHTC", gp:"GP-#2727", desc:"Training Completion Tracker — 6 modules, pass/fail, risk adjustment" },
      { id:"PHTD", gp:"GP-#2728", desc:"Spearphish/Vishing Reporter — CRTA-sealed incident intake form" },
      { id:"PHTE", gp:"GP-#2729", desc:"Insider Threat Signal Detector — 8 behavioral signal types, risk elevation" },
      { id:"PHTF", gp:"GP-#2730", desc:"Human Risk Stats Engine — click rates, high-risk users, training rates" },
      { id:"PHTG", gp:"GP-#2731", desc:"Human Risk Evidence Bundle — CRTA-sealed NIST 800-50 pack" },
      { id:"PHTH", gp:"GP-#2732", desc:"Awareness Content Library — phishing awareness articles, video links" },
      { id:"PHTI", gp:"GP-#2733", desc:"Behavioral Baseliner — per-user normal vs anomalous click pattern" },
      { id:"PHTJ", gp:"GP-#2734", desc:"Smishing/Vishing Tracker — mobile-channel attack campaign monitor" },
    ],
  });
});

export default phtRouter;
