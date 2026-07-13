import { useState, useEffect, useRef } from "react";
import { Header } from "@/components/Header";
import { AiGovRadialSvg, AI_GOV_FAMILIES } from "@/pages/AiGovGraphicC";
import {
  Shield, Lock, Cpu, ArrowRight, ChevronRight,
  ExternalLink, AlertTriangle, Zap, Network,
  Activity, Terminal, BookCheck, Layers,
} from "lucide-react";

// ── Kernel module data ─────────────────────────────────────────────────────────

const KERNEL_MODULES = [
  {
    id: "AIG", family: "FAM-AIG", name: "Inference Governance", stage: "Inference",
    color: "text-cyan-400", border: "border-cyan-500/30", bg: "bg-cyan-500/8",
    gp: "GP-#234–#239", link: "/ai-governance-chain",
    syscall: "INF_SYSCALL",
    receipts: ["INF-CR","MVR-SR","DEC-AR","EXP-CR","GOV-BR","AIA-PR"],
    gap: "Employer controls inference logs — model version can be swapped silently after any decision.",
    kernelRole: "Intercepts every inference call, seals model version + prompt + output into a CRTA receipt before the decision propagates downstream.",
    otRisk: "A silently swapped model version in a nuclear control system is indistinguishable from the approved model without a kernel-level receipt chain.",
  },
  {
    id: "TDP", family: "FAM-TDP", name: "Training Data Provenance", stage: "Training",
    color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/8",
    gp: "GP-#240–#245", link: "/training-data-chain",
    syscall: "TRAIN_SYSCALL",
    receipts: ["DSC-CR","LAB-SR","SPL-AR","BIA-CR","PRV-BR","TDA-PR"],
    gap: "Amazon 2018 — training data provenance entirely internal, no external audit path, bias went undetected for years.",
    kernelRole: "Anchors dataset identity, labeling lineage, and split provenance into a chain root that every downstream model can reference.",
    otRisk: "Industrial safety classifiers trained on biased datasets can fail on edge-case OT states that never appeared in training — the kernel makes that gap auditable.",
  },
  {
    id: "MDS", family: "FAM-MDS", name: "Model Drift Surveillance", stage: "Deployment",
    color: "text-blue-400", border: "border-blue-500/30", bg: "bg-blue-500/8",
    gp: "GP-#246–#251", link: "/ai-model-drift-chain",
    syscall: "DRIFT_SYSCALL",
    receipts: ["DRF-CR","PER-SR","THR-AR","RTG-CR","SRV-BR","MDS-PR"],
    gap: "FDA AI/ML SaMD — manufacturer holds the monitoring data; performance threshold retroactively adjustable post-incident.",
    kernelRole: "Continuously seals performance metrics and drift thresholds so any post-hoc adjustment is detectable against the archived receipt chain.",
    otRisk: "A predictive maintenance model that silently degrades in nuclear bearing monitoring produces no alarm until a failure — the kernel timestamps every performance snapshot.",
  },
  {
    id: "AEX", family: "FAM-AEX", name: "Explainability & Contestation", stage: "Decision Output",
    color: "text-pink-400", border: "border-pink-500/30", bg: "bg-pink-500/8",
    gp: "GP-#252–#257", link: "/ai-explainability-chain",
    syscall: "EXPLAIN_SYSCALL",
    receipts: ["CFD-CR","ADV-SR","CON-AR","AUD-CR","EXP-BR","AEX-PR"],
    gap: "Apple Card 2019 — Goldman adverse action codes self-reported, no chain from model output to customer-facing explanation.",
    kernelRole: "Seals the confidence score, adverse-action code, and contestation record into a receipt bound to the original inference receipt.",
    otRisk: "Automated permit-denial in a nuclear facility without a sealed explanation chain exposes the operator to regulatory challenge and insider manipulation.",
  },
  {
    id: "ARI", family: "FAM-ARI", name: "AI Incident Reporting", stage: "Incident Response",
    color: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/8",
    gp: "GP-#258–#263", link: "/ai-incident-chain",
    syscall: "INCIDENT_SYSCALL",
    receipts: ["INC-CR","SEV-SR","NTF-AR","REM-CR","IRI-BR","ARI-PR"],
    gap: "Epic 2021 — racial disparity found internally, no public incident report sealed at detection time; timeline reconstructed post-hoc.",
    kernelRole: "Seals the detection timestamp, severity classification, and notification record so the incident report cannot be backdated or softened.",
    otRisk: "An AI-driven safety interlock failure in an industrial facility must be reportable with a tamper-evident timestamp — the kernel prevents timeline rewriting.",
  },
  {
    id: "APV", family: "FAM-APV", name: "Procurement Audit", stage: "Procurement",
    color: "text-indigo-400", border: "border-indigo-500/30", bg: "bg-indigo-500/8",
    gp: "GP-#264–#269", link: "/ai-procurement-chain",
    syscall: "PROCURE_SYSCALL",
    receipts: ["VND-CR","BNK-SR","LOC-AR","CTR-CR","PRC-BR","APV-PR"],
    gap: "COMPAS 2016 — Northpointe never disclosed model or training data to Broward County. County had no basis to evaluate what it was buying.",
    kernelRole: "Anchors vendor model card, benchmark claims, and contract terms into a receipt chain the buyer can audit independently.",
    otRisk: "A government-procured AI system operating in critical infrastructure without a procurement receipt chain has no accountable chain of custody for its training data or benchmark claims.",
  },
];

