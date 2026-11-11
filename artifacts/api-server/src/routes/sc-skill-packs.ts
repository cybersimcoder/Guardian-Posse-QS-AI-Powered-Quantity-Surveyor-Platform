import { Router } from "express";
import { pool } from "@workspace/db";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import { detectTopics, buildKnowledgeContext } from "../lib/nuclear-dd-knowledge.js";
import { getCatalog } from "../services/cyberOverwatchCatalog.js";
import OpenAI from "openai";
import { requireAuth } from "../middleware/security.js";
import { requireSpiderclawLocalRuntime } from "../middleware/spiderclawLocalRuntime.js";

const router = Router();
router.use("/skill-packs", requireAuth, requireSpiderclawLocalRuntime);

/** Catalogue definitions only, never a global corpus or another customer's data. */
export function spiderclawSkillCatalog() {
  return SKILL_PACKS.map(({ id, name, description }) => ({ id, name, description }));
}

// ── Skill Pack definitions ────────────────────────────────────────────────────
interface SkillPackDoc { title: string; content: string; }
interface SkillPack {
  id: string; name: string; description: string; category: string;
  version: string; docs: SkillPackDoc[];
}

const SKILL_PACKS: SkillPack[] = [
  {
    id: "cmmc-l1",
    name: "CMMC Level 1 Pack",
    description: "All 17 CMMC L1 practices with plain-English guidance, evidence examples, and policy templates.",
    category: "Compliance",
    version: "2.0.0",
    docs: [
      { title: "AC.L1-3.1.1 — Authorized Access", content: "Limit information system access to authorized users, processes acting on behalf of authorized users, and devices (including other information systems). Evidence: user account list, access review logs, role assignments. Policy template: define who may access which systems and under what conditions." },
      { title: "AC.L1-3.1.2 — Authorized Transactions", content: "Limit information system access to the types of transactions and functions that authorized users are permitted to execute. Evidence: role permission matrix, application access controls. Policy: document permitted functions per role." },
      { title: "AC.L1-3.1.20 — External Connections", content: "Verify and control/limit connections to external information systems. Evidence: firewall rules, VPN configs, approved external systems list. Policy: all external connections must be documented and approved." },
      { title: "AC.L1-3.1.22 — Public Content Control", content: "Control CUI posted or processed on publicly accessible information systems. Evidence: content review log, public website inventory, approval workflow. Policy: no CUI may be posted publicly without explicit approval." },
      { title: "IA.L1-3.5.1 — Identification", content: "Identify information system users, processes, and devices. Evidence: user directory, device inventory, service account list. Policy: all users must have unique identifiers; shared accounts are prohibited." },
      { title: "IA.L1-3.5.2 — Authentication", content: "Authenticate the identities of users, processes, and devices before access. Evidence: MFA configuration, password policy, authentication logs. Policy: multi-factor authentication required for all remote access." },
      { title: "MP.L1-3.8.3 — Media Disposal", content: "Sanitize or destroy information system media before disposal or reuse. Evidence: media destruction log, vendor certificate of destruction, wipe tool output. Policy: all storage media must be wiped or destroyed before disposal." },
      { title: "PE.L1-3.10.1 — Physical Access Authorization", content: "Limit physical access to systems containing CUI to authorized individuals. Evidence: access control list, badge records, visitor log. Policy: only badged personnel may enter server areas." },
      { title: "PE.L1-3.10.3 — Escort Visitors", content: "Escort visitors and monitor visitor activity. Evidence: visitor log with escort name, badge-in/out records. Policy: all visitors must be escorted at all times in secure areas." },
      { title: "PE.L1-3.10.4 — Physical Access Logs", content: "Maintain audit logs of physical access. Evidence: badge system logs, camera retention policy. Policy: physical access logs must be retained for minimum 12 months." },
      { title: "PE.L1-3.10.5 — Manage Physical Access Devices", content: "Control and manage physical access devices such as keys, combinations, and card readers. Evidence: key inventory, badge issuance log, combination change log. Policy: access credentials must be reviewed quarterly." },
      { title: "SC.L1-3.13.1 — Boundary Protection", content: "Monitor, control, and protect communications at external boundaries and key internal boundaries. Evidence: firewall ruleset, network diagram, boundary monitoring logs. Policy: all traffic must pass through managed boundary controls." },
      { title: "SC.L1-3.13.5 — Public vs Non-Public", content: "Implement subnetworks for publicly accessible system components. Evidence: network segmentation diagram, VLAN config, DMZ documentation. Policy: public-facing systems must be isolated from internal networks." },
      { title: "SI.L1-3.14.1 — Malicious Code Protection", content: "Provide protection from malicious code at appropriate locations. Evidence: antivirus installation records, scan logs, update frequency. Policy: endpoint protection must be installed and updated on all systems." },
      { title: "SI.L1-3.14.2 — Security Alerts", content: "Monitor information systems to detect attacks and indicators of potential attacks. Evidence: SIEM alerts, IDS logs, monitoring tool screenshots. Policy: all systems must be monitored for security events." },
      { title: "SI.L1-3.14.4 — Update Malicious Code Protection", content: "Update malicious code protection mechanisms when new releases are available. Evidence: AV update policy, patch log, version records. Policy: AV definitions must be updated at least daily." },
      { title: "SI.L1-3.14.5 — Periodic Scans", content: "Perform periodic scans and real-time scans of files from external sources. Evidence: scheduled scan logs, scan results reports. Policy: full scans must run at least weekly on all systems." },
    ],
  },
  {
    id: "nist-csf",
    name: "NIST Cybersecurity Framework Pack",
    description: "NIST CSF 2.0 core functions — Govern, Identify, Protect, Detect, Respond, Recover — with implementation guidance.",
    category: "Framework",
    version: "2.0.0",
    docs: [
      { title: "GV — Govern", content: "Establish and monitor the organization's cybersecurity risk management strategy, expectations, and policy. Includes risk appetite, roles, policies, and oversight. Evidence: cybersecurity policy, risk register, board-level oversight records." },
      { title: "ID — Identify", content: "Develop an understanding of managing cybersecurity risks to systems, assets, data, and capabilities. Includes asset management, business environment, governance, risk assessment, risk management strategy. Evidence: asset inventory, data flow diagrams, risk assessment results." },
      { title: "PR.AC — Protect: Access Control", content: "Access to assets and associated facilities is limited to authorized users, processes, and devices, consistent with the assessed risk of unauthorized access. Evidence: IAM policies, MFA records, least-privilege reviews." },
      { title: "PR.DS — Protect: Data Security", content: "Information and records (data) are managed consistent with the organization's risk strategy. Includes data-at-rest encryption, data-in-transit protection, backups. Evidence: encryption policy, backup logs, DLP configuration." },
      { title: "PR.IP — Protect: Information Protection Processes", content: "Security policies, processes, and procedures are maintained and used to manage protection of information systems and assets. Evidence: policy library, change management records, configuration baselines." },
      { title: "DE.CM — Detect: Continuous Monitoring", content: "The information system and assets are monitored at discrete intervals to identify cybersecurity events. Evidence: monitoring tool deployment, alert thresholds, log retention policy." },
      { title: "RS.RP — Respond: Response Planning", content: "Response processes and procedures are executed and maintained to ensure timely response to detected cybersecurity events. Evidence: incident response plan, tabletop exercise records, contact list." },
      { title: "RC.RP — Recover: Recovery Planning", content: "Recovery processes and procedures are executed and maintained to ensure timely restoration. Evidence: disaster recovery plan, RTO/RPO targets, recovery test records." },
    ],
  },
  {
    id: "firewall-hardening",
    name: "Firewall Hardening Pack",
    description: "UFW, iptables, and nftables hardening checklists with deny-by-default rules, logging configuration, and audit guidance.",
    category: "Technical",
    version: "1.2.0",
    docs: [
      { title: "UFW Quick-Start Hardening", content: "Step 1: Enable UFW in deny-incoming/allow-outgoing mode. Step 2: Allow only required ports (22/SSH, 443/HTTPS). Step 3: Enable logging (ufw logging on). Step 4: Review rules with 'ufw status verbose'. Step 5: Reload and verify. Evidence: 'ufw status verbose' output screenshot, date-stamped." },
      { title: "iptables Baseline Ruleset", content: "Recommended iptables baseline: -P INPUT DROP, -P FORWARD DROP, -P OUTPUT ACCEPT. Allow established/related connections: -A INPUT -m state --state ESTABLISHED,RELATED -j ACCEPT. Allow loopback: -A INPUT -i lo -j ACCEPT. Log denied: -A INPUT -j LOG --log-prefix 'IPTABLES-DROP: '. Evidence: iptables -L -n -v output, saved rules file." },
      { title: "Deny-by-Default Policy", content: "Deny-by-default means ALL traffic is blocked unless explicitly permitted. Checklist: (1) Default policy is DROP for INPUT and FORWARD. (2) Only documented services have open ports. (3) Rules are reviewed quarterly. (4) Changes require approval. Evidence: policy document, rule change log, quarterly review records." },
      { title: "Firewall Audit Checklist", content: "Monthly audit steps: (1) Export current ruleset. (2) Compare to approved baseline. (3) Identify any new rules not in baseline. (4) Confirm all open ports match running services. (5) Remove unused rules. (6) Log audit completion with reviewer name and date." },
      { title: "Logging and Alerting Configuration", content: "UFW logging levels: off/low/medium/high/full. Recommended: medium (logs blocked and allowed packets). Store logs in /var/log/ufw.log. Forward to SIEM if available. Alert on: port scans, repeated AUTH failures, unexpected outbound connections. Retain logs minimum 90 days." },
    ],
  },
  {
    id: "cmmc-l2",
    name: "CMMC Level 2 Pack",
    description: "All 110 NIST SP 800-171 practices with assessment objectives, evidence requirements, and implementation notes.",
    category: "Compliance",
    version: "2.0.0",
    docs: [
      { title: "CMMC L2 Overview", content: "CMMC Level 2 encompasses all 110 practices from NIST SP 800-171 across 14 domains: AC (22), AT (3), AU (9), CM (9), IA (11), IR (3), MA (6), MP (9), PE (6), PS (2), RA (3), CA (4), SC (16), SI (7). Assessment is conducted by a C3PAO (Certified Third-Party Assessment Organization) every 3 years. Self-assessment is also permitted for certain contracts." },
      { title: "AC Domain — 22 Access Control Practices", content: "AC covers user access, device access, privilege management, remote access, wireless, mobile, and external connections. Key evidence: access control policy, user provisioning/deprovisioning records, privilege review logs, VPN configuration, wireless security settings, mobile device management policy." },
      { title: "AT Domain — 3 Awareness & Training Practices", content: "AT.L2-3.2.1: Security awareness training. AT.L2-3.2.2: Role-based training. AT.L2-3.2.3: Insider threat awareness. Evidence: training records, completion certificates, curriculum content, training frequency policy." },
      { title: "AU Domain — 9 Audit & Accountability Practices", content: "AU covers log creation, content, capacity, review, alerting, reduction, time stamps, protection, and management. Evidence: logging policy, log retention configuration, SIEM records, time synchronization (NTP) configuration, audit trail access controls." },
      { title: "CM Domain — 9 Configuration Management Practices", content: "CM covers baselines, change control, security configurations, least functionality, software blacklisting/whitelisting, user-installed software, and automated change detection. Evidence: STIG/CIS baseline, change management records, software inventory, unauthorized software controls." },
      { title: "IA Domain — 11 Identification & Authentication Practices", content: "IA covers user, device, and process identification; password complexity; MFA; authenticator management; and replay-resistant authentication. Evidence: MFA enrollment records, password policy configuration, authenticator management procedures, PKI policy if applicable." },
      { title: "IR Domain — 3 Incident Response Practices", content: "IR.L2-3.6.1: Incident response capability. IR.L2-3.6.2: Incident reporting. IR.L2-3.6.3: Incident response testing. Evidence: incident response plan, incident log, tabletop exercise records, reporting contacts list, lessons-learned documentation." },
      { title: "MA Domain — 6 Maintenance Practices", content: "MA covers maintenance scheduling, controlled maintenance, equipment sanitization, media removal, nonlocal maintenance authentication, and maintenance personnel screening. Evidence: maintenance log, remote maintenance approval records, sanitization certificates." },
      { title: "MP Domain — 9 Media Protection Practices", content: "MP covers access, marking, storage, transport, sanitization, data protection, and portable media use. Evidence: media handling policy, encryption of portable media, destruction certificates, media inventory, transport authorization records." },
      { title: "PE Domain — 6 Physical Protection Practices", content: "PE covers physical access authorization, monitoring, visitor management, physical access logs, and CUI-area management. Evidence: badge access system records, visitor log, camera footage retention policy, secure area designation documentation." },
      { title: "PS Domain — 2 Personnel Security Practices", content: "PS.L2-3.9.1: Screen individuals before authorizing access. PS.L2-3.9.2: Terminate access upon termination or transfer. Evidence: background check policy, background check completion records, off-boarding checklist, access revocation logs." },
      { title: "RA Domain — 3 Risk Assessment Practices", content: "RA.L2-3.11.1: Risk assessment. RA.L2-3.11.2: Vulnerability scan. RA.L2-3.11.3: Remediation of vulnerabilities. Evidence: risk assessment report, vulnerability scan results, remediation tracking records, scan tool configuration." },
      { title: "CA Domain — 4 Security Assessment Practices", content: "CA covers system assessment, plan of action and milestones (POA&M), monitoring, and assessment of controls in new environments. Evidence: system security plan (SSP), POA&M, assessment report, continuous monitoring strategy." },
      { title: "SC Domain — 16 System & Communications Practices", content: "SC covers boundary protection, network segmentation, denial of service, network communications, CUI encryption in transit, collaborative device policy, mobile code, VoIP policy, session termination, PKI, and network disconnect. Evidence: network diagram, encryption policy, session timeout configuration, PKI certificates." },
      { title: "SI Domain — 7 System & Information Integrity Practices", content: "SI covers malicious code protection, security alerts/advisories, security function verification, software patching, timely response to threats, email/web filtering, and identifying unauthorized use. Evidence: AV deployment, patch management records, email gateway configuration, security alert subscriptions." },
    ],
  },
  {
    id: "nuclear-dd-regulatory",
    name: "Nuclear D&D Regulatory Intelligence Pack",
    description: "MARSSIM FSS, DCGL derivation, 10 CFR 50.82 license termination, ALARA, LLRW classification, DCMA schedule assessment, NRC RAI process, and survey instrument requirements — factual content for local-model regulatory Q&A.",
    category: "Compliance",
    version: "1.0.0",
    docs: [
      {
        title: "MARSSIM Final Status Survey (NUREG-1575 Rev.1)",
        content: "MARSSIM governs final status surveys for NRC-licensed sites. Survey unit classification: Class 1 = highest contamination potential (structures ≤100 m², land ≤2,500 m²); Class 2 = lower potential; Class 3 = negligible residual activity. Minimum sample counts per Table 5-4: Class 1 typically 16–20 (α=0.05, β=0.10). 100% scan coverage required for Class 1 and Class 2. MDC_scan must be ≤DCGL_EMC. Reference area: same material/geology, demonstrably free of contamination. FSS report format: NUREG-1575 Appendix H — omitting any section triggers an NRC RAI.",
      },
      {
        title: "WRS & Sign Tests (MARSSIM §§5.5–5.6)",
        content: "WRS Test: Pool survey unit (n₁) and reference area (n₂) measurements; rank 1 to N; W = sum of survey-unit ranks. PASS if W < W_α (Table A-3, n₁, n₂, α=0.05); FAIL if W ≥ W_α. Sign Test: count Sᵤ = measurements > DCGL_W; PASS if Sᵤ ≤ critical value (Table A-4). EMC rule: ANY single measurement above DCGL_EMC triggers an Elevated Measurement Comparison investigation — cannot be averaged away. Both WRS (or Sign) AND EMC must pass for NRC acceptance.",
      },
      {
        title: "DCGL Derivation (MARSSIM §5 / NUREG/CR-5512)",
        content: "DCGL_W = 25 mrem/yr ÷ (Σ pathway DCFs × occupancy factors). DCFs from NUREG/CR-5512. NRC-published DCGL_W values (residential, surface): C-14: 5,000 dpm/100cm²; H-3: 15,000 dpm/100cm² (both LSC smear ONLY — direct scan impossible); Co-60: 50 Bq/cm²; Cs-137: 66 Bq/cm²; Am-241: 0.04 Bq/cm². DCGL_EMC = DCGL_W × Area Factor (Table B-5): large areas AF≈1.0; 1 m² AF=10–100. Multi-isotope: Sum of Fractions = Σ(cᵢ/DCGL_Wᵢ) ≤ 1.0.",
      },
      {
        title: "License Termination Process (10 CFR 50.82)",
        content: "Sequence: (1) Permanent cessation cert (50.82(a)(1)) → (2) Fuel removal cert (50.82(a)(2)) → (3) PSDAR within 2 years of PCS with 60-day NRC public comment → (4) LTP submitted ≥2 years before FSS with DSAR (NUREG-1700 Rev.2) → (5) FSS conducted per approved LTP → (6) License termination. 60-year limit from PCS. Trust fund: 10 CFR 50.75(b). PSDAR must include: decommissioning activities, milestone schedule, 5-year cost estimate, environmental impact. Annual updates if cost/schedule changes >10%.",
      },
      {
        title: "ALARA Radiation Protection (10 CFR 20.1101(b))",
        content: "10 CFR 20.1101(b): use procedures and engineering controls to achieve doses ALARA. Occupational limits: TEDE 5,000 mrem/yr; lens 15,000 mrem/yr; extremity 50,000 mrem/yr. Public: 100 mrem/yr (20.1301). AL-1 (notify RP): 10–25% annual limit/quarter. AL-2 (formal review): 25–50%. Individual monitoring (10 CFR 20.1502): required when dose may exceed 10% of limit. Records: 10 CFR 20.2106 — kept until NRC terminates license.",
      },
      {
        title: "LLRW Classification (10 CFR 61.55)",
        content: "Class A: C-14 ≤8 Ci/m³, H-3 ≤40, Co-60 ≤700, Cs-137 ≤1, Sr-90 ≤0.04 Ci/m³. Class B: C-14 ≤80, H-3 ≤4,000, Cs-137 ≤44, Sr-90 ≤150 (requires waste form stability). Class C: C-14 ≤2,000, Cs-137 ≤4,600, Sr-90 ≤7,000, Am-241 ≤3.5, Pu-239 ≤0.2 (requires 5m intruder barrier). GTCC: exceeds Class C — no licensed commercial disposal; needs NRC 10 CFR 20.2002 approval. Sum of fractions: Σ(Cᵢ/Class_C_limitᵢ) ≤ 1.0 for mixed waste.",
      },
      {
        title: "Survey Instruments & Calibration (NUREG-1575 §6 / RG 1.86)",
        content: "Alpha (Am-241, Pu-239, Ra-226): large-area proportional counter ≥300 cm², scan speed ≤0.5 m/s. Dust/water invalidates alpha readings. C-14 and H-3: DIRECT SCAN IS IMPOSSIBLE — use smear wipes + LSC only; wipe efficiency ≥10% (30% target) must be documented. Beta/gamma (Co-60, Cs-137, Sr-90): GM thin window ≤7 mg/cm². Calibration: ≤12-month interval; NIST-traceable source; MDC ≤ DCGL_EMC. Records must be available to NRC inspectors.",
      },
      {
        title: "DCMA 14-Point Schedule Assessment",
        content: "Pass thresholds: Logic missing predecessor/successor <5%; Leads (neg lag) 0%; Lags <5%; Non-FS relationships <5%; Hard constraints <5%; High float >44wd <5%; Negative float 0%; High duration >44wd remaining <5%; Invalid dates 0%; Unloaded resources 0%; Missed tasks <5%; CPLI ≥0.95; BEI ≥0.95; SPI ≥0.95. D&D priority: negative float, invalid dates, and hard constraints cascade directly to NRC regulatory milestone breaches. Score: <60% deficient; ≥90% compliant.",
      },
      {
        title: "NRC RAI Process & Submittals (10 CFR 50.4 / 50.9)",
        content: "10 CFR 50.9: all NRC submissions must be complete and accurate in all material respects. PSDAR: 10 CFR 50.82(a)(3), 60-day public comment. LTP: 10 CFR 50.82(a)(9), submitted ≥2 years before FSS. RAI response window: 30 days standard; 60–90 day extensions available. Each open RAI halts NRC staff review. Top RAI triggers: incomplete survey unit classification, MDC not demonstrated ≤DCGL_EMC, WRS/Sign test data missing, calibration records absent, ALARA plan for FSS workers not included.",
      },
      {
        title: "PSDAR / HSA / DSAR Planning Documents (NUREG-1700 Rev.2)",
        content: "HSA (NUREG-1700 §4.1 / 10 CFR 20.1401): identifies contamination locations; classifies structures/land into Class 1/2/3. Must be site-specific — generic templates trigger RAIs. PSDAR (10 CFR 50.82(a)(3)): planned activities, milestone schedule, 5-year cost estimate, environmental impact assessment. DSAR (NUREG-1700 Rev.2): replaces FSAR; describes facility in decommissioning config, accident analysis, RP program, waste management, emergency plan. NRC uses Appendix B as review checklist.",
      },
      {
        title: "Spent Fuel / ISFSI (10 CFR 72 / 10 CFR 50.54(bb))",
        content: "10 CFR 50.54(bb): must maintain spent fuel management program if license transferred or terminated. SFP to ISFSI transfer: typically 5–7 years post-discharge minimum (thermal limit). 10 CFR 72.212 confirmation required before first dry cask loading. SAFSTOR: operate SFP for up to 60 years post-PCS while fuel cools, then DECON; 60-year overall deadline still applies. Dry cask loading campaigns are major critical-path schedule drivers; NRC resident inspector on-site for all campaigns.",
      },
    ],
  },
  {
    id: "network-security",
    name: "Network Security Baseline Pack",
    description: "Network segmentation, VLAN design, DNS security, and monitoring baseline guidance for small-to-medium deployments.",
    category: "Technical",
    version: "1.1.0",
    docs: [
      { title: "Network Segmentation Fundamentals", content: "Segment your network into zones: (1) External/DMZ — public-facing servers. (2) Internal — workstations and internal services. (3) Management — switches, routers, out-of-band access. (4) CUI — systems handling controlled data. Evidence: network diagram showing VLAN IDs and zone boundaries, firewall rules between zones." },
      { title: "VLAN Design Checklist", content: "Recommended VLANs: VLAN 1 (native — unused), VLAN 10 (management), VLAN 20 (servers), VLAN 30 (workstations), VLAN 40 (guest/untrusted), VLAN 50 (CUI). Checklist: (1) No inter-VLAN routing without firewall. (2) Native VLAN unused. (3) VLANs documented. (4) Trunks limited to necessary VLANs only." },
      { title: "DNS Security (DNSSEC + Filtering)", content: "Enable DNSSEC validation on all resolvers. Configure DNS filtering (e.g., Pi-hole, Cisco Umbrella) to block known malicious domains. Log all DNS queries for 90 days. Block DNS over HTTPS (DoH) at the firewall unless explicitly needed. Evidence: resolver config, DNS filter reports, query log sample." },
      { title: "Network Monitoring Baseline", content: "Minimum monitoring: (1) NetFlow/sFlow from core switches. (2) Syslog from all network devices to central collector. (3) SNMP alerts for link up/down and high utilization. (4) Bandwidth baseline established. Alert thresholds: port scan (>50 unique IPs/min), bandwidth spike (>3x baseline), new unknown MAC. Evidence: monitoring tool screenshots, alert rule exports." },
      { title: "Wireless Security Standards", content: "Use WPA3-Enterprise or WPA2-Enterprise with RADIUS. Separate guest SSID on isolated VLAN. Disable WPS on all APs. Enable 802.11w (management frame protection). Rogue AP detection enabled. Evidence: AP configuration exports, RADIUS server log, guest VLAN isolation test results." },
    ],
  },
];

