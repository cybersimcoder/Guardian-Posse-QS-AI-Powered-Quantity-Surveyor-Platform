import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-ACM — Access Control Management  GP-#2535–#2544 · GP-NP-160
 * ─────────────────────────────────────────────────────────────────────────────
 * Enterprise access control: role-based access control (RBAC) engine, privilege
 * access management (PAM) session tracking, just-in-time (JIT) access request
 * workflow, access review and certification, orphaned account detector,
 * segregation of duties (SoD) conflict detector, least-privilege scorer,
 * privileged account inventory, identity governance report, CRTA-sealed
 * access evidence bundle.
 *
 * Inventions:
 *   ACMA (GP-#2535) RBAC Engine                   — role catalog + user-role assignments
 *   ACMB (GP-#2536) Privilege Access Manager (PAM) — privileged session log + time-boxing
 *   ACMC (GP-#2537) JIT Access Request Workflow    — approve/deny temp access with TTL
 *   ACMD (GP-#2538) Access Review & Certification  — quarterly certification lifecycle
 *   ACME (GP-#2539) Orphaned Account Detector      — accounts with no recent activity
 *   ACMF (GP-#2540) Segregation of Duties (SoD)   — conflict pair detection across roles
 *   ACMG (GP-#2541) Least-Privilege Scorer         — quantify over-privileged accounts
 *   ACMH (GP-#2542) Privileged Account Inventory   — catalog all admin/service accounts
 *   ACMI (GP-#2543) Identity Governance Report     — CRTA-sealed IAM posture exec brief
 *   ACMJ (GP-#2544) Access Evidence Bundle         — CRTA-sealed access audit pack
 *   ACMQ-CR         CRTA-sealed access control receipt
 *
 * Regulatory: NIST SP 800-53 AC-1–AC-20, CMMC L2 AC.1.001/AC.2.005/AC.2.006/AC.3.014,
 *   CISA ZTA Pillar 1 (Identity), NIST SP 800-207 (ZTA), PCI DSS 7.1/8.1,
 *   HIPAA §164.312(a), FISMA 2014 §3553, FedRAMP AC-2/AC-3/AC-6.
 *
 * Patent: GP-NP-160 (preparing). TOTAL_INVENTIONS = 1,249+ (adding 10).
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
  return `ACM-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── ACMF: SoD conflict pairs ──────────────────────────────────────────────────
const SOD_CONFLICTS: [string, string, string][] = [
  ["admin",        "auditor",      "Admin + Auditor creates self-audit risk"],
  ["finance",      "approver",     "Finance + Approver enables payment fraud"],
  ["developer",    "prod_deploy",  "Developer + Prod Deploy bypasses change control"],
  ["security",     "pentest",      "Security Admin + Pentester creates scope override risk"],
  ["data_entry",   "data_approver","Data Entry + Approver enables unauthorized data changes"],
  ["vendor_mgmt",  "procurement",  "Vendor Mgmt + Procurement creates kickback risk"],
];

// ── Table bootstrap ───────────────────────────────────────────────────────────
export const acmTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS acm_roles (
        id           SERIAL PRIMARY KEY,
        role_id      TEXT NOT NULL UNIQUE,
        name         TEXT NOT NULL,
        description  TEXT,
        is_privileged BOOLEAN NOT NULL DEFAULT FALSE,
        permissions  TEXT[] DEFAULT '{}',
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS acm_assignments (
        id           SERIAL PRIMARY KEY,
        assignment_id TEXT NOT NULL UNIQUE,
        user_id      TEXT NOT NULL,
        role_id      TEXT NOT NULL,
        granted_by   TEXT,
        expires_at   TIMESTAMPTZ,
        is_active    BOOLEAN NOT NULL DEFAULT TRUE,
        last_reviewed TIMESTAMPTZ,
        receipt_crta TEXT,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (user_id, role_id)
      );
      CREATE TABLE IF NOT EXISTS acm_pam_sessions (
        id            SERIAL PRIMARY KEY,
        session_id    TEXT NOT NULL UNIQUE,
        user_id       TEXT NOT NULL,
        role_id       TEXT NOT NULL,
        target_system TEXT,
        reason        TEXT,
        approved_by   TEXT,
        started_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        ended_at      TIMESTAMPTZ,
        duration_min  INTEGER,
        is_active     BOOLEAN NOT NULL DEFAULT TRUE,
        receipt_crta  TEXT
      );
      CREATE TABLE IF NOT EXISTS acm_jit_requests (
        id           SERIAL PRIMARY KEY,
        request_id   TEXT NOT NULL UNIQUE,
        user_id      TEXT NOT NULL,
        role_id      TEXT NOT NULL,
        reason       TEXT NOT NULL,
        duration_min INTEGER NOT NULL DEFAULT 60,
        status       TEXT NOT NULL DEFAULT 'pending',  -- pending|approved|denied|expired
        approved_by  TEXT,
        expires_at   TIMESTAMPTZ,
        receipt_crta TEXT,
        requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS acm_accounts (
        id              SERIAL PRIMARY KEY,
        account_id      TEXT NOT NULL UNIQUE,
        user_id         TEXT NOT NULL,
        account_type    TEXT NOT NULL DEFAULT 'standard',  -- standard|admin|service|shared|emergency
        is_privileged   BOOLEAN NOT NULL DEFAULT FALSE,
        is_orphaned     BOOLEAN NOT NULL DEFAULT FALSE,
        last_activity   TIMESTAMPTZ,
        privilege_score INTEGER NOT NULL DEFAULT 0,
        mfa_enabled     BOOLEAN NOT NULL DEFAULT FALSE,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS acm_reviews (
        id           SERIAL PRIMARY KEY,
        review_id    TEXT NOT NULL UNIQUE,
        period       TEXT NOT NULL,  -- e.g. Q3-2026
        reviewer     TEXT NOT NULL,
        total_reviewed INTEGER NOT NULL DEFAULT 0,
        revoked      INTEGER NOT NULL DEFAULT 0,
        certified    INTEGER NOT NULL DEFAULT 0,
        status       TEXT NOT NULL DEFAULT 'open',  -- open|completed
        receipt_crta TEXT,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS acm_assignments_user_idx   ON acm_assignments (user_id);
      CREATE INDEX IF NOT EXISTS acm_assignments_role_idx   ON acm_assignments (role_id);
      CREATE INDEX IF NOT EXISTS acm_pam_active_idx         ON acm_pam_sessions (is_active);
      CREATE INDEX IF NOT EXISTS acm_jit_status_idx         ON acm_jit_requests (status);
      CREATE INDEX IF NOT EXISTS acm_accounts_orphaned_idx  ON acm_accounts (is_orphaned);
      CREATE INDEX IF NOT EXISTS acm_accounts_priv_idx      ON acm_accounts (is_privileged);
    `);

    // Seed default roles
    const r = await pool.query(`SELECT COUNT(*) AS n FROM acm_roles`);
    if (Number(r.rows[0]?.n) === 0) {
      const defaultRoles: [string, string, boolean, string[]][] = [
        ["admin",        "System Administrator",  true,  ["read","write","delete","configure","audit"]],
        ["auditor",      "Auditor",               false, ["read","audit"]],
        ["analyst",      "Security Analyst",      false, ["read","analyze","report"]],
        ["developer",    "Developer",             false, ["read","write","deploy_dev"]],
        ["prod_deploy",  "Prod Deployment",       true,  ["deploy_prod"]],
        ["finance",      "Finance",               false, ["read_financial","create_payment"]],
        ["approver",     "Approver",              false, ["approve_payments","approve_changes"]],
        ["security",     "Security Admin",        true,  ["read","configure_security","manage_keys"]],
        ["viewer",       "Read-Only Viewer",      false, ["read"]],
        ["pentest",      "Penetration Tester",    true,  ["read","scan","pentest"]],
      ];
      for (const [rId, name, isPriv, perms] of defaultRoles) {
        await pool.query(`
          INSERT INTO acm_roles (role_id, name, is_privileged, permissions) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
          [rId, name, isPriv, perms]
        ).catch(() => {});
      }
      console.log("[ACM] 10 default roles seeded");
    }
    console.log("[ACM] tables ready");
  } catch (err) {
    console.error("[ACM] table bootstrap error:", err);
  }
})();

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/acm/spec", (_req, res) => {
  res.json({
    family: "FAM-ACM", name: "Access Control Management", patent: "GP-NP-160 (preparing)",
    inventions: [
      { id: "ACMA", gp: "GP-#2535", name: "RBAC Engine",                      route: "GET/POST /acm/roles + POST /acm/assign" },
      { id: "ACMB", gp: "GP-#2536", name: "Privilege Access Manager (PAM)",   route: "GET/POST /acm/pam-sessions" },
      { id: "ACMC", gp: "GP-#2537", name: "JIT Access Request Workflow",      route: "GET/POST/PATCH /acm/jit" },
      { id: "ACMD", gp: "GP-#2538", name: "Access Review & Certification",    route: "GET/POST /acm/reviews" },
      { id: "ACME", gp: "GP-#2539", name: "Orphaned Account Detector",        route: "POST /acm/accounts/:id/check-orphaned + GET /acm/orphaned" },
      { id: "ACMF", gp: "GP-#2540", name: "Segregation of Duties (SoD)",      route: "GET /acm/sod-check/:userId" },
      { id: "ACMG", gp: "GP-#2541", name: "Least-Privilege Scorer",           route: "GET /acm/privilege-score/:userId" },
      { id: "ACMH", gp: "GP-#2542", name: "Privileged Account Inventory",     route: "GET /acm/accounts?privileged=true" },
      { id: "ACMI", gp: "GP-#2543", name: "Identity Governance Report",       route: "GET /acm/governance-report" },
      { id: "ACMJ", gp: "GP-#2544", name: "Access Evidence Bundle",           route: "GET /acm/evidence/:userId" },
    ],
    regulatory: ["NIST SP 800-53 AC-1–AC-20","CMMC AC.1.001/AC.2.005/AC.3.014","PCI DSS 7.1/8.1","FedRAMP AC-2/AC-3/AC-6"],
  });
});

// ACMA: role catalog
router.get("/acm/roles", async (_req: Request, res: Response) => {
  await acmTableReady;
  try {
    const r = await pool.query(`SELECT * FROM acm_roles ORDER BY is_privileged DESC, name`);
    res.json({ roles: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

router.post("/acm/roles", async (req: Request, res: Response) => {
  await acmTableReady;
  const { role_id, name, description, is_privileged = false, permissions = [] } = req.body as {
    role_id?: string; name?: string; description?: string; is_privileged?: boolean; permissions?: string[];
  };
  if (!role_id || !name) return void res.status(400).json({ error: "role_id and name required" });
  try {
    await pool.query(`INSERT INTO acm_roles (role_id, name, description, is_privileged, permissions) VALUES ($1,$2,$3,$4,$5)`,
      [role_id, name, description ?? null, is_privileged, permissions]);
    res.json({ role_id, name });
  } catch { res.status(500).json({ error: "role creation failed (may already exist)" }); }
});

// ACMA: assign role
router.post("/acm/assign", async (req: Request, res: Response) => {
  await acmTableReady;
  const { user_id, role_id, granted_by, expires_days } = req.body as {
    user_id?: string; role_id?: string; granted_by?: string; expires_days?: number;
  };
  if (!user_id || !role_id) return void res.status(400).json({ error: "user_id and role_id required" });

  const assignId = `ASGN-${sha256(user_id + role_id).slice(0,8).toUpperCase()}`;
  const expiresAt = expires_days ? new Date(Date.now() + Number(expires_days) * 86_400_000).toISOString() : null;
  const crta = buildCrta({ assignId, userId: user_id, roleId: role_id });

  try {
    await pool.query(`
      INSERT INTO acm_assignments (assignment_id, user_id, role_id, granted_by, expires_at, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (user_id, role_id) DO UPDATE SET is_active=TRUE, granted_by=EXCLUDED.granted_by, updated_at=NOW()
    `, [assignId, user_id, role_id, granted_by ?? null, expiresAt, crta]).catch(async () => {
      // fallback if no updated_at column
      await pool.query(`INSERT INTO acm_assignments (assignment_id, user_id, role_id, granted_by, expires_at, receipt_crta) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,
        [assignId, user_id, role_id, granted_by ?? null, expiresAt, crta]);
    });
    res.json({ assignment_id: assignId, user_id, role_id, expires_at: expiresAt, receipt_crta: crta });
  } catch { res.status(500).json({ error: "assignment failed" }); }
});

router.delete("/acm/assign", async (req: Request, res: Response) => {
  await acmTableReady;
  const { user_id, role_id } = req.body as { user_id?: string; role_id?: string };
  if (!user_id || !role_id) return void res.status(400).json({ error: "user_id and role_id required" });
  try {
    await pool.query(`UPDATE acm_assignments SET is_active=FALSE WHERE user_id=$1 AND role_id=$2`, [user_id, role_id]);
    res.json({ ok: true, user_id, role_id, revoked: true });
  } catch { res.status(500).json({ error: "revoke failed" }); }
});

router.get("/acm/assignments/:userId", async (req: Request, res: Response) => {
  await acmTableReady;
  try {
    const r = await pool.query(
      `SELECT a.*, ro.name AS role_name, ro.is_privileged, ro.permissions FROM acm_assignments a
       LEFT JOIN acm_roles ro ON ro.role_id=a.role_id WHERE a.user_id=$1 AND a.is_active=TRUE`,
      [req.params.userId]
    );
    res.json({ user_id: req.params.userId, roles: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ACMB: PAM sessions
router.post("/acm/pam-sessions", async (req: Request, res: Response) => {
  await acmTableReady;
  const { user_id, role_id, target_system, reason, approved_by, duration_min = 60 } = req.body as {
    user_id?: string; role_id?: string; target_system?: string; reason?: string;
    approved_by?: string; duration_min?: number;
  };
  if (!user_id || !role_id) return void res.status(400).json({ error: "user_id and role_id required" });

  const sessionId = `PAM-${Date.now()}`;
  const crta = buildCrta({ sessionId, userId: user_id, roleId: role_id, target: target_system });
  const endsAt = new Date(Date.now() + Number(duration_min) * 60_000).toISOString();

  try {
    await pool.query(`
      INSERT INTO acm_pam_sessions (session_id, user_id, role_id, target_system, reason, approved_by, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [sessionId, user_id, role_id, target_system ?? null, reason ?? null, approved_by ?? null, crta]
    );
    res.json({ session_id: sessionId, user_id, role_id, duration_min, ends_at: endsAt, receipt_crta: crta });
  } catch { res.status(500).json({ error: "PAM session failed" }); }
});

router.post("/acm/pam-sessions/:id/end", async (req: Request, res: Response) => {
  await acmTableReady;
  try {
    await pool.query(
      `UPDATE acm_pam_sessions SET is_active=FALSE, ended_at=NOW(),
         duration_min=EXTRACT(EPOCH FROM (NOW()-started_at))/60 WHERE session_id=$1`,
      [req.params.id]
    );
    res.json({ ok: true, session_id: req.params.id });
  } catch { res.status(500).json({ error: "end session failed" }); }
});

router.get("/acm/pam-sessions", async (req: Request, res: Response) => {
  await acmTableReady;
  const active = req.query.active !== "false";
  const limit  = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(
      `SELECT s.*, ro.name AS role_name FROM acm_pam_sessions s LEFT JOIN acm_roles ro ON ro.role_id=s.role_id
       ${active ? "WHERE s.is_active=TRUE" : ""} ORDER BY s.started_at DESC LIMIT $1`, [limit]
    );
    res.json({ sessions: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ACMC: JIT access
router.post("/acm/jit", async (req: Request, res: Response) => {
  await acmTableReady;
  const { user_id, role_id, reason, duration_min = 60 } = req.body as {
    user_id?: string; role_id?: string; reason?: string; duration_min?: number;
  };
  if (!user_id || !role_id || !reason) return void res.status(400).json({ error: "user_id, role_id, reason required" });

  const reqId = `JIT-${Date.now()}`;
  const crta = buildCrta({ reqId, userId: user_id, roleId: role_id, reason: reason.slice(0,80) });
  try {
    await pool.query(`
      INSERT INTO acm_jit_requests (request_id, user_id, role_id, reason, duration_min, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6)`, [reqId, user_id, role_id, reason, duration_min, crta]
    );
    res.json({ request_id: reqId, user_id, role_id, duration_min, status: "pending", receipt_crta: crta });
  } catch { res.status(500).json({ error: "JIT request failed" }); }
});

router.patch("/acm/jit/:id", async (req: Request, res: Response) => {
  await acmTableReady;
  const { status, approved_by } = req.body as { status?: string; approved_by?: string };
  if (!status || !["approved","denied"].includes(status)) {
    return void res.status(400).json({ error: "status must be approved|denied" });
  }
  try {
    const jit = await pool.query<{ user_id: string; role_id: string; duration_min: number }>(
      `SELECT user_id, role_id, duration_min FROM acm_jit_requests WHERE request_id=$1`, [req.params.id]
    );
    if (!jit.rows.length) return void res.status(404).json({ error: "not found" });
    const expiresAt = status === "approved"
      ? new Date(Date.now() + jit.rows[0].duration_min * 60_000).toISOString() : null;
    await pool.query(
      `UPDATE acm_jit_requests SET status=$1, approved_by=$2, expires_at=$3 WHERE request_id=$4`,
      [status, approved_by ?? null, expiresAt, req.params.id]
    );
    res.json({ ok: true, request_id: req.params.id, status, expires_at: expiresAt });
  } catch { res.status(500).json({ error: "JIT approval failed" }); }
});

router.get("/acm/jit", async (req: Request, res: Response) => {
  await acmTableReady;
  const status = req.query.status as string | undefined;
  const limit  = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(
      `SELECT * FROM acm_jit_requests ${status ? "WHERE status=$1 " : ""} ORDER BY requested_at DESC LIMIT ${status ? "$2" : "$1"}`,
      status ? [status, limit] : [limit]
    );
    res.json({ requests: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ACMD: access review
router.post("/acm/reviews", async (req: Request, res: Response) => {
  await acmTableReady;
  const { period, reviewer, total_reviewed, revoked = 0, certified = 0 } = req.body as {
    period?: string; reviewer?: string; total_reviewed?: number; revoked?: number; certified?: number;
  };
  if (!period || !reviewer || total_reviewed === undefined) {
    return void res.status(400).json({ error: "period, reviewer, total_reviewed required" });
  }
  const reviewId = `REV-${Date.now()}`;
  const crta = buildCrta({ reviewId, period, reviewer, total: total_reviewed });
  try {
    await pool.query(`
      INSERT INTO acm_reviews (review_id, period, reviewer, total_reviewed, revoked, certified, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [reviewId, period, reviewer, total_reviewed, revoked, certified, crta]
    );
    res.json({ review_id: reviewId, period, receipt_crta: crta });
  } catch { res.status(500).json({ error: "review creation failed" }); }
});

router.get("/acm/reviews", async (_req: Request, res: Response) => {
  await acmTableReady;
  try {
    const r = await pool.query(`SELECT * FROM acm_reviews ORDER BY created_at DESC LIMIT 10`);
    res.json({ reviews: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ACME: orphaned account
router.post("/acm/accounts", async (req: Request, res: Response) => {
  await acmTableReady;
  const { user_id, account_type = "standard", is_privileged = false, mfa_enabled = false, last_activity } = req.body as {
    user_id?: string; account_type?: string; is_privileged?: boolean; mfa_enabled?: boolean; last_activity?: string;
  };
  if (!user_id) return void res.status(400).json({ error: "user_id required" });
  const accId = `ACC-${sha256(user_id).slice(0,10).toUpperCase()}`;
  const isOrphaned = last_activity ? (Date.now() - new Date(last_activity).getTime()) > 90 * 86_400_000 : false;
  const privScore = (is_privileged ? 50 : 0) + (!mfa_enabled && is_privileged ? 30 : 0) + (isOrphaned ? 20 : 0);
  try {
    await pool.query(`
      INSERT INTO acm_accounts (account_id, user_id, account_type, is_privileged, mfa_enabled, last_activity, is_orphaned, privilege_score)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (account_id) DO UPDATE SET
        last_activity=EXCLUDED.last_activity, mfa_enabled=EXCLUDED.mfa_enabled, is_orphaned=EXCLUDED.is_orphaned, privilege_score=EXCLUDED.privilege_score, updated_at=NOW()`,
      [accId, user_id, account_type, is_privileged, mfa_enabled, last_activity ?? null, isOrphaned, privScore]
    );
    res.json({ account_id: accId, user_id, is_orphaned: isOrphaned, privilege_score: privScore });
  } catch { res.status(500).json({ error: "account insert failed" }); }
});

router.get("/acm/accounts", async (req: Request, res: Response) => {
  await acmTableReady;
  const priv     = req.query.privileged === "true";
  const orphaned = req.query.orphaned === "true";
  const limit    = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const where: string[] = [];
    if (priv)     where.push("is_privileged=TRUE");
    if (orphaned) where.push("is_orphaned=TRUE");
    const r = await pool.query(
      `SELECT * FROM acm_accounts ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY privilege_score DESC LIMIT $1`, [limit]
    );
    res.json({ accounts: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ACMF: SoD conflict check
router.get("/acm/sod-check/:userId", async (req: Request, res: Response) => {
  await acmTableReady;
  try {
    const assignments = await pool.query<{ role_id: string }>(
      `SELECT role_id FROM acm_assignments WHERE user_id=$1 AND is_active=TRUE`, [req.params.userId]
    );
    const roles = new Set(assignments.rows.map(a => a.role_id));
    const conflicts = SOD_CONFLICTS.filter(([r1, r2]) => roles.has(r1) && roles.has(r2))
      .map(([r1, r2, desc]) => ({ role1: r1, role2: r2, description: desc }));
    res.json({
      user_id: req.params.userId, assigned_roles: [...roles],
      sod_conflicts: conflicts, conflict_count: conflicts.length,
      nist_ref: "SP 800-53 AC-5",
    });
  } catch { res.status(500).json({ error: "SoD check failed" }); }
});

// ACMG: least-privilege score
router.get("/acm/privilege-score/:userId", async (req: Request, res: Response) => {
  await acmTableReady;
  try {
    const r = await pool.query(
      `SELECT a.role_id, ro.is_privileged, ro.permissions FROM acm_assignments a
       LEFT JOIN acm_roles ro ON ro.role_id=a.role_id WHERE a.user_id=$1 AND a.is_active=TRUE`,
      [req.params.userId]
    );
    const privRoles = r.rows.filter(row => row.is_privileged).length;
    const totalPerms = r.rows.flatMap(row => row.permissions as string[]).length;
    const uniquePerms = new Set(r.rows.flatMap(row => row.permissions as string[])).size;
    const score = Math.min(100, privRoles * 20 + uniquePerms * 5);
    const level = score >= 70 ? "over-privileged" : score >= 40 ? "elevated" : "appropriate";
    res.json({
      user_id: req.params.userId, role_count: r.rowCount,
      privileged_role_count: privRoles, total_permissions: totalPerms,
      unique_permissions: uniquePerms, privilege_score: score, level,
      nist_ref: "SP 800-53 AC-6 (Least Privilege)",
    });
  } catch { res.status(500).json({ error: "privilege score failed" }); }
});

// ACMI: identity governance report
router.get("/acm/governance-report", async (_req: Request, res: Response) => {
  await acmTableReady;
  try {
    const [roles, assignments, accounts, jit, pam, reviews] = await Promise.all([
      pool.query<{ total: string; privileged: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN is_privileged THEN 1 ELSE 0 END) AS privileged FROM acm_roles`
      ),
      pool.query<{ total: string; active: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN is_active THEN 1 ELSE 0 END) AS active FROM acm_assignments`
      ),
      pool.query<{ total: string; orphaned: string; privileged: string; no_mfa: string }>(
        `SELECT COUNT(*) AS total,
           SUM(CASE WHEN is_orphaned THEN 1 ELSE 0 END) AS orphaned,
           SUM(CASE WHEN is_privileged THEN 1 ELSE 0 END) AS privileged,
           SUM(CASE WHEN is_privileged AND NOT mfa_enabled THEN 1 ELSE 0 END) AS no_mfa
         FROM acm_accounts`
      ),
      pool.query<{ pending: string }>(
        `SELECT SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending FROM acm_jit_requests`
      ),
      pool.query<{ active: string }>(
        `SELECT SUM(CASE WHEN is_active THEN 1 ELSE 0 END) AS active FROM acm_pam_sessions`
      ),
      pool.query<{ last_review: string }>(
        `SELECT MAX(created_at) AS last_review FROM acm_reviews WHERE status='completed'`
      ),
    ]);

    const noMfa = Number(accounts.rows[0]?.no_mfa ?? 0);
    const orphaned = Number(accounts.rows[0]?.orphaned ?? 0);
    const pendingJit = Number(jit.rows[0]?.pending ?? 0);
    const issues: string[] = [];
    if (noMfa > 0) issues.push(`${noMfa} privileged account(s) lack MFA`);
    if (orphaned > 0) issues.push(`${orphaned} orphaned account(s) detected`);
    if (pendingJit > 0) issues.push(`${pendingJit} pending JIT request(s)`);

    const crta = buildCrta({ type: "ACMI" });
    res.json({
      roles: { total: Number(roles.rows[0]?.total ?? 0), privileged: Number(roles.rows[0]?.privileged ?? 0) },
      assignments: { total: Number(assignments.rows[0]?.total ?? 0), active: Number(assignments.rows[0]?.active ?? 0) },
      accounts: {
        total: Number(accounts.rows[0]?.total ?? 0),
        orphaned, privileged: Number(accounts.rows[0]?.privileged ?? 0),
        privileged_without_mfa: noMfa,
      },
      jit: { pending: pendingJit },
      pam: { active_sessions: Number(pam.rows[0]?.active ?? 0) },
      last_access_review: reviews.rows[0]?.last_review ?? null,
      open_issues: issues, issue_count: issues.length,
      posture: issues.length === 0 ? "compliant" : issues.length <= 2 ? "partial" : "deficient",
      nist_refs: ["SP 800-53 AC-1 through AC-20","SP 800-53 AC-6 (Least Privilege)","SP 800-207 ZTA Pillar 1"],
      cmmc_practices: ["AC.1.001","AC.2.005","AC.2.006","AC.3.014","AC.3.017"],
      receipt_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "governance report failed" }); }
});

// ACMJ: evidence bundle
router.get("/acm/evidence/:userId", async (req: Request, res: Response) => {
  await acmTableReady;
  try {
    const [asgn, pam, jit, acc, sod, priv] = await Promise.all([
      pool.query(`SELECT a.*, ro.name AS role_name, ro.is_privileged FROM acm_assignments a LEFT JOIN acm_roles ro ON ro.role_id=a.role_id WHERE a.user_id=$1`, [req.params.userId]),
      pool.query(`SELECT * FROM acm_pam_sessions WHERE user_id=$1 ORDER BY started_at DESC LIMIT 10`, [req.params.userId]),
      pool.query(`SELECT * FROM acm_jit_requests WHERE user_id=$1 ORDER BY requested_at DESC LIMIT 10`, [req.params.userId]),
      pool.query(`SELECT * FROM acm_accounts WHERE user_id=$1`, [req.params.userId]),
      (async () => {
        const roles = new Set(asgn.rows.map((a: { role_id: string }) => a.role_id as string));
        return SOD_CONFLICTS.filter(([r1, r2]) => roles.has(r1) && roles.has(r2)).map(([r1, r2, desc]) => ({ role1: r1, role2: r2, description: desc }));
      })(),
      fetch || null,
    ]);
    const privScore = Math.min(100, asgn.rows.filter((a: { is_privileged: boolean }) => a.is_privileged).length * 20);
    const crta = buildCrta({ type: "ACMJ", userId: req.params.userId });
    res.json({
      bundle_id: `EVID-ACM-${req.params.userId}`,
      user_id: req.params.userId,
      active_roles: asgn.rows, pam_sessions: pam.rows, jit_requests: jit.rows,
      accounts: acc.rows, sod_conflicts: sod, privilege_score: privScore,
      nist_refs: ["SP 800-53 AC-1–AC-20","SP 800-53 AC-6"],
      cmmc_practices: ["AC.1.001","AC.2.005","AC.3.014"],
      bundle_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence failed" }); }
});

// GET /acm/stats
router.get("/acm/stats", async (_req: Request, res: Response) => {
  await acmTableReady;
  try {
    const [a, ac, jit, pam] = await Promise.all([
      pool.query<{ total: string; active: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN is_active THEN 1 ELSE 0 END) AS active FROM acm_assignments`
      ),
      pool.query<{ total: string; orphaned: string; privileged: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN is_orphaned THEN 1 ELSE 0 END) AS orphaned, SUM(CASE WHEN is_privileged THEN 1 ELSE 0 END) AS privileged FROM acm_accounts`
      ),
      pool.query<{ pending: string }>(`SELECT SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending FROM acm_jit_requests`),
      pool.query<{ active: string }>(`SELECT SUM(CASE WHEN is_active THEN 1 ELSE 0 END) AS active FROM acm_pam_sessions`),
    ]);
    res.json({
      total_assignments: Number(a.rows[0]?.total ?? 0),
      active_assignments: Number(a.rows[0]?.active ?? 0),
      total_accounts: Number(ac.rows[0]?.total ?? 0),
      orphaned_accounts: Number(ac.rows[0]?.orphaned ?? 0),
      privileged_accounts: Number(ac.rows[0]?.privileged ?? 0),
      pending_jit: Number(jit.rows[0]?.pending ?? 0),
      active_pam_sessions: Number(pam.rows[0]?.active ?? 0),
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