// ── Kernel architecture layers ─────────────────────────────────────────────────

const ARCH_LAYERS = [
  { label: "Autonomous Decision Request", sub: "AI model output attempts to act on OT/enterprise systems", color: "text-white/60", bg: "bg-white/5", border: "border-white/10", icon: Cpu },
  { label: "Policy Evaluation Layer", sub: "Kernel module matched to decision type — syscall routed to the correct inspector chain", color: "text-yellow-400", bg: "bg-yellow-500/8", border: "border-yellow-500/25", icon: Shield },
  { label: "CRTA Receipt Layer", sub: "Cryptographic receipt sealed — HMAC-chained, timestamped, bound to GPC-CR root", color: "text-cyan-400", bg: "bg-cyan-500/8", border: "border-cyan-500/25", icon: Lock },
  { label: "Enforcement Gate", sub: "Decision propagates only if receipt validates — failed/missing receipt = denied", color: "text-green-400", bg: "bg-green-500/8", border: "border-green-500/25", icon: BookCheck },
  { label: "OT / Enterprise Systems", sub: "Nuclear controls, industrial actuators, enterprise records — final effect", color: "text-primary", bg: "bg-primary/8", border: "border-primary/25", icon: Zap },
];

// ── Real-world failure cases ────────────────────────────────────────────────────

const FAILURE_CASES = [
  { year: "2016", entity: "COMPAS", domain: "Criminal Justice", kernel: "APV", desc: "Northpointe sold a recidivism model to Broward County without disclosing training data or model internals. ProPublica found racial disparity. No procurement receipt chain existed.", counterfactual: "A FAM-APV receipt would have forced disclosure of training demographics and benchmark methodology at contract signing." },
  { year: "2018", entity: "Amazon Hiring Tool", domain: "HR/Enterprise", kernel: "TDP", desc: "Amazon's AI hiring tool penalized women's resumes for 5 years before internal discovery. Training data provenance was entirely internal — no external audit path.", counterfactual: "A FAM-TDP receipt chain would have anchored the dataset gender distribution at training time, making the bias detectable by any external auditor." },
  { year: "2019", entity: "Apple Card / Goldman", domain: "Financial Services", kernel: "AEX", desc: "Goldman Sachs issued adverse actions using AI with no auditable chain from model output to customer explanation. Self-reported codes, no sealed receipt.", counterfactual: "A FAM-AEX receipt would bind confidence score to adverse-action code to customer-facing explanation — chain-verifiable by regulator." },
  { year: "2021", entity: "Epic Sepsis Model", domain: "Healthcare / FDA", kernel: "ARI", desc: "Epic's sepsis prediction model showed racial disparity that was found internally. No public incident report was sealed at detection — timeline reconstructed post-hoc.", counterfactual: "A FAM-ARI receipt sealed at detection time makes retrospective softening or backdating detectable." },
];

// ── Regulations the kernel addresses ──────────────────────────────────────────

