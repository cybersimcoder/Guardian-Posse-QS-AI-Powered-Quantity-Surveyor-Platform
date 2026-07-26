/**
 * Pi³ × SpiderClaw™ × MINT OT/IT Governance Modal
 *
 * Full-stack edge governance brief:
 *   Pi Cubed™ field agents run SpiderClaw™ and report signed telemetry to the
 *   Nucleus Testbed hub. MINT™ (FAM-MNT) governs the Layer 3 distribution
 *   switch the Pi nodes communicate through — issuing 8 cryptographic receipts
 *   per epoch with no agent on the switch and no firmware change required.
 *   Air-gap relay extends the chain to submarines and sub-sea installations.
 *
 * Patent chains:
 *   FAM-PCT  GP-#1264–#1271  (Pi Cubed™ Telemetry)
 *   FAM-SC2  GP-#1255–#1263  (SpiderClaw™ V2)
 *   FAM-MNT  GP-#1219–#1226  (MINT™ L3 Switch Governance)
 */

import { AnimatePresence, motion } from "framer-motion";
import {
  X, Cpu, Radio, Server, Shield, Activity,
  Zap, ChevronRight, ArrowRight, Network, Layers,
  Satellite, Database,
} from "lucide-react";

interface Props { open: boolean; onClose: () => void; }

// ── Architecture nodes ────────────────────────────────────────────────────────
const ARCH = [
  { icon: Cpu,      label: "Pi Field Agents",      sub: "OT sensors · SCADA · endpoints",   color: "text-emerald-400 bg-emerald-400/10 border-emerald-400/30" },
  { icon: Layers,   label: "MINT™ L3 Governance",  sub: "Switch config · VLAN · firmware",   color: "text-teal-400   bg-teal-400/10   border-teal-400/30"   },
  { icon: Radio,    label: "Pi Relay Gateway",      sub: "Cache · verify · forward",          color: "text-amber-400  bg-amber-400/10  border-amber-400/30"  },
  { icon: Server,   label: "Nucleus Hub",           sub: "SSE · DB audit · epoch receipts",  color: "text-violet-400 bg-violet-400/10 border-violet-400/30" },
  { icon: Database, label: "DARPA / DoD",           sub: "Edge AI evidence chain",           color: "text-sky-400    bg-sky-400/10    border-sky-400/30"    },
];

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
    icon: Layers,
    color: "teal",
    title: "MINT™ L3 Switch Governance",
    subtitle: "FAM-MNT GP-#1219–#1226",
    body: "MINT sits adjacent to the Layer 3 distribution switch the Pi nodes communicate through. It polls via SNMP v3 / SSH / REST and issues 8 cryptographic receipts per epoch — config state, VLAN routing, segment changes, firmware version, relay egress. No agent on the switch, no firmware change required.",
    bullets: ["SNMP v3 / SSH / REST — any vendor", "8 chain receipts per epoch", "ISA/IEC 62443 · NERC CIP · CMMC L2"],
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
    subtitle: "GP-#1265 PCTRG · MNTRL-CR",
    body: "Relay Pis act as verification hops between field nodes and the Nucleus Hub. MINT's MNTRL-CR receipt covers every relay egress batch — the same GP relay credential that governs telemetry also governs switch egress, unifying both chains.",
    bullets: ["Local packet cache on outage", "MNTRL-CR seals every egress batch", "HMAC keyed per node at install"],
  },
  {
    icon: Server,
    color: "violet",
    title: "Nucleus Testbed Hub",
    subtitle: "GP-#1266 PCTHB · DARPA Edge",
    body: "The Nucleus API server aggregates Pi telemetry AND MINT switch receipts, verifies every CRTA chain, and broadcasts live via SSE. One dashboard — field agents, switch governance, relay egress — all under a single evidence chain.",
    bullets: ["SSE broadcast to dashboard", "Pi + MINT chains unified", "Epoch receipt notarization"],
  },
  {
    icon: Satellite,
    color: "cyan",
    title: "Submarine & Sub-Sea Deployment",
    subtitle: "GP-#1270 Air-Gap Relay",
    body: "Pi nodes and MINT agents on submarines or sub-sea infrastructure cache signed packets indefinitely during disconnect and flush on reconnect — preserving the full chain from depth to shore. Same architecture as above, no cloud dependency.",
    bullets: ["Air-gap cache — no cloud needed", "Pi + MINT chain integrity across disconnect", "Classified-network compatible"],
  },
  {
    icon: Network,
    color: "rose",
    title: "OT/IT Sovereignty Bridge",
    subtitle: "GP-#1269 PCTOT · MNTOB-CR",
    body: "MINT's MNTOB-CR boundary gate and the Pi OT/IT Bridge together cryptographically unify the IDMZ crossing — every L4↔L3 boundary event is receipted and every OT field event is signed. One chain covers the full purdue model stack.",
    bullets: ["MNTOB-CR IDMZ boundary gate", "Pi CRTA covers L0–L2 field layer", "Full Purdue model evidence chain"],
  },
];

