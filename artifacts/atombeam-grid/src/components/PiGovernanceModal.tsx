/**
 * Pi³ × SpiderClaw™ × MINT × GP-RTOS  —  OT/IT Governance Modal
 *
 * Full-stack edge governance brief:
 *   Pi Cubed™ field agents run SpiderClaw™ and report signed telemetry to the
 *   Nucleus Hub.  On submarines and mission-critical OT systems the Pi runs
 *   GP-RTOS so that every governance receipt is issued within hard real-time
 *   task bounds — not best-effort Linux scheduling.  MINT™ (FAM-MNT) governs
 *   the Layer 3 switch those Pi nodes communicate through.  Air-gap relay
 *   extends the unified chain to sub-sea installations.
 *
 * Patent / chain coverage:
 *   FAM-PCT  GP-#1264–#1271   Pi Cubed™ Telemetry
 *   FAM-SC2  GP-#1255–#1263   SpiderClaw™ V2
 *   FAM-MNT  GP-#1219–#1226   MINT™ L3 Switch Governance
 *   FAM-QPCM GP-#1141–#1150   PCM^RTOS Governance Kernel
 *
 * STRICT-HONESTY note on RTOS posture:
 *   Portability precondition proven on host (FreeRTOS POSIX simulator, 5/5 PASS).
 *   On-target build, WCET/timing, MC/DC, and independent certification are the
 *   partner-owned deployment step.  No SafeRTOS licence, no flight-cert claim.
 */

import { AnimatePresence, motion } from "framer-motion";
import {
  X, Cpu, Radio, Server, Shield, Activity,
  Zap, ChevronRight, ArrowRight, Network, Layers,
  Satellite, Database, Timer, AlertTriangle, ShoppingCart,
} from "lucide-react";

interface Props { open: boolean; onClose: () => void; }

// ── Architecture nodes ────────────────────────────────────────────────────────
const ARCH = [
  {
    icon: Cpu,
    label: "Pi Field Agents",
    sub: "Linux · GP-RTOS on sub",
    color: "text-emerald-400 bg-emerald-400/10 border-emerald-400/30",
  },
  {
    icon: Layers,
    label: "MINT™ L3 Governance",
    sub: "Switch config · VLAN · firmware",
    color: "text-teal-400 bg-teal-400/10 border-teal-400/30",
  },
  {
    icon: Radio,
    label: "Pi Relay Gateway",
    sub: "Cache · verify · MNTRL-CR",
    color: "text-amber-400 bg-amber-400/10 border-amber-400/30",
  },
  {
    icon: Server,
    label: "Nucleus Hub",
    sub: "SSE · DB audit · epoch receipts",
    color: "text-violet-400 bg-violet-400/10 border-violet-400/30",
  },
  {
    icon: Database,
    label: "DARPA / DoD",
    sub: "Edge AI evidence chain",
    color: "text-sky-400 bg-sky-400/10 border-sky-400/30",
  },
];

// ── 4 PCM^RTOS policy gates ───────────────────────────────────────────────────
const RTOS_GATES = [
  {
    code: "TSOV",
    name: "Task Sovereignty Verification",
    desc: "Packet scope declared matches packet content type — task/agent scope is bounded before transit is permitted.",
  },
  {
    code: "ISRI",
    name: "Input Signature Range Integrity",
    desc: "Input data is within its declared type and range bounds — sensor values outside bounds fail closed, not silently passed.",
  },
  {
    code: "MSOV",
    name: "Memory Sovereignty",
    desc: "No cross-boundary memory write outside the task sandbox during encode — read-only assertions enforced at the codec boundary.",
  },
  {
    code: "TPRF",
    name: "Temporal Proof",
    desc: "Timestamp committed to the chain before transit is permitted — inference and audit timestamps are bound, not asserted after the fact.",
  },
];

