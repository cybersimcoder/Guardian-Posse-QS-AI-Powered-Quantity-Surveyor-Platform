// GpPlatformMap.tsx
// Inline GP Platform Map — replaces Sovereign Site Composer section on hub
// Animated 6-domain network graph + tab strip + detail panel

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight } from "lucide-react";

const BASE = "/guardianposse-grid/";

const DOMAINS = [
  {
    id: "aicore",
    label: "AI CORE",
    color: "#00E5FF",
    cx: 50, cy: 12,
    breadcrumb: "PCM^RTOS · VERIGATE · GOV CHAIN",
    title: "Verified AI Core",
    desc: "The cryptographic root of every receipt in the platform. PCM^RTOS is the codec; VeriGate is the gate; the Governer chain is the audit enforcer.",
    families: 8,
    href: "aigoverner-rtos",
  },
  {
    id: "network",
    label: "NETWORK",
    color: "#8B5CF6",
    cx: 84, cy: 28,
    breadcrumb: "SPNSD-CR · MESH RELAY · PQ COMMS",
    title: "Sovereign Mesh Network",
    desc: "Every node registration, heartbeat, and route entry is a GP receipt. ML-KEM-768 encrypted relay — verified, air-gapped, provable across any topology.",
    families: 6,
    href: "gp-relay-live",
  },
  {
    id: "infrastructure",
    label: "INFRASTRUCTURE",
    color: "#F59E0B",
    cx: 87, cy: 68,
    breadcrumb: "GP_RTOS · PI DEPLOY · EDGE CLOUD",
    title: "Sovereign Infrastructure",
    desc: "From a Raspberry Pi to a data center rack — GP_RTOS controls the scheduler. Every deployment tier receipted at install time. Air-gap ready on day one.",
    families: 10,
    href: "aigoverner-rtos",
  },
  {
    id: "compliance",
    label: "COMPLIANCE",
    color: "#10B981",
    cx: 50, cy: 88,
    breadcrumb: "CMMC · NERC-CIP · NIST 800-82",
    title: "Continuous ATO Compliance",
    desc: "SpiderClaw auto-maps every finding to CMMC, NERC CIP, and NIST 800-82 controls. ATO evidence generated in real time — not assembled after the fact.",
    families: 12,
    href: "zeroclaw",
  },
  {
    id: "threatintel",
    label: "THREAT INTEL",
    color: "#EF4444",
    cx: 13, cy: 68,
    breadcrumb: "SPIDERCLAW · KEV FEED · C2 CHAIN",
    title: "Autonomous Threat Detection",
    desc: "ZeroClaw scans OT/IT topology continuously. Every KEV hit, every anomaly, becomes a chained receipt — not just an alert that can be dismissed.",
    families: 7,
    href: "zeroclaw",
  },
  {
    id: "legal",
    label: "LEGAL",
    color: "#F97316",
    cx: 16, cy: 28,
    breadcrumb: "VERIGATE · LEGAL AI · OSCAL",
    title: "Legal Infrastructure",
    desc: "VeriGate seals every AI legal output into a tamper-evident receipt chain. OSCAL exports auto-generated. Every brief, every contract, chain-provable in court.",
    families: 5,
    href: "verigate-first-use-case",
  },
] as const;

type DomainId = typeof DOMAINS[number]["id"];

const HUB = { cx: 50, cy: 50, r: 9 };

const STATS = [
  { value: "890+", label: "INVENTIONS" },
  { value: "38",   label: "USPTO FILINGS" },
  { value: "6",    label: "GOVERNANCE DOMAINS" },
  { value: "36",   label: "PATENT FAMILIES" },
];

