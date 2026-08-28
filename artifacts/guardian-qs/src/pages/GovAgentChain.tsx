/**
 * GovAgentChain.tsx — Gov^rnd Agent Governance Attestation Chain
 *
 * FAM-GGA · GP-#1195–#1202 · submitted 2026-07-25
 *
 * Eight inventions that create the first cryptographic receipt chain in
 * which AI agents audit each other's decisions, memory, and handoffs —
 * and the platform itself participates in the governance chain.
 *
 * GGAD · GGAV · GGAW · GGAM · GGAH · GGAC · GGAP · GGASD-CR
 */
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import {
  Brain, Shield, ShieldCheck, Eye, GitBranch, Cpu,
  Lock, Activity, RefreshCw, ArrowRight, ArrowUpRight,
  ChevronDown, ChevronUp, Layers, Network, AlertTriangle,
  CheckCircle2, GitMerge, Radio, Zap, Heart,
} from "lucide-react";

// ── Palette ───────────────────────────────────────────────────────────────────
const V   = "#a78bfa"; // violet primary
const V2  = "#7c3aed"; // violet deep
const SKY = "#38bdf8";
const EME = "#34d399";
const AMB = "#F59E0B";
const CORAL = "#f87171";
const ROSE  = "#fb7185";

// ── Invention data ────────────────────────────────────────────────────────────
interface Inv {
  gp: string; code: string; title: string;
  gap: string; chain: string; std: string; icon: React.ReactNode;
}

