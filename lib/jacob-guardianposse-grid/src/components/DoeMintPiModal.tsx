/**
 * DoeMintPiModal — MINT™ Networking Pi topology diagram + setup guide
 * FAM-MNT  GP-#1219–#1226  ·  MNTRL-CR / MNTFW-CR / MNTOB-CR / MNTSD-CR
 *
 * Shows:
 *   - Dual-NIC crossover topology diagram
 *   - Network segments (Hub ↔ MINT Pi ↔ Managed Switch ↔ Field Fleet)
 *   - Security layers (nftables, CRTA proxy, SNMP governance)
 *   - Demo-agnostic setup (any router / any switch)
 *   - Installation quick-start for three hub platforms
 */
import { AnimatePresence, motion } from "framer-motion";
import {
  X, Network, Shield, Cpu, ArrowRight, ArrowLeftRight,
  CheckCircle2, Zap, Activity, Server, Monitor, Apple,
  Radio, Lock, Eye, GitBranch,
} from "lucide-react";

interface Props {
  open: boolean;
  onClose: () => void;
}

// ── Receipt types emitted by the MINT Pi proxy ────────────────────────────────
const RECEIPTS = [
  { code: "MNTRL-CR", gp: "GP-#1219", label: "Relay Receipt",        desc: "Every 10-request batch + 60-second epoch seal" },
  { code: "MNTFW-CR", gp: "GP-#1220", label: "Firewall Gate",        desc: "nftables policy change + whitelist diff" },
  { code: "MNTOB-CR", gp: "GP-#1222", label: "OT/IT Boundary Gate",  desc: "IDMZ crossing event anchored to chain" },
  { code: "MNTSD-CR", gp: "GP-#1226", label: "Sovereignty Decl.",    desc: "Epoch-level sovereign posture attestation" },
];

// ── Security layers ────────────────────────────────────────────────────────────
const SECURITY_LAYERS = [
  {
    icon: Shield,
    color: "text-red-400",
    border: "border-red-500/25",
    label: "nftables Firewall",
    desc: "Deny-by-default. Only whitelisted field Pi IPs/MACs can reach the Hub port. Log every drop event.",
  },
  {
    icon: Eye,
    color: "text-cyan-400",
    border: "border-cyan-500/25",
    label: "Application-Layer Proxy",
    desc: "Node.js HTTP proxy inspects every request before forwarding. Injects x-gp-mint-node and x-gp-mint-head headers.",
  },
  {
    icon: GitBranch,
    color: "text-violet-400",
    border: "border-violet-500/25",
    label: "CRTA Chain Anchor",
    desc: "MNTRL-CR receipt every 10 requests + MNTFW-CR on every firewall policy change. Full chain integrity.",
  },
  {
    icon: Radio,
    color: "text-emerald-400",
    border: "border-emerald-500/25",
    label: "SNMP v3 Switch Governance",
    desc: "Polls managed switch via SNMP v3 every 30 s. No switch-side agent — no firmware change needed.",
  },
];

// ── Platform quick-start commands ─────────────────────────────────────────────
const PLATFORMS = [
  {
    icon: Apple,
    color: "text-violet-300",
    border: "border-violet-500/25",
    label: "Your Mac Hub",
    cmd: "sudo ifconfig <ETH-PORT> 10.10.10.1 netmask 255.255.255.252",
    note: "Run on the Mac after plugging in the crossover cable.",
  },
  {
    icon: Monitor,
    color: "text-blue-300",
    border: "border-blue-500/25",
    label: "Windows Hub",
    cmd: 'netsh interface ip set address "Ethernet 2" static 10.10.10.1 255.255.255.252',
    note: "Replace \"Ethernet 2\" with the adapter name for the crossover port.",
  },
  {
    icon: Cpu,
    color: "text-cyan-300",
    border: "border-cyan-500/25",
    label: "MINT Pi",
    cmd: "bash scripts/offline/install-mint-pi.sh",
    note: "Auto-detects dual NICs. Add --hub-iface eth0 --fleet-iface eth1 to specify.",
  },
];

