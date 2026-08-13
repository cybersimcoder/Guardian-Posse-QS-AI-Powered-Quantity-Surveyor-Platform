/**
 * Zapier Evidence Control Mapper
 * Keyword-pattern + AI fallback mapper for 5 regulatory frameworks:
 *   CMMC L2 · NIST SP 800-53 · NIST AI RMF · NERC CIP · NRC / 10 CFR
 */

export interface ControlRef {
  framework: "CMMC" | "NIST-800-53" | "NIST-AI-RMF" | "NERC-CIP" | "NRC";
  controlId: string;
  title: string;
  confidence: "high" | "medium" | "low";
}

export interface MappingResult {
  controls: ControlRef[];
  primaryFramework: string;
  primaryControl: string;
  method: "keyword" | "ai" | "hybrid";
  classifiedAt: string;
}

// ── Pattern catalogue ────────────────────────────────────────────────────────

interface ControlPattern {
  pattern: RegExp;
  refs: Omit<ControlRef, "confidence">[];
}

const PATTERNS: ControlPattern[] = [
  // ── Access / Auth ────────────────────────────────────────────────────────
  {
    pattern: /\b(login|logon|sign.?in|auth(?:entication|enticate)?|credential|password|mfa|2fa|sso|session|token|jwt|bearer)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "AC.L2-3.1.1",  title: "Authorized Access Control" },
      { framework: "NIST-800-53", controlId: "AC-2",         title: "Account Management" },
      { framework: "NIST-800-53", controlId: "IA-2",         title: "Identification and Authentication" },
    ],
  },
  // ── Privilege / Role ─────────────────────────────────────────────────────
  {
    pattern: /\b(admin|privilege[d]?|role|permission|rbac|least.?privilege|superuser|root|sudo)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "AC.L2-3.1.2",  title: "Transaction & Function Control" },
      { framework: "NIST-800-53", controlId: "AC-3",         title: "Access Enforcement" },
      { framework: "NIST-800-53", controlId: "AC-6",         title: "Least Privilege" },
    ],
  },
  // ── Audit / Logging ──────────────────────────────────────────────────────
  {
    pattern: /\b(log(?:ged|ging)?|audit|record|event|trail|siem|splunk|telemetry|activity|trace)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "AU.L2-3.3.1",  title: "Create & Retain Audit Logs" },
      { framework: "NIST-800-53", controlId: "AU-2",         title: "Event Logging" },
      { framework: "NIST-800-53", controlId: "AU-12",        title: "Audit Record Generation" },
      { framework: "NERC-CIP",    controlId: "CIP-007-R4",   title: "System Security Management — Logging" },
    ],
  },
  // ── Configuration / Baseline ─────────────────────────────────────────────
  {
    pattern: /\b(config(?:uration)?|baseline|hardening|setting|policy|cis.?benchmark|stig|drift)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "CM.L2-3.4.1",  title: "Establish Configuration Baselines" },
      { framework: "CMMC",        controlId: "CM.L2-3.4.2",  title: "Enforce Security Config Settings" },
      { framework: "NIST-800-53", controlId: "CM-2",         title: "Baseline Configuration" },
      { framework: "NIST-800-53", controlId: "CM-6",         title: "Configuration Settings" },
      { framework: "NERC-CIP",    controlId: "CIP-010-R1",   title: "Configuration Change Management" },
    ],
  },
  // ── Patch / Update / Flaw ────────────────────────────────────────────────
  {
    pattern: /\b(patch(?:ing)?|update|upgrade|cve|nvd|flaw|remediat(?:e|ion)|hotfix|firmware)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "SI.L2-3.14.1", title: "Identify & Manage System Flaws" },
      { framework: "NIST-800-53", controlId: "SI-2",         title: "Flaw Remediation" },
      { framework: "NIST-800-53", controlId: "RA-5",         title: "Vulnerability Monitoring and Scanning" },
      { framework: "NERC-CIP",    controlId: "CIP-007-R2",   title: "Ports & Services / Patch Management" },
    ],
  },
  // ── Vulnerability / Scan ─────────────────────────────────────────────────
  {
    pattern: /\b(vulnerab(?:ility|le)|scan(?:ning)?|nessus|nmap|pentest|penetration|red.?team|exploit)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "RA.L2-3.11.2", title: "Vulnerability Scanning" },
      { framework: "NIST-800-53", controlId: "RA-5",         title: "Vulnerability Monitoring and Scanning" },
      { framework: "CMMC",        controlId: "CA.L2-3.12.1", title: "Periodically Assess Security Controls" },
    ],
  },
  // ── Incident ─────────────────────────────────────────────────────────────
  {
    pattern: /\b(incident|breach|alert|ioc|indicator.?of.?compromise|anomaly|intrusion|malware|ransomware|phish)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "IR.L2-3.6.1",  title: "Incident Handling" },
      { framework: "CMMC",        controlId: "IR.L2-3.6.2",  title: "Incident Reporting" },
      { framework: "NIST-800-53", controlId: "IR-4",         title: "Incident Handling" },
      { framework: "NIST-800-53", controlId: "IR-6",         title: "Incident Reporting" },
      { framework: "NERC-CIP",    controlId: "CIP-008-R1",   title: "Incident Response Plan" },
    ],
  },
  // ── Monitoring / Continuous ───────────────────────────────────────────────
  {
    pattern: /\b(monitor(?:ing)?|continuous|surveillance|watch|detect(?:ion)?|sensor|probe|heartbeat|health.?check)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "CA.L2-3.12.3", title: "Monitor Security Controls Ongoing" },
      { framework: "NIST-800-53", controlId: "CA-7",         title: "Continuous Monitoring" },
      { framework: "NIST-800-53", controlId: "SI-4",         title: "System Monitoring" },
    ],
  },
  // ── Encryption / Crypto / Key ────────────────────────────────────────────
  {
    pattern: /\b(encrypt(?:ion)?|crypto|tls|ssl|key.?rotation?|pki|certificate|hmac|aes|rsa|pqc|ml-kem|ml-dsa|seal)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "SC.L2-3.13.8", title: "Cryptographic Mechanisms" },
      { framework: "NIST-800-53", controlId: "SC-28",        title: "Protection of Information at Rest" },
      { framework: "NIST-800-53", controlId: "SC-8",         title: "Transmission Confidentiality and Integrity" },
      { framework: "NERC-CIP",    controlId: "CIP-005-R2",   title: "Electronic Security Perimeters — Encryption" },
    ],
  },
  // ── Network / Boundary ───────────────────────────────────────────────────
  {
    pattern: /\b(network|firewall|boundary|perimeter|vpn|dmz|vlan|routing|port|dns|dhcp|ip.?address)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "SC.L2-3.13.1", title: "Monitor & Control Comms at Boundaries" },
      { framework: "NIST-800-53", controlId: "SC-7",         title: "Boundary Protection" },
      { framework: "NERC-CIP",    controlId: "CIP-005-R1",   title: "Electronic Security Perimeter" },
    ],
  },
  // ── Supply Chain / Vendor ────────────────────────────────────────────────
  {
    pattern: /\b(supply.?chain|vendor|third.?party|contractor|sbom|software.?bill|provenance|dependency)\b/i,
    refs: [
      { framework: "NIST-800-53", controlId: "SA-12",        title: "Supply Chain Protection" },
      { framework: "NIST-800-53", controlId: "SR-3",         title: "Supply Chain Controls and Processes" },
      { framework: "NERC-CIP",    controlId: "CIP-013-R1",   title: "Supply Chain Risk Management Plan" },
    ],
  },
  // ── Risk Assessment ───────────────────────────────────────────────────────
  {
    pattern: /\b(risk.?assess(?:ment)?|poam|plan.?of.?action|residual.?risk|threat.?model|impact.?level|bia)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "RA.L2-3.11.1", title: "Risk Assessments" },
      { framework: "NIST-800-53", controlId: "RA-3",         title: "Risk Assessment" },
      { framework: "NIST-800-53", controlId: "PM-9",         title: "Risk Management Strategy" },
    ],
  },
  // ── Backup / Recovery / BCP ───────────────────────────────────────────────
  {
    pattern: /\b(backup|restore|recover(?:y)?|bcp|disaster.?recovery|rto|rpo|failover|continuity)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "RE.L2-3.15.1", title: "Manage Backups" },
      { framework: "NIST-800-53", controlId: "CP-9",         title: "System Backup" },
      { framework: "NIST-800-53", controlId: "CP-10",        title: "System Recovery and Reconstitution" },
    ],
  },
  // ── Personnel / Training ──────────────────────────────────────────────────
  {
    pattern: /\b(training|awareness|personnel|background.?check|screen|onboard|offboard|clearance|hire|termination)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "PS.L2-3.9.1",  title: "Screen Individuals" },
      { framework: "CMMC",        controlId: "AT.L2-3.2.1",  title: "Security Awareness Training" },
      { framework: "NIST-800-53", controlId: "AT-2",         title: "Literacy Training and Awareness" },
    ],
  },
  // ── Maintenance ───────────────────────────────────────────────────────────
  {
    pattern: /\b(maintenance|servic(?:e|ing)|repair|overhaul|calibrat(?:e|ion)|preventive)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "MA.L2-3.7.1",  title: "Perform Maintenance" },
      { framework: "NIST-800-53", controlId: "MA-2",         title: "Controlled Maintenance" },
    ],
  },
  // ── Physical ─────────────────────────────────────────────────────────────
  {
    pattern: /\b(physical|facility|badge|camera|cctv|lock|door|visitor|data.?center|rack|cage)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "PE.L2-3.10.1", title: "Limit Physical Access" },
      { framework: "NIST-800-53", controlId: "PE-2",         title: "Physical Access Authorizations" },
    ],
  },
  // ── AI Governance ─────────────────────────────────────────────────────────
  {
    pattern: /\b(ai.?govern(?:ance)?|model|llm|bias|hallucin|explainab|accountability|ai.?risk|ai.?decision|alignment)\b/i,
    refs: [
      { framework: "NIST-AI-RMF", controlId: "GOVERN 1.1",  title: "AI Risk Management Policies" },
      { framework: "NIST-AI-RMF", controlId: "GOVERN 5.1",  title: "Organizational Policies for AI" },
      { framework: "NIST-AI-RMF", controlId: "MAP 1.1",     title: "AI System Context Established" },
    ],
  },
  // ── AI Deployment / Monitoring ────────────────────────────────────────────
  {
    pattern: /\b(deploy(?:ment)?|inference|production|ml.?ops|model.?monitor|drift.?detect|feedback.?loop)\b/i,
    refs: [
      { framework: "NIST-AI-RMF", controlId: "MANAGE 2.2",  title: "Mechanisms to Sustain AI Deployment" },
      { framework: "NIST-AI-RMF", controlId: "MEASURE 2.5", title: "AI Risk Metrics Defined" },
      { framework: "NIST-800-53", controlId: "SA-15",        title: "Development Process, Standards, Tools" },
    ],
  },
  // ── OT / ICS / SCADA ─────────────────────────────────────────────────────
  {
    pattern: /\b(ot\b|ics|scada|plc|hmi|dcs|industrial|operational.?tech|modbus|dnp3|iec.?62443)\b/i,
    refs: [
      { framework: "NERC-CIP",    controlId: "CIP-002-R1",   title: "BES Cyber System Categorization" },
      { framework: "NERC-CIP",    controlId: "CIP-003-R1",   title: "Security Management Controls" },
      { framework: "NIST-800-53", controlId: "PE-20",        title: "Asset Monitoring and Tracking" },
    ],
  },
  // ── Grid / BES ───────────────────────────────────────────────────────────
  {
    pattern: /\b(grid|bes\b|bulk.?electric|substation|relay|erc|balancing.?authority|rto\b|iso\b)\b/i,
    refs: [
      { framework: "NERC-CIP",    controlId: "CIP-002-R1",   title: "BES Cyber Asset Identification" },
      { framework: "NERC-CIP",    controlId: "CIP-007-R1",   title: "Ports and Services" },
      { framework: "NERC-CIP",    controlId: "CIP-011-R1",   title: "BES Cyber System Information Protection" },
    ],
  },
  // ── Nuclear / Decommissioning ────────────────────────────────────────────
  {
    pattern: /\b(nuclear|decommission(?:ing)?|nrc\b|10.?cfr|reactor|fuel|radiation|sfp\b|spent.?fuel|nepa|license.?terminat)\b/i,
    refs: [
      { framework: "NRC",         controlId: "10 CFR 73.54",  title: "Cyber Security Plan for Nuclear Power Reactors" },
      { framework: "NRC",         controlId: "10 CFR 50.82",  title: "Termination of License" },
      { framework: "NRC",         controlId: "10 CFR 50.75",  title: "Decommissioning Funding Assurance" },
    ],
  },
  // ── Decommissioning Funding / Financial ───────────────────────────────────
  {
    pattern: /\b(funding|trust.?fund|escrow|decommissioning.?cost|site.?restoration|waste.?disposal)\b/i,
    refs: [
      { framework: "NRC",         controlId: "10 CFR 50.75(h)", title: "Decommissioning Trust Fund Reporting" },
      { framework: "NRC",         controlId: "10 CFR 50.82(a)", title: "Post-Shutdown Decommissioning Activities Report" },
    ],
  },
  // ── Radiation / Survey ───────────────────────────────────────────────────
  {
    pattern: /\b(radiation|survey|dosimetry|contamination|rem\b|sievert|hot.?spot|decontaminat)\b/i,
    refs: [
      { framework: "NRC",         controlId: "10 CFR 20.1501", title: "Radiation Surveys" },
      { framework: "NRC",         controlId: "NUREG-0800",     title: "Standard Review Plan — Radiation Protection" },
    ],
  },
  // ── Change Management ────────────────────────────────────────────────────
  {
    pattern: /\b(change.?order|change.?request|cr\b|change.?control|change.?board|cab\b|ecr\b)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "CM.L2-3.4.3",  title: "User-Installed Software / Change Control" },
      { framework: "NIST-800-53", controlId: "CM-3",         title: "Configuration Change Control" },
      { framework: "NERC-CIP",    controlId: "CIP-010-R1",   title: "Configuration Change Management" },
    ],
  },
  // ── Assessment / Audit ───────────────────────────────────────────────────
  {
    pattern: /\b(assess(?:ment)?|audit|sar\b|ssp\b|ato\b|accreditation|authorization|fedramp|fisma|cmmc.?assessment)\b/i,
    refs: [
      { framework: "CMMC",        controlId: "CA.L2-3.12.1", title: "Periodically Assess Controls" },
      { framework: "NIST-800-53", controlId: "CA-2",         title: "Control Assessments" },
      { framework: "NIST-800-53", controlId: "PM-3",         title: "Information Security Resources" },
    ],
  },
];

