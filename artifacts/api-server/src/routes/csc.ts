import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-CSC — Cyber Situational Compass  GP-#2405–#2414 · GP-NP-147
 * ─────────────────────────────────────────────────────────────────────────────
 * Sovereign capstone intelligence layer that aggregates OTW (threat telemetry),
 * HNL (network log events), LNA (LAN anomalies), and BBW (USB red-team) into a
 * unified NIST CSF situational picture with per-function 0-100 scoring, CMMC
 * L2 practice coverage, chronological incident timeline, AI-generated posture
 * improvement plan, and CRTA-sealed posture snapshots.
 *
 * Inventions:
 *   CSCA (GP-#2405) CSF Function Mapper          — map telemetry → ID/PR/DE/RS/RC
 *   CSCB (GP-#2406) Situational Score Engine      — 0-100 per CSF function + composite
 *   CSCC (GP-#2407) Live Threat Horizon           — SSE composite telemetry stream
 *   CSCD (GP-#2408) CMMC Practice Coverage Map    — L1/L2 practice status from live data
 *   CSCE (GP-#2409) Incident Timeline Reconstructor — chronological event chain
 *   CSCF (GP-#2410) Gap Analysis Generator        — missing controls + remediation
 *   CSCG (GP-#2411) Posture Improvement Plan      — AI-generated remediation roadmap
 *   CSCH (GP-#2412) Evidence Bundle Assembler     — CRTA-sealed per-function bundle
 *   CSCI (GP-#2413) Compass Report Generator      — JSON posture report
 *   CSCJ (GP-#2414) Regulatory Crosswalk          — NIST↔CMMC↔IEC 62443↔EO 14028
 *   CSCQ-CR         CRTA-sealed compass receipt
 *
 * All routes mount inside protectedRouter (Clerk auth).
 *
 * Regulatory: NIST CSF 2.0 (ID/PR/DE/RS/RC), NIST SP 800-53 Rev 5,
 *   CMMC L2 (110 practices), IEC 62443-2-1, EO 14028 §3/4/7,
 *   NIST SP 800-61 Rev 2, SP 800-137, SP 800-171 Rev 3.
 *
 * Patent: GP-NP-147 (preparing). TOTAL_INVENTIONS = 1,119+ (adding 10).
 */

import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import { pool } from "@workspace/db";
import { sendMail } from "../lib/mailer.js";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";

const router = Router();

// ── Helpers ───────────────────────────────────────────────────────────────────

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function buildCrta(data: object): string {
  const payload = JSON.stringify({ ...data, ts: new Date().toISOString() });
  return `CSC-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

function clamp(v: number, lo = 0, hi = 100): number {
  return Math.min(hi, Math.max(lo, Math.round(v)));
}

// ── Table bootstrap ───────────────────────────────────────────────────────────

export const cscTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS csc_snapshots (
        id           SERIAL PRIMARY KEY,
        snapshot_id  TEXT NOT NULL UNIQUE,
        identify     INTEGER NOT NULL DEFAULT 0,
        protect      INTEGER NOT NULL DEFAULT 0,
        detect       INTEGER NOT NULL DEFAULT 0,
        respond      INTEGER NOT NULL DEFAULT 0,
        recover      INTEGER NOT NULL DEFAULT 0,
        composite    INTEGER NOT NULL DEFAULT 0,
        threat_count INTEGER NOT NULL DEFAULT 0,
        acked_count  INTEGER NOT NULL DEFAULT 0,
        lna_devices  INTEGER NOT NULL DEFAULT 0,
        hnl_events   INTEGER NOT NULL DEFAULT 0,
        bbw_loot     INTEGER NOT NULL DEFAULT 0,
        receipt_crta TEXT,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS csc_gap_records (
        id           SERIAL PRIMARY KEY,
        snapshot_id  TEXT NOT NULL,
        csf_function TEXT NOT NULL,
        practice_id  TEXT NOT NULL,
        gap_desc     TEXT NOT NULL,
        severity     INTEGER NOT NULL DEFAULT 50,
        remediation  TEXT,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    console.log("[CSC] tables ready");
  } catch (err) {
    console.error("[CSC] table bootstrap error:", err);
  }
})();

// ── SSE registry (CSCC) ───────────────────────────────────────────────────────
const cscSseClients = new Set<Response>();

function broadcastCsc(event: string, data: object) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  cscSseClients.forEach(res => { try { res.write(payload); } catch { cscSseClients.delete(res); } });
}

// ── CSCB: Situational Score Engine ───────────────────────────────────────────
// Derives per-function scores from live telemetry tables.

interface CompassData {
  identify: number;   // ID — asset inventory quality (LNA device count + coverage)
  protect:  number;   // PR — active controls (BBW loot low → high PR)
  detect:   number;   // DE — detection quality (HNL + OTW active threat density)
  respond:  number;   // RS — response rate (% threats acked within 24h)
  recover:  number;   // RC — recovery posture (dismissed + time-since-last-escalation)
  composite: number;
  threat_count: number;
  acked_count: number;
  lna_devices: number;
  hnl_events: number;
  bbw_loot: number;
}

async function computeCompass(): Promise<CompassData> {
  const now = Date.now();

  // Gather raw metrics from sibling FAM tables (all safe with fallback)
  const [otw, hnl, lna, bbw] = await Promise.all([
    pool.query(`
      SELECT
        COUNT(*) FILTER (WHERE dismissed = FALSE) AS active,
        COUNT(*) FILTER (WHERE acknowledged_at IS NOT NULL AND dismissed = FALSE) AS acked,
        COUNT(*) FILTER (WHERE severity >= 80 AND dismissed = FALSE) AS critical,
        COUNT(*) FILTER (WHERE escalated = TRUE AND dismissed = FALSE) AS escalated,
        AVG(severity) FILTER (WHERE dismissed = FALSE) AS avg_sev
      FROM otw_threat_records
    `).catch(() => ({ rows: [{ active: 0, acked: 0, critical: 0, escalated: 0, avg_sev: 0 }] })),

    pool.query(`
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE threat_score >= 50) AS high_threat,
        AVG(threat_score) AS avg_score
      FROM lsoa_hn_log_entries
      WHERE created_at >= NOW() - INTERVAL '24 hours'
    `).catch(() => ({ rows: [{ total: 0, high_threat: 0, avg_score: 0 }] })),

    pool.query(`
      SELECT COUNT(DISTINCT ip) AS devices FROM lna_scan_results WHERE created_at >= NOW() - INTERVAL '24 hours'
    `).catch(() => ({ rows: [{ devices: 0 }] })),

    pool.query(`
      SELECT COUNT(*) AS loot,
             COUNT(*) FILTER (WHERE threat_level IN ('critical','high')) AS high_loot
      FROM bbw_loot_vault
    `).catch(() => ({ rows: [{ loot: 0, high_loot: 0 }] })),
  ]);

  const otwRow  = otw.rows[0] as { active: string; acked: string; critical: string; escalated: string; avg_sev: string | null };
  const hnlRow  = hnl.rows[0] as { total: string; high_threat: string; avg_score: string | null };
  const lnaRow  = lna.rows[0] as { devices: string };
  const bbwRow  = bbw.rows[0] as { loot: string; high_loot: string };

  const active      = Number(otwRow.active ?? 0);
  const acked       = Number(otwRow.acked ?? 0);
  const critical    = Number(otwRow.critical ?? 0);
  const escalated   = Number(otwRow.escalated ?? 0);
  const avgSev      = Number(otwRow.avg_sev ?? 0);

  const hnlTotal    = Number(hnlRow.total ?? 0);
  const hnlHigh     = Number(hnlRow.high_threat ?? 0);
  const hnlAvg      = Number(hnlRow.avg_score ?? 0);

  const lnaDevices  = Number(lnaRow.devices ?? 0);
  const bbwLoot     = Number(bbwRow.loot ?? 0);
  const bbwHigh     = Number(bbwRow.high_loot ?? 0);

  // ── CSCA: CSF Function Mapper ─────────────────────────────────────────────
  // IDENTIFY — do we know what's on the network? LNA device count + asset presence
  const identifyRaw = lnaDevices > 0
    ? clamp(50 + Math.min(30, lnaDevices * 3) + (hnlTotal > 0 ? 15 : 0))
    : 30;

  // PROTECT — are controls in place? Fewer high BBW findings = better protection
  const bbwPenalty  = Math.min(40, bbwHigh * 8);
  const protectRaw  = clamp(80 - bbwPenalty - (critical * 3));

  // DETECT — how well are we detecting threats? HNL + OTW active threat visibility
  const hnlDetect   = hnlTotal > 0 ? Math.min(30, 10 + (hnlHigh / Math.max(hnlTotal, 1)) * 20) : 0;
  const otwDetect   = active > 0 ? 30 : 15; // having OTW running = baseline 15
  const detectRaw   = clamp(40 + hnlDetect + otwDetect - (escalated * 5));

  // RESPOND — how fast do we respond? ACK rate of active threats
  const ackRate     = active > 0 ? (acked / active) : 1; // 100% if no active threats
  const respondRaw  = clamp(Math.round(ackRate * 70) + (escalated === 0 ? 25 : 5));

  // RECOVER — recovery posture: low avg severity + dismissed threats = clean recovery
  const avgSevPenalty = Math.round(avgSev * 0.3);
  const recoverRaw  = clamp(90 - avgSevPenalty - (critical * 4));

  const composite = clamp(
    Math.round((identifyRaw * 0.15 + protectRaw * 0.25 + detectRaw * 0.25 + respondRaw * 0.20 + recoverRaw * 0.15))
  );

  return {
    identify:  clamp(identifyRaw),
    protect:   clamp(protectRaw),
    detect:    clamp(detectRaw),
    respond:   clamp(respondRaw),
    recover:   clamp(recoverRaw),
    composite,
    threat_count: active,
    acked_count:  acked,
    lna_devices:  lnaDevices,
    hnl_events:   hnlTotal,
    bbw_loot:     bbwLoot,
  };
}

// ── CSCF: Gap Analysis Generator ─────────────────────────────────────────────
// Returns gaps based on compass scores. Each score < 60 generates a gap entry.

function generateGaps(compass: CompassData): Array<{
  csf_function: string; practice_id: string; gap_desc: string;
  severity: number; remediation: string;
}> {
  const gaps: ReturnType<typeof generateGaps> = [];

  if (compass.identify < 60) {
    gaps.push({
      csf_function: "IDENTIFY", practice_id: "ID.AM-1",
      gap_desc: "Asset inventory incomplete — fewer than expected LAN devices reported by LNA.",
      severity: 65,
      remediation: "Deploy LNA active scan on all subnets. Run `POST /lna/scan` to refresh device inventory.",
    });
    gaps.push({
      csf_function: "IDENTIFY", practice_id: "CM.2.061",
      gap_desc: "Configuration inventory gap — unknown devices detected on LAN.",
      severity: 55,
      remediation: "Review LNA scan results and classify all unrecognised devices.",
    });
  }

  if (compass.protect < 60) {
    gaps.push({
      csf_function: "PROTECT", practice_id: "AC.1.001",
      gap_desc: "High-severity BBW USB red-team findings indicate insufficient access control.",
      severity: 80,
      remediation: "Review all BBW critical/high loot entries. Implement USB port locking on critical systems.",
    });
    gaps.push({
      csf_function: "PROTECT", practice_id: "SC.3.177",
      gap_desc: "Physical media controls insufficient — critical BBW payloads executed successfully.",
      severity: 75,
      remediation: "Enable Bash Bunny detection via BBW campaign alert rules. Restrict DuckyScript execution.",
    });
  }

  if (compass.detect < 60) {
    gaps.push({
      csf_function: "DETECT", practice_id: "SI.2.214",
      gap_desc: "Threat detection coverage insufficient — high-severity network log events unmonitored.",
      severity: 70,
      remediation: "Configure HNL ingest on all network devices. Set threat_score threshold to 40 for alerting.",
    });
    gaps.push({
      csf_function: "DETECT", practice_id: "AU.2.041",
      gap_desc: "Audit log collection not covering all network event sources.",
      severity: 65,
      remediation: "Add remaining network devices as HNL syslog sources (POST /hn-logs/ingest).",
    });
  }

  if (compass.respond < 60) {
    gaps.push({
      csf_function: "RESPOND", practice_id: "IR.2.092",
      gap_desc: "Threat acknowledgement rate below 60% — active threats unresponded.",
      severity: 75,
      remediation: "Review OTW dashboard and acknowledge or dismiss all active threats. Set up email alerts for severity ≥ 70.",
    });
    gaps.push({
      csf_function: "RESPOND", practice_id: "IR.3.098",
      gap_desc: "Escalation protocol not followed — escalated threats remain unacknowledged.",
      severity: 80,
      remediation: "Acknowledge all escalated threats immediately. Review IR playbook and assign responsible owner.",
    });
  }

  if (compass.recover < 60) {
    gaps.push({
      csf_function: "RECOVER", practice_id: "CP.2.157",
      gap_desc: "Recovery posture degraded by persistent high-severity threats.",
      severity: 60,
      remediation: "Dismiss or remediate all resolved threats. Reduce average threat severity below 50.",
    });
  }

  // Always add a regulatory crosswalk gap if composite < 70
  if (compass.composite < 70) {
    gaps.push({
      csf_function: "IDENTIFY", practice_id: "GV.OC-01",
      gap_desc: "Composite posture below 70 — organizational governance review recommended.",
      severity: 50,
      remediation: "Schedule a quarterly posture review. Export compass report and share with ISSO/CISO.",
    });
  }

  return gaps;
}

// ── CSCJ: Regulatory Crosswalk ────────────────────────────────────────────────

const CROSSWALK = [
  { csf: "ID.AM",  nist: "CM-8, PM-5", cmmc: "CM.2.061, CM.2.062", iec: "IEC 62443-2-1 §4.2.3.4", eo14028: "§4(c)" },
  { csf: "PR.AC",  nist: "AC-2, AC-3, AC-17", cmmc: "AC.1.001, AC.2.005, AC.2.007", iec: "IEC 62443-3-3 SR 2.1", eo14028: "§4(b)" },
  { csf: "DE.AE",  nist: "SI-4, AU-6", cmmc: "SI.2.214, AU.2.041", iec: "IEC 62443-2-1 §4.3.4.3", eo14028: "§4(d)" },
  { csf: "RS.AN",  nist: "IR-4, IR-5", cmmc: "IR.2.092, IR.2.093", iec: "IEC 62443-2-1 §4.3.4.5", eo14028: "§4(e)" },
  { csf: "RC.RP",  nist: "CP-2, CP-10, IR-4", cmmc: "CP.2.157, CP.3.162", iec: "IEC 62443-2-1 §4.3.4.5.4", eo14028: "§4(e)" },
  { csf: "PR.DS",  nist: "SC-28, MP-6, SC-8", cmmc: "SC.3.177, MP.2.119", iec: "IEC 62443-3-3 SR 4.1", eo14028: "§4(b)" },
  { csf: "GV.OC",  nist: "PL-1, PM-1", cmmc: "CA.2.157, CA.3.162", iec: "IEC 62443-2-1 §4.2.2", eo14028: "§3(a)" },
];

// ── Routes ────────────────────────────────────────────────────────────────────

// GET /csc/spec — family specification
router.get("/csc/spec", (_req, res) => {
  res.json({
    family: "FAM-CSC",
    name: "Cyber Situational Compass",
    patent: "GP-NP-147 (preparing)",
    inventions: [
      { id: "CSCA", gp: "GP-#2405", name: "CSF Function Mapper",          route: "GET /csc/compass" },
      { id: "CSCB", gp: "GP-#2406", name: "Situational Score Engine",     route: "GET /csc/compass" },
      { id: "CSCC", gp: "GP-#2407", name: "Live Threat Horizon",          route: "GET /csc/feed" },
      { id: "CSCD", gp: "GP-#2408", name: "CMMC Practice Coverage Map",   route: "GET /csc/cmmc" },
      { id: "CSCE", gp: "GP-#2409", name: "Incident Timeline Reconstructor", route: "GET /csc/timeline" },
      { id: "CSCF", gp: "GP-#2410", name: "Gap Analysis Generator",       route: "GET /csc/gaps" },
      { id: "CSCG", gp: "GP-#2411", name: "Posture Improvement Plan",     route: "POST /csc/plan" },
      { id: "CSCH", gp: "GP-#2412", name: "Evidence Bundle Assembler",    route: "POST /csc/snapshot" },
      { id: "CSCI", gp: "GP-#2413", name: "Compass Report Generator",     route: "POST /csc/report" },
      { id: "CSCJ", gp: "GP-#2414", name: "Regulatory Crosswalk",         route: "GET /csc/crosswalk" },
    ],
    regulatory: [
      "NIST CSF 2.0 (ID/PR/DE/RS/RC/GV)",
      "CMMC L2 (110 practices)", "IEC 62443-2-1",
      "EO 14028 §3/4/7", "NIST SP 800-53 Rev 5", "SP 800-171 Rev 3",
    ],
  });
});

// GET /csc/compass — CSCA/CSCB: live compass scores (no write)
router.get("/csc/compass", async (_req, res: Response) => {
  await cscTableReady;
  try {
    const compass = await computeCompass();
    res.json({ ...compass, computed_at: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ error: "compass compute failed: " + (err as Error).message });
  }
});

// POST /csc/snapshot — CSCH: create CRTA-sealed posture snapshot
router.post("/csc/snapshot", async (_req: Request, res: Response) => {
  await cscTableReady;
  try {
    const compass = await computeCompass();
    const snapshotId = `CSC-SNAP-${Date.now()}`;
    const crta = buildCrta({ snapshotId, ...compass });

    await pool.query(`
      INSERT INTO csc_snapshots
        (snapshot_id, identify, protect, detect, respond, recover, composite,
         threat_count, acked_count, lna_devices, hnl_events, bbw_loot, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
      ON CONFLICT (snapshot_id) DO NOTHING`,
      [snapshotId, compass.identify, compass.protect, compass.detect,
        compass.respond, compass.recover, compass.composite,
        compass.threat_count, compass.acked_count, compass.lna_devices,
        compass.hnl_events, compass.bbw_loot, crta]);

    // Store gaps for this snapshot
    const gaps = generateGaps(compass);
    for (const gap of gaps) {
      await pool.query(`
        INSERT INTO csc_gap_records (snapshot_id, csf_function, practice_id, gap_desc, severity, remediation)
        VALUES ($1,$2,$3,$4,$5,$6)`,
        [snapshotId, gap.csf_function, gap.practice_id, gap.gap_desc, gap.severity, gap.remediation]
      ).catch(() => {});
    }

    broadcastCsc("snapshot_created", { snapshotId, composite: compass.composite, gaps: gaps.length });

    res.json({
      ok: true, snapshotId, receipt_crta: crta,
      compass, gaps_generated: gaps.length,
    });
  } catch (err) {
    res.status(500).json({ error: "snapshot failed: " + (err as Error).message });
  }
});

// GET /csc/snapshots — snapshot history
router.get("/csc/snapshots", async (req: Request, res: Response) => {
  await cscTableReady;
  const limit = Math.min(100, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(
      `SELECT * FROM csc_snapshots ORDER BY created_at DESC LIMIT $1`, [limit]
    );
    res.json({ snapshots: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// GET /csc/gaps — CSCF: gap analysis (from latest snapshot or live compute)
router.get("/csc/gaps", async (_req: Request, res: Response) => {
  await cscTableReady;
  try {
    // Try to get gaps from the latest snapshot first
    const latest = await pool.query(
      `SELECT snapshot_id FROM csc_snapshots ORDER BY created_at DESC LIMIT 1`
    ).catch(() => ({ rows: [] }));

    if (latest.rows.length > 0) {
      const { snapshot_id } = latest.rows[0] as { snapshot_id: string };
      const gaps = await pool.query(
        `SELECT * FROM csc_gap_records WHERE snapshot_id = $1 ORDER BY severity DESC`,
        [snapshot_id]
      );
      return void res.json({ gaps: gaps.rows, snapshot_id, total: gaps.rowCount });
    }

    // No snapshot yet — compute live
    const compass = await computeCompass();
    const gaps = generateGaps(compass);
    res.json({ gaps, snapshot_id: null, total: gaps.length, note: "live compute — create a snapshot to persist" });
  } catch { res.status(500).json({ error: "gap analysis failed" }); }
});

// GET /csc/timeline — CSCE: chronological incident timeline (last 48h)
router.get("/csc/timeline", async (_req: Request, res: Response) => {
  await cscTableReady;
  try {
    const [threats, hnl, bbwLoot] = await Promise.all([
      pool.query(`
        SELECT 'otw' AS source, title, severity::text AS severity,
               created_at, acknowledged_at IS NOT NULL AS resolved,
               threat_id AS ref_id
        FROM otw_threat_records
        WHERE created_at >= NOW() - INTERVAL '48 hours'
        ORDER BY created_at DESC LIMIT 50
      `).catch(() => ({ rows: [] })),

      pool.query(`
        SELECT 'hnl' AS source, message AS title, threat_score::text AS severity,
               created_at, false AS resolved, id::text AS ref_id
        FROM lsoa_hn_log_entries
        WHERE threat_score >= 30 AND created_at >= NOW() - INTERVAL '48 hours'
        ORDER BY created_at DESC LIMIT 50
      `).catch(() => ({ rows: [] })),

      pool.query(`
        SELECT 'bbw' AS source,
               CONCAT('USB: ', COALESCE(payload_template,'unknown'), ' via ', COALESCE(device_vendor,'device')) AS title,
               threat_level AS severity,
               created_at, false AS resolved, id::text AS ref_id
        FROM bbw_loot_vault
        WHERE created_at >= NOW() - INTERVAL '48 hours'
        ORDER BY created_at DESC LIMIT 20
      `).catch(() => ({ rows: [] })),
    ]);

    const all = [...(threats.rows as object[]), ...(hnl.rows as object[]), ...(bbwLoot.rows as object[])];
    all.sort((a, b) => new Date((b as { created_at: string }).created_at).getTime() - new Date((a as { created_at: string }).created_at).getTime());

    res.json({ events: all, total: all.length, window_hours: 48 });
  } catch { res.status(500).json({ error: "timeline failed" }); }
});

// GET /csc/cmmc — CSCD: CMMC L2 practice coverage derived from live posture
router.get("/csc/cmmc", async (_req: Request, res: Response) => {
  await cscTableReady;
  try {
    const compass = await computeCompass();

    // Map compass scores → CMMC practice coverage
    const CMMC_DOMAINS = [
      { domain: "AC", name: "Access Control",       practices: 22, score: compass.protect,   l1: 2, l2: 22 },
      { domain: "AU", name: "Audit & Accountability", practices: 9, score: compass.detect,  l1: 2, l2: 9 },
      { domain: "CM", name: "Config Management",    practices: 11, score: compass.identify,  l1: 1, l2: 11 },
      { domain: "IA", name: "Identification & Auth", practices: 11, score: compass.protect,  l1: 1, l2: 11 },
      { domain: "IR", name: "Incident Response",    practices: 6,  score: compass.respond,   l1: 0, l2: 6 },
      { domain: "MA", name: "Maintenance",          practices: 6,  score: compass.protect,   l1: 0, l2: 6 },
      { domain: "MP", name: "Media Protection",     practices: 9,  score: compass.protect,   l1: 1, l2: 9 },
      { domain: "PE", name: "Physical Protection",  practices: 6,  score: compass.protect,   l1: 2, l2: 6 },
      { domain: "PS", name: "Personnel Security",   practices: 2,  score: compass.identify,  l1: 0, l2: 2 },
      { domain: "RA", name: "Risk Assessment",      practices: 5,  score: compass.identify,  l1: 0, l2: 5 },
      { domain: "CA", name: "Security Assessment",  practices: 9,  score: compass.composite, l1: 0, l2: 9 },
      { domain: "SC", name: "Sys & Comms Protection", practices: 16, score: compass.protect, l1: 2, l2: 16 },
      { domain: "SI", name: "Sys & Info Integrity", practices: 7,  score: compass.detect,    l1: 1, l2: 7 },
    ];

    const coverage = CMMC_DOMAINS.map(d => {
      const pct = d.score / 100;
      const met    = Math.round(d.l2 * pct);
      const status = d.score >= 80 ? "MET" : d.score >= 50 ? "PARTIAL" : "NOT_MET";
      return { ...d, met, not_met: d.l2 - met, status };
    });

    const totalL2    = coverage.reduce((s, d) => s + d.l2, 0);
    const totalMet   = coverage.reduce((s, d) => s + d.met, 0);
    const overallPct = Math.round((totalMet / totalL2) * 100);

    res.json({ domains: coverage, total_l2: totalL2, met: totalMet, coverage_pct: overallPct, composite: compass.composite });
  } catch { res.status(500).json({ error: "cmmc coverage failed" }); }
});

// POST /csc/plan — CSCG: AI posture improvement plan
router.post("/csc/plan", async (_req: Request, res: Response) => {
  await cscTableReady;
  try {
    const compass = await computeCompass();
    const gaps = generateGaps(compass);

    if (gaps.length === 0) {
      return void res.json({
        plan: "Posture is strong — no critical gaps detected. Continue monitoring via OTW dashboard and schedule monthly CSC snapshots.",
        gaps_addressed: 0,
        composite: compass.composite,
        receipt_crta: buildCrta({ type: "CSCG", composite: compass.composite }),
      });
    }

    const cscEp  = resolveOpenAICompatEndpoint();

    const gapSummary = gaps
      .sort((a, b) => b.severity - a.severity)
      .slice(0, 8)
      .map(g => `[${g.csf_function}/${g.practice_id}] ${g.gap_desc}`)
      .join("\n");

    const scoreProfile = `ID:${compass.identify} PR:${compass.protect} DE:${compass.detect} RS:${compass.respond} RC:${compass.recover} (composite:${compass.composite})`;

    let plan: string;
    if (cscEp.isLocal || cscEp.apiKey) {
      const r = await fetch(`${cscEp.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${cscEp.apiKey}` },
        body: JSON.stringify({
          model: cscEp.model,
          max_tokens: 700,
          messages: [
            { role: "system", content: "You are a CMMC Level 2 assessor and NIST CSF expert. Write concise, numbered posture improvement plans. Lead with the highest-severity gap. Be actionable and specific. 5-8 items max." },
            { role: "user", content: `Current posture: ${scoreProfile}\n\nGaps:\n${gapSummary}\n\nWrite a 5-step posture improvement plan. Number each step. Start each with an action verb.` },
          ],
        }),
      });
      if (!r.ok) throw new Error(`AI ${r.status}`);
      const d = await r.json() as { choices: Array<{ message: { content: string } }> };
      plan = d.choices?.[0]?.message?.content ?? "Plan generation failed.";
    } else {
      // Fallback — deterministic plan from gaps
      plan = gaps
        .sort((a, b) => b.severity - a.severity)
        .slice(0, 5)
        .map((g, i) => `${i + 1}. [${g.practice_id}] ${g.remediation}`)
        .join("\n");
    }

    const crta = buildCrta({ type: "CSCG", composite: compass.composite, gaps: gaps.length });
    res.json({ plan, gaps_addressed: gaps.length, composite: compass.composite, score_profile: scoreProfile, receipt_crta: crta });
  } catch (err) {
    res.status(500).json({ error: "plan failed: " + (err as Error).message });
  }
});

// POST /csc/report — CSCI: generate JSON posture report
router.post("/csc/report", async (req: Request, res: Response) => {
  await cscTableReady;
  try {
    const compass    = await computeCompass();
    const gaps       = generateGaps(compass);
    const snapshotId = `CSC-RPT-${Date.now()}`;
    const crta       = buildCrta({ snapshotId, composite: compass.composite, gaps: gaps.length });
    const level      = compass.composite >= 80 ? "STRONG" : compass.composite >= 60 ? "ADEQUATE" : compass.composite >= 40 ? "DEVELOPING" : "DEFICIENT";

    const report = {
      report_id:     snapshotId,
      generated_at:  new Date().toISOString(),
      posture_level: level,
      composite_score: compass.composite,
      receipt_crta:  crta,
      nist_csf: {
        identify: { score: compass.identify, function: "IDENTIFY" },
        protect:  { score: compass.protect,  function: "PROTECT" },
        detect:   { score: compass.detect,   function: "DETECT" },
        respond:  { score: compass.respond,  function: "RESPOND" },
        recover:  { score: compass.recover,  function: "RECOVER" },
      },
      telemetry: {
        active_threats: compass.threat_count,
        acked_threats:  compass.acked_count,
        lna_devices:    compass.lna_devices,
        hnl_events_24h: compass.hnl_events,
        bbw_loot:       compass.bbw_loot,
      },
      gaps: gaps.length,
      top_gaps: gaps.sort((a, b) => b.severity - a.severity).slice(0, 5),
      regulatory_framework: "NIST CSF 2.0 | CMMC L2 | IEC 62443-2-1 | EO 14028",
      family: "FAM-CSC · GP-NP-147",
    };

    // Fire a posture email if admin configured and composite < 60
    if (compass.composite < 60 && process.env.GMAIL_EMAIL) {
      sendMail({
        to: process.env.GMAIL_EMAIL,
        subject: `[CSC POSTURE ALERT] Composite score ${compass.composite}/100 — ${level}`,
        text: `Compass Report ${snapshotId}\n\nComposite: ${compass.composite}/100 (${level})\nID:${compass.identify} PR:${compass.protect} DE:${compass.detect} RS:${compass.respond} RC:${compass.recover}\n\nTop gaps: ${gaps.slice(0,3).map(g => g.gap_desc).join('; ')}\n\nView compass: /csc-dashboard\n\nGuardian Posse · CSC · ${new Date().toISOString()}`,
      }).catch(() => {});
    }

    res.setHeader("Content-Disposition", `attachment; filename="csc-report-${Date.now()}.json"`);
    res.json(report);
  } catch (err) {
    res.status(500).json({ error: "report failed: " + (err as Error).message });
  }
});

// GET /csc/crosswalk — CSCJ: regulatory crosswalk table
router.get("/csc/crosswalk", (_req: Request, res: Response) => {
  res.json({
    crosswalk: CROSSWALK,
    frameworks: ["NIST CSF 2.0", "CMMC L2", "IEC 62443", "EO 14028"],
    note: "Each CSF sub-category maps to aligned controls across all four frameworks simultaneously.",
    receipt_crta: buildCrta({ type: "CSCJ" }),
  });
});

// GET /csc/feed — CSCC: SSE live compass stream
router.get("/csc/feed", (req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  res.write(`event: connected\ndata: ${JSON.stringify({ ts: new Date().toISOString(), family: "FAM-CSC" })}\n\n`);
  cscSseClients.add(res);
  const hb = setInterval(() => { try { res.write(`: hb\n\n`); } catch { /* closed */ } }, 20_000);
  req.on("close", () => { clearInterval(hb); cscSseClients.delete(res); });
});

export default router;
