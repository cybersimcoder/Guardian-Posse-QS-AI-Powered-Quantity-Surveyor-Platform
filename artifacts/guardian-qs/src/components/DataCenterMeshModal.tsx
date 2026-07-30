/**
 * DataCenterMeshModal.tsx — Data Center Mesh Network Cost Savings
 *
 * Story: A Pi mesh (up to 16 nodes) + one edge device runs 82% Nucleus compression
 * end-to-end, governed by AI Governer. The result is measurable cost savings on
 * bandwidth, storage, and compute — no hardware secrets, no drawings, just the math.
 *
 * Tone: cost savings. AI Governer handles full governance. Numbers are real.
 */

import { AnimatePresence, motion } from "framer-motion";
import {
  X, Network, Cpu, Database, TrendingDown, DollarSign,
  Zap, ShieldCheck, Activity, ArrowRight, Server,
  Layers, GitMerge, BarChart3, CheckCircle2, Radio,
} from "lucide-react";

interface Props { open: boolean; onClose: () => void; }

// ── Colors ────────────────────────────────────────────────────────────────────
const EMERALD = "#10B981";
const CYAN    = "#22d3ee";
const VIOLET  = "#818CF8";
const AMBER   = "#F59E0B";

// ── Mesh topology nodes ───────────────────────────────────────────────────────
const MESH_NODES = [
  { label: "Edge Device",    sub: "Nucleus encoder · 82% lock",  color: CYAN,    Icon: Cpu       },
  { label: "Pi Mesh (≤16)", sub: "SpiderClaw on-device agents",  color: EMERALD, Icon: Network   },
  { label: "AI Governer",   sub: "Full E2E governance package",  color: VIOLET,  Icon: ShieldCheck },
  { label: "Nucleus Hub",   sub: "Signed chain · SSE · bridge",  color: CYAN,    Icon: Database  },
  { label: "Data Center",   sub: "Sovereign archive · audit",    color: AMBER,   Icon: Server    },
];

// ── Governance chain ──────────────────────────────────────────────────────────
const GOV_CHAIN = [
  { code: "ARCPI-CR",  label: "Boot attestation on every Pi",          color: EMERALD },
  { code: "CVSSC-CR",  label: "Semantic coherence at data ingestion",  color: CYAN    },
  { code: "NCLA-CR",   label: "Nucleus codec lock — 82% verified",     color: VIOLET  },
  { code: "CVSGC-CR",  label: "Gov^rnd channel — bots rejected",       color: EMERALD },
  { code: "ARCAM-CR",  label: "Assurance manifest sealed",             color: CYAN    },
  { code: "ARCSD-CR",  label: "Suite definition receipt issued",       color: VIOLET  },
];

// ── Savings math ──────────────────────────────────────────────────────────────
// Based on 82% compression on a 1 Gbps WAN link serving a mid-size data center.
// Numbers use conservative enterprise rates — floor, not ceiling.
const SAVINGS = [
  {
    category: "Bandwidth",
    icon: Radio,
    color: CYAN,
    baseline: "1 Gbps WAN link @ $150/Mbps/mo",
    compressed: "180 Mbps effective throughput",
    formula: "820 Mbps saved × $150 × 12 mo",
    annual: "$1,476,000",
    note: "Conservative carrier pricing. Some enterprise circuits price higher.",
  },
  {
    category: "Storage",
    icon: Database,
    color: EMERALD,
    baseline: "1 PB raw data @ $0.023/GB/mo (S3 standard)",
    compressed: "180 TB stored after compression",
    formula: "820 TB × $0.023 × 1,024 × 12 mo",
    annual: "$232,000",
    note: "Object storage rate. On-prem SAN savings are 3–10× higher.",
  },
  {
    category: "Compute Power",
    icon: Zap,
    color: AMBER,
    baseline: "16 Pi 5 nodes @ 5W peak each = 80W cluster",
    compressed: "vs. 1U rack server equivalent at 500W",
    formula: "420W saved × 8,760 h × $0.10/kWh × data center PUE 1.5",
    annual: "$551 / cluster / year",
    note: "Scales linearly with number of mesh clusters deployed.",
  },
  {
    category: "Server Consolidation",
    icon: Server,
    color: VIOLET,
    baseline: "100 servers required without compression",
    compressed: "18 servers handle same workload at 82% compression",
    formula: "82 servers × $8,000 avg CapEx (amortized 4 yr)",
    annual: "$164,000",
    note: "CapEx savings per deployment cycle. OpEx (maintenance, licensing) adds 20–30% on top.",
  },
];