// ── Database table ────────────────────────────────────────────────────────────
async function ensureTable(): Promise<void> {
  // RAG document store — used by ingest, RAG search, and context builder
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sc_rag_docs (
      id          SERIAL PRIMARY KEY,
      title       TEXT NOT NULL,
      content     TEXT NOT NULL,
      metadata    JSONB NOT NULL DEFAULT '{}',
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sc_skill_pack_status (
      pack_id       TEXT PRIMARY KEY,
      pack_version  TEXT NOT NULL,
      doc_count     INT  NOT NULL DEFAULT 0,
      ingested_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      ingest_log    TEXT
    )
  `);
}

// ── GET /skill-packs ──────────────────────────────────────────────────────────
router.get("/skill-packs", async (_req, res) => {
  try {
    await ensureTable();
    type StatusRow = { pack_id: string; pack_version: string; doc_count: number; ingested_at: string };
    const { rows } = await pool.query<StatusRow>(
      `SELECT pack_id, pack_version, doc_count, ingested_at FROM sc_skill_pack_status`
    );
    const statusMap = new Map<string, StatusRow>(
      (rows as StatusRow[]).map((r: StatusRow) => [r.pack_id, r])
    );

    const packs = SKILL_PACKS.map(p => ({
      id: p.id,
      name: p.name,
      description: p.description,
      category: p.category,
      version: p.version,
      docCount: p.docs.length,
      status: statusMap.has(p.id)
        ? (statusMap.get(p.id)!.pack_version === p.version ? "current" : "stale")
        : "not_ingested",
      ingestedAt: statusMap.get(p.id)?.ingested_at ?? null,
      ingestedVersion: statusMap.get(p.id)?.pack_version ?? null,
    }));
    res.json({
      packs,
      overwatchCatalog: getCatalog(),
      knowledgePackCapability: "reference_only_not_executable",
    });
  } catch (err) {
    console.error("[skill-packs] list error:", err);
    res.status(500).json({ error: "Failed to list skill packs" });
  }
});

// ── POST /skill-packs/:packId/ingest ─────────────────────────────────────────
router.post("/skill-packs/:packId/ingest", async (req, res) => {
  const { packId } = req.params;
  const pack = SKILL_PACKS.find(p => p.id === packId);
  if (!pack) return res.status(404).json({ error: "Unknown skill pack" });

  try {
    await ensureTable();

    // Remove stale docs for this pack first (idempotent re-ingest)
    await pool.query(
      `DELETE FROM sc_rag_docs WHERE metadata->>'pack_id' = $1`,
      [packId]
    );

    const inserted: string[] = [];
    for (const doc of pack.docs) {
      // Split into 500-char chunks (simple chunker)
      const chunks: string[] = [];
      let remaining = doc.content;
      while (remaining.length > 0) {
        chunks.push(remaining.slice(0, 500));
        remaining = remaining.slice(500);
      }

      for (let i = 0; i < chunks.length; i++) {
        const chunkText = `[${doc.title}]\n${chunks[i]}`;
        await pool.query(
          `INSERT INTO sc_rag_docs (title, content, metadata, created_at)
           VALUES ($1, $2, $3, NOW())
           ON CONFLICT DO NOTHING`,
          [
            `${doc.title} (chunk ${i + 1}/${chunks.length})`,
            chunkText,
            JSON.stringify({ pack_id: packId, pack_version: pack.version, doc_title: doc.title, chunk: i }),
          ]
        );
        inserted.push(doc.title);
      }
    }

    // Upsert status record
    await pool.query(
      `INSERT INTO sc_skill_pack_status (pack_id, pack_version, doc_count, ingested_at, ingest_log)
       VALUES ($1, $2, $3, NOW(), $4)
       ON CONFLICT (pack_id) DO UPDATE
         SET pack_version = EXCLUDED.pack_version,
             doc_count    = EXCLUDED.doc_count,
             ingested_at  = EXCLUDED.ingested_at,
             ingest_log   = EXCLUDED.ingest_log`,
      [packId, pack.version, pack.docs.length, `Ingested ${pack.docs.length} docs, ${inserted.length} chunks`]
    );

    res.json({ ok: true, packId, packVersion: pack.version, docsIngested: pack.docs.length, chunksIngested: inserted.length });
  } catch (err) {
    console.error("[skill-packs] ingest error:", err);
    res.status(500).json({ error: "Ingest failed" });
  }
});

// ── DELETE /skill-packs/:packId ───────────────────────────────────────────────
router.delete("/skill-packs/:packId", async (req, res) => {
  const { packId } = req.params;
  try {
    await ensureTable();
    const { rowCount: docsRemoved } = await pool.query(
      `DELETE FROM sc_rag_docs WHERE metadata->>'pack_id' = $1`,
      [packId]
    );
    await pool.query(`DELETE FROM sc_skill_pack_status WHERE pack_id = $1`, [packId]);
    res.json({ ok: true, packId, docsRemoved });
  } catch (err) {
    console.error("[skill-packs] delete error:", err);
    res.status(500).json({ error: "Remove failed" });
  }
});

// ── GET /skill-packs/corpus-status ───────────────────────────────────────────
router.get("/skill-packs/corpus-status", async (_req, res) => {
  try {
    type CountRow = { total: string };
    const { rows } = await pool.query<CountRow>(`SELECT COUNT(*) AS total FROM sc_rag_docs`);
    const total = parseInt((rows as CountRow[])[0]?.total ?? "0", 10);
    res.json({ totalDocs: total });
  } catch {
    res.json({ totalDocs: 0 });
  }
});

// ── POST /skill-packs/ask ─────────────────────────────────────────────────────
router.post("/skill-packs/ask", async (req, res) => {
  const { question } = req.body as { question?: string };
  if (!question) return res.status(400).json({ error: "question required" });

  try {
    type DocRow = { title: string; content: string };
    const { rows: docs } = await pool.query<DocRow>(
      `SELECT title, content FROM sc_rag_docs
       WHERE content ILIKE $1
       ORDER BY created_at DESC LIMIT 5`,
      [`%${question.slice(0, 60)}%`]
    );
    const context = (docs as DocRow[]).map((d: DocRow) => `[${d.title}]\n${d.content}`).join("\n\n");

    // Inject nuclear D&D regulatory knowledge blocks for any detected topics.
    // The skill-packs/ask endpoint always runs against the local model (forceLocal),
    // so explicit knowledge injection is essential — local models have no trained
    // NRC regulatory content and will hallucinate CFR numbers without it.
    const nuclearTopics = detectTopics(question);
    const nuclearKnowledge = buildKnowledgeContext(nuclearTopics, { isLocal: true });
    const systemContent =
      `You are a compliance and nuclear D&D regulatory expert running on a local SpiderClaw node. ` +
      `Answer using the provided skill-pack context plus the regulatory knowledge below. ` +
      `Cite specific CFR sections and NUREG documents. Never fabricate regulation numbers.` +
      (nuclearKnowledge ? nuclearKnowledge : "") +
      `\n\nSkill Pack Context:\n${context || "No relevant docs found in corpus."}`;

    const ep = await resolveOpenAICompatEndpoint({ forceLocal: true });
    const client = new OpenAI({ baseURL: ep.baseUrl, apiKey: ep.apiKey });
    const completion = await client.chat.completions.create({
      model: ep.model,
      messages: [
        { role: "system", content: systemContent },
        { role: "user", content: question },
      ],
      max_tokens: 400,
    });
    const answer = completion.choices[0]?.message?.content ?? "No answer.";
    res.json({ answer, sourceDocs: (docs as DocRow[]).length });
  } catch (err) {
    console.error("[skill-packs] ask error:", err);
    res.status(500).json({ error: "Query failed" });
  }
});

export default router;
