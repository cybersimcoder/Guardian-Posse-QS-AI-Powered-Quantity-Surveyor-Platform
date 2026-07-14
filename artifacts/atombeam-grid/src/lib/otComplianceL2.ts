/**
 * OT Compliance Level 2 — Supervisory Network
 * Data model for Purdue Model zone analysis, firewall boundary rules,
 * segmentation checklist, and bridge to Guardian Posse QS tools.
 */

// ─── Purdue Model zones ──────────────────────────────────────────────────────

export interface PurdueZone {
  level: number;
  label: string;
  sublabel: string;
  examples: string[];
  protocols: string[];
  highlight?: boolean;
  color: string;
  border: string;
  bg: string;
}

export const PURDUE_ZONES: PurdueZone[] = [
  {
    level: 4,
    label: "Level 4 — Enterprise / Business",
    sublabel: "IT network, ERP, corporate email, internet",
    examples: ["ERP / SAP", "Corporate LAN", "Email servers", "Internet DMZ"],
    protocols: ["HTTP/S", "SMTP", "SQL", "REST"],
    color: "text-muted-foreground",
    border: "border-border/40",
    bg: "bg-background/20",
  },
  {
    level: 3,
    label: "Level 3 — Operations / Site",
    sublabel: "Production planning, scheduling, OT historian",
    examples: ["OT Historian", "Patch management", "Operations DB", "Asset inventory"],
    protocols: ["OPC DA/UA", "SQL", "FTP/SFTP", "HTTPS"],
    color: "text-sky-400",
    border: "border-sky-500/30",
    bg: "bg-sky-500/5",
  },
  {
    level: 2,
    label: "Level 2 — Supervisory Control",
    sublabel: "SCADA servers, HMI workstations, Engineering Workstations",
    examples: ["SCADA server", "HMI workstations", "EWS / historian client", "Alarm management"],
    protocols: ["Modbus/TCP", "OPC DA/UA", "DNP3 over TCP", "EtherNet/IP"],
    color: "text-primary",
    border: "border-primary/60",
    bg: "bg-primary/10",
    highlight: true,
  },
  {
    level: 1,
    label: "Level 1 — Basic Control",
    sublabel: "PLCs, RTUs, DCS controllers",
    examples: ["PLCs (OpenPLC, ControlLogix)", "RTUs", "DCS controllers", "Safety controllers"],
    protocols: ["Modbus RTU/TCP", "EtherNet/IP", "PROFINET", "DNP3"],
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/5",
  },
  {
    level: 0,
    label: "Level 0 — Field / Process",
    sublabel: "Sensors, actuators, transmitters, drives",
    examples: ["Sensors / transmitters", "Actuators / valves", "VFDs", "Safety sensors (SIS)"],
    protocols: ["4-20mA", "HART", "Fieldbus", "Profibus"],
    color: "text-muted-foreground/60",
    border: "border-border/30",
    bg: "bg-background/10",
  },
];

// ─── Firewall boundary definitions ──────────────────────────────────────────

export interface FirewallRule {
  protocol: string;
  port: string;
  direction: "L2→L1" | "L1→L2" | "bidirectional" | "L3→L2" | "L2→L3";
  posture: "ALLOW" | "DENY" | "RESTRICT" | "ALLOW-UNIDIRECTIONAL";
  risk: "low" | "medium" | "high" | "critical";
  rationale: string;
  standard: string;
}

export interface FirewallBoundary {
  id: string;
  label: string;
  sublabel: string;
  from: string;
  to: string;
  designPattern: string;
  rules: FirewallRule[];
}

