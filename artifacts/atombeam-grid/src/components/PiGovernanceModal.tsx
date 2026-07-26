/**
 * Pi³ × SpiderClaw™ OT/IT Governance Modal
 *
 * Full-screen capability brief: Raspberry Pi field agents plug into OT/IT
 * networks, run SpiderClaw™ as the local governance agent, and report signed
 * telemetry to the Nucleus Testbed hub. Extends to submarine / sub-sea
 * environments via air-gap relay (no cloud dependency).
 *
 * Patent chain: FAM-PCT GP-#1264–#1271 (Pi Cubed™ Telemetry)
 *               FAM-SC2 GP-#1255–#1263 (SpiderClaw™ V2)
 */

import { AnimatePresence, motion } from "framer-motion";
import {
  X, Cpu, Radio, Server, Shield, Wifi, Activity, Lock,
  Zap, ChevronRight, Globe, ArrowRight, Network, Layers,
  Satellite, Database, AlertTriangle, CheckCircle2,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────
interface Props {
  open: boolean;
  onClose: () => void;
}

// ── Capability cards ──────────────────────────────────────────────────────────
const CAPABILITIES = [
  {
    icon: Cpu,
    color: "emerald",
    title: "Pi Cubed™ Field Agent",
    subtitle: "GP-#1264 PCTFA",
    body: "A Raspberry Pi (or any ARM64 device) that installs in minutes, joins the OT/IT network, and immediately begins signing telemetry with a per-epoch SHA-256 CRTA chain. Zero cloud dependency — the node is sovereign from boot.",
    bullets: ["Per-packet CRTA hash chain", "Epoch-gated signing key", "systemd service — auto-restarts"],
  },
  {
    icon: Shield,
    color: "sky",
    title: "SpiderClaw™ On-Pi",
    subtitle: "FAM-SC2 GP-#1255–#1263",
    body: "SpiderClaw™ V2 runs directly on the Pi as the local AI governance agent. It monitors software rollout, access patterns, web vitals, and code-gen events — all receipted via the Nucleus chain. One install, full chain governance at the edge.",
    bullets: ["Local AI inference (Ollama)", "Deploy + access governance receipts", "PQC-ready ML-DSA-65 signing"],
  },
  {
    icon: Radio,
    color: "amber",
    title: "Pi Relay Gateway",
    subtitle: "GP-#1265 PCTRG",
    body: "Relay Pis act as verification hops between field nodes and the Nucleus Hub. They cache packets locally during upstream disconnect and flush on reconnect — no telemetry loss even across network failures.",
    bullets: ["Local packet cache on outage", "Flush-on-reconnect integrity", "HMAC keyed per node at install"],
  },
  {
    icon: Server,
    color: "violet",
    title: "Nucleus Testbed Hub",
    subtitle: "GP-#1266 PCTHB · DARPA Edge",
    body: "The Nucleus API server aggregates all Pi node streams, verifies each CRTA chain, and broadcasts live via SSE. This IS the DARPA edge-AI story: a Raspberry Pi cluster running governance at server scale — small device, super server power.",
    bullets: ["SSE broadcast to dashboard", "Full audit trail in Postgres", "Epoch receipt notarization"],
  },
  {
    icon: Satellite,
    color: "cyan",
    title: "Submarine & Sub-Sea Deployment",
    subtitle: "GP-#1270 Air-Gap Relay",
    body: "Pi nodes on submarines or sub-sea infrastructure have no reliable cloud link. The air-gap relay protocol caches signed packets indefinitely, flushes on surface or reconnect, and preserves the full chain — command provenance from depth to shore.",
    bullets: ["Air-gap relay — no cloud needed", "Chain integrity across disconnect", "Classified-network compatible"],
  },
  {
    icon: Network,
    color: "rose",
    title: "OT/IT Sovereignty Bridge",
    subtitle: "GP-#1269 PCTOT",
    body: "Dual-domain telemetry sovereignty bridges operational technology (PLCs, sensors, SCADA) and enterprise IT (AD, SIEM, web) into one cryptographically unified evidence chain. Every domain event gets a receipt. No gap between the field and the office.",
    bullets: ["SCADA + enterprise IT unified", "CRTA receipt per domain event", "ICS/OT anomaly detection"],
  },
];

// ── Architecture nodes ────────────────────────────────────────────────────────
const ARCH = [
  { icon: Cpu,    label: "Pi Field Agents",    sub: "OT sensors · SCADA · endpoints",  color: "text-emerald-400 bg-emerald-400/10 border-emerald-400/30" },
  { icon: Radio,  label: "Pi Relay Gateway",   sub: "Cache · verify · forward",         color: "text-amber-400  bg-amber-400/10  border-amber-400/30"  },
  { icon: Server, label: "Nucleus Hub",        sub: "SSE · DB audit · epoch receipts",  color: "text-violet-400 bg-violet-400/10 border-violet-400/30" },
  { icon: Database, label: "DARPA / DoD",      sub: "Edge AI evidence chain",           color: "text-sky-400    bg-sky-400/10    border-sky-400/30"    },
];

const COLOR: Record<string, { bg: string; border: string; text: string; dot: string }> = {
  emerald: { bg: "bg-emerald-400/8", border: "border-emerald-400/25", text: "text-emerald-400", dot: "bg-emerald-400" },
  sky:     { bg: "bg-sky-400/8",     border: "border-sky-400/25",     text: "text-sky-400",     dot: "bg-sky-400"     },
  amber:   { bg: "bg-amber-400/8",   border: "border-amber-400/25",   text: "text-amber-400",   dot: "bg-amber-400"   },
  violet:  { bg: "bg-violet-400/8",  border: "border-violet-400/25",  text: "text-violet-400",  dot: "bg-violet-400"  },
  cyan:    { bg: "bg-cyan-400/8",    border: "border-cyan-400/25",    text: "text-cyan-400",    dot: "bg-cyan-400"    },
  rose:    { bg: "bg-rose-400/8",    border: "border-rose-400/25",    text: "text-rose-400",    dot: "bg-rose-400"    },
};

const PATENTS = [
  { gp: "GP-#1264", code: "PCTFA",    title: "Pi Cubed Field Agent" },
  { gp: "GP-#1265", code: "PCTRG",    title: "Pi Cubed Relay Gateway" },
  { gp: "GP-#1266", code: "PCTHB",    title: "Pi Cubed Hub Aggregator" },
  { gp: "GP-#1267", code: "PCTCA",    title: "Pi Cubed CRTA Attestation" },
  { gp: "GP-#1268", code: "PCTSH",    title: "Pi Cubed Sovereignty Hop" },
  { gp: "GP-#1269", code: "PCTOT",    title: "Pi Cubed OT/IT Bridge" },
  { gp: "GP-#1270", code: "PCTAG",    title: "Pi Cubed Air-Gap Relay" },
  { gp: "GP-#1271", code: "PCTSD-CR", title: "FAM-PCT Sovereign Dispatch" },
];

// ── Modal ─────────────────────────────────────────────────────────────────────
export function PiGovernanceModal({ open, onClose }: Props) {
  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Panel */}
          <motion.div
            key="panel"
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            className="fixed inset-x-0 bottom-0 md:inset-4 z-50 bg-[#080b0d] border border-border/60 rounded-t-2xl md:rounded-2xl overflow-hidden flex flex-col max-h-[96vh]"
            style={{ boxShadow: "0 0 80px 0 rgba(0,200,160,0.08), 0 32px 80px -20px rgba(0,0,0,0.9)" }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border/50 bg-[#0a0e12] shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center">
                  <Cpu className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-base text-white leading-none">
                    Pi³ <span className="text-primary">×</span> SpiderClaw™
                    <span className="ml-2 text-xs font-mono text-muted-foreground font-normal tracking-widest uppercase">OT/IT Governance</span>
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5 font-mono">
                    FAM-PCT GP-#1264–#1271 · FAM-SC2 GP-#1255–#1263 · Nucleus Testbed
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground hover:text-white transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable body */}
            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-8">

              {/* Hero statement */}
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-5">
                <p className="text-sm text-foreground/90 leading-relaxed">
                  <span className="font-bold text-primary">The vision:</span> a Raspberry Pi plugs into any OT or IT network.
                  SpiderClaw™ activates as the local governance agent. Every event — sensor read, software rollout,
                  access attempt, AI inference — gets a cryptographic CRTA receipt and flows upstream to the Nucleus Hub.
                  The same architecture works on a submarine, in a classified enclave, or behind an air gap.
                  <span className="font-bold text-white"> Small device. Super server power. DARPA-grade evidence chain.</span>
                </p>
              </div>

              {/* Architecture flow */}
              <div>
                <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Architecture Flow</h3>
                <div className="flex flex-wrap items-center gap-2">
                  {ARCH.map((node, i) => (
                    <div key={node.label} className="flex items-center gap-2">
                      <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-mono ${node.color}`}>
                        <node.icon className="w-4 h-4 shrink-0" />
                        <div>
                          <div className="font-bold">{node.label}</div>
                          <div className="opacity-70 text-[10px]">{node.sub}</div>
                        </div>
                      </div>
                      {i < ARCH.length - 1 && (
                        <ArrowRight className="w-4 h-4 text-muted-foreground/40 shrink-0" />
                      )}
                    </div>
                  ))}
                </div>
                {/* Sub-sea branch */}
                <div className="mt-3 flex items-center gap-2 pl-2">
                  <div className="w-px h-6 bg-border/40 ml-6" />
                </div>
                <div className="flex items-center gap-2 pl-8">
                  <div className="w-6 h-px bg-border/40" />
                  <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-cyan-400/30 bg-cyan-400/8 text-xs font-mono text-cyan-400">
                    <Satellite className="w-4 h-4 shrink-0" />
                    <div>
                      <div className="font-bold">Sub-Sea / Sub Branch</div>
                      <div className="opacity-70 text-[10px]">Air-gap cache → flush on reconnect</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Capability cards grid */}
              <div>
                <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Capabilities</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {CAPABILITIES.map(cap => {
                    const c = COLOR[cap.color];
                    return (
                      <div
                        key={cap.title}
                        className={`rounded-xl border p-4 ${c.bg} ${c.border}`}
                      >
                        <div className="flex items-start gap-3 mb-3">
                          <div className={`p-2 rounded-lg ${c.bg} border ${c.border} shrink-0`}>
                            <cap.icon className={`w-4 h-4 ${c.text}`} />
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-white">{cap.title}</div>
                            <div className={`text-[10px] font-mono ${c.text} uppercase tracking-wider`}>{cap.subtitle}</div>
                          </div>
                        </div>
                        <p className="text-xs text-foreground/75 leading-relaxed mb-3">{cap.body}</p>
                        <ul className="space-y-1">
                          {cap.bullets.map(b => (
                            <li key={b} className="flex items-center gap-2 text-xs text-foreground/60">
                              <span className={`w-1.5 h-1.5 rounded-full ${c.dot} shrink-0`} />
                              {b}
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* DARPA callout */}
              <div className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-5">
                <div className="flex items-start gap-3">
                  <Zap className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-sm text-amber-400 mb-1">DARPA / DoD Edge AI Thesis</div>
                    <p className="text-xs text-foreground/80 leading-relaxed">
                      The Nucleus Testbed answers a core DARPA challenge: how do you get server-grade AI governance
                      into a 5W ARM device? Answer — you don't move the data center to the edge.
                      You move the <em>evidence chain</em>. Each Pi runs SpiderClaw™ locally (Ollama + PCM compression),
                      produces machine-signed receipts, and the Nucleus Hub aggregates truth without ever needing
                      raw telemetry upstream. The chain IS the intelligence. Small device. Super server posture.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {["PCM compression on-device", "Ollama local inference", "CRTA receipt = the audit", "No raw telemetry upstream", "Sub-sea air-gap ready"].map(t => (
                        <span key={t} className="text-[10px] font-mono px-2 py-1 rounded bg-amber-400/10 border border-amber-400/20 text-amber-300">
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Patent chain */}
              <div>
                <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Patent Chain — FAM-PCT</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PATENTS.map(p => (
                    <div key={p.gp} className="flex items-center gap-3 px-3 py-2 rounded-lg border border-border/40 bg-card/30">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                      <div className="flex-1 min-w-0">
                        <span className="text-[10px] font-mono text-primary mr-2">{p.gp}</span>
                        <span className="text-[10px] font-mono text-muted-foreground">{p.code}</span>
                        <div className="text-xs text-foreground/70 truncate">{p.title}</div>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] text-muted-foreground/60 mt-2 font-mono italic">
                  Patent application in preparation · All inventions disclosure-ready
                </p>
              </div>

              {/* CTAs */}
              <div className="flex flex-wrap gap-3 pb-2">
                <a
                  href="/pi-telemetry"
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary/15 border border-primary/35 text-primary font-bold rounded-lg hover:bg-primary/25 transition-all font-mono text-xs uppercase tracking-widest"
                >
                  <Activity className="w-4 h-4" />
                  Pi Cubed™ Telemetry
                </a>
                <a
                  href="/spiderclaw-v2"
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-sky-400/10 border border-sky-400/30 text-sky-400 font-bold rounded-lg hover:bg-sky-400/20 transition-all font-mono text-xs uppercase tracking-widest"
                >
                  <Shield className="w-4 h-4" />
                  SpiderClaw™ V2
                </a>
                <a
                  href="/guardianposse-grid/atombeam-testbed"
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-violet-400/10 border border-violet-400/30 text-violet-400 font-bold rounded-lg hover:bg-violet-400/20 transition-all font-mono text-xs uppercase tracking-widest"
                >
                  <Server className="w-4 h-4" />
                  Nucleus Testbed
                </a>
              </div>

            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
