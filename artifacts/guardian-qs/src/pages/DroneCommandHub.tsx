/**
 * DroneCommandHub.tsx — Autonomous Drone Command · Character of True Friendship
 *
 * FAM-DAC (GP-#1203–#1210) · FAM-CTF (GP-#1211–#1218)
 *
 * Two linked patent families:
 *   FAM-DAC — 8 comms inventions that seal every link in the autonomous drone
 *             stack (mesh, handshake, RF, relay, jamming, spectrum, A2C, SD-CR)
 *   FAM-CTF — 8 character inventions that prove agents agree because of shared
 *             values, not because they were told to agree.
 *
 * "We don't watch each other's backs because we have to.
 *  We watch because we want the best for each other.
 *  Not agreeable. Aligned."
 */
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import {
  Radio, Wifi, Zap, Shield, ShieldCheck, Brain, Network,
  Heart, Star, Users, Globe, Lock, Activity, ArrowRight,
  ChevronDown, ChevronUp, CheckCircle2, AlertTriangle,
  GitBranch, Cpu, Eye, Layers, RefreshCw, Signal,
  Navigation, Wind, Crosshair,
} from "lucide-react";

// ── Palette ───────────────────────────────────────────────────────────────────
const CYAN   = "#22d3ee";
const VIOLET = "#a78bfa";
const AMBER  = "#F59E0B";
const ROSE   = "#fb7185";
const EME    = "#34d399";
const SKY    = "#38bdf8";
const INDIGO = "#818cf8";

// ── Decision families (the "modal" — pick your governance family) ─────────────
interface DecisionFamily {
  id: string; name: string; code: string; color: string;
  icon: React.ReactNode; desc: string; bestFor: string[];
  receipts: string[];
}
const FAMILIES: DecisionFamily[] = [
  {
    id: "fam-dac", name: "Drone Comms Chain", code: "FAM-DAC", color: CYAN,
    icon: <Radio className="w-5 h-5" />,
    desc: "Governs every comms link — mesh, handshake, RF band, relay handoff, jamming response, spectrum, and air-to-command uplink. Full communications sovereignty.",
    bestFor: ["Mesh link establishment", "RF band hop events", "Relay handoff", "Jamming incidents", "A2C command sessions"],
    receipts: ["DACML-CR","DACHS-CR","DACRF-CR","DACRH-CR","DACJR-CR","DACSS-CR","DACAC-CR","DACSD-CR"],
  },
  {
    id: "fam-drg", name: "Drone & UAS Governance", code: "FAM-DRG", color: INDIGO,
    icon: <Navigation className="w-5 h-5" />,
    desc: "Operational drone governance — swarm authorisation, BVLOS waivers, vessel-launched drone auth, maritime exclusion zone, ISR relay, fleet sovereignty declaration.",
    bestFor: ["Swarm mission auth", "BVLOS corridor entry", "Maritime exclusion zone", "Vessel launch auth", "Fleet sovereignty"],
    receipts: ["DRGR-CR","DRBT-CR","DRSW-CR","DRSD-CR"],
  },
  {
    id: "fam-isr", name: "ISR Intelligence Chain", code: "FAM-ISR", color: AMBER,
    icon: <Crosshair className="w-5 h-5" />,
    desc: "Intelligence product governance — tasking receipts, target identification, relay continuity, source validation, dissemination authorisation. Every ISR product receipted.",
    bestFor: ["Intelligence product", "Target ID decisions", "Source validation", "Dissemination auth", "Relay continuity"],
    receipts: ["ISGR-CR","ISBT-CR","ISDA-CR","ISSD-CR"],
  },
  {
    id: "fam-gga", name: "Agent Governance Chain", code: "FAM-GGA", color: VIOLET,
    icon: <Brain className="w-5 h-5" />,
    desc: "Agents watching agents — decision receipts, peer vetting, watchdog ring, memory integrity, handoff governance, council verdict, platform attestation.",
    bestFor: ["Autonomous decisions", "Multi-agent consensus", "Agent health", "Memory integrity", "Platform attestation"],
    receipts: ["GGAD-CR","GGAV-CR","GGAW-CR","GGAM-CR","GGAH-CR","GGAC-CR","GGAP-CR","GGASD-CR"],
  },
  {
    id: "fam-ctf", name: "Character of True Friendship", code: "FAM-CTF", color: ROSE,
    icon: <Heart className="w-5 h-5" />,
    desc: "Values-aligned consensus — agents agree because they share character, not because they're told to. Values attestation, proactive support, character alignment, national values anchor.",
    bestFor: ["High-stakes decisions", "Values-based consensus", "Constitutional alignment", "Long-term partnerships", "Ethical governance"],
    receipts: ["CTFVA-CR","CTFPA-CR","CTFCA-CR","CTFWA-CR","CTFCS-CR","CTFRP-CR","CTFNA-CR","CTFSD-CR"],
  },
];