// ── Animated network SVG ───────────────────────────────────────────────────────
function NetworkSvg({ activeId, onSelect }: {
  activeId: DomainId | null;
  onSelect: (id: DomainId) => void;
}) {
  // Drive position from wall-clock time via RAF — smooth 60fps, cheap SVG math only
  const [ms, setMs] = useState(() => performance.now());
  const rafRef = useRef<number>(0);
  useEffect(() => {
    let running = true;
    function loop() {
      if (!running) return;
      setMs(performance.now());
      rafRef.current = requestAnimationFrame(loop);
    }
    rafRef.current = requestAnimationFrame(loop);
    return () => { running = false; cancelAnimationFrame(rafRef.current); };
  }, []);

  return (
    <svg viewBox="0 0 100 100" className="w-full" style={{ maxHeight: 380 }}>
      {/* Edges + flow dots */}
      {DOMAINS.map((d, i) => {
        const active = activeId === d.id;
        // Each dot completes one full cycle every 2.8 s, staggered by lane
        const phase = ((ms / 2800 + i / DOMAINS.length) % 1);
        const dotX = d.cx + (HUB.cx - d.cx) * phase;
        const dotY = d.cy + (HUB.cy - d.cy) * phase;
        return (
          <g key={d.id}>
            <line
              x1={d.cx} y1={d.cy} x2={HUB.cx} y2={HUB.cy}
              stroke={d.color}
              strokeWidth={active ? 0.55 : 0.22}
              opacity={active ? 0.75 : 0.28}
              strokeDasharray="1.4 2.2"
            />
            <circle cx={dotX} cy={dotY} r={0.85} fill={d.color} opacity={0.75} />
          </g>
        );
      })}

      {/* Hub: outer glow rings */}
      <circle cx={HUB.cx} cy={HUB.cy} r={HUB.r + 3}
        fill="#00E5FF" fillOpacity="0.03" stroke="#00E5FF" strokeWidth="0.18" />
      <circle cx={HUB.cx} cy={HUB.cy} r={HUB.r + 1.2}
        fill="#00E5FF" fillOpacity="0.05" stroke="#00E5FF" strokeWidth="0.28" />
      <circle cx={HUB.cx} cy={HUB.cy} r={HUB.r}
        fill="#00E5FF" fillOpacity="0.09" stroke="#00E5FF" strokeWidth="0.55" />

      {/* Spinning ring dots — driven by wall-clock ms, one full spin every 6 s */}
      {[0, 60, 120, 180, 240, 300].map(deg => {
        const rad = (deg + (ms / 6000) * 360) * Math.PI / 180;
        return (
          <circle key={deg}
            cx={HUB.cx + Math.cos(rad) * (HUB.r + 1.8)}
            cy={HUB.cy + Math.sin(rad) * (HUB.r + 1.8)}
            r="0.55" fill="#00E5FF" opacity="0.42" />
        );
      })}

      {/* Chip icon in hub */}
      <rect x={HUB.cx - 5} y={HUB.cy - 5.5} width={10} height={10} rx="1.5"
        fill="#00E5FF" fillOpacity="0.14" stroke="#00E5FF" strokeWidth="0.5" />
      <rect x={HUB.cx - 3} y={HUB.cy - 3.5} width={6} height={6} rx="0.8"
        fill="#00E5FF" fillOpacity="0.22" />

      {/* Hub labels below */}
      <text x={HUB.cx} y={HUB.cy + 13.8} textAnchor="middle"
        fontSize="2.5" fill="#00E5FF" fontWeight="bold" fontFamily="monospace">
        PCM^RTOS
      </text>
      <text x={HUB.cx} y={HUB.cy + 17.5} textAnchor="middle"
        fontSize="1.8" fill="#00E5FF" opacity="0.58" fontFamily="monospace">
        Receipt Engine
      </text>

      {/* Domain nodes */}
      {DOMAINS.map(d => {
        const active = activeId === d.id;
        const r = 7.5;
        const fs = d.label.length > 9 ? 1.75 : 2.2;
        return (
          <g key={d.id} onClick={() => onSelect(d.id)} style={{ cursor: "pointer" }}>
            {active && (
              <circle cx={d.cx} cy={d.cy} r={r + 2.8}
                fill={d.color} fillOpacity="0.07" stroke={d.color} strokeWidth="0.22" />
            )}
            <circle cx={d.cx} cy={d.cy} r={r}
              fill={d.color} fillOpacity={active ? 0.18 : 0.08}
              stroke={d.color} strokeWidth={active ? 0.6 : 0.32} />
            {/* Small shield/chip icon */}
            <rect x={d.cx - 2.4} y={d.cy - 4.2} width={4.8} height={4.8} rx="0.8"
              fill={d.color} fillOpacity={active ? 0.38 : 0.18} />
            <text x={d.cx} y={d.cy + 4.6} textAnchor="middle"
              fontSize={fs} fill={d.color} fontWeight="bold"
              fontFamily="monospace" opacity={active ? 1 : 0.78}>
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────
export default function GpPlatformMap() {
  const [activeId, setActiveId] = useState<DomainId>("aicore");
  const active = DOMAINS.find(d => d.id === activeId)!;

  return (
    <div className="relative mx-auto max-w-5xl px-4 sm:px-6 py-12">

      {/* Stats bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-10 text-center">
        {STATS.map(s => (
          <div key={s.label}>
            <div className="text-2xl sm:text-3xl font-black text-[#00E5FF]">{s.value}</div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/55 mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Network graph */}
      <div className="max-w-md mx-auto mb-5">
        <NetworkSvg activeId={activeId} onSelect={setActiveId} />
      </div>

      {/* Tab strip */}
      <div className="flex flex-wrap gap-2 justify-center mb-6">
        {DOMAINS.map(d => (
          <button
            key={d.id}
            onClick={() => setActiveId(d.id)}
            className="px-3.5 py-1.5 rounded-lg text-[11px] font-mono font-bold border transition-all"
            style={{
              borderColor: activeId === d.id ? d.color : `${d.color}28`,
              background: activeId === d.id ? `${d.color}16` : "transparent",
              color: activeId === d.id ? d.color : `${d.color}70`,
              boxShadow: activeId === d.id ? `0 0 14px ${d.color}18` : "none",
            }}
          >
            {d.label}
          </button>
        ))}
      </div>

      {/* Detail panel */}
      <AnimatePresence mode="wait">
        <motion.div
          key={active.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.16 }}
          className="rounded-2xl border p-5 sm:p-6"
          style={{
            borderColor: `${active.color}30`,
            background: `${active.color}06`,
            boxShadow: `0 0 40px ${active.color}0a`,
          }}
        >
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex-1 min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-widest mb-1.5" style={{ color: active.color }}>
                {active.breadcrumb}
              </div>
              <h3 className="text-xl sm:text-2xl font-black text-foreground mb-2">{active.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{active.desc}</p>
            </div>
            <div className="shrink-0 flex flex-col items-end gap-3 pt-1">
              <div className="px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold"
                style={{ background: `${active.color}16`, color: active.color, border: `1px solid ${active.color}38` }}>
                {active.families} Patent Families
              </div>
              <a
                href={`${BASE}${active.href}`}
                className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold transition-all hover:gap-3"
                style={{ color: active.color }}
              >
                Open tool <ArrowRight className="w-3 h-3" />
              </a>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
