/**
 * DoeEdgeAiModal — Edge AI Server Architecture Deep-Dive
 *
 * Shows the on-device AI governance pipeline running on each SovereignPi
 * field server: VeriGate dual gates, Gov^rnd AI governor, SpiderClaw
 * enforcement, PCM^RTOS hard-deadline scheduler, and the Nucleus codec lock.
 */

import { AnimatePresence, motion } from "framer-motion";
import {
  X, Cpu, Zap, ShieldCheck, Activity, ArrowRight,
  CheckCircle2, AlertTriangle, Timer, Layers, Radio,
  Monitor, Apple, Server, Network,
} from "lucide-react";

interface Props { open: boolean; onClose: () => void; }

const PIPELINE = [
  {
    step: "01",
    label: "PCM^RTOS Scheduler",
    tag: "RTOS",
    desc: "Hard-deadline task budget — codec and AI governor run at interrupt priority. A missed deadline generates a chain event, never a silent drop.",
    color: "text-cyan-400",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/6",
    chips: ["WCET-bound", "FreeRTOS POSIX ✓", "Interrupt priority"],
  },
  {
    step: "02",
    label: "Nucleus Codec — NCLA-CR Lock",
    tag: "CODEC",
    desc: "Sourceblock → compressed codeword (4–12 bit). Codebook seed hash + compression ratio + mismatch count sealed in NCLA-CR receipt before any data leaves the edge.",
    color: "text-teal-400",
    border: "border-teal-500/30",
    bg: "bg-teal-500/6",
    chips: ["4–12 bit codewords", "NCLA-CR issued", "Mismatch declared"],
  },
  {
    step: "03",
    label: "VeriGate A — Structural Gate",
    tag: "GATE-A",
    desc: "7-layer structural check: schema validation, type bounds, range integrity, signature presence, codebook hash match, payload length, sequence continuity.",
    color: "text-amber-400",
    border: "border-amber-500/30",
    bg: "bg-amber-500/6",
    chips: ["VGR-CR", "7 layers", "Fail-closed"],
  },
  {
    step: "04",
    label: "Gov^rnd AI Governor",
    tag: "GOV",
    desc: "SpiderClaw™ AI policy enforcement — every AI inference on the edge node is governed. Policy scope declared before inference, output receipted after.",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/6",
    chips: ["SpiderClaw-CR", "FGOV-CR", "Policy-bound"],
  },
  {
    step: "05",
    label: "VeriGate B — Semantic Gate",
    tag: "GATE-B",
    desc: "6-layer semantic check on AI output: intent alignment, output range, policy compliance, cross-reference validation, confidence threshold, re-derivation sample.",
    color: "text-rose-400",
    border: "border-rose-500/30",
    bg: "bg-rose-500/6",
    chips: ["VGQ-CR", "6 layers", "VGSD-CR seal"],
  },
  {
    step: "06",
    label: "CRTA Chain Seal → Hub",
    tag: "CHAIN",
    desc: "Final CRTA receipt bundles all upstream receipts (NCLA-CR + VGR-CR + FGOV-CR + VGQ-CR) into a single tamper-evident chain head transmitted to the Nucleus Hub via SSE.",
    color: "text-emerald-400",
    border: "border-emerald-500/30",
    bg: "bg-emerald-500/6",
    chips: ["CRTA anchor", "SSE push", "Epoch-bound"],
  },
];

const HARDWARE_SPECS = [
  { label: "SoC",           val: "Raspberry Pi 5 / CM5" },
  { label: "CPU",           val: "Cortex-A76 · 2.4 GHz" },
  { label: "RAM",           val: "8 GB LPDDR4X"          },
  { label: "Storage",       val: "NVMe via PCIe 2.0"     },
  { label: "RTOS Layer",    val: "GP-RTOS (FreeRTOS)"    },
  { label: "Codec Mode",    val: "GCQ — 20–35× ratio"    },
  { label: "Gate Latency",  val: "< 12 ms end-to-end"    },
  { label: "Power Draw",    val: "3–8 W per node"        },
];