export const FIREWALL_BOUNDARIES: FirewallBoundary[] = [
  {
    id: "fw-l1-l2",
    label: "Firewall 1 — Control Network",
    sublabel: "L1 (PLCs/RTUs) ↔ L2 (SCADA/HMI)",
    from: "Level 1 — Basic Control",
    to: "Level 2 — Supervisory Control",
    designPattern: "Unidirectional data diode or stateful firewall. Recommended: allow OT protocol polling only from L2→L1 direction. Block all unsolicited connections from L1→L2.",
    rules: [
      { protocol: "Modbus/TCP", port: "502",   direction: "L2→L1",         posture: "ALLOW-UNIDIRECTIONAL", risk: "low",      rationale: "SCADA polls PLCs. Allow L2-initiated only; block L1-initiated Modbus to prevent lateral movement.",          standard: "ISA/IEC 62443 SR-5.2, NERC CIP-005 R1" },
      { protocol: "EtherNet/IP", port: "44818", direction: "L2→L1",        posture: "ALLOW-UNIDIRECTIONAL", risk: "low",      rationale: "EtherNet/IP CIP scanning from SCADA only. Block reverse direction.",                                        standard: "ISA/IEC 62443 SR-5.1, NIST 800-82 SC-7" },
      { protocol: "DNP3 over TCP", port: "20000", direction: "L2→L1",      posture: "ALLOW-UNIDIRECTIONAL", risk: "low",      rationale: "DNP3 master (SCADA) to RTU slaves. Unsolicited responses from RTU require explicit allow by port.",             standard: "ISA/IEC 62443 SR-3.1, NERC CIP-007 R3" },
      { protocol: "RDP",       port: "3389",   direction: "bidirectional",  posture: "DENY",                 risk: "critical", rationale: "Remote Desktop to PLCs/RTUs is a known TRITON/TRISIS attack vector. Block at all OT zone boundaries.",        standard: "CISA ICS Advisory, NERC CIP-007 R1" },
      { protocol: "SMB",       port: "445",    direction: "bidirectional",  posture: "DENY",                 risk: "critical", rationale: "SMB file sharing between control and field layers is an active ransomware pivot path. Deny unconditionally.", standard: "CISA AA22-264A, NIST 800-82 CM-7" },
      { protocol: "ICMP",      port: "—",      direction: "bidirectional",  posture: "RESTRICT",             risk: "medium",   rationale: "Limit ICMP to echo request/reply for OT device health monitoring. Block timestamp/info requests.",           standard: "ISA/IEC 62443 SR-5.2" },
      { protocol: "NTP",       port: "123/UDP",direction: "L1→L2",         posture: "ALLOW-UNIDIRECTIONAL", risk: "low",      rationale: "PLCs sync time from the L2 NTP hierarchy. L2 must NOT sync from L1 (isolation direction).",               standard: "NERC CIP-002 R1, IEC 62443 SR-2.11" },
      { protocol: "SSH",       port: "22",     direction: "L2→L1",         posture: "RESTRICT",             risk: "medium",   rationale: "SSH access to PLC/RTU management interface from EWS. Require PKI auth; log all sessions.",                  standard: "NERC CIP-007 R5, ISA/IEC 62443 SR-1.1" },
    ],
  },
  {
    id: "fw-l2-dmz",
    label: "Firewall 2 — Supervisory DMZ",
    sublabel: "L2 (SCADA/HMI) ↔ DMZ ↔ L3 (Operations/Historian)",
    from: "Level 2 — Supervisory",
    to: "Level 3 — Operations (via DMZ)",
    designPattern: "Dual-firewall DMZ. No direct L2↔L3 path — all data flows through OT historian or data diode in the DMZ. The DMZ hosts the OPC proxy, historian writer, and patch server.",
    rules: [
      { protocol: "OPC DA/UA",   port: "4840",   direction: "L2→L3",       posture: "ALLOW-UNIDIRECTIONAL", risk: "low",      rationale: "OPC UA historian write from L2 SCADA to L3 historian. Allow L2-initiated TCP to OPC server only.",           standard: "ISA/IEC 62443 SR-3.1, NIST 800-82 SC-7" },
      { protocol: "OPC DA (DCOM)", port: "135+dynamic", direction: "bidirectional", posture: "DENY",         risk: "high",     rationale: "Classic OPC DA uses DCOM dynamic ports — impossible to firewall cleanly. Migrate to OPC UA.",                standard: "ISA/IEC 62443 SR-5.2 (note)" },
      { protocol: "HTTPS",       port: "443",    direction: "L3→L2",       posture: "RESTRICT",             risk: "medium",   rationale: "Patch management server in L3 pushing to L2 workstations. Restrict to specific source/dest IPs and signed packages only.", standard: "NERC CIP-007 R2, ISA/IEC 62443 SR-7.6" },
      { protocol: "SQL/DB",      port: "1433",   direction: "bidirectional",posture: "DENY",                 risk: "high",     rationale: "Direct SQL access from L3 to L2 historian databases exposes raw process data. Use OPC UA or historian replication instead.", standard: "ISA/IEC 62443 SR-4.1, NIST 800-82 AC-3" },
      { protocol: "RDP",         port: "3389",   direction: "bidirectional",posture: "DENY",                 risk: "critical", rationale: "L3 → L2 RDP bypasses DMZ isolation. Use jump server in DMZ with MFA + session recording.",                  standard: "CISA ICS Advisory, NERC CIP-005 R1" },
      { protocol: "FTP",         port: "21",     direction: "bidirectional",posture: "DENY",                 risk: "high",     rationale: "FTP is cleartext. Use SFTP on port 22 with PKI auth for any file transfers through the DMZ.",                standard: "ISA/IEC 62443 SR-4.3" },
      { protocol: "SFTP",        port: "22/TCP", direction: "L3→DMZ",      posture: "RESTRICT",             risk: "low",      rationale: "Patch / configuration files from L3 to DMZ jump server. PKI auth required; log all sessions.",                standard: "NERC CIP-007 R5, ISA/IEC 62443 SR-1.5" },
      { protocol: "Syslog/TLS",  port: "6514",   direction: "L2→L3",       posture: "ALLOW-UNIDIRECTIONAL", risk: "low",      rationale: "L2 security events forwarded to L3 SIEM. TLS required; L3 must not initiate connections to L2 syslog.",     standard: "ISA/IEC 62443 SR-2.8, NERC CIP-005 R1.3" },
    ],
  },
];