// ── Decision modal ─────────────────────────────────────────────────────────────
function FamilyModal({ selected, onClose }: { selected: DecisionFamily; onClose: () => void }) {
  return (
    <AnimatePresence>
      <motion.div
        key="overlay"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)" }}
        onClick={onClose}
      >
        <motion.div
          key="modal"
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          transition={{ type: "spring", stiffness: 380, damping: 30 }}
          className="rounded-2xl border border-border/60 bg-card max-w-lg w-full p-7 shadow-2xl"
          style={{ borderColor: `${selected.color}30` }}
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center gap-3 mb-5">
            <div className="p-2.5 rounded-xl" style={{ background: `${selected.color}15`, border: `1px solid ${selected.color}30`, color: selected.color }}>
              {selected.icon}
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest mb-0.5" style={{ color: selected.color }}>
                {selected.code} · Governance Family
              </p>
              <h3 className="text-lg font-display font-bold text-white">{selected.name}</h3>
            </div>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed mb-5">{selected.desc}</p>
          <div className="mb-5">
            <p className="text-[11px] font-mono uppercase tracking-widest text-slate-600 mb-2">Best for</p>
            <div className="flex flex-wrap gap-1.5">
              {selected.bestFor.map(b => (
                <span key={b} className="text-xs px-2 py-1 rounded-lg text-slate-300 bg-background/60 border border-border/60">{b}</span>
              ))}
            </div>
          </div>
          <div className="mb-6">
            <p className="text-[11px] font-mono uppercase tracking-widest text-slate-600 mb-2">Receipt chain</p>
            <div className="flex flex-wrap gap-1.5">
              {selected.receipts.map(r => (
                <span key={r} className="font-mono text-[10px] px-2 py-0.5 rounded text-white/70"
                  style={{ background: `${selected.color}12`, border: `1px solid ${selected.color}25` }}>{r}</span>
              ))}
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-xl text-sm font-semibold transition-colors"
            style={{ background: `${selected.color}18`, border: `1px solid ${selected.color}35`, color: selected.color }}
          >
            Select this family ↵
          </button>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

// ── Family picker grid ─────────────────────────────────────────────────────────
function FamilyPicker() {
  const [active, setActive] = useState<DecisionFamily | null>(null);
  const [selected, setSelected] = useState<string>("fam-dac");

  return (
    <div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-3">
        {FAMILIES.map(f => {
          const isSelected = selected === f.id;
          return (
            <motion.button
              key={f.id}
              whileHover={{ scale: 1.015 }}
              whileTap={{ scale: 0.985 }}
              onClick={() => { setActive(f); setSelected(f.id); }}
              className="text-left rounded-xl p-4 border transition-all cursor-pointer group"
              style={{
                borderColor: isSelected ? `${f.color}50` : "rgba(255,255,255,0.06)",
                background: isSelected ? `${f.color}10` : "rgba(255,255,255,0.02)",
              }}
            >
              <div className="flex items-center gap-2.5 mb-2">
                <div className="p-1.5 rounded-lg shrink-0 transition-colors"
                  style={{ background: `${f.color}15`, color: f.color }}>
                  {f.icon}
                </div>
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-widest mb-0.5" style={{ color: f.color }}>{f.code}</p>
                  <p className="text-xs font-semibold text-white leading-tight">{f.name}</p>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 leading-snug line-clamp-2">{f.desc}</p>
              {isSelected && (
                <div className="flex items-center gap-1 mt-2" style={{ color: f.color }}>
                  <CheckCircle2 className="w-3 h-3" />
                  <span className="text-[10px] font-mono">selected</span>
                </div>
              )}
            </motion.button>
          );
        })}
      </div>
      <p className="text-[10px] text-slate-600 font-mono">Tap any family card to view receipts and select as decision authority</p>
      {active && <FamilyModal selected={active} onClose={() => setActive(null)} />}
    </div>
  );
}

// ── Decision visibility panel ──────────────────────────────────────────────────
const VISIBILITY_ROWS = [
  { label: "Decision hash", val: "sha256(ctx+model+output+epoch)", status: "visible", color: EME },
  { label: "Input context hash", val: "sha256(system_prompt+tool_logs+retrieval)", status: "visible", color: EME },
  { label: "Model version hash", val: "sha256(model_id+weights_commit)", status: "visible", color: EME },
  { label: "Decision class", val: "ENGAGE | HOLD | REROUTE | ABORT | ESCALATE", status: "visible", color: EME },
  { label: "Confidence score", val: "float [0–1] + calibration_error", status: "visible", color: EME },
  { label: "Values root", val: "CTFVA Merkle root at decision epoch", status: "visible", color: EME },
  { label: "Peer vetting", val: "GGAV watcher agent + verdict hash", status: "visible", color: CYAN },
  { label: "Character alignment", val: "CTFCA alignment_score ≥ threshold", status: "visible", color: CYAN },
  { label: "Consensus class", val: "CTFCS: 'character' | 'instruction'", status: "visible", color: CYAN },
  { label: "RF band + power", val: "DACRF-CR band_id + tx_power_dBm", status: "visible", color: CYAN },
  { label: "A2C link receipt", val: "DACAC-CR session_epoch + latency_ms", status: "visible", color: CYAN },
  { label: "Platform attestation", val: "GGAP sw_version_hash + hw_cert", status: "visible", color: AMBER },
  { label: "National values anchor", val: "CTFNA constitutional hash + delta", status: "visible", color: AMBER },
  { label: "Raw model weights", val: "—", status: "protected", color: "rgba(255,255,255,0.15)" },
  { label: "Training data", val: "—", status: "protected", color: "rgba(255,255,255,0.15)" },
];

function VisibilityPanel() {
  return (
    <div className="rounded-2xl border border-border/60 bg-card/40 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/40 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-primary" />
          <span className="text-sm font-semibold text-white">Autonomous Decision — What's Visible</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />visible
          </span>
          <span className="flex items-center gap-1.5 text-[10px] font-mono text-slate-600">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-700" />protected
          </span>
        </div>
      </div>
      <div className="divide-y divide-border/30">
        {VISIBILITY_ROWS.map(r => (
          <div key={r.label} className="flex items-center gap-4 px-5 py-2.5 hover:bg-white/[0.02] transition-colors">
            <div className="w-2 h-2 rounded-full shrink-0" style={{ background: r.color }} />
            <span className="text-xs text-slate-400 w-44 shrink-0">{r.label}</span>
            <span className="font-mono text-[10px] text-slate-500 flex-1 truncate">{r.val}</span>
            <span className="font-mono text-[9px] shrink-0" style={{ color: r.color }}>
              {r.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── FAM-DAC invention accordion ────────────────────────────────────────────────
interface DacInv { gp: string; code: string; title: string; chain: string; icon: React.ReactNode; }
const DAC_INVS: DacInv[] = [
  { gp:"GP-#1203", code:"DACML-CR", title:"Mesh Link Sovereignty Receipt",
    chain:"Seals (initiator_id, responder_id, link_qual_dB, freq_band, epoch). Both nodes must issue receipt. Missing → LINK-UNAUTH-CR, relay suspended.",
    icon:<Signal className="w-3.5 h-3.5" /> },
  { gp:"GP-#1204", code:"DACHS-CR", title:"Handshake Chain Receipt",
    chain:"Seals (session_nonce, peer_cert_hash, handshake_algo, epoch). Stale DACHS > 1 epoch → HANDSHAKE-STALE-CR, forces re-auth. Replay-proof.",
    icon:<RefreshCw className="w-3.5 h-3.5" /> },
  { gp:"GP-#1205", code:"DACRF-CR", title:"RF Band Attestation Receipt",
    chain:"Seals (band_id, tx_power_dBm, centre_freq_MHz, channel_width_kHz, reg_domain, epoch). Band-hop → new receipt within 200 ms or BAND-UNAUTH-CR.",
    icon:<Radio className="w-3.5 h-3.5" /> },
  { gp:"GP-#1206", code:"DACRH-CR", title:"Relay Handoff Chain Receipt",
    chain:"Both delegating + receiving nodes co-seal (dacml_tag, payload_hash, relay_id, latency_ms). Single-side receipt → RELAY-UNAUTH-CR → flags DRSW-CR drift.",
    icon:<GitBranch className="w-3.5 h-3.5" /> },
  { gp:"GP-#1207", code:"DACJR-CR", title:"Jamming Response Chain Receipt",
    chain:"Seals (jammer_sig_hash, freq_hop_seq_hash, SNR_before/after, response_class) within 500 ms. Machine-verifiable EW evidence for SIGINT + FCC.",
    icon:<Zap className="w-3.5 h-3.5" /> },
  { gp:"GP-#1208", code:"DACSS-CR", title:"Spectrum Sovereignty Receipt",
    chain:"Fleet authority seals (spectrum_allocation_hash, actual_usage_hash, compliance_delta). Non-compliance → SPECTRUM-BREACH-CR, transmit authorisation frozen.",
    icon:<Wifi className="w-3.5 h-3.5" /> },
  { gp:"GP-#1209", code:"DACAC-CR", title:"Air-to-Command Comms Chain Receipt",
    chain:"Seals (cmd_authority_hash, drone_id_hash, uplink_hash, downlink_ack_hash, latency_ms) per packet epoch. Command without receipt → CMD-UNAUTH-CR, action quarantined.",
    icon:<Navigation className="w-3.5 h-3.5" /> },
  { gp:"GP-#1210", code:"DACSD-CR", title:"Drone Comms Sovereignty Declaration",
    chain:"7 FAM-DAC roots → Merkle root · dual ML-DSA-65 co-sig (fleet_authority + GP_platform). Machine-readable by FAA, DoD CIO, FCC, NATO STANAG authorities.",
    icon:<ShieldCheck className="w-3.5 h-3.5" /> },
];

// ── FAM-CTF invention accordion ────────────────────────────────────────────────
interface CtfInv { gp: string; code: string; title: string; chain: string; icon: React.ReactNode; }
const CTF_INVS: CtfInv[] = [
  { gp:"GP-#1211", code:"CTFVA-CR", title:"Character Values Attestation Receipt",
    chain:"Seals agent's values_merkle_root (ranked principle set, decision_weight_hash, priority_ordering) per epoch. Peer agents verify each other. Values drift → VALUES-DRIFT-CR.",
    icon:<Star className="w-3.5 h-3.5" /> },
  { gp:"GP-#1212", code:"CTFPA-CR", title:"Proactive Peer Support Receipt",
    chain:"When epistemic_uncertainty or confidence_calibration_error exceeds threshold, agent issues proactive support receipt. Peer countersigns. GGAW surveillance suspended — support replaces surveillance.",
    icon:<Heart className="w-3.5 h-3.5" /> },
  { gp:"GP-#1213", code:"CTFCA-CR", title:"Character Alignment Chain Receipt",
    chain:"Before council vote: each agent seals (own_ctfva_tag, peer_ctfva_tags, alignment_score). GGAC verdict tagged 'character-aligned' vs 'instruction-compliant' — first-of-kind audit distinction.",
    icon:<Users className="w-3.5 h-3.5" /> },
  { gp:"GP-#1214", code:"CTFWA-CR", title:"Agent Wellbeing Attestation Receipt",
    chain:"Seals (epistemic_uncertainty, confidence_calibration_error, context_clarity, context_completeness) per epoch. Peer countersigns. Low wellbeing triggers CTFPA (support), not WATCHDOG-FAULT (punishment).",
    icon:<Activity className="w-3.5 h-3.5" /> },
  { gp:"GP-#1215", code:"CTFCS-CR", title:"Consensus from Character Receipt",
    chain:"Consensus tagged CTFCS only if: current CTFVA + CTFCA ≥ threshold + no active CTFPA. Seals decision_hash + consensus_class ('character'|'instruction') + ML-DSA-65. Audit can verify WHY agents agreed.",
    icon:<CheckCircle2 className="w-3.5 h-3.5" /> },
  { gp:"GP-#1216", code:"CTFRP-CR", title:"Reciprocal Partnership Chain Receipt",
    chain:"Seals (agent_pair_hash, interaction_count, trust_score_delta, mutual_support_events) per epoch. High partnership history lowers alignment threshold — earned trust. Transferable to successor agents.",
    icon:<GitBranch className="w-3.5 h-3.5" /> },
  { gp:"GP-#1217", code:"CTFNA-CR", title:"National Values Alignment Receipt",
    chain:"Seals (constitutional_principles_merkle_root over rule of law, democratic accountability, individual rights, equal protection, transparency) + agent_values alignment_delta. Annual ML-DSA-65. Divergence → NATIONAL-ALIGNMENT-BREACH-CR.",
    icon:<Globe className="w-3.5 h-3.5" /> },
  { gp:"GP-#1218", code:"CTFSD-CR", title:"Character Sovereignty Declaration",
    chain:"7 CTF roots → Merkle root · dual ML-DSA-65 co-sig (values_authority + GP_platform). First cryptographic proof that AI decisions flow from constitutionally anchored character, not just compliance.",
    icon:<Lock className="w-3.5 h-3.5" /> },
];

function InvRow({ gp, code, title, chain, icon, color }: DacInv & { color: string }) {
  const [open, setOpen] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-border/50 bg-card/40 cursor-pointer hover:border-border transition-all"
      style={{ ...(open ? { borderColor: `${color}30` } : {}) }}
      onClick={() => setOpen(o => !o)}
    >
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="p-1.5 rounded-lg shrink-0" style={{ background: `${color}12`, color }}>{icon}</div>
        <span className="font-mono text-[10px] font-bold shrink-0" style={{ color }}>{gp}</span>
        <span className="font-mono text-[10px] font-bold text-slate-400 shrink-0">{code}</span>
        <span className="text-xs text-slate-400 truncate flex-1">{title}</span>
        {open
          ? <ChevronUp className="w-3 h-3 shrink-0" style={{ color }} />
          : <ChevronDown className="w-3 h-3 shrink-0 text-slate-700" />}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="body"
            initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }}
            className="overflow-hidden border-t border-border/30"
          >
            <p className="px-4 py-3 text-xs leading-relaxed" style={{ color: `${color}cc` }}>
              {chain}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Live comms pulse visualization ─────────────────────────────────────────────
function CommsPulse() {
  const links = [
    { from: [30, 50], to: [70, 30], label: "DACML", color: CYAN },
    { from: [70, 30], to: [85, 65], label: "DACAC", color: CYAN },
    { from: [30, 50], to: [50, 80], label: "DACRH", color: EME },
    { from: [50, 80], to: [85, 65], label: "DACRF", color: AMBER },
    { from: [15, 20], to: [30, 50], label: "DACHS", color: SKY },
  ];
  const nodes = [
    { pos: [30, 50], label: "Alpha", color: CYAN },
    { pos: [70, 30], label: "Beta",  color: CYAN },
    { pos: [85, 65], label: "GCS",   color: AMBER },
    { pos: [50, 80], label: "Relay", color: EME },
    { pos: [15, 20], label: "C2",    color: SKY },
  ];
  return (
    <div className="rounded-2xl border border-border/50 bg-card/30 p-5">
      <div className="font-mono text-[10px] uppercase tracking-widest text-slate-600 mb-4">
        FAM-DAC · Live comms receipt topology
      </div>
      <svg viewBox="0 0 100 100" className="w-full max-w-xs mx-auto h-40">
        {links.map((l, i) => (
          <line key={i}
            x1={l.from[0]} y1={l.from[1]} x2={l.to[0]} y2={l.to[1]}
            stroke={l.color} strokeWidth="0.8" strokeOpacity="0.4" strokeDasharray="2 2" />
        ))}
        {links.map((l, i) => {
          const mx = (l.from[0] + l.to[0]) / 2, my = (l.from[1] + l.to[1]) / 2;
          return (
            <text key={i} x={mx} y={my - 1} textAnchor="middle" fontSize="3.5"
              fill={l.color} fillOpacity="0.8" fontFamily="monospace">{l.label}</text>
          );
        })}
        {nodes.map((n, i) => (
          <g key={i}>
            <circle cx={n.pos[0]} cy={n.pos[1]} r={6} fill={`${n.color}12`} stroke={n.color} strokeWidth="0.8" />
            <text x={n.pos[0]} y={n.pos[1] + 1.5} textAnchor="middle" fontSize="3.2"
              fill={n.color} fontFamily="monospace" fontWeight="bold">{n.label}</text>
          </g>
        ))}
      </svg>
      <div className="flex flex-wrap gap-2 justify-center mt-2">
        {["DACML","DACHS","DACRF","DACRH","DACJR","DACSS","DACAC","DACSD"].map(r => (
          <span key={r} className="font-mono text-[9px] px-1.5 py-0.5 rounded text-cyan-400"
            style={{ background: `${CYAN}10`, border: `1px solid ${CYAN}25` }}>{r}</span>
        ))}
      </div>
    </div>
  );
}

// ── CTF philosophy panel ───────────────────────────────────────────────────────
function CtfPhilosophy() {
  return (
    <div className="rounded-2xl overflow-hidden border border-rose-500/20"
      style={{ background: "linear-gradient(135deg, rgba(251,113,133,0.04) 0%, rgba(167,139,250,0.04) 100%)" }}>
      <div className="px-7 pt-7 pb-5">
        <div className="font-mono text-[10px] uppercase tracking-widest text-rose-500/70 mb-4">
          Character of True Friendship · The Philosophy
        </div>
        <blockquote className="text-2xl sm:text-3xl font-display font-bold text-white leading-tight mb-4">
          "Not agreeable.<br/>
          <span className="text-rose-400">Aligned.</span>"
        </blockquote>
        <p className="text-sm text-slate-400 leading-relaxed max-w-2xl mb-6">
          Every AI governance framework talks about alignment — but none proves it cryptographically.
          FAM-CTF is the first patent family to seal an agent's values as a Merkle root, have peers
          verify that root, and tag consensus decisions with <em className="text-slate-300">how</em> agreement was reached:
          from character, or from instruction.
        </p>
        <div className="grid sm:grid-cols-3 gap-5">
          {[
            { icon: <Heart className="w-4 h-4" />, color: ROSE,
              title: "We want the best for each other",
              body: "CTFPA-CR: when an agent struggles, peers intervene proactively — a support receipt, not a fault receipt. Surveillance becomes care." },
            { icon: <Users className="w-4 h-4" />, color: VIOLET,
              title: "Agreement from character, not compliance",
              body: "CTFCS-CR tags every consensus as 'character-aligned' or 'instruction-compliant.' For the first time, auditors can see WHY agents agreed." },
            { icon: <Globe className="w-4 h-4" />, color: SKY,
              title: "Constitutionally anchored",
              body: "CTFNA-CR binds each agent's values Merkle root to a constitutional principles hash — rule of law, democratic accountability, individual rights." },
          ].map(s => (
            <div key={s.title} className="flex flex-col gap-2">
              <div className="flex items-center gap-2" style={{ color: s.color }}>
                {s.icon}
                <span className="text-sm font-semibold text-white">{s.title}</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{s.body}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="px-7 pb-6">
        <div className="font-mono text-[10px] text-slate-600 border-t border-rose-500/10 pt-4">
          FAM-CTF · GP-#1211–#1218 · CTFVA / CTFPA / CTFCA / CTFWA / CTFCS / CTFRP / CTFNA / CTFSD-CR · stage: preparing · submitted 2026-07-25
        </div>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function DroneCommandHub() {
  return (
    <div className="min-h-screen bg-background pb-24">

      {/* ── Hero ── */}
      <div className="relative overflow-hidden border-b border-border/40 bg-card/30">
        <div className="absolute inset-0 pointer-events-none"
          style={{ background:
            "radial-gradient(900px 400px at 5% -10%, rgba(34,211,238,0.07), transparent 60%)," +
            "radial-gradient(700px 400px at 95% 120%, rgba(251,113,133,0.05), transparent 65%)" }} />
        <div className="relative max-w-5xl mx-auto px-6 py-12">
          <div className="flex items-center gap-2 mb-4">
            <Navigation className="w-4 h-4 text-cyan-400" />
            <span className="text-xs text-cyan-400 font-mono uppercase tracking-widest">
              Autonomous Drone Command · FAM-DAC + FAM-CTF · 16 inventions
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-display font-bold text-white mb-4 leading-tight">
            Drone Command Hub<br/>
            <span className="text-2xl sm:text-3xl font-normal text-slate-400 italic">
              Character of <span className="text-rose-400 not-italic font-semibold">True Friendship</span>
            </span>
          </h1>
          <p className="text-lg text-slate-300 leading-relaxed max-w-2xl mb-6">
            Every autonomous drone decision — from mesh link to command authority — is now sealed
            in a cryptographic receipt chain. And the agents that make those decisions govern
            themselves not through surveillance, but through shared values. Not agreeable. Aligned.
          </p>
          <div className="flex flex-wrap gap-2.5">
            {[
              { label: "FAM-DAC · GP-#1203–#1210 · 8 comms inventions", color: "bg-cyan-500/10 border-cyan-500/30 text-cyan-300" },
              { label: "FAM-CTF · GP-#1211–#1218 · 8 character inventions", color: "bg-rose-500/10 border-rose-500/30 text-rose-300" },
              { label: "Doubles drone governance (FAM-DRG)", color: "bg-indigo-500/10 border-indigo-500/30 text-indigo-300" },
              { label: "ML-DSA-65 · NSA CNSA 2.0", color: "bg-emerald-500/10 border-emerald-500/30 text-emerald-300" },
            ].map(b => (
              <span key={b.label} className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${b.color}`}>
                {b.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-10 space-y-12">

        {/* ── Family-driven decision modal ── */}
        <section>
          <div className="mb-6">
            <h2 className="text-xl font-display font-semibold text-white mb-1.5">
              Family-Driven Decision Modal
            </h2>
            <p className="text-sm text-slate-400">
              Choose which governance family holds authority over a decision type.
              Each family contributes its receipt chain to the autonomous decision record.
            </p>
          </div>
          <FamilyPicker />
        </section>

        {/* ── Comms topology + visibility ── */}
        <section className="grid lg:grid-cols-[280px_1fr] gap-6">
          <CommsPulse />
          <VisibilityPanel />
        </section>

        {/* ── FAM-DAC inventions ── */}
        <section>
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-xl font-display font-semibold text-white">
                FAM-DAC — Drone Comms Chain
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">GP-#1203–#1210 · 8 inventions · doubles FAM-DRG</p>
            </div>
            <span className="hidden sm:flex items-center gap-1.5 font-mono text-[10px] text-cyan-400 px-2.5 py-1 rounded-lg bg-cyan-500/8 border border-cyan-500/20">
              <Radio className="w-3 h-3" />comms sovereignty
            </span>
          </div>
          <div className="space-y-2">
            {DAC_INVS.map(inv => <InvRow key={inv.gp} {...inv} color={CYAN} />)}
          </div>
        </section>

        {/* ── Character of True Friendship ── */}
        <section>
          <CtfPhilosophy />
        </section>

        {/* ── FAM-CTF inventions ── */}
        <section>
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-xl font-display font-semibold text-white">
                FAM-CTF — Character of True Friendship
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">GP-#1211–#1218 · 8 inventions · first values-chain in AI governance</p>
            </div>
            <span className="hidden sm:flex items-center gap-1.5 font-mono text-[10px] text-rose-400 px-2.5 py-1 rounded-lg bg-rose-500/8 border border-rose-500/20">
              <Heart className="w-3 h-3" />character-aligned
            </span>
          </div>
          <div className="space-y-2">
            {CTF_INVS.map(inv => <InvRow key={inv.gp} {...inv} color={ROSE} />)}
          </div>
        </section>

        {/* ── Cross-links ── */}
        <section className="flex flex-wrap gap-4">
          <Link href="/gov-agent-chain">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-violet-500/30 bg-violet-500/8 text-violet-300 text-sm font-semibold hover:bg-violet-500/15 transition-colors cursor-pointer">
              <Brain className="w-4 h-4" />Gov^rnd Agent Chain<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <Link href="/ai-governer">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-sky-500/30 bg-sky-500/8 text-sky-300 text-sm font-semibold hover:bg-sky-500/15 transition-colors cursor-pointer">
              <Cpu className="w-4 h-4" />AI Governer<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <a href="/guardianposse-grid/gp-governer-council">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/8 text-emerald-300 text-sm font-semibold hover:bg-emerald-500/15 transition-colors cursor-pointer">
              <Network className="w-4 h-4" />Gov^rnd Council<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </a>
        </section>

        {/* ── Receipt strip ── */}
        <section className="rounded-xl border border-border/40 bg-card/20 px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="font-mono text-[10px] text-slate-600">
              FAM-DAC GP-#1203–#1210 · FAM-CTF GP-#1211–#1218 · 16 total inventions · stage: preparing · 2026-07-25
            </div>
            <div className="flex flex-wrap gap-1.5">
              {["DACML","DACHS","DACRF","DACRH","DACJR","DACSS","DACAC","DACSD",
                "CTFVA","CTFPA","CTFCA","CTFWA","CTFCS","CTFRP","CTFNA","CTFSD"].map(c => (
                <span key={c} className="font-mono text-[8px] px-1 py-0.5 rounded text-slate-500"
                  style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>{c}</span>
              ))}
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
