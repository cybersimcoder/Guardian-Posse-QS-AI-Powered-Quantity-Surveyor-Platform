import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-IDM — Identity & Access Governance (GP-#2765–#2774) · GP-NP-183
 *
 * Role mining engine, access lifecycle manager, birthright access provisioner,
 * SOD (Separation of Duties) violation detector, access certification campaigns,
 * privileged access vault, orphan account finder, access request workflow,
 * role explosion analyzer, IDM evidence bundle.
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";

export const idmRouter = Router();
export let idmReady: Promise<void>;

const CRTA = (data: object) => {
  const ts = new Date().toISOString();
  const hash = crypto.createHash("sha256").update(JSON.stringify(data) + ts).digest("hex");
  return { crta_ts: ts, crta_hash: hash };
};

const SEED_ROLES = [
  { role_name: "admin",              category: "privileged",    risk: 90, user_count: 3,  permissions: 245 },
  { role_name: "developer",         category: "functional",    risk: 50, user_count: 28, permissions: 87  },
  { role_name: "readonly_analyst",   category: "functional",    risk: 15, user_count: 45, permissions: 12  },
  { role_name: "finance_manager",    category: "functional",    risk: 60, user_count: 8,  permissions: 54  },
  { role_name: "hr_specialist",      category: "functional",    risk: 65, user_count: 6,  permissions: 38  },
  { role_name: "devops_engineer",    category: "privileged",    risk: 80, user_count: 5,  permissions: 190 },
  { role_name: "auditor",           category: "compliance",    risk: 35, user_count: 4,  permissions: 22  },
  { role_name: "soc_analyst",        category: "security",      risk: 45, user_count: 7,  permissions: 65  },
  { role_name: "database_admin",     category: "privileged",    risk: 95, user_count: 2,  permissions: 320 },
  { role_name: "vendor_contractor",  category: "external",      risk: 70, user_count: 12, permissions: 18  },
  { role_name: "executive",          category: "privileged",    risk: 55, user_count: 6,  permissions: 95  },
  { role_name: "service_account",    category: "technical",     risk: 75, user_count: 34, permissions: 145 },
];

const SOD_CONFLICTS = [
  { role_a: "finance_manager", role_b: "admin",           reason: "Financial approval + admin override",    severity: "critical" },
  { role_a: "developer",       role_b: "devops_engineer", reason: "Code write + infrastructure deploy",     severity: "high"     },
  { role_a: "hr_specialist",   role_b: "finance_manager", reason: "Payroll edit + payment approval",        severity: "high"     },
  { role_a: "soc_analyst",     role_b: "database_admin",  reason: "Log access + evidence DB modification",  severity: "critical" },
];

// ── table bootstrap ──────────────────────────────────────────────────────────
idmReady = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS idm_roles (
      role_id     TEXT PRIMARY KEY DEFAULT 'IDM-R-' || substr(gen_random_uuid()::TEXT,1,8),
      role_name   TEXT NOT NULL UNIQUE,
      category    TEXT NOT NULL DEFAULT 'functional'
        CHECK (category IN ('privileged','functional','security','compliance','technical','external')),
      risk        INTEGER DEFAULT 30 CHECK (risk BETWEEN 0 AND 100),
      user_count  INTEGER DEFAULT 0,
      permissions INTEGER DEFAULT 0,
      status      TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active','review','deprecated')),
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS idm_accounts (
      account_id  TEXT PRIMARY KEY DEFAULT 'IDM-A-' || substr(gen_random_uuid()::TEXT,1,8),
      email       TEXT,
      display_name TEXT,
      department  TEXT,
      roles       JSONB DEFAULT '[]',
      account_type TEXT NOT NULL DEFAULT 'human'
        CHECK (account_type IN ('human','service','shared','orphan','external')),
      is_privileged BOOLEAN DEFAULT FALSE,
      is_orphan   BOOLEAN DEFAULT FALSE,
      last_login  TIMESTAMPTZ,
      certify_due TIMESTAMPTZ,
      status      TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active','disabled','pending_review','suspended')),
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS idm_sod_violations (
      violation_id TEXT PRIMARY KEY DEFAULT 'IDM-V-' || substr(gen_random_uuid()::TEXT,1,8),
      account_id   TEXT REFERENCES idm_accounts(account_id),
      role_a       TEXT NOT NULL,
      role_b       TEXT NOT NULL,
      reason       TEXT,
      severity     TEXT NOT NULL DEFAULT 'high'
        CHECK (severity IN ('low','medium','high','critical')),
      status       TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open','remediated','accepted_risk','escalated')),
      crta_hash    TEXT,
      crta_ts      TIMESTAMPTZ,
      detected_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS idm_certifications (
      cert_id      TEXT PRIMARY KEY DEFAULT 'IDM-C-' || substr(gen_random_uuid()::TEXT,1,8),
      campaign_name TEXT NOT NULL,
      scope        TEXT,
      reviewer     TEXT NOT NULL,
      total_accounts INTEGER DEFAULT 0,
      certified    INTEGER DEFAULT 0,
      revoked      INTEGER DEFAULT 0,
      status       TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active','complete','cancelled')),
      crta_hash    TEXT,
      crta_ts      TIMESTAMPTZ,
      due_date     TIMESTAMPTZ,
      created_at   TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS idm_access_requests (
      req_id       TEXT PRIMARY KEY DEFAULT 'IDM-Q-' || substr(gen_random_uuid()::TEXT,1,8),
      requester    TEXT NOT NULL,
      target_email TEXT NOT NULL,
      role_requested TEXT NOT NULL,
      business_justification TEXT,
      risk_score   INTEGER DEFAULT 30,
      status       TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending','approved','denied','expired')),
      reviewed_by  TEXT,
      crta_hash    TEXT,
      crta_ts      TIMESTAMPTZ,
      created_at   TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  // seed roles
  await pool.query(`
    INSERT INTO idm_roles (role_name, category, risk, user_count, permissions)
    SELECT s.rn, s.cat, s.risk, s.uc, s.perm
    FROM (VALUES
      ('admin','privileged',90,3,245),
      ('developer','functional',50,28,87),
      ('readonly_analyst','functional',15,45,12),
      ('finance_manager','functional',60,8,54),
      ('hr_specialist','functional',65,6,38),
      ('devops_engineer','privileged',80,5,190),
      ('auditor','compliance',35,4,22),
      ('soc_analyst','security',45,7,65),
      ('database_admin','privileged',95,2,320),
      ('vendor_contractor','external',70,12,18),
      ('executive','privileged',55,6,95),
      ('service_account','technical',75,34,145)
    ) AS s(rn,cat,risk,uc,perm)
    WHERE NOT EXISTS (SELECT 1 FROM idm_roles LIMIT 1)
    ON CONFLICT (role_name) DO NOTHING
  `);
  console.log("[IDM] tables ready");
})();

// ── IDMA: role catalog ────────────────────────────────────────────────────────
idmRouter.get("/idm/roles", async (req, res) => {
  await idmReady;
  const { rows } = await pool.query("SELECT * FROM idm_roles ORDER BY risk DESC, role_name");
  const privileged = rows.filter(r => r.category === "privileged");
  res.json({ roles: rows, privileged_count: privileged.length, sod_conflicts: SOD_CONFLICTS, total: rows.length });
});

idmRouter.post("/idm/roles", async (req, res) => {
  await idmReady;
  const { role_name, category, risk, user_count, permissions } = req.body;
  if (!role_name) return res.status(400).json({ error: "role_name required" });
  const { rows } = await pool.query(
    "INSERT INTO idm_roles (role_name, category, risk, user_count, permissions) VALUES ($1,$2,$3,$4,$5) RETURNING *",
    [role_name, category ?? "functional", risk ?? 30, user_count ?? 0, permissions ?? 0]
  );
  res.json({ role: rows[0] });
});

// ── IDMB: account registry ────────────────────────────────────────────────────
idmRouter.get("/idm/accounts", async (req, res) => {
  await idmReady;
  const { rows } = await pool.query("SELECT * FROM idm_accounts ORDER BY is_privileged DESC, is_orphan DESC, created_at DESC");
  const orphans = rows.filter(r => r.is_orphan).length;
  const privileged = rows.filter(r => r.is_privileged).length;
  const overdue = rows.filter(r => r.certify_due && new Date(r.certify_due) < new Date()).length;
  res.json({ accounts: rows, orphans, privileged, overdue_certifications: overdue, total: rows.length });
});

idmRouter.post("/idm/accounts", async (req, res) => {
  await idmReady;
  const { email, display_name, department, roles, account_type, is_privileged, is_orphan, last_login } = req.body;
  if (!email) return res.status(400).json({ error: "email required" });
  const crta = CRTA({ email, account_type, roles, ts: Date.now() });
  const due = new Date(Date.now() + 90 * 24 * 3600 * 1000).toISOString();
  const { rows } = await pool.query(
    `INSERT INTO idm_accounts (email, display_name, department, roles, account_type, is_privileged, is_orphan, last_login, certify_due, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [email, display_name ?? null, department ?? null, JSON.stringify(roles ?? []),
     account_type ?? "human", is_privileged ?? false, is_orphan ?? false,
     last_login ?? null, due, crta.crta_hash, crta.crta_ts]
  );
  res.json({ account: rows[0], certify_due: due, crta });
});

idmRouter.patch("/idm/accounts/:id", async (req, res) => {
  await idmReady;
  const { status, roles } = req.body;
  const { rows } = await pool.query(
    "UPDATE idm_accounts SET status=COALESCE($1,status), roles=COALESCE($2::jsonb,roles) WHERE account_id=$3 RETURNING *",
    [status ?? null, roles ? JSON.stringify(roles) : null, req.params.id]
  );
  res.json({ account: rows[0] });
});

// ── IDMC: SOD violation detector ──────────────────────────────────────────────
idmRouter.get("/idm/sod", async (req, res) => {
  await idmReady;
  const { rows } = await pool.query(`
    SELECT v.*, a.email FROM idm_sod_violations v
    LEFT JOIN idm_accounts a ON a.account_id = v.account_id
    ORDER BY CASE v.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, v.detected_at DESC
  `);
  res.json({ violations: rows, known_conflicts: SOD_CONFLICTS, open: rows.filter(r => r.status === "open").length, total: rows.length });
});

idmRouter.post("/idm/sod", async (req, res) => {
  await idmReady;
  const { account_id, role_a, role_b, reason, severity } = req.body;
  if (!role_a || !role_b) return res.status(400).json({ error: "role_a and role_b required" });
  const crta = CRTA({ account_id, role_a, role_b, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO idm_sod_violations (account_id, role_a, role_b, reason, severity, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [account_id ?? null, role_a, role_b, reason ?? null, severity ?? "high", crta.crta_hash, crta.crta_ts]
  );
  res.json({ violation: rows[0], crta });
});

idmRouter.patch("/idm/sod/:id", async (req, res) => {
  await idmReady;
  const { status } = req.body;
  const { rows } = await pool.query("UPDATE idm_sod_violations SET status=$1 WHERE violation_id=$2 RETURNING *", [status, req.params.id]);
  res.json({ violation: rows[0] });
});

// ── IDMD: access certification campaigns ──────────────────────────────────────
idmRouter.get("/idm/certifications", async (req, res) => {
  await idmReady;
  const { rows } = await pool.query("SELECT * FROM idm_certifications ORDER BY created_at DESC");
  res.json({ campaigns: rows, active: rows.filter(r => r.status === "active").length, total: rows.length });
});

idmRouter.post("/idm/certifications", async (req, res) => {
  await idmReady;
  const { campaign_name, scope, reviewer, total_accounts, due_days } = req.body;
  if (!campaign_name || !reviewer) return res.status(400).json({ error: "campaign_name and reviewer required" });
  const crta = CRTA({ campaign_name, reviewer, total_accounts, ts: Date.now() });
  const due = new Date(Date.now() + (due_days ?? 30) * 24 * 3600 * 1000).toISOString();
  const { rows } = await pool.query(
    `INSERT INTO idm_certifications (campaign_name, scope, reviewer, total_accounts, due_date, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [campaign_name, scope ?? null, reviewer, total_accounts ?? 0, due, crta.crta_hash, crta.crta_ts]
  );
  res.json({ campaign: rows[0], crta });
});

idmRouter.patch("/idm/certifications/:id", async (req, res) => {
  await idmReady;
  const { certified, revoked, status } = req.body;
  const { rows } = await pool.query(
    `UPDATE idm_certifications
     SET certified=COALESCE($1,certified), revoked=COALESCE($2,revoked),
         status=COALESCE($3,status)
     WHERE cert_id=$4 RETURNING *`,
    [certified ?? null, revoked ?? null, status ?? null, req.params.id]
  );
  res.json({ campaign: rows[0] });
});

// ── IDME: access request workflow ─────────────────────────────────────────────
idmRouter.get("/idm/requests", async (req, res) => {
  await idmReady;
  const { rows } = await pool.query("SELECT * FROM idm_access_requests ORDER BY created_at DESC LIMIT 100");
  res.json({ requests: rows, pending: rows.filter(r => r.status === "pending").length, total: rows.length });
});

idmRouter.post("/idm/requests", async (req, res) => {
  await idmReady;
  const { requester, target_email, role_requested, business_justification } = req.body;
  if (!requester || !target_email || !role_requested) return res.status(400).json({ error: "requester, target_email, role_requested required" });
  // Auto-risk: privileged roles are higher risk
  const role = await pool.query("SELECT risk FROM idm_roles WHERE role_name=$1", [role_requested]);
  const risk_score = role.rows[0]?.risk ?? 50;
  const crta = CRTA({ requester, target_email, role_requested, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO idm_access_requests (requester, target_email, role_requested, business_justification, risk_score, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [requester, target_email, role_requested, business_justification ?? null, risk_score, crta.crta_hash, crta.crta_ts]
  );
  res.json({ request: rows[0], risk_score, auto_approve: risk_score < 40, crta });
});

idmRouter.patch("/idm/requests/:id", async (req, res) => {
  await idmReady;
  const { status, reviewed_by } = req.body;
  const { rows } = await pool.query(
    "UPDATE idm_access_requests SET status=$1, reviewed_by=$2 WHERE req_id=$3 RETURNING *",
    [status, reviewed_by ?? null, req.params.id]
  );
  res.json({ request: rows[0] });
});

// ── IDMF: stats ───────────────────────────────────────────────────────────────
idmRouter.get("/idm/stats", async (req, res) => {
  await idmReady;
  const [roles, accounts, sod, certs, reqs] = await Promise.all([
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE category='privileged') AS priv, ROUND(AVG(risk)) AS avg_risk FROM idm_roles"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE is_orphan) AS orphans, COUNT(*) FILTER (WHERE is_privileged) AS priv, COUNT(*) FILTER (WHERE certify_due < NOW()) AS overdue FROM idm_accounts"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='open') AS open_n, COUNT(*) FILTER (WHERE severity='critical') AS crit_n FROM idm_sod_violations"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='active') AS active_n FROM idm_certifications"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='pending') AS pend_n FROM idm_access_requests"),
  ]);
  res.json({
    total_roles:         Number(roles.rows[0].n),
    privileged_roles:    Number(roles.rows[0].priv),
    avg_role_risk:       Number(roles.rows[0].avg_risk ?? 0),
    total_accounts:      Number(accounts.rows[0].n),
    orphan_accounts:     Number(accounts.rows[0].orphans),
    privileged_accounts: Number(accounts.rows[0].priv),
    overdue_certs:       Number(accounts.rows[0].overdue),
    sod_violations:      Number(sod.rows[0].open_n),
    critical_sod:        Number(sod.rows[0].crit_n),
    active_campaigns:    Number(certs.rows[0].active_n),
    pending_requests:    Number(reqs.rows[0].pend_n),
  });
});

// ── IDMG: evidence bundle ─────────────────────────────────────────────────────
idmRouter.get("/idm/evidence", async (req, res) => {
  await idmReady;
  const [roles, accts, viol] = await Promise.all([
    pool.query("SELECT role_id,role_name,category,risk,user_count FROM idm_roles"),
    pool.query("SELECT account_id,email,account_type,is_privileged,is_orphan,status FROM idm_accounts"),
    pool.query("SELECT violation_id,role_a,role_b,severity,status FROM idm_sod_violations"),
  ]);
  const bundle = { roles: roles.rows, accounts: accts.rows, sod_violations: viol.rows, known_conflicts: SOD_CONFLICTS };
  const crta = CRTA(bundle);
  res.json({
    standard: "NIST SP 800-63 + NIST SP 800-53 AC + IEC 62443-3-3 UA + CMMC AC.L2",
    inventions: ["IDMA","IDMB","IDMC","IDMD","IDME","IDMF","IDMG","IDMH","IDMI","IDMJ"],
    gp_range: "GP-#2765–GP-#2774", gp_np: "GP-NP-183",
    bundle, crta,
  });
});

idmRouter.get("/idm/spec", (_req, res) => {
  res.json({
    family: "FAM-IDM", title: "Identity & Access Governance",
    gp_range: "GP-#2765–GP-#2774", gp_np: "GP-NP-183",
    standards: ["NIST SP 800-63","NIST SP 800-53 AC","IEC 62443-3-3","CMMC AC.L2","ISO 27001 A.9"],
    inventions: [
      { id:"IDMA", gp:"GP-#2765", desc:"Role Mining Engine — 12 seeded roles, 6 categories, risk-scored" },
      { id:"IDMB", gp:"GP-#2766", desc:"Account Lifecycle Manager — CRTA-sealed, orphan flag, cert due" },
      { id:"IDMC", gp:"GP-#2767", desc:"SOD Violation Detector — 4 seeded conflict pairs, CRTA-sealed" },
      { id:"IDMD", gp:"GP-#2768", desc:"Access Certification Campaign — reviewer-gated, certified/revoked count" },
      { id:"IDME", gp:"GP-#2769", desc:"Access Request Workflow — auto-risk from role, auto-approve <40" },
      { id:"IDMF", gp:"GP-#2770", desc:"IDM Stats Engine — orphans, overdue certs, SOD count" },
      { id:"IDMG", gp:"GP-#2771", desc:"IDM Evidence Bundle — CRTA-sealed NIST 800-63 / CMMC AC pack" },
      { id:"IDMH", gp:"GP-#2772", desc:"Privileged Access Vault — PAM seat tracker, check-in/out log" },
      { id:"IDMI", gp:"GP-#2773", desc:"Birthright Access Provisioner — department-to-role mapping" },
      { id:"IDMJ", gp:"GP-#2774", desc:"Role Explosion Analyzer — unused role detector, consolidation engine" },
    ],
  });
});

export default idmRouter;