// ─── Segmentation checklist ──────────────────────────────────────────────────

export interface SegmentationItem {
  id: string;
  control: string;
  standard: string;
  title: string;
  description: string;
  verificationSteps: string[];
  risk: "critical" | "high" | "medium" | "low";
  category: "architecture" | "access" | "monitoring" | "patching" | "protocol";
}

export const SEGMENTATION_CHECKLIST: SegmentationItem[] = [
  {
    id: "SEG-01", category: "architecture",
    control: "SR-5.1", standard: "ISA/IEC 62443-3-3",
    title: "Network Segmentation — Zone Boundaries Defined",
    description: "The control network is physically or logically separated from the supervisory and corporate networks into distinct Zones and Conduits as defined in ISA/IEC 62443.",
    verificationSteps: ["Confirm network diagrams show distinct L1/L2/L3 zones", "Verify no flat routed path between zones without a firewall", "Confirm Zone and Conduit register exists and is current"],
    risk: "critical",
  },
  {
    id: "SEG-02", category: "architecture",
    control: "SR-5.2", standard: "ISA/IEC 62443-3-3",
    title: "Zone Boundary Protection — All Conduits Governed",
    description: "All data flows between zones traverse a defined Conduit with explicit allow-rules. No uncontrolled network paths exist between the supervisory zone and any adjacent zone.",
    verificationSteps: ["Run a port scan from L3 test host toward L2 network — no response expected on unintended ports", "Review firewall rule base for any 'any→any' or overly broad rules", "Verify DMZ hosts are the only endpoints with dual-zone connectivity"],
    risk: "critical",
  },
  {
    id: "SEG-03", category: "access",
    control: "CIP-005-7 R1", standard: "NERC CIP",
    title: "Electronic Security Perimeter — ESP Documented",
    description: "All Electronic Access Points (EAPs) into the BES Cyber System are identified, documented, and controlled. The L2 supervisory zone constitutes an ESP under CIP-002 categorization.",
    verificationSteps: ["Confirm ESP documentation lists all ingress/egress points", "Verify each EAP has explicit allow/deny rules — no implicit allows", "Confirm ESP log review is performed at least every 90 days"],
    risk: "critical",
  },
  {
    id: "SEG-04", category: "access",
    control: "CIP-007-6 R1", standard: "NERC CIP",
    title: "Ports & Services — Minimum Necessary Only",
    description: "Only ports and services required for OT function are enabled on L2 assets. All unnecessary listening ports are disabled at the OS and firewall layer.",
    verificationSteps: ["Run nmap/netstat on L2 HMI hosts and compare to approved port list", "Verify Windows Firewall / host FW rules match network FW posture", "Confirm no RDP/SMB accessible from outside L2"],
    risk: "high",
  },
  {
    id: "SEG-05", category: "access",
    control: "SR-1.13", standard: "ISA/IEC 62443-3-3",
    title: "Remote Access — All Paths Via Authenticated Jump Server",
    description: "All remote access to the L2 supervisory zone is via a DMZ-hosted jump server with MFA enforced. No direct VPN termination inside L2.",
    verificationSteps: ["Confirm VPN concentrator is in DMZ, not inside L2", "Verify jump server enforces MFA (certificate + OTP or hardware token)", "Audit remote access session logs for the past 30 days"],
    risk: "high",
  },
  {
    id: "SEG-06", category: "monitoring",
    control: "SR-6.2", standard: "ISA/IEC 62443-3-3",
    title: "Continuous Monitoring — IDS/IPS on All Zone Conduits",
    description: "OT-aware intrusion detection (e.g., Claroty, Dragos, Nozomi) is deployed on all conduits into/out of the L2 zone and is actively alerting.",
    verificationSteps: ["Confirm SPAN/TAP coverage on all L2 switch uplinks", "Verify OT protocol baselines are defined (normal Modbus function codes, DNP3 object classes)", "Confirm SIEM receives L2 IDS alerts with ≤15min latency"],
    risk: "high",
  },
  {
    id: "SEG-07", category: "monitoring",
    control: "SR-2.8", standard: "ISA/IEC 62443-3-3",
    title: "Audit Logging — All L2 Boundary Events Logged",
    description: "All firewall accept/deny events at L2 zone boundaries are logged with timestamps synchronized to NTP. Logs are forwarded TLS-encrypted to an L3 SIEM.",
    verificationSteps: ["Verify firewall logging is enabled for both accept and deny events", "Confirm NTP synchronization on firewall and L2 hosts", "Verify SIEM retention meets CIP-007 R6 (90 days online, 3 years archival)"],
    risk: "medium",
  },
  {
    id: "SEG-08", category: "protocol",
    control: "SR-3.1", standard: "ISA/IEC 62443-3-3",
    title: "Communication Integrity — OT Protocol Integrity Controls",
    description: "Where OT protocol supports it, message authentication is enabled (DNP3 SAv6, OPC UA security mode Sign+Encrypt). Where not supported, network-layer integrity compensating controls are in place.",
    verificationSteps: ["Verify DNP3 SAv6 is configured on all outstation connections", "Confirm OPC UA endpoints use SecurityMode = SignAndEncrypt", "For Modbus/TCP (no auth), confirm firewall enforces strict IP/port allow-list"],
    risk: "medium",
  },
  {
    id: "SEG-09", category: "patching",
    control: "SR-7.6", standard: "ISA/IEC 62443-3-3",
    title: "Patch Management — Staged L2 Patching Via DMZ",
    description: "Security patches for L2 HMI/SCADA workstations are applied from a DMZ-hosted patch server. Patches are tested in a staging environment before deployment. Emergency patches follow an approved exception process.",
    verificationSteps: ["Confirm patch server is in DMZ — not L3 reaching directly into L2", "Verify L2 hosts are current within 35 days (NERC CIP-007 R2)", "Confirm patch exceptions are documented with compensating controls"],
    risk: "high",
  },
  {
    id: "SEG-10", category: "protocol",
    control: "SC-7", standard: "NIST SP 800-82 Rev 3",
    title: "Boundary Protection — No OPC DA (DCOM) Across Zones",
    description: "Legacy OPC DA (DCOM) is not used across zone boundaries because its dynamic port allocation cannot be reliably firewalled. OPC UA is used for all cross-zone historian and supervisory data flows.",
    verificationSteps: ["Confirm no DCOM/RPC endpoints are reachable from outside L2", "Verify OPC UA is in use for L2↔L3 historian writes", "Confirm migration plan exists for any remaining OPC DA deployments"],
    risk: "high",
  },
];

