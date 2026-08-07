// AiGovernanceMap.tsx
// AI Governance Platform Map — same orbit / tab / detail motion as GpPlatformMap
// 6 governance layers: AI Governor · Audit Chain · Policy Gate · VeriGate · Evidence Vault · Compliance Map

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight } from "lucide-react";

const BASE = "/guardian-qs/";

const LAYERS = [
  {
    id: "aigovernor",
    label: "AI GOVERNOR",
    color: "#00E5FF",
    cx: 50, cy: 12,
    breadcrumb: "AI GOVERNER™ · RUNTIME ENFORCEMENT · GP CHAIN",
    title: "AI Governor™ Runtime",
    desc: "Every AI decision passes through the Governor before delivery. Prompt, context, model, output — each sealed into a cryptographic receipt that cannot be altered after the fact.",
    families: 10,
    href: "aigoverner-rtos",
  },
  {
    id: "auditchain",
    label: "AUDIT CHAIN",
    color: "#8B5CF6",
    cx: 84, cy: 28,
    breadcrumb: "HASH CHAIN · MERKLE ROOT · CRTA ANCHOR",
    title: "Real-Time Audit Chain",
    desc: "Every AI interaction is hash-chained at the moment of generation — not assembled retroactively. CRTA anchors provide a single root auditors can verify offline without touching the live system.",
    families: 8,
    href: "verigate-first-use-case",
  },
  {
    id: "policygate",
    label: "POLICY GATE",
    color: "#F59E0B",
    cx: 87, cy: 68,
    breadcrumb: "GOV POLICY · RULE ENGINE · ACCESS CONTROL",
    title: "Governance Policy Gate",
    desc: "Policies are enforced at the model boundary — not as post-hoc filters. Role, clearance, use-case, and regulatory context are evaluated per-request and encoded into the receipt.",
    families: 7,
    href: "aigoverner-rtos",
  },
  {
    id: "verigate",
    label: "VERIGATE",
    color: "#10B981",
    cx: 50, cy: 88,
    breadcrumb: "VERIGATE · LEGAL SEAL · OUTPUT ATTESTATION",
    title: "VeriGate Output Sealing",
    desc: "AI outputs are sealed by VeriGate before delivery to any downstream consumer. The seal includes model identity, prompt hash, and governance receipt — making AI outputs legally attestable.",
    families: 5,
    href: "verigate-first-use-case",
  },
  {
    id: "evidencevault",
    label: "EVIDENCE VAULT",
    color: "#EF4444",
    cx: 13, cy: 68,
    breadcrumb: "OSCAL EXPORT · ATO PACKAGE · COURT-READY",
    title: "AI Evidence Vault",
    desc: "Every governance receipt is aggregated into ATO packages, OSCAL exports, and court-ready evidence bundles — generated continuously, not assembled the week before an audit.",
    families: 9,
    href: "zeroclaw",
  },
  {
    id: "compliancemap",
    label: "COMPLIANCE",
    color: "#F97316",
    cx: 16, cy: 28,
    breadcrumb: "NIST AI RMF · EU AI ACT · CMMC AI CONTROLS",
    title: "AI Compliance Mapping",
    desc: "Receipts auto-map to NIST AI RMF, EU AI Act risk categories, and CMMC AI governance controls. Every finding, every gap, every remediation — traceable to a chain-anchored receipt.",
    families: 6,
    href: "zeroclaw",
  },
] as const;

type LayerId = typeof LAYERS[number]["id"];

const HUB = { cx: 50, cy: 50, r: 9 };

const STATS = [
  { value: "890+", label: "INVENTIONS" },
  { value: "38",   label: "USPTO FILINGS" },
  { value: "6",    label: "GOVERNANCE LAYERS" },
  { value: "36",   label: "PATENT FAMILIES" },
];

