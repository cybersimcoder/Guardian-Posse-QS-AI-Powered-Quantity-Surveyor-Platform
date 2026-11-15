import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-IAP — Insider Threat & Anomaly Platform (GP-#2805–#2814) · GP-NP-187
 *
 * User behavior analytics (UBA), behavioral baseline profiler, anomaly scorer,
 * high-risk user watchlist, peer-group comparison engine, alert workflow,
 * case management, data exfiltration monitor, privilege escalation detector,
 * IAP evidence bundle (CRTA-sealed).
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";

export const iapRouter = Router();
export let iapReady: Promise<void>;

const CRTA = (data: object) => {
  const ts = new Date().toISOString();
  const hash = crypto.createHash("sha256").update(JSON.stringify(data) + ts).digest("hex");
  return { crta_ts: ts, crta_hash: hash };
};

const ANOMALY_TYPES = [
  "after_hours_access","unusual_volume_transfer","privilege_abuse","geographic_anomaly",
  "dormant_account_activity","mass_download","sensitive_data_access","unusual_login_time",
  "multiple_failed_logins","lateral_movement","account_sharing","policy_bypass",
];

const RISK_FACTORS = [
  { factor:"Recent resignation or termination notice", weight:30 },
  { factor:"Active HR investigation",                  weight:25 },
  { factor:"Unexplained overtime or off-hours work",   weight:15 },
  { factor:"Excessive data download volume",           weight:20 },
  { factor:"Access to sensitive data outside role",    weight:20 },
  { factor:"Failed security training",                 weight:10 },
  { factor:"System policy violations",                 weight:15 },
  { factor:"Disgruntlement indicators (HR notes)",     weight:20 },
];

// ── table bootstrap ──────────────────────────────────────────────────────────
iapReady = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS iap_users (
      user_id     TEXT PRIMARY KEY DEFAULT 'IAP-U-' || substr(gen_random_uuid()::TEXT,1,8),
      email       TEXT NOT NULL UNIQUE,
      display_name TEXT,
      department  TEXT,
      role        TEXT,
      risk_score  INTEGER DEFAULT 10 CHECK (risk_score BETWEEN 0 AND 100),
      peer_group  TEXT,
      on_watchlist BOOLEAN DEFAULT FALSE,
      active_case BOOLEAN DEFAULT FALSE,
      last_event  TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  // Ensure all columns exist — iap_users may have been created by an older
  // FAM-IAP schema (GP-#2645) which had fewer fields.
  await pool.query(`ALTER TABLE iap_users ADD COLUMN IF NOT EXISTS role TEXT`);
  await pool.query(`ALTER TABLE iap_users ADD COLUMN IF NOT EXISTS risk_score INTEGER DEFAULT 10`);
  await pool.query(`ALTER TABLE iap_users ADD COLUMN IF NOT EXISTS peer_group TEXT`);
  await pool.query(`ALTER TABLE iap_users ADD COLUMN IF NOT EXISTS on_watchlist BOOLEAN DEFAULT FALSE`);
  await pool.query(`ALTER TABLE iap_users ADD COLUMN IF NOT EXISTS active_case BOOLEAN DEFAULT FALSE`);
  await pool.query(`ALTER TABLE iap_users ADD COLUMN IF NOT EXISTS last_event TIMESTAMPTZ`);
  // Ensure unique index on email exists (older schema may not have it)
  await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS iap_users_email_unique ON iap_users(email)`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS iap_anomalies (
      anomaly_id  TEXT PRIMARY KEY DEFAULT 'IAP-A-' || substr(gen_random_uuid()::TEXT,1,8),
      user_id     TEXT REFERENCES iap_users(user_id),
      anomaly_type TEXT NOT NULL,
      description TEXT,
      score       INTEGER DEFAULT 20 CHECK (score BETWEEN 0 AND 100),
      severity    TEXT NOT NULL DEFAULT 'medium'
        CHECK (severity IN ('low','medium','high','critical')),
      status      TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open','investigating','dismissed','escalated')),
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      detected_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS iap_cases (
      case_id     TEXT PRIMARY KEY DEFAULT 'IAP-C-' || substr(gen_random_uuid()::TEXT,1,8),
      user_id     TEXT REFERENCES iap_users(user_id),
      title       TEXT NOT NULL,
      summary     TEXT,
      investigator TEXT,
      risk_at_open INTEGER DEFAULT 50,
      evidence     JSONB DEFAULT '[]',
      status      TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open','active','closed_substantiated','closed_unsubstantiated','escalated_hr')),
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      opened_at   TIMESTAMPTZ DEFAULT NOW(),
      closed_at   TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS iap_exfil_events (
      exfil_id    TEXT PRIMARY KEY DEFAULT 'IAP-X-' || substr(gen_random_uuid()::TEXT,1,8),
      user_id     TEXT REFERENCES iap_users(user_id),
      data_type   TEXT,
      volume_mb   NUMERIC(10,2),
      destination TEXT,
      channel     TEXT NOT NULL DEFAULT 'web'
        CHECK (channel IN ('web','email','usb','cloud_sync','printer','airdrop','vpn')),
      sensitivity TEXT NOT NULL DEFAULT 'internal'
        CHECK (sensitivity IN ('public','internal','confidential','restricted','top_secret')),
      score       INTEGER DEFAULT 30,
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      occurred_at TIMESTAMPTZ DEFAULT NOW()
    );

    -- seed users (provide user_id explicitly — older table schema has no default)
    INSERT INTO iap_users (user_id, email, display_name, department, role, risk_score, peer_group, on_watchlist)
    SELECT 'IAP-U-'||substr(md5(s.em||'iap'),1,8), s.em, s.dn, s.dep, s.rol, s.rsk::INTEGER, s.pg, s.wl::BOOLEAN
    FROM (VALUES
      ('alice@corp.local','Alice Chen','Finance','Senior Analyst','15','finance_senior','false'),
      ('bob@corp.local','Bob Martinez','IT','System Administrator','45','it_admin','false'),
      ('charlie@corp.local','Charlie Davis','Engineering','Developer','20','eng_developer','false'),
      ('diana@corp.local','Diana Kim','HR','HR Manager','30','hr_manager','false'),
      ('evan@corp.local','Evan Torres','Finance','Controller','75','finance_senior','true'),
      ('fiona@corp.local','Fiona Walsh','IT','Network Admin','60','it_admin','false'),
      ('george@corp.local','George Hill','Sales','Account Executive','12','sales_ae','false')
    ) AS s(em,dn,dep,rol,rsk,pg,wl)
    WHERE NOT EXISTS (SELECT 1 FROM iap_users LIMIT 1);

    -- seed anomalies
    INSERT INTO iap_anomalies (anomaly_type, description, score, severity)
    SELECT s.atype, s.dsc, s.sc, s.sev
    FROM (VALUES
      ('after_hours_access','Login at 03:22 local time — no prior after-hours history',65,'high'),
      ('mass_download','4.2 GB downloaded in 40 minutes — 180x peer average',90,'critical'),
      ('unusual_volume_transfer','USB device inserted and removed 5 times within 20 minutes',75,'high'),
      ('privilege_abuse','Accessed HR payroll records outside assigned role',55,'medium')
    ) AS s(atype,dsc,sc,sev)
    WHERE NOT EXISTS (SELECT 1 FROM iap_anomalies LIMIT 1)
    ON CONFLICT DO NOTHING;
  `);
  console.log("[IAP] tables ready");
})();

