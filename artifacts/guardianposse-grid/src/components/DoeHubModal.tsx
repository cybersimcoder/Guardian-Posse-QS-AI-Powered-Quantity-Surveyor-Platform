/**
 * DoeHubModal — Nucleus Hub Architecture Deep-Dive
 *
 * Triggered by clicking the PCM^RTOS center node in the DOE Demo orbital.
 * Shows the full hub stack: 5-layer architecture, SSE connection model,
 * CRTA chain receipt engine, KISS hub update protocol, and DB audit posture.
 */

import { AnimatePresence, motion } from "framer-motion";
import {
  X, Server, Database, Radio, Cpu, Shield, ArrowDown,
  Hash, CheckCircle2, Zap, Activity, Layers, Network,
  Monitor, Apple, Terminal,
} from "lucide-react";

interface Props { open: boolean; onClose: () => void; }

const STACK_LAYERS = [
  {
    icon: Cpu,
    label: "Pi Field Agents",
    sub: "8 SovereignPi nodes · PCM^RTOS encoder · CRTA issuance",
    color: "text-cyan-400",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/8",
  },
  {
    icon: Network,
    label: "MINT™ L3 Governance Switch",
    sub: "VLAN isolation · firmware attestation · MNTRL-CR receipts",
    color: "text-teal-400",
    border: "border-teal-500/30",
    bg: "bg-teal-500/8",
  },
  {
    icon: Radio,
    label: "Pi Relay Gateway",
    sub: "Offline cache · verify on reconnect · CRTA pass-through",
    color: "text-amber-400",
    border: "border-amber-500/30",
    bg: "bg-amber-500/8",
  },
  {
    icon: Server,
    label: "Nucleus Hub — PCM^RTOS Receipt Engine",
    sub: "SSE broadcast · Postgres WORM audit · chain head tracker · epoch receipts",
    color: "text-violet-400",
    border: "border-violet-500/40",
    bg: "bg-violet-500/10",
    highlight: true,
  },
  {
    icon: Shield,
    label: "DOE / NRC Authority",
    sub: "DOE Order 205.1C · 10 CFR Part 710 · FEMP · OSCAL export",
    color: "text-emerald-400",
    border: "border-emerald-500/30",
    bg: "bg-emerald-500/8",
  },
];

const HUB_METRICS = [
  { label: "SSE Channels",       val: "8",          sub: "one per Pi node",          color: "text-cyan-300"   },
  { label: "Receipt Cadence",    val: "2.2 s",       sub: "avg heartbeat interval",   color: "text-primary"    },
  { label: "Chain Receipts",     val: "CRTA",        sub: "tamper-evident anchor",    color: "text-violet-300" },
  { label: "DB Posture",         val: "WORM",        sub: "append-only Postgres",     color: "text-emerald-300"},
  { label: "Offline Relay",      val: "ENABLED",     sub: "KISS hub update protocol", color: "text-amber-300"  },
  { label: "Epoch Frequency",    val: "60 s",        sub: "chain head broadcast",     color: "text-sky-300"    },
];

const FAM_COVERAGE = [
  { tag: "FAM-NCCS", ref: "GP-#1135–#1140", title: "Nucleus Codec Control Suite",       chips: ["NFSC-CR", "NCLA-CR", "NSAD-CR"] },
  { tag: "FAM-DAB",  ref: "GP-#1749–#1753", title: "Distributed Architecture Bridge",   chips: ["DARN", "WLPM", "PCDI"]          },
  { tag: "FAM-WUP",  ref: "GP-#1683–#1692", title: "White Label Update Protocol",        chips: ["WUP-CR", "KISS-CR", "WUP-ACK"] },
];