// ── Animated orbit SVG ─────────────────────────────────────────────────────────
function OrbitSvg({ activeId, onSelect }: {
  activeId: LayerId | null;
  onSelect: (id: LayerId) => void;
}) {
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
      {LAYERS.map((d, i) => {
        const active = activeId === d.id;
        const phase = ((ms / 2800 + i / LAYERS.length) % 1);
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

      {/* Hub outer glow rings */}
      <circle cx={HUB.cx} cy={HUB.cy} r={HUB.r + 3}
        fill="#6366f1" fillOpacity="0.03" stroke="#6366f1" strokeWidth="0.18" />
      <circle cx={HUB.cx} cy={HUB.cy} r={HUB.r + 1.2}
        fill="#6366f1" fillOpacity="0.05" stroke="#6366f1" strokeWidth="0.28" />
      <circle cx={HUB.cx} cy={HUB.cy} r={HUB.r}
        fill="#6366f1" fillOpacity="0.12" stroke="#6366f1" strokeWidth="0.55" />

      {/* Spinning ring dots — 6 s per revolution */}
      {[0, 60, 120, 180, 240, 300].map(deg => {
        const rad = (deg + (ms / 6000) * 360) * Math.PI / 180;
        return (
          <circle key={deg}
            cx={HUB.cx + Math.cos(rad) * (HUB.r + 1.8)}
            cy={HUB.cy + Math.sin(rad) * (HUB.r + 1.8)}
            r="0.55" fill="#6366f1" opacity="0.55" />
        );
      })}

      {/* Shield icon in hub */}
      <path
        d={`M ${HUB.cx} ${HUB.cy - 5.5} L ${HUB.cx + 4.2} ${HUB.cy - 3.5} L ${HUB.cx + 4.2} ${HUB.cy + 1} Q ${HUB.cx + 4.2} ${HUB.cy + 5} ${HUB.cx} ${HUB.cy + 6} Q ${HUB.cx - 4.2} ${HUB.cy + 5} ${HUB.cx - 4.2} ${HUB.cy + 1} L ${HUB.cx - 4.2} ${HUB.cy - 3.5} Z`}
        fill="#6366f1" fillOpacity="0.18" stroke="#6366f1" strokeWidth="0.42"
      />
      {/* Checkmark inside shield */}
      <polyline
        points={`${HUB.cx - 1.8},${HUB.cy + 0.3} ${HUB.cx - 0.4},${HUB.cy + 1.8} ${HUB.cx + 2},${HUB.cy - 1.5}`}
        fill="none" stroke="#6366f1" strokeWidth="0.7" strokeLinecap="round" strokeLinejoin="round"
        opacity="0.85"
      />

      {/* Hub labels */}
      <text x={HUB.cx} y={HUB.cy + 12.8} textAnchor="middle"
        fontSize="2.3" fill="#6366f1" fontWeight="bold" fontFamily="monospace">
        AI GOV™
      </text>
      <text x={HUB.cx} y={HUB.cy + 16.5} textAnchor="middle"
        fontSize="1.7" fill="#6366f1" opacity="0.55" fontFamily="monospace">
        Enforcement Engine
      </text>

      {/* Layer nodes */}
      {LAYERS.map(d => {
        const active = activeId === d.id;
        const r = 7.5;
        const fs = d.label.length > 9 ? 1.68 : 2.1;
        return (
          <g key={d.id} onClick={() => onSelect(d.id)} style={{ cursor: "pointer" }}>
            {active && (
              <circle cx={d.cx} cy={d.cy} r={r + 2.8}
                fill={d.color} fillOpacity="0.07" stroke={d.color} strokeWidth="0.22" />
            )}
            <circle cx={d.cx} cy={d.cy} r={r}
              fill={d.color} fillOpacity={active ? 0.18 : 0.08}
              stroke={d.color} strokeWidth={active ? 0.6 : 0.32} />
            {/* Mini shield icon per node */}
            <path
              d={`M ${d.cx} ${d.cy - 3.6} L ${d.cx + 2.5} ${d.cy - 2.2} L ${d.cx + 2.5} ${d.cy + 0.4} Q ${d.cx + 2.5} ${d.cy + 2.8} ${d.cx} ${d.cy + 3.4} Q ${d.cx - 2.5} ${d.cy + 2.8} ${d.cx - 2.5} ${d.cy + 0.4} L ${d.cx - 2.5} ${d.cy - 2.2} Z`}
              fill={d.color} fillOpacity={active ? 0.38 : 0.18}
              stroke={d.color} strokeWidth="0.25"
            />
            <text x={d.cx} y={d.cy + 6} textAnchor="middle"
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

// ── Main export ────────────────────────────────────────────────────────────────
export default function AiGovernanceMap() {
  const [activeId, setActiveId] = useState<LayerId>("aigovernor");
  const active = LAYERS.find(d => d.id === activeId)!;

  return (
    <div className="relative mx-auto max-w-5xl px-4 sm:px-6 py-12">

      {/* Stats bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-10 text-center">
        {STATS.map(s => (
          <div key={s.label}>
            <div className="text-2xl sm:text-3xl font-black" style={{ color: "#6366f1" }}>{s.value}</div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/55 mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Orbit graph */}
      <div className="max-w-md mx-auto mb-5">
        <OrbitSvg activeId={activeId} onSelect={setActiveId} />
      </div>

      {/* Tab strip */}
      <div className="flex flex-wrap gap-2 justify-center mb-6">
        {LAYERS.map(d => (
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
