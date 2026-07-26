/**
 * Drone Swarm × Car Mesh × GP-RTOS — Persistent Governance Network Modal
 *
 * Architecture story:
 *   Drone nodes run GP-RTOS for hard real-time flight + governance tasks.
 *   Every inter-drone RF link, relay handoff, and spectrum usage is receipted
 *   via FAM-DAC (GP-#1203–#1210).  Cars act as mobile ground relay nodes —
 *   the Amazon Sidewalk pattern applied to military / civil mesh: if drone-to-
 *   drone RF breaks, the car mesh picks up the chain and forwards signed packets
 *   to the Pi ground hub, then on to Nucleus and the Drone Command Hub.
 *   The chain never drops — it hops, caches, and flushes.
 *
 * Patent / chain coverage:
 *   FAM-DAC  GP-#1203–#1210   Drone Autonomous Communications Chain
 *   FAM-DRG  GP-#485–#488     Drone & UAS Operational Governance
 *   FAM-ISR  GP-#497–#500     ISR Intelligence Chain
 *   FAM-CTF  GP-#1211–#1218   Character of True Friendship (agent alignment)
 *   FAM-QPCM GP-#1141–#1150   PCM^RTOS Governance Kernel
 *
 * STRICT-HONESTY on RTOS:
 *   Portability precondition proven on host (FreeRTOS POSIX simulator, 5/5 PASS).
 *   On-target VxWorks / SafeRTOS integration and flight-cert are partner-owned.
 */

import { AnimatePresence, motion } from "framer-motion";
import {
  X, Radio, Navigation, Cpu, Car, Wifi, Server,
  Activity, Zap, ArrowRight, Signal, Timer,
  Shield, Eye, AlertTriangle, Layers, Database,
  RefreshCw, Lock,
} from "lucide-react";

interface Props { open: boolean; onClose: () => void; }

// ── Color map ─────────────────────────────────────────────────────────────────
const C = {
  cyan:    { bg: "bg-cyan-400/8",    border: "border-cyan-400/25",    text: "text-cyan-400",    dot: "bg-cyan-400"    },
  amber:   { bg: "bg-amber-400/8",   border: "border-amber-400/25",   text: "text-amber-400",   dot: "bg-amber-400"   },
  violet:  { bg: "bg-violet-400/8",  border: "border-violet-400/25",  text: "text-violet-400",  dot: "bg-violet-400"  },
  indigo:  { bg: "bg-indigo-400/8",  border: "border-indigo-400/25",  text: "text-indigo-400",  dot: "bg-indigo-400"  },
  emerald: { bg: "bg-emerald-400/8", border: "border-emerald-400/25", text: "text-emerald-400", dot: "bg-emerald-400" },
  sky:     { bg: "bg-sky-400/8",     border: "border-sky-400/25",     text: "text-sky-400",     dot: "bg-sky-400"     },
  rose:    { bg: "bg-rose-400/8",    border: "border-rose-400/25",    text: "text-rose-400",    dot: "bg-rose-400"    },
};

// ── Architecture nodes ────────────────────────────────────────────────────────
const ARCH = [
  { icon: Navigation, label: "Drone Swarm",      sub: "GP-RTOS · FAM-DAC",       color: "text-cyan-400   bg-cyan-400/10   border-cyan-400/30"   },
  { icon: Car,        label: "Car Mesh Nodes",   sub: "Mobile relay · CRTA hop",  color: "text-amber-400  bg-amber-400/10  border-amber-400/30"  },
  { icon: Cpu,        label: "Pi Ground Hub",    sub: "Aggregate · verify · sign", color: "text-emerald-400 bg-emerald-400/10 border-emerald-400/30" },
  { icon: Server,     label: "Nucleus Hub",      sub: "SSE · audit · receipts",   color: "text-violet-400 bg-violet-400/10 border-violet-400/30" },
  { icon: Eye,        label: "Drone Command",    sub: "DACAC · ISR · FAM-DRG",    color: "text-sky-400    bg-sky-400/10    border-sky-400/30"    },
];

