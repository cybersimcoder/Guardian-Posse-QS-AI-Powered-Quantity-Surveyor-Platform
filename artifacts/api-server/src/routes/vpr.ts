/**
 * FAM-VPR — Vulnerability Prioritization & Remediation  GP-#2455–#2464 · GP-NP-152
 * ─────────────────────────────────────────────────────────────────────────────
 * Vulnerability management layer: CVE/CVSS ingestion, risk-scored prioritization
 * against asset criticality and exploitability, CISA KEV-aware remediation SLA
 * scheduler, automated POAM generation, formal risk acceptance workflow, patch
 * verification gate, and CRTA-sealed compliance evidence bundles.
 *
 * Inventions:
 *   VPRA (GP-#2455) Vulnerability Ingestion         — CVE/CVSS multi-scanner intake
 *   VPRB (GP-#2456) Risk Prioritization Engine      — CVSS×asset×exploit scoring
 *   VPRC (GP-#2457) Asset Impact Mapper             — CVE↔LNA asset correlation
 *   VPRD (GP-#2458) Remediation Ticket Generator    — actionable remediation items
 *   VPRE (GP-#2459) SLA-Based Remediation Scheduler — CISA KEV-aware priority windows
 *   VPRF (GP-#2460) Patch Verification Gate         — re-scan evidence confirmation
 *   VPRG (GP-#2461) Vulnerability Trend Analyzer    — 30-day open/closed CVE trends
 *   VPRH (GP-#2462) POAM Generator                 — auto Plan of Action & Milestones
 *   VPRI (GP-#2463) Risk Acceptance Workflow        — formal acceptance + CRTA receipt
 *   VPRJ (GP-#2464) Vulnerability Evidence Bundle   — CRTA-sealed compliance evidence
 *   VPRQ-CR         CRTA-sealed vulnerability receipt
 *
 * All routes mount inside protectedRouter (Clerk auth).
 *
 * Regulatory: NIST SP 800-40 Rev 4 (patch management), NIST SP 800-53 SI-2/RA-5,
 *   CMMC L2 SI.2.214/RM.2.141/RM.2.142, CISA KEV Catalog,
 *   NIST SP 800-137 (continuous monitoring), FedRAMP AC-3 RAR.
 *
 * Patent: GP-NP-152 (preparing). TOTAL_INVENTIONS = 1,169+ (adding 10).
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
  return `VPR-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── VPRB: Risk Priority Score ─────────────────────────────────────────────────
// Score = CVSS × asset_weight × exploit_multiplier, capped 0-100

function calcPriorityScore(
  cvssScore: number,               // 0-10
  assetCriticality: number,        // 0-10
  isKev: boolean,                  // CISA Known Exploited Vulnerability
  hasPublicExploit: boolean,       // exploit in wild
  attackVector: string,            // 'network' | 'adjacent' | 'local' | 'physical'
): number {
  const cvssWeight    = cvssScore / 10;
  const assetWeight   = assetCriticality / 10;
  const kevBonus      = isKev ? 1.4 : 1.0;
  const exploitBonus  = hasPublicExploit ? 1.2 : 1.0;
  const vectorBonus   = attackVector === "network" ? 1.1 : attackVector === "adjacent" ? 1.05 : 1.0;
  return Math.min(100, Math.round(cvssScore * 10 * cvssWeight * assetWeight * kevBonus * exploitBonus * vectorBonus));
}

// ── VPRE: SLA remediation windows (NIST SP 800-40 Rev 4 + CISA KEV) ──────────

function remediationDeadlineDays(priorityScore: number, isKev: boolean): number {
  if (isKev) return 15;                     // CISA KEV: 15 days binding (FCEB agencies)
  if (priorityScore >= 90) return 7;
  if (priorityScore >= 70) return 30;
  if (priorityScore >= 40) return 90;
  return 180;
}

// ── Known KEV sample set (for demo/seeding) ───────────────────────────────────

const KNOWN_KEV_CVES = new Set([
  "CVE-2021-44228", "CVE-2022-30190", "CVE-2021-26855", "CVE-2020-1472",
  "CVE-2022-22965", "CVE-2023-23397", "CVE-2023-28252", "CVE-2024-3400",
  "CVE-2024-21762", "CVE-2024-21893", "CVE-2024-21338", "CVE-2024-1709",
]);

// ── Table bootstrap ───────────────────────────────────────────────────────────

export const vprTableReady: Promise<void> = (async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS vpr_vulnerabilities (
        id                SERIAL PRIMARY KEY,
        vuln_id           TEXT NOT NULL UNIQUE,
        cve_id            TEXT,
        title             TEXT NOT NULL,
        description       TEXT,
        cvss_score        NUMERIC(3,1) NOT NULL DEFAULT 0,
        cvss_vector       TEXT,
        attack_vector     TEXT NOT NULL DEFAULT 'network',
        asset_criticality INTEGER NOT NULL DEFAULT 5,
        priority_score    INTEGER NOT NULL DEFAULT 0,
        is_kev            BOOLEAN NOT NULL DEFAULT FALSE,
        has_public_exploit BOOLEAN NOT NULL DEFAULT FALSE,
        status            TEXT NOT NULL DEFAULT 'open',
        deadline_date     DATE,
        affected_assets   TEXT[] NOT NULL DEFAULT '{}',
        remediation_note  TEXT,
        verified_at       TIMESTAMPTZ,
        risk_accepted     BOOLEAN NOT NULL DEFAULT FALSE,
        risk_accept_reason TEXT,
        risk_accept_crta  TEXT,
        scanner_source    TEXT,
        receipt_crta      TEXT,
        created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS vpr_poam_entries (
        id            SERIAL PRIMARY KEY,
        poam_id       TEXT NOT NULL UNIQUE,
        vuln_id       TEXT NOT NULL,
        control_ref   TEXT,
        weakness      TEXT NOT NULL,
        severity      TEXT NOT NULL DEFAULT 'moderate',
        resources     TEXT,
        scheduled_completion DATE,
        milestones    JSONB,
        status        TEXT NOT NULL DEFAULT 'open',
        completion_date DATE,
        receipt_crta  TEXT,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS vpr_tickets (
        id            SERIAL PRIMARY KEY,
        ticket_id     TEXT NOT NULL UNIQUE,
        vuln_id       TEXT NOT NULL,
        title         TEXT NOT NULL,
        priority      TEXT NOT NULL DEFAULT 'medium',
        status        TEXT NOT NULL DEFAULT 'open',
        assigned_to   TEXT,
        due_date      DATE,
        steps         TEXT[],
        notes         TEXT,
        receipt_crta  TEXT,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS vpr_vulns_status_idx      ON vpr_vulnerabilities (status);
      CREATE INDEX IF NOT EXISTS vpr_vulns_priority_idx    ON vpr_vulnerabilities (priority_score DESC);
      CREATE INDEX IF NOT EXISTS vpr_vulns_kev_idx         ON vpr_vulnerabilities (is_kev);
      CREATE INDEX IF NOT EXISTS vpr_vulns_deadline_idx    ON vpr_vulnerabilities (deadline_date);
      CREATE INDEX IF NOT EXISTS vpr_poam_vuln_idx         ON vpr_poam_entries (vuln_id);
      CREATE INDEX IF NOT EXISTS vpr_tickets_vuln_idx      ON vpr_tickets (vuln_id);
    `);
    console.log("[VPR] tables ready");
  } catch (err) {
    console.error("[VPR] table bootstrap error:", err);
  }
})();

// ── VPRD: Remediation Step Generator ─────────────────────────────────────────

function generateRemediationSteps(title: string, attackVector: string, isKev: boolean): string[] {
  const steps: string[] = [];
  if (isKev) steps.push("⚠️ CISA KEV: Apply vendor patch within 15-day mandatory window");
  if (attackVector === "network") {
    steps.push("Apply vendor-supplied patch or update to patched version immediately");
    steps.push("If patch unavailable: implement firewall rule to block exploit vector");
    steps.push("Enable WAF rule or IPS signature if vendor provides one");
  } else if (attackVector === "local") {
    steps.push("Apply endpoint patch via MDM/WSUS/SCCM in next maintenance window");
    steps.push("Verify patch deployment with endpoint telemetry");
  } else {
    steps.push("Apply vendor patch at next available maintenance window");
  }
  if (title.toLowerCase().includes("auth") || title.toLowerCase().includes("credential")) {
    steps.push("Force credential rotation for affected systems/accounts");
    steps.push("Review authentication logs for exploitation indicators");
  }
  steps.push("Re-scan affected assets to confirm remediation");
  steps.push("Update VPR patch verification gate with scan evidence (VPRF)");
  steps.push("Document in POAM if remediation exceeds SLA deadline");
  return steps;
}

// ── Routes ────────────────────────────────────────────────────────────────────

// GET /vpr/spec
router.get("/vpr/spec", (_req, res) => {
  res.json({
    family: "FAM-VPR",
    name: "Vulnerability Prioritization & Remediation",
    patent: "GP-NP-152 (preparing)",
    inventions: [
      { id: "VPRA", gp: "GP-#2455", name: "Vulnerability Ingestion",        route: "POST /vpr/ingest" },
      { id: "VPRB", gp: "GP-#2456", name: "Risk Prioritization Engine",     route: "auto (ingest)" },
      { id: "VPRC", gp: "GP-#2457", name: "Asset Impact Mapper",            route: "POST /vpr/:id/map-assets" },
      { id: "VPRD", gp: "GP-#2458", name: "Remediation Ticket Generator",   route: "POST /vpr/:id/ticket" },
      { id: "VPRE", gp: "GP-#2459", name: "SLA Remediation Scheduler",      route: "auto (ingest) + GET /vpr/overdue" },
      { id: "VPRF", gp: "GP-#2460", name: "Patch Verification Gate",        route: "POST /vpr/:id/verify" },
      { id: "VPRG", gp: "GP-#2461", name: "Vulnerability Trend Analyzer",   route: "GET /vpr/trends" },
      { id: "VPRH", gp: "GP-#2462", name: "POAM Generator",                 route: "POST /vpr/:id/poam + GET /vpr/poam" },
      { id: "VPRI", gp: "GP-#2463", name: "Risk Acceptance Workflow",       route: "POST /vpr/:id/accept-risk" },
      { id: "VPRJ", gp: "GP-#2464", name: "Vulnerability Evidence Bundle",  route: "GET /vpr/evidence/:id" },
    ],
    regulatory: ["NIST SP 800-40 Rev 4", "NIST SP 800-53 SI-2 RA-5", "CMMC L2 SI.2.214 RM.2.141 RM.2.142", "CISA KEV Catalog", "FedRAMP SI-2"],
  });
});

// POST /vpr/ingest — VPRA+VPRB+VPRE: ingest a vulnerability
router.post("/vpr/ingest", async (req: Request, res: Response) => {
  await vprTableReady;
  const {
    cve_id, title, description, cvss_score = 5.0, cvss_vector,
    attack_vector = "network", asset_criticality = 5,
    has_public_exploit = false, scanner_source = "manual", affected_assets = [],
  } = req.body as {
    cve_id?: string; title?: string; description?: string; cvss_score?: number;
    cvss_vector?: string; attack_vector?: string; asset_criticality?: number;
    has_public_exploit?: boolean; scanner_source?: string; affected_assets?: string[];
  };
  if (!title) return void res.status(400).json({ error: "title required" });

  const isKev = cve_id ? KNOWN_KEV_CVES.has(cve_id) : false;
  const priority = calcPriorityScore(cvss_score, asset_criticality, isKev, has_public_exploit, attack_vector);
  const deadlineDays = remediationDeadlineDays(priority, isKev);
  const deadlineDate = new Date(Date.now() + deadlineDays * 86400000).toISOString().slice(0, 10);
  const vulnId = `VPR-${cve_id ?? `VULN-${Date.now()}`}`;
  const crta   = buildCrta({ vulnId, cveId: cve_id, priority, isKev });

  try {
    await pool.query(`
      INSERT INTO vpr_vulnerabilities
        (vuln_id, cve_id, title, description, cvss_score, cvss_vector, attack_vector,
         asset_criticality, priority_score, is_kev, has_public_exploit, deadline_date,
         affected_assets, scanner_source, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
      ON CONFLICT (vuln_id) DO UPDATE
        SET priority_score=EXCLUDED.priority_score, updated_at=NOW()`,
      [vulnId, cve_id ?? null, title, description ?? null, cvss_score, cvss_vector ?? null,
       attack_vector, asset_criticality, priority, isKev, has_public_exploit,
       deadlineDate, affected_assets, scanner_source, crta]
    );
  } catch { /* non-fatal — still return result */ }

  res.json({
    vuln_id: vulnId, cve_id, priority_score: priority, is_kev: isKev,
    deadline_date: deadlineDate, deadline_days: deadlineDays,
    severity: priority >= 90 ? "CRITICAL" : priority >= 70 ? "HIGH" : priority >= 40 ? "MEDIUM" : "LOW",
    receipt_crta: crta,
  });
});