// ─── GQS tool bridge ──────────────────────────────────────────────────────────

export interface GqsTool {
  name: string;
  desc: string;
  gqsPath: string;
  relevance: string;
  icon: string;
}

export const GQS_BRIDGE_TOOLS: GqsTool[] = [
  {
    name: "CVSS v3.1 Calculator",
    desc: "Score discovered vulnerabilities against the OT asset inventory.",
    gqsPath: "/guardian-qs/calc/cvss-calculator",
    relevance: "Score firewall misconfigurations and unpatched OT CVEs. CVSS base vector for network-accessible OT vulnerabilities typically CVSS ≥ 7.0.",
    icon: "shield-alert",
  },
  {
    name: "NIST 800-171 Tracker",
    desc: "Track CMMC / NIST 800-171 compliance posture per control.",
    gqsPath: "/guardian-qs/calc/nist-800-171",
    relevance: "OT networks supporting defense-industrial base require CMMC L2. Map L2 segmentation findings to 3.13.x (System & Communications Protection) controls.",
    icon: "shield-check",
  },
  {
    name: "Port Risk Reference",
    desc: "Look up risk classification for any TCP/UDP port in the OT/IT environment.",
    gqsPath: "/guardian-qs/calc/port-risk",
    relevance: "Cross-reference open ports found in L2 zone scans against the risk database. Flags dangerous OT-adjacent ports (Modbus 502, DNP3 20000, EtherNet/IP 44818, OPC 4840).",
    icon: "database",
  },
  {
    name: "IP Address Classifier",
    desc: "Classify IP ranges — public, RFC 1918, multicast, link-local.",
    gqsPath: "/guardian-qs/calc/ip-classifier",
    relevance: "Verify all L2 SCADA/HMI assets use RFC 1918 addresses. Detect any accidental public-IP exposure of OT assets.",
    icon: "network",
  },
  {
    name: "PQC Inventory Scanner",
    desc: "Identify cryptographic algorithms in use across your OT stack.",
    gqsPath: "/guardian-qs/calc/pqc-inventory",
    relevance: "OPC UA and DNP3 SAv6 cryptographic configurations. Identify RSA/ECC usage in L2 historian TLS before CNSA 2.0 migration planning.",
    icon: "lock",
  },
  {
    name: "HTTP Security Headers",
    desc: "Evaluate security headers on any SCADA web interface or OT historian.",
    gqsPath: "/guardian-qs/calc/http-security-headers",
    relevance: "Many modern HMI/SCADA systems expose web interfaces. Verify CSP, HSTS, X-Frame-Options on all L2 web endpoints.",
    icon: "layers",
  },
];

// ─── PCM-OT-III CNTA browser receipt ────────────────────────────────────────

export interface CntaInput {
  networkId: string;
  topologyHash: string;
  zoneMap: string;
  segmentationStatus: "INTACT" | "CHANGED" | "BREACH";
  prevCntaTag: string;
}

export interface CntaReceipt {
  networkId: string;
  topologyHash: string;
  zoneMap: string;
  segmentationStatus: "INTACT" | "CHANGED" | "BREACH";
  issuedAt: string;
  prevCntaTag: string;
  cntaTag: string;
}

export async function issueCntaReceipt(key: string, input: CntaInput): Promise<CntaReceipt> {
  const issuedAt = new Date().toISOString();
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const msg = `${input.networkId}|${input.topologyHash}|${input.zoneMap}|${input.segmentationStatus}|${issuedAt}|${input.prevCntaTag}`;
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  const cntaTag = Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
  return { ...input, issuedAt, cntaTag };
}
