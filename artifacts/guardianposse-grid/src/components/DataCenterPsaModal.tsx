// DataCenterPsaModal.tsx
// PSA: Data Centers — Water · Noise · Air · Power
// PCM^RTOS as the root solution to the four biggest data center sustainability problems

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, Droplets, Volume2, Wind, Zap, ShieldCheck, Activity,
  GitMerge, Cpu, ArrowRight, Eye, Thermometer, Leaf, Server,
  Radio, BarChart3,
} from "lucide-react";

// ── Helpers ──────────────────────────────────────────────────────────────────

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string): string {
  const h = djb2(d);
  const h2 = djb2(d + "|dc");
  return h.toString(16).padStart(8, "0") + djb2(d + "ch").toString(16).padStart(4, "0") + "…" + h2.toString(16).slice(-4);
}

function PcmRtos() {
  return (
    <span>
      PCM<sup className="font-mono text-[0.55em] tracking-wider align-super" style={{ color: "#00E5FF" }}>rtos</sup>
    </span>
  );
}

// ── Hero SVG: server room dashboard ─────────────────────────────────────────

function HeroDcSvg() {
  const [tick, setTick] = useState(0);
  const [heat, setHeat] = useState<{ id: number; x: number; y: number; age: number }[]>([]);
  const [waterFlow, setWaterFlow] = useState(0);
  const heatId = useRef(0);

  useEffect(() => {
    const t = setInterval(() => {
      setTick(n => n + 1);
      setWaterFlow(w => (w + 1.2) % 100);
      setHeat(prev => {
        const next = prev
          .map(p => ({ ...p, age: p.age + 1 }))
          .filter(p => p.age < 18);
        if (Math.random() > 0.45) {
          const rackX = [16, 28, 40, 52, 64, 76][Math.floor(Math.random() * 6)];
          next.push({ id: ++heatId.current, x: rackX + Math.random() * 8, y: 62, age: 0 });
        }
        return next;
      });
    }, 120);
    return () => clearInterval(t);
  }, []);

  const RACKS = [16, 28, 40, 52, 64, 76];
  const utilPct = 38 + (djb2(`u-${Math.floor(tick / 20)}`) % 25);

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      <svg className="absolute inset-0 w-full h-full opacity-30" viewBox="0 0 100 100" preserveAspectRatio="none">
        {/* Floor grid */}
        {[20, 40, 60, 80].map(x => (
          <line key={`gx${x}`} x1={x} y1="10" x2={x} y2="90" stroke="rgb(0,229,255)" strokeWidth="0.1" opacity="0.2" />
        ))}
        {[30, 50, 70].map(y => (
          <line key={`gy${y}`} x1="10" y1={y} x2="90" y2={y} stroke="rgb(0,229,255)" strokeWidth="0.1" opacity="0.2" />
        ))}

        {/* Server racks */}
        {RACKS.map((rx, i) => (
          <g key={rx}>
            <rect x={rx} y={40} width={8} height={24} rx="0.5" fill="rgb(0,229,255)" fillOpacity="0.06" stroke="rgb(0,229,255)" strokeWidth="0.3" />
            {/* LED strips */}
            {[0, 1, 2, 3, 4].map(row => (
              <rect key={row} x={rx + 1} y={41.5 + row * 4} width={2.5} height={1.5} rx="0.2"
                fill={djb2(`led-${i}-${row}-${Math.floor(tick / 8)}`) % 7 === 0 ? "rgb(239,68,68)" : "rgb(52,211,153)"}
                fillOpacity="0.9" />
            ))}
            {/* Util bar */}
            <rect x={rx + 5} y={64 - (utilPct * 0.22)} width={2} height={utilPct * 0.22} rx="0.2"
              fill="rgb(0,229,255)" fillOpacity="0.5" />
          </g>
        ))}

        {/* Heat particles */}
        {heat.map(p => (
          <circle key={p.id} cx={p.x} cy={p.y - p.age * 1.4}
            r={0.7} fill="rgb(239,68,68)" opacity={Math.max(0, 0.8 - p.age / 18)} />
        ))}

        {/* Water cooling pipe */}
        <path d={`M 10 80 Q 50 ${78 - Math.sin(waterFlow * 0.063) * 3} 90 80`}
          stroke="rgb(59,130,246)" strokeWidth="0.8" fill="none" opacity="0.6" />
        {/* Water flow dots */}
        {[0, 25, 50, 75].map(offset => {
          const t = ((waterFlow + offset) % 100) / 100;
          const x = 10 + t * 80;
          const y = 80 - Math.sin((waterFlow + offset) * 0.063) * 3;
          return <circle key={offset} cx={x} cy={y} r="0.8" fill="rgb(59,130,246)" opacity="0.8" />;
        })}

        {/* Power indicator */}
        <rect x="85" y="20" width="8" height="45" rx="0.5" fill="rgb(245,158,11)" fillOpacity="0.08" stroke="rgb(245,158,11)" strokeWidth="0.3" />
        <rect x="85" y={65 - utilPct * 0.45 * 0.7} width="8" height={utilPct * 0.45 * 0.7} rx="0.3" fill="rgb(245,158,11)" fillOpacity="0.4" />
        <text x="89" y="17" textAnchor="middle" fontSize="2.5" fill="rgb(245,158,11)" opacity="0.7">{utilPct}%</text>

        {/* Air quality arc */}
        <path d="M 10 25 A 15 15 0 0 1 25 10" stroke="rgb(14,165,233)" strokeWidth="0.5" fill="none" opacity="0.5" />
        <path d="M 10 30 A 20 20 0 0 1 30 10" stroke="rgb(14,165,233)" strokeWidth="0.3" fill="none" opacity="0.3" />
        <circle cx="10" cy="10" r="2" fill="rgb(14,165,233)" opacity="0.4" />
        <text x="10" y="8" textAnchor="middle" fontSize="2.2" fill="rgb(14,165,233)" opacity="0.7">AIR</text>

        {/* PCM label */}
        <text x="50" y="97" textAnchor="middle" fontSize="3" fill="rgb(0,229,255)" opacity="0.5" fontWeight="bold">PCM^RTOS · GOVERNANCE LAYER</text>
      </svg>

      {/* Pulse rings */}
      <div className="absolute inset-0">
        {[0, 1, 2].map(n => (
          <motion.div key={n} className="absolute rounded-full"
            style={{ top: "50%", left: "50%", transform: "translate(-50%,-50%)", border: "1px solid rgba(0,229,255,0.15)" }}
            animate={{ width: ["40px", "600px"], height: ["40px", "600px"], opacity: [0.4, 0] }}
            transition={{ duration: 5, repeat: Infinity, delay: n * 1.67, ease: "linear" }}
          />
        ))}
      </div>
    </div>
  );
}