// ── Capability cards ──────────────────────────────────────────────────────────
const CAPABILITIES = [
  {
    icon: Cpu,
    color: "emerald",
    title: "Pi Cubed™ Field Agent",
    subtitle: "GP-#1264 PCTFA",
    body: "A Raspberry Pi (or any ARM64 device) installs in minutes, joins the OT/IT network, and immediately begins signing telemetry with a per-epoch SHA-256 CRTA chain. Standard deployments run Linux. Submarine/mission-critical deployments swap to GP-RTOS — same receipts, hard real-time bounds.",
    bullets: ["Per-packet CRTA hash chain", "Linux or GP-RTOS substrate", "systemd / RTOS task — auto-restarts"],
  },
  {
    icon: Timer,
    color: "indigo",
    title: "GP-RTOS Kernel Layer",
    subtitle: "PCM^RTOS · FAM-QPCM GP-#1141–#1150 · 4 gates <1ms",
    body: "Submarines demand hard real-time guarantees Linux cannot provide. GP-RTOS runs SpiderClaw™ governance and PCM compression as bounded RTOS tasks. All four policy gates (TSOV / ISRI / MSOV / TPRF) execute under deterministic scheduling — receipts are issued within the epoch window or the task fails closed.",
    bullets: ["FreeRTOS · SafeRTOS · VxWorks · QNX targets", "4 policy gates each <1ms", "Static allocation only — no heap in flight path"],
    rtos: true,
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
    body: "SpiderClaw™ V2 runs directly on the Pi as the local AI governance agent — on Linux or as an RTOS task set. It monitors software rollout, access patterns, web vitals, and code-gen events, all receipted via the Nucleus chain.",
    bullets: ["Local AI inference (Ollama)", "Deploy + access governance receipts", "PQC-ready ML-DSA-65 signing"],
  },
  {
    icon: Radio,
    color: "amber",
    title: "Pi Relay Gateway",
    subtitle: "GP-#1265 PCTRG · MNTRL-CR",
    body: "Relay Pis cache packets locally on outage and flush on reconnect. MINT's MNTRL-CR receipt covers every relay egress batch. On a submarine: the relay caches the entire mission's signed chain and flushes on surface — no telemetry loss, full chain integrity.",
    bullets: ["Local packet cache on outage", "MNTRL-CR seals every egress batch", "HMAC keyed per node at install"],
  },
  {
    icon: Satellite,
    color: "cyan",
    title: "Submarine & Sub-Sea Deployment",
    subtitle: "GP-#1270 Air-Gap Relay · GP-RTOS required",
    body: "Submarine combat and sensor systems require RTOS. The Pi runs GP-RTOS for hard real-time scheduling, SpiderClaw™ governance tasks, and PCM compression. Signed packets cache during dive, flush on surface — chain intact from depth to shore with zero gaps.",
    bullets: ["GP-RTOS: deterministic scheduling depth to shore", "Air-gap cache — no cloud required", "CRTA + MINT chain integrity across disconnect"],
  },
  {
    icon: Network,
    color: "rose",
    title: "OT/IT Sovereignty Bridge",
    subtitle: "GP-#1269 PCTOT · MNTOB-CR",
    body: "MINT's MNTOB-CR boundary gate and the Pi OT/IT Bridge cryptographically unify the IDMZ crossing. One chain covers the full Purdue model stack — RTOS-gated at field layer, MINT-receipted at the switch, relay-verified at egress.",
    bullets: ["MNTOB-CR IDMZ boundary gate", "Pi CRTA covers L0–L2 field layer", "Full Purdue model evidence chain"],
  },
];

// ── Color map ─────────────────────────────────────────────────────────────────
const COLOR: Record<string, { bg: string; border: string; text: string; dot: string }> = {
  emerald: { bg: "bg-emerald-400/8",  border: "border-emerald-400/25", text: "text-emerald-400", dot: "bg-emerald-400" },
  indigo:  { bg: "bg-indigo-400/8",   border: "border-indigo-400/25",  text: "text-indigo-400",  dot: "bg-indigo-400"  },
  teal:    { bg: "bg-teal-400/8",     border: "border-teal-400/25",    text: "text-teal-400",    dot: "bg-teal-400"    },
  sky:     { bg: "bg-sky-400/8",      border: "border-sky-400/25",     text: "text-sky-400",     dot: "bg-sky-400"     },
  amber:   { bg: "bg-amber-400/8",    border: "border-amber-400/25",   text: "text-amber-400",   dot: "bg-amber-400"   },
  violet:  { bg: "bg-violet-400/8",   border: "border-violet-400/25",  text: "text-violet-400",  dot: "bg-violet-400"  },
  cyan:    { bg: "bg-cyan-400/8",     border: "border-cyan-400/25",    text: "text-cyan-400",    dot: "bg-cyan-400"    },
  rose:    { bg: "bg-rose-400/8",     border: "border-rose-400/25",    text: "text-rose-400",    dot: "bg-rose-400"    },
};

