/**
 * PlatformPipeline.tsx
 * Full-page "Our Innovation Pipeline" section for the Kojie Hub.
 * Orbital visualization (PCM^RTOS nucleus × 6 governance domains) +
 * precise family registry — every non-medical family, GP patent range, receipts.
 */

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Cpu, Shield, Network, Atom, ShieldCheck, Scale,
  Zap, Radio, Lock, Activity, FileText, GitMerge,
  Satellite, Navigation, Database, BookOpen, Globe,
  TrendingUp, Waves, Server, Building2, BrainCircuit,
  Fingerprint, Layers, ChevronRight,
} from "lucide-react";
import { PcmCellGrid } from "@/components/branding/PcmCellGrid";

// ─── Domain data ────────────────────────────────────────────────────────────

interface Family {
  code: string;
  name: string;
  gp: string;
  desc: string;
  receipts: string[];
}

interface Domain {
  id: string;
  label: string;
  shortLabel: string;
  color: string;
  bg: string;
  border: string;
  icon: React.ElementType;
  tag: string;
  summary: string;
  families: Family[];
}

const DOMAINS: Domain[] = [
  {
    id: "ai-core",
    label: "Verified AI Core",
    shortLabel: "AI Core",
    color: "#00E5FF",
    bg: "bg-primary/10",
    border: "border-primary/35",
    icon: Cpu,
    tag: "PCM^RTOS · VeriGate · Gov Chain",
    summary: "The cryptographic root of every receipt in the platform. PCM^RTOS is the codec; VeriGate is the gate; the Governer chain is the audit enforcer.",
    families: [
      { code: "FAM-NCCS", name: "Nucleus Codec Control Suite", gp: "#1135–#1140", desc: "PCM^RTOS field-server start/stop, codec singleton, NVAM voice modulation, NSAD adaptive depth.", receipts: ["NFSC-CR","NCLA-CR","NSAD-CR"] },
      { code: "FAM-VG2",  name: "VeriGate² Dual Gate", gp: "#1272–#1279", desc: "Gate A: 7-layer structural check. Gate B: 6-layer semantic check. Handshake-bound CRTA receipt at crossing.", receipts: ["VGR-CR","VGQ-CR","VGSD-CR"] },
      { code: "FAM-QPCM", name: "AI Governer Nuclear Chain", gp: "#1141–#1150", desc: "PCM^RTOS nuclear chain hub. QPCM1–9 inventions across the AI governance attestation tree.", receipts: ["QPCM-CR","AIGA-CR","NUCL-CR"] },
      { code: "FAM-GGA",  name: "Gov^rnd Agent Governance Chain", gp: "#1195–#1202", desc: "First cryptographic agent-watches-agent chain. Distributed audit over multi-agent inference sessions.", receipts: ["GGAD-CR","GGAV-CR","GGASD-CR"] },
      { code: "FAM-CTF",  name: "Character of True Friendship Chain", gp: "#1211–#1218", desc: "Values-chain: agents agree from character, not compliance. CTFNA is the constitutional anchor.", receipts: ["CTFVA-CR","CTFNA-CR","CTFSD-CR"] },
      { code: "FAM-MELO", name: "MELODY Governance Framework", gp: "#885–#894", desc: "SOC2 org layer — CC1, CC2, CC3, CC5, CC6, CC9. 10 inventions from policy to evidence export.", receipts: ["MECS-CR","MEFR-CR","MEFS-CR"] },
      { code: "FAM-AIPT", name: "AI Governance Pen Test Chain", gp: "#1035–#1044", desc: "10-gate proof suite. NIST AI RMF 96→98%, FedRAMP 92→94%, CISA CPG 93→96%, CIS 93→96%.", receipts: ["AIPT-CR","AIPF-CR","AISEC-CR"] },
      { code: "FAM-PCLC", name: "PCM Level Cybersecurity", gp: "#860–#869", desc: "CL-0 through CL-IV stacked compliance levels. PCM-DCCVII–DCCXVI. Maturity-gated governance.", receipts: ["CLC0-CR","CLCE-CR","CLCSD-CR"] },
    ],
  },
  {
    id: "sovereignty",
    label: "Sovereignty Network",
    shortLabel: "Network",
    color: "#10B981",
    bg: "bg-emerald-500/10",
    border: "border-emerald-500/35",
    icon: Network,
    tag: "Pi Mesh · SpiderClaw · C2",
    summary: "From Raspberry Pi field nodes to sovereign desktop agents to secure messenger C2 — the entire sovereignty network stack from edge to command.",
    families: [
      { code: "FAM-PMN",  name: "Sovereign Pi Mesh Network", gp: "#1398–#1407", desc: "UDP discovery + TCP P2P overlay + offline queue + GP relay bridge. 10 inventions including mesh formation receipts.", receipts: ["PMND-CR","PMNT-CR","PMNSD-CR"] },
      { code: "FAM-PCT",  name: "Pi Cubed™ Live Telemetry Mesh", gp: "#1264–#1271", desc: "8 inventions: field agent, relay gateway, heartbeat, chain aggregation, SDR, OT collector, air-gap, sovereignty declaration.", receipts: ["PCTFA-CR","PCTHB-CR","PCTSD-CR"] },
      { code: "FAM-SC2",  name: "SpiderClaw V2 Cross-Platform Sovereignty", gp: "#1255–#1263", desc: "9 inventions spanning proxy-x, enforcement relay, VeriGate bridge, telemetry governance, PQ cipher, sovereignty declaration.", receipts: ["SC2PX-CR","SC2VG-CR","SC2SD-CR"] },
      { code: "FAM-DCSA", name: "Desktop Cybersecurity Sovereign Agent", gp: "#1428–#1437", desc: "3-platform install scripts: Linux systemd, macOS launchd, Windows Task Scheduler. DCSAI–DCSAOF sub-receipts.", receipts: ["DCSAL-CR","DCSAM-CR","DCSASD-CR"] },
      { code: "FAM-SMC",  name: "Sovereign Messenger C2 Chain", gp: "#1161–#1170", desc: "10 inventions: VeriGate-gated messaging, relay ratchet, agent-signed auth, C2 command attestation.", receipts: ["SMVG-CR","SMC2-CR","SMSD-CR"] },
      { code: "FAM-FS",   name: "Frequency Sovereignty Suite", gp: "#1151–#1160", desc: "RF sovereign chain: FSHP, FSAJ, FSLP, FSSL, FSTP, FSEM, FSCN, FSNC, FSSC, FSSD-CR. 10 inventions.", receipts: ["FSHP-CR","FSEM-CR","FSSD-CR"] },
    ],
  },
  {
    id: "infrastructure",
    label: "Critical Infrastructure",
    shortLabel: "Infrastructure",
    color: "#F59E0B",
    bg: "bg-amber-500/10",
    border: "border-amber-500/35",
    icon: Atom,
    tag: "Nuclear · Satellite · Linac · Data Center",
    summary: "Nuclear D&D, linac accelerator governance, satellite/maritime C2, data center sovereignty — every domain where AI failure is not recoverable.",
    families: [
      { code: "FAM-NDP",  name: "Nuclear D&D Pi Deploy Center", gp: "#1408–#1427", desc: "4 Pi types (Survey, Waste, Dose, Field). 3 JSONL training packs. Pi Deploy Center in KojieHub. 20 inventions.", receipts: ["NDPD-CR","DFIMAP-CR","NDPSD-CR"] },
      { code: "FAM-LCC",  name: "Linac Communications Chain", gp: "#1171–#1178", desc: "Linac C2: beam control, dose interlock, payload format, QA verification, telemetry. 8 inventions. §7 panel in linac lab.", receipts: ["LCBC-CR","LCIL-CR","LCSD-CR"] },
      { code: "FAM-SAT",  name: "Satellite × HRC Comms Chain", gp: "#1179–#1194", desc: "16 inventions: SAT beam/Doppler/TM/interlock/payload/QA/multi + HRC body/sensor/interlock/cmd/perception/QA/multi.", receipts: ["SATBM-CR","HRCS-CR","HRCSD-CR"] },
      { code: "FAM-DCE",  name: "Data Center Environmental Chain", gp: "#1246–#1254", desc: "9 inventions: water cooling, waste heat, fan ratio, AC, carbon, air filter, PUE, green power — solved by one root.", receipts: ["DCWC-CR","CARB-CR","DCESD-CR"] },
      { code: "FAM-DAC",  name: "Drone Autonomous Communications Chain", gp: "#1203–#1210", desc: "8 inventions: ML nav, handshake, RF relay, hub relay, jammer resist, spread-spectrum, auth, declaration.", receipts: ["DACML-CR","DACRF-CR","DACSD-CR"] },
      { code: "FAM-CRM",  name: "GP CRM Patent Chain", gp: "#1236–#1245", desc: "10 inventions: contact data, deal audit, AI lead, opportunity mgmt, pipeline ledger, campaign chain, cross-chain.", receipts: ["CRMCD-CR","CRMDA-CR","CRMSD-CR"] },
    ],
  },
  {
    id: "compliance",
    label: "Compliance & Evidence",
    shortLabel: "Compliance",
    color: "#8B5CF6",
    bg: "bg-violet-500/10",
    border: "border-violet-500/35",
    icon: ShieldCheck,
    tag: "CMMC · FedRAMP · NERC CIP · cATO",
    summary: "95.5% CMMC L2 coverage, continuous cATO, sealed evidence packs, ARCS auto-certification — compliance that generates its own proof.",
    families: [
      { code: "FAM-OIC",  name: "OTComply Intelligence Hub", gp: "#1438–#1447", desc: "CMMC L2 95.5% dashboard + 110-control registry. SIEM bridge, KEV feed, posture stream. 10 inventions.", receipts: ["OICDB-CR","OICREG-CR","OICSD-CR"] },
      { code: "FAM-EVC",  name: "Evidence Collection Chain", gp: "#1448–#1462", desc: "SpiderClaw evidence bridge. /collect page + offline queue + relay push. 15 inventions across the evidence lifecycle.", receipts: ["EVCC-CR","EVCO-CR","EVCSD-CR"] },
      { code: "FAM-ERB",  name: "Evidence Relay + Sealed Packs + Posture Stream", gp: "#1463–#1492", desc: "30 inventions: relay bridge (ERB), sealed packs (EPK), posture stream (EPS). HMAC-keyed, tamper-evident.", receipts: ["ERBB-CR","EPKP-CR","EPSSD-CR"] },
      { code: "FAM-ARC",  name: "ARCS™ Automated Rapid Certification Suite", gp: "#1493–#1502", desc: "DARPA ARCOS-inspired Pi-mesh cert. 10 inventions. Auto-generates certification evidence from node attestations.", receipts: ["ARCNR-CR","ARCCA-CR","ARCSD-CR"] },
      { code: "FAM-KEV",  name: "CISA KEV Hot Relay Chain", gp: "#1125–#1134", desc: "CISA KEV ingest + control map + scorecard permalink + attestation badge + nuclear feed. 5 DB tables, 3 API routes.", receipts: ["KEVMC-CR","KEVAN-CR","KEVSD-CR"] },
      { code: "FAM-ATO",  name: "Continuous ATO Assessment Package Chain", gp: "#995–#1004", desc: "9 inventions: ATOA/M/R/F/P/S/V/C/I-CR. CA-2 25→75%, CA-6 0→35%. Package proof on demand.", receipts: ["ATOA-CR","ATOM-CR","ATOI-CR"] },
    ],
  },
  {
    id: "threat",
    label: "Threat Intelligence",
    shortLabel: "Threat Intel",
    color: "#F43F5E",
    bg: "bg-rose-500/10",
    border: "border-rose-500/35",
    icon: Shield,
    tag: "Detection · CVS · VCG · Pen Test",
    summary: "Multi-engine adversarial detection, collusion clustering, AI escape simulation, anti-surveillance sovereignty — the defense layer of the GP platform.",
    families: [
      { code: "FAM-ADVD", name: "Advanced Detection Chain", gp: "#1378–#1387", desc: "4 deterministic engines: DTOP, SSKL, CIAG, GSCR. Collusion clustering endpoint. Replaces single Nucleus signal. 10 inventions.", receipts: ["DTOP-CR","SSKL-CR","ADVDSD-CR"] },
      { code: "FAM-ADR",  name: "Authentia Detection Readiness Chain", gp: "#1388–#1397", desc: "80-sample corpus. Youden-J threshold optimizer. Ensemble weight grid search. RDNS-CR ≥90 gates production.", receipts: ["ADRC-CR","ADPT-CR","ADRSD-CR"] },
      { code: "FAM-CVS",  name: "Civic Visibility Sovereignty Chain", gp: "#1503–#1512", desc: "Anti-surveillance 10-invention chain. Gov^rnd channel. POAM xlsx export. CTF card → Evidence Collection bridge.", receipts: ["CVSA-CR","CVSGV-CR","CVSSD-CR"] },
      { code: "FAM-VTG",  name: "VeriGate Trade Governance Chain", gp: "#1368–#1377", desc: "SC2VG-CR bridge. 10 inventions inside trade governance. VTGPP+VTGSC on hot path. Win rate as cryptographic claim.", receipts: ["VTGPP-CR","VTGSC-CR","VTGSD-CR"] },
      { code: "FAM-PT",   name: "GPCybersecurity Pen Test Bridge", gp: "#1015–#1034", desc: "PTSC/PTFN/PTRM receipt chains + relay pentest handler. HMAC-verified via X-GPCyber-Sig webhook.", receipts: ["PTSC-CR","PTFN-CR","PTRM-CR"] },
      { code: "FAM-GPGV", name: "GP Governer × Hive Mind", gp: "#870–#879", desc: "12-agent orbital diagram. Gov^rnd Live Loop. ILC-CR intake + PSW-CR feed. GP Governer Council at /gp-governer-council.", receipts: ["GPHM-CR","GPMC-CR","GPSD-CR"] },
    ],
  },
  {
    id: "legal-trade",
    label: "Legal & Trade",
    shortLabel: "Legal",
    color: "#0EA5E9",
    bg: "bg-sky-500/10",
    border: "border-sky-500/35",
    icon: Scale,
    tag: "Secure Law · VeriGate · MCP · C2",
    summary: "Legal AI infrastructure, cryptographic trade governance, Zapier/MCP platform automation — the sovereign business layer of the GP stack.",
    families: [
      { code: "FAM-SLI",  name: "Secure Law Infrastructure Chain", gp: "#1280–#1287", desc: "SLNB/SLRK/SLVC/SLSI/SLAR/SLPQ/SLCC/SLISD-CR. Nucleus+PCM^RTOS on full legal data path. 8 inventions.", receipts: ["SLNB-CR","SLPQ-CR","SLISD-CR"] },
      { code: "FAM-C2",   name: "VeriGate C2 Platform Connection Chain", gp: "#1005–#1054", desc: "20 inventions across C2+C2X. Offline/Air-Gap 78→94%. FedRAMP 84→91%. C2 score raised across all frameworks.", receipts: ["C2VG-CR","C2AG-CR","C2SD-CR"] },
      { code: "FAM-ZAP",  name: "Zapier Webhook Governance Chain", gp: "#1348–#1357", desc: "HMAC-SHA256 webhook verify. ZAP receipt chain per action. 10 inventions covering relay push, key-val, audit chain.", receipts: ["ZAPRP-CR","ZAPKV-CR","ZAPSD-CR"] },
      { code: "FAM-MCP",  name: "GP MCP Server Chain", gp: "#1358–#1367", desc: "mTLS on all MCP tool calls. CRTA chain per tool. 10 inventions: tool receipt, auth attestation, resource access, prompt injection guard.", receipts: ["MCPTOOL-CR","MCPPROM-CR","MCPSD-CR"] },
      { code: "FAM-GPCC", name: "Gov^rnd Cross-Chain", gp: "#880–#884", desc: "ILC-CR/PSW-CR/PAHM-CR/CCRC-CR/GPCC-SD. Gov^rnd Live Loop panel. Cross-chain integrity attestation.", receipts: ["ILC-CR","CCRC-CR","GPCC-SD"] },
      { code: "FAM-GDT",  name: "Governed Distribution Token Chain", gp: "#1065–#1074", desc: "Token governance: GDTK/S/A/V/L/R/P/C/D-CR. showInstallToken wired to 5 gates. 10 inventions.", receipts: ["GDTK-CR","GDTV-CR","GDTSD-CR"] },
    ],
  },
];