const INVENTIONS: Inv[] = [
  {
    gp: "GP-#1195", code: "GGAD", title: "Gov^rnd Agent Decision Chain",
    gap: "AI agent decisions are produced and consumed with no cryptographic receipt — retroactive repudiation is trivially possible.",
    chain: "Seals each agent_decision (input_ctx_hash, model_ver_hash, decision_class, confidence, epoch) with HMAC + prevGgadTag before any downstream agent or human may act on it.",
    std: "NIST AI RMF GOVERN 1.2 · EU AI Act Article 9 · ISO/IEC 42001 · NIST SP 600-1 · EO 14110",
    icon: <Brain className="w-4 h-4" />,
  },
  {
    gp: "GP-#1196", code: "GGAV", title: "Gov^rnd Agent Vetting Receipt",
    gap: "No existing AI governance system requires a second agent to cryptographically attest to another agent's decision before it becomes authoritative.",
    chain: "A watcher_agent seals (ggad_tag, assessment_verdict, watcher_id_hash) with HMAC + prevGgavTag. Any GGAD receipt without a GGAV generates UNVETTED-CR and suspends downstream action.",
    std: "NIST AI RMF MEASURE 2.5 · EU AI Act Article 9 · ISO/IEC 42001 · NIST SP 600-1 · EO 14110",
    icon: <Eye className="w-4 h-4" />,
  },
  {
    gp: "GP-#1197", code: "GGAW", title: "Gov^rnd Agent Watchdog Chain",
    gap: "AI agent health monitoring produces logs but no cryptographic chain — a watchdog failure is indistinguishable from a silently degraded agent.",
    chain: "A watchdog_agent seals (monitored_agent_id, liveness_ok, output_distribution_ok, drift_score) per epoch. Watchdogs monitor each other in a circular mutual accountability ring — a missed epoch = WATCHDOG-FAULT-CR.",
    std: "NIST AI RMF GOVERN 2.2 · ISO/IEC 42001 · EU AI Act Article 72 · IEEE 7001-2021 · EO 14110",
    icon: <Shield className="w-4 h-4" />,
  },
  {
    gp: "GP-#1198", code: "GGAM", title: "Gov^rnd Agent Memory Integrity Chain",
    gap: "An agent's context window (system prompt, tool logs, retrieved documents) can be modified between reasoning steps — prompt injection is undetectable in post-hoc logs.",
    chain: "Seals (system_prompt_hash, tool_log_hash, retrieved_doc_hash_set, epoch) with HMAC + prevGgamTag before each reasoning step. Context hash mismatch at the next GGAW epoch = MEMORY-TAMPER-CR, agent halted.",
    std: "NIST AI RMF MAP 5.2 · EU AI Act Article 9 · ISO/IEC 27001 · OWASP LLM Top 10 (LLM01/LLM02) · EO 14110",
    icon: <Lock className="w-4 h-4" />,
  },
  {
    gp: "GP-#1199", code: "GGAH", title: "Gov^rnd Agent Handoff Chain",
    gap: "When one agent delegates to another, the context transfer is unreceipted — dropped or substituted context is invisible in audit logs.",
    chain: "Both delegating and receiving agents co-seal (delegating_ggad_tag, context_hash, task_class) with HMAC + prevGgahTag. A task arriving without GGAH = HANDOFF-FAULT-CR, blocked immediately.",
    std: "NIST AI RMF GOVERN 1.7 · EU AI Act Article 25 · ISO/IEC 42001 · NIST SP 600-1 · EO 14110",
    icon: <GitBranch className="w-4 h-4" />,
  },
  {
    gp: "GP-#1200", code: "GGAC", title: "Gov^rnd Agent Council Verdict Chain",
    gap: "Multi-agent panel deliberations produce no verifiable artifact — a 'consensus' cannot be distinguished from a single-model output rebranded as consensus.",
    chain: "All GGAD + GGAV receipts for a council epoch committed into a Merkle root, sealed under ML-DSA-65 + prevGgacTag as the council verdict. Incomplete GGAV set prevents verdict issuance.",
    std: "NIST AI RMF GOVERN 6.2 · EU AI Act Article 9 · ISO/IEC 42001 · IEEE 7001-2021 · EO 14110",
    icon: <Network className="w-4 h-4" />,
  },
  {
    gp: "GP-#1201", code: "GGAP", title: "Gov^rnd Agent Platform Attestation",
    gap: "No existing system binds agent governance chain roots to the platform software version and hardware attestation at the time of issuance — governance machinery itself is unverified.",
    chain: "The GP platform seals (all_agent_chain_roots, platform_sw_version_hash, hw_attestation_cert, runtime_config_hash) under ML-DSA-65 + prevGgapTag at each council epoch. Platform mismatch invalidates all council verdicts in that epoch.",
    std: "NIST SP 800-193 · TCG TPM 2.0 · NIST AI RMF GOVERN 6.2 · ISO/IEC 42001 · NIST SP 800-155 · EU AI Act",
    icon: <Cpu className="w-4 h-4" />,
  },
  {
    gp: "GP-#1202", code: "GGASD-CR", title: "Gov^rnd Agent Governance Chain Service Declaration",
    gap: "No single artifact binds all agent governance chains for multi-year NIST/EU AI Act/DoD audit without system access.",
    chain: "7 FAM-GGA roots + CTFSD-CR character anchor → Merkle root · dual ML-DSA-65 co-sig (council_authority + GP_platform) · prevGgasdTag for multi-year governance service chain. Character alignment provenance from FAM-CTF is constitutionally bound into every council verdict. Machine-readable by NIST, EU competent authorities, DoD CIO.",
    std: "NIST AI RMF (all pillars) · EU AI Act Articles 9 & 72 · ISO/IEC 42001 · EO 14110 · NSA CNSA 2.0 · IEEE 7001-2021",
    icon: <ShieldCheck className="w-4 h-4" />,
  },
];

// ── Watchdog ring diagram ──────────────────────────────────────────────────────
const RING_AGENTS = [
  { label: "Decision\nAgent",   angle: 90,  color: V   },
  { label: "Vetting\nWatcher",  angle: 45,  color: SKY },
  { label: "Watchdog\nRing",    angle: 0,   color: EME },
  { label: "Memory\nSeal",      angle: 315, color: AMB },
  { label: "Handoff\nBridge",   angle: 270, color: CORAL },
  { label: "Council\nVerdict",  angle: 225, color: V   },
  { label: "Platform\nAttest",  angle: 180, color: SKY },
  { label: "SD-CR\nRoot",       angle: 135, color: EME },
];

