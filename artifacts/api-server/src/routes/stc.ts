import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-STC — Sovereign Threat Classifier  GP-#2425–#2434 · GP-NP-149
 * ─────────────────────────────────────────────────────────────────────────────
 * Machine-learning-lite threat classification layer: maps OTW/HNL/BBW threats
 * to MITRE ATT&CK tactics + techniques, assigns Lockheed Martin kill-chain
 * stage, routes to NIST SP 800-61 Rev 2 response playbooks, correlates related
 * threats into named incidents, and produces CRTA-sealed classification evidence
 * bundles for compliance submissions.
 *
 * Inventions:
 *   STCA (GP-#2425) Threat Classifier          — signature→ATT&CK tactic mapper
 *   STCB (GP-#2426) Kill Chain Mapper          — Lockheed Martin 7-stage chain
 *   STCC (GP-#2427) Pattern Recognition Engine — regex+AI hybrid matching
 *   STCD (GP-#2428) Playbook Router            — threat class → playbook selector
 *   STCE (GP-#2429) Playbook Library           — 12 SP 800-61 Rev 2 playbooks
 *   STCF (GP-#2430) Classification Archive     — searchable classification history
 *   STCG (GP-#2431) Auto-Triage Gate           — threshold → escalate vs queue
 *   STCH (GP-#2432) ATT&CK Navigator Export    — classification → layer JSON
 *   STCI (GP-#2433) Threat Correlation Engine  — groups threats into incidents
 *   STCJ (GP-#2434) Classification Evidence Bundle — CRTA-sealed receipt
 *   STCQ-CR         CRTA-sealed classification receipt
 *
 * All routes mount inside protectedRouter (Clerk auth).
 *
 * Regulatory: NIST SP 800-61 Rev 2 (incident handling), NIST SP 800-53
 *   IR-4/IR-5/IR-6/SI-3/SI-4, CMMC L2 IR.3.098/SI.3.218/AU.3.045,
 *   MITRE ATT&CK v14, Lockheed Martin Cyber Kill Chain (2011).
 *
 * Patent: GP-NP-149 (preparing). TOTAL_INVENTIONS = 1,139+ (adding 10).
 */

import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import { pool } from "@workspace/db";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";

const router = Router();

// ── Helpers ───────────────────────────────────────────────────────────────────

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function buildCrta(data: object): string {
  const payload = JSON.stringify({ ...data, ts: new Date().toISOString() });
  return `STC-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── STCA: ATT&CK Tactic Classifier ───────────────────────────────────────────

interface AttackMapping {
  tactic: string;
  tacticId: string;
  technique: string;
  techniqueId: string;
  confidence: number;   // 0–100
}

const ATTACK_PATTERNS: Array<{
  pattern: RegExp;
  tactic: string;
  tacticId: string;
  technique: string;
  techniqueId: string;
}> = [
  // Reconnaissance
  { pattern: /scan|nmap|port.?sweep|host.?discover|banner.?grab/i, tactic: "Reconnaissance", tacticId: "TA0043", technique: "Active Scanning", techniqueId: "T1595" },
  { pattern: /dns.?query|whois|shodan|censys/i, tactic: "Reconnaissance", tacticId: "TA0043", technique: "Gather Victim Network Information", techniqueId: "T1590" },
  // Resource Development
  { pattern: /domain.?reg|infra.?acqui|c2.?setup|command.?control/i, tactic: "Resource Development", tacticId: "TA0042", technique: "Acquire Infrastructure", techniqueId: "T1583" },
  // Initial Access
  { pattern: /phish|spear|credential.?harvest|login.?attempt|brute.?force|password.?spray/i, tactic: "Initial Access", tacticId: "TA0001", technique: "Phishing / Credential Stuffing", techniqueId: "T1566" },
  { pattern: /usb|removable|bashbunny|rubber.?ducky|hid.?attack/i, tactic: "Initial Access", tacticId: "TA0001", technique: "Replication Through Removable Media", techniqueId: "T1091" },
  { pattern: /exploit|vuln|cve-\d{4}|0day|zero.?day/i, tactic: "Initial Access", tacticId: "TA0001", technique: "Exploit Public-Facing Application", techniqueId: "T1190" },
  // Execution
  { pattern: /powershell|cmd\.exe|bash|shell|script.?exec|command.?exec/i, tactic: "Execution", tacticId: "TA0002", technique: "Command and Scripting Interpreter", techniqueId: "T1059" },
  { pattern: /scheduled.?task|cron|at\.exe|startup/i, tactic: "Execution", tacticId: "TA0002", technique: "Scheduled Task/Job", techniqueId: "T1053" },
  // Persistence
  { pattern: /persist|registry|startup|autorun|backdoor|implant/i, tactic: "Persistence", tacticId: "TA0003", technique: "Boot or Logon Autostart Execution", techniqueId: "T1547" },
  // Privilege Escalation
  { pattern: /privesc|privilege.?escal|sudo|token.?imperson|bypass.?uac/i, tactic: "Privilege Escalation", tacticId: "TA0004", technique: "Access Token Manipulation", techniqueId: "T1134" },
  // Defense Evasion
  { pattern: /obfuscat|encode|base64|pack|compress.?payload|av.?bypass|antivirus/i, tactic: "Defense Evasion", tacticId: "TA0005", technique: "Obfuscated Files or Information", techniqueId: "T1027" },
  { pattern: /log.?clear|event.?del|timestamp.?tamper/i, tactic: "Defense Evasion", tacticId: "TA0005", technique: "Indicator Removal", techniqueId: "T1070" },
  // Credential Access
  { pattern: /mimikatz|lsass|credential.?dump|hash.?dump|pass.?hash|kerberoast/i, tactic: "Credential Access", tacticId: "TA0006", technique: "OS Credential Dumping", techniqueId: "T1003" },
  { pattern: /keylog|keystroke|clipboard/i, tactic: "Credential Access", tacticId: "TA0006", technique: "Input Capture", techniqueId: "T1056" },
  // Discovery
  { pattern: /enum|recon|discovery|account.?list|net.?view|arp.?scan|ipconfig/i, tactic: "Discovery", tacticId: "TA0007", technique: "Network Service Discovery", techniqueId: "T1046" },
  // Lateral Movement
  { pattern: /lateral|rdp|smb|psexec|wmi|ssh.?tunnel|pivot/i, tactic: "Lateral Movement", tacticId: "TA0008", technique: "Remote Services", techniqueId: "T1021" },
  // Collection
  { pattern: /collect|exfil.?stage|data.?compres|screen.?capture|loot/i, tactic: "Collection", tacticId: "TA0009", technique: "Data Staged", techniqueId: "T1074" },
  // Command and Control
  { pattern: /beacon|c2|command.?channel|dns.?tunnel|icmp.?tunnel|http.?exfil/i, tactic: "Command and Control", tacticId: "TA0011", technique: "Application Layer Protocol", techniqueId: "T1071" },
  // Exfiltration
  { pattern: /exfil|data.?leak|upload.?external|transfer.?out|ftp.?out/i, tactic: "Exfiltration", tacticId: "TA0010", technique: "Exfiltration Over C2 Channel", techniqueId: "T1041" },
  // Impact
  { pattern: /ransom|encrypt.?files|wipe|destroy|dos|ddos|denial.?service/i, tactic: "Impact", tacticId: "TA0040", technique: "Data Encrypted for Impact", techniqueId: "T1486" },
  { pattern: /defac|deface|tamper|integrity.?violat/i, tactic: "Impact", tacticId: "TA0040", technique: "Defacement", techniqueId: "T1491" },
];

function classifyAttack(text: string): AttackMapping {
  for (const p of ATTACK_PATTERNS) {
    if (p.pattern.test(text)) {
      return { tactic: p.tactic, tacticId: p.tacticId, technique: p.technique, techniqueId: p.techniqueId, confidence: 85 };
    }
  }
  return { tactic: "Unknown", tacticId: "TA0000", technique: "Unknown", techniqueId: "T0000", confidence: 20 };
}

// ── STCB: Kill Chain Mapper ───────────────────────────────────────────────────

const KILL_CHAIN_STAGES: Record<string, { stage: string; index: number; description: string }> = {
  TA0043: { stage: "Reconnaissance",       index: 1, description: "Attacker observes, identifies, selects targets" },
  TA0042: { stage: "Weaponization",        index: 2, description: "Attacker builds exploitable payload / infrastructure" },
  TA0001: { stage: "Delivery",             index: 3, description: "Transmits weapon to the target environment" },
  TA0002: { stage: "Exploitation",         index: 4, description: "Triggers execution on target systems" },
  TA0003: { stage: "Installation",         index: 5, description: "Installs persistent access mechanism" },
  TA0004: { stage: "Exploitation",         index: 4, description: "Escalates privilege post-compromise" },
  TA0005: { stage: "Installation",         index: 5, description: "Evades detection to remain on system" },
  TA0006: { stage: "Exploitation",         index: 4, description: "Harvests credentials for further access" },
  TA0007: { stage: "Reconnaissance",       index: 1, description: "Discovers internal topology post-compromise" },
  TA0008: { stage: "Actions on Objectives",index: 7, description: "Moves laterally toward primary target" },
  TA0009: { stage: "Actions on Objectives",index: 7, description: "Collects target data" },
  TA0011: { stage: "C2",                   index: 6, description: "Maintains command channel to implant" },
  TA0010: { stage: "Actions on Objectives",index: 7, description: "Exfiltrates collected data" },
  TA0040: { stage: "Actions on Objectives",index: 7, description: "Achieves adversary impact objective" },
  TA0000: { stage: "Unknown",              index: 0, description: "Insufficient data for chain placement" },
};

function killChainStage(tacticId: string) {
  return KILL_CHAIN_STAGES[tacticId] ?? KILL_CHAIN_STAGES["TA0000"];
}

// ── STCE: Playbook Library ────────────────────────────────────────────────────

interface Playbook {
  id: string;
  name: string;
  tactics: string[];
  steps: string[];
  nistRef: string;
  priority: "critical" | "high" | "medium" | "low";
}

const PLAYBOOKS: Playbook[] = [
  {
    id: "PB-001", name: "USB Red-Team Response",
    tactics: ["Initial Access", "Execution"], priority: "critical",
    nistRef: "SP 800-61 Rev 2 §3.3",
    steps: [
      "Isolate affected endpoint from network immediately",
      "Image the USB device for forensic analysis (write-blocker required)",
      "Audit USB access logs via BBW loot vault",
      "Identify and disable autorun/HID execution vector",
      "Implement USB port lockdown via group policy / MDM",
      "Notify CISO and document in OTW within 1h",
      "Conduct tabletop on USB threat vector coverage",
      "Update CMMC AC.1.001 evidence with response record",
    ],
  },
  {
    id: "PB-002", name: "Credential Theft Response",
    tactics: ["Credential Access", "Initial Access"], priority: "critical",
    nistRef: "SP 800-61 Rev 2 §3.2",
    steps: [
      "Force immediate password reset for affected accounts",
      "Revoke all active sessions and OAuth tokens",
      "Enable MFA if not already active",
      "Audit auth logs for lateral movement indicators",
      "Block originating IP range at perimeter",
      "Notify affected users and document breach timeline",
      "File CMMC SI.3.218 incident record",
    ],
  },
  {
    id: "PB-003", name: "Active Network Scan Response",
    tactics: ["Reconnaissance", "Discovery"], priority: "high",
    nistRef: "SP 800-61 Rev 2 §3.1",
    steps: [
      "Log scanning IP and correlate with OTW threat records",
      "Verify scan scope against LNA subnet baseline",
      "Block or rate-limit scanning source at firewall",
      "Update HNL threat log with scan signature",
      "Assess exposed service surface and close unnecessary ports",
      "Generate CSC posture snapshot post-remediation",
    ],
  },
  {
    id: "PB-004", name: "Malware Execution Response",
    tactics: ["Execution", "Persistence", "Defense Evasion"], priority: "critical",
    nistRef: "SP 800-61 Rev 2 §3.3",
    steps: [
      "Isolate affected host from network (hard disconnect)",
      "Capture memory image before power-off if feasible",
      "Submit binary to sandbox for analysis",
      "Hunt for IOCs across fleet via LNA scan",
      "Restore from known-good backup after re-image",
      "Update AV/EDR signatures and verify deployment",
      "Document in CMMC IR.3.098 incident register",
    ],
  },
  {
    id: "PB-005", name: "Lateral Movement Response",
    tactics: ["Lateral Movement", "Privilege Escalation"], priority: "critical",
    nistRef: "SP 800-61 Rev 2 §3.4",
    steps: [
      "Map all compromised hosts from OTW correlation data",
      "Segment affected network segment immediately",
      "Reset credentials on all potentially pivoted accounts",
      "Identify source of escalation (token, hash, or exploit)",
      "Patch or mitigate the lateral movement vector",
      "Rebuild affected systems from verified baseline",
      "Conduct full kill-chain review for ATT&CK coverage gaps",
    ],
  },
  {
    id: "PB-006", name: "Data Exfiltration Response",
    tactics: ["Exfiltration", "Collection", "Command and Control"], priority: "critical",
    nistRef: "SP 800-61 Rev 2 §3.5",
    steps: [
      "Block outbound C2 channel immediately (firewall rule)",
      "Identify data scope: classify sensitivity of exfiltrated data",
      "Preserve NetFlow/proxy logs for forensic timeline",
      "Notify counsel to assess breach notification obligations",
      "File CMMC CA.3.162 containment evidence",
      "Conduct post-incident review within 72h",
    ],
  },
  {
    id: "PB-007", name: "Ransomware Response",
    tactics: ["Impact"], priority: "critical",
    nistRef: "SP 800-61 Rev 2 §3.3",
    steps: [
      "DO NOT pay ransom without legal authorization",
      "Isolate all encrypted systems immediately",
      "Identify patient-zero and initial access vector",
      "Restore from offline WORM backups (verify integrity first)",
      "File cyber insurance claim with documented timeline",
      "Engage CISA ransomware reporting portal",
      "Update CMMC IR.3.098 + CA.2.157 evidence",
    ],
  },
  {
    id: "PB-008", name: "Phishing / Social Engineering Response",
    tactics: ["Initial Access"], priority: "high",
    nistRef: "SP 800-61 Rev 2 §3.2",
    steps: [
      "Report phishing email via IT help desk immediately",
      "Pull and quarantine the email from all inboxes",
      "Check if credentials were submitted to phishing site",
      "Reset accounts for all recipients who clicked",
      "Block sender domain at email gateway",
      "Brief all users on the threat via security awareness update",
    ],
  },
  {
    id: "PB-009", name: "Command and Control Channel Response",
    tactics: ["Command and Control"], priority: "high",
    nistRef: "SP 800-61 Rev 2 §3.3",
    steps: [
      "Identify C2 domain/IP from HNL DNS query logs",
      "Block C2 IP/domain at all network egress points",
      "Hunt for beacon implants across endpoint fleet",
      "Capture PCAP of C2 traffic for forensic analysis",
      "Kill implant process and remove persistence mechanism",
      "Assess dwell time and lateral reach before containment",
    ],
  },
  {
    id: "PB-010", name: "Insider Threat / Privilege Abuse Response",
    tactics: ["Privilege Escalation", "Collection", "Exfiltration"], priority: "high",
    nistRef: "SP 800-61 Rev 2 §3.2",
    steps: [
      "Invoke HR and Legal stakeholders immediately",
      "Revoke all access without alerting the subject",
      "Preserve audit logs — do NOT notify subject",
      "Conduct access review for scope of data touched",
      "Prepare evidence package for potential legal action",
      "File CMMC AU.3.045 audit log review record",
    ],
  },
  {
    id: "PB-011", name: "Zero-Day Exploit Response",
    tactics: ["Initial Access", "Execution"], priority: "critical",
    nistRef: "SP 800-61 Rev 2 §3.3",
    steps: [
      "Apply vendor emergency patch or enable virtual patching",
      "Temporarily take affected service offline if no patch available",
      "Hunt for exploitation artifacts via EDR telemetry",
      "Report to CISA if critical infrastructure system affected",
      "Update OSCAL POAM with zero-day finding",
      "Monitor for secondary payloads post-patch",
    ],
  },
  {
    id: "PB-012", name: "DDoS / Service Disruption Response",
    tactics: ["Impact"], priority: "high",
    nistRef: "SP 800-61 Rev 2 §3.5",
    steps: [
      "Activate DDoS mitigation provider or scrubbing center",
      "Identify traffic source distribution (volumetric vs application)",
      "Implement rate-limiting and geo-block if attack is localized",
      "Preserve traffic logs for post-event analysis",
      "Notify ISP if volumetric attack exceeds upstream capacity",
      "Document business impact and SLA deviation",
    ],
  },
];

function selectPlaybook(tactics: string[]): Playbook[] {
  const matched = PLAYBOOKS.filter(pb =>
    pb.tactics.some(t => tactics.some(ta => ta.toLowerCase().includes(t.toLowerCase()) || t.toLowerCase().includes(ta.toLowerCase())))
  );
  return matched.length > 0 ? matched.slice(0, 3) : [PLAYBOOKS[2]]; // fallback to network scan
}

// ── STCG: Auto-Triage Gate ────────────────────────────────────────────────────

type TriageDecision = "ESCALATE" | "QUEUE" | "MONITOR";

function autoTriage(severity: number, confidence: number, killChainIndex: number): TriageDecision {
  if (severity >= 80 || (severity >= 60 && killChainIndex >= 5)) return "ESCALATE";
  if (severity >= 40 || confidence < 40) return "QUEUE";
  return "MONITOR";
}

// ── Table bootstrap ───────────────────────────────────────────────────────────

export const stcTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS stc_classifications (
        id             SERIAL PRIMARY KEY,
        class_id       TEXT NOT NULL UNIQUE,
        source_type    TEXT NOT NULL,     -- 'otw' | 'hnl' | 'bbw' | 'manual'
        source_id      TEXT,              -- ID from source table
        raw_text       TEXT NOT NULL,
        tactic         TEXT NOT NULL,
        tactic_id      TEXT NOT NULL,
        technique      TEXT NOT NULL,
        technique_id   TEXT NOT NULL,
        confidence     INTEGER NOT NULL,
        kill_chain_stage TEXT NOT NULL,
        kill_chain_index INTEGER NOT NULL,
        triage         TEXT NOT NULL,
        playbook_ids   TEXT[] NOT NULL DEFAULT '{}',
        incident_id    TEXT,
        receipt_crta   TEXT,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS stc_incidents (
        id          SERIAL PRIMARY KEY,
        incident_id TEXT NOT NULL UNIQUE,
        name        TEXT NOT NULL,
        status      TEXT NOT NULL DEFAULT 'open',
        severity    INTEGER NOT NULL DEFAULT 0,
        tactic_ids  TEXT[] NOT NULL DEFAULT '{}',
        class_ids   TEXT[] NOT NULL DEFAULT '{}',
        summary     TEXT,
        playbook_ids TEXT[] NOT NULL DEFAULT '{}',
        receipt_crta TEXT,
        opened_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        closed_at   TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS stc_classifications_source_idx ON stc_classifications (source_type, source_id);
      CREATE INDEX IF NOT EXISTS stc_classifications_tactic_idx ON stc_classifications (tactic_id);
      CREATE INDEX IF NOT EXISTS stc_classifications_incident_idx ON stc_classifications (incident_id);
      CREATE INDEX IF NOT EXISTS stc_incidents_status_idx ON stc_incidents (status);
    `);
    console.log("[STC] tables ready");
  } catch (err) {
    console.error("[STC] table bootstrap error:", err);
  }
})();

// ── STCI: Threat Correlation Engine ─────────────────────────────────────────
// Groups recent unincident-linked classifications with the same tactic into
// a named incident if ≥2 exist within the last 24h.

async function runCorrelation(): Promise<void> {
  try {
    const unlinked = await pool.query<{
      tactic_id: string; tactic: string; ids: string; class_ids: string; severity_sum: string;
    }>(`
      SELECT tactic_id, tactic,
             string_agg(class_id, ',' ORDER BY created_at) AS ids,
             string_agg(class_id, ',' ORDER BY created_at) AS class_ids,
             COUNT(*)::text AS severity_sum
      FROM stc_classifications
      WHERE incident_id IS NULL
        AND created_at >= NOW() - INTERVAL '24 hours'
      GROUP BY tactic_id, tactic
      HAVING COUNT(*) >= 2
    `).catch(() => ({ rows: [] }));

    for (const row of unlinked.rows) {
      const classIds = row.class_ids.split(",");
      const incidentId = `INC-${Date.now()}-${row.tactic_id.slice(2)}`;
      const name = `${row.tactic} Incident Cluster (${classIds.length} events)`;
      const crta = buildCrta({ incidentId, tacticId: row.tactic_id, classIds });

      await pool.query(`
        INSERT INTO stc_incidents (incident_id, name, status, severity, tactic_ids, class_ids, receipt_crta)
        VALUES ($1, $2, 'open', $3, $4, $5, $6)
        ON CONFLICT (incident_id) DO NOTHING`,
        [incidentId, name, Math.min(99, classIds.length * 15), `{${row.tactic_id}}`, `{${classIds.join(",")}}`, crta]
      ).catch(() => {});

      await pool.query(
        `UPDATE stc_classifications SET incident_id = $1 WHERE class_id = ANY($2)`,
        [incidentId, classIds]
      ).catch(() => {});
    }
  } catch { /* non-fatal */ }
}

// Run correlation every 10 minutes
import { backgroundInterval } from "../lib/applicationLifecycle.js";
if (!CLOUD_PILOT_BUILD) stcTableReady.then(() => {
  backgroundInterval(() => runCorrelation().catch(() => {}), 10 * 60_000);
}).catch(() => {});

// ── Routes ────────────────────────────────────────────────────────────────────

// GET /stc/spec
router.get("/stc/spec", (_req, res) => {
  res.json({
    family: "FAM-STC",
    name: "Sovereign Threat Classifier",
    patent: "GP-NP-149 (preparing)",
    inventions: [
      { id: "STCA", gp: "GP-#2425", name: "Threat Classifier",           route: "POST /stc/classify" },
      { id: "STCB", gp: "GP-#2426", name: "Kill Chain Mapper",           route: "auto (classify)" },
      { id: "STCC", gp: "GP-#2427", name: "Pattern Recognition Engine",  route: "auto (classify)" },
      { id: "STCD", gp: "GP-#2428", name: "Playbook Router",             route: "GET /stc/playbooks/:classId" },
      { id: "STCE", gp: "GP-#2429", name: "Playbook Library",            route: "GET /stc/playbooks" },
      { id: "STCF", gp: "GP-#2430", name: "Classification Archive",      route: "GET /stc/classifications" },
      { id: "STCG", gp: "GP-#2431", name: "Auto-Triage Gate",            route: "auto (classify)" },
      { id: "STCH", gp: "GP-#2432", name: "ATT&CK Navigator Export",     route: "GET /stc/navigator-layer" },
      { id: "STCI", gp: "GP-#2433", name: "Threat Correlation Engine",   route: "POST /stc/correlate + auto (10m)" },
      { id: "STCJ", gp: "GP-#2434", name: "Classification Evidence Bundle", route: "GET /stc/evidence/:classId" },
    ],
    regulatory: ["NIST SP 800-61 Rev 2", "NIST SP 800-53 IR-4 IR-5 SI-3 SI-4", "CMMC L2 IR.3.098 SI.3.218 AU.3.045", "MITRE ATT&CK v14"],
  });
});

// POST /stc/classify — STCA+STCB+STCC+STCG: classify a threat
router.post("/stc/classify", async (req: Request, res: Response) => {
  await stcTableReady;
  const { text, source_type = "manual", source_id, severity = 50, ai_enrich = false } = req.body as {
    text?: string; source_type?: string; source_id?: string; severity?: number; ai_enrich?: boolean;
  };
  if (!text) return void res.status(400).json({ error: "text required" });

  const attack    = classifyAttack(text);
  const kc        = killChainStage(attack.tacticId);
  const triage    = autoTriage(severity, attack.confidence, kc.index);
  const playbooks = selectPlaybook([attack.tactic]);

  // STCC: optional AI enrichment for unknown/low-confidence
  let enrichedTactic = attack.tactic;
  let enrichedTechnique = attack.technique;
  const stcEp = resolveOpenAICompatEndpoint();
  if ((ai_enrich || attack.confidence < 40) && (stcEp.isLocal || stcEp.apiKey)) {
    try {
      const r = await fetch(`${stcEp.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${stcEp.apiKey}` },
        body: JSON.stringify({
          model: stcEp.model, max_tokens: 80,
          messages: [
            { role: "system", content: "Reply ONLY with: TACTIC_NAME|TECHNIQUE_NAME (one pipe). Use MITRE ATT&CK v14 terminology. No explanation." },
            { role: "user", content: `Classify this threat indicator: "${text}"` },
          ],
        }),
      });
      if (r.ok) {
        const d = await r.json() as { choices: Array<{ message: { content: string } }> };
        const parts = (d.choices?.[0]?.message?.content ?? "").split("|");
        if (parts.length === 2 && parts[0] && parts[1]) {
          enrichedTactic    = parts[0].trim();
          enrichedTechnique = parts[1].trim();
        }
      }
    } catch { /* use pattern match */ }
  }

  const classId   = `CLS-${Date.now()}`;
  const crta      = buildCrta({ classId, tacticId: attack.tacticId, triage, severity });

  try {
    await pool.query(`
      INSERT INTO stc_classifications
        (class_id, source_type, source_id, raw_text, tactic, tactic_id, technique, technique_id,
         confidence, kill_chain_stage, kill_chain_index, triage, playbook_ids, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [classId, source_type, source_id ?? null, text.slice(0, 500),
       enrichedTactic, attack.tacticId, enrichedTechnique, attack.techniqueId,
       attack.confidence, kc.stage, kc.index, triage,
       playbooks.map(p => p.id), crta]
    );
  } catch { /* non-fatal — still return result */ }

  res.json({
    class_id: classId,
    tactic: { name: enrichedTactic, id: attack.tacticId },
    technique: { name: enrichedTechnique, id: attack.techniqueId },
    kill_chain: { stage: kc.stage, index: kc.index, description: kc.description },
    confidence: attack.confidence,
    triage,
    playbooks: playbooks.map(p => ({ id: p.id, name: p.name, priority: p.priority, nistRef: p.nistRef })),
    receipt_crta: crta,
  });
});

// GET /stc/classifications — STCF: archive
router.get("/stc/classifications", async (req: Request, res: Response) => {
  await stcTableReady;
  const limit  = Math.min(100, Number(req.query.limit ?? 20));
  const tactic = req.query.tactic as string | undefined;
  try {
    const where = tactic ? `WHERE tactic_id = $2` : "";
    const args  = tactic ? [limit, tactic] : [limit];
    const r = await pool.query(
      `SELECT * FROM stc_classifications ${where} ORDER BY created_at DESC LIMIT $1`, args
    );
    res.json({ classifications: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// GET /stc/playbooks — STCE: playbook library
router.get("/stc/playbooks", (_req, res) => {
  res.json({ playbooks: PLAYBOOKS.map(p => ({ ...p, steps: p.steps })), total: PLAYBOOKS.length });
});

// GET /stc/playbooks/:classId — STCD: playbooks for a specific classification
router.get("/stc/playbooks/:classId", async (req: Request, res: Response) => {
  await stcTableReady;
  try {
    const r = await pool.query<{ playbook_ids: string[]; tactic: string }>(
      `SELECT playbook_ids, tactic FROM stc_classifications WHERE class_id = $1`, [req.params.classId]
    );
    if (!r.rows.length) return void res.status(404).json({ error: "classification not found" });
    const ids = r.rows[0].playbook_ids;
    const books = PLAYBOOKS.filter(p => ids.includes(p.id));
    if (!books.length) {
      // fallback: match by tactic
      const fallback = selectPlaybook([r.rows[0].tactic]);
      return void res.json({ playbooks: fallback });
    }
    res.json({ playbooks: books });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// GET /stc/incidents — STCI: incident list
router.get("/stc/incidents", async (req: Request, res: Response) => {
  await stcTableReady;
  const status = req.query.status as string ?? "open";
  try {
    const r = await pool.query(
      `SELECT * FROM stc_incidents WHERE status = $1 ORDER BY opened_at DESC LIMIT 50`, [status]
    );
    res.json({ incidents: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// POST /stc/incidents/:id/close — close an incident
router.post("/stc/incidents/:id/close", async (req: Request, res: Response) => {
  await stcTableReady;
  const { summary } = req.body as { summary?: string };
  try {
    const r = await pool.query(
      `UPDATE stc_incidents SET status='closed', closed_at=NOW(), summary=$1
       WHERE incident_id=$2 RETURNING *`,
      [summary ?? null, req.params.id]
    );
    if (!r.rowCount) return void res.status(404).json({ error: "not found" });
    res.json({ ok: true, incident: r.rows[0] });
  } catch { res.status(500).json({ error: "update failed" }); }
});

// POST /stc/correlate — manual trigger for STCI correlation
router.post("/stc/correlate", async (_req: Request, res: Response) => {
  await stcTableReady;
  try {
    await runCorrelation();
    const r = await pool.query(`SELECT COUNT(*) AS cnt FROM stc_incidents WHERE status='open'`);
    res.json({ ok: true, open_incidents: Number(r.rows[0]?.cnt ?? 0) });
  } catch { res.status(500).json({ error: "correlation failed" }); }
});

// GET /stc/navigator-layer — STCH: MITRE ATT&CK Navigator export
router.get("/stc/navigator-layer", async (_req: Request, res: Response) => {
  await stcTableReady;
  try {
    const r = await pool.query<{ tactic_id: string; technique_id: string; triage: string }>(
      `SELECT tactic_id, technique_id, triage FROM stc_classifications
       WHERE created_at >= NOW() - INTERVAL '30 days'`
    );
    const scoremap: Record<string, number> = {};
    for (const row of r.rows) {
      const key = row.technique_id;
      const score = row.triage === "ESCALATE" ? 100 : row.triage === "QUEUE" ? 60 : 30;
      scoremap[key] = Math.max(scoremap[key] ?? 0, score);
    }
    const techniques = Object.entries(scoremap).map(([techniqueID, score]) => ({
      techniqueID, score,
      color: score >= 90 ? "#ef4444" : score >= 60 ? "#f59e0b" : "#34d399",
      comment: score >= 90 ? "ESCALATE" : score >= 60 ? "QUEUE" : "MONITOR",
      enabled: true,
    }));
    const layer = {
      name: "Guardian Posse STC — 30d Threat Landscape",
      version: "4.4",
      domain: "enterprise-attack",
      description: "Auto-generated from FAM-STC classifications — GP-NP-149",
      techniques,
      gradient: {
        colors: ["#34d399", "#f59e0b", "#ef4444"],
        minValue: 0, maxValue: 100,
      },
    };
    res.json(layer);
  } catch { res.status(500).json({ error: "navigator export failed" }); }
});

// GET /stc/evidence/:classId — STCJ: sealed evidence bundle
router.get("/stc/evidence/:classId", async (req: Request, res: Response) => {
  await stcTableReady;
  try {
    const r = await pool.query(
      `SELECT c.*, i.name AS incident_name, i.status AS incident_status
       FROM stc_classifications c
       LEFT JOIN stc_incidents i ON i.incident_id = c.incident_id
       WHERE c.class_id = $1`,
      [req.params.classId]
    );
    if (!r.rows.length) return void res.status(404).json({ error: "not found" });
    const cls = r.rows[0];
    const playbooks = PLAYBOOKS.filter(p => (cls.playbook_ids as string[] ?? []).includes(p.id));
    const bundleCrta = buildCrta({ type: "STCJ", classId: cls.class_id, tacticId: cls.tactic_id, triage: cls.triage });
    res.json({
      bundle_id: `EVID-${cls.class_id}`,
      classification: cls,
      kill_chain: killChainStage(cls.tactic_id),
      playbooks,
      bundle_crta: bundleCrta,
      nist_refs: ["SP 800-61 Rev 2 §3.4", "SP 800-53 IR-5", "CMMC IR.3.098"],
      generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence build failed" }); }
});

// GET /stc/stats — dashboard stats
router.get("/stc/stats", async (_req: Request, res: Response) => {
  await stcTableReady;
  try {
    const [totals, byTriage, topTactics, openInc] = await Promise.all([
      pool.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM stc_classifications`),
      pool.query<{ triage: string; cnt: string }>(`SELECT triage, COUNT(*) AS cnt FROM stc_classifications GROUP BY triage`),
      pool.query<{ tactic: string; tactic_id: string; cnt: string }>(`SELECT tactic, tactic_id, COUNT(*) AS cnt FROM stc_classifications GROUP BY tactic, tactic_id ORDER BY cnt DESC LIMIT 5`),
      pool.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM stc_incidents WHERE status='open'`),
    ]);
    res.json({
      total_classifications: Number(totals.rows[0]?.cnt ?? 0),
      by_triage: Object.fromEntries(byTriage.rows.map(r => [r.triage, Number(r.cnt)])),
      top_tactics: topTactics.rows.map(r => ({ tactic: r.tactic, tacticId: r.tactic_id, count: Number(r.cnt) })),
      open_incidents: Number(openInc.rows[0]?.cnt ?? 0),
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