// ── Keyword matcher ──────────────────────────────────────────────────────────

function keywordMap(text: string): ControlRef[] {
  const combined = text.toLowerCase();
  const hits: Map<string, ControlRef> = new Map();

  for (const { pattern, refs } of PATTERNS) {
    if (pattern.test(combined)) {
      for (const ref of refs) {
        const key = `${ref.framework}:${ref.controlId}`;
        if (!hits.has(key)) {
          hits.set(key, { ...ref, confidence: "medium" });
        }
      }
    }
  }

  // Boost confidence when multiple patterns touch same control
  const counts: Map<string, number> = new Map();
  for (const [k] of hits) counts.set(k, (counts.get(k) ?? 0) + 1);
  for (const [k, ref] of hits) {
    if ((counts.get(k) ?? 0) >= 2) ref.confidence = "high";
  }

  return Array.from(hits.values()).slice(0, 8); // cap at 8 controls
}

// ── AI classifier (Anthropic fallback) ──────────────────────────────────────

async function aiClassify(
  source: string,
  eventType: string,
  description: string,
): Promise<ControlRef[] | null> {
  const baseUrl = process.env["AI_INTEGRATIONS_ANTHROPIC_BASE_URL"];
  const apiKey  = process.env["AI_INTEGRATIONS_ANTHROPIC_API_KEY"];
  if (!baseUrl || !apiKey) return null;

  const prompt = `You are a compliance control classifier. Given this business event, return a JSON array of up to 5 matching regulatory controls. Only output valid JSON, nothing else.

Event source: ${source}
Event type: ${eventType}
Description: ${description}

Return format (array):
[{"framework":"CMMC|NIST-800-53|NIST-AI-RMF|NERC-CIP|NRC","controlId":"<id>","title":"<title>","confidence":"high|medium|low"}]

Frameworks to consider: CMMC L2 (e.g. AC.L2-3.1.1), NIST SP 800-53 (e.g. AU-2), NIST AI RMF (e.g. GOVERN 1.1), NERC CIP (e.g. CIP-007-R4), NRC/10 CFR (e.g. 10 CFR 73.54).`;

  try {
    const res = await fetch(`${baseUrl}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-3-5-haiku-20241022",
        max_tokens: 512,
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { content?: { text: string }[] };
    const text = data.content?.[0]?.text ?? "";
    const parsed = JSON.parse(text) as ControlRef[];
    return Array.isArray(parsed) ? parsed.slice(0, 5) : null;
  } catch {
    return null;
  }
}

// ── Public API ───────────────────────────────────────────────────────────────

export async function mapToControls(
  source: string,
  eventType: string,
  description: string,
): Promise<MappingResult> {
  const text = [source, eventType, description].join(" ");
  const kwControls = keywordMap(text);

  let aiControls: ControlRef[] | null = null;
  let method: MappingResult["method"] = "keyword";

  if (description.length > 10) {
    aiControls = await aiClassify(source, eventType, description);
  }

  // Merge: AI results first, then keyword fills gaps
  const merged: Map<string, ControlRef> = new Map();
  if (aiControls) {
    method = "hybrid";
    for (const c of aiControls) merged.set(`${c.framework}:${c.controlId}`, c);
  }
  for (const c of kwControls) {
    const k = `${c.framework}:${c.controlId}`;
    if (!merged.has(k)) merged.set(k, c);
  }

  if (merged.size === 0) {
    // Fallback: generic catch-all
    merged.set("NIST-800-53:PM-9", {
      framework: "NIST-800-53",
      controlId: "PM-9",
      title: "Risk Management Strategy",
      confidence: "low",
    });
  }

  const controls = Array.from(merged.values()).slice(0, 8);
  const primary = controls.find((c) => c.confidence === "high") ?? controls[0];

  return {
    controls,
    primaryFramework: primary.framework,
    primaryControl:   primary.controlId,
    method,
    classifiedAt: new Date().toISOString(),
  };
}