// ── Color map ─────────────────────────────────────────────────────────────────
const COLOR: Record<string, { bg: string; border: string; text: string; dot: string }> = {
  emerald: { bg: "bg-emerald-400/8", border: "border-emerald-400/25", text: "text-emerald-400", dot: "bg-emerald-400" },
  teal:    { bg: "bg-teal-400/8",    border: "border-teal-400/25",    text: "text-teal-400",    dot: "bg-teal-400"    },
  sky:     { bg: "bg-sky-400/8",     border: "border-sky-400/25",     text: "text-sky-400",     dot: "bg-sky-400"     },
  amber:   { bg: "bg-amber-400/8",   border: "border-amber-400/25",   text: "text-amber-400",   dot: "bg-amber-400"   },
  violet:  { bg: "bg-violet-400/8",  border: "border-violet-400/25",  text: "text-violet-400",  dot: "bg-violet-400"  },
  cyan:    { bg: "bg-cyan-400/8",    border: "border-cyan-400/25",    text: "text-cyan-400",    dot: "bg-cyan-400"    },
  rose:    { bg: "bg-rose-400/8",    border: "border-rose-400/25",    text: "text-rose-400",    dot: "bg-rose-400"    },
};

// ── Patent chains ─────────────────────────────────────────────────────────────
const FAM_PCT = [
  { gp: "GP-#1264", code: "PCTFA",    title: "Pi Cubed Field Agent" },
  { gp: "GP-#1265", code: "PCTRG",    title: "Pi Cubed Relay Gateway" },
  { gp: "GP-#1266", code: "PCTHB",    title: "Pi Cubed Hub Aggregator" },
  { gp: "GP-#1267", code: "PCTCA",    title: "Pi Cubed CRTA Attestation" },
  { gp: "GP-#1268", code: "PCTSH",    title: "Pi Cubed Sovereignty Hop" },
  { gp: "GP-#1269", code: "PCTOT",    title: "Pi Cubed OT/IT Bridge" },
  { gp: "GP-#1270", code: "PCTAG",    title: "Pi Cubed Air-Gap Relay" },
  { gp: "GP-#1271", code: "PCTSD-CR", title: "FAM-PCT Sovereign Dispatch" },
];

