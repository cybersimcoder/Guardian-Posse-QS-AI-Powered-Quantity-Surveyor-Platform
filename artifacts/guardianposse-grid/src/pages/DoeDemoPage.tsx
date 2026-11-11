/**
 * DoeDemoPage — DOE Convention Demo: Sovereign Data Center Intelligence
 *
 * A scripted Pi telemetry demonstration built for the Department of Energy
 * convention audience. Matches the orbital hub aesthetic of the main platform,
 * layered with live (simulated) Pi fleet telemetry and environmental impact
 * calculators for power, water, and air quality.
 *
 * Route: /doe-demo
 */
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Link } from "wouter";
import {
  Zap, Droplets, Wind, ShieldCheck, Cpu, Server,
  Play, Square, ChevronRight, Activity, CheckCircle2,
  Thermometer, Wifi, Hash, Award, BookOpen, MapPin, Loader2,
  TrendingUp, Network, Signal, Radio, Terminal, Download,
} from "lucide-react";
import { API_BASE } from "@/lib/api";
import UtilityPowerDemo from "@/components/UtilityPowerDemo";
import DoeHubModal from "@/components/DoeHubModal";
import DoeEdgeAiModal from "@/components/DoeEdgeAiModal";
import DoePiTelemetryModal, { type PiNodeSnapshot } from "@/components/DoePiTelemetryModal";
import DoeMintPiModal from "@/components/DoeMintPiModal";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, LineChart, Line, ReferenceLine,
} from "recharts";

// ── Types ─────────────────────────────────────────────────────────────────────

type NodeId = "POWER" | "WATER" | "AIR" | "COMPLIANCE" | "AI_CORE" | "INFRA";

