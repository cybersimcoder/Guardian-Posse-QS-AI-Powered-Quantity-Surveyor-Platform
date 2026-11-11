// GpStackModal.tsx
// Full-screen GP platform stack overview modal
// Animated network graph + 7 capability cards
// Triggered from Home.tsx top banner

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, ArrowRight, ExternalLink } from "lucide-react";

const BASE = import.meta.env.BASE_URL ?? "/";

// ── Stack nodes ───────────────────────────────────────────────────────────────
const NODES = [
  {
    id: "gprtos",
    label: "GP_RTOS",
    sub: "Real-time OS kernel",
    color: "#EF4444",
    cx: 50, cy: 13,
    desc: "Hard-deadline task scheduler running sovereignty receipts at interrupt priority. A missed deadline is a chain event, not a silent drop.",
    href: "aigoverner-rtos",
  },
  {
    id: "aigoverner",
    label: "AI Governer™",
    sub: "Receipt-chained AI",
    color: "#8B5CF6",
    cx: 80, cy: 28,
    desc: "Every AI inference gets a CRTA receipt before the response returns. Chain-auditable AI decisions — on a Pi, offline, air-gapped.",
    href: "aigoverner-rtos",
  },
  {
    id: "govrnd",
    label: "Gov^rnd",
    sub: "Governance ratchet",
    color: "#00E5FF",
    cx: 87, cy: 58,
    desc: "Governance ratchet: each round of AI governance advances a verifiable state machine. No retroactive changes to prior rounds.",
    href: "cyber-ai-governance",
  },
  {
    id: "spiderclaw",
    label: "SpiderClaw",
    sub: "Threat detection mesh",
    color: "#F59E0B",
    cx: 72, cy: 85,
    desc: "Autonomous OT/IT topology scan — every finding a chained receipt. CMMC L1 auto-scan, KEV feed, C2 receipt chain on-prem.",
    href: "zeroclaw",
  },
  {
    id: "nucleus",
    label: "Nucleus",
    sub: "Sovereign codec",
    color: "#F97316",
    cx: 38, cy: 92,
    desc: "4–12× lossless compression with a CRTA receipt proving the ratio. PCM^RTOS encodes at hard deadline — no silent frame drops.",
    href: "pcm-testbed",
  },
  {
    id: "pqc",
    label: "PQC Enclave",
    sub: "Post-quantum vault",
    color: "#10B981",
    cx: 13, cy: 72,
    desc: "ML-KEM-768 + ML-DSA-65 key vault. NIST PQC-compliant signing on every chain receipt. CNSA 2.0 SHA-384/512 hash agility.",
    href: "pq-messenger",
  },
  {
    id: "pcmrtos",
    label: "PCM^RTOS",
    sub: "Pulse control codec",
    color: "#3B82F6",
    cx: 10, cy: 40,
    desc: "Pulse Control Memory running inside RTOS tasks — codec sovereignty from sensor edge to data center. Video, telemetry, command.",
    href: "rtos-sdk",
  },
] as const;

type NodeId = typeof NODES[number]["id"];

// Center hub
const HUB = { cx: 50, cy: 52, r: 8.5, label: "GP™", sub: "Platform Hub" };