const FAM_MNT = [
  { gp: "GP-#1219", code: "MNTLS-CR", title: "Network Layer Sovereignty Receipt" },
  { gp: "GP-#1220", code: "MNTVR-CR", title: "VLAN Routing Attestation" },
  { gp: "GP-#1221", code: "MNTOB-CR", title: "OT/IT Boundary Attestation" },
  { gp: "GP-#1222", code: "MNTSC-CR", title: "Segment Change Receipt" },
  { gp: "GP-#1223", code: "MNTRL-CR", title: "Relay Egress Receipt" },
  { gp: "GP-#1224", code: "MNTAR-CR", title: "Asset Registration Receipt" },
  { gp: "GP-#1225", code: "MNTFW-CR", title: "Firmware Sovereignty Receipt" },
  { gp: "GP-#1226", code: "MNTSD-CR", title: "MINT Sovereignty Declaration" },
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
                    Pi³ <span className="text-primary">×</span> SpiderClaw™{" "}
                    <span className="text-teal-400">×</span> MINT™
                    <span className="ml-2 text-xs font-mono text-muted-foreground font-normal tracking-widest uppercase">OT/IT Governance</span>
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5 font-mono">
                    FAM-PCT GP-#1264–#1271 · FAM-SC2 GP-#1255–#1263 · FAM-MNT GP-#1219–#1226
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
                  <span className="font-bold text-primary">The full stack:</span> a Raspberry Pi plugs into the OT/IT network.
                  SpiderClaw™ activates as the local AI governance agent on the Pi.{" "}
                  <span className="font-bold text-teal-400">MINT™ governs the Layer 3 switch</span> the Pi communicates through —
                  issuing 8 cryptographic receipts per epoch with no agent on the switch hardware.
                  Everything flows to the Nucleus Hub. The same architecture works on a submarine,
                  in a classified enclave, or behind an air gap.{" "}
                  <span className="font-bold text-white">Small device. Super server power. DARPA-grade evidence chain.</span>
                </p>
              </div>

              {/* Architecture flow */}
              <div>
                <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Full Architecture Flow</h3>
                <div className="flex flex-wrap items-start gap-2">
                  {ARCH.map((node, i) => (
                    <div key={node.label} className="flex items-center gap-2">
                      <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-mono ${node.color}`}>
                        <node.icon className="w-4 h-4 shrink-0" />
                        <div>
                          <div className="font-bold">{node.label}</div>
                          <div className="opacity-70 text-[10px]">{node.sub}</div>
                        </div>
                      </div>
                      {i < ARCH.length - 1 && <ArrowRight className="w-4 h-4 text-muted-foreground/40 shrink-0" />}
                    </div>
                  ))}
                </div>
                {/* Sub-sea branch */}
                <div className="mt-3 pl-8 flex items-center gap-2">
                  <div className="w-px h-5 bg-border/40 ml-[-20px]" />
                </div>
                <div className="flex items-center gap-2 pl-8">
                  <div className="w-6 h-px bg-border/40" />
                  <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-cyan-400/30 bg-cyan-400/8 text-xs font-mono text-cyan-400">
                    <Satellite className="w-4 h-4 shrink-0" />
                    <div>
                      <div className="font-bold">Sub-Sea / Sub Branch</div>
                      <div className="opacity-70 text-[10px]">Air-gap cache → flush on reconnect · full chain preserved</div>
                    </div>
                  </div>
                </div>

                {/* MINT governance layer callout */}
                <div className="mt-4 rounded-lg border border-teal-400/25 bg-teal-400/5 px-4 py-3 flex items-start gap-3">
                  <Layers className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-foreground/75 leading-relaxed">
                    <span className="font-bold text-teal-400">MINT™ sits at the switch layer.</span>{" "}
                    Every Pi packet that traverses the L3 switch is governed at both ends — the Pi signs the telemetry,
                    MINT receipts the routing and config state of the switch it travels through.
                    MNTRL-CR seals every relay egress batch, closing the chain from field sensor to Nucleus Hub with zero gaps.
                  </p>
                </div>
              </div>

              {/* Capability cards grid */}
              <div>
                <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Capabilities</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {CAPABILITIES.map(cap => {
                    const c = COLOR[cap.color];
                    return (
                      <div key={cap.title} className={`rounded-xl border p-4 ${c.bg} ${c.border}`}>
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
                      The Nucleus Testbed answers a core DARPA challenge: server-grade AI governance in a 5W ARM device.
                      Each Pi runs SpiderClaw™ locally (Ollama + PCM compression). MINT governs the network layer with no
                      switch-side agent. The CRTA + MNTLS/MNTRL chains ARE the intelligence — no raw telemetry upstream.
                      On a submarine: packets cache during dive, flush on surface, chain is complete. Small device. Super server posture.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {["PCM compression on-device", "Ollama local inference", "CRTA + MINT = full chain", "No raw telemetry upstream", "Sub-sea air-gap ready", "SNMP/SSH no fw change"].map(t => (
                        <span key={t} className="text-[10px] font-mono px-2 py-1 rounded bg-amber-400/10 border border-amber-400/20 text-amber-300">{t}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Patent chains — two columns */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                    FAM-PCT · Pi Cubed™
                  </h3>
                  <div className="space-y-1.5">
                    {FAM_PCT.map(p => (
                      <div key={p.gp} className="flex items-center gap-3 px-3 py-2 rounded-lg border border-border/40 bg-card/30">
                        <span className="text-[10px] font-mono text-primary w-20 shrink-0">{p.gp}</span>
                        <span className="text-[10px] font-mono text-muted-foreground w-20 shrink-0">{p.code}</span>
                        <span className="text-xs text-foreground/70 truncate">{p.title}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-400 shrink-0" />
                    FAM-MNT · MINT™ L3 Governance
                  </h3>
                  <div className="space-y-1.5">
                    {FAM_MNT.map(p => (
                      <div key={p.gp} className="flex items-center gap-3 px-3 py-2 rounded-lg border border-teal-400/15 bg-teal-400/5">
                        <span className="text-[10px] font-mono text-teal-400 w-20 shrink-0">{p.gp}</span>
                        <span className="text-[10px] font-mono text-muted-foreground w-20 shrink-0">{p.code}</span>
                        <span className="text-xs text-foreground/70 truncate">{p.title}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <p className="text-[10px] text-muted-foreground/60 font-mono italic -mt-4">
                Patent application in preparation · All inventions disclosure-ready
              </p>

              {/* CTAs */}
              <div className="flex flex-wrap gap-3 pb-2">
                <a href="/pi-telemetry" className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary/15 border border-primary/35 text-primary font-bold rounded-lg hover:bg-primary/25 transition-all font-mono text-xs uppercase tracking-widest">
                  <Activity className="w-4 h-4" />
                  Pi Cubed™ Telemetry
                </a>
                <a href="/mint-networking" className="inline-flex items-center gap-2 px-5 py-2.5 bg-teal-400/10 border border-teal-400/30 text-teal-400 font-bold rounded-lg hover:bg-teal-400/20 transition-all font-mono text-xs uppercase tracking-widest">
                  <Layers className="w-4 h-4" />
                  MINT™ Networking
                </a>
                <a href="/spiderclaw-v2" className="inline-flex items-center gap-2 px-5 py-2.5 bg-sky-400/10 border border-sky-400/30 text-sky-400 font-bold rounded-lg hover:bg-sky-400/20 transition-all font-mono text-xs uppercase tracking-widest">
                  <Shield className="w-4 h-4" />
                  SpiderClaw™ V2
                </a>
                <a href="/guardianposse-grid/atombeam-testbed" className="inline-flex items-center gap-2 px-5 py-2.5 bg-violet-400/10 border border-violet-400/30 text-violet-400 font-bold rounded-lg hover:bg-violet-400/20 transition-all font-mono text-xs uppercase tracking-widest">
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
