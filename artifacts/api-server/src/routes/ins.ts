import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-INS — Insider Threat Surveillance  GP-#2485–#2494 · GP-NP-155
 * ─────────────────────────────────────────────────────────────────────────────
 * Insider threat detection layer: behavioral baseline engine, anomaly scoring,
 * privilege escalation monitor, data exfiltration detector, after-hours access
 * monitor, credential-sharing detector, cumulative user risk scoring, case lifecycle
 * manager, HR integration risk flag, and CRTA-sealed case evidence bundle.
 *
 * Inventions:
 *   INSA (GP-#2485) Behavioral Baseline Engine      — per-user activity baseline
 *   INSB (GP-#2486) Anomaly Detector                — deviation scoring from baseline
 *   INSC (GP-#2487) Privilege Escalation Monitor    — unauthorized privilege changes
 *   INSD (GP-#2488) Data Exfiltration Detector      — large/unusual data transfers
 *   INSE (GP-#2489) After-Hours Access Monitor      — off-hours system access flagging
 *   INSF (GP-#2490) Account Sharing Detector        — credential-sharing pattern detection
 *   INSG (GP-#2491) Risky User Score Engine         — cumulative 0–100 risk score per user
 *   INSH (GP-#2492) Insider Threat Case Manager     — detect→investigate→close lifecycle
 *   INSI (GP-#2493) HR Integration                  — termination/resignation risk flags
 *   INSJ (GP-#2494) Insider Threat Evidence Bundle  — CRTA-sealed case evidence
 *   INSQ-CR         CRTA-sealed insider threat receipt
 *
 * All routes mount inside protectedRouter (Clerk auth).
 *
 * Regulatory: NIST SP 800-53 AU-12/PS-4/PS-5/SI-4/AC-2,
 *   CMMC L2 AU.2.041/AU.2.042/PS.2.127/PS.2.128/SI.3.218,
 *   CISA Insider Threat Mitigation Guide, EO 13587 (National Insider Threat Policy),
 *   NISPOM 2-300 (Insider Threat Program), DSS NITTF guidance.
 *
 * Patent: GP-NP-155 (preparing). TOTAL_INVENTIONS = 1,199+ (adding 10).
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
  return `INS-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── INSG: Risk score calculator ────────────────────────────────────────────────
// Weights per signal type (adds up to max 100)

const SIGNAL_WEIGHTS: Record<string, number> = {
  priv_escalation:   25,
  data_exfil:        20,
  after_hours:       15,
  account_sharing:   20,
  anomaly:           10,
  hr_flag:           10,
};

// ── Table bootstrap ───────────────────────────────────────────────────────────

export const insTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ins_users (
        id              SERIAL PRIMARY KEY,
        user_id         TEXT NOT NULL UNIQUE,
        display_name    TEXT,
        department      TEXT,
        risk_score      INTEGER NOT NULL DEFAULT 0,
        risk_level      TEXT NOT NULL DEFAULT 'low',  -- low | medium | high | critical
        is_flagged      BOOLEAN NOT NULL DEFAULT FALSE,
        hr_flagged      BOOLEAN NOT NULL DEFAULT FALSE,
        hr_flag_reason  TEXT,
        baseline_hours  JSONB,          -- {mon:..., tue:...} typical working hours
        last_activity   TIMESTAMPTZ,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS ins_signals (
        id           SERIAL PRIMARY KEY,
        signal_id    TEXT NOT NULL UNIQUE,
        user_id      TEXT NOT NULL,
        signal_type  TEXT NOT NULL,  -- priv_escalation | data_exfil | after_hours | account_sharing | anomaly
        description  TEXT NOT NULL,
        severity     TEXT NOT NULL DEFAULT 'medium',
        metadata     JSONB,
        dismissed    BOOLEAN NOT NULL DEFAULT FALSE,
        receipt_crta TEXT,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS ins_cases (
        id              SERIAL PRIMARY KEY,
        case_id         TEXT NOT NULL UNIQUE,
        user_id         TEXT NOT NULL,
        title           TEXT NOT NULL,
        status          TEXT NOT NULL DEFAULT 'open',  -- open | investigating | closed | escalated
        analyst         TEXT,
        signal_refs     TEXT[] NOT NULL DEFAULT '{}',
        risk_score_at   INTEGER,
        resolution      TEXT,
        receipt_crta    TEXT,
        opened_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        closed_at       TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS ins_users_risk_idx    ON ins_users (risk_score DESC);
      CREATE INDEX IF NOT EXISTS ins_users_flagged_idx ON ins_users (is_flagged);
      CREATE INDEX IF NOT EXISTS ins_signals_user_idx  ON ins_signals (user_id);
      CREATE INDEX IF NOT EXISTS ins_signals_type_idx  ON ins_signals (signal_type);
      CREATE INDEX IF NOT EXISTS ins_cases_user_idx    ON ins_cases (user_id);
      CREATE INDEX IF NOT EXISTS ins_cases_status_idx  ON ins_cases (status);
    `);
    console.log("[INS] tables ready");
  } catch (err) {
    console.error("[INS] table bootstrap error:", err);
  }
})();

// ── INSG: Recalculate user risk score ─────────────────────────────────────────

async function recalcRisk(userId: string): Promise<number> {
  const signals = await pool.query<{ signal_type: string; dismissed: boolean }>(
    `SELECT signal_type, dismissed FROM ins_signals WHERE user_id=$1 AND dismissed=FALSE`, [userId]
  ).catch(() => ({ rows: [] }));
  const hr = await pool.query<{ hr_flagged: boolean }>(
    `SELECT hr_flagged FROM ins_users WHERE user_id=$1`, [userId]
  ).catch(() => ({ rows: [] }));

  let score = 0;
  const typeSeen = new Set<string>();
  for (const s of signals.rows) {
    if (!typeSeen.has(s.signal_type)) {
      score += SIGNAL_WEIGHTS[s.signal_type] ?? 5;
      typeSeen.add(s.signal_type);
    }
  }
  if (hr.rows[0]?.hr_flagged) score += SIGNAL_WEIGHTS.hr_flag;
  score = Math.min(100, score);

  const level = score >= 75 ? "critical" : score >= 50 ? "high" : score >= 25 ? "medium" : "low";
  await pool.query(
    `UPDATE ins_users SET risk_score=$1, risk_level=$2, updated_at=NOW() WHERE user_id=$3`,
    [score, level, userId]
  ).catch(() => {});
  return score;
}

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/ins/spec", (_req, res) => {
  res.json({
    family: "FAM-INS", name: "Insider Threat Surveillance", patent: "GP-NP-155 (preparing)",
    inventions: [
      { id: "INSA", gp: "GP-#2485", name: "Behavioral Baseline Engine",    route: "POST /ins/users/:id/baseline" },
      { id: "INSB", gp: "GP-#2486", name: "Anomaly Detector",              route: "POST /ins/signals (type=anomaly)" },
      { id: "INSC", gp: "GP-#2487", name: "Privilege Escalation Monitor",  route: "POST /ins/signals (type=priv_escalation)" },
      { id: "INSD", gp: "GP-#2488", name: "Data Exfiltration Detector",    route: "POST /ins/signals (type=data_exfil)" },
      { id: "INSE", gp: "GP-#2489", name: "After-Hours Access Monitor",    route: "POST /ins/signals (type=after_hours)" },
      { id: "INSF", gp: "GP-#2490", name: "Account Sharing Detector",      route: "POST /ins/signals (type=account_sharing)" },
      { id: "INSG", gp: "GP-#2491", name: "Risky User Score Engine",       route: "auto (recalc on signal) + GET /ins/users" },
      { id: "INSH", gp: "GP-#2492", name: "Insider Threat Case Manager",   route: "POST /ins/cases + PATCH /ins/cases/:id" },
      { id: "INSI", gp: "GP-#2493", name: "HR Integration",                route: "POST /ins/users/:id/hr-flag" },
      { id: "INSJ", gp: "GP-#2494", name: "Insider Threat Evidence Bundle", route: "GET /ins/evidence/:userId" },
    ],
    regulatory: ["NIST SP 800-53 AU-12/PS-4/PS-5/SI-4", "CMMC L2 AU.2.041/PS.2.127", "EO 13587", "NISPOM 2-300"],
  });
});

// INSA+INSG: register or update user / set baseline
router.post("/ins/users", async (req: Request, res: Response) => {
  await insTableReady;
  const { user_id, display_name, department, baseline_hours } = req.body as {
    user_id?: string; display_name?: string; department?: string; baseline_hours?: object;
  };
  if (!user_id) return void res.status(400).json({ error: "user_id required" });
  const crta = buildCrta({ userId: user_id, action: "register" });
  try {
    await pool.query(`
      INSERT INTO ins_users (user_id, display_name, department, baseline_hours, receipt_crta)
      VALUES ($1,$2,$3,$4,$5) ON CONFLICT (user_id) DO UPDATE
        SET display_name=COALESCE(EXCLUDED.display_name, ins_users.display_name),
            department=COALESCE(EXCLUDED.department, ins_users.department),
            baseline_hours=COALESCE(EXCLUDED.baseline_hours, ins_users.baseline_hours),
            updated_at=NOW()`,
      [user_id, display_name ?? null, department ?? null,
       baseline_hours ? JSON.stringify(baseline_hours) : null, crta]
    );
    res.json({ user_id, receipt_crta: crta });
  } catch { res.status(500).json({ error: "insert failed" }); }
});

router.post("/ins/users/:id/baseline", async (req: Request, res: Response) => {
  await insTableReady;
  const { baseline_hours } = req.body as { baseline_hours?: object };
  if (!baseline_hours) return void res.status(400).json({ error: "baseline_hours required (e.g. {typical_start:8, typical_end:17, timezone:'America/Chicago'})" });
  try {
    await pool.query(
      `UPDATE ins_users SET baseline_hours=$1, updated_at=NOW() WHERE user_id=$2`,
      [JSON.stringify(baseline_hours), req.params.id]
    );
    res.json({ ok: true, user_id: req.params.id, baseline_hours });
  } catch { res.status(500).json({ error: "baseline update failed" }); }
});

// GET /ins/users — INSG: user risk leaderboard
router.get("/ins/users", async (req: Request, res: Response) => {
  await insTableReady;
  const flagged = req.query.flagged === "true";
  const limit = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(
      `SELECT * FROM ins_users ${flagged ? "WHERE is_flagged=TRUE" : ""} ORDER BY risk_score DESC LIMIT $1`,
      [limit]
    );
    res.json({ users: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// POST /ins/signals — INSB/INSC/INSD/INSE/INSF: ingest any signal
router.post("/ins/signals", async (req: Request, res: Response) => {
  await insTableReady;
  const {
    user_id, signal_type, description, severity = "medium", metadata,
  } = req.body as {
    user_id?: string; signal_type?: string; description?: string;
    severity?: string; metadata?: object;
  };
  const validTypes = ["priv_escalation","data_exfil","after_hours","account_sharing","anomaly"];
  if (!user_id || !signal_type || !description) {
    return void res.status(400).json({ error: "user_id, signal_type, description required" });
  }
  if (!validTypes.includes(signal_type)) {
    return void res.status(400).json({ error: `signal_type must be one of: ${validTypes.join(", ")}` });
  }

  // Ensure user exists
  await pool.query(
    `INSERT INTO ins_users (user_id, receipt_crta) VALUES ($1,$2) ON CONFLICT (user_id) DO NOTHING`,
    [user_id, buildCrta({ userId: user_id })]
  ).catch(() => {});

  const sigId = `SIG-${signal_type.slice(0,4).toUpperCase()}-${Date.now()}`;
  const crta = buildCrta({ sigId, userId: user_id, signalType: signal_type, severity });

  try {
    await pool.query(`
      INSERT INTO ins_signals (signal_id, user_id, signal_type, description, severity, metadata, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [sigId, user_id, signal_type, description, severity, metadata ? JSON.stringify(metadata) : null, crta]
    );

    // Update last_activity and auto-flag if high/critical signal
    await pool.query(
      `UPDATE ins_users SET last_activity=NOW(), is_flagged=(risk_score >= 50) WHERE user_id=$1`, [user_id]
    ).catch(() => {});

    const newScore = await recalcRisk(user_id);
    // Auto-flag if score crosses 50
    await pool.query(`UPDATE ins_users SET is_flagged=($1 >= 50), updated_at=NOW() WHERE user_id=$2`, [newScore, user_id]).catch(() => {});

    res.json({ signal_id: sigId, user_id, new_risk_score: newScore, receipt_crta: crta });
  } catch { res.status(500).json({ error: "signal insert failed" }); }
});

// GET /ins/signals
router.get("/ins/signals", async (req: Request, res: Response) => {
  await insTableReady;
  const user  = req.query.user_id as string | undefined;
  const type  = req.query.type as string | undefined;
  const limit = Math.min(100, Number(req.query.limit ?? 30));
  try {
    const where: string[] = ["dismissed=FALSE"];
    const vals: unknown[] = [];
    if (user) { vals.push(user); where.push(`user_id=$${vals.length}`); }
    if (type) { vals.push(type); where.push(`signal_type=$${vals.length}`); }
    vals.push(limit);
    const r = await pool.query(
      `SELECT * FROM ins_signals WHERE ${where.join(" AND ")} ORDER BY created_at DESC LIMIT $${vals.length}`, vals
    );
    res.json({ signals: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// DELETE /ins/signals/:id (dismiss)
router.delete("/ins/signals/:id", async (req: Request, res: Response) => {
  await insTableReady;
  try {
    const r = await pool.query<{ user_id: string }>(
      `UPDATE ins_signals SET dismissed=TRUE WHERE signal_id=$1 RETURNING user_id`, [req.params.id]
    );
    if (!r.rowCount) return void res.status(404).json({ error: "not found" });
    await recalcRisk(r.rows[0].user_id);
    res.json({ ok: true, signal_id: req.params.id });
  } catch { res.status(500).json({ error: "dismiss failed" }); }
});

// INSI: HR flag
router.post("/ins/users/:id/hr-flag", async (req: Request, res: Response) => {
  await insTableReady;
  const { reason, flag = true } = req.body as { reason?: string; flag?: boolean };
  const crta = buildCrta({ userId: req.params.id, hrFlag: flag, reason });
  try {
    await pool.query(
      `UPDATE ins_users SET hr_flagged=$1, hr_flag_reason=$2, is_flagged=$1, updated_at=NOW(), receipt_crta=$3 WHERE user_id=$4`,
      [flag, reason ?? null, crta, req.params.id]
    );
    const score = await recalcRisk(req.params.id as string);
    res.json({ ok: true, user_id: req.params.id, hr_flagged: flag, new_risk_score: score, receipt_crta: crta });
  } catch { res.status(500).json({ error: "hr flag failed" }); }
});

// INSH: case manager
router.post("/ins/cases", async (req: Request, res: Response) => {
  await insTableReady;
  const { user_id, title, analyst, signal_refs = [] } = req.body as {
    user_id?: string; title?: string; analyst?: string; signal_refs?: string[];
  };
  if (!user_id || !title) return void res.status(400).json({ error: "user_id and title required" });

  const userRow = await pool.query<{ risk_score: number }>(
    `SELECT risk_score FROM ins_users WHERE user_id=$1`, [user_id]
  ).catch(() => ({ rows: [] }));
  const riskAt = userRow.rows[0]?.risk_score ?? 0;

  const caseId = `INS-CASE-${Date.now()}`;
  const crta = buildCrta({ caseId, userId: user_id, title });
  try {
    await pool.query(`
      INSERT INTO ins_cases (case_id, user_id, title, analyst, signal_refs, risk_score_at, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [caseId, user_id, title, analyst ?? null, signal_refs, riskAt, crta]
    );
    res.json({ case_id: caseId, user_id, risk_score_at_open: riskAt, receipt_crta: crta });
  } catch { res.status(500).json({ error: "case creation failed" }); }
});

router.patch("/ins/cases/:id", async (req: Request, res: Response) => {
  await insTableReady;
  const { status, resolution, analyst } = req.body as { status?: string; resolution?: string; analyst?: string };
  const validStatuses = ["open","investigating","closed","escalated"];
  if (status && !validStatuses.includes(status)) {
    return void res.status(400).json({ error: `status must be one of: ${validStatuses.join(", ")}` });
  }
  try {
    const parts: string[] = [];
    const vals: unknown[] = [];
    if (status)     { vals.push(status);     parts.push(`status=$${vals.length}`); }
    if (resolution) { vals.push(resolution); parts.push(`resolution=$${vals.length}`); }
    if (analyst)    { vals.push(analyst);    parts.push(`analyst=$${vals.length}`); }
    if (status === "closed") parts.push("closed_at=NOW()");
    if (!parts.length) return void res.status(400).json({ error: "nothing to update" });
    vals.push(req.params.id);
    await pool.query(`UPDATE ins_cases SET ${parts.join(",")} WHERE case_id=$${vals.length}`, vals);
    res.json({ ok: true, case_id: req.params.id, status });
  } catch { res.status(500).json({ error: "update failed" }); }
});

router.get("/ins/cases", async (req: Request, res: Response) => {
  await insTableReady;
  const status = req.query.status as string | undefined;
  const limit  = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(
      `SELECT c.*, u.display_name, u.department, u.risk_score FROM ins_cases c LEFT JOIN ins_users u ON u.user_id=c.user_id ${status ? "WHERE c.status=$1 " : ""} ORDER BY c.opened_at DESC LIMIT ${status ? "$2" : "$1"}`,
      status ? [status, limit] : [limit]
    );
    res.json({ cases: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// INSJ: evidence bundle
router.get("/ins/evidence/:userId", async (req: Request, res: Response) => {
  await insTableReady;
  try {
    const [user, signals, cases] = await Promise.all([
      pool.query(`SELECT * FROM ins_users WHERE user_id=$1`, [req.params.userId]),
      pool.query(`SELECT * FROM ins_signals WHERE user_id=$1 ORDER BY created_at DESC`, [req.params.userId]),
      pool.query(`SELECT * FROM ins_cases WHERE user_id=$1 ORDER BY opened_at DESC`, [req.params.userId]),
    ]);
    if (!user.rows.length) return void res.status(404).json({ error: "user not found" });
    const crta = buildCrta({ type: "INSJ", userId: req.params.userId, riskScore: user.rows[0].risk_score });
    res.json({
      bundle_id: `EVID-INS-${req.params.userId}`,
      user: user.rows[0], signals: signals.rows, cases: cases.rows,
      signal_breakdown: {
        priv_escalation: signals.rows.filter(s => s.signal_type === "priv_escalation").length,
        data_exfil:      signals.rows.filter(s => s.signal_type === "data_exfil").length,
        after_hours:     signals.rows.filter(s => s.signal_type === "after_hours").length,
        account_sharing: signals.rows.filter(s => s.signal_type === "account_sharing").length,
        anomaly:         signals.rows.filter(s => s.signal_type === "anomaly").length,
      },
      nist_refs: ["SP 800-53 AU-12/PS-4/PS-5/SI-4", "NIST IR 7966"],
      cmmc_practices: ["AU.2.041", "AU.2.042", "PS.2.127"],
      regulatory: ["EO 13587 (National Insider Threat Policy)", "NISPOM 2-300"],
      bundle_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence failed" }); }
});

// GET /ins/stats
router.get("/ins/stats", async (_req: Request, res: Response) => {
  await insTableReady;
  try {
    const [users, signals, cases] = await Promise.all([
      pool.query<{ total: string; flagged: string; high: string; critical: string }>(
        `SELECT COUNT(*) AS total,
           SUM(CASE WHEN is_flagged THEN 1 ELSE 0 END) AS flagged,
           SUM(CASE WHEN risk_level='high' THEN 1 ELSE 0 END) AS high,
           SUM(CASE WHEN risk_level='critical' THEN 1 ELSE 0 END) AS critical
         FROM ins_users`
      ),
      pool.query<{ cnt: string; by_type: string }>(
        `SELECT COUNT(*) AS cnt FROM ins_signals WHERE dismissed=FALSE`
      ),
      pool.query<{ cnt: string; open: string }>(
        `SELECT COUNT(*) AS cnt, SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open FROM ins_cases`
      ),
    ]);
    res.json({
      total_users: Number(users.rows[0]?.total ?? 0),
      flagged_users: Number(users.rows[0]?.flagged ?? 0),
      high_risk: Number(users.rows[0]?.high ?? 0),
      critical_risk: Number(users.rows[0]?.critical ?? 0),
      active_signals: Number(signals.rows[0]?.cnt ?? 0),
      total_cases: Number(cases.rows[0]?.cnt ?? 0),
      open_cases: Number(cases.rows[0]?.open ?? 0),
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

// GET /ins/leaderboard — top 10 risky users
router.get("/ins/leaderboard", async (_req: Request, res: Response) => {
  await insTableReady;
  try {
    const r = await pool.query(
      `SELECT u.*, COUNT(s.id) AS signal_count
       FROM ins_users u LEFT JOIN ins_signals s ON s.user_id=u.user_id AND s.dismissed=FALSE
       GROUP BY u.id ORDER BY u.risk_score DESC LIMIT 10`
    );
    res.json({ leaderboard: r.rows });
  } catch { res.status(500).json({ error: "leaderboard failed" }); }
});

export default router;