// ── Animated network graph ─────────────────────────────────────────────────────
function NetworkGraph({ activeId, onSelect }: {
  activeId: NodeId | null;
  onSelect: (id: NodeId) => void;
}) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 250);
    return () => clearInterval(t);
  }, []);

  return (
    <svg
      viewBox="0 0 100 100"
      className="w-full h-full"
      style={{ maxHeight: 340 }}
    >
      {/* Edges + flow dots */}
      {NODES.map((n, i) => {
        const active = activeId === n.id;
        const phase = ((tick * 0.6 + i * 14) % 100) / 100;
        const dotX = n.cx + (HUB.cx - n.cx) * phase;
        const dotY = n.cy + (HUB.cy - n.cy) * phase;
        return (
          <g key={n.id}>
            <line
              x1={n.cx} y1={n.cy} x2={HUB.cx} y2={HUB.cy}
              stroke={n.color}
              strokeWidth={active ? 0.6 : 0.25}
              opacity={active ? 0.7 : 0.25}
              strokeDasharray="1.5 2"
            />
            <circle
              cx={dotX} cy={dotY} r={0.9}
              fill={n.color}
              opacity={0.7}
            />
          </g>
        );
      })}

      {/* Hub */}
      <circle cx={HUB.cx} cy={HUB.cy} r={HUB.r + 2}
        fill="#00E5FF" fillOpacity="0.06"
        stroke="#00E5FF" strokeWidth="0.3" />
      <circle cx={HUB.cx} cy={HUB.cy} r={HUB.r}
        fill="#00E5FF" fillOpacity="0.1"
        stroke="#00E5FF" strokeWidth="0.6" />
      {/* Spinning ring */}
      {[0,60,120,180,240,300].map((deg) => {
        const rad = (deg + tick * 3) * Math.PI / 180;
        return (
          <circle key={deg}
            cx={HUB.cx + Math.cos(rad) * (HUB.r + 1.2)}
            cy={HUB.cy + Math.sin(rad) * (HUB.r + 1.2)}
            r="0.5" fill="#00E5FF" opacity="0.4" />
        );
      })}
      <text x={HUB.cx} y={HUB.cy - 1} textAnchor="middle"
        fontSize="3.6" fill="#00E5FF" fontWeight="bold" fontFamily="monospace">
        GP™
      </text>
      <text x={HUB.cx} y={HUB.cy + 2.8} textAnchor="middle"
        fontSize="1.7" fill="#00E5FF" opacity="0.65" fontFamily="monospace">
        PLATFORM HUB
      </text>

      {/* Outer nodes */}
      {NODES.map((n) => {
        const active = activeId === n.id;
        const r = 7.5;
        return (
          <g key={n.id} onClick={() => onSelect(n.id)}
            style={{ cursor: "pointer" }}>
            {active && (
              <circle cx={n.cx} cy={n.cy} r={r + 2.5}
                fill={n.color} fillOpacity="0.08"
                stroke={n.color} strokeWidth="0.25" />
            )}
            <rect
              x={n.cx - r} y={n.cy - 4.5}
              width={r * 2} height={9}
              rx="1.5"
              fill={n.color} fillOpacity={active ? 0.18 : 0.08}
              stroke={n.color} strokeWidth={active ? 0.6 : 0.35}
            />
            <text x={n.cx} y={n.cy - 0.5} textAnchor="middle"
              fontSize="2.5" fill={n.color} fontWeight="bold"
              fontFamily="monospace" opacity={active ? 1 : 0.85}>
              {n.label}
            </text>
            <text x={n.cx} y={n.cy + 2.5} textAnchor="middle"
              fontSize="1.5" fill={n.color} opacity={active ? 0.7 : 0.5}
              fontFamily="monospace">
              {n.sub}
            </text>
          </g>
        );
      })}

      {/* Legend */}
      <circle cx="5" cy="97" r="0.8" fill="#00E5FF" opacity="0.6" />
      <text x="7" y="97.5" fontSize="1.6" fill="#6b7280" fontFamily="monospace">Flow → Hub</text>
      <text x="50" y="97.5" textAnchor="middle" fontSize="1.5" fill="#6b7280" fontFamily="monospace">
        CLICK ANY NODE TO EXPLORE
      </text>
    </svg>
  );
}

// ── Capability detail panel ────────────────────────────────────────────────────
function NodeDetail({ node }: { node: typeof NODES[number] }) {
  return (
    <motion.div
      key={node.id}
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -16 }}
      transition={{ duration: 0.2 }}
      className="flex flex-col gap-4"
    >
      <div className="flex items-center gap-3">
        <div className="w-3 h-3 rounded-full shrink-0"
          style={{ background: node.color, boxShadow: `0 0 8px ${node.color}60` }} />
        <div>
          <div className="text-lg font-black" style={{ color: node.color }}>{node.label}</div>
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">{node.sub}</div>
        </div>
      </div>
      <p className="text-sm text-foreground/80 leading-relaxed">{node.desc}</p>
      <a href={`${BASE}${node.href}`}
        className="inline-flex items-center gap-2 text-sm font-mono font-bold transition-all hover:gap-3"
        style={{ color: node.color }}>
        Open live tool <ArrowRight className="w-3.5 h-3.5" />
      </a>
    </motion.div>
  );
}

