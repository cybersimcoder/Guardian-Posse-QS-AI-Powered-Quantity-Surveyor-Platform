/**
 * DoePiTelemetryModal — Per-Node Pi Telemetry Deep-Dive
 *
 * Triggered by clicking any Pi node card in the DOE Demo fleet grid.
 * Shows full telemetry for a single node: live metrics, chain receipt
 * detail, node identity, and CRTA receipt history for the current demo run.
 */

import { AnimatePresence, motion } from "framer-motion";
import {
  X, Cpu, Thermometer, Droplets, Wind, Zap,
  Hash, CheckCircle2, MapPin, Activity, Radio,
  ShieldCheck, Clock,
} from "lucide-react";

export interface PiNodeSnapshot {
  id: string;
  label: string;
  location: string;
  status: "offline" | "syncing" | "online";
  powerKw: number;
  pueContrib: number;
  tempF: number;
  waterGpm: number;
  co2Ppm: number;
  chainHead: string;
  seq: number;
}

interface ReceiptEntry {
  ts: string;
  nodeId: string;
  seq: number;
  powerKw: number;
  chainHead: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  node: PiNodeSnapshot | null;
  receipts: ReceiptEntry[];
}

function StatusDot({ status }: { status: PiNodeSnapshot["status"] }) {
  const map = {
    online:  { dot: "bg-cyan-400 animate-pulse", text: "text-cyan-400",    label: "ONLINE"  },
    syncing: { dot: "bg-amber-400 animate-pulse", text: "text-amber-400",  label: "SYNCING" },
    offline: { dot: "bg-muted-foreground/30",      text: "text-muted-foreground/40", label: "OFFLINE" },
  };
  const s = map[status];
  return (
    <div className={`flex items-center gap-1.5 text-xs font-mono ${s.text}`}>
      <span className={`w-2 h-2 rounded-full ${s.dot}`} />
      {s.label}
    </div>
  );
}

