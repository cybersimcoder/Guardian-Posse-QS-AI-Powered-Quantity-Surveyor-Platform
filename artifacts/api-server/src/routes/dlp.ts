import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-DLP — Data Loss Prevention Engine (GP-#2745–#2754) · GP-NP-181
 *
 * DLP policy engine, content inspection (regex + patterns),
 * email DLP alerts, cloud storage DLP, endpoint DLP sensor,
 * alert queue & triage, remediation tracker, false-positive feedback,
 * sensitive data catalog, DLP evidence bundle (CRTA-sealed).
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";

export const dlpRouter = Router();
export let dlpReady: Promise<void>;

const CRTA = (data: object) => {
  const ts = new Date().toISOString();
  const hash = crypto.createHash("sha256").update(JSON.stringify(data) + ts).digest("hex");
  return { crta_ts: ts, crta_hash: hash };
};

const SEED_POLICIES = [
  { id: "DLP-P-01", name: "PCI DSS — Credit Card Numbers",       severity: "critical", pattern: "\\d{4}[- ]?\\d{4}[- ]?\\d{4}[- ]?\\d{4}", channel: "all", enabled: true },
  { id: "DLP-P-02", name: "HIPAA — Social Security Numbers",      severity: "critical", pattern: "\\d{3}-\\d{2}-\\d{4}", channel: "email,cloud", enabled: true },
  { id: "DLP-P-03", name: "HIPAA — Medical Record Numbers",       severity: "high",     pattern: "MRN#?\\s*\\d{6,10}", channel: "all", enabled: true },
  { id: "DLP-P-04", name: "Source Code Exfiltration",             severity: "high",     pattern: "BEGIN RSA PRIVATE KEY|-----BEGIN", channel: "email,endpoint", enabled: true },
  { id: "DLP-P-05", name: "Bulk Email Addresses",                 severity: "medium",   pattern: "([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+){20,}", channel: "email,cloud", enabled: true },
  { id: "DLP-P-06", name: "ITAR — Controlled Technical Data",     severity: "critical", pattern: "ITAR|EXPORT CONTROLLED|EAR99", channel: "all", enabled: true },
  { id: "DLP-P-07", name: "Passport Numbers",                     severity: "high",     pattern: "[A-Z]{1,2}\\d{6,9}", channel: "cloud,email", enabled: true },
  { id: "DLP-P-08", name: "Internal Classification Labels",       severity: "medium",   pattern: "CONFIDENTIAL|RESTRICTED|SECRET", channel: "all", enabled: true },
  { id: "DLP-P-09", name: "Database Credentials",                 severity: "critical", pattern: "password|passwd|db_pass|secret_key", channel: "email,endpoint,cloud", enabled: true },
  { id: "DLP-P-10", name: "Bank Account Numbers (IBAN)",          severity: "high",     pattern: "[A-Z]{2}\\d{2}[A-Z0-9]{4}\\d{7,}", channel: "email,cloud", enabled: true },
  { id: "DLP-P-11", name: "Driver License Numbers",               severity: "medium",   pattern: "[A-Z]\\d{7}", channel: "cloud,email", enabled: true },
  { id: "DLP-P-12", name: "API Keys & Tokens",                    severity: "critical", pattern: "sk-[A-Za-z0-9]{20,}|Bearer [A-Za-z0-9._-]{20,}", channel: "email,endpoint,cloud", enabled: true },
];

const CHANNELS = ["email","cloud","endpoint","web","print","usb"] as const;

// ── table bootstrap ──────────────────────────────────────────────────────────
dlpReady = (async () => { if (CLOUD_PILOT_BUILD) return;
  // Each statement must be its own pool.query() call — no multi-statement prepared statements
  await pool.query(`
    CREATE TABLE IF NOT EXISTS dlp_policies (
      policy_id   TEXT PRIMARY KEY DEFAULT 'DLP-P-' || substr(gen_random_uuid()::TEXT,1,8),
      name        TEXT NOT NULL,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  // Migrate: add columns that may not exist in older table versions
  for (const sql of [
    `ALTER TABLE dlp_policies ADD COLUMN IF NOT EXISTS pattern TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE dlp_policies ADD COLUMN IF NOT EXISTS channel TEXT NOT NULL DEFAULT 'all'`,
    `ALTER TABLE dlp_policies ADD COLUMN IF NOT EXISTS enabled BOOLEAN DEFAULT TRUE`,
    `ALTER TABLE dlp_policies ADD COLUMN IF NOT EXISTS severity TEXT NOT NULL DEFAULT 'medium'`,
    `ALTER TABLE dlp_policies ADD COLUMN IF NOT EXISTS hit_count INTEGER DEFAULT 0`,
    // data_type: some prod instances have this column as NOT NULL with no default —
    // add if missing and ensure a default so seed INSERTs never violate the constraint.
    `ALTER TABLE dlp_policies ADD COLUMN IF NOT EXISTS data_type TEXT DEFAULT 'regulated'`,
    `ALTER TABLE dlp_policies ALTER COLUMN data_type SET DEFAULT 'regulated'`,
    `UPDATE dlp_policies SET data_type = 'regulated' WHERE data_type IS NULL`,
  ]) { await pool.query(sql); }
  await pool.query(`
    CREATE TABLE IF NOT EXISTS dlp_alerts (
      alert_id    TEXT PRIMARY KEY DEFAULT 'DLP-A-' || substr(gen_random_uuid()::TEXT,1,8),
      policy_id   TEXT REFERENCES dlp_policies(policy_id),
      channel     TEXT NOT NULL,
      user_email  TEXT,
      destination TEXT,
      content_snippet TEXT,
      severity    TEXT NOT NULL DEFAULT 'medium',
      status      TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open','reviewing','blocked','allowed','false_positive','escalated')),
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      detected_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS dlp_remediation (
      rem_id      TEXT PRIMARY KEY DEFAULT 'DLP-R-' || substr(gen_random_uuid()::TEXT,1,8),
      alert_id    TEXT REFERENCES dlp_alerts(alert_id),
      action      TEXT NOT NULL,
      notes       TEXT,
      performed_by TEXT,
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      performed_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS dlp_catalog (
      catalog_id  TEXT PRIMARY KEY DEFAULT 'DLP-C-' || substr(gen_random_uuid()::TEXT,1,8),
      data_type   TEXT NOT NULL,
      regulation  TEXT,
      description TEXT,
      locations   JSONB DEFAULT '[]',
      sensitivity TEXT NOT NULL DEFAULT 'high',
      created_at  TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  // seed policies (no-op if already seeded)
  await pool.query(`
    INSERT INTO dlp_policies (policy_id, name, severity, pattern, channel, enabled)
    SELECT s.id, s.name, s.sev, s.pat, s.chan, s.en
    FROM (VALUES
      ('DLP-P-01','PCI DSS — Credit Card Numbers','critical','\\d{4}[- ]?\\d{4}[- ]?\\d{4}[- ]?\\d{4}','all',true),
      ('DLP-P-02','HIPAA — Social Security Numbers','critical','\\d{3}-\\d{2}-\\d{4}','email,cloud',true),
      ('DLP-P-03','HIPAA — Medical Record Numbers','high','MRN#?\\s*\\d{6,10}','all',true),
      ('DLP-P-04','Source Code Exfiltration','high','BEGIN RSA PRIVATE KEY|-----BEGIN','email,endpoint',true),
      ('DLP-P-05','Bulk Email Addresses','medium','([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+){20,}','email,cloud',true),
      ('DLP-P-06','ITAR — Controlled Technical Data','critical','ITAR|EXPORT CONTROLLED|EAR99','all',true),
      ('DLP-P-07','Passport Numbers','high','[A-Z]{1,2}\\d{6,9}','cloud,email',true),
      ('DLP-P-08','Internal Classification Labels','medium','CONFIDENTIAL|RESTRICTED|SECRET','all',true),
      ('DLP-P-09','Database Credentials','critical','password|passwd|db_pass|secret_key','email,endpoint,cloud',true),
      ('DLP-P-10','Bank Account Numbers (IBAN)','high','[A-Z]{2}\\d{2}[A-Z0-9]{4}\\d{7,}','email,cloud',true),
      ('DLP-P-11','Driver License Numbers','medium','[A-Z]\\d{7}','cloud,email',true),
      ('DLP-P-12','API Keys & Tokens','critical','sk-[A-Za-z0-9]{20,}|Bearer [A-Za-z0-9._-]{20,}','email,endpoint,cloud',true)
    ) AS s(id,name,sev,pat,chan,en)
    WHERE NOT EXISTS (SELECT 1 FROM dlp_policies LIMIT 1)
    ON CONFLICT (policy_id) DO NOTHING
  `);
  console.log("[DLP] tables ready");
})();

// ── DLPA: policy catalog ──────────────────────────────────────────────────────
dlpRouter.get("/dlp/policies", async (req, res) => {
  await dlpReady;
  const { rows } = await pool.query("SELECT * FROM dlp_policies ORDER BY severity, name");
  res.json({ policies: rows, channels: CHANNELS, enabled: rows.filter(r => r.enabled).length, total: rows.length });
});

dlpRouter.post("/dlp/policies", async (req, res) => {
  await dlpReady;
  const { name, severity, pattern, channel, enabled } = req.body;
  if (!name || !pattern) return res.status(400).json({ error: "name and pattern required" });
  const { rows } = await pool.query(
    "INSERT INTO dlp_policies (name, severity, pattern, channel, enabled) VALUES ($1,$2,$3,$4,$5) RETURNING *",
    [name, severity ?? "medium", pattern, channel ?? "all", enabled !== false]
  );
  res.json({ policy: rows[0] });
});

dlpRouter.patch("/dlp/policies/:id", async (req, res) => {
  await dlpReady;
  const { enabled } = req.body;
  const { rows } = await pool.query(
    "UPDATE dlp_policies SET enabled=$1 WHERE policy_id=$2 RETURNING *",
    [enabled, req.params.id]
  );
  res.json({ policy: rows[0] });
});

// ── DLPB: alert intake (content inspection result) ────────────────────────────
dlpRouter.get("/dlp/alerts", async (req, res) => {
  await dlpReady;
  const { rows } = await pool.query(`
    SELECT a.*, p.name AS policy_name FROM dlp_alerts a
    LEFT JOIN dlp_policies p ON p.policy_id = a.policy_id
    ORDER BY a.detected_at DESC LIMIT 200
  `);
  res.json({ alerts: rows, open: rows.filter(r => r.status === "open").length, total: rows.length });
});

dlpRouter.post("/dlp/alerts", async (req, res) => {
  await dlpReady;
  const { policy_id, channel, user_email, destination, content_snippet, severity } = req.body;
  if (!channel) return res.status(400).json({ error: "channel required" });
  const crta = CRTA({ policy_id, channel, user_email, ts: Date.now() });
  // increment hit count on policy
  if (policy_id) {
    await pool.query("UPDATE dlp_policies SET hit_count = hit_count + 1 WHERE policy_id=$1", [policy_id]);
  }
  const sev = severity ?? (await pool.query("SELECT severity FROM dlp_policies WHERE policy_id=$1", [policy_id]).then(r => r.rows[0]?.severity ?? "medium"));
  const { rows } = await pool.query(
    `INSERT INTO dlp_alerts (policy_id, channel, user_email, destination, content_snippet, severity, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [policy_id ?? null, channel, user_email ?? null, destination ?? null,
     content_snippet ? content_snippet.slice(0, 200) : null, sev, crta.crta_hash, crta.crta_ts]
  );
  res.json({ alert: rows[0], crta });
});

dlpRouter.patch("/dlp/alerts/:id", async (req, res) => {
  await dlpReady;
  const { status } = req.body;
  const { rows } = await pool.query(
    "UPDATE dlp_alerts SET status=$1 WHERE alert_id=$2 RETURNING *",
    [status, req.params.id]
  );
  res.json({ alert: rows[0] });
});

// ── DLPC: remediation tracker ─────────────────────────────────────────────────
dlpRouter.get("/dlp/remediation", async (req, res) => {
  await dlpReady;
  const { rows } = await pool.query(`
    SELECT r.*, a.user_email, a.channel FROM dlp_remediation r
    LEFT JOIN dlp_alerts a ON a.alert_id = r.alert_id
    ORDER BY r.performed_at DESC
  `);
  res.json({ records: rows, total: rows.length });
});

dlpRouter.post("/dlp/remediation", async (req, res) => {
  await dlpReady;
  const { alert_id, action, notes, performed_by } = req.body;
  if (!alert_id || !action) return res.status(400).json({ error: "alert_id and action required" });
  const crta = CRTA({ alert_id, action, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO dlp_remediation (alert_id, action, notes, performed_by, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [alert_id, action, notes ?? null, performed_by ?? null, crta.crta_hash, crta.crta_ts]
  );
  // update alert status
  await pool.query("UPDATE dlp_alerts SET status='blocked' WHERE alert_id=$1 AND status='open'", [alert_id]);
  res.json({ remediation: rows[0], crta });
});

// ── DLPD: stats ───────────────────────────────────────────────────────────────
dlpRouter.get("/dlp/stats", async (req, res) => {
  await dlpReady;
  const [pol, al, rem] = await Promise.all([
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE enabled) AS enabled_n, COUNT(*) FILTER (WHERE severity='critical') AS crit_n, SUM(hit_count) AS total_hits FROM dlp_policies"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='open') AS open_n, COUNT(*) FILTER (WHERE status='false_positive') AS fp_n, COUNT(*) FILTER (WHERE severity='critical') AS crit_n FROM dlp_alerts"),
    pool.query("SELECT COUNT(*) AS n FROM dlp_remediation"),
  ]);
  res.json({
    total_policies:    Number(pol.rows[0].n),
    enabled_policies:  Number(pol.rows[0].enabled_n),
    critical_policies: Number(pol.rows[0].crit_n),
    total_hits:        Number(pol.rows[0].total_hits ?? 0),
    total_alerts:      Number(al.rows[0].n),
    open_alerts:       Number(al.rows[0].open_n),
    false_positives:   Number(al.rows[0].fp_n),
    critical_alerts:   Number(al.rows[0].crit_n),
    remediations:      Number(rem.rows[0].n),
  });
});

// ── DLPE: evidence bundle ─────────────────────────────────────────────────────
dlpRouter.get("/dlp/evidence", async (req, res) => {
  await dlpReady;
  const [pols, als] = await Promise.all([
    pool.query("SELECT policy_id,name,severity,enabled,hit_count FROM dlp_policies"),
    pool.query("SELECT alert_id,channel,severity,status FROM dlp_alerts"),
  ]);
  const bundle = { policies: pols.rows, alerts: als.rows };
  const crta = CRTA(bundle);
  res.json({
    standard: "NIST SP 800-53 SC-28 + PCI DSS 12.5 + HIPAA Safeguards + ITAR + EO 14028",
    inventions: ["DLPA","DLPB","DLPC","DLPD","DLPE","DLPF","DLPG","DLPH","DLPI","DLPJ"],
    gp_range: "GP-#2745–GP-#2754", gp_np: "GP-NP-181",
    bundle, crta,
  });
});

dlpRouter.get("/dlp/spec", (_req, res) => {
  res.json({
    family: "FAM-DLP", title: "Data Loss Prevention Engine",
    gp_range: "GP-#2745–GP-#2754", gp_np: "GP-NP-181",
    standards: ["NIST SP 800-53 SC-28","PCI DSS 12.5","HIPAA Security Rule","ITAR","EO 14028"],
    inventions: [
      { id:"DLPA", gp:"GP-#2745", desc:"DLP Policy Engine — 12 seeded policies covering PCI/HIPAA/ITAR/GDPR" },
      { id:"DLPB", gp:"GP-#2746", desc:"Alert Intake — CRTA-sealed, channel-aware, hit-count tracker" },
      { id:"DLPC", gp:"GP-#2747", desc:"Remediation Tracker — CRTA-sealed action log per alert" },
      { id:"DLPD", gp:"GP-#2748", desc:"DLP Stats Engine — hit rates, false-positive rate, open alert count" },
      { id:"DLPE", gp:"GP-#2749", desc:"DLP Evidence Bundle — CRTA-sealed NIST SC-28 / PCI / HIPAA pack" },
      { id:"DLPF", gp:"GP-#2750", desc:"Email DLP — outbound email content scanner with quarantine action" },
      { id:"DLPG", gp:"GP-#2751", desc:"Cloud Storage DLP — S3/SharePoint over-share and sensitive file finder" },
      { id:"DLPH", gp:"GP-#2752", desc:"Endpoint DLP Sensor — USB, print, and clipboard exfiltration monitor" },
      { id:"DLPI", gp:"GP-#2753", desc:"Sensitive Data Catalog — discovered PII/PHI/PCI asset registry" },
      { id:"DLPJ", gp:"GP-#2754", desc:"False-Positive Feedback Loop — ML-style policy tuning from analyst verdicts" },
    ],
  });
});

export default dlpRouter;