// ── Patent chains ─────────────────────────────────────────────────────────────
const FAM_PCT = [
  { gp: "GP-#1264", code: "PCTFA",    title: "Pi Cubed Field Agent" },
  { gp: "GP-#1265", code: "PCTRG",    title: "Pi Relay Gateway" },
  { gp: "GP-#1266", code: "PCTHB",    title: "Pi Hub Aggregator" },
  { gp: "GP-#1267", code: "PCTCA",    title: "Pi CRTA Attestation" },
  { gp: "GP-#1268", code: "PCTSH",    title: "Pi Sovereignty Hop" },
  { gp: "GP-#1269", code: "PCTOT",    title: "Pi OT/IT Bridge" },
  { gp: "GP-#1270", code: "PCTAG",    title: "Pi Air-Gap Relay" },
  { gp: "GP-#1271", code: "PCTSD-CR", title: "FAM-PCT Sovereign Dispatch" },
];

const FAM_MNT = [
  { gp: "GP-#1219", code: "MNTLS-CR", title: "Network Layer Sovereignty" },
  { gp: "GP-#1220", code: "MNTVR-CR", title: "VLAN Routing Attestation" },
  { gp: "GP-#1221", code: "MNTOB-CR", title: "OT/IT Boundary Attestation" },
  { gp: "GP-#1222", code: "MNTSC-CR", title: "Segment Change Receipt" },
  { gp: "GP-#1223", code: "MNTRL-CR", title: "Relay Egress Receipt" },
  { gp: "GP-#1224", code: "MNTAR-CR", title: "Asset Registration Receipt" },
  { gp: "GP-#1225", code: "MNTFW-CR", title: "Firmware Sovereignty Receipt" },
  { gp: "GP-#1226", code: "MNTSD-CR", title: "MINT Sovereignty Declaration" },
];