export default function DoeMintPiModal({ open, onClose }: Props) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto py-8 px-4"
          style={{ background: "rgba(2,6,18,0.82)", backdropFilter: "blur(8px)" }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={e => { if (e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            className="relative w-full max-w-4xl rounded-2xl border border-emerald-500/20 bg-[#060e1c] shadow-2xl shadow-emerald-500/10"
            initial={{ scale: 0.96, opacity: 0, y: 16 }}
            animate={{ scale: 1,    opacity: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0, y: 16 }}
            transition={{ type: "spring", stiffness: 280, damping: 26 }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-border/30">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                  <Network className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <div className="text-base font-bold tracking-tight">MINT™ Networking Pi</div>
                  <div className="text-[11px] font-mono text-muted-foreground/60">
                    FAM-MNT · GP-#1219–#1226 · Network Security Gateway
                  </div>
                </div>
              </div>
              <button onClick={onClose} className="p-2 rounded-lg hover:bg-card/50 text-muted-foreground/60 hover:text-foreground transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="px-6 py-6 space-y-8">

              {/* Topology diagram */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">
                  Network Topology — Plug-and-Play Security Layer
                </div>
                <div className="bg-card/20 border border-emerald-500/15 rounded-2xl p-6">
                  {/* Visual topology */}
                  <div className="flex flex-col gap-3">

                    {/* Hub row */}
                    <div className="flex items-center gap-3">
                      <div className="flex-1 bg-violet-500/10 border border-violet-500/25 rounded-xl p-3 flex items-center gap-3">
                        <Server className="w-5 h-5 text-violet-400 shrink-0" />
                        <div>
                          <div className="text-xs font-mono font-bold text-violet-300">Hub Machine</div>
                          <div className="text-[10px] text-muted-foreground/60">Mac or Windows · 10.10.10.1/30 · port 8080</div>
                        </div>
                      </div>
                      <div className="flex flex-col items-center gap-0.5 shrink-0">
                        <div className="text-[9px] font-mono text-amber-400/70 uppercase tracking-wide">crossover</div>
                        <ArrowLeftRight className="w-5 h-5 text-amber-400" />
                        <div className="text-[9px] font-mono text-amber-400/70">10.10.10.0/30</div>
                      </div>
                      <div className="flex-1 bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3 flex items-center gap-3">
                        <Cpu className="w-5 h-5 text-emerald-400 shrink-0" />
                        <div>
                          <div className="text-xs font-mono font-bold text-emerald-300">MINT™ Pi</div>
                          <div className="text-[10px] text-muted-foreground/60">Dual NIC · eth0=10.10.10.2 · eth1=DHCP</div>
                        </div>
                      </div>
                    </div>

                    {/* Arrow down from MINT Pi */}
                    <div className="flex justify-end pr-[calc(50%-1rem)]">
                      <div className="flex flex-col items-center gap-0.5">
                        <div className="w-px h-6 bg-emerald-500/30" />
                        <div className="text-[9px] font-mono text-emerald-400/60 uppercase tracking-wide">proxy / route</div>
                        <div className="text-[9px] font-mono text-emerald-400/40">nftables NAT + CRTA</div>
                        <div className="w-px h-6 bg-emerald-500/30" />
                      </div>
                    </div>

                    {/* Switch row */}
                    <div className="flex justify-end">
                      <div className="w-[calc(50%+1rem)] bg-card/40 border border-border/40 rounded-xl p-3 flex items-center gap-3">
                        <Activity className="w-5 h-5 text-teal-400 shrink-0" />
                        <div>
                          <div className="text-xs font-mono font-bold text-teal-300">Managed Switch</div>
                          <div className="text-[10px] text-muted-foreground/60">Any vendor — Cisco / Ubiquiti / HP / Netgear · SNMP v3 polled</div>
                        </div>
                      </div>
                    </div>

                    {/* Field Pi fleet */}
                    <div className="flex justify-end">
                      <div className="w-[calc(50%+1rem)]">
                        <div className="flex justify-center gap-1 mb-1.5">
                          {["Pi-1", "Pi-2", "Pi-3", "Pi-4", "Pi-5", "Pi-6", "Pi-7", "Pi-8"].map(p => (
                            <div key={p} className="flex flex-col items-center gap-0.5">
                              <div className="w-px h-3 bg-border/40" />
                              <div className="px-1.5 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/25 text-[8px] font-mono text-cyan-400/70">{p}</div>
                            </div>
                          ))}
                        </div>
                        <div className="bg-cyan-500/5 border border-cyan-500/20 rounded-xl p-2 text-center">
                          <div className="text-[10px] font-mono text-cyan-400/70">Field Pi Fleet — HUB_URL = MINT Pi fleet IP</div>
                          <div className="text-[9px] text-muted-foreground/40 mt-0.5">Any broadcast domain · DHCP or static · any router</div>
                        </div>
                      </div>
                    </div>

                  </div>

                  {/* Key design note */}
                  <div className="mt-4 flex items-start gap-2 bg-card/20 border border-border/30 rounded-xl px-4 py-3">
                    <Zap className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <p className="text-[11px] text-muted-foreground/70 leading-relaxed">
                      <strong className="text-amber-300">Demo agnostic:</strong> Field Pis use the MINT Pi's switch-facing IP as their <code className="font-mono text-cyan-400/70 text-[10px]">HUB_URL</code> — identical format whether MINT Pi is present or Pis connect to Hub directly. Swap the MINT Pi in or out without reconfiguring any field Pi. Works with any router, any managed switch vendor, any IP range.
                    </p>
                  </div>
                </div>
              </div>

              {/* Security layers */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  Security Layers — What the MINT Pi Does
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {SECURITY_LAYERS.map(s => (
                    <div key={s.label} className={`bg-card/30 border ${s.border} rounded-xl p-4`}>
                      <div className="flex items-center gap-2 mb-2">
                        <s.icon className={`w-4 h-4 ${s.color} shrink-0`} />
                        <span className={`text-xs font-mono font-bold ${s.color}`}>{s.label}</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground/65 leading-relaxed">{s.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* CRTA receipts */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  CRTA Governance Receipts — 4 Types per Epoch
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {RECEIPTS.map(r => (
                    <div key={r.code} className="flex items-start gap-3 bg-card/20 border border-border/30 rounded-xl px-4 py-3">
                      <div className="shrink-0">
                        <span className="text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 px-2 py-0.5 rounded block text-center">{r.code}</span>
                        <span className="text-[8.5px] font-mono text-muted-foreground/40 block text-center mt-0.5">{r.gp}</span>
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold text-foreground/80 mb-0.5">{r.label}</div>
                        <div className="text-[10px] text-muted-foreground/55 leading-relaxed">{r.desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Hub-side setup per platform */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  Setup — Three Commands, Any Platform
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {PLATFORMS.map(p => (
                    <div key={p.label} className={`bg-card/30 border ${p.border} rounded-xl p-4`}>
                      <div className="flex items-center gap-2 mb-3">
                        <p.icon className={`w-4 h-4 ${p.color} shrink-0`} />
                        <span className={`text-xs font-mono font-bold ${p.color}`}>{p.label}</span>
                      </div>
                      <code className="block text-[9px] font-mono text-foreground/60 bg-black/30 border border-border/30 rounded-lg px-3 py-2 break-all leading-relaxed mb-2">
                        {p.cmd}
                      </code>
                      <p className="text-[10px] text-muted-foreground/50 leading-relaxed">{p.note}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Network probe */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  Demo-Agnostic Network Probe — Run Before Any Demo
                </div>
                <div className="bg-card/20 border border-border/30 rounded-xl p-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="text-[10px] font-mono font-bold text-foreground/60 mb-2">Auto-discover Hub + validate fleet</div>
                      <code className="block text-[10px] font-mono text-cyan-300/80 bg-black/30 border border-border/30 rounded-lg px-3 py-2 leading-relaxed">
                        bash scripts/offline/configure-network-demo.sh
                      </code>
                      <p className="text-[10px] text-muted-foreground/50 mt-2 leading-relaxed">
                        Scans the local network, finds the Hub, detects MINT Pi, tests every Pi, prints the correct HUB_URL.
                      </p>
                    </div>
                    <div>
                      <div className="text-[10px] font-mono font-bold text-foreground/60 mb-2">Write hub-info.env for field Pis</div>
                      <code className="block text-[10px] font-mono text-cyan-300/80 bg-black/30 border border-border/30 rounded-lg px-3 py-2 leading-relaxed">
                        bash scripts/offline/configure-network-demo.sh{"\n"}  --write-hub-info
                      </code>
                      <p className="text-[10px] text-muted-foreground/50 mt-2 leading-relaxed">
                        Generates hub-info.env with the correct HUB_URL for the physical setup. Copy to each Pi.
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {["Any router", "Any switch vendor", "DHCP or static IPs", "With or without MINT Pi", "Mac or Windows Hub"].map(t => (
                      <span key={t} className="text-[9px] font-mono px-2 py-0.5 bg-emerald-500/8 border border-emerald-500/20 text-emerald-400/60 rounded">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-start gap-2 bg-emerald-500/5 border border-emerald-500/20 rounded-xl px-4 py-3">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <p className="text-xs text-muted-foreground/70 leading-relaxed">
                  <strong className="text-emerald-300">Plug-and-play security:</strong> Crossover cable to Hub + managed switch for the fleet = isolated, CRTA-anchored network perimeter with zero switch firmware changes. Your Mac Hub and Windows Hub setups remain completely separate — MINT Pi is a per-deployment, per-network addition.
                </p>
              </div>

            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