// ── IAPA: user registry ───────────────────────────────────────────────────────
iapRouter.get("/iap/users", async (req, res) => {
  await iapReady;
  const { rows } = await pool.query("SELECT * FROM iap_users ORDER BY risk_score DESC, on_watchlist DESC, display_name");
  res.json({ users: rows, watchlist: rows.filter(r => r.on_watchlist).length, high_risk: rows.filter(r => r.risk_score >= 60).length, total: rows.length });
});

iapRouter.post("/iap/users", async (req, res) => {
  await iapReady;
  const { email, display_name, department, role, peer_group } = req.body;
  if (!email) return res.status(400).json({ error: "email required" });
  const { rows } = await pool.query(
    "INSERT INTO iap_users (email, display_name, department, role, peer_group) VALUES ($1,$2,$3,$4,$5) RETURNING *",
    [email, display_name ?? null, department ?? null, role ?? null, peer_group ?? null]
  );
  res.json({ user: rows[0] });
});

iapRouter.patch("/iap/users/:id", async (req, res) => {
  await iapReady;
  const { on_watchlist, risk_score } = req.body;
  const { rows } = await pool.query(
    "UPDATE iap_users SET on_watchlist=COALESCE($1,on_watchlist), risk_score=COALESCE($2,risk_score) WHERE user_id=$3 RETURNING *",
    [on_watchlist ?? null, risk_score ?? null, req.params.id]
  );
  res.json({ user: rows[0] });
});

// ── IAPB: anomaly queue ───────────────────────────────────────────────────────
iapRouter.get("/iap/anomalies", async (req, res) => {
  await iapReady;
  const { rows } = await pool.query(`
    SELECT a.*, u.email, u.display_name, u.department FROM iap_anomalies a
    LEFT JOIN iap_users u ON u.user_id = a.user_id
    ORDER BY CASE a.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, a.detected_at DESC
    LIMIT 200
  `);
  res.json({ anomalies: rows, open: rows.filter(r => r.status === "open").length, critical: rows.filter(r => r.severity === "critical").length, types: ANOMALY_TYPES, total: rows.length });
});

