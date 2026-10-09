import { Router } from "express";
import { pool } from "@workspace/db";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import OpenAI from "openai";

const router = Router();

// ── All 110 NIST SP 800-171 / CMMC L2 practices ─────────────────────────────
interface L2Control {
  id: string; domain: string; domainFull: string;
  title: string; description: string; level: "L1" | "L2";
}

export const CMMC_L2_CONTROLS: L2Control[] = [
  // ── AC: Access Control (22) ─────────────────────────────────────────────────
  { id:"AC.L1-3.1.1",  domain:"AC", domainFull:"Access Control", level:"L1", title:"Authorized Access", description:"Limit system access to authorized users, processes, and devices." },
  { id:"AC.L1-3.1.2",  domain:"AC", domainFull:"Access Control", level:"L1", title:"Authorized Transactions", description:"Limit access to permitted transaction types and functions." },
  { id:"AC.L2-3.1.3",  domain:"AC", domainFull:"Access Control", level:"L2", title:"Control CUI Flow", description:"Control the flow of CUI in accordance with approved authorizations." },
  { id:"AC.L2-3.1.4",  domain:"AC", domainFull:"Access Control", level:"L2", title:"Separation of Duties", description:"Separate duties of individuals to reduce risk of malevolent activity." },
  { id:"AC.L2-3.1.5",  domain:"AC", domainFull:"Access Control", level:"L2", title:"Least Privilege", description:"Employ the principle of least privilege, including for security functions." },
  { id:"AC.L2-3.1.6",  domain:"AC", domainFull:"Access Control", level:"L2", title:"Non-Privileged Account Use", description:"Use non-privileged accounts for non-security functions." },
  { id:"AC.L2-3.1.7",  domain:"AC", domainFull:"Access Control", level:"L2", title:"Prevent Non-Privileged Use", description:"Prevent non-privileged users from executing privileged functions." },
  { id:"AC.L2-3.1.8",  domain:"AC", domainFull:"Access Control", level:"L2", title:"Unsuccessful Logons", description:"Limit unsuccessful logon attempts." },
  { id:"AC.L2-3.1.9",  domain:"AC", domainFull:"Access Control", level:"L2", title:"Privacy & Security Notices", description:"Provide privacy and security notices consistent with CUI rules." },
  { id:"AC.L2-3.1.10", domain:"AC", domainFull:"Access Control", level:"L2", title:"Session Lock", description:"Use session lock with pattern-hiding displays after inactivity period." },
  { id:"AC.L2-3.1.11", domain:"AC", domainFull:"Access Control", level:"L2", title:"Session Termination", description:"Terminate sessions after defined conditions." },
  { id:"AC.L2-3.1.12", domain:"AC", domainFull:"Access Control", level:"L2", title:"Control Remote Access", description:"Monitor and control remote access sessions." },
  { id:"AC.L2-3.1.13", domain:"AC", domainFull:"Access Control", level:"L2", title:"Remote Access Confidentiality", description:"Employ cryptographic mechanisms to protect confidentiality of remote access." },
  { id:"AC.L2-3.1.14", domain:"AC", domainFull:"Access Control", level:"L2", title:"Remote Access Routing", description:"Route remote access via managed access control points." },
  { id:"AC.L2-3.1.15", domain:"AC", domainFull:"Access Control", level:"L2", title:"Privileged Remote Access", description:"Authorize remote execution of privileged commands only for documented needs." },
  { id:"AC.L2-3.1.16", domain:"AC", domainFull:"Access Control", level:"L2", title:"Wireless Access Authorization", description:"Authorize wireless access prior to allowing connections." },
  { id:"AC.L2-3.1.17", domain:"AC", domainFull:"Access Control", level:"L2", title:"Wireless Access Protection", description:"Protect wireless access using authentication and encryption." },
  { id:"AC.L2-3.1.18", domain:"AC", domainFull:"Access Control", level:"L2", title:"Mobile Device Connection", description:"Control connection of mobile devices." },
  { id:"AC.L2-3.1.19", domain:"AC", domainFull:"Access Control", level:"L2", title:"Encrypt CUI on Mobile", description:"Encrypt CUI on mobile devices and mobile computing platforms." },
  { id:"AC.L1-3.1.20", domain:"AC", domainFull:"Access Control", level:"L1", title:"External System Connections", description:"Verify and control connections to external systems." },
  { id:"AC.L2-3.1.21", domain:"AC", domainFull:"Access Control", level:"L2", title:"Portable Storage Use", description:"Limit use of portable storage devices on external systems." },
  { id:"AC.L1-3.1.22", domain:"AC", domainFull:"Access Control", level:"L1", title:"Public Content Control", description:"Control CUI posted or processed on publicly accessible systems." },
  // ── AT: Awareness & Training (3) ────────────────────────────────────────────
  { id:"AT.L2-3.2.1", domain:"AT", domainFull:"Awareness & Training", level:"L2", title:"Literacy Training", description:"Ensure personnel are aware of security risks associated with their activities." },
  { id:"AT.L2-3.2.2", domain:"AT", domainFull:"Awareness & Training", level:"L2", title:"Role-Based Training", description:"Ensure personnel are trained to carry out assigned security responsibilities." },
  { id:"AT.L2-3.2.3", domain:"AT", domainFull:"Awareness & Training", level:"L2", title:"Insider Threat Awareness", description:"Provide security awareness training on recognizing insider threats." },
  // ── AU: Audit & Accountability (9) ──────────────────────────────────────────
  { id:"AU.L2-3.3.1", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"Create Audit Logs", description:"Create and retain system audit logs to enable monitoring and investigation." },
  { id:"AU.L2-3.3.2", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"User Traceability", description:"Ensure actions of individual users can be traced to those users." },
  { id:"AU.L2-3.3.3", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"Review Audit Logs", description:"Review and update logged events." },
  { id:"AU.L2-3.3.4", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"Audit Failure Alerting", description:"Alert in the event of an audit logging process failure." },
  { id:"AU.L2-3.3.5", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"Audit Correlation", description:"Correlate audit record review, analysis, and reporting processes." },
  { id:"AU.L2-3.3.6", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"Audit Reduction", description:"Provide audit record reduction and report generation." },
  { id:"AU.L2-3.3.7", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"System Clocks", description:"Provide a system capability that compares and synchronizes internal clocks." },
  { id:"AU.L2-3.3.8", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"Protect Audit Information", description:"Protect audit information and tools from unauthorized access." },
  { id:"AU.L2-3.3.9", domain:"AU", domainFull:"Audit & Accountability", level:"L2", title:"Manage Audit Logging", description:"Limit management of audit logging to subset of privileged users." },
  // ── CM: Configuration Management (9) ────────────────────────────────────────
  { id:"CM.L2-3.4.1", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"Establish Baselines", description:"Establish and maintain baseline configurations and inventories." },
  { id:"CM.L2-3.4.2", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"Establish Configuration Settings", description:"Establish and enforce security configuration settings." },
  { id:"CM.L2-3.4.3", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"Track Changes", description:"Track, review, approve, and log changes to systems." },
  { id:"CM.L2-3.4.4", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"Analyze Security Impact", description:"Analyze security impact of changes prior to implementation." },
  { id:"CM.L2-3.4.5", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"Restrict Change Access", description:"Define, document, approve, and enforce physical and logical access restrictions." },
  { id:"CM.L2-3.4.6", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"Least Functionality", description:"Employ the principle of least functionality by configuring the system to only essential capabilities." },
  { id:"CM.L2-3.4.7", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"Nonessential Functions", description:"Restrict, disable, or prevent the use of nonessential programs, functions, ports, protocols, and services." },
  { id:"CM.L2-3.4.8", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"Application Allowlisting", description:"Apply deny-by-exception (blacklisting) policy to prevent use of unauthorized software." },
  { id:"CM.L2-3.4.9", domain:"CM", domainFull:"Configuration Management", level:"L2", title:"User-Installed Software", description:"Control and monitor user-installed software." },
  // ── IA: Identification & Authentication (11) ─────────────────────────────────
  { id:"IA.L1-3.5.1", domain:"IA", domainFull:"Identification & Authentication", level:"L1", title:"Identify Users", description:"Identify system users, processes, and devices." },
  { id:"IA.L1-3.5.2", domain:"IA", domainFull:"Identification & Authentication", level:"L1", title:"Authenticate Users", description:"Authenticate identities before allowing access." },
  { id:"IA.L2-3.5.3", domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Multifactor Authentication", description:"Use multifactor authentication for local and network access." },
  { id:"IA.L2-3.5.4", domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Replay-Resistant Auth", description:"Employ replay-resistant authentication mechanisms." },
  { id:"IA.L2-3.5.5", domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Identifier Reuse", description:"Employ identifier management that prohibits reuse of identifiers for a defined period." },
  { id:"IA.L2-3.5.6", domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Identifier Handling", description:"Disable identifiers after a defined inactivity period." },
  { id:"IA.L2-3.5.7", domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Password Complexity", description:"Enforce a minimum password complexity and change requirements." },
  { id:"IA.L2-3.5.8", domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Password Reuse", description:"Prohibit password reuse for a specified number of generations." },
  { id:"IA.L2-3.5.9", domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Temporary Passwords", description:"Allow temporary password use with immediate change requirement." },
  { id:"IA.L2-3.5.10", domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Cryptographic Passwords", description:"Store and transmit only cryptographically-protected passwords." },
  { id:"IA.L2-3.5.11", domain:"IA", domainFull:"Identification & Authentication", level:"L2", title:"Obscure Feedback", description:"Obscure feedback of authentication information during authentication process." },
  // ── IR: Incident Response (3) ────────────────────────────────────────────────
  { id:"IR.L2-3.6.1", domain:"IR", domainFull:"Incident Response", level:"L2", title:"IR Capability", description:"Establish an operational incident-handling capability." },
  { id:"IR.L2-3.6.2", domain:"IR", domainFull:"Incident Response", level:"L2", title:"Track & Report Incidents", description:"Track, document, and report incidents to authorities." },
  { id:"IR.L2-3.6.3", domain:"IR", domainFull:"Incident Response", level:"L2", title:"Test IR Capability", description:"Test the organizational incident response capability." },
  // ── MA: Maintenance (6) ──────────────────────────────────────────────────────
  { id:"MA.L2-3.7.1", domain:"MA", domainFull:"Maintenance", level:"L2", title:"Perform Maintenance", description:"Perform maintenance on organizational systems." },
  { id:"MA.L2-3.7.2", domain:"MA", domainFull:"Maintenance", level:"L2", title:"Control Maintenance", description:"Provide controls on tools, techniques, and personnel for maintenance." },
  { id:"MA.L2-3.7.3", domain:"MA", domainFull:"Maintenance", level:"L2", title:"Equipment Sanitization", description:"Ensure equipment removed for maintenance is sanitized." },
  { id:"MA.L2-3.7.4", domain:"MA", domainFull:"Maintenance", level:"L2", title:"Check Media", description:"Check media containing diagnostic and test programs for malicious code." },
  { id:"MA.L2-3.7.5", domain:"MA", domainFull:"Maintenance", level:"L2", title:"Nonlocal Maintenance", description:"Require MFA for remote maintenance sessions and terminate when complete." },
  { id:"MA.L2-3.7.6", domain:"MA", domainFull:"Maintenance", level:"L2", title:"Maintenance Personnel", description:"Supervise maintenance activities of personnel without required access." },
  // ── MP: Media Protection (9) ─────────────────────────────────────────────────
  { id:"MP.L2-3.8.1", domain:"MP", domainFull:"Media Protection", level:"L2", title:"Protect System Media", description:"Protect system media, both paper and digital." },
  { id:"MP.L2-3.8.2", domain:"MP", domainFull:"Media Protection", level:"L2", title:"Media Access Limits", description:"Limit access to CUI on system media to authorized users." },
  { id:"MP.L1-3.8.3", domain:"MP", domainFull:"Media Protection", level:"L1", title:"Media Sanitization", description:"Sanitize or destroy system media before disposal or reuse." },
  { id:"MP.L2-3.8.4", domain:"MP", domainFull:"Media Protection", level:"L2", title:"Mark Media", description:"Mark media with necessary CUI markings and distribution limitations." },
  { id:"MP.L2-3.8.5", domain:"MP", domainFull:"Media Protection", level:"L2", title:"Control Media Access", description:"Control access to media containing CUI and maintain accountability during transport." },
  { id:"MP.L2-3.8.6", domain:"MP", domainFull:"Media Protection", level:"L2", title:"Portable Storage Without ID", description:"Implement cryptographic mechanisms to protect CUI on portable storage during transport." },
  { id:"MP.L2-3.8.7", domain:"MP", domainFull:"Media Protection", level:"L2", title:"Control Removable Media", description:"Control use of removable media on system components." },
  { id:"MP.L2-3.8.8", domain:"MP", domainFull:"Media Protection", level:"L2", title:"Prohibit Removable Media", description:"Prohibit use of portable storage without identifiable owner." },
  { id:"MP.L2-3.8.9", domain:"MP", domainFull:"Media Protection", level:"L2", title:"Protect Backups", description:"Protect the confidentiality of backup CUI at storage locations." },
  // ── PE: Physical Protection (6) ──────────────────────────────────────────────
  { id:"PE.L1-3.10.1", domain:"PE", domainFull:"Physical Protection", level:"L1", title:"Limit Physical Access", description:"Limit physical access to systems to authorized individuals." },
  { id:"PE.L2-3.10.2", domain:"PE", domainFull:"Physical Protection", level:"L2", title:"Monitor Facility", description:"Protect and monitor the physical facility and support infrastructure." },
  { id:"PE.L1-3.10.3", domain:"PE", domainFull:"Physical Protection", level:"L1", title:"Escort Visitors", description:"Escort visitors and monitor visitor activity." },
  { id:"PE.L1-3.10.4", domain:"PE", domainFull:"Physical Protection", level:"L1", title:"Audit Physical Access Logs", description:"Maintain audit logs of physical access." },
  { id:"PE.L1-3.10.5", domain:"PE", domainFull:"Physical Protection", level:"L1", title:"Manage Physical Access Devices", description:"Control and manage physical access devices." },
  { id:"PE.L2-3.10.6", domain:"PE", domainFull:"Physical Protection", level:"L2", title:"Alternative Work Sites", description:"Enforce safeguarding measures for CUI at alternate work sites." },
  // ── PS: Personnel Security (2) ───────────────────────────────────────────────
  { id:"PS.L2-3.9.1", domain:"PS", domainFull:"Personnel Security", level:"L2", title:"Screen Individuals", description:"Screen individuals prior to authorizing access to systems." },
  { id:"PS.L2-3.9.2", domain:"PS", domainFull:"Personnel Security", level:"L2", title:"Terminate Access", description:"Ensure CUI is protected during and after personnel actions such as terminations." },
  // ── RA: Risk Assessment (3) ───────────────────────────────────────────────────
  { id:"RA.L2-3.11.1", domain:"RA", domainFull:"Risk Assessment", level:"L2", title:"Risk Assessment", description:"Periodically assess the risk to organizational operations and assets." },
  { id:"RA.L2-3.11.2", domain:"RA", domainFull:"Risk Assessment", level:"L2", title:"Vulnerability Scanning", description:"Scan for vulnerabilities in systems periodically and when new vulnerabilities are identified." },
  { id:"RA.L2-3.11.3", domain:"RA", domainFull:"Risk Assessment", level:"L2", title:"Remediate Vulnerabilities", description:"Remediate vulnerabilities in accordance with risk assessments." },
  // ── CA: Security Assessment (4) ──────────────────────────────────────────────
  { id:"CA.L2-3.12.1", domain:"CA", domainFull:"Security Assessment", level:"L2", title:"Assess Security Controls", description:"Periodically assess security controls to determine effectiveness." },
  { id:"CA.L2-3.12.2", domain:"CA", domainFull:"Security Assessment", level:"L2", title:"Plan of Action", description:"Develop and implement plans of action to correct deficiencies." },
  { id:"CA.L2-3.12.3", domain:"CA", domainFull:"Security Assessment", level:"L2", title:"Monitor Security Controls", description:"Monitor security controls on an ongoing basis." },
  { id:"CA.L2-3.12.4", domain:"CA", domainFull:"Security Assessment", level:"L2", title:"System Security Plan", description:"Develop, document, and periodically update system security plans." },
  // ── SC: System & Communications Protection (16) ──────────────────────────────
  { id:"SC.L1-3.13.1", domain:"SC", domainFull:"System & Comms Protection", level:"L1", title:"Boundary Protection", description:"Monitor, control, and protect communications at external boundaries." },
  { id:"SC.L2-3.13.2", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Architectural Design", description:"Employ architectural designs, software development techniques, and systems engineering principles." },
  { id:"SC.L2-3.13.3", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Separate User & Mgmt", description:"Separate user functionality from system management functionality." },
  { id:"SC.L2-3.13.4", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Shared Resource Control", description:"Prevent unauthorized and unintended information transfer via shared system resources." },
  { id:"SC.L1-3.13.5", domain:"SC", domainFull:"System & Comms Protection", level:"L1", title:"Public/Non-Public Separation", description:"Implement subnetworks for publicly accessible system components." },
  { id:"SC.L2-3.13.6", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Network Communication by Exception", description:"Deny network communications traffic by default." },
  { id:"SC.L2-3.13.7", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Split Tunneling", description:"Prevent remote devices from simultaneously connecting to the system and other resources." },
  { id:"SC.L2-3.13.8", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Transmission Confidentiality", description:"Implement cryptographic mechanisms to prevent unauthorized disclosure during transmission." },
  { id:"SC.L2-3.13.9", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Network Disconnect", description:"Terminate network connections after a defined period of inactivity." },
  { id:"SC.L2-3.13.10", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Key Management", description:"Establish and manage cryptographic keys for cryptography employed in the system." },
  { id:"SC.L2-3.13.11", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"FIPS-Validated Cryptography", description:"Employ FIPS-validated cryptography when used to protect the confidentiality of CUI." },
  { id:"SC.L2-3.13.12", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Collaborative Device Control", description:"Prohibit remote activation of collaborative computing devices." },
  { id:"SC.L2-3.13.13", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Mobile Code", description:"Control and monitor the use of mobile code." },
  { id:"SC.L2-3.13.14", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"VoIP", description:"Control and monitor the use of VoIP technologies." },
  { id:"SC.L2-3.13.15", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Communications Authenticity", description:"Protect the authenticity of communications sessions." },
  { id:"SC.L2-3.13.16", domain:"SC", domainFull:"System & Comms Protection", level:"L2", title:"Data at Rest", description:"Protect the confidentiality of CUI at rest." },
  // ── SI: System & Information Integrity (7) ───────────────────────────────────
  { id:"SI.L1-3.14.1", domain:"SI", domainFull:"System & Info Integrity", level:"L1", title:"Malicious Code Protection", description:"Provide protection from malicious code at appropriate locations." },
  { id:"SI.L1-3.14.2", domain:"SI", domainFull:"System & Info Integrity", level:"L1", title:"Security Alerts", description:"Monitor systems to detect attacks and indicators of attacks." },
  { id:"SI.L2-3.14.3", domain:"SI", domainFull:"System & Info Integrity", level:"L2", title:"Security Alerts — Response", description:"Identify unauthorized use of information systems." },
  { id:"SI.L1-3.14.4", domain:"SI", domainFull:"System & Info Integrity", level:"L1", title:"Update Malicious Code Protection", description:"Update malicious code protection mechanisms." },
  { id:"SI.L1-3.14.5", domain:"SI", domainFull:"System & Info Integrity", level:"L1", title:"Periodic Scans", description:"Perform periodic scans and real-time scans." },
  { id:"SI.L2-3.14.6", domain:"SI", domainFull:"System & Info Integrity", level:"L2", title:"Monitor Comm for Attacks", description:"Monitor the information system to detect attacks and indicators of potential attacks." },
  { id:"SI.L2-3.14.7", domain:"SI", domainFull:"System & Info Integrity", level:"L2", title:"Identify Unauthorized Use", description:"Identify unauthorized use of information systems." },
];

// ── DB table ──────────────────────────────────────────────────────────────────
async function ensureTable(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sc_cmmc_l2_evidence (
      control_id      TEXT PRIMARY KEY,
      evidence_type   TEXT NOT NULL DEFAULT 'operator_note',
      content         TEXT NOT NULL DEFAULT '',
      policy_text     TEXT,
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

// ── GET /cmmc-l2/controls ─────────────────────────────────────────────────────
router.get("/cmmc-l2/controls", async (req, res) => {
  try {
    await ensureTable();
    const { domain } = req.query as { domain?: string };

    type EvidRow = { control_id: string; updated_at: string };
    const { rows: evidRows } = await pool.query<EvidRow>(
      `SELECT control_id, updated_at FROM sc_cmmc_l2_evidence`
    );
    const evidMap = new Map<string, EvidRow>(
      (evidRows as EvidRow[]).map((r: EvidRow) => [r.control_id, r])
    );

    let controls = CMMC_L2_CONTROLS;
    if (domain) controls = controls.filter(c => c.domain === domain);

    const result = controls.map(c => ({
      ...c,
      status: evidMap.has(c.id) ? "evidence_submitted" : "needs_evidence",
      evidenceDate: evidMap.get(c.id)?.updated_at ?? null,
    }));

    const total = CMMC_L2_CONTROLS.length;
    const covered = CMMC_L2_CONTROLS.filter(c => evidMap.has(c.id)).length;
    res.json({ controls: result, total, covered, pct: Math.round(covered / total * 100) });
  } catch (err) {
    console.error("[cmmc-l2] controls error:", err);
    res.status(500).json({ error: "Failed" });
  }
});

// ── GET /cmmc-l2/domains ──────────────────────────────────────────────────────
router.get("/cmmc-l2/domains", async (_req, res) => {
  try {
    await ensureTable();
    type EvidRow = { control_id: string };
    const { rows } = await pool.query<EvidRow>(`SELECT control_id FROM sc_cmmc_l2_evidence`);
    const evidSet = new Set((rows as EvidRow[]).map((r: EvidRow) => r.control_id));

    const domainMap = new Map<string, { domainFull: string; total: number; covered: number }>();
    for (const c of CMMC_L2_CONTROLS) {
      const entry = domainMap.get(c.domain) ?? { domainFull: c.domainFull, total: 0, covered: 0 };
      entry.total++;
      if (evidSet.has(c.id)) entry.covered++;
      domainMap.set(c.domain, entry);
    }

    const domains = Array.from(domainMap.entries()).map(([domain, d]) => ({
      domain, domainFull: d.domainFull, total: d.total, covered: d.covered,
      pct: Math.round(d.covered / d.total * 100),
    }));

    res.json({ domains });
  } catch (err) {
    console.error("[cmmc-l2] domains error:", err);
    res.status(500).json({ error: "Failed" });
  }
});

// ── GET /cmmc-l2/today ────────────────────────────────────────────────────────
// Progressive disclosure: next 3 uncovered controls
router.get("/cmmc-l2/today", async (_req, res) => {
  try {
    await ensureTable();
    type EvidRow = { control_id: string };
    const { rows } = await pool.query<EvidRow>(`SELECT control_id FROM sc_cmmc_l2_evidence`);
    const evidSet = new Set((rows as EvidRow[]).map((r: EvidRow) => r.control_id));

    const pending = CMMC_L2_CONTROLS.filter(c => !evidSet.has(c.id)).slice(0, 3);
    const total = CMMC_L2_CONTROLS.length;
    const covered = total - CMMC_L2_CONTROLS.filter(c => !evidSet.has(c.id)).length;

    res.json({ todayControls: pending, total, covered, remaining: total - covered });
  } catch (err) {
    console.error("[cmmc-l2] today error:", err);
    res.status(500).json({ error: "Failed" });
  }
});

// ── POST /cmmc-l2/evidence ────────────────────────────────────────────────────
router.post("/cmmc-l2/evidence", async (req, res) => {
  const { controlId, evidenceType = "operator_note", content } = req.body as {
    controlId?: string; evidenceType?: string; content?: string;
  };
  if (!controlId || !content) return res.status(400).json({ error: "controlId and content required" });
  if (!CMMC_L2_CONTROLS.find(c => c.id === controlId)) return res.status(404).json({ error: "Unknown control" });

  try {
    await ensureTable();
    await pool.query(
      `INSERT INTO sc_cmmc_l2_evidence (control_id, evidence_type, content)
       VALUES ($1, $2, $3)
       ON CONFLICT (control_id) DO UPDATE
         SET evidence_type = EXCLUDED.evidence_type,
             content = EXCLUDED.content,
             updated_at = NOW()`,
      [controlId, evidenceType, content]
    );
    res.json({ ok: true, controlId });
  } catch (err) {
    console.error("[cmmc-l2] evidence error:", err);
    res.status(500).json({ error: "Failed to save evidence" });
  }
});

// ── POST /cmmc-l2/generate-policy ────────────────────────────────────────────
router.post("/cmmc-l2/generate-policy", async (req, res) => {
  const { controlId } = req.body as { controlId?: string };
  const control = CMMC_L2_CONTROLS.find(c => c.id === controlId);
  if (!control) return res.status(404).json({ error: "Unknown control" });

  try {
    const ep = await resolveOpenAICompatEndpoint({ forceLocal: true });
    const client = new OpenAI({ baseURL: ep.baseUrl, apiKey: ep.apiKey });

    const prompt = `Write a concise, practical policy statement for CMMC L2 control ${control.id} — "${control.title}".
Description: ${control.description}

Format:
POLICY: [one clear sentence stating what is required]
SCOPE: [who this applies to]
REQUIREMENTS: [3-5 bullet points of specific requirements]
EVIDENCE: [2-3 examples of acceptable evidence]

Keep it under 300 words. Plain language, no jargon.`;

    const completion = await client.chat.completions.create({
      model: ep.model,
      messages: [{ role: "user", content: prompt }],
      max_tokens: 400,
    });

    const policy = completion.choices[0]?.message?.content ?? "Policy generation failed.";

    await pool.query(
      `INSERT INTO sc_cmmc_l2_evidence (control_id, evidence_type, content, policy_text)
       VALUES ($1, 'policy_generated', $2, $2)
       ON CONFLICT (control_id) DO UPDATE
         SET policy_text = EXCLUDED.policy_text, updated_at = NOW()`,
      [controlId, policy]
    );

    res.json({ ok: true, controlId, policy });
  } catch (err) {
    console.error("[cmmc-l2] generate-policy error:", err);
    res.status(500).json({ error: "Policy generation failed" });
  }
});

// ── POST /cmmc-l2/inventory-analysis ─────────────────────────────────────────
// Accepts a raw inventory object (hardware + software + services) and runs the
// local Ollama model to produce a CMMC compliance narrative. Useful when the
// caller already has inventory data and wants an AI opinion without first
// storing it in cmmc_inventory_scans (e.g. SpiderClaw inline scan or LSOA push).
router.post("/cmmc-l2/inventory-analysis", async (req, res) => {
  const {
    piId = "unknown",
    hardware = {},
    software = {},
    services = [],
  } = req.body as {
    piId?: string;
    hardware?: Record<string, unknown>;
    software?: { packages?: { name: string; version: string }[]; count?: number };
    services?: string[];
  };

  const pkgCount = software?.count ?? (software?.packages?.length ?? 0);
  const svcCount = (services ?? []).length;
  const ifaceList = Array.isArray(hardware.interfaces) ? (hardware.interfaces as string[]).join(", ") : "unknown";
  const ramMb = hardware.ram_kb ? Math.round((hardware.ram_kb as number) / 1024) : null;

  const SUSPICIOUS = ["telnet", "rsh", "vsftpd", "tftpd", "finger", "rpcbind", "nis", "xinetd"];
  const RISKY_PKGS = ["telnet", "rsh-client", "rsh-server", "nis", "talk", "talkd", "vsftpd", "tftp"];
  const pkgNames = (software?.packages ?? []).map(p => (p.name ?? "").toLowerCase());
  const svcNames = (services ?? []).map(s => s.toLowerCase());
  const flaggedSvcs = SUSPICIOUS.filter(s => svcNames.some(svc => svc.includes(s)));
  const flaggedPkgs = RISKY_PKGS.filter(p => pkgNames.includes(p));

  const prompt = `CMMC Level 2 compliance review for device: ${piId}

Hardware: model=${String(hardware.model ?? "unknown")}${ramMb ? `, RAM=${ramMb}MB` : ""}, interfaces=${ifaceList}
Software: ${pkgCount} installed packages${flaggedPkgs.length ? `, RISKY: ${flaggedPkgs.join(",")}` : ""}
Services: ${svcCount} running${flaggedSvcs.length ? `, SUSPICIOUS: ${flaggedSvcs.join(",")}` : ""}
Running services (sample): ${(services as string[]).slice(0, 15).join(", ")}

Assess CM.L2-3.4.1 (inventory adequacy), CM.L2-3.4.2 (config settings), CM.L2-3.4.6/3.4.7 (least functionality).
Give overall verdict: PASS / PARTIAL / ATTENTION REQUIRED. List top 3 remediations. Under 200 words.`;

  try {
    const ep = await resolveOpenAICompatEndpoint({ forceLocal: true });
    const client = new OpenAI({ baseURL: ep.baseUrl, apiKey: ep.apiKey });
    const completion = await client.chat.completions.create({
      model: ep.model,
      messages: [{ role: "user", content: prompt }],
      max_tokens: 350,
    });
    const narrative = completion.choices[0]?.message?.content ?? "Local AI unavailable. Install Ollama with llama3.2.";
    res.json({
      ok: true, piId, narrative,
      flags: { flaggedServices: flaggedSvcs, flaggedPackages: flaggedPkgs },
      summary: { packageCount: pkgCount, serviceCount: svcCount },
    });
  } catch (err) {
    console.error("[sc-cmmc-l2] inventory-analysis error:", err);
    res.status(500).json({ error: "Analysis failed" });
  }
});

export default router;