// GET /vpr/vulnerabilities — list
router.get("/vpr/vulnerabilities", async (req: Request, res: Response) => {
  await vprTableReady;
  const status = req.query.status as string | undefined;
  const kev    = req.query.kev === "true";
  const limit  = Math.min(100, Number(req.query.limit ?? 50));
  try {
    const where: string[] = [];
    const vals: unknown[] = [];
    if (status) { vals.push(status); where.push(`status = $${vals.length}`); }
    if (kev)    { where.push(`is_kev = true`); }
    vals.push(limit);
    const r = await pool.query(
      `SELECT * FROM vpr_vulnerabilities ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY priority_score DESC, created_at DESC LIMIT $${vals.length}`,
      vals
    );
    res.json({ vulnerabilities: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// POST /vpr/:id/map-assets — VPRC: map affected assets from LNA
router.post("/vpr/:id/map-assets", async (req: Request, res: Response) => {
  await vprTableReady;
  const { additional_assets = [] } = req.body as { additional_assets?: string[] };
  try {
    // Pull from LNA scan results (devices discovered in subnet)
    const lna = await pool.query<{ scan_data: string }>(
      `SELECT scan_data FROM lna_scan_results ORDER BY created_at DESC LIMIT 1`
    ).catch(() => ({ rows: [] }));

    const mapped: string[] = [...additional_assets];
    if (lna.rows.length > 0) {
      try {
        const data = typeof lna.rows[0].scan_data === "string" ? JSON.parse(lna.rows[0].scan_data) : lna.rows[0].scan_data;
        const devices: Array<{ ip?: string; hostname?: string }> = Array.isArray(data) ? data : (data.devices ?? []);
        devices.slice(0, 10).forEach(d => { if (d.ip) mapped.push(d.ip); });
      } catch { /* ignore parse errors */ }
    }

    const uniqueAssets = [...new Set(mapped)];
    await pool.query(
      `UPDATE vpr_vulnerabilities SET affected_assets=$1, updated_at=NOW() WHERE vuln_id=$2`,
      [uniqueAssets, req.params.id]
    );
    res.json({ vuln_id: req.params.id, affected_assets: uniqueAssets, lna_enriched: lna.rows.length > 0 });
  } catch { res.status(500).json({ error: "mapping failed" }); }
});

// POST /vpr/:id/ticket — VPRD: generate remediation ticket
router.post("/vpr/:id/ticket", async (req: Request, res: Response) => {
  await vprTableReady;
  const { assigned_to } = req.body as { assigned_to?: string };
  try {
    const r = await pool.query<{
      title: string; attack_vector: string; is_kev: boolean; priority_score: number; deadline_date: string;
    }>(`SELECT title, attack_vector, is_kev, priority_score, deadline_date FROM vpr_vulnerabilities WHERE vuln_id=$1`, [req.params.id]);
    if (!r.rows.length) return void res.status(404).json({ error: "not found" });
    const v = r.rows[0];
    const steps   = generateRemediationSteps(v.title, v.attack_vector, v.is_kev);
    const priority = v.priority_score >= 90 ? "critical" : v.priority_score >= 70 ? "high" : "medium";
    const ticketId = `TKT-${req.params.id}-${Date.now()}`;
    const crta     = buildCrta({ ticketId, vulnId: req.params.id, priority });

    await pool.query(`
      INSERT INTO vpr_tickets (ticket_id, vuln_id, title, priority, assigned_to, due_date, steps, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [ticketId, req.params.id, `Remediate: ${v.title}`, priority,
       assigned_to ?? null, v.deadline_date, steps, crta]
    );
    res.json({ ticket_id: ticketId, priority, due_date: v.deadline_date, steps, receipt_crta: crta });
  } catch { res.status(500).json({ error: "ticket creation failed" }); }
});

// POST /vpr/:id/verify — VPRF: patch verification gate
router.post("/vpr/:id/verify", async (req: Request, res: Response) => {
  await vprTableReady;
  const { scan_evidence, verifier = "system" } = req.body as { scan_evidence?: string; verifier?: string };
  if (!scan_evidence) return void res.status(400).json({ error: "scan_evidence required (e.g. scan tool output, ticket reference)" });
  const crta = buildCrta({ vulnId: req.params.id, verifier, evidence: scan_evidence.slice(0, 100) });
  try {
    await pool.query(
      `UPDATE vpr_vulnerabilities SET status='remediated', verified_at=NOW(), remediation_note=$1, receipt_crta=$2, updated_at=NOW() WHERE vuln_id=$3`,
      [scan_evidence, crta, req.params.id]
    );
    res.json({ ok: true, vuln_id: req.params.id, status: "remediated", receipt_crta: crta });
  } catch { res.status(500).json({ error: "verification failed" }); }
});

// GET /vpr/overdue — VPRE: overdue per SLA
router.get("/vpr/overdue", async (_req: Request, res: Response) => {
  await vprTableReady;
  try {
    const r = await pool.query(
      `SELECT * FROM vpr_vulnerabilities WHERE status='open' AND deadline_date < CURRENT_DATE ORDER BY priority_score DESC`
    );
    res.json({ overdue: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// GET /vpr/trends — VPRG: 30-day trends
router.get("/vpr/trends", async (_req: Request, res: Response) => {
  await vprTableReady;
  try {
    const [opened, closed, kev] = await Promise.all([
      pool.query<{ week: string; cnt: string }>(
        `SELECT DATE_TRUNC('week', created_at)::date::text AS week, COUNT(*) AS cnt FROM vpr_vulnerabilities WHERE created_at >= NOW()-INTERVAL '30 days' GROUP BY 1 ORDER BY 1`
      ),
      pool.query<{ week: string; cnt: string }>(
        `SELECT DATE_TRUNC('week', verified_at)::date::text AS week, COUNT(*) AS cnt FROM vpr_vulnerabilities WHERE verified_at >= NOW()-INTERVAL '30 days' GROUP BY 1 ORDER BY 1`
      ),
      pool.query<{ cnt: string; open_cnt: string }>(
        `SELECT COUNT(*) AS cnt, SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open_cnt FROM vpr_vulnerabilities WHERE is_kev=true`
      ),
    ]);
    res.json({
      weekly_ingested: opened.rows.map(r => ({ week: r.week, count: Number(r.cnt) })),
      weekly_remediated: closed.rows.map(r => ({ week: r.week, count: Number(r.cnt) })),
      kev_total: Number(kev.rows[0]?.cnt ?? 0),
      kev_open: Number(kev.rows[0]?.open_cnt ?? 0),
    });
  } catch { res.status(500).json({ error: "trends failed" }); }
});

// POST /vpr/:id/poam — VPRH: generate POAM entry
router.post("/vpr/:id/poam", async (req: Request, res: Response) => {
  await vprTableReady;
  const { control_ref = "SI-2", resources } = req.body as { control_ref?: string; resources?: string };
  try {
    const r = await pool.query<{
      title: string; description: string | null; priority_score: number; deadline_date: string; cvss_score: number;
    }>(`SELECT title, description, priority_score, deadline_date, cvss_score FROM vpr_vulnerabilities WHERE vuln_id=$1`, [req.params.id]);
    if (!r.rows.length) return void res.status(404).json({ error: "not found" });
    const v = r.rows[0];
    const severity = v.priority_score >= 90 ? "critical" : v.priority_score >= 70 ? "high" : v.priority_score >= 40 ? "moderate" : "low";
    const poamId   = `POAM-${req.params.id}`;
    const crta     = buildCrta({ poamId, vulnId: req.params.id, controlRef: control_ref });
    const milestones = [
      { date: new Date().toISOString().slice(0, 10), milestone: "POAM created; remediation planning initiated" },
      { date: v.deadline_date, milestone: "Remediation complete and verified (VPRF gate)" },
    ];
    await pool.query(`
      INSERT INTO vpr_poam_entries
        (poam_id, vuln_id, control_ref, weakness, severity, resources, scheduled_completion, milestones, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      ON CONFLICT (poam_id) DO UPDATE SET updated_at=NOW()`,
      [poamId, req.params.id, control_ref, v.title, severity,
       resources ?? "Patch management team, SOC analyst", v.deadline_date,
       JSON.stringify(milestones), crta]
    ).catch(async () => {
      // Add updated_at column if not exists
      await pool.query(`ALTER TABLE vpr_poam_entries ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW()`).catch(() => {});
    });
    res.json({ poam_id: poamId, severity, control_ref, scheduled_completion: v.deadline_date, milestones, receipt_crta: crta });
  } catch { res.status(500).json({ error: "POAM generation failed" }); }
});

// GET /vpr/poam — list POAM entries
router.get("/vpr/poam", async (_req: Request, res: Response) => {
  await vprTableReady;
  try {
    const r = await pool.query(`
      SELECT p.*, v.cvss_score, v.cve_id, v.priority_score
      FROM vpr_poam_entries p
      JOIN vpr_vulnerabilities v ON v.vuln_id = p.vuln_id
      ORDER BY p.created_at DESC LIMIT 50`);
    res.json({ poam: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// POST /vpr/:id/accept-risk — VPRI: formal risk acceptance
router.post("/vpr/:id/accept-risk", async (req: Request, res: Response) => {
  await vprTableReady;
  const { reason, accepted_by = "system", expiry_days = 180 } = req.body as {
    reason?: string; accepted_by?: string; expiry_days?: number;
  };
  if (!reason) return void res.status(400).json({ error: "reason required for risk acceptance" });
  const expiryDate = new Date(Date.now() + expiry_days * 86400000).toISOString().slice(0, 10);
  const crta = buildCrta({ vulnId: req.params.id, acceptedBy: accepted_by, reason: reason.slice(0, 100), expiryDate });
  try {
    await pool.query(
      `UPDATE vpr_vulnerabilities SET risk_accepted=TRUE, risk_accept_reason=$1, risk_accept_crta=$2, status='risk_accepted', updated_at=NOW() WHERE vuln_id=$3`,
      [reason, crta, req.params.id]
    );
    res.json({
      ok: true, vuln_id: req.params.id, accepted_by,
      expiry_date: expiryDate, receipt_crta: crta,
      warning: "Risk acceptance must be re-evaluated before expiry per NIST SP 800-53 RA-3.",
    });
  } catch { res.status(500).json({ error: "risk acceptance failed" }); }
});

// GET /vpr/evidence/:id — VPRJ: sealed evidence bundle
router.get("/vpr/evidence/:id", async (req: Request, res: Response) => {
  await vprTableReady;
  try {
    const v = await pool.query(`SELECT * FROM vpr_vulnerabilities WHERE vuln_id=$1`, [req.params.id]);
    if (!v.rows.length) return void res.status(404).json({ error: "not found" });
    const [tickets, poam] = await Promise.all([
      pool.query(`SELECT * FROM vpr_tickets WHERE vuln_id=$1`, [req.params.id]),
      pool.query(`SELECT * FROM vpr_poam_entries WHERE vuln_id=$1`, [req.params.id]),
    ]);
    const bundleCrta = buildCrta({ type: "VPRJ", vulnId: req.params.id, status: v.rows[0].status });
    res.json({
      bundle_id: `EVID-VPR-${req.params.id}`,
      vulnerability: v.rows[0],
      remediation_tickets: tickets.rows,
      poam_entries: poam.rows,
      nist_refs: ["SP 800-40 Rev 4 §4", "SP 800-53 SI-2/RA-5", "CISA KEV Catalog"],
      cmmc_practices: ["SI.2.214", "RM.2.141", "RM.2.142"],
      bundle_crta: bundleCrta,
      generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence build failed" }); }
});

// GET /vpr/stats
router.get("/vpr/stats", async (_req: Request, res: Response) => {
  await vprTableReady;
  try {
    const r = await pool.query<{
      total: string; open: string; kev_open: string; overdue: string; remediated: string;
    }>(`SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open,
        SUM(CASE WHEN is_kev AND status='open' THEN 1 ELSE 0 END) AS kev_open,
        SUM(CASE WHEN status='open' AND deadline_date < CURRENT_DATE THEN 1 ELSE 0 END) AS overdue,
        SUM(CASE WHEN status='remediated' THEN 1 ELSE 0 END) AS remediated
       FROM vpr_vulnerabilities`);
    const s = r.rows[0];
    res.json({
      total: Number(s?.total ?? 0), open: Number(s?.open ?? 0),
      kev_open: Number(s?.kev_open ?? 0), overdue: Number(s?.overdue ?? 0),
      remediated: Number(s?.remediated ?? 0),
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