// ─── Orbital geometry ───────────────────────────────────────────────────────
// 6 domains placed at vertices of a regular hexagon, starting top-center
function getDomainPosition(index: number, radius: number) {
  const angle = (index / 6) * 2 * Math.PI - Math.PI / 2; // -π/2 = top
  return {
    x: Math.cos(angle) * radius,
    y: Math.sin(angle) * radius,
  };
}

// ─── Component ──────────────────────────────────────────────────────────────
export function PlatformPipeline() {
  const [active, setActive] = useState<string>("ai-core");
  const [hovered, setHovered] = useState<string | null>(null);

  const activeDomain = DOMAINS.find(d => d.id === active)!;
  const ORBIT_R = 148; // px, radius of domain nodes from center

  return (
    <section className="relative z-[1] border-b border-cyan-500/20 bg-[#030812] overflow-hidden">

      {/* PCM grid backdrop — same treatment as #platform-map section */}
      <div className="absolute inset-0 opacity-[0.07] pointer-events-none">
        <PcmCellGrid maxHeight={900} />
      </div>
      {/* Ambient glow */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[400px] rounded-full bg-cyan-500/7 blur-3xl" />
        <div className="absolute bottom-0 right-0 w-[600px] h-[350px] rounded-full bg-violet-500/5 blur-3xl" />
      </div>

      {/* ── Header ── */}
      <div className="relative mx-auto max-w-7xl px-6 pt-14 pb-10">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full border border-primary/30 bg-primary/8 text-[10px] font-mono uppercase tracking-widest text-primary">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            Innovation Pipeline · Every Family · One Root
          </div>
          <h2 className="text-3xl md:text-4xl font-black text-foreground mb-3 leading-tight">
            Our Platform Pipeline
          </h2>
          <p className="text-muted-foreground max-w-2xl mx-auto text-sm leading-relaxed">
            890+ inventions across 6 governance domains — unified by a single cryptographic root.
            Every receipt in the platform chains to <span className="text-primary font-semibold">PCM^RTOS</span>.
          </p>
          <div className="flex items-center justify-center gap-6 mt-5 flex-wrap">
            {[
              { v: "890+", l: "Inventions" },
              { v: "38",   l: "USPTO Filings" },
              { v: "6",    l: "Governance Domains" },
              { v: "36",   l: "Patent Families" },
            ].map(({ v, l }) => (
              <div key={l} className="flex flex-col items-center">
                <span className="text-2xl font-black text-primary tabular-nums">{v}</span>
                <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">{l}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Orbital Visualization ── */}
        <div className="flex flex-col items-center">
          {/* Orbit container — responsive wrapper scales inner 380×380 down on mobile */}
          <div className="w-[316px] h-[316px] sm:w-[380px] sm:h-[380px] flex items-center justify-center overflow-hidden">
          <div
            className="relative shrink-0 origin-center scale-[0.832] sm:scale-100"
            style={{ width: 380, height: 380 }}
          >
            {/* SVG: orbital rings, connectors, center nucleus */}
            <svg width="380" height="380" viewBox="0 0 380 380" className="absolute inset-0 pointer-events-none">
              <defs>
                <radialGradient id="nucleus-glow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%"   stopColor="#00E5FF" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#00E5FF" stopOpacity="0" />
                </radialGradient>
                {DOMAINS.map((d, i) => {
                  const pos = getDomainPosition(i, ORBIT_R);
                  return (
                    <radialGradient key={d.id} id={`glow-${d.id}`} cx="50%" cy="50%" r="50%">
                      <stop offset="0%"   stopColor={d.color} stopOpacity="0.3" />
                      <stop offset="100%" stopColor={d.color} stopOpacity="0" />
                    </radialGradient>
                  );
                })}
              </defs>

              {/* Outer orbit ring */}
              <circle cx="190" cy="190" r={ORBIT_R} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
              {/* Inner ring */}
              <circle cx="190" cy="190" r="70" fill="none" stroke="rgba(0,229,255,0.10)" strokeWidth="1" />

              {/* Connectors: center → each domain */}
              {DOMAINS.map((d, i) => {
                const pos = getDomainPosition(i, ORBIT_R);
                const isAct = active === d.id;
                const isHov = hovered === d.id;
                return (
                  <line
                    key={d.id}
                    x1="190" y1="190"
                    x2={190 + pos.x} y2={190 + pos.y}
                    stroke={isAct || isHov ? d.color : "rgba(255,255,255,0.06)"}
                    strokeWidth={isAct ? 1.5 : 0.75}
                    strokeDasharray={isAct ? "none" : "4 6"}
                    style={{ transition: "stroke 0.3s, stroke-width 0.3s" }}
                  />
                );
              })}

              {/* Domain glow blobs */}
              {DOMAINS.map((d, i) => {
                const pos = getDomainPosition(i, ORBIT_R);
                const isAct = active === d.id;
                if (!isAct) return null;
                return (
                  <circle
                    key={d.id}
                    cx={190 + pos.x} cy={190 + pos.y}
                    r="38"
                    fill={`url(#glow-${d.id})`}
                  />
                );
              })}

              {/* Center glow */}
              <circle cx="190" cy="190" r="60" fill="url(#nucleus-glow)" />
            </svg>

            {/* Rotating dashed ring (framer-motion) */}
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 18, repeat: Infinity, ease: "linear" }}
              className="absolute inset-0 pointer-events-none"
              style={{
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg width="380" height="380" viewBox="0 0 380 380">
                <circle
                  cx="190" cy="190"
                  r={ORBIT_R}
                  fill="none"
                  stroke="rgba(0,229,255,0.18)"
                  strokeWidth="1.5"
                  strokeDasharray="8 18"
                />
              </svg>
            </motion.div>

            {/* Counter-rotating inner ring */}
            <motion.div
              animate={{ rotate: -360 }}
              transition={{ duration: 10, repeat: Infinity, ease: "linear" }}
              className="absolute inset-0 pointer-events-none"
              style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
            >
              <svg width="380" height="380" viewBox="0 0 380 380">
                <circle
                  cx="190" cy="190"
                  r="70"
                  fill="none"
                  stroke="rgba(0,229,255,0.12)"
                  strokeWidth="1"
                  strokeDasharray="4 10"
                />
              </svg>
            </motion.div>

            {/* Center nucleus button */}
            <div className="absolute" style={{ left: 190, top: 190, transform: "translate(-50%,-50%)" }}>
              <div className="flex flex-col items-center gap-1.5">
                <div className="w-14 h-14 rounded-full border border-primary/40 bg-primary/10 flex items-center justify-center shadow-[0_0_30px_rgba(0,229,255,0.15)]">
                  <Cpu className="w-6 h-6 text-primary" />
                </div>
                <span className="text-[9px] font-mono text-primary/80 text-center leading-tight whitespace-nowrap">
                  PCM^RTOS<br />Receipt Engine
                </span>
              </div>
            </div>

            {/* Domain nodes */}
            {DOMAINS.map((d, i) => {
              const pos = getDomainPosition(i, ORBIT_R);
              const isAct = active === d.id;
              const Icon = d.icon;

              // Text alignment based on position
              const textAlign = pos.x > 20 ? "left" : pos.x < -20 ? "right" : "center";
              const labelOffset = pos.x > 20 ? { marginLeft: 8 } :
                                  pos.x < -20 ? { marginRight: 8 } : {};

              return (
                <button
                  key={d.id}
                  onClick={() => setActive(d.id)}
                  onMouseEnter={() => setHovered(d.id)}
                  onMouseLeave={() => setHovered(null)}
                  className="absolute flex flex-col items-center gap-1 transition-all duration-200 group"
                  style={{
                    left: 190 + pos.x,
                    top: 190 + pos.y,
                    transform: "translate(-50%, -50%)",
                  }}
                >
                  {/* Node circle */}
                  <div
                    className="w-11 h-11 rounded-full flex items-center justify-center border transition-all duration-200 shadow-sm"
                    style={{
                      backgroundColor: isAct ? `${d.color}22` : "rgba(255,255,255,0.04)",
                      borderColor: isAct ? d.color : "rgba(255,255,255,0.12)",
                      boxShadow: isAct ? `0 0 20px ${d.color}40` : undefined,
                    }}
                  >
                    <Icon
                      className="w-4 h-4 transition-colors duration-200"
                      style={{ color: isAct ? d.color : "rgba(255,255,255,0.4)" }}
                    />
                  </div>
                  {/* Label — position-aware */}
                  <span
                    className="text-[9px] font-mono font-bold uppercase tracking-wider whitespace-nowrap leading-tight transition-colors duration-200"
                    style={{
                      color: isAct ? d.color : "rgba(255,255,255,0.4)",
                      // Push label outward from center
                      transform: pos.y < -20 ? "translateY(-4px)" : pos.y > 20 ? "translateY(4px)" : undefined,
                    }}
                  >
                    {d.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
          </div>{/* end responsive orbit wrapper */}

          {/* Domain tab strip */}
          <div className="flex flex-wrap justify-center gap-2 mt-6 mb-2">
            {DOMAINS.map(d => (
              <button
                key={d.id}
                onClick={() => setActive(d.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-mono font-semibold uppercase tracking-wider border transition-all duration-200"
                style={{
                  backgroundColor: active === d.id ? `${d.color}18` : "transparent",
                  borderColor: active === d.id ? d.color : "rgba(255,255,255,0.1)",
                  color: active === d.id ? d.color : "rgba(255,255,255,0.45)",
                }}
              >
                {d.shortLabel}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Active Domain Detail ── */}
      <AnimatePresence mode="wait">
        <motion.div
          key={active}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="relative border-t border-border/40"
          style={{ borderTopColor: `${activeDomain.color}25` }}
        >
          <div className="relative mx-auto max-w-7xl px-6 py-10">

            {/* Domain header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 mb-8">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center border shrink-0"
                style={{ backgroundColor: `${activeDomain.color}18`, borderColor: `${activeDomain.color}40` }}
              >
                <activeDomain.icon className="w-5 h-5" style={{ color: activeDomain.color }} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-widest mb-0.5" style={{ color: activeDomain.color }}>
                  {activeDomain.tag}
                </div>
                <h3 className="text-xl font-bold text-foreground">{activeDomain.label}</h3>
                <p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">{activeDomain.summary}</p>
              </div>
              <div
                className="shrink-0 text-[10px] font-mono px-3 py-1.5 rounded-full border"
                style={{ color: activeDomain.color, borderColor: `${activeDomain.color}35`, backgroundColor: `${activeDomain.color}10` }}
              >
                {activeDomain.families.length} Patent Families
              </div>
            </div>

            {/* Family grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {activeDomain.families.map((fam, i) => (
                <motion.div
                  key={fam.code}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: i * 0.05 }}
                  className="rounded-xl border p-4 group transition-all duration-200 hover:scale-[1.01]"
                  style={{
                    borderColor: `${activeDomain.color}20`,
                    backgroundColor: `${activeDomain.color}06`,
                  }}
                  onMouseEnter={e => (e.currentTarget.style.borderColor = `${activeDomain.color}45`)}
                  onMouseLeave={e => (e.currentTarget.style.borderColor = `${activeDomain.color}20`)}
                >
                  {/* Family header */}
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div
                      className="text-[10px] font-mono font-bold px-2 py-0.5 rounded border shrink-0"
                      style={{ color: activeDomain.color, borderColor: `${activeDomain.color}35`, backgroundColor: `${activeDomain.color}12` }}
                    >
                      {fam.code}
                    </div>
                    <div className="text-[9px] font-mono text-muted-foreground/50 shrink-0 pt-0.5">
                      GP-{fam.gp}
                    </div>
                  </div>

                  {/* Name */}
                  <p className="text-sm font-semibold text-foreground mb-1.5 leading-tight">{fam.name}</p>

                  {/* Description */}
                  <p className="text-[11px] text-muted-foreground leading-relaxed mb-3">{fam.desc}</p>

                  {/* Receipt codes */}
                  <div className="flex flex-wrap gap-1.5">
                    {fam.receipts.map(r => (
                      <span
                        key={r}
                        className="text-[9px] font-mono px-1.5 py-0.5 rounded border"
                        style={{ color: `${activeDomain.color}99`, borderColor: `${activeDomain.color}20`, backgroundColor: `${activeDomain.color}08` }}
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Navigation hint */}
            <div className="flex items-center justify-between mt-8 pt-6 border-t border-border/30">
              <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground/40 uppercase tracking-widest">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                Select a domain above to explore · All families chain to PCM^RTOS
              </div>
              <div className="flex gap-1">
                {DOMAINS.map(d => (
                  <button
                    key={d.id}
                    onClick={() => setActive(d.id)}
                    className="w-2 h-2 rounded-full transition-all duration-200"
                    style={{
                      backgroundColor: active === d.id ? d.color : "rgba(255,255,255,0.12)",
                      transform: active === d.id ? "scale(1.4)" : "scale(1)",
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </section>
  );
}
