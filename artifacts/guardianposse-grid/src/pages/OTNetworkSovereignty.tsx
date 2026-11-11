/**
 * /ot-network-sovereignty
 * FAM-OTN — OT Network Sovereignty (GP-#1934–#1943)
 *
 * 10-receipt IEC 62443 compliance bridge for operational technology networks:
 * nuclear plant I&C, substation automation, industrial control systems, and
 * safety instrumented systems. Extends the FAM stack into the OT/ICS layer
 * where patching is restricted, safety segregation is regulatory, and field
 * devices cannot run standard endpoint agents.
 * Patent application: GP-NP-102 (provisional, § 119(e)).
 */
import { useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  Network, Cpu, Database, PauseCircle, AlertTriangle,
  Shield, Monitor, Lock, HardDrive, BarChart3, ChevronRight,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";

const INVENTIONS = [
  {
    abbrev: "OTNZ", gp: "GP-#1934", num: "OTN-I",
    icon: <Network className="w-5 h-5" />, color: "cyan",
    title: "Zone Definition Receipt",
    why: "The OT network topology is immutably recorded — any change opens a new chain",
    desc: "OTNZ-CR seals IEC 62443 security zone and conduit definitions: each zone's security level target (SL-T 1–4), the conduits between zones, and the zone topology hash. When the nuclear plant floor is divided into Level 0 (field), Level 1 (control), Level 2 (supervisory), and Level 3 (operations), each boundary is sealed at commissioning. Any topology change — adding a conduit, merging zones — requires a new OTNZ-CR. The prior topology is preserved in the chain.",
    seal: "OTNZ-n = HMAC(K, siteId ∥ zoneId ∥ zoneName ∥ sltLevel ∥ conduitCount ∥ zoneTopologyHash ∥ commissionedAt ∥ issuedAt ∥ prevOtnzTag)",
    standard: "IEC 62443-3-2 Zone & Conduit Design · NRC RG 5.71 § 7",
  },
  {
    abbrev: "OTNC", gp: "GP-#1935", num: "OTN-II",
    icon: <Lock className="w-5 h-5" />, color: "violet",
    title: "Conduit Control Receipt",
    why: "A conduit operating below its security level target is sealed as a gap — not a finding on paper",
    desc: "OTNC-CR seals the security level capability (SL-C) enforced on each conduit between IEC 62443 zones. A conduit with an SL-T of 3 operating at SL-C of 2 produces OTNC-CR with SL_GAP — the specific control shortfalls that create the gap are listed in the receipt. IEC 62443-3-3 SR 5.1 (communication integrity) is satisfied or not at the conduit level, not the system level — OTNC-CR makes that distinction sealed and auditable.",
    seal: "OTNC-n = HMAC(K, siteId ∥ conduitId ∥ otnzTag ∥ sltLevel ∥ slcLevel ∥ slGapControls ∥ verdict ∥ issuedAt ∥ prevOtncTag)",
    standard: "IEC 62443-3-3 SR 5.1 · IEC 62443-3-2 § 6.6",
  },
  {
    abbrev: "OTNA", gp: "GP-#1936", num: "OTN-III",
    icon: <Database className="w-5 h-5" />, color: "emerald",
    title: "Asset Inventory Receipt",
    why: "Every PLC, HMI, historian, and IED is sealed — the baseline for all subsequent receipts",
    desc: "OTNA-CR seals the complete OT asset inventory: PLC, HMI, historian, DCS, RTU, IED, flow controller — each tagged with make, model, firmware version, and a firmware hash that chains to either FRSH-CR (for standard devices) or OTNF-CR (for field devices). The sealed inventory is the baseline from which all vulnerability, patch exemption, and remote access receipts derive. A device appearing in OTNR-CR that isn't in OTNA-CR is immediately anomalous.",
    seal: "OTNA-n = HMAC(K, siteId ∥ assetId ∥ assetType ∥ firmwareVersion ∥ firmwareHash ∥ zoneId ∥ commissionedAt ∥ issuedAt ∥ prevOtnaTag)",
    standard: "IEC 62443-2-1 SR 7.7 · NERC CIP-007 R1 · NRC RG 5.71 § 4",
  },
  {
    abbrev: "OTNP", gp: "GP-#1937", num: "OTN-IV",
    icon: <PauseCircle className="w-5 h-5" />, color: "amber",
    title: "Patch Exemption Receipt",
    why: "An unpatched OT asset with a sealed compensating control is compliant — without one it isn't",
    desc: "OTNP-CR seals patch exemption records for OT assets that cannot be updated without operational downtime or vendor re-qualification. The exemption seals the CVE being waived, the compensating control applied (firewall rule, network isolation, operator monitoring), the compensating control evidence hash, and an expiry date. An OTNP-CR that has expired without renewal creates a CMOD-CR DRIFT_DETECTED at the next CMO orchestration check.",
    seal: "OTNP-n = HMAC(K, assetId ∥ otnaTag ∥ cveId ∥ compensatingControlHash ∥ approvedByHash ∥ expiresAt ∥ issuedAt ∥ prevOtnpTag)",
    standard: "IEC 62443-2-3 Patch Mgmt · NERC CIP-007 R2 · NRC SDBD",
  },
  {
    abbrev: "OTNV", gp: "GP-#1938", num: "OTN-V",
    icon: <AlertTriangle className="w-5 h-5" />, color: "orange",
    title: "OT Vulnerability Risk",
    why: "A CVE that's critical on IT may be negligible on an isolated PLC — now both scores are sealed",
    desc: "OTNV-CR seals OT-context CVE risk assessment alongside the CVSS base score. A CVSS 9.8 critical vulnerability in a protocol stack that's not network-reachable from the OT network boundary scores LOW in context — the network-reachable flag and the contextual score are both sealed. This prevents IT-centric scanners from generating false-alarm patching emergencies that would require plant shutdowns for non-reachable vulnerabilities.",
    seal: "OTNV-n = HMAC(K, assetId ∥ otnaTag ∥ cveId ∥ cvssBaseScore ∥ otContextScore ∥ networkReachable ∥ verdict ∥ issuedAt ∥ prevOtnvTag)",
    standard: "IEA OT Cybersecurity · ICS-CERT CVSS Context Guide · NRC RG 5.71",
  },
  {
    abbrev: "OTNI", gp: "GP-#1939", num: "OTN-VI",
    icon: <Shield className="w-5 h-5" />, color: "red",
    title: "Incident Isolation Receipt",
    why: "OT segment isolation is sealed with scope, SL-impact, and operational consequence",
    desc: "OTNI-CR is the OT-specific incident containment receipt. When an OT segment is isolated in response to a threat, OTNI-CR seals the zone isolated (OTNZ-CR tag), the security level impact of isolation on the conduits above and below, the operational systems affected, and the SDRQ-CR quarantine tag from FAM-SDR. In a nuclear plant, the question 'did isolating Zone 2 also take down the turbine historian?' has a sealed answer in OTNI-CR.",
    seal: "OTNI-n = HMAC(K, incidentId ∥ zoneId ∥ otnzTag ∥ sdrqTag ∥ slImpact ∥ affectedAssets ∥ isolatedAt ∥ issuedAt ∥ prevOtniTag)",
    standard: "IEC 62443-3-3 SR 6.2 · NERC CIP-007 R5 · NRC 10 CFR 73.77",
  },
  {
    abbrev: "OTNR", gp: "GP-#1940", num: "OTN-VII",
    icon: <Monitor className="w-5 h-5" />, color: "teal",
    title: "Remote Access Receipt",
    why: "Every command issued in an OT remote session is sealed — NERC CIP-005 compliance is cryptographic",
    desc: "OTNR-CR seals every remote access session to OT network zones: operator identity hash, source IP digest, zone accessed, session duration, and the command log hash (every command issued during the session). NERC CIP-005 R4 requires monitoring and logging of all remote access. OTNR-CR makes that logging sealed and tamper-evident — a vendor claiming they 'only ran diagnostics' on a nuclear historian is answered by the command log hash.",
    seal: "OTNR-n = HMAC(K, sessionId ∥ operatorHash ∥ srcIpDigest ∥ zoneId ∥ commandLogHash ∥ durationSeconds ∥ issuedAt ∥ prevOtnrTag)",
    standard: "NERC CIP-005 R4 · IEC 62443-3-3 SR 1.3 · NRC RG 5.71 § 6.3",
  },
  {
    abbrev: "OTNS", gp: "GP-#1941", num: "OTN-VIII",
    icon: <Lock className="w-5 h-5" />, color: "primary",
    title: "Safety System Bridge",
    why: "SIS segregation from process control is a life-safety requirement — now it's cryptographically provable",
    desc: "OTNS-CR seals the segregation boundary between safety instrumented systems (SIS) and the broader OT network. IEC 61511 / IEC 62443-3-3 SR 5.2 require demonstrated segregation of SIS from process control networks. OTNS-CR seals the SIS zone topology, the physical and logical controls at the boundary (unidirectional gateways, air gaps, hardwired interlocks), and periodic verification that the segregation is intact. A regulator asking 'prove your SIS cannot receive unsolicited commands from the DCS' receives an OTNS-CR chain.",
    seal: "OTNS-n = HMAC(K, siteId ∥ sisZoneId ∥ segregationControlsHash ∥ lastVerifiedAt ∥ verificationVerdict ∥ issuedAt ∥ prevOtnsTag)",
    standard: "IEC 61511 Clause 11 · IEC 62443-3-3 SR 5.2 · NRC RG 1.152",
  },
  {
    abbrev: "OTNF", gp: "GP-#1942", num: "OTN-IX",
    icon: <HardDrive className="w-5 h-5" />, color: "cyan",
    title: "Field Device Firmware",
    why: "PLC and IED firmware is sealed at commissioning — the OT equivalent of FRSH-CR",
    desc: "OTNF-CR seals field device firmware at commissioning — the OT-specific equivalent of FRSH-CR for ICS field devices: PLC, RTU, IED, flow controller, protective relay. Many field devices cannot run a standard update chain; OTNF-CR seals the firmware at commissioning (vendor signature hash included) and chains OTNP-CR patch exemptions forward from that baseline. IEC 62443-2-3 patch management for OT is impossible without a sealed baseline — OTNF-CR is that baseline.",
    seal: "OTNF-n = HMAC(K, assetId ∥ otnaTag ∥ firmwareVersion ∥ firmwareSha256 ∥ vendorSignatureHash ∥ commissionedAt ∥ issuedAt ∥ prevOtnfTag)",
    standard: "IEC 62443-2-3 Patch Management · NERC CIP-007 R2 · IEC 61850",
  },
  {
    abbrev: "OTNH", gp: "GP-#1943", num: "OTN-X",
    icon: <BarChart3 className="w-5 h-5" />, color: "emerald",
    title: "OT Network Head",
    why: "IEC 62443 FL-3 audit record — one sealed receipt for the safety authority",
    desc: "OTNH-CR is the terminal receipt of the FAM-OTN family: zone map hash, conduit SL achievement, total assets inventoried, open vulnerability count, active patch exemptions, remote access session count, and SIS segregation verification status — all sealed. A single OTNH-CR is the IEC 62443 Foundational Level 3 audit record submitted to the safety authority, NRC, or plant owner. It feeds into CMOA-CR as the OT contribution to the unified CMOH-CR audit package.",
    seal: "OTNH-n = HMAC(K, siteId ∥ otnzTag ∥ otncTag ∥ otnaTag ∥ otnvTag ∥ otnsTag ∥ assetCount ∥ openVulnCount ∥ exemptionCount ∥ remoteSessionCount ∥ issuedAt ∥ prevOtnhTag)",
    standard: "IEC 62443 FL-3 · NRC 10 CFR 73.54 · NERC CIP-005/007/010 · DOE CESER",
  },
];

const COLOR_MAP: Record<string, { badge: string; border: string; bg: string; icon: string }> = {
  cyan:    { badge: "text-cyan-400",   border: "border-cyan-500/30",   bg: "bg-cyan-500/5",   icon: "bg-cyan-500/15 border-cyan-500/30 text-cyan-400"   },
  violet:  { badge: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5", icon: "bg-violet-500/15 border-violet-500/30 text-violet-400" },
  emerald: { badge: "text-emerald-400",border: "border-emerald-500/30",bg: "bg-emerald-500/5",icon: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"},
  amber:   { badge: "text-amber-400",  border: "border-amber-500/30",  bg: "bg-amber-500/5",  icon: "bg-amber-500/15 border-amber-500/30 text-amber-400" },
  orange:  { badge: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/5", icon: "bg-orange-500/15 border-orange-500/30 text-orange-400" },
  red:     { badge: "text-red-400",    border: "border-red-500/30",    bg: "bg-red-500/5",    icon: "bg-red-500/15 border-red-500/30 text-red-400"     },
  teal:    { badge: "text-teal-400",   border: "border-teal-500/30",   bg: "bg-teal-500/5",   icon: "bg-teal-500/15 border-teal-500/30 text-teal-400"   },
  primary: { badge: "text-indigo-400", border: "border-indigo-500/30", bg: "bg-indigo-500/5", icon: "bg-indigo-500/15 border-indigo-500/30 text-indigo-400" },
};

const OT_STACK = [
  { level: "Level 0", label: "Field Devices", sub: "OTNF-CR · OTNA-CR", color: "text-red-400" },
  { level: "Level 1", label: "Control Systems",sub: "OTNZ-CR · OTNC-CR", color: "text-orange-400" },
  { level: "Level 2", label: "Supervisory",   sub: "OTNR-CR · OTNI-CR", color: "text-amber-400" },
  { level: "Level 3", label: "Site Operations",sub: "OTNV-CR · OTNP-CR", color: "text-teal-400" },
  { level: "SIS",     label: "Safety Layer",  sub: "OTNS-CR (segregation)", color: "text-violet-400" },
  { level: "Audit",   label: "Terminal Head", sub: "OTNH-CR → CMOA-CR",   color: "text-emerald-400" },
];

export default function OTNetworkSovereignty() {
  const [active, setActive] = useState<string | null>(null);
  const activeInv = INVENTIONS.find((i) => i.abbrev === active);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageMeta
        title="FAM-OTN — OT Network Sovereignty — Guardian Posse"
        description="10-receipt IEC 62443 bridge: zone definitions, conduit SL enforcement, OT asset inventory, patch exemptions, SIS segregation, and field device firmware — all sealed for nuclear and industrial."
      />

      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-cyan-950/25 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-5">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[12px] font-mono border border-cyan-500/50 text-cyan-400 rounded px-2 py-0.5">10 INVENTIONS</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-#1934–#1943</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-NP-102 · § 119(e)</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">IEC 62443 · NERC CIP · NRC RG 5.71</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            FAM-OTN<br />
            <span className="text-cyan-400">OT Network<br />Sovereignty</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Ten receipts bridging IEC 62443 into the sealed chain stack for operational technology networks —
            nuclear plant instrumentation and control, substation automation, and industrial control systems.
            Where standard endpoint agents can't run, field device firmware is sealed at commissioning.
            Where patching would take the plant offline, patch exemptions are sealed with compensating controls.
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            {[
              { val: "IEC 62443", sub: "FL-3 audit record", label: "OTNH-CR is the submission" },
              { val: "SIS",       sub: "segregation sealed", label: "IEC 61511 / IEC 62443 SR 5.2" },
              { val: "L0–L3",    sub: "OT levels covered", label: "field device to site operations" },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4 min-w-[130px] text-center">
                <p className="text-2xl font-black text-cyan-400">{s.val}</p>
                <p className="text-[12px] text-muted-foreground/60 mt-0.5">{s.sub}</p>
                <p className="text-[10px] font-mono text-muted-foreground/40 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Purdue model levels diagram */}
      <section className="max-w-5xl mx-auto px-6 pt-8">
        <div className="rounded-xl border border-border/30 bg-muted/5 p-5">
          <p className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
            Purdue Model Coverage — Receipt Coverage per Level
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {OT_STACK.map((s) => (
              <div key={s.level} className="rounded-lg border border-border/30 bg-card px-3 py-2">
                <div className={`font-mono text-[10px] font-bold ${s.color}`}>{s.level}</div>
                <div className="text-sm font-semibold text-foreground">{s.label}</div>
                <div className="text-[10px] text-muted-foreground/50 mt-0.5 font-mono">{s.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-10">
        <p className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-6">
          Select a receipt to expand →
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {INVENTIONS.map((inv, i) => {
            const c = COLOR_MAP[inv.color];
            const isActive = active === inv.abbrev;
            return (
              <motion.button
                key={inv.abbrev}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                onClick={() => setActive(isActive ? null : inv.abbrev)}
                className={`rounded-xl border p-4 text-left transition-all ${c.border} ${c.bg} ${isActive ? "ring-2 ring-current" : "hover:brightness-110"}`}
              >
                <div className={`w-8 h-8 rounded-lg border flex items-center justify-center mb-2.5 ${c.icon}`}>
                  {inv.icon}
                </div>
                <div className={`font-mono text-[9px] font-bold uppercase tracking-wider mb-0.5 ${c.badge}`}>{inv.num}</div>
                <div className="text-sm font-bold text-foreground leading-tight">{inv.abbrev}-CR</div>
                <div className="text-[11px] text-muted-foreground mt-1 leading-snug">{inv.title}</div>
              </motion.button>
            );
          })}
        </div>

        {activeInv && (() => {
          const c = COLOR_MAP[activeInv.color];
          return (
            <motion.div key={activeInv.abbrev} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className={`mt-6 rounded-xl border p-6 ${c.border} ${c.bg}`}>
              <div className={`font-mono text-[10px] font-bold uppercase tracking-widest mb-2 ${c.badge}`}>
                {activeInv.abbrev}-CR · {activeInv.gp} · {activeInv.num}
              </div>
              <h2 className="text-xl font-black text-foreground mb-1">{activeInv.title}</h2>
              <p className={`text-sm font-semibold mb-3 ${c.badge}`}>{activeInv.why}</p>
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">{activeInv.desc}</p>
              <div className="rounded-lg bg-black/30 border border-border/20 px-4 py-3 mb-4">
                <p className="font-mono text-[10px] text-muted-foreground/60 mb-1">RECEIPT CONSTRUCTION</p>
                <code className="font-mono text-[11px] text-emerald-400 break-all">{activeInv.seal}</code>
              </div>
              <p className="font-mono text-[10px] text-muted-foreground/60">
                REGULATORY ANCHOR: <span className="text-foreground/60">{activeInv.standard}</span>
              </p>
            </motion.div>
          );
        })()}
      </section>

      <section className="max-w-5xl mx-auto px-6 pb-16 flex flex-wrap gap-3">
        <Link href="/compliance-mesh-orchestration">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ChevronRight className="w-3.5 h-3.5 rotate-180" /> FAM-CMO Compliance Mesh
          </a>
        </Link>
        <Link href="/patent-wall">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            Full IP Moat · 942 inventions <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
      </section>
    </div>
  );
}