// ── Mini capability cards (grid below graph) ──────────────────────────────────
function CapabilityCard({ node, active, onClick }: {
  node: typeof NODES[number];
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="text-left rounded-xl border p-3.5 transition-all hover:scale-[1.02]"
      style={{
        borderColor: active ? `${node.color}60` : `${node.color}20`,
        background: active ? `${node.color}10` : `${node.color}05`,
        boxShadow: active ? `0 0 20px ${node.color}18` : "none",
      }}
    >
      <div className="text-sm font-black mb-0.5" style={{ color: node.color }}>{node.label}</div>
      <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground leading-tight">{node.sub}</div>
    </button>
  );
}

// ── Modal ─────────────────────────────────────────────────────────────────────
interface Props { onClose: () => void }

export default function GpStackModal({ onClose }: Props) {
  const [activeId, setActiveId] = useState<NodeId | null>(null);
  const activeNode = NODES.find(n => n.id === activeId) ?? null;

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [onClose]);

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex flex-col overflow-hidden"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}>
      <div className="absolute inset-0 bg-background/96 backdrop-blur-xl" onClick={onClose} />

      <motion.div
        className="relative z-10 flex flex-col w-full h-full overflow-y-auto"
        initial={{ scale: 0.97, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97, y: 16 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4 shrink-0">
          <div>
            <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-primary/60 mb-1">
              Guardian Posse™ · Full Stack
            </div>
            <h2 className="text-2xl font-black tracking-tight">
              <span className="text-primary">GP Platform</span> — Seven sovereign layers.
            </h2>
          </div>
          <button onClick={onClose}
            className="flex items-center justify-center w-9 h-9 rounded-full border border-border/40 bg-background/80 text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-0 min-h-0 px-6 pb-6">

          {/* Left — network graph */}
          <div className="flex flex-col gap-4">
            <div className="relative rounded-2xl border border-border/20 bg-card/20 overflow-hidden p-4"
              style={{ minHeight: 320 }}>
              {/* Ambient glow */}
              <div className="absolute inset-0 pointer-events-none">
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 rounded-full blur-[80px]"
                  style={{ background: "radial-gradient(circle, rgba(0,229,255,0.08) 0%, transparent 70%)" }} />
              </div>
              <NetworkGraph activeId={activeId} onSelect={setActiveId} />
            </div>

            {/* Mini cards */}
            <div className="grid grid-cols-4 gap-2">
              {NODES.map(n => (
                <CapabilityCard key={n.id} node={n} active={activeId === n.id}
                  onClick={() => setActiveId(id => id === n.id ? null : n.id)} />
              ))}
            </div>
          </div>

          {/* Right — detail / empty state */}
          <div className="lg:pl-8 pt-4 lg:pt-0 flex flex-col justify-start">
            <AnimatePresence mode="wait">
              {activeNode ? (
                <NodeDetail key={activeNode.id} node={activeNode} />
              ) : (
                <motion.div key="empty"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="flex flex-col gap-6">
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Click any node on the graph — or any card below — to see what it does and how to reach it.
                  </p>

                  {/* All 7 as full cards */}
                  <div className="space-y-3">
                    {NODES.map(n => (
                      <button key={n.id} onClick={() => setActiveId(n.id)}
                        className="w-full text-left flex items-start gap-3 rounded-xl border border-border/25 bg-card/20 p-3.5 hover:border-primary/30 transition-all group">
                        <div className="w-2.5 h-2.5 rounded-full shrink-0 mt-1"
                          style={{ background: n.color, boxShadow: `0 0 6px ${n.color}50` }} />
                        <div className="min-w-0">
                          <div className="text-sm font-bold mb-0.5 group-hover:text-foreground transition-colors"
                            style={{ color: n.color }}>{n.label}</div>
                          <div className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">{n.desc}</div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0 mt-0.5 text-muted-foreground/30 group-hover:text-primary transition-colors" />
                      </button>
                    ))}
                  </div>

                  {/* CTA */}
                  <div className="flex flex-wrap gap-3 pt-2">
                    <a href={`${BASE}pcm-testbed`}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-lg font-bold text-sm hover:bg-primary/90 transition-all">
                      PCM Testbed <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                    <a href="https://gpcybersecurity.com" target="_blank" rel="noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 border border-border bg-background/60 rounded-lg font-bold text-sm text-foreground hover:border-primary/40 transition-all">
                      gpcybersecurity.com <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