function WatchdogRing() {
  const [active, setActive] = useState<number | null>(null);
  const R = 88; // ring radius
  const CX = 120; const CY = 120;

  return (
    <div className="flex flex-col items-center gap-3">
      <svg viewBox="0 0 240 240" className="w-52 h-52">
        {/* ring connectors */}
        {RING_AGENTS.map((_, i) => {
          const next = (i + 1) % RING_AGENTS.length;
          const a1 = (RING_AGENTS[i].angle * Math.PI) / 180;
          const a2 = (RING_AGENTS[next].angle * Math.PI) / 180;
          return (
            <line key={i}
              x1={CX + R * Math.cos(a1)} y1={CY - R * Math.sin(a1)}
              x2={CX + R * Math.cos(a2)} y2={CY - R * Math.sin(a2)}
              stroke={`${V}30`} strokeWidth="1" strokeDasharray="3 3"
            />
          );
        })}
        {/* center hub */}
        <circle cx={CX} cy={CY} r={18} fill={`${V}15`} stroke={`${V}50`} strokeWidth="1.5" />
        <text x={CX} y={CY - 3} textAnchor="middle" fontSize="6" fill={V} fontFamily="monospace">Gov^rnd</text>
        <text x={CX} y={CY + 6} textAnchor="middle" fontSize="5" fill={`${V}80`} fontFamily="monospace">Council</text>
        {/* agent nodes */}
        {RING_AGENTS.map((ag, i) => {
          const a = (ag.angle * Math.PI) / 180;
          const x = CX + R * Math.cos(a);
          const y = CY - R * Math.sin(a);
          const isActive = active === i;
          return (
            <g key={i} onClick={() => setActive(isActive ? null : i)} className="cursor-pointer">
              <circle cx={x} cy={y} r={isActive ? 10 : 8}
                fill={isActive ? `${ag.color}30` : `${ag.color}15`}
                stroke={ag.color} strokeWidth={isActive ? 1.5 : 1}
                style={{ transition: "all 0.2s" }}
              />
              {/* spoke to center */}
              <line x1={x} y1={y} x2={CX} y2={CY}
                stroke={`${ag.color}20`} strokeWidth="0.8" strokeDasharray="2 3" />
            </g>
          );
        })}
      </svg>
      <p className="text-[10px] font-mono text-slate-400 text-center max-w-[200px]">
        Circular mutual accountability ring — each node watches its neighbour
      </p>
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
      whileHover={{ y: -2, scale: 1.005 }}
      transition={{ type: "spring", stiffness: 320, damping: 25 }}
      className="rounded-xl border border-violet-400/25 bg-card/70 cursor-pointer hover:border-violet-400/55 hover:bg-card transition-colors shadow-[0_12px_34px_rgba(76,29,149,0.08)]"
      onClick={() => setOpen(o => !o)}
    >
      <div className="flex items-center justify-between px-4 py-3 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-1.5 rounded-lg shrink-0 bg-violet-500/10 text-violet-400">{inv.icon}</div>
          <span className="font-mono text-[10px] text-violet-400 shrink-0 font-bold">{inv.gp}</span>
          <span className="font-mono text-[11px] text-slate-100 shrink-0 font-bold">{inv.code}</span>
          <span className="text-xs text-slate-200 truncate">{inv.title}</span>
        </div>
        {open
          ? <ChevronUp className="w-3.5 h-3.5 shrink-0 text-violet-400" />
          : <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400" />}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="body"
            initial={{ height: 0, opacity: 0, y: -10 }}
            animate={{ height: "auto", opacity: 1, y: 0 }}
            exit={{ height: 0, opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden border-t border-violet-500/12"
          >
            <div className="px-4 pb-4 pt-3 space-y-2.5">
              <div className="text-xs text-slate-200 leading-relaxed">
                <span className="text-slate-100 font-semibold">Gap: </span>{inv.gap}
              </div>
              <div className="text-xs text-violet-300 leading-relaxed">
                <span className="font-semibold">Chain: </span>{inv.chain}
              </div>
              <div className="font-mono text-[9px] text-slate-400 pt-1">{inv.std}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Chain flow pill row ───────────────────────────────────────────────────────
function ChainFlow() {
  const steps = ["GGAD", "GGAV", "GGAW", "GGAM", "GGAH", "GGAC", "GGAP", "GGASD-CR"];
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
      {steps.map((s, i) => (
        <div key={s} className="flex items-center gap-1.5">
          <span className="font-bold px-2 py-0.5 rounded text-violet-300"
            style={{ background: `${V}15`, border: `1px solid ${V}30` }}>{s}</span>
          {i < steps.length - 1 && <span className="text-violet-700">→</span>}
        </div>
      ))}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function GovAgentChain() {
  return (
    <div className="min-h-screen bg-background pb-24">

      {/* ── Hero ── */}
      <div className="relative overflow-hidden border-b border-border/40 bg-card/40">
        <div className="absolute inset-0 pointer-events-none"
          style={{ background:
            "radial-gradient(900px 500px at 5% -10%, rgba(167,139,250,0.08), transparent 65%)," +
            "radial-gradient(700px 400px at 95% 110%, rgba(56,189,248,0.04), transparent 65%)" }} />
        <div className="relative max-w-5xl mx-auto px-6 py-12">
          {/* eyebrow */}
          <div className="flex items-center gap-2 mb-4">
            <Network className="w-4 h-4 text-violet-400" />
            <span className="text-xs text-violet-400 font-mono uppercase tracking-widest">
              Gov^rnd · FAM-GGA · Agent Governance Attestation Chain
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-display font-bold text-white mb-4 leading-tight">
            Agents Watching <span className="text-violet-400">Agents</span>
          </h1>
          <p className="text-lg text-slate-300 leading-relaxed max-w-2xl mb-6">
            The first patent family to specify a cryptographic receipt chain in which every
            AI agent decision is sealed, independently vetted by a peer agent, monitored by a
            watchdog ring, and co-signed by the platform itself. No governance gap.
            No single point of trust.
          </p>
          <div className="flex flex-wrap gap-2.5 mb-6">
            {[
              { label: "GP-#1195–#1202 · FAM-GGA", color: "bg-violet-500/10 border-violet-500/30 text-violet-300" },
              { label: "8 inventions · stage: preparing", color: "bg-slate-800/80 border-slate-600 text-slate-300" },
              { label: "NIST AI RMF · EU AI Act · ISO/IEC 42001", color: "bg-sky-500/10 border-sky-500/30 text-sky-300" },
              { label: "ML-DSA-65 dual co-sig · NSA CNSA 2.0", color: "bg-emerald-500/10 border-emerald-500/30 text-emerald-300" },
            ].map(b => (
              <span key={b.label}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${b.color}`}>
                {b.label}
              </span>
            ))}
          </div>
          {/* chain flow */}
          <ChainFlow />
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-10 space-y-12">

        {/* ── The Gap ── */}
        <section className="rounded-2xl border border-violet-500/20 bg-violet-500/4 p-7">
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-300 mb-4">
            The gaps FAM-GGA closes — and the gap FAM-CTF closes above it
          </div>
          <div className="grid sm:grid-cols-2 gap-6">
            {[
              { icon: <Brain className="w-4 h-4" />, color: V,
                title: "Decisions unreceipted",
                body: "Every AI agent in every system today produces outputs with no cryptographic receipt. Retroactive repudiation is trivially possible. NIST AI RMF and EU AI Act require traceability but specify no mechanism." },
              { icon: <Eye className="w-4 h-4" />, color: SKY,
                title: "No peer verification",
                body: "No existing platform requires a second independent agent to cryptographically attest to another agent's decision before it becomes authoritative. Single-model outputs are rebranded as multi-agent consensus." },
              { icon: <Cpu className="w-4 h-4" />, color: EME,
                title: "Platform unattested",
                body: "Agent governance chains are issued by a platform whose own software version and hardware state is never bound to the receipt. The governance machinery itself is unverified at the moment it governs." },
              { icon: <Heart className="w-4 h-4" />, color: ROSE,
                title: "Values unattested — FAM-CTF closes this",
                body: "FAM-GGA receipts WHAT agents decided and WHETHER they agreed. It cannot receipt WHY they agreed — whether consensus arose from shared values or shared instructions. These produce identical outputs but profoundly different governance quality. FAM-CTF closes this: CTFSD-CR character anchor feeds GGASD-CR, sealing the alignment provenance of every council verdict." },
            ].map(g => (
              <div key={g.title} className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2" style={{ color: g.color }}>
                  {g.icon}
                  <span className="font-semibold text-sm">{g.title}</span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">{g.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Watchdog ring + inventions ── */}
        <section>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-display font-semibold text-white">8 Inventions</h2>
            <span className="text-xs font-mono text-slate-300">GP-#1195–#1202</span>
          </div>
          <div className="grid lg:grid-cols-[200px_1fr] gap-8 items-start">
            {/* ring diagram */}
            <div className="flex flex-col items-center gap-4 lg:sticky lg:top-6">
              <WatchdogRing />
              <div className="text-center space-y-1">
                <p className="text-xs font-semibold text-violet-300">Mutual Accountability Ring</p>
                <p className="text-[10px] text-slate-300 leading-relaxed">
                  GGAW watchdog agents monitor each other in a circle.
                  No watchdog can silently fail — its neighbour issues WATCHDOG-FAULT-CR.
                </p>
              </div>
            </div>
            {/* invention cards */}
            <div className="space-y-2.5">
              {INVENTIONS.map(inv => <InvCard key={inv.gp} inv={inv} />)}
            </div>
          </div>
        </section>

        {/* ── How it works ── */}
        <section className="rounded-2xl border border-border/60 bg-card/40 p-7">
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-300 mb-6">
            How the chain executes · one council epoch
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { n: "01", icon: <Brain className="w-4 h-4" />, color: V,
                title: "Agent decides",
                body: "Agent seals input + model + decision with HMAC + prevGgadTag. Cannot act on its own output until receipt issued." },
              { n: "02", icon: <Eye className="w-4 h-4" />, color: SKY,
                title: "Peer vets",
                body: "A second agent issues GGAV sealing its assessment verdict against the GGAD tag. UNVETTED-CR suspends action if missing." },
              { n: "03", icon: <Shield className="w-4 h-4" />, color: EME,
                title: "Watchdog checks",
                body: "Watchdog agent seals health receipt per epoch. Watchdogs watch each other. Missed epoch = WATCHDOG-FAULT-CR." },
              { n: "04", icon: <Network className="w-4 h-4" />, color: AMB,
                title: "Council + platform",
                body: "Council Merkle root over all GGAD/GGAV receipts. Platform seals sw version + hw attestation. SD-CR dual ML-DSA-65 co-sig closes the epoch." },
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
                <p className="text-xs text-slate-200 leading-relaxed">{s.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Standards ── */}
        <section className="rounded-xl border border-border/50 bg-card/30 p-5">
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-400 mb-4">
            Regulatory & standards alignment
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              { framework: "NIST AI RMF", pillars: "GOVERN 1.2, 1.7, 2.2, 6.2 · MEASURE 2.5 · MAP 5.2",
                color: SKY, note: "FAM-GGA closes every GOVERN pillar gap with a machine-verifiable receipt" },
              { framework: "EU AI Act", pillars: "Articles 9, 25, 72 · Annex I · Recital 47",
                color: V, note: "GGAV peer vetting + GGAC council verdict satisfy high-risk AI human oversight requirements" },
              { framework: "ISO/IEC 42001", pillars: "Clauses 6.1, 8.4, 9.1, 10.2",
                color: EME, note: "GGAD + GGAM close the AI system traceability and monitoring gaps" },
              { framework: "EO 14110 + NIST SP 600-1", pillars: "Section 4 · AI safety assurance requirements",
                color: AMB, note: "GGAP platform attestation provides the hardware-rooted trust basis EO 14110 calls for" },
            ].map(f => (
              <div key={f.framework} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2" style={{ color: f.color }}>
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-sm font-semibold text-white">{f.framework}</span>
                </div>
                <p className="text-[11px] font-mono text-slate-300">{f.pillars}</p>
                <p className="text-xs text-slate-200 leading-relaxed">{f.note}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── FAM-CTF: the layer above FAM-GGA ── */}
        <section>
          <Link href="/spiderclaw-agent-hub">
            <div className="rounded-2xl border border-rose-500/25 bg-rose-500/4 p-6 group cursor-pointer hover:border-rose-500/40 hover:bg-rose-500/8 transition-all">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/25 shrink-0">
                    <Heart className="w-5 h-5 text-rose-400" />
                  </div>
                  <div>
                    <div className="font-mono text-[10px] text-rose-400 uppercase tracking-widest mb-1">
                      FAM-CTF · GP-#1211–#1218 · Character of True Friendship — the layer above FAM-GGA
                    </div>
                    <h3 className="text-base font-semibold text-white mb-1.5">
                      CTFSD-CR feeds GGASD-CR — character alignment is the foundation
                    </h3>
                    <p className="text-sm text-slate-200 leading-relaxed max-w-xl">
                      FAM-GGA proves agents watched each other. FAM-CTF proves agents are worth watching —
                      because their values are attested, their alignment is receipted, and their consensus
                      is provably character-based rather than instruction-compliant. CTFSD-CR Sovereignty
                      Declaration anchors every GGASD-CR council verdict to a constitutional character root.{" "}
                      <span className="text-rose-300 font-semibold">Not agreeable. Aligned.</span>
                    </p>
                    <div className="mt-3">
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded text-rose-300 bg-rose-500/10 border border-rose-500/20">
                        CTFVA-CR → CTFCA-CR → CTFCS-CR → CTFSD-CR → GGASD-CR
                      </span>
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 text-rose-400 group-hover:translate-x-1 transition-transform shrink-0 mt-1" />
              </div>
            </div>
          </Link>
        </section>

        {/* ── Cross-links ── */}
        <section className="flex flex-wrap gap-4">
          <Link href="/ai-governer">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-violet-500/30 bg-violet-500/8 text-violet-300 text-sm font-semibold hover:bg-violet-500/15 transition-colors cursor-pointer">
              <Brain className="w-4 h-4" />AI Governer · Nuclear D&D<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <Link href="/govrnd-council">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-sky-500/30 bg-sky-500/8 text-sky-300 text-sm font-semibold hover:bg-sky-500/15 transition-colors cursor-pointer">
              <Network className="w-4 h-4" />Gov^rnd Council · 12-Agent Hive Mind<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <a href="/guardianposse-grid/comms-chain" target="_blank">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/8 text-emerald-300 text-sm font-semibold hover:bg-emerald-500/15 transition-colors cursor-pointer">
              <Radio className="w-4 h-4" />Comms Chain Hub<ArrowUpRight className="w-3.5 h-3.5" />
            </div>
          </a>
        </section>

        {/* ── Receipt strip ── */}
        <section className="rounded-xl border border-violet-500/15 bg-violet-500/4 px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="font-mono text-[10px] text-slate-300">
              FAM-GGA · Gov^rnd Agent Governance Attestation Chain · GP-#1195–#1202 · 8 inventions · stage: preparing · submitted 2026-07-25
            </div>
            <div className="flex flex-wrap gap-2">
              {["GGAD","GGAV","GGAW","GGAM","GGAH","GGAC","GGAP","GGASD-CR"].map(c => (
                <span key={c} className="font-mono text-[9px] px-1.5 py-0.5 rounded text-violet-400"
                  style={{ background: `${V}10`, border: `1px solid ${V}25` }}>{c}</span>
              ))}
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