// ── Sidewalk analogy breakdown ────────────────────────────────────────────────
const SIDEWALK_LAYERS = [
  {
    icon: Navigation,
    color: "text-cyan-400 bg-cyan-400/10 border-cyan-400/30",
    layer: "Drone-to-Drone RF Mesh",
    analog: "Sidewalk Ring devices",
    desc: "Drones relay CRTA-signed packets directly to each other over encrypted RF. Every hop is DACML-CR receipted — bilateral before any data exchange. If a node drops, adjacent drones re-route. The chain does not break.",
  },
  {
    icon: Car,
    color: "text-amber-400 bg-amber-400/10 border-amber-400/30",
    layer: "Car Mobile Ground Relay",
    analog: "Sidewalk Bridge devices",
    desc: "Cars on the ground carry GP relay credentials. When drones are below RF horizon or spectrum is contested, cars pick up the mesh and forward signed packets via LTE/5G/V2X. Mobile coverage — wherever the car is, the chain can reach.",
  },
  {
    icon: Cpu,
    color: "text-emerald-400 bg-emerald-400/10 border-emerald-400/30",
    layer: "Pi Ground Hub",
    analog: "Sidewalk Gateway",
    desc: "A Pi ground station aggregates packets from both drone RF and car mesh. It verifies each CRTA chain, caches on disconnect, and flushes to Nucleus on reconnect — the persistence anchor. All three mesh paths converge here.",
  },
  {
    icon: RefreshCw,
    color: "text-rose-400 bg-rose-400/10 border-rose-400/30",
    layer: "Cache → Flush Persistence",
    analog: "Sidewalk store-and-forward",
    desc: "Packets that can't reach Nucleus in real time are cached with full CRTA integrity at whichever node is available — drone, car, or Pi. On reconnect they flush in order. The chain timestamp is bound at creation (TPRF gate) so late delivery is auditable, not falsifiable.",
  },
];

// ── Capability cards ──────────────────────────────────────────────────────────
const CAPABILITIES = [
  {
    icon: Navigation, color: "cyan",
    title: "GP-RTOS Drone Node",
    subtitle: "FAM-QPCM · PCM^RTOS · 4 gates <1ms",
    body: "Each drone runs GP-RTOS alongside its flight control RTOS. SpiderClaw™ and PCM compression execute as bounded real-time tasks — TSOV / ISRI / MSOV / TPRF gates each under 1ms. Flight control tasks keep priority; governance tasks run in the next scheduling slot. One device, two sovereign stacks.",
    bullets: ["Flight control tasks keep RT priority", "Governance as secondary RTOS task set", "Static allocation — no heap in flight path"],
  },
  {
    icon: Car, color: "amber",
    title: "Car Mesh Relay Node",
    subtitle: "GP Relay Credential · MNTRL-CR",
    body: "Any connected vehicle carries a GP relay credential provisioned at install. It receives drone packets over encrypted short-range RF or BLE, forwards via LTE/5G to Nucleus, and receipts every egress batch with MNTRL-CR. The car becomes a rolling relay — coverage follows the convoy.",
    bullets: ["GP relay credential in-vehicle", "RF/BLE in + LTE/5G out", "MNTRL-CR seals every egress batch"],
  },
  {
    icon: Radio, color: "violet",
    title: "RF Mesh Sovereignty",
    subtitle: "FAM-DAC GP-#1203–#1210 · DACRF-CR · DACJR-CR",
    body: "Every RF link in the swarm is receipted before data exchange (DACML-CR). Band hops must receipt within 200ms (DACRF-CR). Jamming incidents are sealed with jammer signature + freq-hop sequence + SNR within 500ms (DACJR-CR) — machine-verifiable electronic warfare evidence.",
    bullets: ["DACML-CR: bilateral before data", "DACRF-CR: band hop in 200ms", "DACJR-CR: jamming sealed in 500ms"],
  },
  {
    icon: Lock, color: "sky",
    title: "Air-to-Command Comms",
    subtitle: "DACAC-CR · DACHS-CR · STANAG 4586",
    body: "Every uplink command and downlink telemetry packet is bilaterally receipted per epoch (DACAC-CR). Session handshakes are epoch-chained — stale > 1 epoch issues HANDSHAKE-STALE-CR. A command that can't be receipted is quarantined in DRGR-CR — it never fires silently.",
    bullets: ["Bilateral uplink/downlink receipt", "Replay-proof epoch handshake", "Unreceipted command → quarantine"],
  },
  {
    icon: Eye, color: "rose",
    title: "ISR Intelligence Chain",
    subtitle: "FAM-ISR GP-#497–#500 · Drone Command Hub",
    body: "Intelligence products from the drone ISR payload — imagery, signals, terrain mapping — are each receipted through the ISR chain. Tasking, target ID, relay continuity, and dissemination authorisation are all sealed before the product can be acted upon.",
    bullets: ["Tasking receipt at mission start", "Target ID sealed before dissemination", "ISR relay continuity receipted"],
  },
  {
    icon: Shield, color: "emerald",
    title: "Swarm Auth & BVLOS",
    subtitle: "FAM-DRG GP-#485–#488 · DRSW-CR · DRBT-CR",
    body: "Swarm mission authorisation (DRSW-CR) and BVLOS corridor entry (DRBT-CR) are receipted at mission start. Every drone in the swarm proves membership via its DACML-CR chain. An unauthorised node attempting to join gets RELAY-UNAUTH-CR and is isolated before it can relay a command.",
    bullets: ["DRSW-CR: swarm join authorisation", "DRBT-CR: BVLOS corridor entry", "RELAY-UNAUTH-CR: rogue node isolation"],
  },
];