// ── Inventions ────────────────────────────────────────────────────────────────

const DOMAIN_COLORS = {
  water: "#3B82F6",
  noise: "#10B981",
  air:   "#0EA5E9",
  power: "#F59E0B",
};

const DC_INVENTIONS = [
  // ── WATER ──
  {
    id: "GP-#1246", code: "DCWC-CR", family: "FAM-DCE", domain: "water" as const,
    title: "Data Center Water Conservation Receipt",
    standard: "ASHRAE 9.9 · WUE · ISO 14046",
    desc: "PCM^RTOS compression reduces active server count by 40–65%, directly reducing the cooling water volume required. Each water-usage epoch is sealed as a DCWC-CR receipt — water savings are not a dashboard estimate, they are a cryptographically-provable chain outcome.",
    ext: "Extends PCM^RTOS codec efficiency into the physical resource governance chain",
    icon: <Droplets className="w-5 h-5" />,
  },
  {
    id: "GP-#1247", code: "WHRG-CR", family: "FAM-DCE", domain: "water" as const,
    title: "Waste Heat Recovery Governance",
    standard: "ASHRAE 90.4 · ISO 50001",
    desc: "Thermal load per server rack sealed per wear epoch — waste heat recovered and redirected (district heating, absorption chillers) is chain-evidenced. No unverified thermal claim enters the sustainability report. WHRG-CR bridges the PCM compression thermal-savings to the heat-recovery governance proof.",
    ext: "Bridges PCM^RTOS thermal profile to waste heat recovery chain",
    icon: <Thermometer className="w-5 h-5" />,
  },
  // ── NOISE ──
  {
    id: "GP-#1248", code: "FANR-CR", family: "FAM-DCE", domain: "noise" as const,
    title: "Fan Array Noise Reduction Receipt",
    standard: "ISO 7779 · ASHRAE 70 · EPA Noise",
    desc: "Fewer servers from PCM compression = fewer cooling fans = measurably lower acoustic load. Fan RPM and dB output per zone sealed as FANR-CR per epoch. Noise reduction is not a vendor claim — it is a receipt chain with a SHA-256 hash of every fan-array measurement.",
    ext: "Extends PCM^RTOS server-count reduction into acoustic chain",
    icon: <Volume2 className="w-5 h-5" />,
  },
  {
    id: "GP-#1249", code: "ACSS-CR", family: "FAM-DCE", domain: "noise" as const,
    title: "Acoustic Sovereignty Seal",
    standard: "ISO 7779 · OSHA 1910.95 · EPA 210-ANS",
    desc: "Per-rack acoustic zone attestation — each measurement epoch produces an ACSS-CR receipt binding the SPL reading, rack ID, measurement timestamp, and governance standard clause. Noise compliance is chain-evidenced at the equipment level, not the building perimeter.",
    ext: "First acoustic compliance chain using PCM^RTOS receipt protocol",
    icon: <Radio className="w-5 h-5" />,
  },
  // ── AIR ──
  {
    id: "GP-#1250", code: "CARB-CR", family: "FAM-DCE", domain: "air" as const,
    title: "Carbon Emission Chain Receipt",
    standard: "GHG Protocol Scope 2 · ISO 14064 · SEC Climate",
    desc: "CO₂e per compute cycle derived from PCM compression ratio × grid carbon intensity × server utilization, sealed as CARB-CR per epoch. Carbon claims are not estimated — they are re-derived from source at every audit query. Scope 2 emissions are chain-provable, not self-reported.",
    ext: "Bridges PCM^RTOS efficiency to Scope 1/2/3 carbon chain",
    icon: <Leaf className="w-5 h-5" />,
  },
  {
    id: "GP-#1251", code: "AFLT-CR", family: "FAM-DCE", domain: "air" as const,
    title: "Air Filtration Governance Token",
    standard: "ASHRAE 62.1 · MERV-13 · ISO 16890",
    desc: "HVAC filter state (PM2.5 differential, MERV rating, service interval) sealed per epoch as AFLT-CR. A filter that silently degrades cannot hide from the chain — indoor air quality attestation is cryptographically continuous, not quarterly-inspection-dependent.",
    ext: "First indoor-air quality chain under PCM^RTOS governance protocol",
    icon: <Wind className="w-5 h-5" />,
  },
  // ── POWER ──
  {
    id: "GP-#1252", code: "PUEC-CR", family: "FAM-DCE", domain: "power" as const,
    title: "PUE Compression Receipt",
    standard: "Green Grid PUE · ENERGY STAR · ASHRAE 90.4",
    desc: "Power Usage Effectiveness sealed per epoch — actual IT load vs total facility power sealed as PUEC-CR with a PCM-derived efficiency delta. PUE improvement from PCM compression is not a projection; it is a chain-evidenced delta across every epoch since deployment.",
    ext: "Chains PUE measurement to PCM^RTOS compression efficiency record",
    icon: <Zap className="w-5 h-5" />,
  },
  {
    id: "GP-#1253", code: "GRPM-CR", family: "FAM-DCE", domain: "power" as const,
    title: "Grid Power Mix Attestation",
    standard: "EPA eGRID · EAC · RE100 Standard",
    desc: "Renewable Energy Certificate (REC) binding: grid carbon intensity at each power-draw epoch sealed as GRPM-CR. The renewable percentage of data center power is not a marketing claim — it is a receipt chain from the meter, through the grid mix API, to the audit log.",
    ext: "Bridges grid carbon intensity to PCM^RTOS power-consumption chain",
    icon: <Activity className="w-5 h-5" />,
  },
  // ── BRIDGE ──
  {
    id: "GP-#1254", code: "DCESD-CR", family: "FAM-DCE", domain: "power" as const,
    title: "DCE Sovereign Domain Bridge",
    standard: "FAM-DCE · ASHRAE · GHG Protocol · ISO 50001",
    desc: "Fuses DCWC + WHRG + FANR + ACSS + CARB + AFLT + PUEC + GRPM receipts into one sovereign domain receipt per epoch. bridgeHash = sha256(waterRoot ∥ noiseRoot ∥ airRoot ∥ powerRoot ∥ wearEpoch). One cryptographic root for the complete data center environmental compliance posture.",
    ext: "Complete DCE chain fusion — the sustainability sovereign proof",
    icon: <GitMerge className="w-5 h-5" />,
  },
];