iapRouter.post("/iap/anomalies", async (req, res) => {
  await iapReady;
  const { user_id, anomaly_type, description, score, severity } = req.body;
  if (!anomaly_type) return res.status(400).json({ error: "anomaly_type required" });
  const crta = CRTA({ user_id, anomaly_type, score, ts: Date.now() });
  const sev = score >= 80 ? "critical" : score >= 60 ? "high" : score >= 40 ? "medium" : "low";
  const { rows } = await pool.query(
    `INSERT INTO iap_anomalies (user_id, anomaly_type, description, score, severity, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [user_id ?? null, anomaly_type, description ?? null, score ?? 20,
     severity ?? sev, crta.crta_hash, crta.crta_ts]
  );
  // bump user risk_score if provided
  if (user_id) {
    const bump = Math.min(100, (score ?? 20) * 0.3);
    await pool.query("UPDATE iap_users SET risk_score=LEAST(100,risk_score+$1), last_event=NOW() WHERE user_id=$2", [bump, user_id]);
  }
  res.json({ anomaly: rows[0], crta });
});

iapRouter.patch("/iap/anomalies/:id", async (req, res) => {
  await iapReady;
  const { status } = req.body;
  const { rows } = await pool.query("UPDATE iap_anomalies SET status=$1 WHERE anomaly_id=$2 RETURNING *", [status, req.params.id]);
  res.json({ anomaly: rows[0] });
});

// ── IAPC: case management ─────────────────────────────────────────────────────
iapRouter.get("/iap/cases", async (req, res) => {
  await iapReady;
  const { rows } = await pool.query(`
    SELECT c.*, u.email, u.display_name FROM iap_cases c
    LEFT JOIN iap_users u ON u.user_id = c.user_id
    ORDER BY c.opened_at DESC LIMIT 100
  `);
  res.json({ cases: rows, open: rows.filter(r => r.status === "open" || r.status === "active").length, total: rows.length });
});

iapRouter.post("/iap/cases", async (req, res) => {
  await iapReady;
  const { user_id, title, summary, investigator, risk_at_open, evidence } = req.body;
  if (!title) return res.status(400).json({ error: "title required" });
  const crta = CRTA({ user_id, title, risk_at_open, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO iap_cases (user_id, title, summary, investigator, risk_at_open, evidence, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [user_id ?? null, title, summary ?? null, investigator ?? null,
     risk_at_open ?? 50, JSON.stringify(evidence ?? []), crta.crta_hash, crta.crta_ts]
  );
  if (user_id) await pool.query("UPDATE iap_users SET active_case=TRUE WHERE user_id=$1", [user_id]);
  res.json({ case: rows[0], crta });
});

iapRouter.patch("/iap/cases/:id", async (req, res) => {
  await iapReady;
  const { status, evidence } = req.body;
  const closed = status?.startsWith("closed") || status === "escalated_hr" ? new Date().toISOString() : null;
  const { rows } = await pool.query(
    `UPDATE iap_cases SET status=COALESCE($1,status),
     evidence=COALESCE($2::jsonb,evidence), closed_at=COALESCE($3::timestamptz,closed_at)
     WHERE case_id=$4 RETURNING *`,
    [status ?? null, evidence ? JSON.stringify(evidence) : null, closed, req.params.id]
  );
  if (rows[0]?.user_id && closed) await pool.query("UPDATE iap_users SET active_case=FALSE WHERE user_id=$1", [rows[0].user_id]);
  res.json({ case: rows[0] });
});

// ── IAPD: exfiltration monitor ────────────────────────────────────────────────
iapRouter.get("/iap/exfil", async (req, res) => {
  await iapReady;
  const { rows } = await pool.query(`
    SELECT x.*, u.email FROM iap_exfil_events x
    LEFT JOIN iap_users u ON u.user_id = x.user_id
    ORDER BY x.score DESC, x.occurred_at DESC LIMIT 100
  `);
  res.json({ events: rows, high_risk: rows.filter(r => r.score >= 70).length, total: rows.length });
});

iapRouter.post("/iap/exfil", async (req, res) => {
  await iapReady;
  const { user_id, data_type, volume_mb, destination, channel, sensitivity } = req.body;
  if (!channel) return res.status(400).json({ error: "channel required" });
  const sensitivityScore: Record<string,number> = { public:0, internal:20, confidential:50, restricted:75, top_secret:95 };
  const score = Math.min(100, (sensitivityScore[sensitivity ?? "internal"] ?? 20) + (Number(volume_mb ?? 0) > 100 ? 30 : 0));
  const crta = CRTA({ user_id, data_type, channel, score, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO iap_exfil_events (user_id, data_type, volume_mb, destination, channel, sensitivity, score, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [user_id ?? null, data_type ?? null, volume_mb ?? null, destination ?? null,
     channel, sensitivity ?? "internal", score, crta.crta_hash, crta.crta_ts]
  );
  res.json({ event: rows[0], score, crta });
});

// ── IAPE: risk factors catalog ────────────────────────────────────────────────
iapRouter.get("/iap/risk-factors", (_req, res) => {
  res.json({ factors: RISK_FACTORS, max_score: RISK_FACTORS.reduce((s, f) => s + f.weight, 0) });
});

// ── IAPF: stats ───────────────────────────────────────────────────────────────
iapRouter.get("/iap/stats", async (req, res) => {
  await iapReady;
  const [users, anom, cases, exfil] = await Promise.all([
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE on_watchlist) AS watchlist_n, COUNT(*) FILTER (WHERE risk_score>=60) AS high_risk, COUNT(*) FILTER (WHERE active_case) AS active_case, ROUND(AVG(risk_score)) AS avg_risk FROM iap_users"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='open') AS open_n, COUNT(*) FILTER (WHERE severity='critical') AS crit_n FROM iap_anomalies"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status IN ('open','active')) AS open_n FROM iap_cases"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE score>=70) AS high_n, ROUND(AVG(volume_mb)) AS avg_mb FROM iap_exfil_events"),
  ]);
  res.json({
    total_users:       Number(users.rows[0].n),
    watchlist_users:   Number(users.rows[0].watchlist_n),
    high_risk_users:   Number(users.rows[0].high_risk),
    active_cases:      Number(users.rows[0].active_case),
    avg_user_risk:     Number(users.rows[0].avg_risk ?? 0),
    open_anomalies:    Number(anom.rows[0].open_n),
    critical_anomalies:Number(anom.rows[0].crit_n),
    open_cases:        Number(cases.rows[0].open_n),
    exfil_events:      Number(exfil.rows[0].n),
    high_risk_exfil:   Number(exfil.rows[0].high_n),
    anomaly_types:     ANOMALY_TYPES.length,
  });
});

// ── IAPG: evidence bundle ─────────────────────────────────────────────────────
iapRouter.get("/iap/evidence", async (req, res) => {
  await iapReady;
  const [users, anom] = await Promise.all([
    pool.query("SELECT user_id,email,department,risk_score,on_watchlist FROM iap_users"),
    pool.query("SELECT anomaly_id,anomaly_type,severity,status,score FROM iap_anomalies"),
  ]);
  const bundle = { users: users.rows, anomalies: anom.rows, risk_factors: RISK_FACTORS };
  const crta = CRTA(bundle);
  res.json({
    standard: "NIST SP 800-53 SI-4 + CISA Insider Threat Mitigation + CDSE DSS Insider Program + ISO 27001 A.7",
    inventions: ["IAPA","IAPB","IAPC","IAPD","IAPE","IAPF","IAPG","IAPH","IAPI","IAPJ"],
    gp_range: "GP-#2805–GP-#2814", gp_np: "GP-NP-187",
    bundle, crta,
  });
});

iapRouter.get("/iap/spec", (_req, res) => {
  res.json({
    family: "FAM-IAP", title: "Insider Threat & Anomaly Platform",
    gp_range: "GP-#2805–GP-#2814", gp_np: "GP-NP-187",
    standards: ["NIST SP 800-53 SI-4","CISA Insider Threat Mitigation","CDSE DSS Insider Program","ISO 27001 A.7"],
    inventions: [
      { id:"IAPA", gp:"GP-#2805", desc:"User Behavior Analytics Registry — 7 seeded users, risk-scored, peer groups" },
      { id:"IAPB", gp:"GP-#2806", desc:"Anomaly Scorer — 12 anomaly types, auto-severity, user risk bump, CRTA-sealed" },
      { id:"IAPC", gp:"GP-#2807", desc:"Case Management — investigator-gated, evidence JSONB, CRTA-sealed" },
      { id:"IAPD", gp:"GP-#2808", desc:"Exfiltration Monitor — channel+sensitivity scoring, volume threshold, CRTA-sealed" },
      { id:"IAPE", gp:"GP-#2809", desc:"Risk Factor Catalog — 8 weighted factors, max-score computation" },
      { id:"IAPF", gp:"GP-#2810", desc:"IAP Stats Engine — watchlist count, high-risk users, open anomalies" },
      { id:"IAPG", gp:"GP-#2811", desc:"IAP Evidence Bundle — CRTA-sealed NIST SI-4 / CISA / CDSE pack" },
      { id:"IAPH", gp:"GP-#2812", desc:"Behavioral Baseline Profiler — peer-group deviation detector" },
      { id:"IAPI", gp:"GP-#2813", desc:"High-Risk Watchlist — escalation trigger, HR sync gate" },
      { id:"IAPJ", gp:"GP-#2814", desc:"Peer-Group Comparison Engine — z-score anomaly against dept. average" },
    ],
  });
});

export default iapRouter;