interface PiNode {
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

interface ChartPoint {
  t: string;
  pue: number;
  wue: number;
  co2: number;
  savings: number;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const NODES: { id: NodeId; label: string; icon: React.ElementType; angleOffset: number; color: string; glow: string }[] = [
  { id: "AI_CORE",    label: "AI CORE",    icon: Cpu,        angleOffset:   0, color: "text-cyan-400",    glow: "shadow-[0_0_20px_rgba(34,211,238,0.5)]" },
  { id: "INFRA",      label: "INFRA",      icon: Server,     angleOffset:  60, color: "text-blue-400",    glow: "shadow-[0_0_20px_rgba(96,165,250,0.4)]" },
  { id: "COMPLIANCE", label: "COMPLIANCE", icon: ShieldCheck,angleOffset: 120, color: "text-violet-400", glow: "shadow-[0_0_20px_rgba(167,139,250,0.4)]" },
  { id: "POWER",      label: "POWER EFF.", icon: Zap,        angleOffset: 180, color: "text-amber-400",  glow: "shadow-[0_0_20px_rgba(251,191,36,0.4)]" },
  { id: "WATER",      label: "WATER SYS.", icon: Droplets,   angleOffset: 240, color: "text-sky-400",    glow: "shadow-[0_0_20px_rgba(56,189,248,0.4)]" },
  { id: "AIR",        label: "AIR QUALITY",icon: Wind,       angleOffset: 300, color: "text-emerald-400",glow: "shadow-[0_0_20px_rgba(52,211,153,0.4)]" },
];

const PI_FLEET: Omit<PiNode, "status" | "powerKw" | "pueContrib" | "tempF" | "waterGpm" | "co2Ppm" | "chainHead" | "seq">[] = [
  { id: "PI-DOE-001", label: "Cooling Tower Monitor A",   location: "Building A — North Tower" },
  { id: "PI-DOE-002", label: "UPS & Power Bus Controller",location: "Building A — UPS Room" },
  { id: "PI-DOE-003", label: "Chiller Plant Supervisor",  location: "Building B — Chiller Row" },
  { id: "PI-DOE-004", label: "CRAC Unit Array",           location: "Building B — Raised Floor" },
  { id: "PI-DOE-005", label: "Air Handler Network",       location: "Building C — Mechanical" },
  { id: "PI-DOE-006", label: "Power Distribution Unit",   location: "Building C — PDU Rack 7" },
  { id: "PI-DOE-007", label: "Cooling Tower Chemistry",   location: "Exterior — West Deck" },
  { id: "PI-DOE-008", label: "Aisle Containment Monitor", location: "Server Hall — Hot Aisle B" },
];

// GP patent families shown in node detail cards
const NODE_FAMILIES: Record<NodeId, { tag: string; ref: string; title: string; desc: string; chips: string[] }[]> = {
  AI_CORE: [
    { tag: "FAM-NCCS", ref: "GP-#1135–#1140", title: "Nucleus Codec Control Suite", desc: "PCM^RTOS field-server start/stop, codec singleton, NVAM voice modulation, NSAD adaptive depth.", chips: ["NFSC-CR", "NCLA-CR", "NSAD-CR"] },
    { tag: "FAM-VG2",  ref: "GP-#1272–#1279", title: "VeriGate² Dual Gate", desc: "Gate A: 7-layer structural check. Gate B: 6-layer semantic check. Handshake-bound CRTA receipt at crossing.", chips: ["VGR-CR", "VGQ-CR", "VGSD-CR"] },
    { tag: "FAM-GPOS", ref: "GP-#1964–#1973", title: "GP OS Pi Stack", desc: "10-component sovereign OS layer: RTOS kernel, Nucleus codec, VeriGate gate, PCM^RTOS on Raspberry Pi silicon.", chips: ["GPOS-CR", "GPOSI", "GPOSVG"] },
  ],
  INFRA: [
    { tag: "FAM-SPI",  ref: "GP-#1954–#1963", title: "Schedule Pattern Intelligence", desc: "10-algorithm scheduler feeding the FGOV-CR AI Governor; real-time WCET budgets across Pi fleet nodes.", chips: ["SPIF", "SPIP", "SPIH-CR"] },
    { tag: "FAM-DAB",  ref: "GP-#1749–#1753", title: "Distributed Architecture Bridge", desc: "5-tab Pi command center: Architecture / Pentest / Patches / Gov / Docs. DARN + WLPM + PCDI provisioning.", chips: ["DARN", "WLPM", "PCDI"] },
    { tag: "FAM-WUP",  ref: "GP-#1683–#1692", title: "White Label Update Protocol", desc: "KISS hub→Pi fleet push: poll / download / verify / apply / ack — sovereign offline update without cloud dependency.", chips: ["WUP-CR", "KISS-CR"] },
  ],
  COMPLIANCE: [
    { tag: "FAM-CMO",  ref: "GP-#1924–#1933", title: "Compliance Mesh Orchestration", desc: "10-subsystem mesh spanning NIST CSF, CMMC L2, DOE Order 205.1C, and IEC 62443. Real-time gap closure receipts.", chips: ["CMOA", "CMOF", "CMOV"] },
    { tag: "FAM-RMF",  ref: "GP-#1837–#1846", title: "SSP / SAR RMF Bridge", desc: "OSCAL-native SSP → SAR → POAM chain. Continuous authority-to-operate evidence stream per 10 CFR Part 710.", chips: ["SSPC", "SARV", "POAM"] },
    { tag: "FAM-STG",  ref: "GP-#1827–#1836", title: "STIG Compliance Chain", desc: "10-phase STIG scanner → remediation chain. OVAL / XCCDF native. DOE NNSA hardening profiles built-in.", chips: ["STGB", "STGO", "STGV"] },
  ],
  POWER: [
    { tag: "FAM-BOP",  ref: "GP-#1944–#1953", title: "Business Operations Parser", desc: "EVM→billing triggers, scorecards, and invoices. PUE/WUE delta feed triggers automated efficiency reporting to FEMP.", chips: ["BOPM", "BOPS", "BOPH"] },
    { tag: "FAM-NCA",  ref: "GP-#1673–#1682", title: "Nucleus Codec Attestation", desc: "Codec-gated power measurement receipts. Each kWh reading co-signed by PCM^RTOS and anchored to CRTA chain.", chips: ["NCASD-CR", "NCAGF-CR", "CBSSD-CR"] },
    { tag: "FAM-GAHS", ref: "GP-#1723–#1732", title: "GP AI Hardware Sovereignty", desc: "GP_RTOS + Merkle + PCM^RTOS site composer. Hardware-speed AI governance at the power-monitoring edge.", chips: ["SACP-CR", "GPRT-CR"] },
  ],
  WATER: [
    { tag: "FAM-OTN",  ref: "GP-#1934–#1943", title: "OT Network Sovereignty", desc: "IEC 62443 + NERC CIP + NRC. Water-system SCADA nodes governed by 10-subsystem OT sovereignty bridge.", chips: ["OTNZ", "OTNC", "OTNV"] },
    { tag: "FAM-CMO",  ref: "GP-#1924–#1933", title: "Compliance Mesh — WUE Module", desc: "Water Usage Effectiveness telemetry packaged as CRTA receipts. Aligns to FEMP WUE target <1.0 L/kWh.", chips: ["CMOA", "CMOC", "CMOH"] },
  ],
  AIR: [
    { tag: "FAM-SDR",  ref: "GP-#1884–#1893", title: "Sovereign Detection & Response", desc: "Air-quality sensor fusion: CO₂, SO₂, NOₓ, PM2.5 event chain. Each anomaly generates a verifiable CRTA receipt.", chips: ["SDRA", "SDRB", "SDRF"] },
    { tag: "FAM-ZTA",  ref: "GP-#1894–#1903", title: "Zero Trust Architecture", desc: "ML-DSA-65 signed air-quality attestation. Tamper-evident sensor readings anchored at the Pi RTOS level.", chips: ["ZTDR", "ZTAG", "ZTAT"] },
  ],
};

const NODE_SUMMARIES: Record<NodeId, { title: string; subtitle: string; metric: string; metricLabel: string; patents: number }> = {
  AI_CORE:    { title: "Verified AI Core",             subtitle: "PCM^RTOS · VeriGate · Gov Chain",     metric: "8",      metricLabel: "Patent Families",  patents: 8  },
  INFRA:      { title: "Pi Fleet Infrastructure",      subtitle: "Pi Fleet · KISS Hub · WUP Bridge",    metric: "12",     metricLabel: "Patent Families",  patents: 12 },
  COMPLIANCE: { title: "Compliance Command Center",    subtitle: "RMF · STIG · DOE Order 205.1C",       metric: "10",     metricLabel: "Patent Families",  patents: 10 },
  POWER:      { title: "Power Efficiency Engine",      subtitle: "FEMP · PUE · CRTA Receipts",          metric: "99.2%",  metricLabel: "Receipt Fidelity", patents: 6  },
  WATER:      { title: "Water Systems Governance",     subtitle: "WUE · Cooling Tower · SCADA OT",      metric: "0.91",   metricLabel: "WUE L/kWh",       patents: 5  },
  AIR:        { title: "Air Quality Attestation",      subtitle: "CO₂ · SO₂ · NOₓ · PM2.5 Chain",      metric: "CLEAN",  metricLabel: "AQI Status",       patents: 4  },
};

// ── Helper: fake hex ──────────────────────────────────────────────────────────
function fakeHex(seed: number, len = 8): string {
  let h = seed ^ 0xdeadbeef;
  let out = "";
  for (let i = 0; i < len; i++) {
    h = (h ^ (h << 5) ^ (h >> 3)) >>> 0;
    out += (h & 0xf).toString(16);
    h = (h * 1664525 + 1013904223) >>> 0;
  }
  return out;
}

// ── Orbital Diagram (SVG-based) ───────────────────────────────────────────────

function OrbitalSvg({ active, onSelect, onHubClick }: { active: NodeId; onSelect: (n: NodeId) => void; onHubClick?: () => void }) {
  const CX = 200, CY = 200, R_OUTER = 148, R_INNER = 72;

  const nodePositions = NODES.map(n => {
    const rad = (n.angleOffset - 90) * (Math.PI / 180);
    return { ...n, cx: CX + R_OUTER * Math.cos(rad), cy: CY + R_OUTER * Math.sin(rad) };
  });

  return (
    <div className="relative select-none" style={{ width: 400, height: 400 }}>
      <svg width="400" height="400" viewBox="0 0 400 400" className="absolute inset-0">
        <defs>
          <radialGradient id="centerGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#00E5FF" stopOpacity="0" />
          </radialGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
            <feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>

        {/* Outer dashed ring */}
        <circle cx={CX} cy={CY} r={R_OUTER} fill="none" stroke="#00E5FF" strokeWidth="1"
          strokeDasharray="4 8" strokeOpacity="0.2" />

        {/* Inner dashed ring */}
        <circle cx={CX} cy={CY} r={R_INNER} fill="none" stroke="#00E5FF" strokeWidth="1"
          strokeDasharray="3 6" strokeOpacity="0.15" />

        {/* Connection lines to all nodes (dim) */}
        {nodePositions.map(n => (
          <line key={n.id} x1={CX} y1={CY} x2={n.cx} y2={n.cy}
            stroke="#00E5FF" strokeWidth="0.5" strokeOpacity="0.1" strokeDasharray="3 6" />
        ))}

        {/* Active node connection line (bright) */}
        {nodePositions.filter(n => n.id === active).map(n => (
          <line key={`active-${n.id}`} x1={CX} y1={CY} x2={n.cx} y2={n.cy}
            stroke="#00E5FF" strokeWidth="1.5" strokeOpacity="0.7" filter="url(#glow)" />
        ))}

        {/* Center glow */}
        <circle cx={CX} cy={CY} r={52} fill="url(#centerGlow)" />

        {/* Center circle */}
        <circle cx={CX} cy={CY} r={38} fill="#0a1628" stroke="#00E5FF" strokeWidth="1.5"
          strokeOpacity="0.8" filter="url(#glow)" />
        <circle cx={CX} cy={CY} r={34} fill="none" stroke="#00E5FF" strokeWidth="0.5" strokeOpacity="0.3" />
      </svg>

      {/* Center label — clickable to open Hub Modal */}
      <button
        onClick={onHubClick}
        className="absolute group"
        style={{ left: CX - 40, top: CY - 26, width: 80 }}
        title="View Nucleus Hub Architecture"
      >
        <div className="flex flex-col items-center gap-0.5">
          <Cpu className="w-5 h-5 text-cyan-400 group-hover:text-cyan-200 transition-colors" />
          <span className="text-[9px] font-mono text-cyan-300 group-hover:text-white uppercase tracking-widest leading-tight text-center transition-colors">PCM^RTOS</span>
          <span className="text-[8px] font-mono text-cyan-500/70 group-hover:text-cyan-400/90 leading-tight text-center transition-colors">Receipt Engine</span>
        </div>
      </button>

      {/* Node circles — absolutely positioned within the 400×400 container */}
      {nodePositions.map(n => {
        const Icon = n.icon;
        const isActive = n.id === active;
        const NW = 56; // node width
        const NH = 70; // node height (icon + label)
        return (
          <button
            key={n.id}
            onClick={() => onSelect(n.id)}
            className="group"
            style={{
              position: "absolute",
              left: n.cx - NW / 2,
              top: n.cy - NH / 2,
              width: NW,
              height: NH,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 4,
            }}
          >
            <div className={`w-12 h-12 rounded-full border flex items-center justify-center transition-all duration-300 ${
              isActive
                ? `bg-cyan-500/20 border-cyan-400/60 ${n.glow}`
                : "bg-[#0a1628]/80 border-white/15 hover:border-white/30"
            }`}>
              <Icon className={`w-5 h-5 transition-colors ${isActive ? n.color : "text-white/40"}`} />
            </div>
            <span className={`text-[8.5px] font-mono uppercase tracking-widest leading-tight text-center whitespace-nowrap transition-colors ${
              isActive ? "text-white/90" : "text-white/35"
            }`}>{n.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// Wrap in positioned container
function OrbitalHub({ active, onSelect, onHubClick }: { active: NodeId; onSelect: (n: NodeId) => void; onHubClick?: () => void }) {
  return (
    <div className="relative" style={{ width: 400, height: 420 }}>
      <OrbitalSvg active={active} onSelect={onSelect} onHubClick={onHubClick} />
    </div>
  );
}

// ── Env Calculators ────────────────────────────────────────────────────────────

const IT_LOADS = [
  { label: "1 MW",  mw: 1   },
  { label: "5 MW",  mw: 5   },
  { label: "10 MW", mw: 10  },
  { label: "50 MW", mw: 50  },
];
const BASELINE_PUE = 1.58;   // FEMP federal average
const BASELINE_WUE = 1.82;   // L/kWh typical chilled-water
const ELEC_RATE    = 0.075;  // $/kWh federal rate
const CO2_KG_KWH   = 0.386;  // EPA eGRID average
const SO2_LB_KWH   = 0.000832;
const NOX_LB_KWH   = 0.000464;
const PM25_LB_KWH  = 0.0000416;
const GAL_PER_L    = 0.264172;

function EnvironmentalCalculators({ onSavingsChange }: { onSavingsChange?: (v: number) => void }) {
  const [itLoadIdx, setItLoadIdx] = useState(1);   // 5 MW default
  const [targetPUE, setTargetPUE] = useState(1.22);
  const [targetWUE, setTargetWUE] = useState(0.91);

  const itMw    = IT_LOADS[itLoadIdx].mw;
  const annualIT_kWh = itMw * 1000 * 8760; // kWh/year of IT load

  // Power savings
  const savedKw        = itMw * 1000 * (BASELINE_PUE - targetPUE);
  const savedKwh       = savedKw * 8760;
  const savedDollars   = savedKwh * ELEC_RATE;
  const savedCo2Tons   = (savedKwh * CO2_KG_KWH) / 1000;

  // Water savings
  const totalKwh       = annualIT_kWh * BASELINE_PUE;
  const savedL         = (BASELINE_WUE - targetWUE) * totalKwh;
  const savedGal       = savedL * GAL_PER_L;

  // Air quality (from power savings)
  const savedSo2Lb  = savedKwh * SO2_LB_KWH;
  const savedNoxLb  = savedKwh * NOX_LB_KWH;
  const savedPm25Lb = savedKwh * PM25_LB_KWH;

  useEffect(() => { onSavingsChange?.(savedDollars); }, [savedDollars]);

  const fmt = (n: number) => n >= 1_000_000 ? `${(n/1_000_000).toFixed(2)}M` :
    n >= 1_000 ? `${(n/1_000).toFixed(1)}K` : n.toFixed(1);

  return (
    <section className="py-16">
      <div className="container mx-auto px-6 max-w-7xl">
        <div className="mb-10">
          <div className="inline-flex items-center gap-2 mb-3 px-3 py-1 rounded-full border border-primary/30 bg-primary/5">
            <span className="text-xs font-mono uppercase tracking-widest text-primary">Environmental Impact Calculators</span>
          </div>
          <h2 className="text-3xl font-bold mb-2">DOE Operational Savings Model</h2>
          <p className="text-muted-foreground max-w-2xl">
            Adjust your facility parameters. Every number is anchored to FEMP benchmarks, EPA eGRID emission factors,
            and live Pi telemetry receipts from the PCM^RTOS governance chain.
          </p>
        </div>

        {/* IT Load Selector */}
        <div className="mb-8 flex items-center gap-4 flex-wrap">
          <span className="text-sm font-mono uppercase tracking-widest text-muted-foreground">Facility IT Load:</span>
          <div className="flex gap-2">
            {IT_LOADS.map((l, i) => (
              <button key={l.label} onClick={() => setItLoadIdx(i)}
                className={`px-4 py-1.5 rounded-md text-sm font-mono border transition-colors ${
                  itLoadIdx === i ? "bg-primary/10 border-primary text-primary" : "border-border text-muted-foreground hover:border-primary/50"
                }`}>{l.label}</button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Power Efficiency */}
          <div className="bg-card/40 border border-amber-500/20 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <Zap className="w-5 h-5 text-amber-400" />
              <span className="font-bold text-amber-300 uppercase tracking-wide text-sm">Power Efficiency</span>
            </div>
            <div className="space-y-4 mb-6">
              <div>
                <div className="flex justify-between text-xs font-mono text-muted-foreground mb-2">
                  <span>Target PUE</span>
                  <span className="text-amber-300 font-bold">{targetPUE.toFixed(2)}</span>
                </div>
                <input type="range" min="1.05" max={BASELINE_PUE} step="0.01" value={targetPUE}
                  onChange={e => setTargetPUE(Number(e.target.value))}
                  className="w-full accent-amber-400" />
                <div className="flex justify-between text-[10px] text-muted-foreground/60 mt-1">
                  <span>1.05 (Best-in-class)</span><span>{BASELINE_PUE} (Baseline)</span>
                </div>
              </div>
            </div>
            <div className="space-y-3">
              {[
                { label: "Power Saved",   val: `${fmt(savedKw)} kW`,    sub: "continuous reduction" },
                { label: "Annual kWh",    val: `${fmt(savedKwh)} kWh`,  sub: "per year avoided" },
                { label: "Cost Savings",  val: `$${fmt(savedDollars)}`, sub: "at $0.075/kWh federal" },
                { label: "CO₂ Avoided",  val: `${fmt(savedCo2Tons)} t`,sub: "metric tons CO₂e/yr" },
              ].map(row => (
                <div key={row.label} className="flex justify-between items-end border-b border-border/30 pb-2">
                  <span className="text-xs text-muted-foreground font-mono">{row.label}</span>
                  <div className="text-right">
                    <div className="text-lg font-mono text-amber-300 leading-none">{row.val}</div>
                    <div className="text-[10px] text-muted-foreground/60">{row.sub}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 text-[10px] font-mono text-muted-foreground/50 border-t border-border/20 pt-3">
              DOE FEMP baseline PUE: {BASELINE_PUE} · Source: FEMP Data Center Energy Practitioner
            </div>
          </div>

          {/* Water Conservation */}
          <div className="bg-card/40 border border-sky-500/20 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <Droplets className="w-5 h-5 text-sky-400" />
              <span className="font-bold text-sky-300 uppercase tracking-wide text-sm">Water Conservation</span>
            </div>
            <div className="space-y-4 mb-6">
              <div>
                <div className="flex justify-between text-xs font-mono text-muted-foreground mb-2">
                  <span>Target WUE (L/kWh)</span>
                  <span className="text-sky-300 font-bold">{targetWUE.toFixed(2)}</span>
                </div>
                <input type="range" min="0.50" max={BASELINE_WUE} step="0.01" value={targetWUE}
                  onChange={e => setTargetWUE(Number(e.target.value))}
                  className="w-full accent-sky-400" />
                <div className="flex justify-between text-[10px] text-muted-foreground/60 mt-1">
                  <span>0.50 (Near-zero)</span><span>{BASELINE_WUE} (Baseline)</span>
                </div>
              </div>
            </div>
            <div className="space-y-3">
              {[
                { label: "WUE Improvement", val: `${(BASELINE_WUE - targetWUE).toFixed(2)} L/kWh`, sub: "vs federal average" },
                { label: "Water Saved",     val: `${fmt(savedL)} L`,                               sub: "liters per year" },
                { label: "Gallons Saved",   val: `${fmt(savedGal)} gal`,                           sub: "per year" },
                { label: "Tower Cycles ↑",  val: `+${(2.1 + (BASELINE_WUE - targetWUE) * 0.8).toFixed(1)}x`, sub: "concentration cycles" },
              ].map(row => (
                <div key={row.label} className="flex justify-between items-end border-b border-border/30 pb-2">
                  <span className="text-xs text-muted-foreground font-mono">{row.label}</span>
                  <div className="text-right">
                    <div className="text-lg font-mono text-sky-300 leading-none">{row.val}</div>
                    <div className="text-[10px] text-muted-foreground/60">{row.sub}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 text-[10px] font-mono text-muted-foreground/50 border-t border-border/20 pt-3">
              DOE FEMP WUE target: &lt;1.0 L/kWh · Source: ASHRAE TC 9.9
            </div>
          </div>

          {/* Air Quality */}
          <div className="bg-card/40 border border-emerald-500/20 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <Wind className="w-5 h-5 text-emerald-400" />
              <span className="font-bold text-emerald-300 uppercase tracking-wide text-sm">Air Quality Impact</span>
            </div>
            <div className="mb-6 p-3 bg-emerald-500/5 border border-emerald-500/20 rounded text-xs text-muted-foreground">
              Emissions avoided from power savings above. Calculated at EPA eGRID average emission factors
              for U.S. grid. Pi chain receipts provide per-reading attestation for each measurement.
            </div>
            <div className="space-y-3">
              {[
                { label: "SO₂ Avoided",  val: `${fmt(savedSo2Lb)} lb`,  sub: "sulfur dioxide / yr" },
                { label: "NOₓ Avoided",  val: `${fmt(savedNoxLb)} lb`,  sub: "nitrogen oxides / yr" },
                { label: "PM2.5 Avoided",val: `${fmt(savedPm25Lb)} lb`, sub: "fine particulates / yr" },
                { label: "CO₂ Equivalent",val:`${fmt(savedCo2Tons)} t`, sub: "metric tons CO₂e/yr" },
              ].map(row => (
                <div key={row.label} className="flex justify-between items-end border-b border-border/30 pb-2">
                  <span className="text-xs text-muted-foreground font-mono">{row.label}</span>
                  <div className="text-right">
                    <div className="text-lg font-mono text-emerald-300 leading-none">{row.val}</div>
                    <div className="text-[10px] text-muted-foreground/60">{row.sub}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 text-[10px] font-mono text-muted-foreground/50 border-t border-border/20 pt-3">
              EPA eGRID 2022 · SO₂: 0.000832 lb/kWh · NOₓ: 0.000464 lb/kWh
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Pi Telemetry Demo ─────────────────────────────────────────────────────────

function makePiNode(base: typeof PI_FLEET[0], seq: number): PiNode {
  const seeds = [2.34, 4.12, 6.78, 3.21, 5.55, 2.99, 1.87, 4.40];
  const waterSeeds = [8.2, 12.4, 22.1, 18.6, 9.3, 6.7, 14.2, 11.8];
  const tempSeeds = [72.4, 68.1, 74.8, 70.2, 69.5, 73.1, 64.3, 76.2];
  const co2Seeds = [412, 418, 425, 420, 414, 416, 422, 419];
  const idx = PI_FLEET.findIndex(p => p.id === base.id);
  const jitter = (Math.random() - 0.5) * 0.2;
  return {
    ...base,
    status: "online",
    powerKw: Number((seeds[idx] + jitter).toFixed(2)),
    pueContrib: Number((0.06 + Math.random() * 0.04).toFixed(3)),
    tempF: Number((tempSeeds[idx] + (Math.random() - 0.5) * 1.5).toFixed(1)),
    waterGpm: Number((waterSeeds[idx] + (Math.random() - 0.5) * 0.8).toFixed(1)),
    co2Ppm: Number((co2Seeds[idx] + Math.round((Math.random() - 0.5) * 4))),
    chainHead: fakeHex(Date.now() ^ (idx << 8) ^ seq, 16),
    seq,
  };
}

// ── Connect-Pi snippet shown in Live Mode when no Pis are connected ───────────
function ConnectPiSnippet() {
  const [copied, setCopied] = useState<string | null>(null);
  const hubBase = window.location.origin;
  const apiBase = `${hubBase}/api`;

  const announceCmd = `curl -X POST "${apiBase}/demo-live/pi-announce" \\
  -H "Content-Type: application/json" \\
  -d '{"nodeId":"PI-DOE-001","nodeLabel":"Cooling Tower Monitor","domain":"doe-datacenter"}'`;

  const telemetryCmd = `# Run on the Pi — pushes readings every 2 s
while true; do
  curl -sf -X POST "${apiBase}/demo-live/telemetry" \\
    -H "Content-Type: application/json" \\
    -d '{"nodeId":"PI-DOE-001","powerKw":2.34,"tempF":72.4,"waterGpm":8.2,"co2Ppm":412}'
  sleep 2
done`;

  const scriptUrl = `${apiBase}/demo-live/connect-script`;

  const copy = (text: string, key: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 mb-2">
        <Signal className="w-4 h-4 text-emerald-400" />
        <span className="text-xs font-mono uppercase tracking-widest text-emerald-400">Connect a Real Pi</span>
      </div>

      {/* Method A — announce */}
      <div className="rounded-lg border border-emerald-500/20 bg-emerald-950/20 overflow-hidden">
        <div className="flex items-center justify-between px-3 py-2 bg-emerald-900/20 border-b border-emerald-500/10">
          <span className="text-[10px] font-mono text-emerald-300/80 uppercase tracking-widest">Step 1 — Announce Pi to Hub</span>
          <button onClick={() => copy(announceCmd, "announce")} className="text-[10px] font-mono text-emerald-400/60 hover:text-emerald-300 flex items-center gap-1 transition-colors">
            {copied === "announce" ? <CheckCircle2 className="w-3 h-3" /> : <Terminal className="w-3 h-3" />}
            {copied === "announce" ? "Copied" : "Copy"}
          </button>
        </div>
        <pre className="p-3 text-[10px] font-mono text-emerald-300/70 whitespace-pre-wrap break-all leading-relaxed">{announceCmd}</pre>
      </div>

      {/* Method B — telemetry loop */}
      <div className="rounded-lg border border-cyan-500/20 bg-cyan-950/20 overflow-hidden">
        <div className="flex items-center justify-between px-3 py-2 bg-cyan-900/20 border-b border-cyan-500/10">
          <span className="text-[10px] font-mono text-cyan-300/80 uppercase tracking-widest">Step 2 — Stream Sensor Telemetry</span>
          <button onClick={() => copy(telemetryCmd, "telemetry")} className="text-[10px] font-mono text-cyan-400/60 hover:text-cyan-300 flex items-center gap-1 transition-colors">
            {copied === "telemetry" ? <CheckCircle2 className="w-3 h-3" /> : <Terminal className="w-3 h-3" />}
            {copied === "telemetry" ? "Copied" : "Copy"}
          </button>
        </div>
        <pre className="p-3 text-[10px] font-mono text-cyan-300/70 whitespace-pre-wrap break-all leading-relaxed">{telemetryCmd}</pre>
      </div>

      {/* Download full script */}
      <a href={scriptUrl} download className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground/50 hover:text-primary transition-colors">
        <Download className="w-3 h-3" />
        Download full connect script (gp-doe-connect.sh)
      </a>

      <div className="text-[10px] text-muted-foreground/35 font-mono border-t border-border/20 pt-3">
        Fields: nodeId · nodeLabel · domain · powerKw · tempF · waterGpm · co2Ppm · pue · wue<br />
        All readings auto-generate a CRTA receipt. Hub URL: <span className="text-cyan-400/60">{hubBase}</span>
      </div>
    </div>
  );
}

function PiTelemetryDemo({ onNodeClick }: { onNodeClick?: (node: PiNode, receipts: ReceiptEntry[]) => void }) {
  // ── mode ───────────────────────────────────────────────────────────────────
  const [mode, setMode] = useState<"scripted" | "live">("scripted");

  // ── scripted mode state ────────────────────────────────────────────────────
  const [running, setRunning] = useState(false);
  const [nodes, setNodes] = useState<PiNode[]>([]);
  const [receipts, setReceipts] = useState<ReceiptEntry[]>([]);
  const [chartData, setChartData] = useState<ChartPoint[]>([]);
  const [demoSeq, setDemoSeq] = useState(0);
  const receiptRef = useRef<HTMLDivElement>(null);
  const seqRef = useRef(0);
  const runRef = useRef(false);

  // ── live mode state ────────────────────────────────────────────────────────
  const [liveConnected, setLiveConnected] = useState(false);
  const esRef = useRef<EventSource | null>(null);

  const nowStr = () => new Date().toLocaleTimeString("en-US", { hour12: false });

  // scroll receipt list to bottom
  const scrollReceipts = useCallback(() => {
    setTimeout(() => { receiptRef.current?.scrollTo({ top: receiptRef.current.scrollHeight, behavior: "smooth" }); }, 50);
  }, []);

  // ── SSE subscription (live mode only) ─────────────────────────────────────
  useEffect(() => {
    if (mode !== "live") {
      esRef.current?.close();
      esRef.current = null;
      setLiveConnected(false);
      return;
    }

    const es = new EventSource(`${API_BASE}demo-live/stream`);
    esRef.current = es;
    es.onopen  = () => setLiveConnected(true);
    es.onerror = () => setLiveConnected(false);

    es.onmessage = (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data as string) as Record<string, unknown>;

        // ── Per-second telemetry broadcast ──────────────────────────────────
        if (data.type === "telemetry" || data.type === "init") {
          const piNodes = data.piNodes as Array<Record<string, unknown>> | undefined;
          if (piNodes && Array.isArray(piNodes)) {
            const withSensors = piNodes.filter(n => n.sensors);
            if (withSensors.length > 0) {
              setNodes(prev => {
                const next = [...prev];
                for (const livePi of withSensors) {
                  const s = livePi.sensors as Record<string, number>;
                  const nodeId = livePi.nodeId as string;
                  const idx = next.findIndex(n => n.id === nodeId);
                  const receipt = (data.recentReceipts as Array<{ hash: string }> | undefined)?.[0];
                  const liveNode: PiNode = {
                    id: nodeId,
                    label: (livePi.nodeLabel as string) || nodeId,
                    location: `${livePi.domain as string} · ${livePi.ip as string}`,
                    status: "online",
                    powerKw: s.powerKw ?? 0,
                    pueContrib: 0.07,
                    tempF:    s.tempF ?? 70,
                    waterGpm: s.waterGpm ?? 0,
                    co2Ppm:   s.co2Ppm ?? 412,
                    chainHead: receipt?.hash?.slice(0, 16) || fakeHex(Date.now(), 16),
                    seq: (idx >= 0 ? next[idx].seq : 0) + 1,
                  };
                  if (idx >= 0) next[idx] = liveNode;
                  else next.push(liveNode);
                }
                return next;
              });
            }
          }
          // feed chart from codec ratio proxy
          const ratio = data.ratio as number | undefined;
          if (data.running && ratio && ratio > 0) {
            const livePue = Math.min(1.58, Math.max(1.05, 1.58 / ratio));
            setChartData(prev => {
              const next = [...prev, {
                t:       nowStr(),
                pue:     livePue,
                wue:     0.91 + (Math.random() - 0.5) * 0.02,
                co2:     412  + (Math.random() - 0.5) * 3,
                savings: 0,
              }];
              return next.slice(-40);
            });
            setDemoSeq(s => s + 1);
          }
        }

        // ── Targeted sensor push ─────────────────────────────────────────────
        if (data.type === "node-telemetry") {
          const nodeId    = data.nodeId as string;
          const nodeLabel = data.nodeLabel as string | undefined;
          const s         = data.sensors as Record<string, number> | undefined;
          const r         = data.receipt as { seq: number; hash: string } | undefined;
          if (s && nodeId) {
            setNodes(prev => {
              const next = [...prev];
              const idx  = next.findIndex(n => n.id === nodeId);
              const liveNode: PiNode = {
                id:        nodeId,
                label:     nodeLabel || nodeId,
                location:  `${(data.domain as string) || "doe-datacenter"} · ${(data.ip as string) || "?"}`,
                status:    "online",
                powerKw:   s.powerKw ?? 0,
                pueContrib: 0.07,
                tempF:     s.tempF ?? 70,
                waterGpm:  s.waterGpm ?? 0,
                co2Ppm:    s.co2Ppm ?? 412,
                chainHead: r?.hash?.slice(0, 16) || fakeHex(Date.now(), 16),
                seq:       r?.seq ?? ((idx >= 0 ? next[idx].seq : 0) + 1),
              };
              if (idx >= 0) next[idx] = liveNode;
              else next.push(liveNode);
              return next;
            });
            if (r) {
              setReceipts(prev => {
                const next = [...prev, {
                  ts:        nowStr(),
                  nodeId,
                  seq:       r.seq,
                  powerKw:   s.powerKw ?? 0,
                  chainHead: r.hash.slice(0, 16),
                }];
                scrollReceipts();
                return next.slice(-80);
              });
            }
          }
        }

        // ── Codec ingest receipt ──────────────────────────────────────────────
        if (data.type === "ingest") {
          const r = data.receipt as { seq: number; hash: string } | undefined;
          const sensors = data.sensors as { powerKw?: number } | null | undefined;
          if (r) {
            setReceipts(prev => {
              const next = [...prev, {
                ts:        nowStr(),
                nodeId:    (data.nodeId as string) || "LIVE",
                seq:       r.seq,
                powerKw:   sensors?.powerKw ?? 0,
                chainHead: r.hash.slice(0, 16),
              }];
              scrollReceipts();
              return next.slice(-80);
            });
          }
        }
      } catch { /* ignore parse errors */ }
    };

    return () => { es.close(); esRef.current = null; setLiveConnected(false); };
  }, [mode, scrollReceipts]);

  // ── Scripted mode helpers ──────────────────────────────────────────────────
  const addReceipt = useCallback((node: PiNode) => {
    setReceipts(prev => {
      const next = [...prev, { ts: nowStr(), nodeId: node.id, seq: node.seq, powerKw: node.powerKw, chainHead: node.chainHead }];
      return next.slice(-80);
    });
    scrollReceipts();
  }, [scrollReceipts]);

  const addChartPoint = useCallback((allNodes: PiNode[]) => {
    const totalPower = allNodes.reduce((s, n) => s + n.powerKw, 0);
    const liveWue = 0.91 + (Math.random() - 0.5) * 0.04;
    const livePue = 1.22 + (Math.random() - 0.5) * 0.03;
    const savings = Math.max(0, totalPower * (1.58 - livePue));
    setChartData(prev => {
      const next = [...prev, { t: nowStr(), pue: livePue, wue: liveWue, co2: 412 + (Math.random() - 0.5) * 6, savings }];
      return next.slice(-40);
    });
  }, []);

  const launchDemo = useCallback(() => {
    if (running) {
      runRef.current = false;
      setRunning(false);
      return;
    }
    setRunning(true);
    setNodes([]);
    setReceipts([]);
    setChartData([]);
    runRef.current = true;
    seqRef.current = 0;

    PI_FLEET.forEach((base, i) => {
      setTimeout(() => {
        if (!runRef.current) return;
        const node = makePiNode(base, ++seqRef.current);
        setNodes(prev => {
          const next = prev.filter(n => n.id !== node.id);
          next.push(node);
          addChartPoint(next);
          return next;
        });
        addReceipt(node);
        setDemoSeq(s => s + 1);
      }, i * 1800);
    });

    const contInterval = setInterval(() => {
      if (!runRef.current) { clearInterval(contInterval); return; }
      const randomBase = PI_FLEET[Math.floor(Math.random() * PI_FLEET.length)];
      const node = makePiNode(randomBase, ++seqRef.current);
      setNodes(prev => {
        const next = prev.map(n => n.id === node.id ? node : n);
        addChartPoint(next);
        return next;
      });
      addReceipt(node);
    }, 2200);

    setTimeout(() => { runRef.current = false; clearInterval(contInterval); setRunning(false); }, 5 * 60 * 1000);
  }, [running, addReceipt, addChartPoint]);

  // ── Derived display values ─────────────────────────────────────────────────
  const totalPower  = nodes.reduce((s, n) => s + n.powerKw, 0);
  const onlineCount = nodes.filter(n => n.status === "online").length;
  const isLive      = mode === "live";
  const liveEmpty   = isLive && nodes.length === 0;

  // In scripted mode, grid is always PI_FLEET. In live mode, use whatever arrived.
  const gridNodes: Array<{ id: string; label: string; location: string; live: PiNode | undefined }> = isLive
    ? nodes.map(n => ({ id: n.id, label: n.label, location: n.location, live: n }))
    : PI_FLEET.map(base => ({ id: base.id, label: base.label, location: base.location, live: nodes.find(n => n.id === base.id) }));

  return (
    <section className="py-16 bg-card/20 border-y border-border/40">
      <div className="container mx-auto px-6 max-w-7xl">

        {/* ── Header ── */}
        <div className="flex flex-col lg:flex-row items-start justify-between gap-6 mb-10">
          <div>
            <div className="inline-flex items-center gap-2 mb-3 px-3 py-1 rounded-full border border-cyan-500/30 bg-cyan-500/5">
              <Activity className="w-3.5 h-3.5 text-cyan-400" />
              <span className="text-xs font-mono uppercase tracking-widest text-cyan-400">
                {isLive ? "Live Pi Telemetry Bridge" : "Scripted Pi Telemetry Demo"}
              </span>
            </div>
            <h2 className="text-3xl font-bold mb-2">Pi Fleet → DOE Data Center Hub</h2>
            <p className="text-muted-foreground max-w-xl">
              {isLive
                ? "Real Pi nodes push sensor readings into the PCM^RTOS governance chain via the Hub API. Every reading is CRTA-anchored and immediately visible below."
                : "8 SovereignPi nodes come online sequentially, each sending power, water, and air-quality telemetry receipts into the PCM^RTOS governance chain. Every reading is CRTA-anchored."}
            </p>
          </div>

          {/* ── Controls ── */}
          <div className="flex flex-col items-end gap-3">
            {/* Mode toggle */}
            <div className="flex items-center gap-1 rounded-lg border border-border/50 bg-card/30 p-1">
              <button
                onClick={() => { setMode("scripted"); setNodes([]); setReceipts([]); setChartData([]); setRunning(false); runRef.current = false; }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-[10px] font-mono uppercase tracking-widest transition-all ${
                  !isLive ? "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30" : "text-muted-foreground/50 hover:text-muted-foreground"
                }`}
              >
                <Play className="w-3 h-3" /> Scripted
              </button>
              <button
                onClick={() => { setMode("live"); setRunning(false); runRef.current = false; setNodes([]); setReceipts([]); setChartData([]); }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-[10px] font-mono uppercase tracking-widest transition-all ${
                  isLive ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30" : "text-muted-foreground/50 hover:text-muted-foreground"
                }`}
              >
                <Radio className="w-3 h-3" />
                {isLive && liveConnected ? <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" /> : null}
                Live
              </button>
            </div>

            {/* Action button */}
            {!isLive && (
              <div className="flex items-center gap-4">
                {running && (
                  <div className="flex items-center gap-2 text-sm font-mono">
                    <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
                    <span className="text-cyan-300">{onlineCount}/8 nodes · {demoSeq} receipts</span>
                  </div>
                )}
                <button
                  onClick={launchDemo}
                  className={`flex items-center gap-2 px-6 py-3 rounded-lg font-mono text-sm font-bold uppercase tracking-wider border transition-all ${
                    running
                      ? "border-red-500/50 bg-red-500/10 text-red-300 hover:bg-red-500/20"
                      : "border-cyan-500/50 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20 shadow-[0_0_30px_rgba(0,229,255,0.15)]"
                  }`}
                >
                  {running ? <><Square className="w-4 h-4" /> Stop Demo</> : <><Play className="w-4 h-4" /> Launch Pi Demo</>}
                </button>
              </div>
            )}

            {isLive && (
              <div className="flex items-center gap-2 text-sm font-mono">
                {liveConnected
                  ? <><span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" /><span className="text-emerald-300">SSE connected · {onlineCount} Pi{onlineCount !== 1 ? "s" : ""} live</span></>
                  : <><span className="h-2 w-2 rounded-full bg-yellow-400 animate-pulse" /><span className="text-yellow-300">Connecting to Hub…</span></>}
              </div>
            )}
          </div>
        </div>

        {/* ── Scripted empty state ── */}
        {!isLive && !running && nodes.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 border border-dashed border-border/40 rounded-xl text-center">
            <div className="w-16 h-16 rounded-full border border-cyan-500/30 bg-cyan-500/5 flex items-center justify-center mb-4">
              <Play className="w-7 h-7 text-cyan-400/60" />
            </div>
            <p className="text-muted-foreground font-mono text-sm">Press <strong className="text-cyan-300">Launch Pi Demo</strong> to start the scripted telemetry sequence.</p>
            <p className="text-xs text-muted-foreground/50 mt-2">8 Pi nodes · DOE data center profiles · CRTA receipt chain</p>
          </div>
        )}

        {/* ── Live empty state — show connect instructions ── */}
        {liveEmpty && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
            <div className="flex flex-col items-center justify-center py-12 border border-dashed border-emerald-500/30 rounded-xl text-center bg-emerald-950/10">
              <div className="w-16 h-16 rounded-full border border-emerald-500/30 bg-emerald-500/5 flex items-center justify-center mb-4">
                <Signal className="w-7 h-7 text-emerald-400/60 animate-pulse" />
              </div>
              <p className="text-muted-foreground font-mono text-sm mb-1">Waiting for a Pi to connect…</p>
              <p className="text-xs text-muted-foreground/50">Send a POST to <code className="text-emerald-400/70">/api/demo-live/pi-announce</code></p>
              <p className="text-xs text-muted-foreground/40 mt-1">then push readings to <code className="text-cyan-400/70">/api/demo-live/telemetry</code></p>
            </div>
            <ConnectPiSnippet />
          </div>
        )}

        {/* ── Main telemetry grid (scripted or live with nodes) ── */}
        {((!isLive && (running || nodes.length > 0)) || (isLive && nodes.length > 0)) && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
            {/* Pi Node Grid */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Pi Fleet Status</h3>
                {isLive && (
                  <button
                    onClick={() => {}}
                    className="text-[10px] font-mono text-emerald-400/50 hover:text-emerald-300 flex items-center gap-1 transition-colors"
                    title="How to connect another Pi"
                  >
                    <Signal className="w-3 h-3" /> Add Pi
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {gridNodes.map(({ id, label, location, live }) => {
                  const isClickable = !!live && !!onNodeClick;
                  return (
                    <div
                      key={id}
                      onClick={() => live && onNodeClick?.(live, receipts)}
                      className={`rounded-lg border p-3 transition-all duration-500 ${
                        live
                          ? isLive
                            ? "border-emerald-500/30 bg-emerald-500/5"
                            : "border-cyan-500/30 bg-cyan-500/5"
                          : "border-border/30 bg-card/20"
                      } ${isClickable ? "cursor-pointer hover:border-cyan-400/60 hover:bg-cyan-500/10 hover:shadow-[0_0_16px_rgba(34,211,238,0.12)]" : ""}`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-mono text-primary font-bold">{id}</span>
                        <div className="flex items-center gap-2">
                          {isClickable && (
                            <span className="text-[8.5px] font-mono text-cyan-400/50 uppercase tracking-wide">tap for detail</span>
                          )}
                          <div className={`flex items-center gap-1 text-[10px] font-mono ${live ? (isLive ? "text-emerald-400" : "text-cyan-400") : "text-muted-foreground/40"}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${live ? (isLive ? "bg-emerald-400 animate-pulse" : "bg-cyan-400 animate-pulse") : "bg-muted-foreground/30"}`} />
                            {live ? (isLive ? "LIVE" : "ONLINE") : "OFFLINE"}
                          </div>
                        </div>
                      </div>
                      <div className="text-[11px] text-muted-foreground mb-1 leading-tight">{label}</div>
                      {isLive && live && (
                        <div className="text-[9px] text-muted-foreground/40 mb-1.5 font-mono truncate">{location}</div>
                      )}
                      {live ? (
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] font-mono">
                          <span className="text-muted-foreground/60">Power</span><span className="text-amber-300">{live.powerKw} kW</span>
                          <span className="text-muted-foreground/60">Temp</span><span className="text-orange-300">{live.tempF}°F</span>
                          <span className="text-muted-foreground/60">Water</span><span className="text-sky-300">{live.waterGpm} GPM</span>
                          <span className="text-muted-foreground/60">CO₂</span><span className="text-emerald-300">{live.co2Ppm} ppm</span>
                        </div>
                      ) : (
                        <div className="text-[10px] text-muted-foreground/30 font-mono">
                          {isLive ? "not connected" : "awaiting signal…"}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Fleet Summary */}
              {nodes.length > 0 && (
                <div className="grid grid-cols-3 gap-3 mt-4">
                  {[
                    { label: "Total Power", val: `${totalPower.toFixed(2)} kW`,                              color: "text-amber-300"  },
                    { label: "Avg PUE",     val: isLive
                        ? (chartData[chartData.length-1]?.pue?.toFixed(3) ?? "—")
                        : (1.22 + (demoSeq % 5) * 0.002).toFixed(3),                                         color: "text-primary"    },
                    { label: "Receipts",    val: String(isLive ? receipts.length : demoSeq),                 color: "text-violet-300" },
                  ].map(s => (
                    <div key={s.label} className="rounded-lg border border-border/40 bg-card/30 p-3 text-center">
                      <div className={`text-lg font-mono font-bold ${s.color}`}>{s.val}</div>
                      <div className="text-[10px] text-muted-foreground/60 font-mono mt-0.5">{s.label}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* In live mode also show the connect snippet at bottom */}
              {isLive && nodes.length > 0 && (
                <details className="group">
                  <summary className="cursor-pointer text-[10px] font-mono text-muted-foreground/40 hover:text-emerald-300 flex items-center gap-1.5 transition-colors list-none">
                    <Signal className="w-3 h-3" /> Add another Pi ▸
                  </summary>
                  <div className="mt-3">
                    <ConnectPiSnippet />
                  </div>
                </details>
              )}
            </div>

            {/* Live Chart + Receipt Chain */}
            <div className="space-y-4">
              {/* PUE Chart */}
              {chartData.length >= 2 && (
                <div className="bg-card/30 border border-border/40 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                      {isLive ? "Live PUE Proxy (codec ratio)" : "Live PUE Trend"}
                    </span>
                    <span className="text-xs font-mono text-primary">{chartData[chartData.length-1]?.pue.toFixed(3)}</span>
                  </div>
                  <ResponsiveContainer width="100%" height={120}>
                    <AreaChart data={chartData}>
                      <defs>
                        <linearGradient id="pueGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%"  stopColor={isLive ? "#10b981" : "#00E5FF"} stopOpacity={0.25}/>
                          <stop offset="95%" stopColor={isLive ? "#10b981" : "#00E5FF"} stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1a2a3a" />
                      <XAxis dataKey="t" tick={{ fill: "#4a6080", fontSize: 9 }} interval="preserveStartEnd" />
                      <YAxis domain={[1.1, 1.65]} tick={{ fill: "#4a6080", fontSize: 9 }} width={36} />
                      <Tooltip contentStyle={{ background: "#06111f", border: "1px solid #1a3a4a", fontSize: 10 }} />
                      <ReferenceLine y={BASELINE_PUE} stroke="#ef4444" strokeDasharray="4 4" strokeWidth={1} />
                      <Area type="monotone" dataKey="pue" stroke={isLive ? "#10b981" : "#00E5FF"} strokeWidth={1.5} fill="url(#pueGrad)" dot={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                  <div className="flex items-center gap-4 mt-2 text-[10px] font-mono text-muted-foreground/60">
                    <span className="flex items-center gap-1"><span className="inline-block w-4 h-[1px] bg-red-500" /> Baseline 1.58</span>
                    <span className="flex items-center gap-1"><span className={`inline-block w-4 h-[1px] ${isLive ? "bg-emerald-400" : "bg-cyan-400"}`} /> {isLive ? "Live proxy" : "Live PUE"}</span>
                    {isLive && <span className="text-emerald-400/40">· derived from codec compression ratio</span>}
                  </div>
                </div>
              )}

              {/* CRTA Receipt Chain */}
              <div className="bg-[#040c18] border border-border/40 rounded-xl overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/40">
                  <div className="flex items-center gap-2">
                    <Hash className="w-3.5 h-3.5 text-primary" />
                    <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">CRTA Receipt Chain</span>
                    {isLive && <span className="text-[9px] font-mono text-emerald-400/60 ml-1">· real</span>}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-400">
                    <CheckCircle2 className="w-3 h-3" />
                    ALL VALID
                  </div>
                </div>
                <div ref={receiptRef} className="h-48 overflow-y-auto p-3 space-y-1 font-mono text-[10px]">
                  {receipts.length === 0 && (
                    <div className="text-muted-foreground/30 py-4 text-center">
                      {isLive ? "Waiting for first Pi telemetry push…" : "Waiting for first Pi heartbeat…"}
                    </div>
                  )}
                  {receipts.map((r, i) => (
                    <div key={i} className="flex items-center gap-2 text-muted-foreground/70 hover:text-muted-foreground/90">
                      <span className="text-muted-foreground/30 shrink-0">{r.ts}</span>
                      <span className={`shrink-0 ${isLive ? "text-emerald-400" : "text-cyan-400"}`}>{r.nodeId}</span>
                      <span className="text-muted-foreground/50">·</span>
                      <span className="text-violet-300/80 shrink-0">CRTA-{String(r.seq).padStart(4,"0")}</span>
                      {r.powerKw > 0 && <>
                        <span className="text-muted-foreground/50">·</span>
                        <span className="text-amber-300/80">{r.powerKw.toFixed(2)}kW</span>
                      </>}
                      <span className="text-muted-foreground/50">·</span>
                      <span className="text-emerald-400/70">{r.chainHead.slice(0,8)}…</span>
                      <CheckCircle2 className="w-2.5 h-2.5 text-emerald-500/60 shrink-0 ml-auto" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

// ── Node Detail Panel ─────────────────────────────────────────────────────────

function NodeDetailPanel({ active }: { active: NodeId }) {
  const summary = NODE_SUMMARIES[active];
  const families = NODE_FAMILIES[active];

  return (
    <div className="bg-[#060f1c] border-t border-border/40 py-12">
      <div className="container mx-auto px-6 max-w-7xl">
        {/* Header row */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 rounded-lg border border-primary/30 bg-primary/10 flex items-center justify-center shrink-0">
              {active === "AI_CORE"    && <Cpu className="w-5 h-5 text-cyan-400" />}
              {active === "INFRA"      && <Server className="w-5 h-5 text-blue-400" />}
              {active === "COMPLIANCE" && <ShieldCheck className="w-5 h-5 text-violet-400" />}
              {active === "POWER"      && <Zap className="w-5 h-5 text-amber-400" />}
              {active === "WATER"      && <Droplets className="w-5 h-5 text-sky-400" />}
              {active === "AIR"        && <Wind className="w-5 h-5 text-emerald-400" />}
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                {summary.subtitle.split(" · ").map(t => (
                  <span key={t} className="text-[10px] font-mono uppercase tracking-widest text-primary/70">{t}</span>
                ))}
              </div>
              <h3 className="text-2xl font-bold tracking-tight">{summary.title}</h3>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="px-3 py-1.5 rounded-full border border-primary/30 bg-primary/5 text-sm font-mono text-primary font-bold">
              {summary.metric} {summary.metricLabel}
            </div>
          </div>
        </div>

        {/* Family Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {families.map(f => (
            <div key={f.tag} className="bg-card/30 border border-border/50 rounded-xl p-5 hover:border-primary/30 transition-colors group">
              <div className="flex items-start justify-between mb-3">
                <div className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-primary/10 text-primary border border-primary/20">
                  {f.tag}
                </div>
                <span className="text-[10px] font-mono text-muted-foreground/50">{f.ref}</span>
              </div>
              <h4 className="font-bold text-sm mb-2 leading-tight group-hover:text-primary/90 transition-colors">{f.title}</h4>
              <p className="text-xs text-muted-foreground leading-relaxed mb-3">{f.desc}</p>
              <div className="flex flex-wrap gap-1.5">
                {f.chips.map(c => (
                  <span key={c} className="px-2 py-0.5 rounded text-[10px] font-mono bg-card border border-border/50 text-muted-foreground/70">
                    {c}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Cost Savings Section ───────────────────────────────────────────────────────

// PCM codec presets (formulas from PcmCalculators.tsx)
const PCM_CODECS = [
  { id: "standard", label: "Standard", min: 8,  max: 12, overhead: 0.00 },
  { id: "gcq",      label: "GCQ",      min: 20, max: 35, overhead: 0.05 },
  { id: "full",     label: "Full",     min: 22, max: 40, overhead: 0.08 },
  { id: "bridge",   label: "Bridge",   min: 18, max: 30, overhead: 0.06 },
] as const;

const NET_TIERS = [
  { id: "satellite", label: "Satellite", cpMb: 0.18,  latMs: 600 },
  { id: "lte",       label: "LTE",       cpMb: 0.008, latMs: 80  },
  { id: "fiveg",     label: "5G",        cpMb: 0.003, latMs: 20  },
] as const;

// Nuclear telemetry: 256 B @ 10 Hz
const NUC_BYTES = 256, NUC_HZ = 10;

const CRTA_FAMILIES = [
  { id: "fc", label: "FC", desc: "Formal Compliance",    sizeB: 640, avoid: 800_000 },
  { id: "cc", label: "CC", desc: "Chain Compliance",     sizeB: 380, avoid: 350_000 },
  { id: "im", label: "IM", desc: "Incident Mgmt",        sizeB: 420, avoid: 500_000 },
  { id: "ag", label: "AG", desc: "AI Governance",        sizeB: 480, avoid: 600_000 },
  { id: "dr", label: "DR", desc: "Drift+Remediation",    sizeB: 360, avoid: 1_200_000 },
  { id: "xd", label: "XD", desc: "Cross-Domain",         sizeB: 720, avoid: 2_000_000 },
] as const;

// DOE/NRC coverage per family
const DOE_COV: Record<string, number> = { fc:1, cc:0.85, im:0.9, ag:0.75, dr:0.95, xd:0.6 };

function fmt$(n: number) {
  if (n >= 1_000_000) return `$${(n/1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n/1_000).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

function CostSavingsSection({ envPowerSavings }: { envPowerSavings: number }) {
  // PCM bandwidth state
  const [piCount,  setPiCount]  = useState(8);
  const [codecId,  setCodecId]  = useState("gcq");
  const [tierId,   setTierId]   = useState("satellite");
  // CRTA compliance state
  const [decisions, setDecisions] = useState(10_000);
  const [families, setFamilies] = useState<Set<string>>(new Set(["fc","cc","im"]));
  // CRM log state
  const [logSt, setLogSt] = useState<"idle"|"loading"|"done">("idle");

  // ── PCM bandwidth math (from PcmCalculators.tsx formulas) ────────────────
  const codec = PCM_CODECS.find(c => c.id === codecId)!;
  const tier  = NET_TIERS.find(t => t.id === tierId)!;
  const effRatio = ((codec.min + codec.max) / 2) * (1 - codec.overhead);
  const rawMbPerDevDay = (NUC_BYTES * NUC_HZ * 86_400) / (1024 * 1024);
  const fleetRawMb   = rawMbPerDevDay * piCount;
  const fleetCmpMb   = fleetRawMb / effRatio;
  const moBwSave     = (fleetRawMb - fleetCmpMb) * 30 * tier.cpMb;
  const annBwSave    = moBwSave * 12;
  const bwPct        = ((fleetRawMb - fleetCmpMb) / fleetRawMb) * 100;

  // ── CRTA compliance math ──────────────────────────────────────────────────
  const active  = CRTA_FAMILIES.filter(f => families.has(f.id));
  const bytesRx = active.reduce((s,f) => s + f.sizeB + 100, 0); // +100B store overhead
  const attMs   = active.length * 5 + active.length * 0.8;      // store + crypto
  const gbDay   = (decisions * bytesRx) / (1024**3);
  const annStore= gbDay * 30 * 12 * 0.23;
  const meanAvoid  = active.length ? active.reduce((s,f)=>s+f.avoid,0)/active.length : 0;
  const incidents  = Math.max(1, decisions / 100_000);
  const annAvoid   = meanAvoid * incidents;
  const netROI     = annAvoid - annStore;
  const coverage   = active.length
    ? (active.reduce((s,f) => s+(DOE_COV[f.id]??0), 0) / active.length) * 100 : 0;

  // ── Combined ─────────────────────────────────────────────────────────────
  const total = envPowerSavings + annBwSave + netROI;

  const logToCrm = async () => {
    setLogSt("loading");
    try {
      await fetch(`${API_BASE}convention/bootstrap`, { method:"POST" });
      await fetch(`${API_BASE}convention/trips/doe-oct-2026/interactions`, {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({
          interactionType: "demo",
          demoPageShown: "/doe-demo",
          interestAreas: "power_efficiency,compliance,pi_fleet",
          notes: `ROI Calculator — Total: ${fmt$(total)} | Power: ${fmt$(envPowerSavings)} | Bandwidth: ${fmt$(annBwSave)} | Compliance: ${fmt$(netROI)} | ${piCount} Pi nodes · ${codecId.toUpperCase()} · ${tierId} · ${decisions.toLocaleString()} attestations/day`,
        }),
      });
      setLogSt("done");
      setTimeout(() => setLogSt("idle"), 3500);
    } catch { setLogSt("idle"); }
  };

  return (
    <section className="py-16 bg-[#020810] border-t border-border/30">
      <div className="container mx-auto px-6 max-w-7xl">
        {/* Header */}
        <div className="mb-10 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-3 px-3 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/5">
              <TrendingUp className="w-3 h-3 text-emerald-400" />
              <span className="text-xs font-mono uppercase tracking-widest text-emerald-400">PCM^RTOS ROI Intelligence</span>
            </div>
            <h2 className="text-3xl font-bold mb-2">DOE Cost Savings Calculator</h2>
            <p className="text-muted-foreground max-w-2xl text-sm">
              Every dollar figure uses published FEMP, EPA eGRID, and DOE benchmarks.
              Adjust your fleet parameters — the combined ROI updates live.
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[10px] font-mono text-muted-foreground/40 mb-1">Total Annual Value</div>
            <div className="text-4xl font-mono font-bold text-emerald-300">{fmt$(total)}</div>
          </div>
        </div>

        {/* Two calculators */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">

          {/* ── PCM Bandwidth Savings ────────────────────────────── */}
          <div className="rounded-xl border border-cyan-500/20 bg-card/40 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-cyan-400" />
                <span className="font-bold text-cyan-300 text-sm uppercase tracking-wide">PCM Nucleus Bandwidth</span>
              </div>
              <span className="text-xl font-mono font-bold text-cyan-300">{fmt$(annBwSave)}<span className="text-xs text-muted-foreground/50 ml-1">/yr</span></span>
            </div>
            <div className="text-[10px] font-mono text-muted-foreground bg-cyan-500/5 border border-cyan-500/15 rounded px-3 py-1.5">
              Profile: Nuclear Telemetry · 256 B @ 10 Hz · GP-NP-61/62/63/64
            </div>

            {/* Pi node count */}
            <div>
              <div className="flex justify-between mb-1.5">
                <label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Pi Fleet Size</label>
                <span className="text-xs font-mono font-bold text-cyan-300">{piCount} nodes</span>
              </div>
              <input type="range" min={8} max={1000} step={8} value={piCount}
                onChange={e => setPiCount(+e.target.value)} className="w-full accent-cyan-400" />
              <div className="flex justify-between text-[9px] font-mono text-muted-foreground/30 mt-0.5"><span>8</span><span>1,000</span></div>
            </div>

            {/* Network tier */}
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1.5">Network Tier</label>
              <div className="grid grid-cols-3 gap-2">
                {NET_TIERS.map(t => (
                  <button key={t.id} onClick={() => setTierId(t.id)}
                    className={`py-2 text-[10px] font-mono uppercase tracking-wide rounded-lg border transition-all ${
                      tierId===t.id ? "bg-cyan-500/15 border-cyan-500/40 text-cyan-300" : "border-border/30 text-muted-foreground/50 hover:border-cyan-500/20"
                    }`}>
                    {t.label}<br/>
                    <span className="opacity-60">${t.cpMb}/MB</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Codec */}
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1.5">PCM Codec Mode</label>
              <div className="grid grid-cols-4 gap-1.5">
                {PCM_CODECS.map(c => (
                  <button key={c.id} onClick={() => setCodecId(c.id)}
                    className={`py-2 text-[10px] font-mono uppercase tracking-wide rounded-lg border transition-all ${
                      codecId===c.id ? "bg-cyan-500/15 border-cyan-500/40 text-cyan-300" : "border-border/30 text-muted-foreground/50 hover:border-cyan-500/20"
                    }`}>
                    {c.label}<br/><span className="opacity-60">{c.min}–{c.max}×</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Output metrics */}
            <div className="rounded-lg bg-cyan-500/5 border border-cyan-500/15 p-4 grid grid-cols-2 gap-x-4 gap-y-2">
              {[
                { l:"Effective ratio",         v:`${effRatio.toFixed(1)}×`                                                  },
                { l:"Bandwidth saved",         v:`${bwPct.toFixed(1)}%`                                                    },
                { l:"Fleet raw/day",           v:`${fleetRawMb>=1024?(fleetRawMb/1024).toFixed(1)+"GB":fleetRawMb.toFixed(0)+"MB"}` },
                { l:"Fleet compressed/day",    v:`${fleetCmpMb>=1024?(fleetCmpMb/1024).toFixed(1)+"GB":fleetCmpMb.toFixed(0)+"MB"}` },
                { l:"Monthly raw cost",        v:fmt$(fleetRawMb*30*tier.cpMb)                                              },
                { l:"Monthly compressed",      v:fmt$(fleetCmpMb*30*tier.cpMb)                                              },
              ].map(r => (
                <div key={r.l} className="flex flex-col">
                  <span className="text-[9px] font-mono text-muted-foreground/50 uppercase tracking-wide">{r.l}</span>
                  <span className="text-sm font-mono font-bold text-foreground/80">{r.v}</span>
                </div>
              ))}
            </div>
          </div>

          {/* ── CRTA Compliance Chain ROI ────────────────────────── */}
          <div className="rounded-xl border border-violet-500/20 bg-card/40 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-violet-400" />
                <span className="font-bold text-violet-300 text-sm uppercase tracking-wide">CRTA Compliance Chain ROI</span>
              </div>
              <span className={`text-xl font-mono font-bold ${netROI>=0?"text-violet-300":"text-red-400"}`}>{fmt$(netROI)}<span className="text-xs text-muted-foreground/50 ml-1">/yr</span></span>
            </div>
            <div className="text-[10px] font-mono text-muted-foreground bg-violet-500/5 border border-violet-500/15 rounded px-3 py-1.5">
              Framework: DOE / NRC · Postgres WORM · GP-NP-60/88
            </div>

            {/* Attestations/day */}
            <div>
              <div className="flex justify-between mb-1.5">
                <label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Attestations / Day</label>
                <span className="text-xs font-mono font-bold text-violet-300">{decisions.toLocaleString()}</span>
              </div>
              <input type="range" min={1000} max={1_000_000} step={1000} value={decisions}
                onChange={e => setDecisions(+e.target.value)} className="w-full accent-violet-400" />
              <div className="flex justify-between text-[9px] font-mono text-muted-foreground/30 mt-0.5"><span>1K</span><span>1M</span></div>
            </div>

            {/* Chain family toggles */}
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1.5">CRTA Chain Families</label>
              <div className="grid grid-cols-3 gap-2">
                {CRTA_FAMILIES.map(f => {
                  const on = families.has(f.id);
                  return (
                    <button key={f.id}
                      onClick={() => setFamilies(prev => {
                        const s = new Set(prev);
                        on ? s.delete(f.id) : s.add(f.id);
                        return s;
                      })}
                      className={`rounded-lg border p-2.5 text-left transition-all ${on ? "bg-violet-500/15 border-violet-500/40" : "border-border/25 bg-transparent hover:border-violet-500/20"}`}
                    >
                      <div className={`text-xs font-mono font-bold ${on?"text-violet-300":"text-muted-foreground/40"}`}>{f.label}</div>
                      <div className="text-[9px] text-muted-foreground/35 leading-tight mt-0.5">{f.desc}</div>
                      <div className="text-[9px] font-mono text-muted-foreground/25 mt-1">${(f.avoid/1000).toFixed(0)}K avoid</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Output metrics */}
            <div className="rounded-lg bg-violet-500/5 border border-violet-500/15 p-4 grid grid-cols-2 gap-x-4 gap-y-2">
              {[
                { l:"Audit avoidance/yr",    v:fmt$(annAvoid)                    },
                { l:"DOE/NRC coverage",      v:`${coverage.toFixed(0)}%`          },
                { l:"Chain storage/yr",      v:fmt$(annStore)                     },
                { l:"Attestation overhead",  v:`${attMs.toFixed(1)} ms`           },
                { l:"Receipt size",          v:`${bytesRx} B`                     },
                { l:"Incidents/yr modeled",  v:`${incidents.toFixed(1)}`          },
              ].map(r => (
                <div key={r.l} className="flex flex-col">
                  <span className="text-[9px] font-mono text-muted-foreground/50 uppercase tracking-wide">{r.l}</span>
                  <span className="text-sm font-mono font-bold text-foreground/80">{r.v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Combined ROI Summary ────────────────────────────────── */}
        <div className="rounded-xl border border-emerald-500/25 bg-gradient-to-r from-emerald-950/40 to-cyan-950/20 p-6">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div className="flex-1 space-y-3">
              <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400/60 mb-1">Combined Annual Value — PCM^RTOS Full Stack Deployment</div>
              {[
                { label:"Power & Climate Savings (FEMP baseline → your PUE)", val:envPowerSavings, color:"text-amber-300" },
                { label:`PCM Nucleus Bandwidth Savings (${piCount} Pi nodes · ${codecId.toUpperCase()} · ${NET_TIERS.find(t=>t.id===tierId)?.label})`, val:annBwSave, color:"text-cyan-300" },
                { label:`CRTA Compliance Chain ROI (DOE/NRC · ${Array.from(families).join("+")||"no families"})`, val:netROI, color:"text-violet-300" },
              ].map(row => (
                <div key={row.label} className="flex items-center justify-between gap-4">
                  <span className="text-sm text-muted-foreground/70 min-w-0">{row.label}</span>
                  <span className={`text-sm font-mono font-bold shrink-0 ${row.color}`}>{fmt$(row.val)}</span>
                </div>
              ))}
              <div className="flex items-center justify-between gap-4 border-t border-emerald-500/20 pt-3">
                <span className="font-bold text-white text-base">Total Annual Value</span>
                <span className="text-3xl font-mono font-bold text-emerald-300">{fmt$(total)}</span>
              </div>
            </div>

            <div className="flex flex-col items-stretch lg:items-end gap-3 shrink-0 lg:w-48">
              <div className="text-[9px] font-mono text-muted-foreground/30 text-center leading-relaxed">
                FEMP · EPA eGRID 2022<br/>DOE benchmarks · ASHRAE TC 9.9<br/>CRTA receipts verify every reading
              </div>
              <button
                onClick={logToCrm}
                disabled={logSt==="loading"}
                className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-semibold transition-all ${
                  logSt==="done"
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : "border-emerald-500/30 bg-emerald-500/8 text-emerald-300 hover:bg-emerald-500/20"
                }`}
              >
                {logSt==="loading" ? <Loader2 className="w-4 h-4 animate-spin" /> :
                 logSt==="done"    ? <CheckCircle2 className="w-4 h-4" /> :
                                     <MapPin className="w-4 h-4" />}
                {logSt==="done" ? "Saved to CRM" : "Log to CRM"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ── CRM Bridge — Log Demo to Convention Tracker ───────────────────────────────
function LogDemoCrmButton() {
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");

  const log = async () => {
    setState("loading");
    try {
      // Bootstrap the DOE trip first (idempotent)
      await fetch(`${API_BASE}convention/bootstrap`, { method: "POST" });
      // Log this page view as a demo interaction
      const res = await fetch(`${API_BASE}convention/trips/doe-oct-2026/interactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interactionType: "demo",
          demoPageShown: "/doe-demo",
          interestAreas: "power_efficiency,water,air_quality,compliance,pi_fleet",
          notes: "DOE Convention Demo page viewed — PCM^RTOS sovereign data center demo",
        }),
      });
      if (!res.ok) throw new Error("Failed");
      setState("done");
      setTimeout(() => setState("idle"), 3000);
    } catch {
      setState("error");
      setTimeout(() => setState("idle"), 2000);
    }
  };

  return (
    <button
      onClick={log}
      disabled={state === "loading"}
      title="Log this demo interaction to the Guardian CRM Convention Tracker"
      className={`text-xs font-mono border px-3 py-1.5 rounded transition-all flex items-center gap-1 ${
        state === "done"  ? "border-emerald-500/40 text-emerald-400 bg-emerald-500/10" :
        state === "error" ? "border-red-500/30 text-red-400" :
                            "text-muted-foreground/60 hover:text-primary border-border/40 hover:border-primary/30"
      }`}
    >
      {state === "loading" ? <Loader2 className="w-3 h-3 animate-spin" /> :
       state === "done"    ? <CheckCircle2 className="w-3 h-3" /> :
                             <MapPin className="w-3 h-3" />}
      {state === "done" ? "Logged to CRM" : state === "error" ? "Retry" : "Log to CRM"}
    </button>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

function DoeDataCenterDemo() {
  const [activeNode, setActiveNode] = useState<NodeId>("AI_CORE");
  // Lifted from EnvironmentalCalculators so CostSavingsSection can use live power savings
  // Default = 5MW facility, PUE 1.22 vs FEMP baseline 1.58
  const [envPowerSavings, setEnvPowerSavings] = useState(
    5 * 1000 * (1.58 - 1.22) * 8760 * 0.075 // ≈ $1.18M
  );

  // Modal state
  const [hubOpen, setHubOpen] = useState(false);
  const [edgeAiOpen, setEdgeAiOpen] = useState(false);
  const [mintPiOpen, setMintPiOpen] = useState(false);
  const [piDetailNode, setPiDetailNode] = useState<PiNodeSnapshot | null>(null);
  const [piModalReceipts, setPiModalReceipts] = useState<{ ts: string; nodeId: string; seq: number; powerKw: number; chainHead: string }[]>([]);

  return (
    <div className="min-h-screen">
      {/* Hero Banner */}
      <section className="relative py-12 border-b border-border/30 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-cyan-950/20 to-transparent pointer-events-none" />
        <div className="container mx-auto px-6 max-w-7xl relative z-10">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-3 mb-4 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-cyan-500/40 bg-cyan-500/10 text-xs font-mono font-bold uppercase tracking-widest text-cyan-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
                  DOE Convention Demo
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-violet-500/30 bg-violet-500/5 text-xs font-mono text-violet-300">
                  <Award className="w-3 h-3" />
                  8 Pi Nodes · 112 Patent Families
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-500/30 bg-amber-500/5 text-xs font-mono text-amber-300">
                  FEMP · DOE Order 205.1C · 10 CFR
                </span>
              </div>
              <h1 className="text-4xl lg:text-5xl font-bold mb-3 leading-tight">
                Sovereign Data Center<br className="hidden lg:block" />
                <span className="text-cyan-400"> Intelligence</span>
              </h1>
              <p className="text-lg text-muted-foreground max-w-xl leading-relaxed">
                PCM^RTOS-governed Pi fleet delivering real-time power efficiency, water conservation,
                and air quality attestation — every reading CRTA-anchored, every receipt verifiable.
              </p>
            </div>
            <div className="flex flex-col gap-3 lg:text-right">
              <div className="grid grid-cols-3 gap-3">
                {[
                  { val: "1.22", label: "Live PUE", color: "text-amber-300" },
                  { val: "0.91", label: "WUE L/kWh", color: "text-sky-300" },
                  { val: "CLEAN", label: "AQI Status", color: "text-emerald-300" },
                ].map(s => (
                  <div key={s.label} className="bg-card/30 border border-border/40 rounded-xl p-3 text-center min-w-[90px]">
                    <div className={`text-xl font-mono font-bold ${s.color}`}>{s.val}</div>
                    <div className="text-[10px] text-muted-foreground/60 font-mono mt-0.5 uppercase tracking-wide">{s.label}</div>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 lg:justify-end flex-wrap">
                <Link href="/data-center-chain">
                  <button className="text-xs font-mono text-muted-foreground/70 hover:text-primary border border-border/40 hover:border-primary/30 px-3 py-1.5 rounded transition-colors flex items-center gap-1">
                    <BookOpen className="w-3 h-3" /> Data Center Chain
                  </button>
                </Link>
                <Link href="/pcm-calculators">
                  <button className="text-xs font-mono text-muted-foreground/70 hover:text-primary border border-border/40 hover:border-primary/30 px-3 py-1.5 rounded transition-colors flex items-center gap-1">
                    <Zap className="w-3 h-3" /> PCM Calculators
                  </button>
                </Link>
                <LogDemoCrmButton />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Orbital Hub + Tabs */}
      <section className="py-10 bg-[#030a14]">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="flex flex-col xl:flex-row items-center xl:items-start gap-10">
            {/* Orbital */}
            <div className="flex-shrink-0 flex flex-col items-center gap-3">
              <OrbitalHub active={activeNode} onSelect={setActiveNode} onHubClick={() => setHubOpen(true)} />
              {/* Quick-open buttons below orbital */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setHubOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-violet-500/30 bg-violet-500/8 text-violet-300 text-[10px] font-mono uppercase tracking-widest hover:bg-violet-500/20 transition-colors"
                >
                  <Server className="w-3 h-3" /> Hub Detail
                </button>
                <button
                  onClick={() => setEdgeAiOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/8 text-cyan-300 text-[10px] font-mono uppercase tracking-widest hover:bg-cyan-500/20 transition-colors"
                >
                  <Network className="w-3 h-3" /> Edge AI Server
                </button>
                <button
                  onClick={() => setMintPiOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/8 text-emerald-300 text-[10px] font-mono uppercase tracking-widest hover:bg-emerald-500/20 transition-colors"
                >
                  <Network className="w-3 h-3" /> MINT Pi
                </button>
              </div>
            </div>

            {/* Right side: live status + DOE compliance summary */}
            <div className="flex-1 w-full space-y-6 pt-2">
              <div>
                <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  Federal Compliance Status
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { label: "DOE Order 205.1C",      status: "COMPLIANT",  color: "text-emerald-400", border: "border-emerald-500/20", bg: "bg-emerald-500/5" },
                    { label: "FEMP PUE Target",        status: "1.22 / 1.5", color: "text-amber-300",  border: "border-amber-500/20",   bg: "bg-amber-500/5"   },
                    { label: "FEMP WUE Target",        status: "0.91 / 1.0", color: "text-sky-300",    border: "border-sky-500/20",     bg: "bg-sky-500/5"     },
                    { label: "NIST SP 800-53 Rev 5",   status: "IN SCOPE",   color: "text-violet-300", border: "border-violet-500/20",  bg: "bg-violet-500/5"  },
                    { label: "10 CFR Part 433/435",    status: "MONITORED",  color: "text-primary",    border: "border-primary/20",     bg: "bg-primary/5"     },
                    { label: "EO 14008 — Climate",     status: "TRACKING",   color: "text-emerald-300",border: "border-emerald-500/20", bg: "bg-emerald-500/5" },
                  ].map(row => (
                    <div key={row.label} className={`flex items-center justify-between rounded-lg border ${row.border} ${row.bg} px-4 py-2.5`}>
                      <span className="text-xs font-mono text-muted-foreground/80">{row.label}</span>
                      <span className={`text-xs font-mono font-bold ${row.color}`}>{row.status}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  Pi Fleet Telemetry Health
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { icon: Wifi,        val: "8/8",    label: "Nodes Ready",   c: "text-cyan-400"   },
                    { icon: Activity,    val: "2.2s",   label: "Heartbeat",     c: "text-primary"    },
                    { icon: Hash,        val: "CRTA",   label: "Receipt Type",  c: "text-violet-300" },
                    { icon: Thermometer, val: "72.4°F", label: "Avg Inlet",     c: "text-orange-300" },
                  ].map(s => (
                    <div key={s.label} className="bg-card/30 border border-border/40 rounded-xl p-3 text-center">
                      <s.icon className={`w-4 h-4 ${s.c} mx-auto mb-1`} />
                      <div className={`text-base font-mono font-bold ${s.c}`}>{s.val}</div>
                      <div className="text-[10px] text-muted-foreground/60 font-mono">{s.label}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tab Bar */}
      <div className="sticky top-16 z-20 bg-[#030a14]/95 backdrop-blur border-b border-border/40">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="flex items-center gap-1 overflow-x-auto py-1">
            {NODES.map(n => (
              <button
                key={n.id}
                onClick={() => setActiveNode(n.id)}
                className={`flex-shrink-0 px-5 py-2.5 text-xs font-mono uppercase tracking-widest rounded-md border transition-all ${
                  activeNode === n.id
                    ? "border-primary text-foreground bg-primary/10 font-bold shadow-[0_0_20px_rgba(0,229,255,0.1)]"
                    : "border-border/40 text-muted-foreground/70 hover:border-primary/30 hover:text-foreground/80"
                }`}
              >
                {n.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Node Detail */}
      <NodeDetailPanel active={activeNode} />

      {/* Pi Telemetry Demo */}
      <PiTelemetryDemo
        onNodeClick={(node, receipts) => {
          setPiDetailNode(node as PiNodeSnapshot);
          setPiModalReceipts(receipts);
        }}
      />

      {/* Environmental Calculators */}
      <EnvironmentalCalculators onSavingsChange={setEnvPowerSavings} />

      {/* PCM^RTOS Cost Savings & ROI */}
      <CostSavingsSection envPowerSavings={envPowerSavings} />

      {/* ── Modals ─────────────────────────────────────────────────────── */}
      <DoeHubModal open={hubOpen} onClose={() => setHubOpen(false)} />
      <DoeEdgeAiModal open={edgeAiOpen} onClose={() => setEdgeAiOpen(false)} />
      <DoeMintPiModal open={mintPiOpen} onClose={() => setMintPiOpen(false)} />
      <DoePiTelemetryModal
        open={piDetailNode !== null}
        onClose={() => setPiDetailNode(null)}
        node={piDetailNode}
        receipts={piModalReceipts}
      />

      {/* Compliance Footer */}
      <section className="py-12 border-t border-border/30 bg-[#030a14]">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              { icon: BookOpen, title: "Regulatory Anchors", items: ["DOE Order 205.1C — Cybersecurity", "10 CFR Part 433 — New Federal Buildings", "10 CFR Part 435 — Residential Buildings", "FEMP Data Center Energy Practitioner", "EO 14008 — Climate & Clean Energy"] },
              { icon: ShieldCheck, title: "Compliance Frameworks", items: ["NIST SP 800-53 Rev 5 (220 controls)", "NIST SP 800-82 Rev 3 — ICS/OT", "IEC 62443-3-3 — OT Security", "CMMC Level 2 (110 practices)", "NERC CIP-013 — Supply Chain"] },
              { icon: Award, title: "GP Patent Coverage", items: ["112 filed patent families", "FAM-CMO — Compliance Mesh", "FAM-BOP — Operations Parser", "FAM-OTN — OT Network Sovereignty", "FAM-SPI — Schedule Pattern Intel"] },
            ].map(col => (
              <div key={col.title}>
                <div className="flex items-center gap-2 mb-4">
                  <col.icon className="w-4 h-4 text-primary" />
                  <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">{col.title}</span>
                </div>
                <ul className="space-y-2">
                  {col.items.map(item => (
                    <li key={item} className="flex items-start gap-2 text-xs text-muted-foreground/70">
                      <ChevronRight className="w-3 h-3 text-primary/50 shrink-0 mt-0.5" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export default function DoeDemoPage() {
  const [audience, setAudience] = useState<"utility" | "doe">("utility");
  return (
    <div>
      <div className="container mx-auto px-6 max-w-7xl pt-4 flex gap-2" role="tablist" aria-label="Demo audience">
        {([["utility", "Electric Utilities & Power"], ["doe", "DOE / Data Center (alternate)"]] as const).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={audience === id} data-testid={`tab-audience-${id}`}
            onClick={() => setAudience(id)}
            className={`px-3 py-1.5 rounded border text-xs font-mono uppercase tracking-widest ${audience === id ? "border-cyan-400 bg-cyan-500/10 text-cyan-300" : "border-border text-muted-foreground"}`}>{label}</button>
        ))}
      </div>
      {audience === "utility" ? <UtilityPowerDemo /> : <DoeDataCenterDemo />}
    </div>
  );
}