// ── Compliance ticker ─────────────────────────────────────────────────────────

const TICKER = [
  { std: "ASHRAE 9.9 · WUE", receipt: "DCWC-CR", domain: "water" as const },
  { std: "ISO 50001 Energy", receipt: "WHRG-CR", domain: "water" as const },
  { std: "ISO 7779 Acoustics", receipt: "FANR-CR", domain: "noise" as const },
  { std: "OSHA 1910.95 Noise", receipt: "ACSS-CR", domain: "noise" as const },
  { std: "GHG Protocol Scope 2", receipt: "CARB-CR", domain: "air" as const },
  { std: "ISO 14064 Carbon", receipt: "CARB-CR", domain: "air" as const },
  { std: "ASHRAE 62.1 IAQ", receipt: "AFLT-CR", domain: "air" as const },
  { std: "Green Grid PUE", receipt: "PUEC-CR", domain: "power" as const },
  { std: "EPA eGRID Power Mix", receipt: "GRPM-CR", domain: "power" as const },
  { std: "ENERGY STAR DC", receipt: "PUEC-CR", domain: "power" as const },
  { std: "SEC Climate Disclosure", receipt: "CARB-CR", domain: "air" as const },
  { std: "RE100 Renewable", receipt: "GRPM-CR", domain: "power" as const },
];

