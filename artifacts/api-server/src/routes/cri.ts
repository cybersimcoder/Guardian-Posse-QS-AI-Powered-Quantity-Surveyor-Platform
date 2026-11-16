import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-CRI — Cyber Risk Intelligence  GP-#2505–#2514 · GP-NP-157
 * ─────────────────────────────────────────────────────────────────────────────
 * Quantified cyber risk register with FAIR-lite scoring, risk treatment tracking,
 * threat likelihood x impact matrix, residual risk calculator, risk appetite
 * framework, risk acceptance workflow, heat map generator, board-ready risk
 * executive brief, integration with VPR/TAI/CSC signals, CRTA-sealed evidence.
 *
 * Inventions:
 *   CRIA (GP-#2505) Risk Register Engine           — asset-tied risk records
 *   CRIB (GP-#2506) FAIR-Lite Quantification       — Lef×Mag = ALE; 0–100 score
 *   CRIC (GP-#2507) Threat Likelihood × Impact Matrix — 5×5 matrix heatmap
 *   CRID (GP-#2508) Residual Risk Calculator       — ALE after controls applied
 *   CRIE (GP-#2509) Risk Appetite Framework        — org thresholds + zone mapping
 *   CRIF (GP-#2510) Risk Acceptance Workflow       — approve/reject with expiry
 *   CRIG (GP-#2511) Risk Treatment Tracker         — mitigate/transfer/avoid/accept lifecycle
 *   CRIH (GP-#2512) Aggregated Risk Heat Map       — JSON heat map 5×5 grid
 *   CRII (GP-#2513) Board-Ready Risk Executive Brief — CRTA-sealed exec summary
 *   CRIJ (GP-#2514) Evidence Bundle                — CRTA-sealed risk posture snapshot
 *   CRIQ-CR         CRTA-sealed cyber risk receipt
 *
 * Regulatory: NIST SP 800-39 (Risk Management), NIST SP 800-53 RA-2/RA-3/RA-5,
 *   CMMC L2 RA.2.141/RA.2.142, ISO 27005, CISA CPG 2.B, FedRAMP RA-3.
 *
 * Patent: GP-NP-157 (preparing). TOTAL_INVENTIONS = 1,219+ (adding 10).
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
  return `CRI-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── CRIB: FAIR-lite scoring ────────────────────────────────────────────────────
// Annual Loss Expectancy = Loss Event Frequency × Loss Magnitude
// Score 0–100 = normalized ALE

function calcAle(lef: number, mag: number): number {
  return Math.round(lef * mag);
}
function aleToScore(ale: number): number {
  // Normalize: >10M = 100, linear scale below
  return Math.min(100, Math.round(ale / 100_000));
}

// ── CRIE: Risk appetite thresholds ────────────────────────────────────────────
const RISK_APPETITE = {
  low_threshold:    20,   // score ≤ 20: acceptable (green)
  medium_threshold: 50,   // score 21–50: elevated (amber)
  high_threshold:   75,   // score 51–75: high (orange)
                          // score > 75: critical (red)
};

function riskZone(score: number): string {
  if (score <= RISK_APPETITE.low_threshold)    return "acceptable";
  if (score <= RISK_APPETITE.medium_threshold) return "elevated";
  if (score <= RISK_APPETITE.high_threshold)   return "high";
  return "critical";
}

// ── Table bootstrap ───────────────────────────────────────────────────────────
export const criTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS cri_risks (
        id              SERIAL PRIMARY KEY,
        risk_id         TEXT NOT NULL UNIQUE,
        asset_name      TEXT NOT NULL,
        asset_type      TEXT NOT NULL DEFAULT 'system',  -- system | data | process | vendor
        threat          TEXT NOT NULL,
        vulnerability   TEXT NOT NULL,
        likelihood      INTEGER NOT NULL CHECK (likelihood BETWEEN 1 AND 5),
        impact          INTEGER NOT NULL CHECK (impact BETWEEN 1 AND 5),
        lef             NUMERIC(10,4) NOT NULL DEFAULT 1,  -- Loss Event Frequency (annual)
        mag             NUMERIC(15,2) NOT NULL DEFAULT 0,  -- Loss Magnitude ($)
        ale             NUMERIC(15,2),
        risk_score      INTEGER NOT NULL DEFAULT 0,
        residual_score  INTEGER,
        zone            TEXT NOT NULL DEFAULT 'elevated',
        treatment       TEXT NOT NULL DEFAULT 'mitigate',  -- mitigate|transfer|avoid|accept
        treatment_status TEXT NOT NULL DEFAULT 'open',     -- open|in_progress|closed
        owner           TEXT,
        control_refs    TEXT[] DEFAULT '{}',
        accepted        BOOLEAN NOT NULL DEFAULT FALSE,
        accepted_by     TEXT,
        accepted_until  TIMESTAMPTZ,
        nist_refs       TEXT[] DEFAULT '{}',
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS cri_treatments (
        id           SERIAL PRIMARY KEY,
        treatment_id TEXT NOT NULL UNIQUE,
        risk_id      TEXT NOT NULL,
        action       TEXT NOT NULL,
        treatment    TEXT NOT NULL,  -- mitigate|transfer|avoid|accept
        status       TEXT NOT NULL DEFAULT 'open',
        owner        TEXT,
        target_date  DATE,
        cost_est     NUMERIC(12,2),
        receipt_crta TEXT,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS cri_acceptances (
        id             SERIAL PRIMARY KEY,
        acceptance_id  TEXT NOT NULL UNIQUE,
        risk_id        TEXT NOT NULL,
        accepted_by    TEXT NOT NULL,
        reason         TEXT,
        valid_until    DATE NOT NULL,
        receipt_crta   TEXT,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS cri_risks_score_idx    ON cri_risks (risk_score DESC);
      CREATE INDEX IF NOT EXISTS cri_risks_zone_idx     ON cri_risks (zone);
      CREATE INDEX IF NOT EXISTS cri_risks_asset_idx    ON cri_risks (asset_name);
      CREATE INDEX IF NOT EXISTS cri_treatments_risk_idx ON cri_treatments (risk_id);
    `);
    console.log("[CRI] tables ready");
  } catch (err) {
    console.error("[CRI] table bootstrap error:", err);
  }
})();

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/cri/spec", (_req, res) => {
  res.json({
    family: "FAM-CRI", name: "Cyber Risk Intelligence", patent: "GP-NP-157 (preparing)",
    inventions: [
      { id: "CRIA", gp: "GP-#2505", name: "Risk Register Engine",            route: "POST/GET /cri/risks" },
      { id: "CRIB", gp: "GP-#2506", name: "FAIR-Lite Quantification",        route: "POST /cri/quantify" },
      { id: "CRIC", gp: "GP-#2507", name: "Threat Likelihood×Impact Matrix", route: "GET /cri/matrix" },
      { id: "CRID", gp: "GP-#2508", name: "Residual Risk Calculator",        route: "POST /cri/residual" },
      { id: "CRIE", gp: "GP-#2509", name: "Risk Appetite Framework",         route: "GET /cri/appetite" },
      { id: "CRIF", gp: "GP-#2510", name: "Risk Acceptance Workflow",        route: "POST /cri/accept" },
      { id: "CRIG", gp: "GP-#2511", name: "Risk Treatment Tracker",         route: "GET/POST /cri/treatments" },
      { id: "CRIH", gp: "GP-#2512", name: "Aggregated Risk Heat Map",        route: "GET /cri/heatmap" },
      { id: "CRII", gp: "GP-#2513", name: "Board-Ready Risk Executive Brief",route: "GET /cri/brief" },
      { id: "CRIJ", gp: "GP-#2514", name: "Evidence Bundle",                 route: "GET /cri/evidence" },
    ],
    regulatory: ["NIST SP 800-39", "NIST SP 800-53 RA-2/RA-3", "CMMC RA.2.141", "ISO 27005", "FedRAMP RA-3"],
  });
});

// CRIA: risk register
router.post("/cri/risks", async (req: Request, res: Response) => {
  await criTableReady;
  const {
    asset_name, asset_type = "system", threat, vulnerability,
    likelihood, impact, lef = 1, mag = 0,
    owner, control_refs = [], nist_refs = [], treatment = "mitigate",
  } = req.body as {
    asset_name?: string; asset_type?: string; threat?: string; vulnerability?: string;
    likelihood?: number; impact?: number; lef?: number; mag?: number;
    owner?: string; control_refs?: string[]; nist_refs?: string[]; treatment?: string;
  };

  if (!asset_name || !threat || !vulnerability || !likelihood || !impact) {
    return void res.status(400).json({ error: "asset_name, threat, vulnerability, likelihood (1-5), impact (1-5) required" });
  }
  if (likelihood < 1 || likelihood > 5 || impact < 1 || impact > 5) {
    return void res.status(400).json({ error: "likelihood and impact must be 1–5" });
  }

  const ale   = calcAle(Number(lef), Number(mag));
  const score = Math.max(likelihood * impact * 4, aleToScore(ale));
  const zone  = riskZone(score);

  const riskId = `RISK-${Date.now()}`;
  const crta   = buildCrta({ riskId, assetName: asset_name, score });

  try {
    await pool.query(`
      INSERT INTO cri_risks (risk_id, asset_name, asset_type, threat, vulnerability,
        likelihood, impact, lef, mag, ale, risk_score, zone, treatment, owner, control_refs, nist_refs, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [riskId, asset_name, asset_type, threat, vulnerability,
       likelihood, impact, lef, mag, ale, score, zone, treatment, owner ?? null,
       control_refs, nist_refs, crta]
    );
    res.json({ risk_id: riskId, risk_score: score, ale, zone, receipt_crta: crta });
  } catch { res.status(500).json({ error: "risk insert failed" }); }
});

router.get("/cri/risks", async (req: Request, res: Response) => {
  await criTableReady;
  const zone   = req.query.zone as string | undefined;
  const limit  = Math.min(100, Number(req.query.limit ?? 30));
  const sort   = req.query.sort === "ale" ? "ale DESC" : "risk_score DESC";
  try {
    const r = await pool.query(
      `SELECT * FROM cri_risks ${zone ? "WHERE zone=$1 " : ""} ORDER BY ${sort} LIMIT ${zone ? "$2" : "$1"}`,
      zone ? [zone, limit] : [limit]
    );
    res.json({ risks: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

router.patch("/cri/risks/:id", async (req: Request, res: Response) => {
  await criTableReady;
  const { treatment, treatment_status, owner, control_refs } = req.body as {
    treatment?: string; treatment_status?: string; owner?: string; control_refs?: string[];
  };
  try {
    const parts: string[] = [];
    const vals: unknown[] = [];
    if (treatment)        { vals.push(treatment);        parts.push(`treatment=$${vals.length}`); }
    if (treatment_status) { vals.push(treatment_status); parts.push(`treatment_status=$${vals.length}`); }
    if (owner)            { vals.push(owner);            parts.push(`owner=$${vals.length}`); }
    if (control_refs)     { vals.push(control_refs);     parts.push(`control_refs=$${vals.length}`); }
    parts.push("updated_at=NOW()");
    vals.push(req.params.id);
    await pool.query(`UPDATE cri_risks SET ${parts.join(",")} WHERE risk_id=$${vals.length}`, vals);
    res.json({ ok: true, risk_id: req.params.id });
  } catch { res.status(500).json({ error: "update failed" }); }
});

// CRIB: FAIR-lite quantification tool (no db write)
router.post("/cri/quantify", (req: Request, res: Response) => {
  const { lef, mag, likelihood, impact } = req.body as {
    lef?: number; mag?: number; likelihood?: number; impact?: number;
  };
  if (!lef || !mag) return void res.status(400).json({ error: "lef (annual frequency) and mag (loss $) required" });
  const ale   = calcAle(Number(lef), Number(mag));
  const score = Math.max(Number(likelihood ?? 1) * Number(impact ?? 1) * 4, aleToScore(ale));
  const zone  = riskZone(score);
  res.json({
    ale, ale_formatted: `$${ale.toLocaleString()}`, risk_score: score, zone,
    fair_components: { lef, mag, ale, score },
    interpretation: zone === "critical" ? "Immediate action required"
      : zone === "high" ? "Prioritize remediation"
      : zone === "elevated" ? "Monitor and plan controls"
      : "Within risk appetite",
  });
});

// CRIC: 5×5 threat matrix
router.get("/cri/matrix", async (_req: Request, res: Response) => {
  await criTableReady;
  try {
    const r = await pool.query<{ likelihood: number; impact: number; cnt: string }>(
      `SELECT likelihood, impact, COUNT(*) AS cnt FROM cri_risks GROUP BY likelihood, impact`
    );
    const grid: number[][] = Array.from({ length: 5 }, () => Array(5).fill(0));
    for (const row of r.rows) {
      grid[row.likelihood - 1][row.impact - 1] = Number(row.cnt);
    }
    res.json({
      matrix: grid,
      axes: { x: "Impact (1=Low → 5=Critical)", y: "Likelihood (1=Rare → 5=Almost Certain)" },
      zones: {
        green:  "likelihood×impact ≤ 4 (acceptable)",
        amber:  "likelihood×impact 5–10 (elevated)",
        orange: "likelihood×impact 11–15 (high)",
        red:    "likelihood×impact ≥ 16 (critical)",
      },
    });
  } catch { res.status(500).json({ error: "matrix failed" }); }
});

// CRID: residual risk after controls
router.post("/cri/residual", (req: Request, res: Response) => {
  const { risk_score, control_effectiveness } = req.body as { risk_score?: number; control_effectiveness?: number };
  if (risk_score === undefined || control_effectiveness === undefined) {
    return void res.status(400).json({ error: "risk_score (0-100) and control_effectiveness (0-1) required" });
  }
  const effectiveness = Math.min(1, Math.max(0, Number(control_effectiveness)));
  const residual = Math.round(Number(risk_score) * (1 - effectiveness));
  const zone = riskZone(residual);
  res.json({ inherent_score: risk_score, control_effectiveness, residual_score: residual, residual_zone: zone });
});

// CRIE: risk appetite
router.get("/cri/appetite", (_req, res) => {
  res.json({
    appetite: RISK_APPETITE,
    zones: [
      { zone: "acceptable", max_score: 20,  color: "green",  action: "Accept / monitor" },
      { zone: "elevated",   max_score: 50,  color: "amber",  action: "Plan controls within 90 days" },
      { zone: "high",       max_score: 75,  color: "orange", action: "Remediate within 30 days" },
      { zone: "critical",   max_score: 100, color: "red",    action: "Immediate escalation + emergency controls" },
    ],
    regulatory_refs: ["NIST SP 800-39 §3.2", "ISO 27005 §8.3", "CISA CPG 2.B"],
  });
});

// CRIF: risk acceptance
router.post("/cri/accept", async (req: Request, res: Response) => {
  await criTableReady;
  const { risk_id, accepted_by, reason, valid_days = 180 } = req.body as {
    risk_id?: string; accepted_by?: string; reason?: string; valid_days?: number;
  };
  if (!risk_id || !accepted_by) return void res.status(400).json({ error: "risk_id and accepted_by required" });

  const accId = `ACC-${Date.now()}`;
  const validUntil = new Date(Date.now() + Number(valid_days) * 86_400_000);
  const crta = buildCrta({ accId, riskId: risk_id, acceptedBy: accepted_by });

  try {
    await pool.query(`
      INSERT INTO cri_acceptances (acceptance_id, risk_id, accepted_by, reason, valid_until, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6)`,
      [accId, risk_id, accepted_by, reason ?? null, validUntil.toISOString().split("T")[0], crta]
    );
    await pool.query(
      `UPDATE cri_risks SET accepted=TRUE, accepted_by=$1, accepted_until=$2, treatment='accept', treatment_status='closed', updated_at=NOW() WHERE risk_id=$3`,
      [accepted_by, validUntil.toISOString(), risk_id]
    );
    res.json({ acceptance_id: accId, risk_id, valid_until: validUntil.toISOString(), receipt_crta: crta });
  } catch { res.status(500).json({ error: "acceptance failed" }); }
});

// CRIG: treatment tracker
router.post("/cri/treatments", async (req: Request, res: Response) => {
  await criTableReady;
  const { risk_id, action, treatment = "mitigate", owner, target_date, cost_est } = req.body as {
    risk_id?: string; action?: string; treatment?: string; owner?: string; target_date?: string; cost_est?: number;
  };
  if (!risk_id || !action) return void res.status(400).json({ error: "risk_id and action required" });

  const tid  = `TRT-${Date.now()}`;
  const crta = buildCrta({ tid, riskId: risk_id, action, treatment });
  try {
    await pool.query(`
      INSERT INTO cri_treatments (treatment_id, risk_id, action, treatment, owner, target_date, cost_est, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [tid, risk_id, action, treatment, owner ?? null, target_date ?? null, cost_est ?? null, crta]
    );
    await pool.query(
      `UPDATE cri_risks SET treatment=$1, treatment_status='in_progress', updated_at=NOW() WHERE risk_id=$2`,
      [treatment, risk_id]
    ).catch(() => {});
    res.json({ treatment_id: tid, risk_id, receipt_crta: crta });
  } catch { res.status(500).json({ error: "treatment insert failed" }); }
});

router.get("/cri/treatments", async (req: Request, res: Response) => {
  await criTableReady;
  const riskId = req.query.risk_id as string | undefined;
  const limit  = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(
      `SELECT t.*, r.asset_name, r.zone FROM cri_treatments t LEFT JOIN cri_risks r ON r.risk_id=t.risk_id ${riskId ? "WHERE t.risk_id=$1 " : ""} ORDER BY t.created_at DESC LIMIT ${riskId ? "$2" : "$1"}`,
      riskId ? [riskId, limit] : [limit]
    );
    res.json({ treatments: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// CRIH: heat map data
router.get("/cri/heatmap", async (_req: Request, res: Response) => {
  await criTableReady;
  try {
    const r = await pool.query<{ zone: string; cnt: string; avg_score: string }>(
      `SELECT zone, COUNT(*) AS cnt, AVG(risk_score) AS avg_score FROM cri_risks GROUP BY zone`
    );
    const summary = Object.fromEntries(r.rows.map(row => [
      row.zone, { count: Number(row.cnt), avg_score: Math.round(Number(row.avg_score)) }
    ]));
    const matrix = await pool.query<{ likelihood: number; impact: number; cnt: string; avg_score: string }>(
      `SELECT likelihood, impact, COUNT(*) AS cnt, AVG(risk_score) AS avg_score FROM cri_risks GROUP BY likelihood, impact ORDER BY likelihood, impact`
    );
    const cells = matrix.rows.map(row => ({
      row: row.likelihood, col: row.impact,
      count: Number(row.cnt), avg_score: Math.round(Number(row.avg_score)),
      zone: riskZone(row.likelihood * row.impact * 4),
    }));
    res.json({ by_zone: summary, heatmap_cells: cells, appetite: RISK_APPETITE });
  } catch { res.status(500).json({ error: "heatmap failed" }); }
});

// CRII: exec brief
router.get("/cri/brief", async (_req: Request, res: Response) => {
  await criTableReady;
  try {
    const stats = await pool.query<{
      total: string; critical: string; high: string; elevated: string; acceptable: string;
      open: string; mitigate: string; transfer: string; avoid: string; accept: string;
      avg_ale: string;
    }>(
      `SELECT COUNT(*) AS total,
         SUM(CASE WHEN zone='critical'   THEN 1 ELSE 0 END) AS critical,
         SUM(CASE WHEN zone='high'       THEN 1 ELSE 0 END) AS high,
         SUM(CASE WHEN zone='elevated'   THEN 1 ELSE 0 END) AS elevated,
         SUM(CASE WHEN zone='acceptable' THEN 1 ELSE 0 END) AS acceptable,
         SUM(CASE WHEN treatment_status='open' THEN 1 ELSE 0 END) AS open,
         SUM(CASE WHEN treatment='mitigate' THEN 1 ELSE 0 END) AS mitigate,
         SUM(CASE WHEN treatment='transfer' THEN 1 ELSE 0 END) AS transfer,
         SUM(CASE WHEN treatment='avoid' THEN 1 ELSE 0 END) AS avoid,
         SUM(CASE WHEN treatment='accept' THEN 1 ELSE 0 END) AS accept,
         ROUND(AVG(ale),2) AS avg_ale
       FROM cri_risks`
    );
    const top = await pool.query(
      `SELECT risk_id, asset_name, threat, risk_score, zone FROM cri_risks ORDER BY risk_score DESC LIMIT 5`
    );
    const crta = buildCrta({ type: "CRII", stats: stats.rows[0] });
    const s = stats.rows[0];
    const total = Number(s?.total ?? 0);
    const critical = Number(s?.critical ?? 0);
    const high = Number(s?.high ?? 0);
    res.json({
      total_risks: total,
      by_zone: { critical, high: Number(s?.high ?? 0), elevated: Number(s?.elevated ?? 0), acceptable: Number(s?.acceptable ?? 0) },
      open_risks: Number(s?.open ?? 0),
      by_treatment: { mitigate: Number(s?.mitigate ?? 0), transfer: Number(s?.transfer ?? 0), avoid: Number(s?.avoid ?? 0), accept: Number(s?.accept ?? 0) },
      avg_ale: Number(s?.avg_ale ?? 0),
      top_risks: top.rows,
      overall_posture: critical > 0 ? "critical" : high > 0 ? "elevated" : total > 0 ? "managed" : "none",
      nist_refs: ["SP 800-39 §3.2–3.4", "SP 800-53 RA-2/RA-3/RA-5"],
      cmmc_practices: ["RA.2.141", "RA.2.142", "RA.3.145"],
      receipt_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "brief failed" }); }
});

// CRIJ: evidence bundle
router.get("/cri/evidence", async (_req: Request, res: Response) => {
  await criTableReady;
  try {
    const [risks, treatments, acceptances] = await Promise.all([
      pool.query(`SELECT * FROM cri_risks ORDER BY risk_score DESC LIMIT 20`),
      pool.query(`SELECT * FROM cri_treatments ORDER BY created_at DESC LIMIT 10`),
      pool.query(`SELECT * FROM cri_acceptances ORDER BY created_at DESC LIMIT 10`),
    ]);
    const crta = buildCrta({ type: "CRIJ", totalRisks: risks.rowCount });
    res.json({
      bundle_id: `EVID-CRI-${Date.now()}`,
      risks: risks.rows, treatments: treatments.rows, acceptances: acceptances.rows,
      nist_refs: ["SP 800-39", "SP 800-53 RA-2/RA-3"],
      cmmc_practices: ["RA.2.141","RA.2.142"],
      bundle_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence failed" }); }
});

// GET /cri/stats
router.get("/cri/stats", async (_req: Request, res: Response) => {
  await criTableReady;
  try {
    const r = await pool.query<{
      total: string; critical: string; high: string; elevated: string; open: string;
    }>(
      `SELECT COUNT(*) AS total,
         SUM(CASE WHEN zone='critical' THEN 1 ELSE 0 END) AS critical,
         SUM(CASE WHEN zone='high' THEN 1 ELSE 0 END) AS high,
         SUM(CASE WHEN zone='elevated' THEN 1 ELSE 0 END) AS elevated,
         SUM(CASE WHEN treatment_status='open' THEN 1 ELSE 0 END) AS open
       FROM cri_risks`
    );
    res.json({
      total: Number(r.rows[0]?.total ?? 0),
      critical: Number(r.rows[0]?.critical ?? 0),
      high: Number(r.rows[0]?.high ?? 0),
      elevated: Number(r.rows[0]?.elevated ?? 0),
      open_risks: Number(r.rows[0]?.open ?? 0),
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