const FAM_COVERAGE = [
  { tag: "FAM-VG2",  ref: "GP-#1272–#1279", title: "VeriGate² Dual Gate",     chips: ["VGR-CR", "VGQ-CR", "VGSD-CR"] },
  { tag: "FAM-GPOS", ref: "GP-#1964–#1973", title: "GP OS Pi Stack",          chips: ["GPOS-CR", "GPOSI", "GPOSVG"]  },
  { tag: "FAM-NCCS", ref: "GP-#1135–#1140", title: "Nucleus Codec Control",   chips: ["NFSC-CR", "NCLA-CR", "NSAD-CR"]},
];

export default function DoeEdgeAiModal({ open, onClose }: Props) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          {/* Backdrop */}
          <motion.div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

          {/* Panel */}
          <motion.div
            className="relative z-10 w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-cyan-500/30 bg-[#060e1c] shadow-[0_0_80px_rgba(0,229,255,0.12)]"
            initial={{ scale: 0.94, opacity: 0, y: 16 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 16 }}
            transition={{ type: "spring", stiffness: 300, damping: 28 }}
          >
            {/* Header */}
            <div className="flex items-start justify-between p-6 border-b border-border/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
                  <Cpu className="w-5 h-5 text-cyan-400" />
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-400/70 mb-0.5">
                    SovereignPi · Edge Compute
                  </div>
                  <h2 className="text-xl font-bold text-white">Edge AI Server — Governance Pipeline</h2>
                </div>
              </div>
              <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/5 transition-colors">
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            <div className="p-6 space-y-8">
              {/* 6-Stage Pipeline */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">
                  On-Device AI Governance Pipeline — 6 Stages
                </div>
                <div className="space-y-2">
                  {PIPELINE.map((stage, i) => (
                    <div key={stage.step} className="flex items-stretch gap-3">
                      {/* Step number + connector */}
                      <div className="flex flex-col items-center shrink-0">
                        <div className={`w-7 h-7 rounded-full border ${stage.border} ${stage.bg} flex items-center justify-center`}>
                          <span className={`text-[9px] font-mono font-bold ${stage.color}`}>{stage.step}</span>
                        </div>
                        {i < PIPELINE.length - 1 && (
                          <div className="w-px flex-1 bg-border/30 my-1" />
                        )}
                      </div>
                      {/* Content */}
                      <div className={`flex-1 mb-${i < PIPELINE.length - 1 ? "2" : "0"} rounded-xl border ${stage.border} ${stage.bg} p-3`}>
                        <div className="flex items-center justify-between mb-1">
                          <span className={`text-sm font-semibold ${stage.color}`}>{stage.label}</span>
                          <span className="text-[9px] font-mono border border-border/40 px-1.5 py-0.5 rounded text-muted-foreground/50">
                            {stage.tag}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground/70 leading-relaxed mb-2">{stage.desc}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {stage.chips.map(c => (
                            <span key={c} className="text-[9px] font-mono px-1.5 py-0.5 bg-card/60 border border-border/40 text-muted-foreground/60 rounded">
                              {c}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Hardware Specs */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  Hardware Profile — DOE Fleet Node
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {HARDWARE_SPECS.map(s => (
                    <div key={s.label} className="bg-card/30 border border-border/40 rounded-xl p-3">
                      <div className="text-[9px] font-mono text-muted-foreground/40 uppercase tracking-wide mb-1">{s.label}</div>
                      <div className="text-xs font-mono font-bold text-foreground/80">{s.val}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* FAM Coverage */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  Invention Family Coverage
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {FAM_COVERAGE.map(f => (
                    <div key={f.tag} className="bg-card/30 border border-border/50 rounded-xl p-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-mono font-bold bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded">{f.tag}</span>
                        <span className="text-[9px] font-mono text-muted-foreground/40">{f.ref}</span>
                      </div>
                      <div className="text-xs font-semibold text-foreground/80 mb-2 leading-tight">{f.title}</div>
                      <div className="flex flex-wrap gap-1">
                        {f.chips.map(c => (
                          <span key={c} className="text-[9px] font-mono px-1.5 py-0.5 bg-card border border-border/50 text-muted-foreground/60 rounded">
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Edge Platform Options */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  Edge Platform Options — hardware that runs the on-device governance pipeline
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* SovereignPi — primary */}
                  <div className="bg-card/30 border border-cyan-500/30 rounded-xl p-4 relative overflow-hidden">
                    <div className="absolute top-2 right-2 text-[8px] font-mono uppercase tracking-widest text-cyan-400/60 bg-cyan-500/10 px-1.5 py-0.5 rounded">Primary</div>
                    <div className="flex items-center gap-2 mb-2">
                      <Cpu className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span className="text-xs font-mono font-bold text-cyan-300">SovereignPi</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground/70 leading-relaxed mb-2">
                      Raspberry Pi 5 / CM5 · GP-RTOS · Nucleus KISS codec.
                      Connects to Mac or Windows Hub via LAN. Used by all current field deployments.
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {["install-field-agent.sh", "GP-RTOS", "Cortex-A76", "8 GB LPDDR5"].map(c => (
                        <span key={c} className="text-[9px] font-mono px-1.5 py-0.5 bg-cyan-500/10 border border-cyan-500/20 text-cyan-300/70 rounded">{c}</span>
                      ))}
                    </div>
                  </div>

                  {/* Mac Mini edge */}
                  <div className="bg-card/30 border border-violet-500/25 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Apple className="w-4 h-4 text-violet-400 shrink-0" />
                      <span className="text-xs font-mono font-bold text-violet-300">Mac Mini M4 — Edge Agent</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground/70 leading-relaxed mb-2">
                      16 GB unified memory · runs the Node.js field encoder, Nucleus codec, and VeriGate gate pipeline.
                      Reports receipts to Mac Hub <em>or</em> Windows Hub — OS-agnostic connection.
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {["install-field-agent.sh", "NODE_ROLE=field", "HUB_URL=<hub-ip>:8080", "→ any Hub"].map(c => (
                        <span key={c} className="text-[9px] font-mono px-1.5 py-0.5 bg-violet-500/10 border border-violet-500/20 text-violet-300/70 rounded">{c}</span>
                      ))}
                    </div>
                  </div>

                  {/* Windows edge agent */}
                  <div className="bg-card/30 border border-blue-500/25 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Monitor className="w-4 h-4 text-blue-400 shrink-0" />
                      <span className="text-xs font-mono font-bold text-blue-300">Windows PC — Edge Agent</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground/70 leading-relaxed mb-2">
                      Windows 10 / 11 · 8 GB+ RAM · same Node.js field-encoder pipeline.
                      For Windows shops that have no Raspberry Pi hardware — pairs with a Windows Hub.
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {["start-windows-hub.ps1", "NODE_ROLE=field", "HUB_URL=<hub-ip>:8080", "→ Windows Hub"].map(c => (
                        <span key={c} className="text-[9px] font-mono px-1.5 py-0.5 bg-blue-500/10 border border-blue-500/20 text-blue-300/70 rounded">{c}</span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Fleet topology note */}
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex items-start gap-2 bg-card/20 border border-border/30 rounded-xl px-4 py-3">
                    <Network className="w-4 h-4 text-muted-foreground/40 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-[10px] font-mono font-bold text-foreground/60 mb-1">Your Mac Setup (unchanged)</div>
                      <p className="text-[10px] text-muted-foreground/55 leading-relaxed">
                        MacBook Pro M5 Hub + Mac Mini + SovereignPi fleet. Isolated from Windows deployments — different network, different chain namespace.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 bg-card/20 border border-border/30 rounded-xl px-4 py-3">
                    <Server className="w-4 h-4 text-muted-foreground/40 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-[10px] font-mono font-bold text-foreground/60 mb-1">Windows User Setup</div>
                      <p className="text-[10px] text-muted-foreground/55 leading-relaxed">
                        Windows Hub + SovereignPi fleet is the standard path. Windows PC edge agents are optional for sites with no Pi hardware. Mac Mini can also be a Windows-Hub edge node.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* RTOS Posture Note */}
              <div className="flex items-start gap-2 bg-amber-500/5 border border-amber-500/20 rounded-xl px-4 py-3">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <p className="text-xs text-muted-foreground/70 leading-relaxed">
                  <strong className="text-amber-300">RTOS posture:</strong> Portability proven on FreeRTOS POSIX simulator (5/5 PASS). On-target WCET timing and independent certification are the customer deployment step — no flight-cert claim is made.
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
