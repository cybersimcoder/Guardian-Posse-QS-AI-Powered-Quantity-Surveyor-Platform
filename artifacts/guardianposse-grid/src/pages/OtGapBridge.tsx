/**
 * OtGapBridge.tsx — Guardian Posse OT/IT Cyber Security Gap Bridge
 * Covers: 10 OT gap categories · 8 technical gaps · 6 operational gaps
 * Regulations: IEC 62443, NIST SP 800-82, NERC CIP, ISA/IEC 62443, NIST CSF
 * Receipts: NDR-CR · DMZ-CR · EWT-CR · IAM-CR · ZEF-CR · RAS-CR · DFT-CR · CHG-CR · EVD-CR · COMPLIANCE-CR
 * Patent families: FAM-ND (GP-#218–#221) · FAM-IT (GP-#234–#237) · FAM-CM (GP-#226–#229) · FAM-IR (GP-#230–#233)
 * Bridges: Nuclear D&D Compliance · SPACE^RTOS Operational Domains
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield, Network, Lock, Server, RefreshCw, Users, Key, Wifi,
  Eye, FileText, AlertTriangle, CheckCircle2, ChevronDown, ChevronUp,
  ArrowRight, Layers, Zap, Radio, Cpu, Globe,
} from "lucide-react";

const T      = "#00c8a0";
const AMBER  = "#F59E0B";
const LIME   = "#84cc16";
const CORAL  = "#FF6B6B";
const BLUE   = "#60a5fa";
const PURPLE = "#a78bfa";
const ORANGE = "#fb923c";
const NAVY   = "#06182B";

const Badge = ({ label, color = "border-teal-500/40 text-teal-300" }: { label: string; color?: string }) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[13px] font-mono font-bold tracking-wider border ${color}`}>{label}</span>
);
const SectionTitle = ({ icon, title, sub }: { icon: React.ReactNode; title: React.ReactNode; sub?: string }) => (
  <div className="mb-6">
    <div className="flex items-center gap-3 mb-1">
      <div className="p-1.5 rounded-lg flex-shrink-0" style={{ background: `${T}15`, color: T }}>{icon}</div>
      <h2 className="text-lg font-bold text-white">{title}</h2>
    </div>
    {sub && <p className="text-sm text-slate-300 ml-12">{sub}</p>}
  </div>
);

// ── 10 OT Gap Categories ─────────────────────────────────────────────────────
const GAP_CATS = [
  { icon: <Server className="w-5 h-5"/>, color: CORAL,
    category: "Asset Management", gap: "No complete inventory of OT assets",
    risk: "Unknown devices cannot be protected", receipt: "NDR-CR",
    bind: "NDR-CR (Network Discovery Receipt) seals the full asset discovery scan — every IP address, MAC address, device type, firmware version, and communication protocol. Any new, unknown, or changed device breaks the hash, triggering an alert. Legacy practice: a spreadsheet updated manually, if at all.",
    legacy: "OT asset register maintained in Excel — updated quarterly at best. New PLCs or RTUs installed during maintenance windows frequently go unregistered until the next audit." },

  { icon: <Network className="w-5 h-5"/>, color: BLUE,
    category: "Network Security", gap: "Flat network architecture",
    risk: "Attackers can move laterally across systems", receipt: "DMZ-CR",
    bind: "DMZ-CR (Industrial DMZ Receipt) seals the enforced network zone architecture — corporate boundary, Industrial DMZ layer, and OT zone. The receipt contains the firewall ruleset hash and zone membership inventory. A missing firewall rule or unenforced zone makes the receipt unverifiable.",
    legacy: "Network diagrams showing intended segmentation, but firewall rules and VLAN configs often diverge from the diagram during plant expansions." },

  { icon: <Layers className="w-5 h-5"/>, color: PURPLE,
    category: "Network Segmentation", gap: "Poor IT/OT separation",
    risk: "IT compromise spreads into OT", receipt: "EWT-CR",
    bind: "EWT-CR (East-West Traffic Receipt) seals the inter-zone traffic policy — what flows are permitted from IT to OT, which protocols are allowed, and the enforced deny-by-default posture. A new permitted flow or a PROFINET session escaping the OT zone invalidates the receipt.",
    legacy: "IT and OT share VLANs or are separated only by ACLs that were never reviewed after initial deployment." },

  { icon: <Cpu className="w-5 h-5"/>, color: AMBER,
    category: "Legacy Systems", gap: "Unsupported operating systems",
    risk: "Unpatched vulnerabilities persist indefinitely", receipt: "DFT-CR",
    bind: "DFT-CR (Drift Detection Receipt) seals the legacy OS inventory with known CVE exposure — Windows XP/Server 2003 instances, end-of-life PLC firmware, and unpatched HMI software. The receipt binds the CVE snapshot to the compensating control justification required under NIST SP 800-82.",
    legacy: "Vulnerability scan results exported to PDF — not bound to the compensating controls or the review date. CVEs persist in reports without triggering any tracked remediation action." },

  { icon: <RefreshCw className="w-5 h-5"/>, color: LIME,
    category: "Patch Management", gap: "Delayed or missing security updates",
    risk: "Increased exposure to exploits", receipt: "CHG-CR",
    bind: "CHG-CR (Change Receipt) seals each patch deployment with before-state hash, after-state hash, change authorization number, CAB approval evidence, and rollback proof. An unapproved patch or a skipped security update leaves a gap in the CHG-CR chain that auditors can detect.",
    legacy: "Patch management tracked in a change ticket system — but OT patches require vendor approval windows that cause months-long delays with no documented compensating controls." },

  { icon: <Users className="w-5 h-5"/>, color: CORAL,
    category: "Identity & Access Management", gap: "Shared accounts, weak passwords",
    risk: "Unauthorized access", receipt: "IAM-CR",
    bind: "IAM-CR (Identity & Access Management Receipt) seals the IAM policy — unique account assignment, role separation inventory, password policy enforcement state, and privileged access review log. A shared account detected in the OT zone invalidates the IAM-CR for that zone.",
    legacy: "Generic 'operator' credentials shared across all shift operators on HMI workstations. No accountability for who made a setpoint change during an incident." },

  { icon: <Key className="w-5 h-5"/>, color: ORANGE,
    category: "Multi-Factor Authentication", gap: "MFA not enabled for remote access",
    risk: "Credential theft attacks enable unauthorized remote control", receipt: "ZEF-CR",
    bind: "ZEF-CR (Zero-Trust Enforcement Receipt) seals MFA enforcement for every remote access path — VPN gateways, jump servers, vendor portals, and engineering workstation remote sessions. The receipt binds MFA enrollment status to the access policy. A remote session opened without MFA breaks the chain.",
    legacy: "VPN access protected by username and password only. Vendor accounts frequently using default or well-known credentials." },

  { icon: <Globe className="w-5 h-5"/>, color: BLUE,
    category: "Remote Access", gap: "Insecure VPNs or vendor access",
    risk: "External attackers gain entry to OT network", receipt: "RAS-CR",
    bind: "RAS-CR (Remote Access Session Receipt) seals each vendor or remote session — session identity, permitted duration, accessed zone, commands executed (for jump-server sessions), and session termination confirmation. A session that outlasts its approved window triggers a DFT-CR drift alert.",
    legacy: "Vendor remote access managed via 'always-on' VPN credentials issued during commissioning — never revoked, never audited." },

  { icon: <Eye className="w-5 h-5"/>, color: T,
    category: "Monitoring", gap: "Limited OT-specific monitoring",
    risk: "Delayed threat detection — attackers dwell undetected", receipt: "INC-CR",
    bind: "INC-CR (Incident Containment Receipt) seals the OT-specific detection event — anomalous Modbus function codes, unexpected DNP3 unsolicited responses, or protocol-aware behavioral alerts from Purdue Level 1–2. The receipt binds detection time, affected zone, and first responder action.",
    legacy: "IT SIEM tools deployed at the network perimeter — blind to Modbus/DNP3/PROFINET behavior inside the OT zone." },

  { icon: <FileText className="w-5 h-5"/>, color: PURPLE,
    category: "Logging", gap: "Insufficient event logging",
    risk: "Difficult incident investigation — no forensic chain", receipt: "EVD-CR",
    bind: "EVD-CR (Evidence Receipt) seals the OT event log chain with HMAC-keyed integrity (HAC-R per GP-#60). Each log entry is bound to the previous entry's hash — creating a tamper-evident chain that auditors can verify offline. An event log gap or a missed HMAC boundary is detectable.",
    legacy: "Historian logs retained for 30–90 days with no integrity protection. PLC event logs stored on local flash — overwritten when full, with no export policy." },
];

// ── 8 Technical Security Gaps ────────────────────────────────────────────────
const TECH_GAPS = [
  { icon: <Shield className="w-4 h-4"/>,    color: CORAL,  gap: "Weak firewall rules",                                  fix: "DMZ-CR seals enforced ruleset hash" },
  { icon: <Key className="w-4 h-4"/>,       color: AMBER,  gap: "Default passwords on PLCs and HMIs",                  fix: "IAM-CR + ZEF-CR bind credential policy" },
  { icon: <Network className="w-4 h-4"/>,   color: BLUE,   gap: "Unencrypted industrial protocols (Modbus/DNP3/PROFINET)", fix: "EWT-CR seals permitted protocol flows" },
  { icon: <Eye className="w-4 h-4"/>,       color: T,      gap: "Lack of network intrusion detection",                 fix: "INC-CR binds detection event to response" },
  { icon: <Wifi className="w-4 h-4"/>,      color: ORANGE, gap: "Insecure wireless networks",                          fix: "DMZ-CR + EWT-CR enforce wireless zone" },
  { icon: <Lock className="w-4 h-4"/>,      color: PURPLE, gap: "Poor certificate management",                         fix: "ZEF-CR seals cert enrollment + expiry" },
  { icon: <Cpu className="w-4 h-4"/>,       color: LIME,   gap: "Missing endpoint protection for engineering workstations", fix: "CHG-CR + DFT-CR bind endpoint state" },
  { icon: <AlertTriangle className="w-4 h-4"/>, color: CORAL, gap: "No application whitelisting",                      fix: "CFG-CR seals permitted application inventory" },
];

// ── 6 Operational Gaps ───────────────────────────────────────────────────────
const OP_GAPS = [
  { icon: <Shield className="w-4 h-4"/>,    color: CORAL,  gap: "No OT cybersecurity governance",            fix: "COMPLIANCE-CR closes governance chain" },
  { icon: <Users className="w-4 h-4"/>,     color: AMBER,  gap: "Undefined asset ownership",                 fix: "NDR-CR assigns zone-owner binding" },
  { icon: <Globe className="w-4 h-4"/>,     color: BLUE,   gap: "Poor IT/OT team communication",            fix: "EWT-CR formalizes cross-team boundary" },
  { icon: <Zap className="w-4 h-4"/>,       color: T,      gap: "Lack of cybersecurity KPIs",               fix: "EVD-CR exports chain metrics for KPI" },
  { icon: <RefreshCw className="w-4 h-4"/>, color: PURPLE, gap: "No vulnerability management process",      fix: "DFT-CR + CHG-CR close the vuln cycle" },
  { icon: <FileText className="w-4 h-4"/>,  color: LIME,   gap: "Inadequate disaster recovery testing",     fix: "CAB-CR seals DR test result + outcome" },
];

// ── Regulatory mapping ────────────────────────────────────────────────────────
const REGS = [
  { code: "IEC 62443-3-3 SL-2",   title: "OT network segmentation & zone isolation",    gp: "EWT-CR + DMZ-CR" },
  { code: "NIST SP 800-82 Rev 3", title: "ICS asset inventory & vulnerability mgmt",    gp: "NDR-CR + DFT-CR + CHG-CR" },
  { code: "NIST CSF PR.AC-1",     title: "Identity & access mgmt for OT systems",       gp: "IAM-CR + ZEF-CR" },
  { code: "NERC CIP-005-7",       title: "Electronic security perimeters",              gp: "DMZ-CR + EWT-CR + RAS-CR" },
  { code: "NERC CIP-007-6",       title: "Systems security management (patches/ports)", gp: "CHG-CR + DFT-CR" },
  { code: "ISA/IEC 62443-2-1",    title: "OT security management system",              gp: "COMPLIANCE-CR + IAM-CR" },
  { code: "NIST CSF DE.CM-7",     title: "Monitoring for unauthorized activity",        gp: "INC-CR + EVD-CR" },
  { code: "IEC 62443-3-2 §7.5",   title: "Remote access & vendor session control",      gp: "RAS-CR + ZEF-CR" },
];

// ── Nuclear D&D bridge items ─────────────────────────────────────────────────
const NUCLEAR_BRIDGES = [
  { href: "/ot-compliance-l2",       label: "OT Compliance L2",          sub: "Purdue L0–L4 zone map · 10-item segmentation checklist",         color: T },
  { href: "/ot-network-defense",     label: "OT Network Defense",        sub: "NDR-CR · DMZ-CR · EWT-CR · ZEF-CR receipt chain",               color: BLUE },
  { href: "/isa-62443-loop-chain",   label: "ISA-62443 Loop Chain",      sub: "SL-1/SL-2/SL-3 per loop · IEC 62443-3-3 compliance",           color: PURPLE },
  { href: "/nuclear-ai-governance",  label: "Nuclear AI Governance",     sub: "AI inference sealed to NRC license basis",                       color: ORANGE },
  { href: "/zeroclaw",               label: "SpiderClaw C2 Cyber",         sub: "Zero-Trust Architecture · GP cyber platform mesh",               color: CORAL },
  { href: "/fips-readiness",         label: "FIPS 140-3 Readiness",      sub: "Cryptographic module validation for OT environments",            color: AMBER },
  { href: "/nuclear-cap",            label: "Nuclear CAP",               sub: "Corrective action program — condition reports bound to receipts", color: LIME },
  { href: "/sil-functional-safety",  label: "SIL Functional Safety",     sub: "SIF loop receipts for nuclear safety-grade I&C",                 color: T },
];

// ── SPACE^RTOS bridge items ───────────────────────────────────────────────────
const SPACE_BRIDGES = [
  { href: "/nucleus-cross-domain-ops",   label: "Cross-Domain Ops",         sub: "XDGR-CR · XDBT-CR · XDAS-CR · XDSD-CR authority chain",          color: T },
  { href: "/nucleus-isr-intel-gov",      label: "ISR Intelligence Gov",     sub: "ISGR-CR · ISBT-CR · ISDA-CR per-intelligence-collection receipt",  color: BLUE },
  { href: "/satellite-telemetry",        label: "Satellite Telemetry",       sub: "Ground-to-orbit command authentication receipts",                  color: PURPLE },
  { href: "/orbital-reconvergence",      label: "Orbital Reconvergence",     sub: "Multi-satellite authority reconvergence after comms blackout",      color: ORANGE },
  { href: "/nucleus-deployment-auth",    label: "Deployment Auth",           sub: "AUTH-CR · COND-CR · REVK-CR · INSP-CR launch authorization",       color: CORAL },
  { href: "/nucleus-continuous-gov",     label: "Continuous Governance",     sub: "BDRFT-CR drift detection · LONG-CR long-burn monitoring",           color: AMBER },
  { href: "/raptor-chain",               label: "Raptor Engine Chain",       sub: "Engine telemetry → propellant seal → thrust receipt chain",         color: LIME },
  { href: "/nucleus-video-codec",        label: "Video Codec Governance",    sub: "On-orbit video frame receipt chain · temporal pHash anchor",        color: T },
];

export default function OtGapBridge() {
  const [expandedCat, setExpandedCat]     = useState<number | null>(null);
  const [showNuclear,  setShowNuclear]     = useState(true);
  const [showSpace,    setShowSpace]       = useState(true);

  return (
    <div className="min-h-screen text-white" style={{ background: NAVY }}>

      {/* ── Hero ── */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-20"
          style={{ backgroundImage:
            `radial-gradient(ellipse at 15% 50%, ${CORAL}18, transparent 55%),` +
            `radial-gradient(ellipse at 80% 25%, ${T}15, transparent 50%),` +
            `radial-gradient(ellipse at 60% 80%, ${BLUE}10, transparent 45%)` }} />
        <div className="container mx-auto px-6 pt-32 pb-16">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="flex items-center gap-3 mb-4 flex-wrap">
              <Badge label="IEC 62443"        color="border-blue-500/40 text-blue-300" />
              <Badge label="NIST SP 800-82"   color="border-teal-500/40 text-teal-300" />
              <Badge label="NERC CIP"         color="border-amber-500/40 text-amber-300" />
              <Badge label="ISA/IEC 62443"    color="border-purple-500/40 text-purple-300" />
              <Badge label="NIST CSF"         color="border-slate-500/40 text-slate-300" />
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              OT/IT Cyber Security Gap Bridge
              <span className="block text-xl md:text-2xl text-slate-300 font-normal mt-2">
                Every Common Gap Closed With a Cryptographic Receipt — Nuclear &amp; Space Verified
              </span>
            </h1>
            <p className="text-slate-300 max-w-2xl text-base leading-relaxed mb-8">
              Operational Technology environments carry 10 well-documented gap categories, 8 technical exposures,
              and 6 organizational blind spots — each one exploited in real-world ICS incidents. Guardian Posse binds
              a cryptographic receipt to every gap control, creating an audit trail that satisfies IEC 62443, NERC CIP,
              and NIST SP 800-82 simultaneously. The same receipt chain bridges into Nuclear D&amp;D compliance and
              SPACE<sup className="text-xs relative -top-1 text-primary">RTOS</sup> operational domains.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="/ot-compliance-l2"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90"
                style={{ background: T, color: NAVY }}>
                <Shield className="w-4 h-4" /> OT Compliance L2
              </a>
              <a href="/ot-network-defense"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                OT Network Defense <ArrowRight className="w-4 h-4" />
              </a>
              <a href="/isa-62443-loop-chain"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                ISA-62443 Loop Chain <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      <div className="container mx-auto px-6 space-y-14 pb-20">

        {/* ── 10 Gap Categories ── */}
        <section>
          <SectionTitle
            icon={<Layers className="w-5 h-5" />}
            title="10 Common OT Gap Categories — Receipt Binding"
            sub="Click any category to see how Guardian Posse seals the gap with a verifiable receipt." />

          <div className="space-y-2">
            {GAP_CATS.map((g, i) => (
              <motion.div key={i}
                initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}
                className="rounded-xl border border-white/8 bg-white/2 overflow-hidden">
                <button
                  className="w-full text-left px-5 py-4 flex items-center gap-4 hover:bg-white/3 transition-colors"
                  onClick={() => setExpandedCat(expandedCat === i ? null : i)}>
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 border"
                    style={{ borderColor: `${g.color}40`, background: `${g.color}12`, color: g.color }}>
                    {g.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white">{g.category}</span>
                      <span className="text-xs text-slate-400 hidden md:inline">— {g.gap}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{g.risk}</p>
                  </div>
                  <Badge label={g.receipt} color="border-teal-500/30 text-teal-400" />
                  <span className="ml-2 flex-shrink-0">
                    {expandedCat === i
                      ? <ChevronUp className="w-4 h-4 text-slate-500" />
                      : <ChevronDown className="w-4 h-4 text-slate-500" />}
                  </span>
                </button>
                <AnimatePresence>
                  {expandedCat === i && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.18 }}
                      className="overflow-hidden">
                      <div className="px-5 pb-4 ml-14 border-t border-white/5 pt-3">
                        <div className="grid md:grid-cols-2 gap-4">
                          <div>
                            <p className="text-[13px] font-mono uppercase tracking-widest mb-1" style={{ color: T }}>
                              How {g.receipt} closes this gap
                            </p>
                            <p className="text-xs text-slate-200 leading-relaxed">{g.bind}</p>
                          </div>
                          <div>
                            <p className="text-[13px] font-mono uppercase tracking-widest text-slate-500 mb-1">
                              Legacy practice
                            </p>
                            <p className="text-xs text-slate-400 leading-relaxed">{g.legacy}</p>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ── Technical Gaps ── */}
        <section>
          <SectionTitle
            icon={<AlertTriangle className="w-5 h-5" />}
            title="8 Technical Security Gaps — Receipt Closure"
            sub="Protocol-level and device-level exposures present in most OT environments." />
          <div className="grid md:grid-cols-2 gap-3">
            {TECH_GAPS.map((g, i) => (
              <motion.div key={i}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                className="flex items-start gap-3 p-4 rounded-xl border border-white/8 bg-white/2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border"
                  style={{ borderColor: `${g.color}40`, background: `${g.color}12`, color: g.color }}>
                  {g.icon}
                </div>
                <div>
                  <p className="text-sm font-semibold text-white mb-0.5">{g.gap}</p>
                  <p className="text-xs text-slate-300">{g.fix}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ── Operational Gaps ── */}
        <section>
          <SectionTitle
            icon={<Users className="w-5 h-5" />}
            title="6 Operational Gaps — Governance Closure"
            sub="Organizational and process-level failures that persist regardless of technical controls." />
          <div className="grid md:grid-cols-2 gap-3">
            {OP_GAPS.map((g, i) => (
              <motion.div key={i}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                className="flex items-start gap-3 p-4 rounded-xl border border-white/8 bg-white/2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border"
                  style={{ borderColor: `${g.color}40`, background: `${g.color}12`, color: g.color }}>
                  {g.icon}
                </div>
                <div>
                  <p className="text-sm font-semibold text-white mb-0.5">{g.gap}</p>
                  <p className="text-xs text-slate-300">{g.fix}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ── Gap Assessment Deliverables ── */}
        <section>
          <SectionTitle
            icon={<CheckCircle2 className="w-5 h-5" />}
            title="10-Step Gap Assessment — Receipt-Bound Deliverables"
            sub="Guardian Posse binds every assessment deliverable to a verifiable receipt. No report without a chain." />
          <div className="rounded-2xl border border-white/10 overflow-hidden" style={{ background: "#040f1c" }}>
            <div className="px-5 py-3 border-b border-white/8">
              <span className="text-xs font-mono text-slate-300">
                Standard OT gap assessment deliverables — each bound to a GP receipt type
              </span>
            </div>
            {[
              { n: 1,  item: "Current-state security assessment",              receipt: "NDR-CR + DFT-CR",        color: CORAL },
              { n: 2,  item: "Asset inventory and criticality analysis",        receipt: "NDR-CR",                 color: AMBER },
              { n: 3,  item: "Network architecture review",                     receipt: "DMZ-CR + EWT-CR",        color: BLUE },
              { n: 4,  item: "Vulnerability assessment",                        receipt: "DFT-CR + CHG-CR",        color: PURPLE },
              { n: 5,  item: "Risk assessment (likelihood and impact)",         receipt: "EVD-CR + RCA-CR",        color: ORANGE },
              { n: 6,  item: "Compliance gap analysis (IEC 62443, NIST)",       receipt: "COMPLIANCE-CR",          color: T },
              { n: 7,  item: "Prioritized remediation roadmap",                 receipt: "CAB-CR + CHG-CR",        color: LIME },
              { n: 8,  item: "Executive summary with risk ratings",             receipt: "EVD-CR",                 color: CORAL },
              { n: 9,  item: "Recommended security controls",                   receipt: "CFG-CR + IAM-CR",        color: AMBER },
              { n: 10, item: "Implementation timeline and estimated effort",     receipt: "CHG-CR + COMPLIANCE-CR", color: BLUE },
            ].map((row) => (
              <div key={row.n} className="border-b border-white/5 px-5 py-3 flex items-center gap-4">
                <span className="text-xs font-mono font-bold w-6 flex-shrink-0" style={{ color: row.color }}>{row.n}</span>
                <span className="text-xs text-slate-200 flex-1">{row.item}</span>
                <Badge label={row.receipt} color="border-teal-500/30 text-teal-400" />
              </div>
            ))}
          </div>
        </section>

        {/* ── Nuclear D&D Bridge ── */}
        <section>
          <div className="flex items-center justify-between mb-4 cursor-pointer"
            onClick={() => setShowNuclear(v => !v)}>
            <SectionTitle
              icon={<Radio className="w-5 h-5" />}
              title="Nuclear D&D Bridge — OT Gaps in Licensed Facilities"
              sub="The same 10 OT gap categories appear in nuclear D&D — with NRC license-basis consequences." />
            <button className="flex-shrink-0 ml-4">
              {showNuclear ? <ChevronUp className="w-5 h-5 text-slate-500" /> : <ChevronDown className="w-5 h-5 text-slate-500" />}
            </button>
          </div>

          <AnimatePresence>
            {showNuclear && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden">
                <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-5 py-4 mb-4 text-xs text-amber-300/80 leading-relaxed">
                  In a licensed nuclear facility, an unresolved OT gap is not merely a cybersecurity risk — it is a potential
                  10 CFR 50.59 unreviewed safety question, a CMMC L2 finding, or a NERC CIP violation. Guardian Posse's
                  receipt chains close the OT gap and simultaneously produce the evidence artifacts required for
                  NRC license-basis documentation and CAP entry.
                </div>
                <div className="grid md:grid-cols-2 gap-3">
                  {NUCLEAR_BRIDGES.map((b, i) => (
                    <motion.a key={i} href={b.href}
                      initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}
                      className="flex items-start gap-3 p-4 rounded-xl border border-white/8 bg-white/2 hover:bg-white/4 transition-colors group">
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border"
                        style={{ borderColor: `${b.color}40`, background: `${b.color}12`, color: b.color }}>
                        <Shield className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-white group-hover:text-primary transition-colors mb-0.5">{b.label}</p>
                        <p className="text-xs text-slate-300 leading-snug">{b.sub}</p>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-600 flex-shrink-0 group-hover:text-primary transition-colors mt-0.5" />
                    </motion.a>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* ── SPACE^RTOS Bridge ── */}
        <section>
          <div className="flex items-center justify-between mb-4 cursor-pointer"
            onClick={() => setShowSpace(v => !v)}>
            <SectionTitle
              icon={<Zap className="w-5 h-5" />}
              title={<>SPACE<sup className="text-[13px] relative -top-1.5 font-bold" style={{ color: T }}>RTOS</sup> Bridge — OT Gaps in Space Operational Domains</>}
              sub="Rockets, satellites, and ISR platforms inherit OT gaps — with mission-critical and life-safety stakes." />
            <button className="flex-shrink-0 ml-4">
              {showSpace ? <ChevronUp className="w-5 h-5 text-slate-500" /> : <ChevronDown className="w-5 h-5 text-slate-500" />}
            </button>
          </div>

          <AnimatePresence>
            {showSpace && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden">
                <div className="rounded-xl border border-teal-500/20 bg-teal-500/5 px-5 py-4 mb-4 text-xs text-teal-300/80 leading-relaxed">
                  Launch vehicle embedded controllers, satellite ground terminals, and ISR sensor payloads all run
                  RTOS-based OT systems exposed to the same gap taxonomy as industrial facilities. Guardian Posse's
                  NUCLEUS<sup className="text-[8px] relative -top-0.5" style={{ color: T }}>RTOS</sup>-driven
                  governance chain closes those gaps and produces receipts for cross-domain authority continuity
                  required by Space Force, NASA, and allied space operations.
                </div>
                <div className="grid md:grid-cols-2 gap-3">
                  {SPACE_BRIDGES.map((b, i) => (
                    <motion.a key={i} href={b.href}
                      initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}
                      className="flex items-start gap-3 p-4 rounded-xl border border-white/8 bg-white/2 hover:bg-white/4 transition-colors group">
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border"
                        style={{ borderColor: `${b.color}40`, background: `${b.color}12`, color: b.color }}>
                        <Zap className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-white group-hover:text-primary transition-colors mb-0.5">{b.label}</p>
                        <p className="text-xs text-slate-300 leading-snug">{b.sub}</p>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-600 flex-shrink-0 group-hover:text-primary transition-colors mt-0.5" />
                    </motion.a>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* ── High-Priority Remediation ── */}
        <section>
          <SectionTitle
            icon={<CheckCircle2 className="w-5 h-5" />}
            title="10 High-Priority Remediation Actions — Receipt Binding"
            sub="Every remediation action produces a receipt — making remediation itself auditable." />
          <div className="grid md:grid-cols-2 gap-3">
            {[
              { n: 1,  action: "Create a complete OT asset inventory",                     receipt: "NDR-CR" },
              { n: 2,  action: "Segment IT and OT networks using firewalls and industrial DMZs", receipt: "DMZ-CR + EWT-CR" },
              { n: 3,  action: "Eliminate default credentials and enforce strong authentication", receipt: "IAM-CR + ZEF-CR" },
              { n: 4,  action: "Enable MFA for all remote access",                         receipt: "ZEF-CR + RAS-CR" },
              { n: 5,  action: "Implement continuous OT network monitoring",               receipt: "INC-CR + EVD-CR" },
              { n: 6,  action: "Develop an OT-specific incident response plan",            receipt: "INC-CR + CTN-CR + RCA-CR" },
              { n: 7,  action: "Apply a risk-based patch management process",              receipt: "CHG-CR + DFT-CR" },
              { n: 8,  action: "Control removable media with scanning and approval",       receipt: "CAB-CR + CFG-CR" },
              { n: 9,  action: "Regularly test backups and recovery procedures",           receipt: "CAB-CR + EVD-CR" },
              { n: 10, action: "Conduct periodic OT cybersecurity training and tabletop exercises", receipt: "COMPLIANCE-CR" },
            ].map((r) => (
              <div key={r.n} className="flex items-center gap-3 p-3 rounded-xl border border-white/8 bg-white/2">
                <span className="text-xs font-mono font-bold w-5 flex-shrink-0" style={{ color: T }}>{r.n}</span>
                <span className="text-xs text-slate-200 flex-1 leading-snug">{r.action}</span>
                <Badge label={r.receipt} color="border-teal-500/30 text-teal-400" />
              </div>
            ))}
          </div>
        </section>

        {/* ── Regulatory table ── */}
        <section>
          <SectionTitle
            icon={<FileText className="w-5 h-5" />}
            title="Regulatory Mapping — Standards Closed by Receipt Chain"
            sub="IEC 62443 · NIST SP 800-82 · NERC CIP · ISA/IEC 62443-2-1 · NIST CSF" />
          <div className="rounded-2xl border border-white/10 overflow-hidden" style={{ background: "#040f1c" }}>
            <div className="grid grid-cols-3 px-5 py-2.5 border-b border-white/8 text-[13px] font-mono uppercase tracking-widest text-slate-500">
              <span>Standard / Clause</span><span>Requirement</span><span>GP Receipt</span>
            </div>
            {REGS.map((r, i) => (
              <div key={i} className="grid grid-cols-3 px-5 py-3 border-b border-white/5 items-start gap-2 hover:bg-white/2 transition-colors">
                <span className="text-xs font-mono" style={{ color: BLUE }}>{r.code}</span>
                <span className="text-xs text-slate-200">{r.title}</span>
                <Badge label={r.gp} color="border-teal-500/30 text-teal-400" />
              </div>
            ))}
          </div>
        </section>

        {/* ── Patent families ── */}
        <section>
          <SectionTitle
            icon={<Lock className="w-5 h-5" />}
            title="Patent Families — OT Security Foundation"
            sub="Four GP patent families deliver the OT gap receipt chain." />
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { fam: "FAM-ND", range: "GP-#218–#221", title: "OT Network Defense",       receipts: "NDR-CR · DMZ-CR · EWT-CR · ZEF-CR", color: CORAL },
              { fam: "FAM-IT", range: "GP-#234–#237", title: "IT/OT Bridge",             receipts: "DMZ-CR · IAM-CR · DXF-CR · RAS-CR",  color: BLUE },
              { fam: "FAM-CM", range: "GP-#226–#229", title: "Config Management",        receipts: "CFG-CR · CHG-CR · DFT-CR · CAB-CR",   color: AMBER },
              { fam: "FAM-IR", range: "GP-#230–#233", title: "Incident Response",        receipts: "INC-CR · CTN-CR · EVD-CR · RCA-CR",   color: PURPLE },
            ].map((p, i) => (
              <div key={i} className="p-4 rounded-xl border border-white/8 bg-white/2">
                <div className="flex items-center gap-2 mb-2">
                  <Badge label={p.fam}   color={`border-${i===0?'red':i===1?'blue':i===2?'amber':'purple'}-500/40 text-${i===0?'red':i===1?'blue':i===2?'amber':'purple'}-300`} />
                  <span className="text-[13px] font-mono text-slate-500">{p.range}</span>
                </div>
                <p className="text-sm font-bold text-white mb-1">{p.title}</p>
                <p className="text-[13px] font-mono text-slate-300 leading-relaxed">{p.receipts}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── CTA ── */}
        <section>
          <div className="rounded-2xl p-8 border border-white/10 text-center"
            style={{ background: `linear-gradient(135deg, ${T}10, ${BLUE}08, transparent)` }}>
            <h3 className="text-xl font-bold text-white mb-2">
              Close Every OT Gap — Nuclear, Industrial &amp; Space
            </h3>
            <p className="text-slate-300 text-sm mb-6 max-w-xl mx-auto">
              Guardian Posse's receipt chain maps one-to-one with the OT gap taxonomy. Every control is verifiable,
              every remediation is auditable, and every compliance claim bridges to the nuclear or space domain that depends on it.
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              <a href="/ot-compliance-l2"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-bold transition-opacity hover:opacity-90"
                style={{ background: T, color: NAVY }}>
                OT Compliance L2 <ArrowRight className="w-4 h-4" />
              </a>
              <a href="/nucleus-cross-domain-ops"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                Cross-Domain Ops <ArrowRight className="w-4 h-4" />
              </a>
              <a href="/nuclear-cap"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                Nuclear CAP <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
