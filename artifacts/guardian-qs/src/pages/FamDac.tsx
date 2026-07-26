/**
 * FAM-DAC · Guardian QS
 *
 * Drone Autonomous Communications Chain — GP-#1203–#1210
 * 8 inventions covering sovereign cryptographic receipts for every autonomous drone
 * communications event: mesh links, handshakes, RF bands, relay handoffs, jamming
 * responses, spectrum governance, air-to-command, and fleet sovereignty declaration.
 */
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import {
  Radio, Shield, ShieldCheck, Cpu, Navigation, Wifi,
  ArrowRight, ArrowUpRight, ChevronDown, ChevronUp, Network,
  CheckCircle2, Zap, Activity, AlertTriangle, Lock,
} from "lucide-react";

// ── Palette ───────────────────────────────────────────────────────────────────
const CYN  = "#22d3ee"; // cyan — drones
const SKY  = "#38bdf8";
const EME  = "#34d399";
const AMB  = "#F59E0B";
const ROSE = "#fb7185";

// ── Invention data ────────────────────────────────────────────────────────────
interface Inv {
  gp: string; code: string; title: string;
  gap: string; chain: string; std: string;
  icon: React.ReactNode;
}

const INVENTIONS: Inv[] = [
  {
    gp: "GP-#1203", code: "DACML-CR", title: "Drone Mesh Link Sovereignty Receipt",
    gap: "Drone mesh communications are logged as packet events but never cryptographically chained as a bilateral sovereignty receipt — unauthorised link establishment and post-mission tampering are undetectable without access to proprietary telemetry systems.",
    chain: "Per-link sovereignty seal (HMAC epoch-chained). Bilateral confirmation required: both nodes must issue DACML-CR within one epoch or LINK-UNAUTH-CR suspends data relay. Cross-reference to FAM-DRG (mesh link feeds drone governance root).",
    std: "DoD MIL-STD-188-181 JTIDS · STANAG 5516 Link 16 · NATO AJP-3.3 · FAA Part 107 BVLOS · NSA CNSA 2.0 · EO 14110",
    icon: <Wifi className="w-4 h-4" />,
  },
  {
    gp: "GP-#1204", code: "DACHS-CR", title: "Drone Handshake Chain Receipt",
    gap: "Drone-to-drone handshakes are not receipted as epoch-chained sovereignty events — replay attacks during mission handover are undetectable and stale handshake data can persist in audit logs without triggering a fault.",
    chain: "Epoch-chained handshake receipt with prevDachsTag replay detection. Any node whose DACHS-CR is older than one epoch issues HANDSHAKE-STALE-CR and forces re-handshake before data relay resumes. DACML-CR cross-reference (handshake anchors the mesh link receipt).",
    std: "STANAG 4586 UCS ICD · MIL-STD-1553B · FAA Part 107 · NSA CNSA 2.0 · NIST SP 800-193 · EO 14110",
    icon: <Activity className="w-4 h-4" />,
  },
  {
    gp: "GP-#1205", code: "DACRF-CR", title: "Drone RF Band Attestation Receipt",
    gap: "A drone's RF band assignment is programmed but never cryptographically receipted at the communications layer — band-hopping without sovereignty receipts creates undetectable spectrum violations for FCC and ITU regulatory compliance.",
    chain: "Per-epoch RF band seal. Band-hop events require a new DACRF-CR within 200 ms or BAND-UNAUTH-CR is issued and transmit authority suspended. DACSS-CR cross-reference (RF band attestation feeds into fleet spectrum sovereignty).",
    std: "FCC Parts 15/97/107 · ITU Radio Regulations Art. 4 · ETSI EN 303 213 · NATO AJP-3.3 (EW) · NSA CNSA 2.0 · EO 14110",
    icon: <Radio className="w-4 h-4" />,
  },
  {
    gp: "GP-#1206", code: "DACRH-CR", title: "Drone Relay Handoff Chain Receipt",
    gap: "Relay handoffs between drone nodes are not bilaterally receipted — a relay that begins retransmitting without co-sign creates an unverifiable chain of custody for command data in multi-hop autonomous networks during post-mission audit.",
    chain: "Bilateral relay handoff co-seal from both outgoing and incoming relay nodes. Latency bound attestation (handoff_latency_ms) with prevDacrhTag. Single-side receipt issues RELAY-UNAUTH-CR. DRSW-CR cross-reference (relay fault feeds swarm drift).",
    std: "DoD AUSA-UAS Relay Comms spec · STANAG 5516 · MIL-STD-188-181 · FAA BVLOS ARC · NSA CNSA 2.0 · EO 14110",
    icon: <Zap className="w-4 h-4" />,
  },
  {
    gp: "GP-#1207", code: "DACJR-CR", title: "Drone Jamming Response Chain Receipt",
    gap: "Drone jamming responses (freq-hop, power adjustment, silence) are executed autonomously with no cryptographic evidence of the event sequence — post-mission analysis cannot distinguish a legitimate countermeasure from an unauthorised frequency change.",
    chain: "Per-event jamming response seal with freq-hop sequence hash. 500 ms receipt window requirement — missed window issues JAMMER-UNRESOLVED-CR. DACRF-CR cross-reference (jammer event anchored to band attestation receipt).",
    std: "NATO AJP-3.3 (EW) · MIL-HDBK-1195 · FCC Part 97 · ETSI EN 303 213 · NSA CNSA 2.0 · EO 14110",
    icon: <AlertTriangle className="w-4 h-4" />,
  },
  {
    gp: "GP-#1208", code: "DACSS-CR", title: "Drone Spectrum Sovereignty Receipt",
    gap: "A drone fleet's aggregate spectrum utilisation is monitored by operators but not governed by a cryptographic sovereignty chain — unauthorised spectrum use cannot be proved or disproved for FCC/ITU regulatory compliance without access to proprietary telemetry.",
    chain: "Fleet-level spectrum sovereignty sealed per epoch (fleet_id_hash, spectrum_allocation_hash, actual_usage_hash, compliance_delta). Non-compliance delta beyond threshold issues SPECTRUM-BREACH-CR and freezes transmit authorisation. Machine-readable FCC/ITU compliance evidence chain.",
    std: "ITU Radio Regulations · FCC Parts 15/97/107 · ETSI EN 303 213 · NATO AJP-3.3 (EW) · NSA CNSA 2.0 · EO 14110",
    icon: <Shield className="w-4 h-4" />,
  },
  {
    gp: "GP-#1209", code: "DACAC-CR", title: "Air-to-Command Comms Chain Receipt",
    gap: "The uplink (command → drone) and downlink (drone → GCS/C2) are logged as packet events but never cryptographically chained as a bilateral session receipt — command substitution and replay during handover are undetectable in post-mission audit.",
    chain: "Per-packet epoch bilateral seal (cmd_authority_id_hash, drone_id_hash, uplink_packet_hash, downlink_ack_hash, session_epoch, latency_ms). CMD-UNAUTH-CR on action without current DACAC-CR; autonomous action quarantined in DRGR-CR. Latency SLA attestation.",
    std: "DoD AUSA-UAS Command Link spec · STANAG 4586 UCS ICD · MIL-STD-1553B · FAA Part 107 BVLOS · NSA CNSA 2.0 · EO 14110",
    icon: <Navigation className="w-4 h-4" />,
  },
  {
    gp: "GP-#1210", code: "DACSD-CR", title: "Drone Autonomous Comms Sovereignty Declaration",
    gap: "No single artifact aggregates all drone communications chain receipts into a machine-verifiable sovereignty declaration readable by FAA, DoD CIO, and FCC auditors without proprietary system access.",
    chain: "7 FAM-DAC roots → Merkle root · dual ML-DSA-65 co-sig (fleet_authority + GP_platform) · prevDacsdTag for multi-year continuity. DRGR-CR cross-reference (comms sovereignty feeds drone governance root). Machine-readable by FAA, DoD CIO, FCC, NATO STANAG compliance authorities.",
    std: "STANAG 4586 · FAA Part 107 / BVLOS ARC · DoD UAS OV-1 · FCC · NSA CNSA 2.0 · NIST SP 800-193 · EU AI Act Art. 9 · EO 14110",
    icon: <ShieldCheck className="w-4 h-4" />,
  },
];