export default function DoeHubModal({ open, onClose }: Props) {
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
          <motion.div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Panel */}
          <motion.div
            className="relative z-10 w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-violet-500/30 bg-[#060e1c] shadow-[0_0_80px_rgba(139,92,246,0.15)]"
            initial={{ scale: 0.94, opacity: 0, y: 16 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 16 }}
            transition={{ type: "spring", stiffness: 300, damping: 28 }}
          >
            {/* Header */}
            <div className="flex items-start justify-between p-6 border-b border-border/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
                  <Server className="w-5 h-5 text-violet-400" />
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-violet-400/70 mb-0.5">
                    PCM^RTOS · DOE Data Center Hub
                  </div>
                  <h2 className="text-xl font-bold text-white">Nucleus Hub Architecture</h2>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg hover:bg-white/5 transition-colors"
              >
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            <div className="p-6 space-y-8">
              {/* 5-Layer Stack */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">
                  Architecture — 5-Layer Sovereignty Stack
                </div>
                <div className="space-y-2">
                  {STACK_LAYERS.map((layer, i) => {
                    const Icon = layer.icon;
                    return (
                      <div key={layer.label}>
                        <div className={`flex items-center gap-3 rounded-xl border ${layer.border} ${layer.bg} px-4 py-3 ${layer.highlight ? "ring-1 ring-violet-500/20" : ""}`}>
                          <Icon className={`w-4 h-4 shrink-0 ${layer.color}`} />
                          <div className="flex-1 min-w-0">
                            <div className={`text-sm font-semibold ${layer.highlight ? "text-white" : "text-foreground/80"}`}>{layer.label}</div>
                            <div className="text-[11px] text-muted-foreground/60 leading-relaxed mt-0.5">{layer.sub}</div>
                          </div>
                          {layer.highlight && (
                            <div className="shrink-0 px-2 py-0.5 rounded-full border border-violet-500/40 bg-violet-500/15">
                              <span className="text-[9px] font-mono text-violet-300 uppercase tracking-widest">HUB</span>
                            </div>
                          )}
                        </div>
                        {i < STACK_LAYERS.length - 1 && (
                          <div className="flex justify-center my-0.5">
                            <ArrowDown className="w-3.5 h-3.5 text-muted-foreground/25" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Hub Metrics */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  Hub Operational Parameters
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {HUB_METRICS.map(m => (
                    <div key={m.label} className="bg-card/30 border border-border/40 rounded-xl p-3 text-center">
                      <div className={`text-lg font-mono font-bold ${m.color}`}>{m.val}</div>
                      <div className="text-[11px] font-semibold text-foreground/70 mt-1">{m.label}</div>
                      <div className="text-[10px] text-muted-foreground/50 mt-0.5">{m.sub}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* CRTA Receipt Engine */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  CRTA Receipt Engine — Hub Responsibilities
                </div>
                <div className="bg-[#040c18] rounded-xl border border-border/40 p-4 font-mono text-[11px] space-y-2">
                  {[
                    { prefix: "RECV",  color: "text-cyan-400",    text: "Pi SSE heartbeat → parse NCLA-CR codec receipt" },
                    { prefix: "VERIFY",color: "text-amber-400",   text: "Signature check: ECDSA P-256 · codebook seed hash" },
                    { prefix: "CHAIN", color: "text-violet-400",  text: "Append to Postgres WORM store · update chain head" },
                    { prefix: "EPOCH", color: "text-emerald-400", text: "Broadcast chain-head epoch receipt every 60 s via SSE" },
                    { prefix: "EXPORT",color: "text-sky-400",     text: "OSCAL-native export · DOE Order 205.1C posture bundle" },
                  ].map(r => (
                    <div key={r.prefix} className="flex items-start gap-3">
                      <span className={`shrink-0 w-14 text-right ${r.color} font-bold`}>{r.prefix}</span>
                      <span className="text-muted-foreground/70 leading-relaxed">{r.text}</span>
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

              {/* Platform Options */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  Hub Platform Options — choose the machine that runs the Hub
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Mac – Power */}
                  <div className="bg-card/30 border border-violet-500/25 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Apple className="w-4 h-4 text-violet-400 shrink-0" />
                      <span className="text-xs font-mono font-bold text-violet-300">macOS — MacBook Pro M5</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground/70 leading-relaxed mb-2">
                      48 GB unified memory · llama3.1:70b local model · full Nucleus KISS codec.
                      Best for running all 10 vertical stacks simultaneously at a live demo.
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {["install-mac-hub.sh", "NODE_ROLE=hub", "llama3.1:70b", "48 GB"].map(c => (
                        <span key={c} className="text-[9px] font-mono px-1.5 py-0.5 bg-violet-500/10 border border-violet-500/20 text-violet-300/70 rounded">{c}</span>
                      ))}
                    </div>
                  </div>

                  {/* Mac – Entry */}
                  <div className="bg-card/30 border border-cyan-500/25 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Apple className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span className="text-xs font-mono font-bold text-cyan-300">macOS — Mac Mini M4</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground/70 leading-relaxed mb-2">
                      16 GB unified memory · llama3.1:32b local model · runs all 8 Pi nodes.
                      Compact desktop option — sits in a rack or ships to a site.
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {["install-mac-hub.sh", "NODE_ROLE=hub", "llama3.1:32b", "16 GB"].map(c => (
                        <span key={c} className="text-[9px] font-mono px-1.5 py-0.5 bg-cyan-500/10 border border-cyan-500/20 text-cyan-300/70 rounded">{c}</span>
                      ))}
                    </div>
                  </div>

                  {/* Windows PC */}
                  <div className="bg-card/30 border border-blue-500/25 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Monitor className="w-4 h-4 text-blue-400 shrink-0" />
                      <span className="text-xs font-mono font-bold text-blue-300">Windows 10 / 11 PC</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground/70 leading-relaxed mb-2">
                      16 GB+ RAM · Node.js + Postgres + Ollama run natively on Windows.
                      Pi nodes connect over LAN exactly as they do to a Mac Hub.
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {["install-windows.ps1", "install-windows-hub.ps1", "NODE_ROLE=hub", "HOST=0.0.0.0"].map(c => (
                        <span key={c} className="text-[9px] font-mono px-1.5 py-0.5 bg-blue-500/10 border border-blue-500/20 text-blue-300/70 rounded">{c}</span>
                      ))}
                    </div>
                  </div>

                  {/* Windows Server */}
                  <div className="bg-card/30 border border-emerald-500/25 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Server className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-xs font-mono font-bold text-emerald-300">Windows Server 2019 / 2022</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground/70 leading-relaxed mb-2">
                      32 GB+ RAM · enterprise deployment · runs as a Windows Service via NSSM.
                      Connects up to 64 Pi field nodes; survives server reboots automatically.
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {["install-windows.ps1", "install-windows-hub.ps1", "start-windows-hub.ps1", "NSSM service"].map(c => (
                        <span key={c} className="text-[9px] font-mono px-1.5 py-0.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-300/70 rounded">{c}</span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Cross-platform note */}
                <div className="mt-3 flex items-start gap-2 bg-card/20 border border-border/30 rounded-xl px-4 py-3">
                  <Network className="w-4 h-4 text-muted-foreground/40 shrink-0 mt-0.5" />
                  <p className="text-[11px] text-muted-foreground/60 leading-relaxed">
                    <strong className="text-foreground/70">Mixed fleet:</strong> Pi field nodes connect by Hub URL — they don't care whether the Hub is Mac or Windows.
                    A Mac Mini can also act as an <em>edge agent</em> reporting to a Windows Hub by running{" "}
                    <code className="font-mono text-cyan-400/70 text-[10px]">install-field-agent.sh --hub-url &lt;windows-ip&gt;:8080</code>.
                    Your Mac Hub and your colleague's Windows Hub are fully independent deployments on separate networks.
                  </p>
                </div>
              </div>

              {/* Pi Field Agent Connection Commands */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  Connect a Pi Field Agent
                </div>
                <div className="rounded-xl border border-border/40 bg-card/20 divide-y divide-border/20">
                  {/* Linux / macOS Pi */}
                  <div className="px-4 py-3">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest">Linux / Pi OS</span>
                    </div>
                    <code className="block text-[10px] font-mono text-cyan-300/80 bg-black/30 rounded-lg px-3 py-2 leading-relaxed break-all">
                      bash &lt;(curl -fsSL http://&lt;HUB_IP&gt;:8080/api-server/api/pi-telemetry/install-script) --hub-url http://&lt;HUB_IP&gt;:8080
                    </code>
                    <p className="mt-1 text-[10px] text-muted-foreground/50">
                      Replace <code className="font-mono text-cyan-400/60">&lt;HUB_IP&gt;</code> with the LAN IP from hub-info.env — or from <code className="font-mono text-cyan-400/60">configure-network-demo.sh</code>.
                    </p>
                  </div>
                  {/* Windows Pi (rare, but supported) */}
                  <div className="px-4 py-3">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest">Windows Field Node</span>
                    </div>
                    <code className="block text-[10px] font-mono text-emerald-300/80 bg-black/30 rounded-lg px-3 py-2 leading-relaxed break-all">
                      irm http://&lt;HUB_IP&gt;:8080/api-server/api/pi-telemetry/install-script/win | iex
                    </code>
                  </div>
                  {/* MINT Pi in topology */}
                  <div className="px-4 py-3 bg-emerald-500/5">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] font-mono text-emerald-400/70 uppercase tracking-widest">MINT Pi in path</span>
                    </div>
                    <p className="text-[10px] text-muted-foreground/55 leading-relaxed">
                      When a MINT™ Pi is installed, run <code className="font-mono text-emerald-300/70">configure-network-demo.sh</code> — it auto-detects the topology and prints the correct <code className="font-mono text-emerald-300/70">HUB_URL</code>. Pi field agents use the MINT Pi's fleet IP; their connection command is identical in format.
                    </p>
                  </div>
                </div>
              </div>

              {/* Footer note */}
              <div className="flex items-start gap-2 bg-violet-500/5 border border-violet-500/20 rounded-xl px-4 py-3">
                <CheckCircle2 className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
                <p className="text-xs text-muted-foreground/70 leading-relaxed">
                  The Nucleus Hub issues an <strong className="text-violet-300">epoch receipt</strong> every 60 seconds — a signed, CRTA-anchored snapshot of the current chain head across all 8 Pi nodes. Auditors can verify the full chain offline without re-downloading all individual receipts.
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
