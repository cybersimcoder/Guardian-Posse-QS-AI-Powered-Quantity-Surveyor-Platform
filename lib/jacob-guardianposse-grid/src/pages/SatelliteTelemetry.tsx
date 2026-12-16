/**
 * SatelliteTelemetry.tsx — Guardian Posse for Satellite / LEO Telemetry Governance
 *
 * Explains the V3 telemetry governance gap and maps the GP stack
 * (Nucleus GCQ + NUCLEUS^RTOS + VeriGate + FAM-PH + FAM-ISR + FAM-QG)
 * to the specific problems Starlink V3-class constellations face.
 *
 * Brand: deep navy bg, teal (#00c8a0) accent. Space / constellation aesthetic.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Satellite, Radio, ShieldCheck, Zap, Lock, Globe, ArrowRight,
  CheckCircle2, AlertCircle, ChevronDown, ChevronUp, ExternalLink,
  Key, Cpu, BookOpen, Layers, Activity, Eye, RefreshCw,
} from "lucide-react";

// ── Palette ───────────────────────────────────────────────────────────────────
const T     = "#00c8a0";
const CORAL = "#FF6B6B";
const GOLD  = "#F59E0B";
const BLUE  = "#60a5fa";
const VIOLET= "#a78bfa";
const NAVY  = "#06182B";

// ── Tiny atoms ────────────────────────────────────────────────────────────────

function Badge({ label, color = "border-teal-500/40 text-teal-300" }: { label: string; color?: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[13px] font-mono font-bold tracking-wider border ${color}`}>
      {label}
    </span>
  );
}

function SectionTitle({ icon, title, sub }: { icon: React.ReactNode; title: string; sub?: string }) {
  return (
    <div className="mb-6">
      <div className="flex items-center gap-3 mb-1">
        <div className="p-1.5 rounded-lg flex-shrink-0" style={{ background: `${T}15`, color: T }}>{icon}</div>
        <h2 className="text-lg font-bold text-white">{title}</h2>
      </div>
      {sub && <p className="text-sm text-slate-400 ml-12">{sub}</p>}
    </div>
  );
}

function Accordion({ title, icon, children, defaultOpen = false }: {
  title: string; icon: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-white/10 overflow-hidden">
      <button onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-white/4 transition-colors">
        <div className="flex items-center gap-3">
          <div className="p-1.5 rounded-lg" style={{ background: `${T}15`, color: T }}>{icon}</div>
          <span className="text-sm font-semibold text-white">{title}</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-white/10">
            <div className="px-5 py-4 space-y-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Receipt flow animation ────────────────────────────────────────────────────

const FLOW_STEPS = [
  { id: "gs",    label: "Ground Station",       sub: "60 Tbps downlink burst",         color: BLUE,   icon: <Radio className="w-5 h-5" /> },
  { id: "gcq",   label: "Nucleus GCQ",            sub: "Edge compression receipt",        color: T,      icon: <Zap className="w-5 h-5" /> },
  { id: "rtos",  label: "NUCLEUS^RTOS",          sub: "Firmware attestation CRTA",       color: GOLD,   icon: <Cpu className="w-5 h-5" /> },
  { id: "vg",    label: "VeriGate",              sub: "DOC-COMP→SEAL→COMPLIANCE",        color: T,      icon: <ShieldCheck className="w-5 h-5" /> },
  { id: "isl",   label: "FAM-PH (Laser ISL)",   sub: "E-band optical provenance",       color: VIOLET, icon: <Eye className="w-5 h-5" /> },
  { id: "cmmc",  label: "CMMC / FAM-ISR",        sub: "Compliance attestation receipt",  color: CORAL,  icon: <CheckCircle2 className="w-5 h-5" /> },
];

function FlowDiagram() {
  const [active, setActive] = useState<string | null>(null);
  return (
    <div className="rounded-2xl border border-white/10 p-6 overflow-x-auto" style={{ background: "#040f1c" }}>
      <p className="text-xs font-mono text-slate-500 mb-5 text-center uppercase tracking-widest">
        Guardian Posse Telemetry Receipt Stack — Ground Station → Compliance Auditor
      </p>
      <div className="flex items-start gap-2 min-w-[640px]">
        {FLOW_STEPS.map((step, i) => (
          <div key={step.id} className="flex items-start gap-1 flex-1">
            <motion.div
              className="flex-1 flex flex-col items-center gap-2 cursor-pointer"
              onClick={() => setActive(active === step.id ? null : step.id)}
              whileHover={{ scale: 1.04 }}
              transition={{ duration: 0.15 }}
            >
              <div className="w-12 h-12 rounded-xl flex items-center justify-center border-2 transition-all"
                style={{
                  borderColor: active === step.id ? step.color : `${step.color}50`,
                  background:  active === step.id ? `${step.color}20` : `${step.color}08`,
                  color: step.color,
                }}>
                {step.icon}
              </div>
              <div className="text-center">
                <div className="text-[13px] font-mono font-bold leading-tight" style={{ color: step.color }}>{step.label}</div>
                <div className="text-[13px] text-slate-500 leading-tight mt-0.5 max-w-[72px]">{step.sub}</div>
              </div>
            </motion.div>
            {i < FLOW_STEPS.length - 1 && (
              <div className="flex items-center mt-4 flex-shrink-0">
                <motion.div className="w-6 h-0.5" style={{ background: `${FLOW_STEPS[i].color}50` }}
                  animate={{ scaleX: [0.6, 1, 0.6], opacity: [0.4, 1, 0.4] }}
                  transition={{ duration: 2, repeat: Infinity, delay: i * 0.3 }} />
                <ArrowRight className="w-3 h-3 flex-shrink-0" style={{ color: `${FLOW_STEPS[i].color}60` }} />
              </div>
            )}
          </div>
        ))}
      </div>

      <AnimatePresence>
        {active && (() => {
          const step = FLOW_STEPS.find(s => s.id === active)!;
          const details: Record<string, { receipt: string; standard: string; desc: string }> = {
            gs:   { receipt: "—",              standard: "ITU-R / FCC Part 25", desc: "60 Tbps downlink burst from V3 constellation. Telemetry, TT&C, payload data, and configuration updates all enter the GP stack here." },
            gcq:  { receipt: "DOC-COMP-CR",   standard: "Nucleus GP-#1–#43",   desc: "GCQ fixed-point codec compresses telemetry frames at the edge — no heap, no POSIX. CRTA tag binds block identity + codebook version into the chain." },
            rtos: { receipt: "FW-ATTEST-CR",  standard: "NUCLEUS^RTOS SDK",    desc: "Onboard V3 processor firmware state attested at boot and after each over-the-air update. CRTA chain binds SHA-256 of the firmware image to the receipt." },
            vg:   { receipt: "DOC-SEAL-CR → COMPLIANCE-CR", standard: "VPS³ (PT/IN/CO)", desc: "Three-receipt VeriGate chain: compress → seal → attest. Every telemetry batch gets a tamper-evident COMPLIANCE-CR linking it to CMMC/NIST/EU AI Act frameworks." },
            isl:  { receipt: "PHE/QKB/OCA-CR", standard: "FAM-PH GP-#509–#515", desc: "E-band laser inter-satellite link (ISL) data provenance. PHE anchors photonic channel state; QKB-CR binds post-quantum key material; OCA-CR seals optical channel attestation." },
            cmmc: { receipt: "COMPLIANCE-CR", standard: "FAM-ISR GP-#497–#500 + CMMC L2", desc: "ISR intelligence governance bridge closes the chain. ISGR/ISBT/ISDA receipts map to CMMC L2 practices and NIST 800-171 controls for Starshield-class programs." },
          };
          const d = details[active];
          return (
            <motion.div key={active} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }} transition={{ duration: 0.2 }}
              className="mt-5 p-4 rounded-xl border" style={{ borderColor: `${step.color}30`, background: `${step.color}08` }}>
              <div className="flex items-start justify-between gap-4 mb-2 flex-wrap">
                <span className="text-xs font-mono font-bold" style={{ color: step.color }}>{step.label}</span>
                <div className="flex items-center gap-2">
                  <Badge label={d.receipt} color={`border-current text-current`} />
                  <Badge label={d.standard} color="border-slate-600 text-slate-400" />
                </div>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{d.desc}</p>
            </motion.div>
          );
        })()}
      </AnimatePresence>
      <p className="text-center text-[13px] font-mono text-slate-600 mt-4">Click any node to expand · Animated links show live chain propagation</p>
    </div>
  );
}

// ── Data ──────────────────────────────────────────────────────────────────────

const GAPS = [
  {
    icon: <Zap className="w-5 h-5" />, color: T,
    gap:  "60 Tbps telemetry compression",
    them: "No announced compression layer. Raw telemetry volume scales with constellation size — ground station bandwidth costs explode.",
    us:   "Nucleus GCQ codec — fixed-point, no heap, RTOS-native. DOC-COMP-CR anchors every compressed frame in the CRTA chain. Even 10% compression across V3 = petabytes/day saved.",
    patent: "GP-#1–#43 + Nucleus PCM-I–XII",
  },
  {
    icon: <Cpu className="w-5 h-5" />, color: GOLD,
    gap:  "Onboard firmware attestation",
    them: "V3 introduces more capable onboard processors. No public framework for how OTA firmware updates are verified or auditable after deployment.",
    us:   "NUCLEUS^RTOS SDK — CRTA chain receipt for every firmware image pushed to an onboard compute node. FW-ATTEST-CR binds SHA-256 of the image + signer DID + timestamp.",
    patent: "NUCLEUS^RTOS SDK · FAM-FC1 GP-#465–#468",
  },
  {
    icon: <Eye className="w-5 h-5" />, color: VIOLET,
    gap:  "E-band laser ISL data provenance",
    them: "The crown feature of V3 — optical inter-satellite links — has no announced integrity framework. A compromised ISL hop is undetectable without per-hop receipts.",
    us:   "FAM-PH Free-Space Optical Governance (GP-#509–#515): PHE anchors photonic channel state, QKB-CR binds post-quantum key material, OCA-CR seals each optical hop. Guardian Posse IP.",
    patent: "FAM-PH GP-#509–#515 · PCM-CCCXCVI–CCCCII",
  },
  {
    icon: <ShieldCheck className="w-5 h-5" />, color: CORAL,
    gap:  "Starshield / CMMC L2 compliance receipts",
    them: "Government constellation customers (Starshield-class) carry CMMC L2 obligations. The V3 page is silent on compliance posture.",
    us:   "CMMC L2 Evidence Hub — 110-practice mapping with live CRTA-chained audit receipts at /cmmc-evidence. FAM-IT/DA/CM/IR families + OSCAL export ready for a Starshield CMMC package.",
    patent: "FAM-CM/IR/IT/DA GP-#226–#241",
  },
  {
    icon: <Activity className="w-5 h-5" />, color: BLUE,
    gap:  "ISR / defense intelligence governance",
    them: "V3 is the backbone for military ISR data relay. No governance layer or audit chain announced for the sensing→relay→analysis pipeline.",
    us:   "FAM-ISR (GP-#497–#500): ISGR/ISBT/ISDA/ISSD receipts. FAM-DRG (GP-#485–#488) for UAS/drone sources feeding the relay. Cross-domain sovereignty via FAM-XD (GP-#501–#504).",
    patent: "FAM-ISR GP-#497–#500 · FAM-XD GP-#501–#504",
  },
  {
    icon: <RefreshCw className="w-5 h-5" />, color: "#34d399",
    gap:  "Post-quantum key resilience",
    them: "V3 constellation will operate into the 2030s — squarely in the post-quantum era. No PQC posture announced for ISL key material or ground-station authentication.",
    us:   "FAM-QG Post-Quantum Governance (GP-#393–#396, CNSA 2.0 aligned) + HACR Hash-Agile CRTA (PCM-XL, GP-#60). SHA-384/512 HMAC migration primitive already running live in our audit layer.",
    patent: "FAM-QG GP-#393–#396 · HACR PCM-XL GP-#60",
  },
];

const PATENT_FAMILIES = [
  {
    id: "FAM-PH", name: "Free-Space Optical Governance", gp: "GP-#509–#515",
    receipts: ["PHE-CR", "CGR-CR", "PCT-CR", "PHS-CR", "CCS-CR", "QKB-CR", "OCA-CR"],
    relevance: "E-band laser ISL provenance — directly covers V3's optical inter-satellite links.",
    color: VIOLET,
  },
  {
    id: "FAM-ISR", name: "ISR Intelligence Governance Bridge", gp: "GP-#497–#500",
    receipts: ["ISGR-CR", "ISBT-CR", "ISDA-CR", "ISSD-CR"],
    relevance: "Sensing → relay → analysis chain for Starshield-class ISR missions.",
    color: CORAL,
  },
  {
    id: "Nucleus", name: "Nucleus GCQ Codec", gp: "GP-#1–#43",
    receipts: ["DOC-COMP-CR", "CRTA chain"],
    relevance: "Edge compression with hardware-rooted receipt — RTOS-native, no heap.",
    color: T,
  },
  {
    id: "FAM-QG", name: "Post-Quantum Governance", gp: "GP-#393–#396",
    receipts: ["QGR-CR", "QKDG-CR", "QMIG-CR", "QPQG-CR"],
    relevance: "CNSA 2.0 key management for ISL links operating into the PQ era.",
    color: GOLD,
  },
  {
    id: "FAM-XD", name: "Cross-Domain Operational Sovereignty", gp: "GP-#501–#504",
    receipts: ["XDGR-CR", "XDBT-CR", "XDAS-CR", "XDSD-CR"],
    relevance: "Single governance root over Drone/Maritime/VR/ISR domain bridges — top-level for Starlink defense ops.",
    color: BLUE,
  },
  {
    id: "NUCLEUS", name: "NUCLEUS^RTOS SDK", gp: "GP-#465–#468 + SDK",
    receipts: ["DOC-COMP-CR", "DOC-SEAL-CR", "COMPLIANCE-CR"],
    relevance: "Firmware attestation and compliance receipt chain for onboard V3 compute nodes.",
    color: "#f97316",
  },
];

const INTEGRATION_STEPS = [
  { n: 1, title: "Provision SDK keys", detail: "Self-service at /nucleus-rtos-sdk. Get NUCLEUS_API_KEY + NPM token in under 60 seconds.", time: "< 1 min" },
  { n: 2, title: "Install Nucleus GCQ at the ground station", detail: "npm install @guardian-posse/nucleus-rtos-sdk — drop into your telemetry ingest pipeline. Emits DOC-COMP-CR for every compressed frame.", time: "~15 min" },
  { n: 3, title: "Embed CRTA chain on the satellite bus", detail: "Pure C, no heap, FreeRTOS / bare-metal compatible. nucleus_encode() on each telemetry packet before downlink.", time: "~2 hrs" },
  { n: 4, title: "Wire the VeriGate 3-receipt chain", detail: "compress() → seal() → attest() in your ground station ingestion service. COMPLIANCE-CR maps to your CMMC / NIST 800-171 controls.", time: "~1 day" },
  { n: 5, title: "Verify offline at any auditor site", detail: "Ship the offline verifier bundle. Any auditor re-derives the full chain without cloud connectivity.", time: "Already built" },
];

// ── Page ──────────────────────────────────────────────────────────────────────

export default function SatelliteTelemetry() {
  const [expandedGap, setExpandedGap] = useState<number | null>(null);

  return (
    <div className="min-h-screen text-white" style={{ background: NAVY }}>

      {/* ── Stars backdrop ──────────────────────────────────────────────── */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden" style={{ zIndex: 0 }}>
        {Array.from({ length: 60 }).map((_, i) => (
          <motion.div key={i}
            className="absolute rounded-full bg-white"
            style={{
              width:  Math.random() * 2 + 0.5,
              height: Math.random() * 2 + 0.5,
              left:   `${Math.random() * 100}%`,
              top:    `${Math.random() * 60}%`,
              opacity: Math.random() * 0.4 + 0.1,
            }}
            animate={{ opacity: [Math.random() * 0.2 + 0.05, Math.random() * 0.5 + 0.2, Math.random() * 0.2 + 0.05] }}
            transition={{ duration: Math.random() * 4 + 2, repeat: Infinity, delay: Math.random() * 4 }}
          />
        ))}
      </div>

      <div className="relative" style={{ zIndex: 1 }}>

        {/* ── Hero ──────────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 opacity-20"
            style={{ backgroundImage: `radial-gradient(ellipse at 30% 50%, ${T}22, transparent 60%), radial-gradient(ellipse at 80% 20%, ${VIOLET}18, transparent 50%)` }} />
          <div className="container mx-auto px-6 pt-32 pb-16">
            <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
              <div className="flex items-center gap-3 mb-4 flex-wrap">
                <Badge label="LEO / MEO / GEO" color="border-teal-500/40 text-teal-400" />
                <Badge label="V3-READY" color="border-violet-500/40 text-violet-300" />
                <Badge label="CMMC L2 MAPPED" color="border-yellow-500/40 text-yellow-300" />
                <Badge label="POST-QUANTUM" color="border-blue-500/40 text-blue-300" />
              </div>
              <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
                Satellite Telemetry
                <span className="block text-xl md:text-2xl text-slate-400 font-normal mt-2">
                  Tamper-Evident Compliance Receipts for Every Downlink Byte
                </span>
              </h1>
              <p className="text-slate-300 max-w-2xl text-base leading-relaxed mb-8">
                Starlink V3 delivers 60 Tbps of downlink capacity and E-band laser inter-satellite links —
                but announces nothing about telemetry compression, firmware attestation, ISL data provenance,
                or compliance receipts. That gap is where Guardian Posse lives.
              </p>
              <div className="flex flex-wrap gap-3 mb-8">
                {[
                  { icon: <Satellite className="w-4 h-4" />, text: "ISL Provenance" },
                  { icon: <ShieldCheck className="w-4 h-4" />, text: "CMMC L2 Receipts" },
                  { icon: <Zap className="w-4 h-4" />, text: "Edge Compression" },
                  { icon: <Lock className="w-4 h-4" />, text: "Post-Quantum Keys" },
                  { icon: <Globe className="w-4 h-4" />, text: "Air-Gap Verifiable" },
                ].map(({ icon, text }) => (
                  <div key={text}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono text-teal-300 border border-teal-500/30"
                    style={{ background: `${T}10` }}>
                    {icon}{text}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-3">
                <a href="/nucleus-rtos-sdk#get-keys"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90"
                  style={{ background: T, color: NAVY }}>
                  <Key className="w-4 h-4" />
                  Get SDK Keys
                </a>
                <a href="/verigate-pi-testbed"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                  VeriGate Overview <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ── The V3 gap ────────────────────────────────────────────────── */}
        <section className="container mx-auto px-6 py-10">
          <SectionTitle
            icon={<AlertCircle className="w-5 h-5" />}
            title="What Starlink V3 Announces — and Doesn't"
            sub="The upgrade page covers capacity, density, and power. Six governance gaps go unaddressed."
          />
          <div className="grid md:grid-cols-2 gap-4">
            {GAPS.map((g, i) => (
              <motion.div key={i}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.07 }}
                className="rounded-xl border overflow-hidden cursor-pointer"
                style={{ borderColor: expandedGap === i ? `${g.color}50` : "rgba(255,255,255,0.08)" }}
                onClick={() => setExpandedGap(expandedGap === i ? null : i)}
              >
                <div className="p-4 flex items-start gap-3">
                  <div className="p-2 rounded-lg flex-shrink-0 mt-0.5" style={{ background: `${g.color}15`, color: g.color }}>
                    {g.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">{g.gap}</span>
                      <div className="flex-shrink-0">
                        {expandedGap === i
                          ? <ChevronUp className="w-4 h-4 text-slate-400" />
                          : <ChevronDown className="w-4 h-4 text-slate-400" />}
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">{g.them}</p>
                  </div>
                </div>
                <AnimatePresence>
                  {expandedGap === i && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden border-t"
                      style={{ borderColor: `${g.color}25`, background: `${g.color}08` }}
                    >
                      <div className="px-4 py-3">
                        <p className="text-xs font-semibold mb-1" style={{ color: g.color }}>Our answer</p>
                        <p className="text-xs text-slate-300 leading-relaxed mb-2">{g.us}</p>
                        <Badge label={g.patent} color="border-slate-600 text-slate-500" />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ))}
          </div>
          <p className="text-xs text-slate-600 mt-3 text-center font-mono">Click any card to see our answer</p>
        </section>

        {/* ── Chain flow ────────────────────────────────────────────────── */}
        <section className="container mx-auto px-6 py-10">
          <SectionTitle
            icon={<Layers className="w-5 h-5" />}
            title="The Guardian Posse Telemetry Stack"
            sub="Six layers from ground station to compliance auditor — each issuing a tamper-evident receipt."
          />
          <FlowDiagram />
        </section>

        {/* ── Patent families ───────────────────────────────────────────── */}
        <section className="container mx-auto px-6 py-10">
          <SectionTitle
            icon={<BookOpen className="w-5 h-5" />}
            title="Patent Families Directly Applicable to V3"
            sub="Six GP invention families map to the Starlink V3 architecture."
          />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {PATENT_FAMILIES.map((fam) => (
              <motion.div key={fam.id}
                initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                className="p-4 rounded-xl border flex flex-col gap-3"
                style={{ borderColor: `${fam.color}30`, background: `${fam.color}08` }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold" style={{ color: fam.color }}>{fam.id}</span>
                  <Badge label={fam.gp} color="border-slate-600 text-slate-500" />
                </div>
                <div>
                  <div className="text-sm font-bold text-white mb-1">{fam.name}</div>
                  <p className="text-xs text-slate-400 leading-relaxed">{fam.relevance}</p>
                </div>
                <div className="flex flex-wrap gap-1 mt-auto">
                  {fam.receipts.map(r => (
                    <span key={r} className="text-[13px] font-mono px-1.5 py-0.5 rounded border border-white/10 text-slate-500">{r}</span>
                  ))}
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ── Integration path ──────────────────────────────────────────── */}
        <section className="container mx-auto px-6 py-10">
          <SectionTitle
            icon={<Cpu className="w-5 h-5" />}
            title="Integration Path — Zero to Live Receipts"
            sub="From zero to a COMPLIANCE-CR on every telemetry batch, in roughly a day of engineering work."
          />
          <div className="space-y-3">
            {INTEGRATION_STEPS.map((step) => (
              <div key={step.n} className="flex gap-4 p-4 rounded-xl border border-white/8 bg-white/2">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-mono font-bold flex-shrink-0"
                  style={{ background: `${T}20`, border: `1.5px solid ${T}50`, color: T }}>
                  {step.n}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-bold text-white">{step.title}</span>
                    <Badge label={step.time} color="border-teal-500/30 text-teal-400" />
                  </div>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">{step.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── FAQs ──────────────────────────────────────────────────────── */}
        <section className="container mx-auto px-6 py-10">
          <SectionTitle icon={<Radio className="w-5 h-5" />} title="Common Questions" />
          <div className="space-y-3">
            <Accordion title="Does this require access to Starlink's internal systems?" icon={<Lock className="w-4 h-4" />} defaultOpen>
              <p className="text-sm text-slate-400 leading-relaxed">
                No. The GP stack runs entirely at the <strong className="text-white">ground station</strong> — on the telemetry data as it arrives at the antenna. No integration with SpaceX internal systems, no modification to the satellite. All receipts are generated from the inbound data stream.
              </p>
            </Accordion>
            <Accordion title="Does the CRTA chain add latency to the telemetry pipeline?" icon={<Activity className="w-4 h-4" />}>
              <p className="text-sm text-slate-400 leading-relaxed">
                Nucleus GCQ runs in fixed-point arithmetic with no dynamic allocation — latency per frame is sub-millisecond on any modern embedded CPU. The VeriGate receipt chain (compress → seal → attest) is asynchronous to the real-time ingest path; it operates on batches, not per-packet.
              </p>
            </Accordion>
            <Accordion title="How does this work for air-gapped ground stations?" icon={<Globe className="w-4 h-4" />}>
              <p className="text-sm text-slate-400 leading-relaxed">
                All receipt generation is local — no cloud call required to produce a CRTA chain. Verification uses the offline verifier bundle (a single self-contained HTML file with an embedded Wasm module), downloadable from <code className="text-teal-300 text-xs font-mono">/legal-verify/verifier-hashes</code>. The bundle hash is published and stable — auditors verify against the hash, not a live endpoint.
              </p>
            </Accordion>
            <Accordion title="What's the relationship between FAM-PH and the laser ISL links?" icon={<Eye className="w-4 h-4" />}>
              <p className="text-sm text-slate-400 leading-relaxed">
                FAM-PH (GP-#509–#515) is Guardian Posse's free-space optical governance family — Guardian Posse IP. It covers optical channel attestation (OCA-CR), photonic state hashing (PHE-CR), and post-quantum key binding for optical links (QKB-CR). Starlink V3's E-band laser ISL is precisely the use case these receipts were designed for.
              </p>
            </Accordion>
          </div>
        </section>

        {/* ── CTA ──────────────────────────────────────────────────────── */}
        <section className="container mx-auto px-6 pb-20">
          <div className="rounded-2xl p-8 flex flex-col md:flex-row items-center justify-between gap-6 border"
            style={{ borderColor: `${T}30`, background: `${T}08` }}>
            <div>
              <h3 className="text-xl font-bold text-white mb-2">Ready to put receipts on every downlink byte?</h3>
              <p className="text-sm text-slate-400 max-w-lg leading-relaxed">
                Start with the NUCLEUS^RTOS SDK — get your keys in under a minute and go live with a
                DOC-COMP-CR on your first telemetry batch in under a day.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 flex-shrink-0">
              <a href="/nucleus-rtos-sdk#get-keys"
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90"
                style={{ background: T, color: NAVY }}>
                <Key className="w-4 h-4" />
                Get SDK Keys
              </a>
              <a href="/contact"
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                Talk to Engineering <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