const REGS = [
  { code: "EU AI Act Art. 9", scope: "Risk management system — continuous monitoring required for high-risk AI", kernel: "MDS" },
  { code: "EU AI Act Art. 12", scope: "Logging — automatic event logs for high-risk AI, retain 6 months minimum", kernel: "AIG" },
  { code: "EU AI Act Art. 13", scope: "Transparency — providers must explain AI decisions in human-readable form", kernel: "AEX" },
  { code: "NIST AI RMF GOVERN 1.1", scope: "Policies and procedures for AI risk management", kernel: "APV" },
  { code: "NIST AI RMF MAP 5.1", scope: "Likelihood and impact of AI risks mapped across lifecycle", kernel: "TDP" },
  { code: "10 CFR 50 App. B", scope: "Nuclear quality assurance — software used in safety functions must be verified", kernel: "AIG" },
  { code: "IEC 62443-4-2", scope: "Industrial security — software component requirements for OT", kernel: "MDS" },
  { code: "NIST SP 800-218 SSDF", scope: "Secure software development — provenance and integrity of software supply chain", kernel: "TDP" },
];

// ─────────────────────────────────────────────────────────────────────────────

export default function AiGovKernel() {
  const [t, setT] = useState(0);
  const [activeFam, setActiveFam] = useState(0);
  const [activeModule, setActiveModule] = useState<string | null>(null);
  const svgRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = setInterval(() => setT(p => p + 1), 40);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const id = setInterval(() => setActiveFam(p => (p + 1) % 6), 1400);
    return () => clearInterval(id);
  }, []);

  const active = KERNEL_MODULES.find(m => m.id === activeModule);
  const activeColor = active?.color ?? "text-cyan-400";

  return (
    <div className="min-h-screen bg-background text-foreground font-mono">
      <Header />

      <main className="container mx-auto px-4 md:px-8 pt-28 pb-20 max-w-5xl">

        {/* ── Provenance pill ──────────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-2 mb-6">
          {["GP-AIK-001", "VeriGate · CRTA Chain", "GP-#234–#269", "GPC-CR Root · GP-#143"].map(tag => (
            <span key={tag} className="text-[9px] font-mono uppercase tracking-[0.25em] border border-border/40 px-2.5 py-1 rounded text-muted-foreground/60">{tag}</span>
          ))}
        </div>

        {/* ── Hero ─────────────────────────────────────────────────────────── */}
        <div className="mb-12">
          <p className="text-[10px] uppercase tracking-[0.35em] text-primary/60 font-mono mb-2">Guardian Posse™ VeriGate</p>
          <h1 className="text-4xl md:text-5xl font-black text-white leading-tight mb-4">
            AI Governance<br/>
            <span className="text-primary">Kernel</span>
          </h1>
          <p className="text-base text-muted-foreground leading-relaxed max-w-2xl mb-6">
            The trusted policy and execution core that every autonomous decision must pass through
            before it can affect operational technology or enterprise systems.
            Six inspector-chain modules. Thirty-six interlocking innovations.
            One cryptographic root.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="/ai-gov-graphic-c" target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 border border-primary/30 bg-primary/10 hover:bg-primary/20 text-primary text-[10px] font-mono uppercase tracking-widest px-4 py-2 rounded transition-colors">
              <Network className="w-3.5 h-3.5" /> Receipt Chain Map
            </a>
            <a href="/neurpac-how-it-works"
              className="flex items-center gap-2 border border-border/40 bg-white/5 hover:bg-white/10 text-white/70 text-[10px] font-mono uppercase tracking-widest px-4 py-2 rounded transition-colors">
              <Layers className="w-3.5 h-3.5" /> Full PCM Architecture
            </a>
          </div>
        </div>

        {/* ── Animated radial SVG ──────────────────────────────────────────── */}
        <div ref={svgRef} className="relative rounded-xl border border-primary/15 bg-[#070710] mb-14 overflow-hidden" style={{ height: 440 }}>
          <svg width="100%" height="440" viewBox="0 0 1000 440" preserveAspectRatio="xMidYMid meet">
            <AiGovRadialSvg t={t} activeFam={activeFam} cx={500} cy={220} scale={0.38} />
          </svg>
          {/* Kernel label overlay */}
          <div className="absolute top-4 left-5">
            <p className="text-[9px] font-mono uppercase tracking-[0.3em] text-primary/50">AI Governance Kernel</p>
            <p className="text-[8px] text-white/20 font-mono">GPC-CR Root · GP-#143 · 6 modules · 36 innovations</p>
          </div>
          {/* Stat row */}
          <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-8">
            {[
              { v: "6", l: "Kernel Modules" },
              { v: "36", l: "GP Innovations" },
              { v: "7", l: "Lifecycle Stages" },
              { v: "GPC-CR", l: "Trust Root" },
            ].map(s => (
              <div key={s.l} className="text-center">
                <p className="text-base font-black font-mono text-cyan-400">{s.v}</p>
                <p className="text-[8px] text-white/30 uppercase tracking-wider">{s.l}</p>
              </div>
            ))}
          </div>
        </div>

        {/* ── What is a Kernel? ─────────────────────────────────────────────── */}
        <section className="mb-14">
          <p className="text-[10px] uppercase tracking-[0.3em] text-primary/50 font-mono mb-4">Concept</p>
          <h2 className="text-2xl font-black text-white mb-5">What the Kernel Model Means</h2>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="rounded-lg border border-border/30 bg-white/3 p-5">
              <p className="text-[10px] font-mono uppercase tracking-widest text-yellow-400/70 mb-2">OS Kernel Analogy</p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                In an operating system, every userspace process that wants to touch hardware
                must issue a <span className="text-white/80 font-bold">syscall</span> — a supervised crossing through the kernel's privilege boundary.
                The kernel validates the request, enforces policy, and records the event.
                No process bypasses it.
              </p>
            </div>
            <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-5">
              <p className="text-[10px] font-mono uppercase tracking-widest text-cyan-400/70 mb-2">AI Governance Kernel</p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Every autonomous AI decision that wants to affect an OT actuator, enterprise record,
                or regulated output must cross the <span className="text-cyan-300 font-bold">Kernel boundary</span>.
                The kernel routes the decision through the correct inspector-chain module,
                seals a CRTA receipt, and enforces the enforcement gate —
                no decision propagates without a verifiable receipt.
              </p>
            </div>
          </div>
          <div className="mt-5 rounded-lg border border-border/20 bg-white/2 p-4">
            <p className="text-[10px] font-mono uppercase tracking-widest text-white/30 mb-2">The CRTA receipt is the syscall record</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Where an OS kernel writes a syscall trace, the AI Governance Kernel writes a
              <span className="text-white/70 font-bold"> CRTA (Cryptographic Receipt Tag Attestation)</span> —
              an HMAC-chained, timestamped, tamper-evident record bound to the GPC-CR cross-domain root
              (GP-#143). Every receipt in the chain is sealed before the decision propagates,
              and every receipt links back to its predecessor, making post-hoc timeline rewriting detectable.
            </p>
          </div>
        </section>

        {/* ── Architecture layers ───────────────────────────────────────────── */}
        <section className="mb-14">
          <p className="text-[10px] uppercase tracking-[0.3em] text-primary/50 font-mono mb-4">Architecture</p>
          <h2 className="text-2xl font-black text-white mb-6">Decision Flow Through the Kernel</h2>
          <div className="relative">
            {ARCH_LAYERS.map((layer, i) => {
              const Icon = layer.icon;
              return (
                <div key={i} className="relative">
                  <div className={`flex items-start gap-4 rounded-lg border ${layer.border} ${layer.bg} p-4 mb-1`}>
                    <div className={`shrink-0 p-2 rounded border ${layer.border}`}>
                      <Icon className={`w-4 h-4 ${layer.color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-xs font-bold ${layer.color} mb-0.5`}>{layer.label}</p>
                      <p className="text-[10px] text-muted-foreground/70 leading-relaxed">{layer.sub}</p>
                    </div>
                    <div className="shrink-0 text-[9px] font-mono text-white/20 hidden sm:block">
                      LAYER {i + 1}
                    </div>
                  </div>
                  {i < ARCH_LAYERS.length - 1 && (
                    <div className="flex justify-center my-1">
                      <div className="flex flex-col items-center gap-0.5">
                        <div className="w-px h-3 bg-white/10"/>
                        <ChevronRight className="w-3 h-3 text-white/20 rotate-90"/>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* ── 6 Kernel Modules ─────────────────────────────────────────────── */}
        <section className="mb-14">
          <p className="text-[10px] uppercase tracking-[0.3em] text-primary/50 font-mono mb-4">Kernel Modules</p>
          <h2 className="text-2xl font-black text-white mb-2">6 Inspector-Chain Modules</h2>
          <p className="text-xs text-muted-foreground/70 mb-6">
            Each module handles one category of autonomous AI decision. Click a module to expand its enforcement role.
          </p>
          <div className="space-y-2">
            {KERNEL_MODULES.map(mod => {
              const isOpen = activeModule === mod.id;
              return (
                <div key={mod.id} className={`rounded-lg border ${mod.border} ${mod.bg} transition-all overflow-hidden`}>
                  <button
                    onClick={() => setActiveModule(isOpen ? null : mod.id)}
                    className="w-full flex items-center gap-4 p-4 text-left hover:brightness-110 transition-all"
                  >
                    <div className={`shrink-0 w-10 h-10 rounded border ${mod.border} flex items-center justify-center`}>
                      <span className={`text-[10px] font-black font-mono ${mod.color}`}>{mod.id}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-[9px] font-mono font-bold ${mod.color} uppercase tracking-widest`}>{mod.family}</span>
                        <span className="text-[9px] text-white/20">·</span>
                        <span className="text-[9px] text-white/30 font-mono">{mod.gp}</span>
                        <span className="text-[9px] text-white/20">·</span>
                        <span className="text-[9px] text-white/30 font-mono">{mod.stage}</span>
                      </div>
                      <p className={`text-sm font-bold ${mod.color} leading-tight`}>{mod.name}</p>
                    </div>
                    <div className={`shrink-0 font-mono text-[9px] border ${mod.border} px-2 py-0.5 rounded ${mod.color} opacity-50 hidden sm:block`}>
                      {mod.syscall}
                    </div>
                    <ChevronRight className={`w-4 h-4 ${mod.color} opacity-50 shrink-0 transition-transform ${isOpen ? 'rotate-90' : ''}`}/>
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 border-t border-white/5 pt-4 space-y-4">
                      <div className="grid md:grid-cols-3 gap-4">
                        <div>
                          <p className="text-[9px] font-mono uppercase tracking-widest text-orange-300/70 mb-1.5">Gap it closes</p>
                          <p className="text-[10px] text-muted-foreground/80 leading-relaxed">{mod.gap}</p>
                        </div>
                        <div>
                          <p className="text-[9px] font-mono uppercase tracking-widest text-cyan-400/70 mb-1.5">Kernel enforcement role</p>
                          <p className="text-[10px] text-muted-foreground/80 leading-relaxed">{mod.kernelRole}</p>
                        </div>
                        <div>
                          <p className="text-[9px] font-mono uppercase tracking-widest text-red-400/70 mb-1.5">OT/Nuclear risk</p>
                          <p className="text-[10px] text-muted-foreground/80 leading-relaxed">{mod.otRisk}</p>
                        </div>
                      </div>
                      <div>
                        <p className="text-[9px] font-mono uppercase tracking-widest text-white/30 mb-2">Receipt chain for this module</p>
                        <div className="flex flex-wrap gap-1.5 items-center">
                          {mod.receipts.map((r, i) => (
                            <span key={r} className="flex items-center gap-1.5">
                              <span className={`text-[9px] font-mono ${mod.color} border ${mod.border} px-2 py-0.5 rounded`}>{r}</span>
                              {i < mod.receipts.length - 1 && <span className="text-white/20 text-[9px]">→</span>}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <a href={mod.link}
                          className={`flex items-center gap-1.5 text-[10px] font-mono ${mod.color} border ${mod.border} px-3 py-1.5 rounded hover:brightness-125 transition-all`}>
                          Full Inspector Chain <ArrowRight className="w-3 h-3"/>
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* ── Real-world failure cases ──────────────────────────────────────── */}
        <section className="mb-14">
          <p className="text-[10px] uppercase tracking-[0.3em] text-primary/50 font-mono mb-4">Historical Evidence</p>
          <h2 className="text-2xl font-black text-white mb-2">Gaps the Kernel Closes</h2>
          <p className="text-xs text-muted-foreground/70 mb-6">
            Each case represents a governance failure that a kernel-level receipt chain would have made detectable.
          </p>
          <div className="grid md:grid-cols-2 gap-4">
            {FAILURE_CASES.map(fc => {
              const mod = KERNEL_MODULES.find(m => m.id === fc.kernel)!;
              return (
                <div key={fc.entity} className="rounded-lg border border-border/25 bg-white/2 p-4">
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div>
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-[9px] font-mono text-white/30 border border-white/10 px-1.5 py-0.5 rounded">{fc.year}</span>
                        <span className={`text-[9px] font-mono ${mod.color} border ${mod.border} px-1.5 py-0.5 rounded`}>{mod.family}</span>
                      </div>
                      <p className="text-sm font-bold text-white/80">{fc.entity}</p>
                      <p className="text-[9px] text-muted-foreground/50 font-mono">{fc.domain}</p>
                    </div>
                    <AlertTriangle className="w-4 h-4 text-orange-400/60 shrink-0 mt-0.5"/>
                  </div>
                  <p className="text-[10px] text-muted-foreground/70 leading-relaxed mb-3">{fc.desc}</p>
                  <div className="rounded border border-cyan-500/15 bg-cyan-500/5 p-2.5">
                    <p className="text-[9px] font-mono text-cyan-400/70 uppercase tracking-wider mb-1">With the kernel</p>
                    <p className="text-[10px] text-cyan-200/50 leading-relaxed">{fc.counterfactual}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── Regulatory mapping ────────────────────────────────────────────── */}
        <section className="mb-14">
          <p className="text-[10px] uppercase tracking-[0.3em] text-primary/50 font-mono mb-4">Regulatory Alignment</p>
          <h2 className="text-2xl font-black text-white mb-2">Controls the Kernel Satisfies</h2>
          <p className="text-xs text-muted-foreground/70 mb-5">
            The receipt chain provides the cryptographic audit trail required by each control below.
            Not a certification — a technically grounded evidence artifact.
          </p>
          <div className="overflow-x-auto rounded-lg border border-border/25">
            <table className="w-full text-[10px] font-mono">
              <thead>
                <tr className="border-b border-border/25 bg-white/3">
                  <th className="text-left px-4 py-2.5 text-white/30 uppercase tracking-widest font-bold">Control</th>
                  <th className="text-left px-4 py-2.5 text-white/30 uppercase tracking-widest font-bold">Scope</th>
                  <th className="text-left px-4 py-2.5 text-white/30 uppercase tracking-widest font-bold">Module</th>
                </tr>
              </thead>
              <tbody>
                {REGS.map((reg, i) => {
                  const mod = KERNEL_MODULES.find(m => m.id === reg.kernel)!;
                  return (
                    <tr key={reg.code} className={`border-b border-border/15 ${i % 2 === 0 ? 'bg-white/1' : ''}`}>
                      <td className="px-4 py-2.5 text-white/60 whitespace-nowrap">{reg.code}</td>
                      <td className="px-4 py-2.5 text-white/35 leading-relaxed">{reg.scope}</td>
                      <td className="px-4 py-2.5">
                        <span className={`${mod.color} border ${mod.border} px-1.5 py-0.5 rounded text-[8px]`}>{mod.family}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* ── Patent foundation ─────────────────────────────────────────────── */}
        <section className="mb-14">
          <p className="text-[10px] uppercase tracking-[0.3em] text-primary/50 font-mono mb-4">Patent Foundation</p>
          <h2 className="text-2xl font-black text-white mb-5">Intellectual Property</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {AI_GOV_FAMILIES.map(fam => (
              <div key={fam.id} className="rounded-lg border border-border/20 bg-white/2 p-4">
                <p className="text-[9px] font-mono uppercase tracking-widest text-white/30 mb-1">{fam.patents}</p>
                <p className="text-xs font-bold text-white/80">{fam.name}</p>
                <p className="text-[9px] text-muted-foreground/50 mt-0.5">{fam.id} · Stage: {fam.stage}</p>
                <div className="flex flex-wrap gap-1 mt-2">
                  {fam.receipts.map(r => (
                    <span key={r} className="text-[8px] font-mono text-white/25 border border-white/10 px-1 rounded">{r}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 p-3 rounded border border-border/20 bg-white/2">
            <p className="text-[9px] text-white/25 font-mono leading-relaxed">
              All 36 innovations (GP-#234–#269) filed 2026-07-07 as part of the Guardian Posse™ VeriGate patent portfolio.
              Stage: submitted. GPC-CR cross-domain root (GP-#143) bridges FAM-AIG through FAM-APV with the Nuclear Water Wells chain (FAM-NW) and ZeroClaw cybersecurity chain (FAM-ZC).
            </p>
          </div>
        </section>

        {/* ── Critical infrastructure callout ───────────────────────────────── */}
        <section className="mb-14 rounded-xl border border-orange-500/20 bg-orange-500/5 p-6">
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded border border-orange-500/25 bg-orange-500/10 shrink-0">
              <Activity className="w-5 h-5 text-orange-400"/>
            </div>
            <div>
              <p className="text-[9px] font-mono uppercase tracking-widest text-orange-400/70 mb-1.5">Critical Infrastructure & Nuclear Alignment</p>
              <h3 className="text-base font-black text-white mb-3">Why OT Systems Need a Kernel Boundary</h3>
              <p className="text-xs text-muted-foreground leading-relaxed mb-3">
                In nuclear, industrial, and critical infrastructure environments, AI decisions are not
                advisory — they can directly command actuators, trip safety interlocks, and modify
                setpoints in real time. Without a kernel boundary, every AI decision is a potential
                unauthorized privileged operation with no audit trail.
              </p>
              <div className="grid sm:grid-cols-3 gap-3">
                {[
                  { label: "Nuclear", detail: "Safety system AI decisions must be sealed under 10 CFR 50 App. B quality assurance requirements. Every setpoint change, every interlock override, every predictive maintenance flag must carry a receipt chain." },
                  { label: "Industrial OT", detail: "IEC 62443-4-2 software component requirements demand verified provenance for software acting on industrial control systems. CRTA receipts supply the cryptographic evidence layer." },
                  { label: "DoD / Federal", detail: "CMMC AI tooling and autonomous decision support require audit trails verifiable by an independent party. The kernel's receipt chain is that verifiable record." },
                ].map(s => (
                  <div key={s.label} className="rounded border border-orange-500/15 bg-orange-500/5 p-3">
                    <p className="text-[9px] font-mono uppercase tracking-widest text-orange-300/70 mb-1.5">{s.label}</p>
                    <p className="text-[10px] text-white/40 leading-relaxed">{s.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── CTA ──────────────────────────────────────────────────────────── */}
        <section className="border-t border-border/20 pt-10">
          <p className="text-[10px] uppercase tracking-[0.3em] text-primary/50 font-mono mb-4">Next Steps</p>
          <h2 className="text-2xl font-black text-white mb-6">Explore the Kernel</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              { label: "Receipt Chain Map", sub: "Interactive radial hub — all 6 modules + GPC-CR root", href: "/ai-gov-graphic-c", icon: Network, color: "text-primary border-primary/30 bg-primary/8" },
              { label: "Full PCM Architecture", sub: "98 interlocking innovations — how it all fits together", href: "/neurpac-how-it-works", icon: Layers, color: "text-cyan-400 border-cyan-500/30 bg-cyan-500/8" },
              { label: "Live Testbed", sub: "Browser-runnable PCM innovation testbed", href: "/neurpac-testbed", icon: Terminal, color: "text-green-400 border-green-500/30 bg-green-500/8" },
              { label: "ZeroClaw Cyber Chain", sub: "FAM-ZC + GPC-CR cross-domain root", href: "/zeroclaw", icon: Shield, color: "text-violet-400 border-violet-500/30 bg-violet-500/8" },
              { label: "CMMC Readiness", sub: "AI tooling evidence mapped to CMMC controls", href: "/cmmc", icon: BookCheck, color: "text-blue-400 border-blue-500/30 bg-blue-500/8" },
              { label: "VeriGate Spec", sub: "Two-tier verification gate — the enforcement layer", href: "/verigate", icon: Lock, color: "text-pink-400 border-pink-500/30 bg-pink-500/8" },
            ].map(link => {
              const Icon = link.icon;
              return (
                <a key={link.href} href={link.href}
                  className={`flex items-start gap-3 rounded-lg border ${link.color} p-4 hover:brightness-110 transition-all group`}>
                  <Icon className="w-4 h-4 shrink-0 mt-0.5"/>
                  <div>
                    <p className="text-xs font-bold leading-tight mb-0.5">{link.label}</p>
                    <p className="text-[9px] text-muted-foreground/50 leading-relaxed">{link.sub}</p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0 mt-0.5 ml-auto opacity-0 group-hover:opacity-100 transition-opacity"/>
                </a>
              );
            })}
          </div>
        </section>

      </main>
    </div>
  );
}