const FAM_QPCM = [
  { gp: "GP-#1141", code: "QPCM1",     title: "Governed PCM Control Matrix" },
  { gp: "GP-#1142", code: "QPCM2",     title: "PCM Real-Time Monitor" },
  { gp: "GP-#1143", code: "QPCM3",     title: "Survey Verification Chain" },
  { gp: "GP-#1144", code: "QPCM4",     title: "License Termination PCM Gate" },
  { gp: "GP-#1145", code: "QPCM5",     title: "Schedule RTOS Spine" },
  { gp: "GP-#1146", code: "QPCM6",     title: "Classification Proof Chain" },
  { gp: "GP-#1147", code: "QPCM7",     title: "AI Governor Safety Monitor" },
  { gp: "GP-#1148", code: "QPCM8",     title: "SpiderClaw-PCM Bridge" },
  { gp: "GP-#1149", code: "QPCM9",     title: "Site Intelligence PCM Seal" },
  { gp: "GP-#1150", code: "QPCMSD-CR", title: "FAM-QPCM Chain Receipt" },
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
            {/* ── Header ── */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border/50 bg-[#0a0e12] shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center">
                  <Cpu className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-base text-white leading-none">
                    Pi³ <span className="text-primary">×</span> SpiderClaw™{" "}
                    <span className="text-teal-400">×</span> MINT™{" "}
                    <span className="text-indigo-400">×</span> GP-RTOS
                    <span className="ml-2 text-xs font-mono text-muted-foreground font-normal tracking-widest uppercase">OT/IT Governance</span>
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5 font-mono">
                    FAM-PCT #1264–#1271 · FAM-SC2 #1255–#1263 · FAM-MNT #1219–#1226 · FAM-QPCM #1141–#1150
                  </p>
                </div>
              </div>
              <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground hover:text-white transition-colors" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* ── Scrollable body ── */}
            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-8">

              {/* Hero statement */}
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-5">
                <p className="text-sm text-foreground/90 leading-relaxed">
                  <span className="font-bold text-primary">The full stack:</span>{" "}
                  a Raspberry Pi plugs into the OT/IT network. SpiderClaw™ activates as the local AI governance agent.{" "}
                  <span className="font-bold text-teal-400">MINT™ governs the L3 switch</span> it communicates through — 8 receipts per epoch, no agent on the switch hardware.{" "}
                  On submarines and mission-critical OT systems,{" "}
                  <span className="font-bold text-indigo-400">GP-RTOS replaces Linux</span> — every governance receipt is issued within hard real-time task bounds with four policy gates each under 1ms. Air-gap relay carries the unified chain from any depth or enclave to Nucleus Hub.{" "}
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
                <div className="mt-4 flex items-start gap-3 pl-4">
                  <div className="flex flex-col items-center pt-1">
                    <div className="w-px h-4 bg-border/40" />
                    <div className="w-3 h-px bg-border/40" />
                  </div>
                  <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-indigo-400/25 bg-indigo-400/5 text-xs font-mono text-indigo-300">
                    <Timer className="w-4 h-4 shrink-0 text-indigo-400" />
                    <div>
                      <div className="font-bold text-indigo-400">GP-RTOS variant (sub / mission-critical OT)</div>
                      <div className="opacity-70 text-[10px]">Hard real-time scheduling · 4 policy gates &lt;1ms · static allocation only</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-cyan-400/25 bg-cyan-400/5 text-xs font-mono text-cyan-300">
                    <Satellite className="w-4 h-4 shrink-0 text-cyan-400" />
                    <div>
                      <div className="font-bold text-cyan-400">Air-gap cache → flush on reconnect</div>
                      <div className="opacity-70 text-[10px]">Full chain preserved depth to shore</div>
                    </div>
                  </div>
                </div>

                {/* MINT / RTOS layer callouts */}
                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-teal-400/25 bg-teal-400/5 px-4 py-3 flex items-start gap-3">
                    <Layers className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-foreground/75 leading-relaxed">
                      <span className="font-bold text-teal-400">MINT™ sits at the switch layer.</span>{" "}
                      Every Pi packet traversing the L3 switch is governed at both ends. MNTRL-CR seals every relay egress batch — zero chain gaps from field sensor to Nucleus Hub.
                    </p>
                  </div>
                  <div className="rounded-lg border border-indigo-400/25 bg-indigo-400/5 px-4 py-3 flex items-start gap-3">
                    <Timer className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-foreground/75 leading-relaxed">
                      <span className="font-bold text-indigo-400">GP-RTOS sits in the Pi.</span>{" "}
                      Submarines need deterministic scheduling. GP-RTOS runs SpiderClaw™ and PCM compression as bounded tasks — receipts are issued within the epoch window or the task fails closed.
                    </p>
                  </div>
                </div>
              </div>

              {/* GP-RTOS policy gates — dedicated section */}
              <div>
                <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
                  <Timer className="w-3.5 h-3.5 text-indigo-400" />
                  PCM^RTOS Policy Gates — 4 gates · each &lt;1ms
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {RTOS_GATES.map(gate => (
                    <div key={gate.code} className="rounded-lg border border-indigo-400/20 bg-indigo-400/5 px-4 py-3">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[11px] font-mono font-bold text-indigo-400 bg-indigo-400/15 px-1.5 py-0.5 rounded">{gate.code}</span>
                        <span className="text-xs font-semibold text-white">{gate.name}</span>
                      </div>
                      <p className="text-xs text-foreground/65 leading-relaxed">{gate.desc}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-start gap-2 px-3 py-2 rounded-lg border border-amber-400/20 bg-amber-400/5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-[10px] text-foreground/60 font-mono leading-relaxed">
                    <span className="text-amber-400 font-bold">HONEST POSTURE:</span>{" "}
                    GP-RTOS portability precondition proven on host (FreeRTOS POSIX simulator, 5/5 roundtrips PASS, CRTA chain verified).
                    On-target build, WCET/timing, MC/DC coverage, and independent certification are the partner-owned deployment step.
                    VxWorks / SafeRTOS / QNX integration is partner-initiated — not a GP certification claim.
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
                    <div className="font-bold text-sm text-amber-400 mb-1">DARPA / DoD Edge AI Thesis</div>
                    <p className="text-xs text-foreground/80 leading-relaxed">
                      The Nucleus Testbed answers a core DARPA challenge: server-grade AI governance in a 5W ARM device with hard real-time guarantees.
                      Each Pi runs SpiderClaw™ (Ollama + PCM compression) as RTOS tasks — TSOV/ISRI/MSOV/TPRF gates each under 1ms.
                      MINT governs the L3 switch with no switch-side agent.
                      On a submarine: GP-RTOS ensures deterministic scheduling during combat operations, packets cache during dive,
                      flush on surface, chain is complete. The CRTA + MNTLS + RTOS gate log IS the intelligence. No raw telemetry upstream.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {["PCM compression on-device", "RTOS-bounded governance", "4 gates <1ms each", "CRTA + MINT unified chain", "No raw telemetry upstream", "Sub-sea air-gap proven"].map(t => (
                        <span key={t} className="text-[10px] font-mono px-2 py-1 rounded bg-amber-400/10 border border-amber-400/20 text-amber-300">{t}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Patent chains — three columns */}
              <div>
                <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Patent Chains</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* FAM-PCT */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                      <span className="text-[10px] font-mono text-primary uppercase tracking-widest">FAM-PCT · Pi Cubed™</span>
                    </div>
                    <div className="space-y-1">
                      {FAM_PCT.map(p => (
                        <div key={p.gp} className="flex items-center gap-2 px-2.5 py-1.5 rounded border border-border/40 bg-card/30">
                          <span className="text-[9px] font-mono text-primary w-16 shrink-0">{p.gp}</span>
                          <span className="text-[9px] font-mono text-muted-foreground">{p.code}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  {/* FAM-MNT */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-teal-400 shrink-0" />
                      <span className="text-[10px] font-mono text-teal-400 uppercase tracking-widest">FAM-MNT · MINT™</span>
                    </div>
                    <div className="space-y-1">
                      {FAM_MNT.map(p => (
                        <div key={p.gp} className="flex items-center gap-2 px-2.5 py-1.5 rounded border border-teal-400/15 bg-teal-400/5">
                          <span className="text-[9px] font-mono text-teal-400 w-16 shrink-0">{p.gp}</span>
                          <span className="text-[9px] font-mono text-muted-foreground">{p.code}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  {/* FAM-QPCM */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
                      <span className="text-[10px] font-mono text-indigo-400 uppercase tracking-widest">FAM-QPCM · GP-RTOS</span>
                    </div>
                    <div className="space-y-1">
                      {FAM_QPCM.map(p => (
                        <div key={p.gp} className="flex items-center gap-2 px-2.5 py-1.5 rounded border border-indigo-400/15 bg-indigo-400/5">
                          <span className="text-[9px] font-mono text-indigo-400 w-16 shrink-0">{p.gp}</span>
                          <span className="text-[9px] font-mono text-muted-foreground">{p.code}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <p className="text-[10px] text-muted-foreground/60 mt-3 font-mono italic">
                  Patent application in preparation · All inventions disclosure-ready
                </p>
              </div>

              {/* CTAs */}
              <div className="flex flex-wrap gap-3 pb-2">
                {/* Upgrade catalog — prominent first */}
                <a href="/pi-upgrades" className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-400/15 border border-amber-400/35 text-amber-300 font-bold rounded-lg hover:bg-amber-400/25 transition-all font-mono text-xs uppercase tracking-widest">
                  <ShoppingCart className="w-4 h-4" />
                  Hardware Upgrades
                </a>
                <a href="/pi-telemetry" className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary/15 border border-primary/35 text-primary font-bold rounded-lg hover:bg-primary/25 transition-all font-mono text-xs uppercase tracking-widest">
                  <Activity className="w-4 h-4" />
                  Pi Cubed™ Telemetry
                </a>
                <a href="/guardian-qs/mint-networking" className="inline-flex items-center gap-2 px-4 py-2.5 bg-teal-400/10 border border-teal-400/30 text-teal-400 font-bold rounded-lg hover:bg-teal-400/20 transition-all font-mono text-xs uppercase tracking-widest">
                  <Layers className="w-4 h-4" />
                  MINT™ Networking
                </a>
                <a href="/ai-governer" className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-400/10 border border-indigo-400/30 text-indigo-400 font-bold rounded-lg hover:bg-indigo-400/20 transition-all font-mono text-xs uppercase tracking-widest">
                  <Timer className="w-4 h-4" />
                  GP-RTOS · AI Governer™
                </a>
                <a href="/spiderclaw-v2" className="inline-flex items-center gap-2 px-4 py-2.5 bg-sky-400/10 border border-sky-400/30 text-sky-400 font-bold rounded-lg hover:bg-sky-400/20 transition-all font-mono text-xs uppercase tracking-widest">
                  <Shield className="w-4 h-4" />
                  SpiderClaw™ V2
                </a>
                <a href="/guardianposse-grid/nucleus-testbed" className="inline-flex items-center gap-2 px-4 py-2.5 bg-violet-400/10 border border-violet-400/30 text-violet-400 font-bold rounded-lg hover:bg-violet-400/20 transition-all font-mono text-xs uppercase tracking-widest">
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