// ── FAM-DAC receipts ──────────────────────────────────────────────────────────
const DAC_CHAIN = [
  { gp: "GP-#1203", code: "DACML-CR", title: "Mesh Link Sovereignty — bilateral before data" },
  { gp: "GP-#1204", code: "DACHS-CR", title: "Handshake Chain — epoch-chained, replay-proof" },
  { gp: "GP-#1205", code: "DACRF-CR", title: "RF Band Attestation — band hop in <200ms" },
  { gp: "GP-#1206", code: "DACRH-CR", title: "Relay Handoff — delegating + receiving co-seal" },
  { gp: "GP-#1207", code: "DACJR-CR", title: "Jamming Response — sealed in <500ms" },
  { gp: "GP-#1208", code: "DACSS-CR", title: "Spectrum Sovereignty — allocation vs actual" },
  { gp: "GP-#1209", code: "DACAC-CR", title: "Air-to-Command — bilateral per packet epoch" },
  { gp: "GP-#1210", code: "DACSD-CR", title: "Service Declaration — 7 roots → Merkle root" },
];

const DRG_CHAIN = [
  { gp: "GP-#485", code: "DRGR-CR", title: "Drone Governance Root" },
  { gp: "GP-#486", code: "DRBT-CR", title: "BVLOS Terrain Corridor Entry" },
  { gp: "GP-#487", code: "DRSW-CR", title: "Swarm Authorisation" },
  { gp: "GP-#488", code: "DRSD-CR", title: "Fleet Sovereignty Declaration" },
];

const ISR_CHAIN = [
  { gp: "GP-#497", code: "ISRTK-CR", title: "ISR Tasking Receipt" },
  { gp: "GP-#498", code: "ISRID-CR", title: "Target Identification Seal" },
  { gp: "GP-#499", code: "ISRRL-CR", title: "Relay Continuity Receipt" },
  { gp: "GP-#500", code: "ISRDA-CR", title: "Dissemination Authorisation" },
];

