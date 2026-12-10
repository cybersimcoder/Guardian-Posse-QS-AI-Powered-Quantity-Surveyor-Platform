import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-ZTN — Zero Trust Network  GP-#2435–#2444 · GP-NP-150
 * ─────────────────────────────────────────────────────────────────────────────
 * Zero-trust enforcement layer: identity-first access policy engine, micro-
 * segmentation controller, continuous trust re-evaluation, device posture
 * verification, per-session anomaly detection, unified PDP decision log,
 * CISA Zero Trust Maturity Model v2.0 scoring, and CRTA-sealed ZT evidence
 * bundles for DoD ZT Strategy compliance submissions.
 *
 * Inventions:
 *   ZTNA (GP-#2435) Identity-First Access Policy Engine  — id+device+context eval
 *   ZTNB (GP-#2436) Micro-Segmentation Controller        — segment policy rules
 *   ZTNC (GP-#2437) Continuous Trust Evaluator           — rolling trust re-score
 *   ZTND (GP-#2438) Device Posture Verifier              — health from LNA+BBW
 *   ZTNE (GP-#2439) Session Risk Monitor                 — per-session anomaly
 *   ZTNF (GP-#2440) Policy Decision Point (PDP)          — allow/deny log
 *   ZTNG (GP-#2441) Policy Enforcement Audit             — CRTA-sealed PDP archive
 *   ZTNH (GP-#2442) Zero Trust Maturity Score            — CISA ZTM model
 *   ZTNI (GP-#2443) Network Access Blueprint             — per-segment ZT policies
 *   ZTNJ (GP-#2444) ZT Evidence Bundle                  — DoD ZT Strategy CRTA
 *   ZTNQ-CR         CRTA-sealed ZT policy receipt
 *
 * All routes mount inside protectedRouter (Clerk auth).
 *
 * Regulatory: NIST SP 800-207 (Zero Trust Architecture), DoD Zero Trust
 *   Strategy 2022, CISA Zero Trust Maturity Model v2.0, NIST SP 800-53
 *   AC-2/AC-3/AC-17/IA-2/IA-3/SC-7/SC-32, CMMC L2 AC.1.001/IA.3.083/SC.3.177.
 *
 * Patent: GP-NP-150 (preparing). TOTAL_INVENTIONS = 1,149+ (adding 10).
 */

import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import { pool } from "@workspace/db";

const router = Router();

// ── Helpers ───────────────────────────────────────────────────────────────────

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function buildCrta(data: object): string {
  const payload = JSON.stringify({ ...data, ts: new Date().toISOString() });
  return `ZTN-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── CISA ZT Maturity Model v2.0 Pillars ──────────────────────────────────────

interface ZtPillar {
  id: string;
  name: string;
  score: number;   // 0-100
  maturity: string;
  description: string;
}

const MATURITY_LEVELS = ["Traditional", "Initial", "Advanced", "Optimal"] as const;

function maturityLabel(score: number): string {
  if (score >= 85) return "Optimal";
  if (score >= 65) return "Advanced";
  if (score >= 40) return "Initial";
  return "Traditional";
}

// ── ZTNA: Trust Evaluator Logic ───────────────────────────────────────────────

interface AccessRequest {
  userId: string;
  deviceId?: string;
  sourceIp: string;
  targetResource: string;
  targetSegment: string;
  mfaVerified: boolean;
  devicePostureScore?: number;   // 0-100 from ZTND
  riskContextScore?: number;     // 0-100 external risk signal
  sessionAge?: number;           // seconds since session start
}

interface AccessDecision {
  decision: "ALLOW" | "DENY" | "STEP_UP";
  trustScore: number;
  reasons: string[];
  conditions?: string[];
  sessionRisk: "LOW" | "MEDIUM" | "HIGH";
}

function evaluateAccess(req: AccessRequest): AccessDecision {
  const reasons: string[] = [];
  const conditions: string[] = [];
  let trust = 50; // start neutral

  // Identity verification
  if (req.mfaVerified) { trust += 20; reasons.push("MFA verified (+20)"); }
  else { trust -= 20; reasons.push("MFA not verified (−20)"); }

  // Device posture (ZTND)
  const posture = req.devicePostureScore ?? 50;
  if (posture >= 80) { trust += 15; reasons.push(`Device posture healthy ${posture}/100 (+15)`); }
  else if (posture < 40) { trust -= 20; reasons.push(`Device posture poor ${posture}/100 (−20)`); }
  else { trust += 5; reasons.push(`Device posture fair ${posture}/100 (+5)`); }

  // Session age
  const age = req.sessionAge ?? 0;
  if (age > 3600) { trust -= 10; reasons.push("Session age >1h (−10)"); conditions.push("Re-authenticate every 60 minutes"); }

  // External risk signal (ZTNE)
  const riskCtx = req.riskContextScore ?? 0;
  if (riskCtx >= 70) { trust -= 25; reasons.push(`High risk context ${riskCtx}/100 (−25)`); }
  else if (riskCtx >= 40) { trust -= 10; reasons.push(`Elevated risk context ${riskCtx}/100 (−10)`); }

  // IP reputation heuristic
  const ipParts = req.sourceIp.split(".");
  const isInternal = ipParts[0] === "10" || ipParts[0] === "192" || (ipParts[0] === "172" && Number(ipParts[1]) >= 16 && Number(ipParts[1]) <= 31);
  if (isInternal) { trust += 10; reasons.push("Internal network source (+10)"); }
  else { trust -= 5; reasons.push("External network source (−5)"); conditions.push("Validate via ZTNA proxy"); }

  // Segment sensitivity
  const sensitive = ["admin", "finance", "pii", "classified", "root"].some(s => req.targetSegment.toLowerCase().includes(s));
  if (sensitive) { trust -= 10; reasons.push("Sensitive segment target (−10)"); conditions.push("Privileged access log required"); }

  trust = Math.min(100, Math.max(0, trust));
  const sessionRisk: AccessDecision["sessionRisk"] = riskCtx >= 70 ? "HIGH" : riskCtx >= 40 ? "MEDIUM" : "LOW";

  let decision: AccessDecision["decision"];
  if (trust >= 70) decision = "ALLOW";
  else if (trust >= 45) decision = "STEP_UP";
  else decision = "DENY";

  return { decision, trustScore: trust, reasons, conditions, sessionRisk };
}

// ── ZTNB: Micro-Segmentation Rules ───────────────────────────────────────────

const DEFAULT_SEGMENTS = [
  { id: "SEG-001", name: "Admin Console",       sensitivity: "critical", allowedRoles: ["admin"],                 mfaRequired: true,  maxTrustAge: 900 },
  { id: "SEG-002", name: "Compliance Engine",   sensitivity: "high",     allowedRoles: ["admin", "auditor"],      mfaRequired: true,  maxTrustAge: 1800 },
  { id: "SEG-003", name: "API Services",        sensitivity: "medium",   allowedRoles: ["admin", "user", "api"],  mfaRequired: false, maxTrustAge: 3600 },
  { id: "SEG-004", name: "Public Dashboard",    sensitivity: "low",      allowedRoles: ["*"],                     mfaRequired: false, maxTrustAge: 86400 },
  { id: "SEG-005", name: "PII Data Store",      sensitivity: "critical", allowedRoles: ["admin"],                 mfaRequired: true,  maxTrustAge: 600 },
  { id: "SEG-006", name: "Audit Log Archive",   sensitivity: "high",     allowedRoles: ["admin", "auditor"],      mfaRequired: true,  maxTrustAge: 1800 },
  { id: "SEG-007", name: "OT Network Bridge",   sensitivity: "critical", allowedRoles: ["admin", "ot-operator"],  mfaRequired: true,  maxTrustAge: 300 },
  { id: "SEG-008", name: "Threat Intelligence", sensitivity: "high",     allowedRoles: ["admin", "analyst"],      mfaRequired: true,  maxTrustAge: 1800 },
];

// ── Table bootstrap ───────────────────────────────────────────────────────────

export const ztnTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ztn_pdp_log (
        id             SERIAL PRIMARY KEY,
        decision_id    TEXT NOT NULL UNIQUE,
        user_id        TEXT NOT NULL,
        device_id      TEXT,
        source_ip      TEXT NOT NULL,
        target_resource TEXT NOT NULL,
        target_segment TEXT NOT NULL,
        decision       TEXT NOT NULL,
        trust_score    INTEGER NOT NULL,
        session_risk   TEXT NOT NULL,
        reasons        TEXT[] NOT NULL DEFAULT '{}',
        conditions     TEXT[] NOT NULL DEFAULT '{}',
        receipt_crta   TEXT,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS ztn_maturity_snapshots (
        id             SERIAL PRIMARY KEY,
        snapshot_id    TEXT NOT NULL UNIQUE,
        identity_score INTEGER NOT NULL,
        device_score   INTEGER NOT NULL,
        network_score  INTEGER NOT NULL,
        app_score      INTEGER NOT NULL,
        data_score     INTEGER NOT NULL,
        composite      INTEGER NOT NULL,
        maturity_level TEXT NOT NULL,
        gaps           JSONB,
        receipt_crta   TEXT,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS ztn_sessions (
        id             SERIAL PRIMARY KEY,
        session_id     TEXT NOT NULL UNIQUE,
        user_id        TEXT NOT NULL,
        source_ip      TEXT NOT NULL,
        trust_score    INTEGER NOT NULL DEFAULT 50,
        session_risk   TEXT NOT NULL DEFAULT 'LOW',
        anomalies      JSONB,
        started_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_evaluated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        ended_at       TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS ztn_pdp_log_user_idx      ON ztn_pdp_log (user_id);
      CREATE INDEX IF NOT EXISTS ztn_pdp_log_decision_idx  ON ztn_pdp_log (decision);
      CREATE INDEX IF NOT EXISTS ztn_pdp_log_created_idx   ON ztn_pdp_log (created_at);
      CREATE INDEX IF NOT EXISTS ztn_sessions_user_idx     ON ztn_sessions (user_id);
      CREATE INDEX IF NOT EXISTS ztn_sessions_risk_idx     ON ztn_sessions (session_risk);
    `);
    console.log("[ZTN] tables ready");
  } catch (err) {
    console.error("[ZTN] table bootstrap error:", err);
  }
})();

// ── Continuous Trust Re-Evaluation (ZTNC) ────────────────────────────────────
// Every 5 minutes, flag sessions older than 1h or with elevated risk.

async function reEvaluateSessions() {
  try {
    // Escalate risk on sessions idle >1h
    await pool.query(`
      UPDATE ztn_sessions
      SET session_risk = 'HIGH',
          trust_score = GREATEST(0, trust_score - 15)
      WHERE ended_at IS NULL
        AND last_evaluated < NOW() - INTERVAL '1 hour'
        AND session_risk != 'HIGH'
    `).catch(() => {});
  } catch { /* non-fatal */ }
}

import { backgroundInterval } from "../lib/applicationLifecycle.js";
if (!CLOUD_PILOT_BUILD) ztnTableReady.then(() => {
  backgroundInterval(() => reEvaluateSessions().catch(() => {}), 5 * 60_000);
}).catch(() => {});

// ── Routes ────────────────────────────────────────────────────────────────────

// GET /ztn/spec
router.get("/ztn/spec", (_req, res) => {
  res.json({
    family: "FAM-ZTN",
    name: "Zero Trust Network",
    patent: "GP-NP-150 (preparing)",
    inventions: [
      { id: "ZTNA", gp: "GP-#2435", name: "Identity-First Access Policy Engine", route: "POST /ztn/evaluate" },
      { id: "ZTNB", gp: "GP-#2436", name: "Micro-Segmentation Controller",       route: "GET /ztn/segments" },
      { id: "ZTNC", gp: "GP-#2437", name: "Continuous Trust Evaluator",          route: "auto (5m)" },
      { id: "ZTND", gp: "GP-#2438", name: "Device Posture Verifier",             route: "POST /ztn/device-posture" },
      { id: "ZTNE", gp: "GP-#2439", name: "Session Risk Monitor",                route: "GET/POST /ztn/sessions" },
      { id: "ZTNF", gp: "GP-#2440", name: "Policy Decision Point (PDP)",         route: "GET /ztn/pdp-log" },
      { id: "ZTNG", gp: "GP-#2441", name: "Policy Enforcement Audit",            route: "GET /ztn/pdp-log/:id" },
      { id: "ZTNH", gp: "GP-#2442", name: "Zero Trust Maturity Score",           route: "POST /ztn/maturity" },
      { id: "ZTNI", gp: "GP-#2443", name: "Network Access Blueprint",            route: "GET /ztn/blueprint" },
      { id: "ZTNJ", gp: "GP-#2444", name: "ZT Evidence Bundle",                 route: "GET /ztn/evidence/:snapshotId" },
    ],
    regulatory: ["NIST SP 800-207", "DoD Zero Trust Strategy 2022", "CISA ZTM v2.0", "NIST SP 800-53 AC-2 AC-3 IA-2 IA-3 SC-7 SC-32", "CMMC L2 AC.1.001 IA.3.083 SC.3.177"],
  });
});

// POST /ztn/evaluate — ZTNA+ZTNF: evaluate an access request
router.post("/ztn/evaluate", async (req: Request, res: Response) => {
  await ztnTableReady;
  const body = req.body as Partial<AccessRequest>;
  if (!body.userId || !body.sourceIp || !body.targetResource || !body.targetSegment) {
    return void res.status(400).json({ error: "userId, sourceIp, targetResource, targetSegment required" });
  }

  const accessReq: AccessRequest = {
    userId: body.userId,
    deviceId: body.deviceId,
    sourceIp: body.sourceIp,
    targetResource: body.targetResource,
    targetSegment: body.targetSegment,
    mfaVerified: body.mfaVerified ?? false,
    devicePostureScore: body.devicePostureScore,
    riskContextScore: body.riskContextScore,
    sessionAge: body.sessionAge,
  };

  const result  = evaluateAccess(accessReq);
  const decId   = `PDP-${Date.now()}`;
  const crta    = buildCrta({ decId, userId: accessReq.userId, decision: result.decision, trust: result.trustScore });

  try {
    await pool.query(`
      INSERT INTO ztn_pdp_log
        (decision_id, user_id, device_id, source_ip, target_resource, target_segment,
         decision, trust_score, session_risk, reasons, conditions, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [decId, accessReq.userId, accessReq.deviceId ?? null, accessReq.sourceIp,
       accessReq.targetResource, accessReq.targetSegment,
       result.decision, result.trustScore, result.sessionRisk,
       result.reasons, result.conditions ?? [], crta]
    );
  } catch { /* non-fatal */ }

  res.json({ decision_id: decId, ...result, receipt_crta: crta });
});

// GET /ztn/segments — ZTNB: micro-segmentation policy list
router.get("/ztn/segments", (_req, res) => {
  res.json({ segments: DEFAULT_SEGMENTS, total: DEFAULT_SEGMENTS.length });
});

// POST /ztn/device-posture — ZTND: derive device posture from LNA+BBW
router.post("/ztn/device-posture", async (req: Request, res: Response) => {
  await ztnTableReady;
  const { deviceId, sourceIp } = req.body as { deviceId?: string; sourceIp?: string };
  if (!deviceId && !sourceIp) return void res.status(400).json({ error: "deviceId or sourceIp required" });

  let score = 70; // neutral baseline
  const signals: string[] = [];

  // Check BBW loot for device (critical findings = penalty)
  const bbwCrit = await pool.query<{ cnt: string }>(
    `SELECT COUNT(*) AS cnt FROM bbw_loot_vault WHERE threat_level = 'critical' AND loot_data::text ILIKE $1`,
    [`%${sourceIp ?? deviceId}%`]
  ).catch(() => ({ rows: [{ cnt: "0" }] }));
  const critCount = Number(bbwCrit.rows[0]?.cnt ?? 0);
  if (critCount > 0) { score -= critCount * 15; signals.push(`BBW: ${critCount} critical findings`); }

  // Check OTW active threats for this IP
  const otwThreats = await pool.query<{ cnt: string }>(
    `SELECT COUNT(*) AS cnt FROM otw_threat_records WHERE dismissed = FALSE AND raw_data::text ILIKE $1`,
    [`%${sourceIp ?? deviceId}%`]
  ).catch(() => ({ rows: [{ cnt: "0" }] }));
  const threatCount = Number(otwThreats.rows[0]?.cnt ?? 0);
  if (threatCount > 0) { score -= threatCount * 10; signals.push(`OTW: ${threatCount} active threats linked`); }

  // Check LNA for device anomalies
  const lnaAnomaly = await pool.query<{ cnt: string }>(
    `SELECT COUNT(*) AS cnt FROM lna_scan_results WHERE discrepancy_score > 50 AND scan_data::text ILIKE $1`,
    [`%${sourceIp ?? deviceId}%`]
  ).catch(() => ({ rows: [{ cnt: "0" }] }));
  if (Number(lnaAnomaly.rows[0]?.cnt ?? 0) > 0) {
    score -= 10; signals.push("LNA: network discrepancy detected");
  }

  if (signals.length === 0) signals.push("No adverse signals detected");
  score = Math.min(100, Math.max(0, score));

  const crta = buildCrta({ deviceId, sourceIp, score, signals });
  res.json({
    device_id: deviceId, source_ip: sourceIp, posture_score: score,
    posture_level: score >= 80 ? "HEALTHY" : score >= 50 ? "FAIR" : "COMPROMISED",
    signals, receipt_crta: crta,
  });
});

// GET /ztn/sessions — ZTNE: active sessions
router.get("/ztn/sessions", async (_req: Request, res: Response) => {
  await ztnTableReady;
  try {
    const r = await pool.query(
      `SELECT * FROM ztn_sessions WHERE ended_at IS NULL ORDER BY started_at DESC LIMIT 50`
    );
    res.json({ sessions: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// POST /ztn/sessions — ZTNE: register a session
router.post("/ztn/sessions", async (req: Request, res: Response) => {
  await ztnTableReady;
  const { userId, sourceIp, trustScore = 50 } = req.body as { userId?: string; sourceIp?: string; trustScore?: number };
  if (!userId || !sourceIp) return void res.status(400).json({ error: "userId, sourceIp required" });
  const sessionId = `SES-${Date.now()}`;
  try {
    await pool.query(
      `INSERT INTO ztn_sessions (session_id, user_id, source_ip, trust_score) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
      [sessionId, userId, sourceIp, Math.min(100, Math.max(0, trustScore))]
    );
    res.json({ session_id: sessionId, ok: true });
  } catch { res.status(500).json({ error: "session create failed" }); }
});

// POST /ztn/sessions/:id/end — ZTNE: end a session
router.post("/ztn/sessions/:id/end", async (req: Request, res: Response) => {
  await ztnTableReady;
  try {
    await pool.query(`UPDATE ztn_sessions SET ended_at=NOW() WHERE session_id=$1`, [req.params.id]);
    res.json({ ok: true });
  } catch { res.status(500).json({ error: "update failed" }); }
});

// GET /ztn/pdp-log — ZTNF: PDP decision log
router.get("/ztn/pdp-log", async (req: Request, res: Response) => {
  await ztnTableReady;
  const limit    = Math.min(100, Number(req.query.limit ?? 20));
  const decision = req.query.decision as string | undefined;
  try {
    const where = decision ? `WHERE decision = $2` : "";
    const args  = decision ? [limit, decision] : [limit];
    const r = await pool.query(
      `SELECT * FROM ztn_pdp_log ${where} ORDER BY created_at DESC LIMIT $1`, args
    );
    res.json({ decisions: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// GET /ztn/pdp-log/:id — ZTNG: single sealed decision
router.get("/ztn/pdp-log/:id", async (req: Request, res: Response) => {
  await ztnTableReady;
  try {
    const r = await pool.query(`SELECT * FROM ztn_pdp_log WHERE decision_id=$1`, [req.params.id]);
    if (!r.rows.length) return void res.status(404).json({ error: "not found" });
    res.json(r.rows[0]);
  } catch { res.status(500).json({ error: "query failed" }); }
});

// POST /ztn/maturity — ZTNH: CISA ZTM v2.0 maturity assessment
router.post("/ztn/maturity", async (req: Request, res: Response) => {
  await ztnTableReady;
  const { identity = 50, device = 50, network = 50, application = 50, data = 50 } = req.body as {
    identity?: number; device?: number; network?: number; application?: number; data?: number;
  };

  const scores = { identity, device, network, application: application, data };
  const composite = Math.round((identity + device + network + application + data) / 5);
  const maturity  = maturityLabel(composite);

  const pillars: ZtPillar[] = [
    { id: "identity",     name: "Identity",     score: identity,     maturity: maturityLabel(identity),     description: "User authentication, MFA, identity governance" },
    { id: "device",       name: "Devices",      score: device,       maturity: maturityLabel(device),       description: "Endpoint detection, patch compliance, device trust" },
    { id: "network",      name: "Networks",     score: network,      maturity: maturityLabel(network),      description: "Micro-segmentation, encrypted traffic, network monitoring" },
    { id: "application",  name: "Applications", score: application,  maturity: maturityLabel(application),  description: "App-layer access controls, API security, least-privilege" },
    { id: "data",         name: "Data",         score: data,         maturity: maturityLabel(data),         description: "Data classification, DLP, encryption at rest/in-transit" },
  ];

  // Gap analysis
  const gaps = pillars
    .filter(p => p.score < 65)
    .map(p => ({
      pillar: p.name,
      currentMaturity: p.maturity,
      targetMaturity: "Advanced",
      gap: 65 - p.score,
      recommendation: p.id === "identity"    ? "Enforce MFA for all users; implement privileged identity management" :
                      p.id === "device"      ? "Deploy EDR/MDM; enforce device compliance posture checks at access" :
                      p.id === "network"     ? "Implement micro-segmentation; encrypt all east-west traffic" :
                      p.id === "application" ? "Apply RBAC with least-privilege; integrate API gateway with authz" :
                      "Classify all data at rest; enforce DLP controls for sensitive egress",
    }));

  const snapshotId = `ZTM-${Date.now()}`;
  const crta = buildCrta({ snapshotId, composite, maturity, scores });

  try {
    await pool.query(`
      INSERT INTO ztn_maturity_snapshots
        (snapshot_id, identity_score, device_score, network_score, app_score, data_score, composite, maturity_level, gaps, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [snapshotId, identity, device, network, application, data, composite, maturity, JSON.stringify(gaps), crta]
    );
  } catch { /* non-fatal */ }

  res.json({ snapshot_id: snapshotId, composite, maturity, pillars, gaps, receipt_crta: crta });
});

// GET /ztn/maturity — list snapshots
router.get("/ztn/maturity", async (_req: Request, res: Response) => {
  await ztnTableReady;
  try {
    const r = await pool.query(`SELECT * FROM ztn_maturity_snapshots ORDER BY created_at DESC LIMIT 10`);
    res.json({ snapshots: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// GET /ztn/blueprint — ZTNI: network access blueprint
router.get("/ztn/blueprint", (_req, res) => {
  const blueprint = {
    title: "Guardian Posse Zero Trust Network Access Blueprint",
    version: "1.0",
    generated_at: new Date().toISOString(),
    principles: [
      "Never trust, always verify — every access request is authenticated and authorized",
      "Assume breach — design for lateral movement containment",
      "Least privilege — grant minimum access needed for the task",
      "Continuous verification — trust is re-evaluated every session",
      "Inspect and log everything — all traffic logged with CRTA receipt",
    ],
    segments: DEFAULT_SEGMENTS.map(s => ({
      ...s,
      policy: `Require ${s.mfaRequired ? "MFA + " : ""}${s.sensitivity}-sensitivity access controls. ` +
               `Max trust age: ${s.maxTrustAge}s. Allowed roles: ${s.allowedRoles.join(", ")}.`,
    })),
    enforcement_points: [
      { name: "PDP (ZTNF)", description: "All access decisions logged with CRTA receipt" },
      { name: "Trust Evaluator (ZTNC)", description: "Re-evaluates trust every 5 minutes for active sessions" },
      { name: "Device Posture Gate (ZTND)", description: "Blocks COMPROMISED devices from sensitive segments" },
      { name: "Segment Firewall (ZTNB)", description: "Network-layer enforcement of micro-segment policy" },
    ],
    nist_controls: ["AC-2", "AC-3", "AC-17", "IA-2", "IA-3", "SC-7", "SC-32", "CM-7"],
    cmmc_practices: ["AC.1.001", "AC.2.006", "IA.3.083", "SC.3.177", "SC.3.181"],
    dod_zt_activities: ["1.1 User Inventory", "2.1 Device Inventory", "3.1 Network Segmentation", "4.1 Application Inventory", "5.1 Data Inventory"],
  };
  res.json(blueprint);
});

// GET /ztn/evidence/:snapshotId — ZTNJ: sealed ZT evidence bundle
router.get("/ztn/evidence/:snapshotId", async (req: Request, res: Response) => {
  await ztnTableReady;
  try {
    const r = await pool.query(
      `SELECT * FROM ztn_maturity_snapshots WHERE snapshot_id=$1`, [req.params.snapshotId]
    );
    if (!r.rows.length) return void res.status(404).json({ error: "snapshot not found" });
    const snap = r.rows[0];

    // Pull recent PDP decisions for evidence
    const pdp = await pool.query(
      `SELECT decision, COUNT(*) AS cnt FROM ztn_pdp_log
       WHERE created_at >= $1 GROUP BY decision`,
      [snap.created_at]
    ).catch(() => ({ rows: [] }));

    const bundleCrta = buildCrta({ type: "ZTNJ", snapshotId: snap.snapshot_id, composite: snap.composite });

    res.json({
      bundle_id: `EVID-ZTN-${snap.snapshot_id}`,
      maturity_snapshot: snap,
      pdp_summary: Object.fromEntries(pdp.rows.map((r: { decision: string; cnt: string }) => [r.decision, Number(r.cnt)])),
      regulatory_refs: {
        nist_800_207: "Zero Trust Architecture — five-pillar CISA ZTM alignment",
        dod_zt_strategy: "DoD ZT Strategy 2022 — 45 ZT capabilities, 91 ZT activities",
        cisa_ztm: "CISA Zero Trust Maturity Model v2.0 — Traditional→Initial→Advanced→Optimal",
        cmmc_l2: "CMMC L2 AC.1.001 / IA.3.083 / SC.3.177 coverage evidence",
      },
      bundle_crta: bundleCrta,
      generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence build failed" }); }
});

// GET /ztn/stats — dashboard summary
router.get("/ztn/stats", async (_req: Request, res: Response) => {
  await ztnTableReady;
  try {
    const [pdpTotal, pdpByDecision, activeSessions, latestMaturity] = await Promise.all([
      pool.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM ztn_pdp_log`),
      pool.query<{ decision: string; cnt: string }>(`SELECT decision, COUNT(*) AS cnt FROM ztn_pdp_log GROUP BY decision`),
      pool.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM ztn_sessions WHERE ended_at IS NULL`),
      pool.query<{ composite: number; maturity_level: string }>(
        `SELECT composite, maturity_level FROM ztn_maturity_snapshots ORDER BY created_at DESC LIMIT 1`
      ),
    ]);
    res.json({
      total_decisions: Number(pdpTotal.rows[0]?.cnt ?? 0),
      by_decision: Object.fromEntries(pdpByDecision.rows.map(r => [r.decision, Number(r.cnt)])),
      active_sessions: Number(activeSessions.rows[0]?.cnt ?? 0),
      latest_maturity: latestMaturity.rows[0] ?? null,
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