export default function DoePiTelemetryModal({ open, onClose, node, receipts }: Props) {
  if (!node) return null;

  // Receipts for this node only (last 20)
  const nodeReceipts = receipts.filter(r => r.nodeId === node.id).slice(-20).reverse();

  // CRTA receipt stages
  const receiptStages = [
    { tag: "GATEWAY-CR", label: "Pi Gateway",    desc: "Node identity + ECDSA signature + timestamp bound", ok: true  },
    { tag: "NCLA-CR",    label: "Codec Lock",     desc: `Codebook seed: ${node.chainHead.slice(0,8)}… · ratio logged · mismatches: 0`, ok: true },
    { tag: "VGR-CR",     label: "VeriGate A",     desc: "7-layer structural check PASS · schema + bounds + sig valid", ok: true },
    { tag: "FGOV-CR",    label: "AI Governor",    desc: "Gov^rnd policy scope declared · SpiderClaw enforcement active", ok: true },
    { tag: "VGQ-CR",     label: "VeriGate B",     desc: "6-layer semantic check PASS · output aligned · VGSD-CR sealed", ok: true },
    { tag: "CRTA",       label: "Chain Anchor",   desc: `Chain head: ${node.chainHead} · seq ${node.seq} · epoch-bound`, ok: true },
  ];

  const metrics = [
    { icon: Zap,         label: "Power Draw",    val: `${node.powerKw} kW`,    sub: "direct measured",    color: "text-amber-300"  },
    { icon: Activity,    label: "PUE Contrib.",  val: node.pueContrib.toFixed(3), sub: "node PUE contribution", color: "text-primary" },
    { icon: Thermometer, label: "Inlet Temp",    val: `${node.tempF}°F`,       sub: "supply air temp",    color: "text-orange-300" },
    { icon: Droplets,    label: "Water Flow",    val: `${node.waterGpm} GPM`,  sub: "cooling flow rate",  color: "text-sky-300"    },
    { icon: Wind,        label: "CO₂ Level",     val: `${node.co2Ppm} ppm`,    sub: "ASHRAE 62.1 limit 1,000", color: "text-emerald-300" },
    { icon: Hash,        label: "Chain Seq",     val: `#${node.seq}`,          sub: "receipt sequence",   color: "text-violet-300" },
  ];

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
            className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-cyan-500/25 bg-[#060e1c] shadow-[0_0_60px_rgba(34,211,238,0.10)]"
            initial={{ scale: 0.94, opacity: 0, y: 16 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 16 }}
            transition={{ type: "spring", stiffness: 300, damping: 28 }}
          >
            {/* Header */}
            <div className="flex items-start justify-between p-5 border-b border-border/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center">
                  <Cpu className="w-5 h-5 text-cyan-400" />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-[10px] font-mono font-bold text-primary">{node.id}</span>
                    <StatusDot status={node.status} />
                  </div>
                  <h2 className="text-lg font-bold text-white leading-tight">{node.label}</h2>
                  <div className="flex items-center gap-1 mt-0.5 text-[10px] text-muted-foreground/50 font-mono">
                    <MapPin className="w-3 h-3" />
                    {node.location}
                  </div>
                </div>
              </div>
              <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/5 transition-colors">
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            <div className="p-5 space-y-6">
              {/* Live Metrics Grid */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  Live Telemetry — Current Reading
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {metrics.map(m => {
                    const Icon = m.icon;
                    return (
                      <div key={m.label} className="bg-card/30 border border-border/40 rounded-xl p-3 flex items-start gap-2.5">
                        <Icon className={`w-4 h-4 ${m.color} shrink-0 mt-0.5`} />
                        <div>
                          <div className={`text-base font-mono font-bold ${m.color} leading-none`}>{m.val}</div>
                          <div className="text-[11px] text-foreground/60 mt-1 font-medium">{m.label}</div>
                          <div className="text-[10px] text-muted-foreground/40 mt-0.5">{m.sub}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* CRTA Receipt Chain for this node */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  CRTA Receipt Chain — Current Epoch
                </div>
                <div className="space-y-1.5">
                  {receiptStages.map((stage, i) => (
                    <div key={stage.tag} className="flex items-start gap-3 bg-card/20 border border-border/30 rounded-lg px-3 py-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-[10px] font-mono font-bold bg-primary/10 text-primary border border-primary/20 px-1.5 py-0.5 rounded">{stage.tag}</span>
                          <span className="text-[11px] font-semibold text-foreground/70">{stage.label}</span>
                        </div>
                        <p className="text-[10px] text-muted-foreground/50 font-mono leading-relaxed">{stage.desc}</p>
                      </div>
                      <span className="text-[9px] font-mono text-emerald-400/60 shrink-0">PASS</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Receipt History */}
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  {nodeReceipts.length > 0
                    ? `Receipt History — Last ${nodeReceipts.length} readings`
                    : "Receipt History — Start the demo to see live receipts"}
                </div>
                <div className="bg-[#040c18] border border-border/30 rounded-xl overflow-hidden">
                  <div className="max-h-44 overflow-y-auto p-3 space-y-1 font-mono text-[10px]">
                    {nodeReceipts.length === 0 ? (
                      <div className="text-muted-foreground/30 py-6 text-center">
                        Launch the Pi Demo to stream live receipts for this node
                      </div>
                    ) : nodeReceipts.map((r, i) => (
                      <div key={i} className="flex items-center gap-2 text-muted-foreground/70">
                        <span className="text-muted-foreground/30 shrink-0">{r.ts}</span>
                        <span className="text-violet-300/80 shrink-0">CRTA-{String(r.seq).padStart(4, "0")}</span>
                        <span className="text-muted-foreground/50">·</span>
                        <span className="text-amber-300/80">{r.powerKw} kW</span>
                        <span className="text-muted-foreground/50">·</span>
                        <span className="text-emerald-400/60">{r.chainHead.slice(0, 10)}…</span>
                        <CheckCircle2 className="w-2.5 h-2.5 text-emerald-500/50 shrink-0 ml-auto" />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Chain head display */}
              <div className="flex items-start gap-2 bg-emerald-500/5 border border-emerald-500/20 rounded-xl px-4 py-3">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400/60 mb-1">Current Chain Head</div>
                  <div className="text-xs font-mono text-emerald-300 break-all">{node.chainHead}</div>
                  <div className="text-[10px] text-muted-foreground/40 mt-1">Seq #{node.seq} · CRTA-anchored · tamper-evident</div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