// ── Modal ─────────────────────────────────────────────────────────────────────
export function DroneSwarmModal({ open, onClose }: Props) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            key="panel"
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            className="fixed inset-x-0 bottom-0 md:inset-4 z-50 bg-[#080b0d] border border-border/60 rounded-t-2xl md:rounded-2xl overflow-hidden flex flex-col max-h-[96vh]"
            style={{ boxShadow: "0 0 80px 0 rgba(34,211,238,0.07), 0 32px 80px -20px rgba(0,0,0,0.9)" }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border/50 bg-[#0a0e12] shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-cyan-400/15 border border-cyan-400/30 flex items-center justify-center">
                  <Navigation className="w-4 h-4 text-cyan-400" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-base text-white leading-none">
                    Drone Swarm <span className="text-cyan-400">×</span> Car Mesh{" "}
                    <span className="text-amber-400">×</span> GP-RTOS
                    <span className="ml-2 text-xs font-mono text-muted-foreground font-normal tracking-widest uppercase">Persistent Governance Network</span>
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5 font-mono">
                    FAM-DAC GP-#1203–#1210 · FAM-DRG GP-#485–#488 · FAM-ISR GP-#497–#500 · FAM-QPCM GP-#1141–#1150
                  </p>
                </div>
              </div>
              <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground hover:text-white transition-colors" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-8">

              {/* Hero */}
              <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/5 p-5">
                <p className="text-sm text-foreground/90 leading-relaxed">
                  <span className="font-bold text-cyan-400">The persistence model:</span>{" "}
                  drone swarms run{" "}
                  <span className="font-bold text-indigo-400">GP-RTOS</span> — flight control and governance tasks share one real-time kernel, zero Linux scheduling jitter.
                  Every inter-drone RF link is receipted via{" "}
                  <span className="font-bold text-violet-400">FAM-DAC</span>.
                  When drones can't reach each other,{" "}
                  <span className="font-bold text-amber-400">cars on the ground act as rolling relay nodes</span> — the Amazon Sidewalk pattern with cryptographic chain integrity.
                  Packets cache at any hop, flush when the path clears, chain timestamp is bound at creation.{" "}
                  <span className="font-bold text-white">The mesh never forgets. The chain never lies.</span>
                </p>
              </div>

              {/* Architecture flow */}
              <div>
                <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Architecture Flow</h3>
                <div className="flex flex-wrap items-start gap-2 mb-4">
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

                {/* Contest / BVLOS / ISR branches */}
                <div className="flex flex-wrap gap-3 pl-4 border-l-2 border-border/30">
                  {[
                    { color: "text-violet-400 bg-violet-400/8 border-violet-400/25", icon: Signal,    label: "Contested Spectrum",  sub: "DACJR-CR sealed in <500ms · freq-hop receipted" },
                    { color: "text-sky-400   bg-sky-400/8   border-sky-400/25",   icon: Eye,       label: "BVLOS Corridor",      sub: "DRBT-CR entry · DRSW-CR swarm auth" },
                    { color: "text-rose-400  bg-rose-400/8  border-rose-400/25",  icon: RefreshCw, label: "Offline Cache / Flush", sub: "Store-and-forward · TPRF timestamp bound at creation" },
                  ].map(b => (
                    <div key={b.label} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono ${b.color}`}>
                      <b.icon className="w-3.5 h-3.5 shrink-0" />
                      <div>
                        <div className="font-bold">{b.label}</div>
                        <div className="opacity-70 text-[10px]">{b.sub}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Amazon Sidewalk analogy */}
              <div>
                <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
                  <Wifi className="w-3.5 h-3.5 text-cyan-400" />
                  Persistent Mesh — Amazon Sidewalk Pattern with GP Chain Integrity
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {SIDEWALK_LAYERS.map(layer => (
                    <div key={layer.layer} className={`rounded-xl border p-4 ${layer.color}`}>
                      <div className="flex items-start gap-3 mb-2">
                        <layer.icon className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold text-sm text-white">{layer.layer}</div>
                          <div className="text-[10px] font-mono text-muted-foreground">Analog: {layer.analog}</div>
                        </div>
                      </div>
                      <p className="text-xs text-foreground/75 leading-relaxed">{layer.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* GP-RTOS on drone — dedicated callout */}
              <div className="rounded-xl border border-indigo-400/25 bg-indigo-400/5 p-5">
                <div className="flex items-start gap-3">
                  <Timer className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-sm text-indigo-400 mb-1">
                      GP-RTOS on the Drone — Why Linux Can't Fly Here
                    </div>
                    <p className="text-xs text-foreground/80 leading-relaxed mb-3">
                      Combat and civil drones run VxWorks, SafeRTOS, or FreeRTOS for flight control — Linux best-effort scheduling is a safety disqualifier.
                      GP-RTOS adds the governance kernel as a secondary RTOS task set: SpiderClaw™ governance and PCM compression run
                      alongside flight control with deterministic priority. The four PCM^RTOS policy gates (TSOV / ISRI / MSOV / TPRF)
                      each execute in under 1ms — a governance receipt is issued within the epoch window or the task fails closed.
                      Flight never waits. Governance never lies.
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { code: "TSOV", desc: "Task scope bounded before transit" },
                        { code: "ISRI", desc: "Sensor range validated, fails closed" },
                        { code: "MSOV", desc: "No cross-boundary write in flight path" },
                        { code: "TPRF", desc: "Timestamp bound at creation, not transit" },
                      ].map(g => (
                        <div key={g.code} className="rounded-lg border border-indigo-400/20 bg-indigo-400/8 px-3 py-2 text-center">
                          <div className="text-[11px] font-mono font-bold text-indigo-400 mb-1">{g.code}</div>
                          <div className="text-[10px] text-foreground/60 leading-snug">{g.desc}</div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex items-start gap-2 px-3 py-2 rounded-lg border border-amber-400/20 bg-amber-400/5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <p className="text-[10px] text-foreground/60 font-mono leading-relaxed">
                        <span className="text-amber-400 font-bold">HONEST POSTURE:</span>{" "}
                        GP-RTOS portability precondition proven on host (FreeRTOS POSIX simulator, 5/5 PASS).
                        On-target VxWorks / SafeRTOS integration, WCET, DO-178C MC/DC, and independent cert are partner-owned deployment steps.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Capability cards */}
              <div>
                <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Capabilities</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {CAPABILITIES.map(cap => {
                    const c = C[cap.color as keyof typeof C];
                    return (
                      <div key={cap.title} className={`rounded-xl border p-4 ${c.bg} ${c.border}`}>
                        <div className="flex items-start gap-3 mb-3">
                          <div className={`p-2 rounded-lg ${c.bg} border ${c.border} shrink-0`}>
                            <cap.icon className={`w-4 h-4 ${c.text}`} />
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-white">{cap.title}</div>
                            <div className={`text-[10px] font-mono ${c.text} uppercase tracking-wider leading-tight`}>{cap.subtitle}</div>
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
                    <div className="font-bold text-sm text-amber-400 mb-1">DARPA / DoD Persistent Mesh Thesis</div>
                    <p className="text-xs text-foreground/80 leading-relaxed">
                      The military mesh problem: drones go dark, links get jammed, ground units move.
                      Amazon Sidewalk proved that a low-overhead store-and-forward mesh can maintain connectivity with near-zero central infrastructure.
                      GP takes that pattern and adds chain integrity — every hop is receipted, every cache is signed, every flush is auditable.
                      Cars are the ground layer: they cover the area below drone RF range, extend the mesh into urban canyons and below canopy,
                      and carry ISR product back to command when air paths are closed.
                      GP-RTOS means the drone's governance never interferes with its flight. The swarm watches itself.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {["GP-RTOS on drone", "Car rolling relay", "DACJR-CR EW evidence", "Store-and-forward chain", "ISR product receipted", "Swarm self-governance"].map(t => (
                        <span key={t} className="text-[10px] font-mono px-2 py-1 rounded bg-amber-400/10 border border-amber-400/20 text-amber-300">{t}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Patent chains */}
              <div>
                <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Patent Chains</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* FAM-DAC */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
                      <span className="text-[10px] font-mono text-cyan-400 uppercase tracking-widest">FAM-DAC · Drone Comms</span>
                    </div>
                    <div className="space-y-1">
                      {DAC_CHAIN.map(p => (
                        <div key={p.gp} className="flex items-start gap-2 px-2.5 py-1.5 rounded border border-cyan-400/15 bg-cyan-400/5">
                          <span className="text-[9px] font-mono text-cyan-400 w-16 shrink-0 mt-0.5">{p.gp}</span>
                          <div>
                            <div className="text-[9px] font-mono text-muted-foreground">{p.code}</div>
                            <div className="text-[9px] text-foreground/50 leading-tight">{p.title}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  {/* FAM-DRG */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-violet-400 shrink-0" />
                      <span className="text-[10px] font-mono text-violet-400 uppercase tracking-widest">FAM-DRG · UAS Ops</span>
                    </div>
                    <div className="space-y-1 mb-4">
                      {DRG_CHAIN.map(p => (
                        <div key={p.gp} className="flex items-start gap-2 px-2.5 py-1.5 rounded border border-violet-400/15 bg-violet-400/5">
                          <span className="text-[9px] font-mono text-violet-400 w-14 shrink-0 mt-0.5">{p.gp}</span>
                          <div>
                            <div className="text-[9px] font-mono text-muted-foreground">{p.code}</div>
                            <div className="text-[9px] text-foreground/50 leading-tight">{p.title}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
                      <span className="text-[10px] font-mono text-rose-400 uppercase tracking-widest">FAM-ISR · Intelligence</span>
                    </div>
                    <div className="space-y-1">
                      {ISR_CHAIN.map(p => (
                        <div key={p.gp} className="flex items-start gap-2 px-2.5 py-1.5 rounded border border-rose-400/15 bg-rose-400/5">
                          <span className="text-[9px] font-mono text-rose-400 w-14 shrink-0 mt-0.5">{p.gp}</span>
                          <div>
                            <div className="text-[9px] font-mono text-muted-foreground">{p.code}</div>
                            <div className="text-[9px] text-foreground/50 leading-tight">{p.title}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  {/* PCM^RTOS */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
                      <span className="text-[10px] font-mono text-indigo-400 uppercase tracking-widest">FAM-QPCM · GP-RTOS</span>
                    </div>
                    <div className="space-y-1">
                      {[
                        { gp: "GP-#1141", code: "QPCM1",     title: "Governed PCM Control Matrix" },
                        { gp: "GP-#1142", code: "QPCM2",     title: "PCM Real-Time Monitor" },
                        { gp: "GP-#1145", code: "QPCM5",     title: "Schedule RTOS Spine" },
                        { gp: "GP-#1147", code: "QPCM7",     title: "AI Governor Safety Monitor" },
                        { gp: "GP-#1148", code: "QPCM8",     title: "SpiderClaw-PCM Bridge" },
                        { gp: "GP-#1150", code: "QPCMSD-CR", title: "FAM-QPCM Chain Receipt" },
                      ].map(p => (
                        <div key={p.gp} className="flex items-start gap-2 px-2.5 py-1.5 rounded border border-indigo-400/15 bg-indigo-400/5">
                          <span className="text-[9px] font-mono text-indigo-400 w-16 shrink-0 mt-0.5">{p.gp}</span>
                          <div>
                            <div className="text-[9px] font-mono text-muted-foreground">{p.code}</div>
                            <div className="text-[9px] text-foreground/50 leading-tight">{p.title}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-[9px] text-muted-foreground/50 mt-2 font-mono italic">
                      Patent application in preparation
                    </p>
                  </div>
                </div>
              </div>

              {/* CTAs */}
              <div className="flex flex-wrap gap-3 pb-2">
                <a href="/drone-command" className="inline-flex items-center gap-2 px-4 py-2.5 bg-cyan-400/15 border border-cyan-400/35 text-cyan-400 font-bold rounded-lg hover:bg-cyan-400/25 transition-all font-mono text-xs uppercase tracking-widest">
                  <Navigation className="w-4 h-4" />
                  Drone Command Hub
                </a>
                <a href="/ai-governer" className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-400/10 border border-indigo-400/30 text-indigo-400 font-bold rounded-lg hover:bg-indigo-400/20 transition-all font-mono text-xs uppercase tracking-widest">
                  <Timer className="w-4 h-4" />
                  GP-RTOS · AI Governer™
                </a>
                <a href="/pi-telemetry" className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-400/10 border border-emerald-400/30 text-emerald-400 font-bold rounded-lg hover:bg-emerald-400/20 transition-all font-mono text-xs uppercase tracking-widest">
                  <Activity className="w-4 h-4" />
                  Pi Ground Hub
                </a>
                <a href="/guardianposse-grid/atombeam-testbed" className="inline-flex items-center gap-2 px-4 py-2.5 bg-violet-400/10 border border-violet-400/30 text-violet-400 font-bold rounded-lg hover:bg-violet-400/20 transition-all font-mono text-xs uppercase tracking-widest">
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