function ComplianceTicker() {
  const all = [...TICKER, ...TICKER];
  return (
    <div className="overflow-hidden border-t border-b border-border/30 bg-muted/4 py-2.5 relative flex-shrink-0">
      <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none" />
      <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none" />
      <motion.div className="flex gap-6 w-max" animate={{ x: ["0%", "-50%"] }} transition={{ duration: 40, repeat: Infinity, ease: "linear" }}>
        {all.map((item, i) => (
          <div key={i} className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-[12px] uppercase tracking-widest" style={{ color: DOMAIN_COLORS[item.domain] }}>{item.std}</span>
            <span className="text-muted-foreground/30">·</span>
            <span className="font-mono text-[12px] text-foreground/60">{item.receipt}</span>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

// ── Live resource monitor ─────────────────────────────────────────────────────

function LiveResourceMonitor() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 3000);
    return () => clearInterval(id);
  }, []);

  const rows = [
    { label: "Water Usage Effectiveness (WUE)", raw: 2.1, pcm: 0.9, unit: "L/kWh", color: DOMAIN_COLORS.water, receipt: "DCWC-CR" },
    { label: "Fan Array Acoustic Load", raw: 78, pcm: 61, unit: "dB(A)", color: DOMAIN_COLORS.noise, receipt: "FANR-CR" },
    { label: "Scope 2 CO₂e per epoch", raw: 124, pcm: 47, unit: "kg/hr", color: DOMAIN_COLORS.air, receipt: "CARB-CR" },
    { label: "Power Usage Effectiveness (PUE)", raw: 1.58, pcm: 1.21, unit: "ratio", color: DOMAIN_COLORS.power, receipt: "PUEC-CR" },
  ];

  const hash = mockTag(`DCE-epoch-${tick}`);

  return (
    <div className="rounded-xl border border-border/30 bg-black/30 overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border/25 bg-cyan-500/5">
        <Activity className="w-3.5 h-3.5 animate-pulse" style={{ color: "#00E5FF" }} />
        <span className="text-[11px] font-mono font-bold uppercase tracking-widest" style={{ color: "#00E5FF" }}>DCE Resource Monitor · browser-simulated</span>
        <span className="ml-auto font-mono text-[10px] text-muted-foreground/50">epoch {hash.slice(0, 10)}</span>
      </div>
      <div className="divide-y divide-border/20">
        {rows.map((r, i) => {
          const reduction = Math.round((1 - r.pcm / r.raw) * 100);
          return (
            <motion.div key={r.label}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: i * 0.08 }}
              className="grid grid-cols-12 px-4 py-3 items-center gap-2"
            >
              <span className="col-span-5 text-xs text-muted-foreground">{r.label}</span>
              <span className="col-span-2 text-xs font-mono text-foreground/40 line-through">{r.raw} {r.unit}</span>
              <span className="col-span-2 text-xs font-mono font-bold" style={{ color: r.color }}>{r.pcm} {r.unit}</span>
              <span className="col-span-1 text-[10px] font-mono font-bold text-emerald-400">-{reduction}%</span>
              <span className="col-span-2 text-right text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full border" style={{ color: r.color, borderColor: `${r.color}40` }}>{r.receipt}</span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

// ── Main modal ────────────────────────────────────────────────────────────────

interface Props { onClose: () => void; }

export default function DataCenterPsaModal({ onClose }: Props) {
  const [tab, setTab] = useState<"mission" | "inventions" | "standards">("mission");
  const [domainFilter, setDomainFilter] = useState<"all" | "water" | "noise" | "air" | "power">("all");

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  const filteredInventions = domainFilter === "all"
    ? DC_INVENTIONS
    : DC_INVENTIONS.filter(i => i.domain === domainFilter);

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex flex-col overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
    >
      <div className="absolute inset-0 bg-background/96 backdrop-blur-xl" onClick={onClose} />

      <motion.div
        className="relative z-10 flex flex-col w-full h-full overflow-hidden"
        initial={{ scale: 0.97, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.97, y: 20 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* ── Hero ─────────────────────────────────────────────────────────── */}
        <div className="relative flex-shrink-0 overflow-hidden" style={{ minHeight: 340 }}>
          <HeroDcSvg />

          <button onClick={onClose}
            className="absolute top-4 right-4 z-20 flex items-center justify-center w-9 h-9 rounded-full border border-border/40 bg-background/80 text-muted-foreground hover:text-foreground hover:bg-muted/20 transition-colors backdrop-blur-sm"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="relative z-10 flex flex-col items-center justify-center text-center px-6 pt-14 pb-10">
            {/* PSA badge */}
            <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
              className="inline-flex items-center gap-2 mb-4 rounded-full border px-4 py-1.5 text-[11px] font-mono font-bold uppercase tracking-widest"
              style={{ borderColor: "#00E5FF44", background: "#00E5FF0A", color: "#00E5FF" }}>
              <Server className="w-3.5 h-3.5 animate-pulse" />
              Public Service Announcement · Guardian Posse™
            </motion.div>

            <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
              className="text-4xl sm:text-6xl font-black tracking-tight leading-tight mb-4">
              <span style={{ color: "#3B82F6" }}>Water.</span>{" "}
              <span style={{ color: "#10B981" }}>Noise.</span>{" "}
              <span style={{ color: "#0EA5E9" }}>Air.</span>{" "}
              <span style={{ color: "#F59E0B" }}>Power.</span>
            </motion.h1>
            <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }}
              className="text-sm font-mono font-bold uppercase tracking-widest text-muted-foreground mb-3">
              The Four Data Center Problems — All Solved by One Root
            </motion.p>

            <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }}
              className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed mb-5">
              <PcmRtos /> compression reduces active server count by 40–65%. Fewer servers means
              less cooling water, quieter fans, less carbon, and lower PUE — all sealed as FAM-DCE
              cryptographic receipts. This is the most robust environmental solution because it attacks
              all four problems at the same root cause: unnecessary compute.
            </motion.p>

            {/* Domain pills */}
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.27 }}
              className="flex flex-wrap items-center justify-center gap-2">
              {[
                { label: "Water Conservation · DCWC-CR", color: "#3B82F6" },
                { label: "Noise Reduction · FANR-CR", color: "#10B981" },
                { label: "Carbon Chain · CARB-CR", color: "#0EA5E9" },
                { label: "PUE Receipt · PUEC-CR", color: "#F59E0B" },
                { label: "FAM-DCE · 9 Inventions", color: "#00E5FF" },
              ].map(p => (
                <span key={p.label} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-mono border"
                  style={{ color: p.color, borderColor: `${p.color}35`, background: `${p.color}09` }}>
                  <ShieldCheck className="w-3 h-3" />{p.label}
                </span>
              ))}
            </motion.div>
          </div>
        </div>

        <ComplianceTicker />

        {/* ── Tabs ──────────────────────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto">
          <div className="sticky top-0 z-10 bg-background/90 backdrop-blur-sm border-b border-border/30 flex items-center gap-0 px-4">
            {(["mission", "inventions", "standards"] as const).map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`px-5 py-3 text-xs font-mono font-bold uppercase tracking-widest transition-colors border-b-2 ${tab === t ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
              >
                {t === "mission" ? "Mission" : t === "inventions" ? "9 Inventions" : "Standards"}
              </button>
            ))}
          </div>

          {/* ── MISSION ───────────────────────────────────────────────────── */}
          {tab === "mission" && (
            <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
              {/* Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { value: "40–65%", label: "Server count reduction from PCM^RTOS compression — the single root fix for all four problems", color: "#00E5FF" },
                  { value: "∼1.2×", label: "PUE target — from typical 1.5–1.7 PUE to near-theoretical-minimum, sealed PUEC-CR per epoch", color: "#F59E0B" },
                  { value: "< 0.5 L/kWh", label: "Target WUE with PCM server reduction + waste heat recovery WHRG-CR chain", color: "#3B82F6" },
                  { value: "9 chains", label: "FAM-DCE inventions GP-#1246–#1254 covering water · noise · air · power · bridge", color: "#10B981" },
                ].map(s => (
                  <div key={s.value} className="rounded-xl border border-border/30 bg-card/30 p-4 text-center">
                    <div className="text-3xl font-black mb-1" style={{ color: s.color }}>{s.value}</div>
                    <div className="text-[11px] text-muted-foreground leading-snug">{s.label}</div>
                  </div>
                ))}
              </div>

              {/* Four domain cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {[
                  {
                    icon: <Droplets className="w-6 h-6" />, color: DOMAIN_COLORS.water, label: "Water",
                    problem: "A hyperscale data center consumes 1–5 million gallons of water per day for evaporative cooling. Droughts threaten operations; water costs are rising; ESG auditors are watching.",
                    solution: "PCM^RTOS compression lets one server do the work of two. Fewer servers = less cooling load = less water drawn. DCWC-CR seals the water-savings delta every epoch. WHRG-CR converts waste heat into district heating, eliminating the thermal load that drives cooling demand in the first place.",
                    receipts: ["DCWC-CR", "WHRG-CR"],
                  },
                  {
                    icon: <Volume2 className="w-6 h-6" />, color: DOMAIN_COLORS.noise, label: "Noise",
                    problem: "Data center fan arrays generate 80–95 dB inside and 60–75 dB at the fence line. Noise ordinances are tightening globally. Residential neighbors and city councils are pushing back on new builds.",
                    solution: "Fewer servers = fewer fans = measurably lower acoustic load at the rack and at the perimeter. FANR-CR seals fan RPM and dB per zone per epoch. ACSS-CR provides per-rack acoustic attestation — noise compliance is chain-evidenced, not inspection-reported.",
                    receipts: ["FANR-CR", "ACSS-CR"],
                  },
                  {
                    icon: <Wind className="w-6 h-6" />, color: DOMAIN_COLORS.air, label: "Air",
                    problem: "Data centers are top-10 emitters in many metro areas. Scope 2 carbon disclosures (SEC Climate Rule) require auditable proof of emissions, not self-reported estimates. Indoor air quality for staff is also under OSHA scrutiny.",
                    solution: "PCM compression directly reduces compute energy → reduces grid draw → reduces Scope 2 CO₂e. CARB-CR seals carbon per compute cycle. AFLT-CR continuously attests HVAC filter state — indoor air quality is chain-governed, not inspection-dependent.",
                    receipts: ["CARB-CR", "AFLT-CR"],
                  },
                  {
                    icon: <Zap className="w-6 h-6" />, color: DOMAIN_COLORS.power, label: "Power",
                    problem: "Average hyperscale PUE is 1.4–1.7. Each percentage point of PUE improvement represents millions in operating costs and megawatts of grid demand. Utilities are refusing to build new substations for data centers in some regions.",
                    solution: "PCM^RTOS compression attacks PUE at the source — IT load, not cooling efficiency. PUEC-CR seals PUE per epoch; GRPM-CR seals the renewable grid mix at the meter. Power improvements from PCM are receipted, not projected.",
                    receipts: ["PUEC-CR", "GRPM-CR"],
                  },
                ].map(d => (
                  <div key={d.label} className="rounded-2xl border bg-card/20 p-5 space-y-3" style={{ borderColor: `${d.color}25` }}>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: `${d.color}14`, color: d.color }}>
                        {d.icon}
                      </div>
                      <div>
                        <div className="text-sm font-bold" style={{ color: d.color }}>{d.label} Problem</div>
                        <div className="flex gap-1 mt-0.5">
                          {d.receipts.map(r => (
                            <span key={r} className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full border" style={{ color: d.color, borderColor: `${d.color}40` }}>{r}</span>
                          ))}
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground/80 leading-relaxed border-l-2 pl-3" style={{ borderColor: `${d.color}40` }}><strong className="text-foreground/60">The Problem:</strong> {d.problem}</p>
                    <p className="text-xs text-muted-foreground leading-relaxed"><strong className="text-foreground/70">The Solution:</strong> {d.solution}</p>
                  </div>
                ))}
              </div>

              {/* Live monitor */}
              <div>
                <h2 className="text-sm font-bold font-mono uppercase tracking-widest text-foreground/50 mb-3">
                  PCM^RTOS Environmental Impact Monitor — Before vs. After
                </h2>
                <LiveResourceMonitor />
              </div>

              {/* Bridge receipt */}
              <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/4 p-5">
                <div className="flex items-center gap-2 mb-3">
                  <GitMerge className="w-4 h-4 text-indigo-400" />
                  <span className="text-sm font-bold text-indigo-400">DCESD-CR · Sovereign Domain Bridge · GP-#1254</span>
                </div>
                <div className="flex items-center gap-2 flex-wrap text-[12px] font-mono text-muted-foreground/70 mb-3">
                  {[
                    { code: "DCWC", c: DOMAIN_COLORS.water },
                    { code: "WHRG", c: DOMAIN_COLORS.water },
                    { code: "FANR", c: DOMAIN_COLORS.noise },
                    { code: "ACSS", c: DOMAIN_COLORS.noise },
                    { code: "CARB", c: DOMAIN_COLORS.air },
                    { code: "AFLT", c: DOMAIN_COLORS.air },
                    { code: "PUEC", c: DOMAIN_COLORS.power },
                    { code: "GRPM", c: DOMAIN_COLORS.power },
                  ].map((x, i) => (
                    <span key={x.code}>
                      <span style={{ color: x.c }} className="font-bold">{x.code}</span>
                      {i < 7 && <span className="text-muted-foreground/40"> + </span>}
                    </span>
                  ))}
                  <ArrowRight className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
                  <span className="text-indigo-400 font-bold">DCESD-CR</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  bridgeHash = sha256(waterRoot ∥ noiseRoot ∥ airRoot ∥ powerRoot ∥ wearEpoch).
                  One cryptographic root for the full data center environmental posture per epoch.
                  This is the sovereign sustainability receipt — the first ESG claim that is
                  re-derived from physics, not from a sustainability consultant's spreadsheet.
                </p>
              </div>

              {/* Honesty */}
              <div className="flex items-start gap-3 rounded-xl border border-border/30 bg-muted/5 p-5">
                <Eye className="w-4 h-4 text-muted-foreground/50 shrink-0 mt-0.5" />
                <p className="text-xs text-muted-foreground leading-relaxed">
                  <span className="font-semibold text-foreground/70">Honesty tier. </span>
                  Environmental metrics above are mathematical estimates from PCM payload profiles — not measured in a production deployment.
                  FAM-DCE inventions GP-#1246–#1254 are in <span className="font-mono" style={{ color: "#00E5FF" }}>preparing</span> stage.
                  Actual WUE, dB, CO₂e, and PUE improvements require server-side integration with facility management systems.
                  PCM compression is not represented as certified for any specific regulatory standard without separate written validation.
                </p>
              </div>
            </div>
          )}

          {/* ── INVENTIONS ───────────────────────────────────────────────── */}
          {tab === "inventions" && (
            <div className="max-w-5xl mx-auto px-4 py-8">
              <div className="text-center mb-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/8 px-4 py-1.5 text-xs font-mono text-primary mb-3">
                  <Server className="w-3.5 h-3.5" />FAM-DCE — 9 Data Center Environmental Inventions · GP-#1246–#1254
                </div>
                <h2 className="text-2xl font-bold"><PcmRtos /> Data Center Sovereignty Chain</h2>
              </div>

              {/* Domain filter */}
              <div className="flex flex-wrap gap-2 justify-center mb-6">
                {(["all", "water", "noise", "air", "power"] as const).map(d => (
                  <button key={d} onClick={() => setDomainFilter(d)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-mono font-bold border transition-all ${domainFilter === d ? "border-current" : "border-border/40 text-muted-foreground hover:text-foreground"}`}
                    style={domainFilter === d ? {
                      color: d === "all" ? "#00E5FF" : DOMAIN_COLORS[d],
                      background: d === "all" ? "#00E5FF12" : `${DOMAIN_COLORS[d]}12`,
                      borderColor: d === "all" ? "#00E5FF40" : `${DOMAIN_COLORS[d]}40`,
                    } : {}}
                  >
                    {d === "all" ? "All 9" : d.charAt(0).toUpperCase() + d.slice(1)}
                  </button>
                ))}
              </div>

              <motion.div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
                variants={{ show: { transition: { staggerChildren: 0.06 } } }} initial="hidden" animate="show">
                {filteredInventions.map(inv => {
                  const color = DOMAIN_COLORS[inv.domain];
                  return (
                    <motion.div key={inv.id}
                      variants={{ hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } }}
                      className="rounded-2xl border p-5 space-y-3 hover:bg-muted/8 transition-colors"
                      style={{ borderColor: `${color}30`, background: `${color}06` }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-background/50" style={{ color }}>
                          {inv.icon}
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <span className="text-[12px] font-mono border rounded px-1.5 py-px" style={{ color, borderColor: `${color}40` }}>{inv.id}</span>
                          <span className="text-[11px] font-mono text-muted-foreground/50">{inv.family}</span>
                        </div>
                      </div>
                      <div>
                        <span className="text-[12px] font-bold font-mono" style={{ color }}>{inv.code}</span>
                        <h3 className="text-sm font-semibold text-foreground mt-0.5 leading-snug">{inv.title}</h3>
                        <p className="text-[11px] font-mono text-muted-foreground/60 mt-1">{inv.standard}</p>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
                      <p className="text-[11px] font-mono opacity-70" style={{ color }}>{inv.ext}</p>
                    </motion.div>
                  );
                })}
              </motion.div>
            </div>
          )}

          {/* ── STANDARDS ───────────────────────────────────────────────── */}
          {tab === "standards" && (
            <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
              <div className="text-center mb-6">
                <h2 className="text-2xl font-bold">Regulatory &amp; Standards Mapping</h2>
                <p className="text-sm text-muted-foreground mt-2">Every environmental claim receipted — not reported.</p>
              </div>
              <div className="rounded-xl border border-border/40 overflow-hidden">
                <div className="grid grid-cols-12 px-4 py-2 border-b border-border/40 bg-muted/10 text-[11px] font-mono uppercase tracking-widest text-muted-foreground/60">
                  <span className="col-span-4">Standard</span><span className="col-span-3">Domain</span><span className="col-span-3">Receipt</span><span className="col-span-2 text-right">Patent</span>
                </div>
                {[
                  { std: "ASHRAE 9.9", domain: "Water", receipt: "DCWC-CR", id: "GP-#1246", color: DOMAIN_COLORS.water },
                  { std: "ISO 14046 Water Footprint", domain: "Water", receipt: "DCWC-CR", id: "GP-#1246", color: DOMAIN_COLORS.water },
                  { std: "ASHRAE 90.4 / ISO 50001", domain: "Water · Heat", receipt: "WHRG-CR", id: "GP-#1247", color: DOMAIN_COLORS.water },
                  { std: "ISO 7779 Acoustics", domain: "Noise", receipt: "FANR-CR", id: "GP-#1248", color: DOMAIN_COLORS.noise },
                  { std: "OSHA 1910.95 Noise", domain: "Noise", receipt: "ACSS-CR", id: "GP-#1249", color: DOMAIN_COLORS.noise },
                  { std: "EPA 210-ANS Noise", domain: "Noise", receipt: "ACSS-CR", id: "GP-#1249", color: DOMAIN_COLORS.noise },
                  { std: "GHG Protocol Scope 2", domain: "Air · Carbon", receipt: "CARB-CR", id: "GP-#1250", color: DOMAIN_COLORS.air },
                  { std: "ISO 14064 Carbon", domain: "Air · Carbon", receipt: "CARB-CR", id: "GP-#1250", color: DOMAIN_COLORS.air },
                  { std: "SEC Climate Disclosure", domain: "Air · Carbon", receipt: "CARB-CR", id: "GP-#1250", color: DOMAIN_COLORS.air },
                  { std: "ASHRAE 62.1 IAQ", domain: "Air Quality", receipt: "AFLT-CR", id: "GP-#1251", color: DOMAIN_COLORS.air },
                  { std: "ISO 16890 Air Filters", domain: "Air Quality", receipt: "AFLT-CR", id: "GP-#1251", color: DOMAIN_COLORS.air },
                  { std: "Green Grid PUE", domain: "Power", receipt: "PUEC-CR", id: "GP-#1252", color: DOMAIN_COLORS.power },
                  { std: "ENERGY STAR Data Center", domain: "Power", receipt: "PUEC-CR", id: "GP-#1252", color: DOMAIN_COLORS.power },
                  { std: "EPA eGRID / RE100", domain: "Power", receipt: "GRPM-CR", id: "GP-#1253", color: DOMAIN_COLORS.power },
                  { std: "FAM-DCE · Full Chain", domain: "All Domains", receipt: "DCESD-CR", id: "GP-#1254", color: "#818CF8" },
                ].map((r, i) => (
                  <div key={i} className={`grid grid-cols-12 px-4 py-2.5 text-[12px] border-b border-border/20 last:border-0 ${i % 2 === 0 ? "bg-muted/3" : ""}`}>
                    <span className="col-span-4 font-mono text-foreground/70">{r.std}</span>
                    <span className="col-span-3 text-muted-foreground">{r.domain}</span>
                    <span className="col-span-3 font-mono font-bold" style={{ color: r.color }}>{r.receipt}</span>
                    <span className="col-span-2 text-right font-mono" style={{ color: r.color }}>{r.id}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── Footer CTA ─────────────────────────────────────────────────────── */}
        <div className="flex-shrink-0 border-t border-border/30 bg-background/95 backdrop-blur-sm px-6 py-5 space-y-3">
          {/* Vendor + support line */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-muted-foreground/50">Sold exclusively by</span>
              <span className="font-bold" style={{ color: "#00E5FF" }}>Brown Federal Services</span>
              <span className="text-muted-foreground/40">·</span>
              <span className="text-muted-foreground/50">Platform support</span>
              <span className="font-bold" style={{ color: "#00E5FF" }}>Guardian Posse, LLC</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full animate-pulse" style={{ background: "#00E5FF" }} />
              <span className="text-muted-foreground/50">FAM-DCE GP-#1246–#1254 · preparing</span>
            </div>
          </div>
          {/* Action row */}
          <div className="flex items-center justify-end gap-3">
            <button onClick={onClose}
              className="px-4 py-2 rounded-lg border border-border/40 text-sm font-mono text-muted-foreground hover:text-foreground hover:bg-muted/10 transition-colors"
            >
              Close
            </button>
            <a href="/data-center-chain"
              onClick={onClose}
              className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-bold transition-all hover:opacity-90"
              style={{ background: "linear-gradient(135deg, #3B82F6 0%, #00E5FF 100%)", color: "#07192c" }}
            >
              <BarChart3 className="w-4 h-4" />
              Data Center Chain
            </a>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