// ── Chain flow ────────────────────────────────────────────────────────────────
function ChainFlow() {
  const steps = ["DACML-CR","DACHS-CR","DACRF-CR","DACRH-CR","DACJR-CR","DACSS-CR","DACAC-CR","DACSD-CR"];
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
      {steps.map((s, i) => (
        <div key={s} className="flex items-center gap-1.5">
          <span className="font-bold px-2 py-0.5 rounded text-cyan-300"
            style={{ background: `${CYN}15`, border: `1px solid ${CYN}30` }}>{s}</span>
          {i < steps.length - 1 && <span style={{ color: `${CYN}50` }}>→</span>}
        </div>
      ))}
    </div>
  );
}

// ── Invention accordion ───────────────────────────────────────────────────────
function InvCard({ inv }: { inv: Inv }) {
  const [open, setOpen] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-border/60 bg-card/60 cursor-pointer hover:border-cyan-500/30 hover:bg-card transition-all"
      onClick={() => setOpen(o => !o)}
    >
      <div className="flex items-center justify-between px-4 py-3 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-1.5 rounded-lg shrink-0 bg-cyan-500/10 text-cyan-400">{inv.icon}</div>
          <span className="font-mono text-[10px] text-cyan-400 shrink-0 font-bold">{inv.gp}</span>
          <span className="font-mono text-[11px] text-slate-300 shrink-0 font-bold">{inv.code}</span>
          <span className="text-xs text-slate-400 truncate">{inv.title}</span>
        </div>
        {open
          ? <ChevronUp className="w-3.5 h-3.5 shrink-0 text-cyan-400" />
          : <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-600" />}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="body"
            initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-cyan-500/12"
          >
            <div className="px-4 pb-4 pt-3 space-y-2.5">
              <div className="text-xs text-slate-400 leading-relaxed">
                <span className="text-slate-300 font-semibold">Gap: </span>{inv.gap}
              </div>
              <div className="text-xs leading-relaxed" style={{ color: `${CYN}cc` }}>
                <span className="font-semibold">Chain: </span>{inv.chain}
              </div>
              <div className="font-mono text-[9px] text-slate-600 pt-1">{inv.std}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function FamDac() {
  return (
    <div className="min-h-screen bg-background pb-24">

      {/* ── Hero ── */}
      <div className="relative overflow-hidden border-b border-border/40 bg-card/40">
        <div className="absolute inset-0 pointer-events-none"
          style={{ background:
            "radial-gradient(900px 500px at 5% -10%, rgba(34,211,238,0.07), transparent 65%)," +
            "radial-gradient(700px 400px at 95% 110%, rgba(56,189,248,0.04), transparent 65%)" }} />
        <div className="relative max-w-5xl mx-auto px-6 py-12">
          <div className="flex items-center gap-2 mb-4">
            <Radio className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-mono uppercase tracking-widest text-cyan-400">
              FAM-DAC · GP-#1203–#1210 · Drone Autonomous Communications Chain
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-display font-bold text-white mb-4 leading-tight">
            Every Drone Comms Event —{" "}
            <span style={{ color: CYN }}>Receipted</span>
          </h1>
          <p className="text-lg text-slate-300 leading-relaxed max-w-2xl mb-6">
            8 inventions covering the full autonomous drone communications stack.
            Mesh links, handshakes, RF bands, relay handoffs, jamming responses,
            spectrum governance, air-to-command sessions, and a fleet sovereignty
            declaration — all epoch-chained, bilaterally signed, and machine-readable
            by FAA, DoD CIO, FCC, and NATO compliance authorities.
          </p>
          <div className="flex flex-wrap gap-2.5 mb-6">
            {[
              { label: "GP-#1203–#1210 · FAM-DAC", color: "bg-cyan-500/10 border-cyan-500/30 text-cyan-300" },
              { label: "8 inventions · stage: preparing", color: "bg-slate-800/80 border-slate-700 text-slate-400" },
              { label: "FAA · DoD · STANAG 4586 · FCC · ITU", color: "bg-sky-500/10 border-sky-500/30 text-sky-300" },
              { label: "ML-DSA-65 dual co-sig · NSA CNSA 2.0", color: "bg-emerald-500/10 border-emerald-500/30 text-emerald-300" },
            ].map(b => (
              <span key={b.label} className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${b.color}`}>
                {b.label}
              </span>
            ))}
          </div>
          <ChainFlow />
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-10 space-y-12">

        {/* ── Gap ── */}
        <section className="rounded-2xl border p-7" style={{ borderColor: `${CYN}25`, background: `${CYN}04` }}>
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-4">
            The gap FAM-DAC closes
          </div>
          <div className="grid sm:grid-cols-2 gap-6">
            {[
              { icon: <Wifi className="w-4 h-4" />, color: CYN,
                title: "Links unreceipted",
                body: "Every drone comms event today — mesh link, handshake, band-hop — is logged as a packet event but never chained as a bilateral sovereignty receipt. Post-mission tampering and replay are undetectable without proprietary telemetry access." },
              { icon: <AlertTriangle className="w-4 h-4" />, color: AMB,
                title: "Jamming response unverifiable",
                body: "Autonomous jamming countermeasures (freq-hop, power change, silence) are executed without cryptographic evidence of the decision sequence. DACJR-CR receipts every response event within a 500ms window with a freq-hop sequence hash." },
              { icon: <Shield className="w-4 h-4" />, color: EME,
                title: "Spectrum compliance unprovable",
                body: "A fleet's aggregate spectrum utilisation is monitored but not governed by a sovereign receipt chain. DACSS-CR provides machine-readable FCC/ITU compliance evidence without proprietary telemetry access." },
              { icon: <Navigation className="w-4 h-4" />, color: ROSE,
                title: "Command chain unverifiable",
                body: "Air-to-command uplink and downlink are logged as packets, not bilateral sovereignty events. Command substitution and replay during handover are undetectable. DACAC-CR bilateral seal with CMD-UNAUTH-CR closes this." },
            ].map(g => (
              <div key={g.title} className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2" style={{ color: g.color }}>
                  {g.icon}
                  <span className="font-semibold text-sm">{g.title}</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{g.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── 8 Inventions ── */}
        <section>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-display font-semibold text-white">8 Inventions</h2>
            <span className="text-xs font-mono text-slate-500">GP-#1203–#1210</span>
          </div>
          <div className="space-y-2.5">
            {INVENTIONS.map(inv => <InvCard key={inv.gp} inv={inv} />)}
          </div>
        </section>

        {/* ── How it works ── */}
        <section className="rounded-2xl border border-border/60 bg-card/40 p-7">
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-6">
            How the chain executes · one fleet comms epoch
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { n: "01", icon: <Wifi className="w-4 h-4" />, color: CYN,
                title: "Link established",
                body: "DACML-CR bilateral seal — both nodes must issue or LINK-UNAUTH-CR suspends relay. DACHS-CR handshake chained with prevDachsTag; stale handshake = forced re-handshake." },
              { n: "02", icon: <Radio className="w-4 h-4" />, color: SKY,
                title: "Spectrum governed",
                body: "DACRF-CR seals RF band per epoch with 200ms band-hop receipt window. DACSS-CR aggregates fleet spectrum utilisation — SPECTRUM-BREACH-CR on violation." },
              { n: "03", icon: <Navigation className="w-4 h-4" />, color: EME,
                title: "Command chained",
                body: "DACAC-CR bilateral A2C seal per packet epoch. DACRH-CR bilateral relay handoff co-seal. DACJR-CR receipts jamming response within 500ms. CMD-UNAUTH-CR quarantines unreceipted actions." },
              { n: "04", icon: <ShieldCheck className="w-4 h-4" />, color: AMB,
                title: "Fleet declared",
                body: "DACSD-CR aggregates 7 chain roots into Merkle root with dual ML-DSA-65 co-sig. DRGR-CR cross-reference binds comms sovereignty into drone governance root. Machine-readable by FAA, DoD, FCC, NATO." },
            ].map(s => (
              <div key={s.n} className="flex flex-col gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded"
                    style={{ color: s.color, background: `${s.color}15`, border: `1px solid ${s.color}30` }}>
                    {s.n}
                  </div>
                  <div style={{ color: s.color }}>{s.icon}</div>
                  <span className="text-sm font-semibold text-white">{s.title}</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{s.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Standards ── */}
        <section className="rounded-xl border border-border/50 bg-card/30 p-5">
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-600 mb-4">
            Regulatory & standards alignment
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              { framework: "FAA / DoD UAS", pillars: "Part 107 BVLOS ARC · AUSA-UAS Command Link · UAS OV-1",
                color: CYN, note: "DACAC-CR bilateral A2C seal + DACSD-CR fleet sovereignty declaration are machine-readable by FAA Part 107 / BVLOS and DoD CIO audit frameworks" },
              { framework: "NATO / STANAG", pillars: "STANAG 4586 UCS ICD · STANAG 5516 Link 16 · AJP-3.3",
                color: SKY, note: "DACML-CR mesh link sovereignty + DACHS-CR handshake chain satisfy STANAG 4586 UCS interoperability and NATO coalition UAS comms requirements" },
              { framework: "FCC / ITU Spectrum", pillars: "FCC Parts 15/97/107 · ITU Radio Regulations · ETSI EN 303 213",
                color: EME, note: "DACRF-CR RF band attestation + DACSS-CR fleet spectrum sovereignty provide machine-readable FCC/ITU regulatory compliance evidence without proprietary system access" },
              { framework: "NSA CNSA 2.0 / EO 14110", pillars: "ML-DSA-65 · NIST SP 800-193 · EO 14110 § 4",
                color: AMB, note: "DACSD-CR dual ML-DSA-65 co-sig satisfies NSA CNSA 2.0 post-quantum requirements; DACAC-CR bilateral session seal satisfies EO 14110 autonomous action traceability" },
            ].map(f => (
              <div key={f.framework} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2" style={{ color: f.color }}>
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-sm font-semibold text-white">{f.framework}</span>
                </div>
                <p className="text-[11px] font-mono text-slate-500">{f.pillars}</p>
                <p className="text-xs text-slate-400 leading-relaxed">{f.note}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Cross-links ── */}
        <section className="flex flex-wrap gap-4">
          <Link href="/drone-command">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-cyan-500/30 bg-cyan-500/8 text-cyan-300 text-sm font-semibold hover:bg-cyan-500/15 transition-colors cursor-pointer">
              <Navigation className="w-4 h-4" />Drone Command Hub<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <Link href="/ai-governer">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-sky-500/30 bg-sky-500/8 text-sky-300 text-sm font-semibold hover:bg-sky-500/15 transition-colors cursor-pointer">
              <Cpu className="w-4 h-4" />AI Governer · Nuclear D&D<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <Link href="/gov-agent-chain">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-violet-500/30 bg-violet-500/8 text-violet-300 text-sm font-semibold hover:bg-violet-500/15 transition-colors cursor-pointer">
              <Network className="w-4 h-4" />Gov^rnd Agent Chain<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <a href="/guardianposse-grid/comms-chain" target="_blank">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/8 text-emerald-300 text-sm font-semibold hover:bg-emerald-500/15 transition-colors cursor-pointer">
              <Radio className="w-4 h-4" />Comms Chain Hub<ArrowUpRight className="w-3.5 h-3.5" />
            </div>
          </a>
        </section>

        {/* ── Receipt strip ── */}
        <section className="rounded-xl px-6 py-4" style={{ border: `1px solid ${CYN}20`, background: `${CYN}04` }}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="font-mono text-[10px] text-slate-500">
              FAM-DAC · Drone Autonomous Communications Chain · GP-#1203–#1210 · 8 inventions · stage: preparing · submitted 2026-07-25
            </div>
            <div className="flex flex-wrap gap-2">
              {["DACML-CR","DACHS-CR","DACRF-CR","DACRH-CR","DACJR-CR","DACSS-CR","DACAC-CR","DACSD-CR"].map(c => (
                <span key={c} className="font-mono text-[9px] px-1.5 py-0.5 rounded text-cyan-400"
                  style={{ background: `${CYN}10`, border: `1px solid ${CYN}25` }}>{c}</span>
              ))}
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