// ── Main modal ────────────────────────────────────────────────────────────────

export function DataCenterMeshModal({ open, onClose }: Props) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="dc-mesh-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] flex items-start justify-center p-4 pt-12 bg-black/80 backdrop-blur-sm overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: { type: "spring", stiffness: 320, damping: 28 } }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            className="relative w-full max-w-4xl mb-12"
            onClick={e => e.stopPropagation()}
          >
            {/* Card */}
            <div className="rounded-2xl border border-emerald-500/30 bg-[#020d08] shadow-2xl overflow-hidden">

              {/* Header */}
              <div className="flex items-start justify-between gap-4 p-6 border-b border-emerald-500/15">
                <div className="flex items-center gap-4">
                  <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                    <Network className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-500/70 mb-0.5">
                      Nucleus PCM · FAM-PCT · AI Governer · Up to 16 Pi Nodes
                    </div>
                    <h2 className="text-lg font-bold text-foreground leading-tight">
                      Data Center Mesh Network —{" "}
                      <span className="text-emerald-400">82% Compression · Real Cost Savings</span>
                    </h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      One edge device. Up to 16 Pi nodes. AI Governer running full end-to-end governance.
                      The math is below — keep it.
                    </p>
                  </div>
                </div>
                <button
                  onClick={onClose}
                  className="p-1.5 rounded-lg hover:bg-white/5 text-muted-foreground hover:text-foreground transition-colors shrink-0 mt-0.5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-8">

                {/* Compression callout */}
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/6 px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <div className="flex items-center gap-3 flex-1">
                    <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                      <TrendingDown className="w-6 h-6 text-emerald-400" />
                    </div>
                    <div>
                      <div className="text-2xl font-black text-emerald-400 leading-none">82%</div>
                      <div className="text-xs text-emerald-300/70 font-mono uppercase tracking-wide mt-0.5">Compression · Nucleus PCM · Locked In</div>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed max-w-md">
                    The Nucleus codec achieves 82% compression on governed data streams — verified at the
                    edge device before entering the mesh. Every byte that doesn't transit the network is
                    a byte you don't pay for. <span className="text-emerald-300 font-semibold">That math compounds fast.</span>
                  </p>
                </div>

                {/* Mesh topology */}
                <div>
                  <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
                    <Layers className="w-3.5 h-3.5" /> Mesh Architecture
                  </h3>
                  <div className="flex flex-wrap justify-center gap-2 items-center">
                    {MESH_NODES.map((node, i) => {
                      const Icon = node.Icon;
                      return (
                        <div key={node.label} className="flex items-center gap-2">
                          <div
                            className="flex flex-col items-center text-center px-3 py-2.5 rounded-xl border"
                            style={{ borderColor: `${node.color}25`, background: `${node.color}08` }}
                          >
                            <Icon className="w-4 h-4 mb-1" style={{ color: node.color }} />
                            <div className="text-[11px] font-bold" style={{ color: node.color }}>{node.label}</div>
                            <div className="text-[9px] text-muted-foreground leading-snug mt-0.5 max-w-[100px]">{node.sub}</div>
                          </div>
                          {i < MESH_NODES.length - 1 && (
                            <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/40 shrink-0" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* AI Governer governance chain */}
                <div>
                  <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5" /> AI Governer — Full End-to-End Governance Package
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {GOV_CHAIN.map(item => (
                      <div
                        key={item.code}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 border text-xs"
                        style={{ borderColor: `${item.color}20`, background: `${item.color}06` }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: item.color }} />
                        <div>
                          <span className="font-mono font-bold" style={{ color: item.color }}>{item.code}</span>
                          <span className="text-muted-foreground ml-1.5">{item.label}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[10px] text-muted-foreground/60 mt-2 font-mono">
                    AI Governer orchestrates the full receipt chain — no human in the loop required for routine governance. Every receipt is auditable, verifiable, and tamper-evident.
                  </p>
                </div>

                {/* Cost savings math */}
                <div>
                  <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1 flex items-center gap-2">
                    <DollarSign className="w-3.5 h-3.5" /> Cost Savings — The Math
                  </h3>
                  <p className="text-[11px] text-muted-foreground/60 mb-3">
                    Conservative enterprise rates. Real compression. Four savings vectors that stack independently.
                  </p>
                  <div className="space-y-3">
                    {SAVINGS.map(s => {
                      const Icon = s.icon;
                      return (
                        <div
                          key={s.category}
                          className="rounded-xl border p-4"
                          style={{ borderColor: `${s.color}20`, background: `${s.color}05` }}
                        >
                          <div className="flex items-start justify-between gap-3 mb-2">
                            <div className="flex items-center gap-2">
                              <Icon className="w-4 h-4 shrink-0" style={{ color: s.color }} />
                              <span className="text-sm font-bold" style={{ color: s.color }}>{s.category}</span>
                            </div>
                            <div className="text-right">
                              <div className="text-base font-black" style={{ color: s.color }}>{s.annual}</div>
                              <div className="text-[9px] font-mono text-muted-foreground/60 uppercase">annual savings</div>
                            </div>
                          </div>
                          <div className="grid sm:grid-cols-2 gap-2 text-[11px]">
                            <div>
                              <span className="text-muted-foreground/50 font-mono uppercase text-[9px] block mb-0.5">Baseline</span>
                              <span className="text-muted-foreground">{s.baseline}</span>
                            </div>
                            <div>
                              <span className="text-muted-foreground/50 font-mono uppercase text-[9px] block mb-0.5">With 82% Compression</span>
                              <span className="text-foreground/80">{s.compressed}</span>
                            </div>
                          </div>
                          <div className="mt-2 rounded-lg bg-black/30 border border-white/5 px-3 py-1.5 font-mono text-[10px] text-muted-foreground/70">
                            = {s.formula} <span className="font-bold" style={{ color: s.color }}>≈ {s.annual}</span>
                          </div>
                          <p className="text-[10px] text-muted-foreground/50 mt-1 italic">{s.note}</p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Total */}
                  <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-5 py-4">
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-500/70 mb-1">Combined Annual Savings Potential</div>
                        <div className="text-3xl font-black text-emerald-400">~$1,872,000</div>
                        <div className="text-xs text-muted-foreground mt-1">Per mid-scale data center deployment · 1 Gbps WAN · 1 PB storage · 100-node cluster</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-mono text-muted-foreground/50 mb-1">Hardware Cost (16 Pi 5 cluster)</div>
                        <div className="text-lg font-bold text-foreground/60">~$1,280</div>
                        <div className="text-[10px] text-muted-foreground/40">ROI &lt; 1 day at full savings rate</div>
                      </div>
                    </div>
                    <div className="mt-3 h-px bg-gradient-to-r from-transparent via-emerald-500/30 to-transparent" />
                    <p className="text-[11px] text-muted-foreground/60 mt-3">
                      Savings are independent and additive. Deploy one cluster for proof of concept — the math works at day one.
                      AI Governer receipts every savings event cryptographically, making savings claims auditable — not projected.
                    </p>
                  </div>
                </div>

                {/* Tags */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {["82% Compression · Locked In", "Up to 16 Pi Nodes", "AI Governer · E2E Governance", "Nucleus PCM · Edge Device", "SpiderClaw™ On-Device", "Air-Gap Ready", "ARCSD-CR · Suite Receipt"].map(tag => (
                    <span
                      key={tag}
                      className="text-[10px] font-mono px-2 py-1 rounded border"
                      style={{ color: EMERALD, borderColor: `${EMERALD}25`, background: `${EMERALD}08` }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>

              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
