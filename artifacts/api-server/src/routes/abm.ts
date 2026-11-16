import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-ABM — Adversarial Behavior Monitor  GP-#2625–#2634 · GP-NP-169
 * ─────────────────────────────────────────────────────────────────────────────
 * Sovereign threat-behavior analysis engine: ATT&CK technique library (20
 * seeded techniques), adversary emulation planner, behavioral rule engine
 * (10 detection rules), hunt hypothesis builder, purple team tracker,
 * red team finding log, deception technology monitor (honeypot traps),
 * adversarial dwell-time analytics, behavior-based alert correlation,
 * CRTA-sealed adversarial behavior evidence bundle.
 *
 * Inventions:
 *   ABMA (GP-#2625) ATT&CK Technique Library         — 20 seeded T-codes
 *   ABMB (GP-#2626) Adversary Emulation Planner      — emulation scenario runner
 *   ABMC (GP-#2627) Behavioral Detection Rule Engine — 10 seeded detection rules
 *   ABMD (GP-#2628) Hunt Hypothesis Builder          — hypothesis + evidence log
 *   ABME (GP-#2629) Purple Team Tracker              — red/blue/outcome log
 *   ABMF (GP-#2630) Red Team Finding Log             — finding + CVSS + technique
 *   ABMG (GP-#2631) Deception Technology Monitor     — honeypot trap + access log
 *   ABMH (GP-#2632) Dwell-Time Analytics             — attacker timeline tracker
 *   ABMI (GP-#2633) Behavior-Based Alert Correlator  — multi-event rule correlation
 *   ABMJ (GP-#2634) Adversarial Evidence Bundle      — CRTA-sealed report
 *   ABMQ-CR         CRTA-sealed adversarial receipt
 *
 * Regulatory: MITRE ATT&CK v14, NIST SP 800-115 (Security Testing),
 *   NIST SP 800-53 CA-8 (Penetration Testing), CMMC L2 CA.2.158,
 *   CISA Adversarial Tactics Reference, DoD Cyber Red Team methodology.
 *
 * Patent: GP-NP-169 (preparing). TOTAL_INVENTIONS = 1,339+ (adding 10).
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
  return `ABM-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── ABMA: seeded ATT&CK techniques (20 representative) ───────────────────────
const ATTACK_TECHNIQUES: { id: string; name: string; tactic: string; platform: string; detection: string }[] = [
  { id: "T1566.001", name: "Spearphishing Attachment",           tactic: "Initial Access",     platform: "Windows,Linux,macOS", detection: "Email gateway analysis, attachment sandbox" },
  { id: "T1059.001", name: "PowerShell",                         tactic: "Execution",          platform: "Windows",             detection: "PowerShell logging, Script Block Logging" },
  { id: "T1078",     name: "Valid Accounts",                     tactic: "Defense Evasion",    platform: "Windows,Linux,macOS", detection: "Anomalous auth events, impossible travel" },
  { id: "T1548.002", name: "Bypass User Account Control",        tactic: "Privilege Escalation",platform: "Windows",            detection: "UAC event logs, registry monitor" },
  { id: "T1055",     name: "Process Injection",                  tactic: "Defense Evasion",    platform: "Windows,Linux",       detection: "API call hooking, memory forensics" },
  { id: "T1003.001", name: "LSASS Memory Dumping",              tactic: "Credential Access",  platform: "Windows",             detection: "LSASS access event 4656, Mimikatz signatures" },
  { id: "T1018",     name: "Remote System Discovery",            tactic: "Discovery",          platform: "Windows,Linux,macOS", detection: "Network scanning detection, ARP monitoring" },
  { id: "T1021.001", name: "Remote Desktop Protocol",            tactic: "Lateral Movement",   platform: "Windows",             detection: "RDP event ID 4624, unusual auth" },
  { id: "T1041",     name: "Exfiltration Over C2 Channel",      tactic: "Exfiltration",       platform: "Windows,Linux,macOS", detection: "Large outbound transfers, DLP rules" },
  { id: "T1486",     name: "Data Encrypted for Impact",          tactic: "Impact",             platform: "Windows,Linux,macOS", detection: "File change rate anomaly, volume shadow delete" },
  { id: "T1190",     name: "Exploit Public-Facing Application",  tactic: "Initial Access",     platform: "Windows,Linux,macOS", detection: "WAF alerts, vuln scanner, exploit signatures" },
  { id: "T1136.001", name: "Create Local Account",              tactic: "Persistence",        platform: "Windows,Linux,macOS", detection: "Account creation events 4720/useradd" },
  { id: "T1053.005", name: "Scheduled Task/Job: Schtasks",      tactic: "Persistence",        platform: "Windows",             detection: "Schtasks creation event 4698" },
  { id: "T1112",     name: "Modify Registry",                    tactic: "Defense Evasion",    platform: "Windows",             detection: "Registry modification events 4657" },
  { id: "T1027",     name: "Obfuscated Files or Information",    tactic: "Defense Evasion",    platform: "Windows,Linux,macOS", detection: "Entropy analysis, base64/XOR heuristics" },
  { id: "T1083",     name: "File and Directory Discovery",       tactic: "Discovery",          platform: "Windows,Linux,macOS", detection: "File system access burst detection" },
  { id: "T1071.001", name: "Web Protocols C2",                  tactic: "C2",                 platform: "Windows,Linux,macOS", detection: "Beaconing detection, JA3 fingerprint" },
  { id: "T1562.001", name: "Disable or Modify Security Tools",  tactic: "Defense Evasion",    platform: "Windows,Linux",       detection: "Security product stop event, AV disable" },
  { id: "T1046",     name: "Network Service Scanning",           tactic: "Discovery",          platform: "Windows,Linux,macOS", detection: "Port scan detection, connection burst" },
  { id: "T1087.001", name: "Account Discovery: Local",          tactic: "Discovery",          platform: "Windows,Linux,macOS", detection: "net user/getent passwd execution" },
];

// ── ABMC: seeded detection rules ──────────────────────────────────────────────
const DETECTION_RULES: { rule_id: string; name: string; technique_id: string; severity: string; logic: string }[] = [
  { rule_id: "ABM-RULE-001", name: "PowerShell Encoded Command",        technique_id: "T1059.001", severity: "high",     logic: "CommandLine CONTAINS '-enc' OR '-EncodedCommand'" },
  { rule_id: "ABM-RULE-002", name: "LSASS Access by Non-System Process",technique_id: "T1003.001", severity: "critical", logic: "TargetImage == 'lsass.exe' AND SourceImage NOT IN system_list" },
  { rule_id: "ABM-RULE-003", name: "Suspicious RDP Lateral Movement",   technique_id: "T1021.001", severity: "high",     logic: "EventID == 4624 AND LogonType == 10 AND SourceIP NOT IN trusted_subnets" },
  { rule_id: "ABM-RULE-004", name: "Volume Shadow Copy Deletion",       technique_id: "T1486",     severity: "critical", logic: "CommandLine CONTAINS 'vssadmin delete shadows' OR 'wmic shadowcopy delete'" },
  { rule_id: "ABM-RULE-005", name: "New Local Admin Account Created",   technique_id: "T1136.001", severity: "high",     logic: "EventID == 4720 AND UserAddedToGroup CONTAINS 'Administrators'" },
  { rule_id: "ABM-RULE-006", name: "Suspicious Scheduled Task Creation",technique_id: "T1053.005", severity: "medium",   logic: "EventID == 4698 AND TaskCommand NOT IN approved_tasks" },
  { rule_id: "ABM-RULE-007", name: "Security Tool Disabled",            technique_id: "T1562.001", severity: "critical", logic: "Service STOPPED AND ServiceName IN av_edr_list" },
  { rule_id: "ABM-RULE-008", name: "Outbound Data Burst",              technique_id: "T1041",     severity: "high",     logic: "OutboundBytes > 100MB AND Destination NOT IN approved_hosts WITHIN 5m" },
  { rule_id: "ABM-RULE-009", name: "Network Reconnaissance Burst",     technique_id: "T1046",     severity: "medium",   logic: "UniqueDestinationPorts > 50 FROM same SourceIP WITHIN 1m" },
  { rule_id: "ABM-RULE-010", name: "UAC Bypass via Registry",          technique_id: "T1548.002", severity: "high",     logic: "RegistryKey CONTAINS 'HKCU\\Software\\Classes\\' AND Value CONTAINS 'cmd.exe'" },
];

// ── Table bootstrap ───────────────────────────────────────────────────────────
export const abmTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS abm_emulation_plans (
        id              SERIAL PRIMARY KEY,
        plan_id         TEXT NOT NULL UNIQUE,
        name            TEXT NOT NULL,
        threat_actor    TEXT,
        objectives      TEXT[],
        techniques      TEXT[],
        phase           TEXT NOT NULL DEFAULT 'planning',  -- planning|reconnaissance|execution|post-ex|reporting
        outcome         TEXT,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS abm_hunt_hypotheses (
        id              SERIAL PRIMARY KEY,
        hypothesis_id   TEXT NOT NULL UNIQUE,
        title           TEXT NOT NULL,
        technique_id    TEXT,
        assumption      TEXT NOT NULL,
        data_sources    TEXT[],
        status          TEXT NOT NULL DEFAULT 'open',  -- open|in_progress|confirmed|negated
        evidence_log    JSONB DEFAULT '[]',
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS abm_purple_team_logs (
        id              SERIAL PRIMARY KEY,
        log_id          TEXT NOT NULL UNIQUE,
        exercise_name   TEXT NOT NULL,
        technique_id    TEXT,
        red_action      TEXT,
        blue_detection  TEXT,
        outcome         TEXT NOT NULL DEFAULT 'missed',  -- detected|missed|partial|blocked
        improvement     TEXT,
        receipt_crta    TEXT,
        logged_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS abm_red_team_findings (
        id              SERIAL PRIMARY KEY,
        finding_id      TEXT NOT NULL UNIQUE,
        technique_id    TEXT,
        title           TEXT NOT NULL,
        severity        TEXT NOT NULL DEFAULT 'medium',
        cvss_score      NUMERIC(4,1),
        affected_systems TEXT[],
        description     TEXT,
        remediation     TEXT,
        status          TEXT NOT NULL DEFAULT 'open',  -- open|remediated|accepted|risk_accepted
        receipt_crta    TEXT,
        found_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS abm_honeypot_events (
        id              SERIAL PRIMARY KEY,
        event_id        TEXT NOT NULL UNIQUE,
        trap_name       TEXT NOT NULL,
        trap_type       TEXT NOT NULL DEFAULT 'file',  -- file|credential|network|api|host
        accessor_ip     TEXT,
        accessor_agent  TEXT,
        technique_id    TEXT,
        payload_hash    TEXT,
        receipt_crta    TEXT,
        triggered_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS abm_dwell_records (
        id              SERIAL PRIMARY KEY,
        incident_id     TEXT NOT NULL UNIQUE,
        initial_access  TIMESTAMPTZ,
        first_detected  TIMESTAMPTZ,
        contained       TIMESTAMPTZ,
        dwell_days      INTEGER,
        techniques_used TEXT[],
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS abm_alert_correlations (
        id              SERIAL PRIMARY KEY,
        correlation_id  TEXT NOT NULL UNIQUE,
        rule_id         TEXT NOT NULL,
        matched_events  JSONB DEFAULT '[]',
        score           INTEGER DEFAULT 0 CHECK (score BETWEEN 0 AND 100),
        verdict         TEXT NOT NULL DEFAULT 'pending',  -- pending|true_positive|false_positive|escalated
        receipt_crta    TEXT,
        correlated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS abm_plans_phase_idx       ON abm_emulation_plans (phase);
      CREATE INDEX IF NOT EXISTS abm_hypotheses_status_idx ON abm_hunt_hypotheses (status);
      CREATE INDEX IF NOT EXISTS abm_purple_outcome_idx    ON abm_purple_team_logs (outcome);
      CREATE INDEX IF NOT EXISTS abm_findings_severity_idx ON abm_red_team_findings (severity, status);
      CREATE INDEX IF NOT EXISTS abm_honeypot_trap_idx     ON abm_honeypot_events (trap_name);
      CREATE INDEX IF NOT EXISTS abm_dwell_incident_idx    ON abm_dwell_records (incident_id);
      CREATE INDEX IF NOT EXISTS abm_corr_rule_idx         ON abm_alert_correlations (rule_id);
    `);
    console.log("[ABM] tables ready");
  } catch (err) {
    console.error("[ABM] table bootstrap error:", err);
  }
})();

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/abm/spec", (_req, res) => {
  res.json({
    family: "FAM-ABM", name: "Adversarial Behavior Monitor", patent: "GP-NP-169 (preparing)",
    inventions: [
      { id: "ABMA", gp: "GP-#2625", name: "ATT&CK Technique Library",        route: "GET /abm/techniques" },
      { id: "ABMB", gp: "GP-#2626", name: "Adversary Emulation Planner",     route: "GET/POST /abm/plans" },
      { id: "ABMC", gp: "GP-#2627", name: "Behavioral Detection Rule Engine", route: "GET /abm/rules" },
      { id: "ABMD", gp: "GP-#2628", name: "Hunt Hypothesis Builder",          route: "GET/POST /abm/hypotheses" },
      { id: "ABME", gp: "GP-#2629", name: "Purple Team Tracker",              route: "GET/POST /abm/purple" },
      { id: "ABMF", gp: "GP-#2630", name: "Red Team Finding Log",             route: "GET/POST /abm/findings" },
      { id: "ABMG", gp: "GP-#2631", name: "Deception Technology Monitor",     route: "GET/POST /abm/honeypot" },
      { id: "ABMH", gp: "GP-#2632", name: "Dwell-Time Analytics",             route: "GET/POST /abm/dwell" },
      { id: "ABMI", gp: "GP-#2633", name: "Behavior-Based Alert Correlator",  route: "GET/POST /abm/correlations" },
      { id: "ABMJ", gp: "GP-#2634", name: "Adversarial Evidence Bundle",      route: "GET /abm/evidence" },
    ],
    attack_techniques: ATTACK_TECHNIQUES.length,
    detection_rules: DETECTION_RULES.length,
    regulatory: ["MITRE ATT&CK v14","NIST SP 800-115","NIST SP 800-53 CA-8","CMMC L2 CA.2.158"],
  });
});

// ABMA: technique library
router.get("/abm/techniques", (req: Request, res: Response) => {
  const tactic  = req.query.tactic as string | undefined;
  const search  = (req.query.search as string | undefined)?.toLowerCase();
  let result = ATTACK_TECHNIQUES;
  if (tactic)  result = result.filter(t => t.tactic.toLowerCase().includes(tactic.toLowerCase()));
  if (search)  result = result.filter(t => t.name.toLowerCase().includes(search) || t.id.toLowerCase().includes(search));
  const tactics: Record<string, number> = {};
  ATTACK_TECHNIQUES.forEach(t => { tactics[t.tactic] = (tactics[t.tactic] ?? 0) + 1; });
  res.json({ techniques: result, total: result.length, by_tactic: tactics });
});

// ABMB: emulation plans
router.post("/abm/plans", async (req: Request, res: Response) => {
  await abmTableReady;
  const { name, threat_actor, objectives = [], techniques = [] } = req.body as {
    name?: string; threat_actor?: string; objectives?: string[]; techniques?: string[];
  };
  if (!name) return void res.status(400).json({ error: "name required" });
  const planId = `PLAN-${Date.now()}`;
  const crta   = buildCrta({ planId, name, actor: threat_actor });
  try {
    await pool.query(`
      INSERT INTO abm_emulation_plans (plan_id, name, threat_actor, objectives, techniques, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6)`,
      [planId, name, threat_actor ?? null, objectives, techniques, crta]
    );
    res.json({ plan_id: planId, name, threat_actor, technique_count: techniques.length, receipt_crta: crta });
  } catch { res.status(500).json({ error: "plan creation failed" }); }
});

router.get("/abm/plans", async (_req: Request, res: Response) => {
  await abmTableReady;
  try {
    const r = await pool.query(`SELECT * FROM abm_emulation_plans ORDER BY created_at DESC LIMIT 20`);
    res.json({ plans: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

router.patch("/abm/plans/:id", async (req: Request, res: Response) => {
  await abmTableReady;
  const { phase, outcome } = req.body as { phase?: string; outcome?: string };
  const crta = buildCrta({ type: "ABMB-update", planId: req.params.id, phase });
  try {
    await pool.query(
      `UPDATE abm_emulation_plans SET phase=COALESCE($1,phase), outcome=COALESCE($2,outcome), updated_at=NOW(), receipt_crta=$3 WHERE plan_id=$4`,
      [phase ?? null, outcome ?? null, crta, req.params.id]
    );
    res.json({ ok: true, plan_id: req.params.id, phase, receipt_crta: crta });
  } catch { res.status(500).json({ error: "update failed" }); }
});

// ABMC: detection rules
router.get("/abm/rules", (req: Request, res: Response) => {
  const severity = (req.query.severity as string | undefined)?.toLowerCase();
  let result = DETECTION_RULES;
  if (severity) result = result.filter(r => r.severity === severity);
  res.json({ rules: result, total: result.length });
});

// ABMD: hunt hypotheses
router.post("/abm/hypotheses", async (req: Request, res: Response) => {
  await abmTableReady;
  const { title, technique_id, assumption, data_sources = [] } = req.body as {
    title?: string; technique_id?: string; assumption?: string; data_sources?: string[];
  };
  if (!title || !assumption) return void res.status(400).json({ error: "title and assumption required" });
  const hypId = `HYP-${Date.now()}`;
  const crta  = buildCrta({ hypId, techniqueId: technique_id });
  try {
    await pool.query(`
      INSERT INTO abm_hunt_hypotheses (hypothesis_id, title, technique_id, assumption, data_sources, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6)`,
      [hypId, title, technique_id ?? null, assumption, data_sources, crta]
    );
    res.json({ hypothesis_id: hypId, title, technique_id, status: "open", receipt_crta: crta });
  } catch { res.status(500).json({ error: "hypothesis creation failed" }); }
});

router.get("/abm/hypotheses", async (_req: Request, res: Response) => {
  await abmTableReady;
  try {
    const r = await pool.query(`SELECT * FROM abm_hunt_hypotheses ORDER BY created_at DESC LIMIT 20`);
    res.json({ hypotheses: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

router.patch("/abm/hypotheses/:id", async (req: Request, res: Response) => {
  await abmTableReady;
  const { status, evidence } = req.body as { status?: string; evidence?: object };
  const crta = buildCrta({ type: "ABMD-update", hypId: req.params.id, status });
  try {
    await pool.query(
      `UPDATE abm_hunt_hypotheses SET status=COALESCE($1,status), evidence_log=CASE WHEN $2::jsonb IS NOT NULL THEN evidence_log || $2::jsonb ELSE evidence_log END, receipt_crta=$3 WHERE hypothesis_id=$4`,
      [status ?? null, evidence ? JSON.stringify(evidence) : null, crta, req.params.id]
    );
    res.json({ ok: true, hypothesis_id: req.params.id, status, receipt_crta: crta });
  } catch { res.status(500).json({ error: "update failed" }); }
});

// ABME: purple team
router.post("/abm/purple", async (req: Request, res: Response) => {
  await abmTableReady;
  const { exercise_name, technique_id, red_action, blue_detection, outcome = "missed", improvement } = req.body as {
    exercise_name?: string; technique_id?: string; red_action?: string; blue_detection?: string; outcome?: string; improvement?: string;
  };
  if (!exercise_name || !red_action) return void res.status(400).json({ error: "exercise_name and red_action required" });
  const logId = `PT-${Date.now()}`;
  const crta  = buildCrta({ logId, techniqueId: technique_id, outcome });
  try {
    await pool.query(`
      INSERT INTO abm_purple_team_logs (log_id, exercise_name, technique_id, red_action, blue_detection, outcome, improvement, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [logId, exercise_name, technique_id ?? null, red_action, blue_detection ?? null, outcome, improvement ?? null, crta]
    );
    res.json({ log_id: logId, exercise_name, outcome, receipt_crta: crta });
  } catch { res.status(500).json({ error: "log creation failed" }); }
});

router.get("/abm/purple", async (_req: Request, res: Response) => {
  await abmTableReady;
  try {
    const r = await pool.query(`SELECT * FROM abm_purple_team_logs ORDER BY logged_at DESC LIMIT 30`);
    const detected = r.rows.filter((l: { outcome: string }) => l.outcome === "detected").length;
    const missed   = r.rows.filter((l: { outcome: string }) => l.outcome === "missed").length;
    const detRate  = r.rowCount! > 0 ? Math.round(detected / r.rowCount! * 100) : 0;
    res.json({ logs: r.rows, detection_rate_pct: detRate, detected, missed });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ABMF: red team findings
router.post("/abm/findings", async (req: Request, res: Response) => {
  await abmTableReady;
  const { technique_id, title, severity = "medium", cvss_score, affected_systems = [], description, remediation } = req.body as {
    technique_id?: string; title?: string; severity?: string; cvss_score?: number;
    affected_systems?: string[]; description?: string; remediation?: string;
  };
  if (!title) return void res.status(400).json({ error: "title required" });
  const findId = `RTF-${Date.now()}`;
  const crta   = buildCrta({ findId, techniqueId: technique_id, severity });
  try {
    await pool.query(`
      INSERT INTO abm_red_team_findings (finding_id, technique_id, title, severity, cvss_score, affected_systems, description, remediation, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [findId, technique_id ?? null, title, severity, cvss_score ?? null, affected_systems, description ?? null, remediation ?? null, crta]
    );
    res.json({ finding_id: findId, title, severity, receipt_crta: crta, nist_ref: "SP 800-53 CA-8 (Penetration Testing)" });
  } catch { res.status(500).json({ error: "finding creation failed" }); }
});

router.get("/abm/findings", async (req: Request, res: Response) => {
  await abmTableReady;
  const severity = req.query.severity as string | undefined;
  try {
    const r = await pool.query(
      `SELECT * FROM abm_red_team_findings ${severity ? "WHERE severity=$1" : ""} ORDER BY severity DESC, found_at DESC LIMIT 20`,
      severity ? [severity] : []
    );
    res.json({ findings: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ABMG: honeypot
router.post("/abm/honeypot", async (req: Request, res: Response) => {
  await abmTableReady;
  const { trap_name, trap_type = "file", accessor_ip, accessor_agent, technique_id, payload_hash } = req.body as {
    trap_name?: string; trap_type?: string; accessor_ip?: string; accessor_agent?: string; technique_id?: string; payload_hash?: string;
  };
  if (!trap_name) return void res.status(400).json({ error: "trap_name required" });
  const evtId = `HPT-${Date.now()}`;
  const crta  = buildCrta({ evtId, trapName: trap_name, accessorIp: accessor_ip });
  try {
    await pool.query(`
      INSERT INTO abm_honeypot_events (event_id, trap_name, trap_type, accessor_ip, accessor_agent, technique_id, payload_hash, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [evtId, trap_name, trap_type, accessor_ip ?? null, accessor_agent ?? null, technique_id ?? null, payload_hash ?? null, crta]
    );
    res.json({ event_id: evtId, trap_name, trap_type, receipt_crta: crta });
  } catch { res.status(500).json({ error: "honeypot event failed" }); }
});

router.get("/abm/honeypot", async (_req: Request, res: Response) => {
  await abmTableReady;
  try {
    const r = await pool.query(`SELECT * FROM abm_honeypot_events ORDER BY triggered_at DESC LIMIT 20`);
    const byTrap: Record<string, number> = {};
    r.rows.forEach((e: { trap_name: string }) => { byTrap[e.trap_name] = (byTrap[e.trap_name] ?? 0) + 1; });
    res.json({ events: r.rows, by_trap: byTrap });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ABMH: dwell-time
router.post("/abm/dwell", async (req: Request, res: Response) => {
  await abmTableReady;
  const { incident_id, initial_access, first_detected, contained, techniques_used = [] } = req.body as {
    incident_id?: string; initial_access?: string; first_detected?: string; contained?: string; techniques_used?: string[];
  };
  const incId = incident_id ?? `INC-${Date.now()}`;
  const crta  = buildCrta({ incId, firstDetected: first_detected });
  try {
    await pool.query(`
      INSERT INTO abm_dwell_records (incident_id, initial_access, first_detected, contained, techniques_used, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6)
      ON CONFLICT (incident_id) DO UPDATE SET first_detected=COALESCE($3,abm_dwell_records.first_detected), contained=COALESCE($4,abm_dwell_records.contained)`,
      [incId, initial_access ?? null, first_detected ?? null, contained ?? null, techniques_used, crta]
    );
    res.json({ incident_id: incId, initial_access, first_detected, receipt_crta: crta });
  } catch { res.status(500).json({ error: "dwell record failed" }); }
});

router.get("/abm/dwell", async (_req: Request, res: Response) => {
  await abmTableReady;
  try {
    const r = await pool.query(`SELECT *, EXTRACT(DAY FROM (COALESCE(first_detected,NOW()) - COALESCE(initial_access,NOW()))) AS dwell_days_computed FROM abm_dwell_records ORDER BY created_at DESC LIMIT 20`);
    const avg = r.rows.length > 0 ? Math.round(r.rows.reduce((acc: number, x: { dwell_days_computed?: string }) => acc + Number(x.dwell_days_computed ?? 0), 0) / r.rows.length) : 0;
    res.json({ records: r.rows, avg_dwell_days: avg });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ABMI: correlations
router.post("/abm/correlations", async (req: Request, res: Response) => {
  await abmTableReady;
  const { rule_id, matched_events = [], score = 0 } = req.body as { rule_id?: string; matched_events?: object[]; score?: number };
  if (!rule_id) return void res.status(400).json({ error: "rule_id required" });
  const corrId = `CORR-${Date.now()}`;
  const crta   = buildCrta({ corrId, ruleId: rule_id, score });
  try {
    await pool.query(`
      INSERT INTO abm_alert_correlations (correlation_id, rule_id, matched_events, score, receipt_crta)
      VALUES ($1,$2,$3,$4,$5)`,
      [corrId, rule_id, JSON.stringify(matched_events), score, crta]
    );
    const verdict = score >= 80 ? "escalated" : score >= 50 ? "true_positive" : "pending";
    res.json({ correlation_id: corrId, rule_id, score, verdict, receipt_crta: crta });
  } catch { res.status(500).json({ error: "correlation creation failed" }); }
});

router.get("/abm/correlations", async (_req: Request, res: Response) => {
  await abmTableReady;
  try {
    const r = await pool.query(`SELECT c.*, r.rule_id FROM abm_alert_correlations c LEFT JOIN (SELECT DISTINCT rule_id FROM abm_alert_correlations) r ON r.rule_id=c.rule_id ORDER BY c.correlated_at DESC LIMIT 20`);
    res.json({ correlations: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// ABMJ: evidence bundle
router.get("/abm/evidence", async (_req: Request, res: Response) => {
  await abmTableReady;
  try {
    const [plans, hyps, purple, findings, honeypot, dwell] = await Promise.all([
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM abm_emulation_plans`),
      pool.query<{ open: string; confirmed: string }>(`SELECT SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open, SUM(CASE WHEN status='confirmed' THEN 1 ELSE 0 END) AS confirmed FROM abm_hunt_hypotheses`),
      pool.query<{ detected: string; missed: string }>(`SELECT SUM(CASE WHEN outcome='detected' THEN 1 ELSE 0 END) AS detected, SUM(CASE WHEN outcome='missed' THEN 1 ELSE 0 END) AS missed FROM abm_purple_team_logs`),
      pool.query<{ total: string; crit: string }>(`SELECT COUNT(*) AS total, SUM(CASE WHEN severity='critical' THEN 1 ELSE 0 END) AS crit FROM abm_red_team_findings WHERE status='open'`),
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM abm_honeypot_events`),
      pool.query<{ avg: string }>(`SELECT ROUND(AVG(EXTRACT(DAY FROM (COALESCE(first_detected,NOW()) - COALESCE(initial_access,NOW())))),1) AS avg FROM abm_dwell_records`),
    ]);
    const det = Number(purple.rows[0]?.detected ?? 0);
    const mis = Number(purple.rows[0]?.missed ?? 0);
    const crta = buildCrta({ type: "ABMJ" });
    res.json({
      bundle_id: `EVID-ABM-${Date.now()}`,
      summary: {
        emulation_plans: Number(plans.rows[0]?.total ?? 0),
        open_hypotheses: Number(hyps.rows[0]?.open ?? 0),
        confirmed_hypotheses: Number(hyps.rows[0]?.confirmed ?? 0),
        purple_team_detection_rate_pct: (det + mis) > 0 ? Math.round(det / (det + mis) * 100) : 0,
        open_red_team_findings: Number(findings.rows[0]?.total ?? 0),
        critical_findings: Number(findings.rows[0]?.crit ?? 0),
        honeypot_triggers: Number(honeypot.rows[0]?.total ?? 0),
        avg_dwell_days: Number(dwell.rows[0]?.avg ?? 0),
      },
      attack_techniques: ATTACK_TECHNIQUES.length,
      detection_rules: DETECTION_RULES.length,
      regulatory_refs: ["MITRE ATT&CK v14","NIST SP 800-115","NIST SP 800-53 CA-8","CMMC L2 CA.2.158"],
      bundle_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence failed" }); }
});

// Stats
router.get("/abm/stats", async (_req: Request, res: Response) => {
  await abmTableReady;
  try {
    const [plans, hyps, findings, honeypot] = await Promise.all([
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM abm_emulation_plans`),
      pool.query<{ confirmed: string; negated: string }>(`SELECT SUM(CASE WHEN status='confirmed' THEN 1 ELSE 0 END) AS confirmed, SUM(CASE WHEN status='negated' THEN 1 ELSE 0 END) AS negated FROM abm_hunt_hypotheses`),
      pool.query<{ open: string; critical: string }>(`SELECT SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open, SUM(CASE WHEN severity='critical' AND status='open' THEN 1 ELSE 0 END) AS critical FROM abm_red_team_findings`),
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM abm_honeypot_events`),
    ]);
    res.json({
      emulation_plans: Number(plans.rows[0]?.total ?? 0),
      confirmed_hypotheses: Number(hyps.rows[0]?.confirmed ?? 0),
      negated_hypotheses: Number(hyps.rows[0]?.negated ?? 0),
      open_findings: Number(findings.rows[0]?.open ?? 0),
      critical_open_findings: Number(findings.rows[0]?.critical ?? 0),
      honeypot_triggers: Number(honeypot.rows[0]?.total ?? 0),
      seeded_techniques: ATTACK_TECHNIQUES.length,
      detection_rules: DETECTION_RULES.length,
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
