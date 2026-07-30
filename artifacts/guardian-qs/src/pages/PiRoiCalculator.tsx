import { useState, useMemo } from "react";
import {
  Cpu, Zap, DollarSign, TrendingDown, Server, Activity,
  BarChart3, CheckCircle, AlertTriangle, Info, Download,
  BookmarkPlus, GitCompare, X
} from "lucide-react";
import { openPrintReport } from "../lib/print-report";

// ── Types ─────────────────────────────────────────────────────────────────────
interface Config {
  name: string;
  color: string;
  accent: string;
  icon: React.ReactNode;
  desc: string;
}

interface CalcResult {
  hardwareCost: number;
  monthlyPower: number;
  monthlyBandwidth: number;
  monthlyOps: number;
  monthlyTotal: number;
  year1TCO: number;
  year3TCO: number;
  year5TCO: number;
  powerKwh: number;
  co2KgPerMonth: number;
  nodeCount: number;
  compressedGB: number;
  rawGB: number;
}

interface SavedScenario {
  label: string;
  // inputs
  clusters: number;
  dataRateMbps: number;
  electricRate: number;
  bwCostPerGB: number;
  opsRate: number;
  piModelLabel: string;
  siModelLabel: string;
  rawGB: number;
  // results (best TCO config only — Pi, Silicon, Hybrid)
  rA: CalcResult;
  rB: CalcResult;
  rC: CalcResult;
  bestTCO: number;
  beBvsA: string | null;
  beCvsA: string | null;
  effA: string;
  effB: string;
  effC: string;
}

// ── Constants ─────────────────────────────────────────────────────────────────
const COMPRESSION_RATIO = 0.82; // 82% effective reduction (Nucleus + AI Governor measured)
const CO2_PER_KWH       = 0.386; // kg CO2 per kWh (US average grid)

const PI_MODELS = [
  { id: "pi4",  label: "Raspberry Pi 4 (4GB)",  cost: 55,  watts: 5.0, clusters: 1,  manage: 0.5 },
  { id: "pi5",  label: "Raspberry Pi 5 (8GB)",  cost: 80,  watts: 6.0, clusters: 1,  manage: 0.5 },
];

const SI_MODELS = [
  { id: "m2mini",   label: "Mac Mini M2",         cost: 799,  watts: 15, clusters: 12, manage: 0.08 },
  { id: "m4mini",   label: "Mac Mini M4",         cost: 799,  watts: 12, clusters: 14, manage: 0.08 },
  { id: "m4pro",    label: "Mac Mini M4 Pro",     cost: 1299, watts: 18, clusters: 20, manage: 0.08 },
  { id: "armserv",  label: "ARM Edge Server",     cost: 2500, watts: 45, clusters: 40, manage: 0.10 },
];

function calcPiCluster(
  clusters: number, piModel: typeof PI_MODELS[0],
  electricRate: number, bwCostPerGB: number,
  opsRate: number, rawGB: number
): CalcResult {
  const nodeCount    = Math.ceil(clusters / piModel.clusters);
  const powerKwh     = nodeCount * piModel.watts * 24 * 30 / 1000;
  const monthlyPower = powerKwh * electricRate;
  const monthlyBandwidth = rawGB * bwCostPerGB; // no compression
  const monthlyOps   = nodeCount * piModel.manage * opsRate;
  const monthlyTotal = monthlyPower + monthlyBandwidth + monthlyOps;
  const hw           = nodeCount * piModel.cost;
  return {
    hardwareCost: hw,
    monthlyPower, monthlyBandwidth, monthlyOps, monthlyTotal,
    year1TCO: hw + monthlyTotal * 12,
    year3TCO: hw + monthlyTotal * 36,
    year5TCO: hw + monthlyTotal * 60,
    powerKwh,
    co2KgPerMonth: powerKwh * CO2_PER_KWH,
    nodeCount,
    compressedGB: rawGB,
    rawGB,
  };
}

function calcSilicon(
  clusters: number, siModel: typeof SI_MODELS[0],
  electricRate: number, bwCostPerGB: number,
  opsRate: number, rawGB: number
): CalcResult {
  const nodeCount    = Math.ceil(clusters / siModel.clusters);
  const powerKwh     = nodeCount * siModel.watts * 24 * 30 / 1000;
  const monthlyPower = powerKwh * electricRate;
  const compGB       = rawGB * (1 - COMPRESSION_RATIO);
  const monthlyBandwidth = compGB * bwCostPerGB;
  const monthlyOps   = nodeCount * siModel.manage * opsRate;
  const monthlyTotal = monthlyPower + monthlyBandwidth + monthlyOps;
  const hw           = nodeCount * siModel.cost;
  return {
    hardwareCost: hw,
    monthlyPower, monthlyBandwidth, monthlyOps, monthlyTotal,
    year1TCO: hw + monthlyTotal * 12,
    year3TCO: hw + monthlyTotal * 36,
    year5TCO: hw + monthlyTotal * 60,
    powerKwh,
    co2KgPerMonth: powerKwh * CO2_PER_KWH,
    nodeCount,
    compressedGB: compGB,
    rawGB,
  };
}

function calcHybrid(
  clusters: number, piModel: typeof PI_MODELS[0], siModel: typeof SI_MODELS[0],
  electricRate: number, bwCostPerGB: number,
  opsRate: number, rawGB: number
): CalcResult {
  const piCount      = clusters; // one Pi per field cluster
  const siCount      = 1;       // one silicon edge governance hub
  const powerKwh     = (piCount * piModel.watts + siCount * siModel.watts) * 24 * 30 / 1000;
  const monthlyPower = powerKwh * electricRate;
  // Pi nodes compress at the field before sending — full compression benefit
  const compGB       = rawGB * (1 - COMPRESSION_RATIO);
  const monthlyBandwidth = compGB * bwCostPerGB;
  // Less Pi management because silicon handles governance+AI
  const monthlyOps   = (siCount * siModel.manage + piCount * 0.20) * opsRate;
  const monthlyTotal = monthlyPower + monthlyBandwidth + monthlyOps;
  const hw           = piCount * piModel.cost + siCount * siModel.cost;
  return {
    hardwareCost: hw,
    monthlyPower, monthlyBandwidth, monthlyOps, monthlyTotal,
    year1TCO: hw + monthlyTotal * 12,
    year3TCO: hw + monthlyTotal * 36,
    year5TCO: hw + monthlyTotal * 60,
    powerKwh,
    co2KgPerMonth: powerKwh * CO2_PER_KWH,
    nodeCount: piCount + siCount,
    compressedGB: compGB,
    rawGB,
  };
}

function fmt$(n: number) { return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 0 }); }
function fmtKwh(n: number) { return n.toLocaleString("en-US", { maximumFractionDigits: 1 }) + " kWh"; }
function fmtGB(n: number)  { return n.toLocaleString("en-US", { maximumFractionDigits: 1 }) + " GB"; }

function breakEven(a: CalcResult, b: CalcResult): string | null {
  const hwDelta  = b.hardwareCost - a.hardwareCost;
  const mSavings = a.monthlyTotal - b.monthlyTotal;
  if (mSavings <= 0) return null;
  const months = hwDelta / mSavings;
  if (months < 0) return "Immediate";
  if (months > 120) return ">10 years";
  if (months <= 12) return `${Math.ceil(months)} months`;
  return `${(months / 12).toFixed(1)} years`;
}

// ── Bar visual ────────────────────────────────────────────────────────────────
function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="w-full bg-white/10 rounded-full h-2 mt-1">
      <div
        className={`h-2 rounded-full ${color} transition-all duration-500`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

// ── Result card ───────────────────────────────────────────────────────────────
function ResultCard({
  cfg, res, baseline, isBest,
}: {
  cfg: Config; res: CalcResult; baseline: CalcResult; isBest: boolean;
}) {
  const savingsVsBaseline = baseline.year3TCO - res.year3TCO;
  const pctSaving = baseline.year3TCO > 0 ? (savingsVsBaseline / baseline.year3TCO) * 100 : 0;

  return (
    <div className={`relative rounded-2xl border p-5 flex flex-col gap-4 transition-all
      ${isBest
        ? "border-emerald-500/60 bg-emerald-950/30 shadow-lg shadow-emerald-900/20"
        : "border-white/10 bg-white/5"}`}>

      {isBest && (
        <div className="absolute -top-3 left-4 flex items-center gap-1.5 bg-emerald-500 text-black text-xs font-bold px-3 py-0.5 rounded-full">
          <CheckCircle className="w-3 h-3" /> BEST VALUE
        </div>
      )}

      <div className="flex items-start justify-between gap-2">
        <div>
          <div className={`flex items-center gap-2 font-bold text-base ${cfg.accent}`}>
            {cfg.icon}
            {cfg.name}
          </div>
          <p className="text-xs text-white/50 mt-0.5">{cfg.desc}</p>
        </div>
        <div className="text-right shrink-0">
          <div className="text-2xl font-bold text-white">{fmt$(res.year3TCO)}</div>
          <div className="text-xs text-white/50">3-year TCO</div>
        </div>
      </div>

      {/* Savings badge */}
      {savingsVsBaseline > 0 && (
        <div className="flex items-center gap-2 bg-emerald-900/40 border border-emerald-600/30 rounded-lg px-3 py-2">
          <TrendingDown className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-sm text-emerald-300 font-medium">
            Saves {fmt$(savingsVsBaseline)} over 3 years
            <span className="text-emerald-500 ml-1">({pctSaving.toFixed(0)}% less than Pi-only)</span>
          </span>
        </div>
      )}

      {/* Per-line metrics */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div>
          <div className="text-white/50 text-xs mb-0.5">Hardware (upfront)</div>
          <div className="font-semibold text-white">{fmt$(res.hardwareCost)}</div>
        </div>
        <div>
          <div className="text-white/50 text-xs mb-0.5">Nodes</div>
          <div className="font-semibold text-white">{res.nodeCount}</div>
        </div>

        <div>
          <div className="text-white/50 text-xs mb-0.5">Monthly power</div>
          <div className="font-semibold text-amber-300">{fmt$(res.monthlyPower)}</div>
          <Bar value={res.monthlyPower} max={baseline.monthlyPower * 1.5} color="bg-amber-400" />
        </div>
        <div>
          <div className="text-white/50 text-xs mb-0.5">Power draw</div>
          <div className="font-semibold text-white">{fmtKwh(res.powerKwh)}/mo</div>
        </div>

        <div>
          <div className="text-white/50 text-xs mb-0.5">Monthly bandwidth</div>
          <div className="font-semibold text-sky-300">{fmt$(res.monthlyBandwidth)}</div>
          <Bar value={res.monthlyBandwidth} max={baseline.monthlyBandwidth * 1.2} color="bg-sky-400" />
        </div>
        <div>
          <div className="text-white/50 text-xs mb-0.5">Data on wire</div>
          <div className="font-semibold text-white">{fmtGB(res.compressedGB)}/mo</div>
        </div>

        <div>
          <div className="text-white/50 text-xs mb-0.5">Monthly ops labor</div>
          <div className="font-semibold text-purple-300">{fmt$(res.monthlyOps)}</div>
        </div>
        <div>
          <div className="text-white/50 text-xs mb-0.5">CO₂ avoided*</div>
          <div className={`font-semibold ${res.co2KgPerMonth < baseline.co2KgPerMonth ? "text-emerald-400" : "text-white"}`}>
            {res.co2KgPerMonth < baseline.co2KgPerMonth
              ? `${((baseline.co2KgPerMonth - res.co2KgPerMonth)).toFixed(1)} kg/mo`
              : `${res.co2KgPerMonth.toFixed(1)} kg/mo`}
          </div>
        </div>

        <div>
          <div className="text-white/50 text-xs mb-0.5">Monthly total</div>
          <div className="font-bold text-white text-base">{fmt$(res.monthlyTotal)}/mo</div>
          <Bar value={res.monthlyTotal} max={baseline.monthlyTotal * 1.2} color="bg-white/60" />
        </div>
        <div>
          <div className="text-white/50 text-xs mb-0.5">5-year TCO</div>
          <div className="font-semibold text-white">{fmt$(res.year5TCO)}</div>
        </div>
      </div>
    </div>
  );
}

// ── Slider input ──────────────────────────────────────────────────────────────
function SliderInput({
  label, value, min, max, step, onChange, format, hint,
}: {
  label: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void; format: (v: number) => string; hint?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between items-baseline">
        <label className="text-xs text-white/70 font-medium">{label}</label>
        <span className="text-sm font-bold text-white">{format(value)}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="w-full accent-emerald-400 h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer"
      />
      {hint && <p className="text-[10px] text-white/35">{hint}</p>}
    </div>
  );
}

// ── Break-even row ────────────────────────────────────────────────────────────
function BreakEvenBadge({ label, months }: { label: string; months: string | null }) {
  if (!months) return (
    <div className="flex items-center gap-2 bg-red-950/40 border border-red-800/30 rounded-lg px-3 py-2">
      <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
      <span className="text-xs text-red-300">{label}: never (Pi stays cheaper with these settings)</span>
    </div>
  );
  const fast = months === "Immediate" || months.includes("month");
  return (
    <div className={`flex items-center gap-2 rounded-lg px-3 py-2 border
      ${fast ? "bg-emerald-950/40 border-emerald-600/30" : "bg-sky-950/40 border-sky-600/30"}`}>
      <CheckCircle className={`w-4 h-4 shrink-0 ${fast ? "text-emerald-400" : "text-sky-400"}`} />
      <span className={`text-xs font-medium ${fast ? "text-emerald-300" : "text-sky-300"}`}>
        {label} breaks even in <strong>{months}</strong>
      </span>
    </div>
  );
}

// ── Scenario comparison helpers ───────────────────────────────────────────────
function scenarioBestResult(s: SavedScenario): { name: string; r: CalcResult } {
  const opts = [
    { name: "Pi Cluster Only",          r: s.rA },
    { name: "Silicon Edge Only",         r: s.rB },
    { name: "Hybrid (Silicon Hub + Pi)", r: s.rC },
  ];
  return opts.reduce((best, cur) => cur.r.year3TCO < best.r.year3TCO ? cur : best);
}

function ScenarioComparePanel({
  scA, scB, onClearA, onClearB,
}: {
  scA: SavedScenario; scB: SavedScenario;
  onClearA: () => void; onClearB: () => void;
}) {
  const bestA = scenarioBestResult(scA);
  const bestB = scenarioBestResult(scB);

  const rows: { label: string; keyA: (s: SavedScenario) => string; keyB?: (s: SavedScenario) => string }[] = [
    { label: "Clusters", keyA: s => `${s.clusters}` },
    { label: "Data rate / cluster", keyA: s => `${s.dataRateMbps.toFixed(1)} Mbps` },
    { label: "Electricity rate", keyA: s => `$${s.electricRate.toFixed(2)}/kWh` },
    { label: "Bandwidth cost", keyA: s => `$${s.bwCostPerGB.toFixed(2)}/GB` },
    { label: "Ops labor rate", keyA: s => `$${s.opsRate}/hr` },
    { label: "Pi model", keyA: s => s.piModelLabel },
    { label: "Silicon model", keyA: s => s.siModelLabel },
    { label: "Raw monthly data", keyA: s => fmtGB(s.rawGB) },
  ];

  const metricRows: { label: string; fn: (s: SavedScenario) => { val: string; color?: string }; highlight?: boolean }[] = [
    {
      label: "Best config",
      fn: s => ({ val: scenarioBestResult(s).name, color: "text-emerald-300" }),
      highlight: true,
    },
    {
      label: "3-yr TCO (best config)",
      fn: s => {
        const b = scenarioBestResult(s);
        return { val: fmt$(b.r.year3TCO), color: "text-white font-bold" };
      },
      highlight: true,
    },
    { label: "Pi Cluster — 3yr TCO",     fn: s => ({ val: fmt$(s.rA.year3TCO) }) },
    { label: "Silicon Edge — 3yr TCO",   fn: s => ({ val: fmt$(s.rB.year3TCO) }) },
    { label: "Hybrid — 3yr TCO",         fn: s => ({ val: fmt$(s.rC.year3TCO) }) },
    { label: "Break-even: Silicon vs Pi", fn: s => ({ val: s.beBvsA ?? "Never" }) },
    { label: "Break-even: Hybrid vs Pi", fn: s => ({ val: s.beCvsA ?? "Never" }) },
    { label: "Pi efficiency (GB/kWh)",   fn: s => ({ val: `${s.effA} GB/kWh` }) },
    { label: "Silicon efficiency",        fn: s => ({ val: `${s.effB} GB/kWh` }) },
    { label: "Hybrid efficiency",         fn: s => ({ val: `${s.effC} GB/kWh` }) },
    { label: "Monthly total (best)",      fn: s => ({ val: fmt$(scenarioBestResult(s).r.monthlyTotal) + "/mo" }) },
  ];

  const tco3A = bestA.r.year3TCO;
  const tco3B = bestB.r.year3TCO;
  const cheaper = tco3A < tco3B ? "A" : tco3B < tco3A ? "B" : null;
  const diff = Math.abs(tco3A - tco3B);

  return (
    <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-950/60 to-purple-950/60 border-b border-white/10 p-5">
        <div className="flex items-center gap-2 mb-4">
          <GitCompare className="w-5 h-5 text-indigo-300" />
          <h2 className="text-sm font-bold text-white uppercase tracking-widest">Scenario Comparison</h2>
        </div>

        {/* Scenario name headers */}
        <div className="grid grid-cols-[1fr_1fr_1fr] gap-3">
          <div /> {/* label column spacer */}
          {[
            { sc: scA, label: "Scenario A", color: "bg-indigo-600/30 border-indigo-500/40 text-indigo-200", onClear: onClearA },
            { sc: scB, label: "Scenario B", color: "bg-purple-600/30 border-purple-500/40 text-purple-200", onClear: onClearB },
          ].map(({ sc, label, color, onClear }) => (
            <div key={label} className={`rounded-xl border px-4 py-3 ${color}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-widest">{label}</span>
                <button
                  onClick={onClear}
                  className="text-white/30 hover:text-white/70 transition-colors"
                  title={`Clear ${label}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-xs text-white/50 mt-1">{sc.clusters} clusters · ${sc.electricRate.toFixed(2)}/kWh</div>
            </div>
          ))}
        </div>
      </div>

      {/* Summary winner banner */}
      {cheaper && (
        <div className={`px-5 py-3 border-b border-white/10 flex items-center gap-3
          ${cheaper === "A" ? "bg-indigo-950/40" : "bg-purple-950/40"}`}>
          <TrendingDown className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-sm text-emerald-300 font-medium">
            Scenario {cheaper} saves <strong>{fmt$(diff)}</strong> over 3 years on the best config
            <span className="text-emerald-500 ml-1">
              ({cheaper === "A" ? scA.label : scB.label})
            </span>
          </span>
        </div>
      )}
      {!cheaper && (
        <div className="px-5 py-3 border-b border-white/10 bg-white/5">
          <span className="text-sm text-white/50">Both scenarios have identical 3-yr TCO on the best config.</span>
        </div>
      )}

      {/* Inputs section */}
      <div className="p-5 space-y-1">
        <h3 className="text-xs font-bold text-white/40 uppercase tracking-widest mb-3">Input Parameters</h3>
        {rows.map(({ label, keyA }) => {
          const vA = keyA(scA);
          const vB = keyA(scB);
          const differs = vA !== vB;
          return (
            <div key={label} className={`grid grid-cols-[1fr_1fr_1fr] gap-3 py-1.5 rounded-lg px-2
              ${differs ? "bg-amber-950/20 border border-amber-700/20" : ""}`}>
              <div className="text-xs text-white/40">{label}</div>
              <div className={`text-xs font-semibold ${differs ? "text-indigo-200" : "text-white/70"}`}>{vA}</div>
              <div className={`text-xs font-semibold ${differs ? "text-purple-200" : "text-white/70"}`}>{vB}</div>
            </div>
          );
        })}
      </div>

      {/* Metrics section */}
      <div className="border-t border-white/10 p-5 space-y-1">
        <h3 className="text-xs font-bold text-white/40 uppercase tracking-widest mb-3">Results</h3>
        {metricRows.map(({ label, fn, highlight }) => {
          const rA = fn(scA);
          const rB = fn(scB);
          return (
            <div key={label} className={`grid grid-cols-[1fr_1fr_1fr] gap-3 py-2 rounded-lg px-2
              ${highlight ? "bg-white/5 border border-white/10" : ""}`}>
              <div className={`text-xs ${highlight ? "text-white/60 font-semibold" : "text-white/40"}`}>{label}</div>
              <div className={`text-xs font-semibold ${rA.color ?? "text-white/70"}`}>{rA.val}</div>
              <div className={`text-xs font-semibold ${rB.color ?? "text-white/70"}`}>{rB.val}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Scenario HTML for PDF ─────────────────────────────────────────────────────
function scenarioHtml(s: SavedScenario, label: string): string {
  const best = scenarioBestResult(s);
  const configRows = (
    [
      { name: "Pi Cluster Only",           r: s.rA, be: null,      eff: s.effA },
      { name: "Silicon Edge Only",          r: s.rB, be: s.beBvsA ?? "never", eff: s.effB },
      { name: "Hybrid (Silicon Hub + Pi)",  r: s.rC, be: s.beCvsA ?? "never", eff: s.effC },
    ] as const
  ).map(({ name, r, be, eff }) => {
    const isBest = r.year3TCO === s.bestTCO;
    return `
      <tr style="${isBest ? "background:#e6f9ef" : ""}">
        <td><strong>${name}</strong>${isBest ? ' <span style="color:#0a7a3d;font-size:9px">[BEST VALUE]</span>' : ""}</td>
        <td>${fmt$(r.hardwareCost)}</td>
        <td>${r.nodeCount}</td>
        <td>${fmt$(r.monthlyPower)}</td>
        <td>${fmt$(r.monthlyBandwidth)}</td>
        <td>${fmt$(r.monthlyOps)}</td>
        <td><strong>${fmt$(r.monthlyTotal)}</strong></td>
        <td>${fmt$(r.year1TCO)}</td>
        <td><strong>${fmt$(r.year3TCO)}</strong></td>
        <td>${fmt$(r.year5TCO)}</td>
        <td>${be !== null ? be : "—"}</td>
        <td>${eff} GB/kWh</td>
      </tr>`;
  }).join("");

  return `
    <h2>${label}: ${s.label}</h2>
    <div class="grid">
      <div class="stat"><div class="label">Sensor Clusters</div><div class="value">${s.clusters}</div></div>
      <div class="stat"><div class="label">Data Rate / Cluster</div><div class="value">${s.dataRateMbps.toFixed(1)} Mbps</div></div>
      <div class="stat"><div class="label">Raw Monthly Data</div><div class="value">${fmtGB(s.rawGB)}</div></div>
      <div class="stat"><div class="label">Electricity Rate</div><div class="value">$${s.electricRate.toFixed(2)}/kWh</div></div>
      <div class="stat"><div class="label">Bandwidth Cost</div><div class="value">$${s.bwCostPerGB.toFixed(2)}/GB</div></div>
      <div class="stat"><div class="label">Ops Labor Rate</div><div class="value">$${s.opsRate}/hr</div></div>
      <div class="stat"><div class="label">Pi Model</div><div class="value">${s.piModelLabel}</div></div>
      <div class="stat"><div class="label">Silicon Model</div><div class="value">${s.siModelLabel}</div></div>
      <div class="stat"><div class="label">Best Config</div><div class="value pass">${best.name}</div></div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Configuration</th><th>Hardware</th><th>Nodes</th>
          <th>Monthly Power</th><th>Monthly BW</th><th>Monthly Ops</th><th>Monthly Total</th>
          <th>1-yr TCO</th><th>3-yr TCO</th><th>5-yr TCO</th><th>Break-Even vs Pi</th><th>Efficiency</th>
        </tr>
      </thead>
      <tbody>${configRows}</tbody>
    </table>`;
}

// ── Main component ─────────────────────────────────────────────────────────────
export default function PiRoiCalculator() {
  const [clusters,      setClusters]      = useState(10);
  const [dataRateMbps,  setDataRateMbps]  = useState(1.0);
  const [electricRate,  setElectricRate]  = useState(0.12);
  const [bwCostPerGB,   setBwCostPerGB]   = useState(0.05);
  const [opsRate,       setOpsRate]       = useState(75);
  const [piModelIdx,    setPiModelIdx]    = useState(0);
  const [siModelIdx,    setSiModelIdx]    = useState(0);

  const [savedScenarios, setSavedScenarios] = useState<[SavedScenario | null, SavedScenario | null]>([null, null]);

  const piModel = PI_MODELS[piModelIdx];
  const siModel = SI_MODELS[siModelIdx];

  // Raw data volume: Mbps → GB/month
  const rawGB = useMemo(() =>
    clusters * dataRateMbps * 3600 * 24 * 30 / 8 / 1024,
    [clusters, dataRateMbps]
  );

  const rA = useMemo(() => calcPiCluster(clusters, piModel, electricRate, bwCostPerGB, opsRate, rawGB),
    [clusters, piModel, electricRate, bwCostPerGB, opsRate, rawGB]);
  const rB = useMemo(() => calcSilicon(clusters, siModel, electricRate, bwCostPerGB, opsRate, rawGB),
    [clusters, siModel, electricRate, bwCostPerGB, opsRate, rawGB]);
  const rC = useMemo(() => calcHybrid(clusters, piModel, siModel, electricRate, bwCostPerGB, opsRate, rawGB),
    [clusters, piModel, siModel, electricRate, bwCostPerGB, opsRate, rawGB]);

  const bestTCO  = Math.min(rA.year3TCO, rB.year3TCO, rC.year3TCO);
  const beBvsA   = breakEven(rA, rB);
  const beCvsA   = breakEven(rA, rC);

  const effA = rA.powerKwh > 0 ? (rawGB / rA.powerKwh).toFixed(1) : "—";
  const effB = rB.powerKwh > 0 ? (rA.rawGB / rB.powerKwh).toFixed(1) : "—";
  const effC = rC.powerKwh > 0 ? (rA.rawGB / rC.powerKwh).toFixed(1) : "—";

  function buildCurrentScenario(label: string): SavedScenario {
    return {
      label,
      clusters, dataRateMbps, electricRate, bwCostPerGB, opsRate,
      piModelLabel: piModel.label,
      siModelLabel: siModel.label,
      rawGB,
      rA, rB, rC,
      bestTCO,
      beBvsA,
      beCvsA,
      effA,
      effB,
      effC,
    };
  }

  function saveScenario(slot: 0 | 1) {
    const label = slot === 0
      ? `${clusters} clusters · $${electricRate.toFixed(2)}/kWh`
      : `${clusters} clusters · $${electricRate.toFixed(2)}/kWh`;
    setSavedScenarios(prev => {
      const next: [SavedScenario | null, SavedScenario | null] = [...prev] as [SavedScenario | null, SavedScenario | null];
      next[slot] = buildCurrentScenario(label);
      return next;
    });
  }

  function clearScenario(slot: 0 | 1) {
    setSavedScenarios(prev => {
      const next: [SavedScenario | null, SavedScenario | null] = [...prev] as [SavedScenario | null, SavedScenario | null];
      next[slot] = null;
      return next;
    });
  }

  const [scA, scB] = savedScenarios;
  const bothSaved = scA !== null && scB !== null;

  const configs: Config[] = [
    {
      name: "Pi Cluster Only",
      color: "border-blue-500/40",
      accent: "text-blue-300",
      icon: <Cpu className="w-4 h-4" />,
      desc: `${rA.nodeCount} × ${piModel.label} — raw throughput, no governance compression`,
    },
    {
      name: "Silicon Edge Only",
      color: "border-violet-500/40",
      accent: "text-violet-300",
      icon: <Server className="w-4 h-4" />,
      desc: `${rB.nodeCount} × ${siModel.label} — ${Math.round(COMPRESSION_RATIO * 100)}% compression, full AI Governor`,
    },
    {
      name: "Hybrid (Silicon Hub + Pi Field)",
      color: "border-emerald-500/40",
      accent: "text-emerald-300",
      icon: <Activity className="w-4 h-4" />,
      desc: `1 × ${siModel.label} + ${clusters} × ${piModel.label} — Pi collects, Silicon governs`,
    },
  ];

  const results = [rA, rB, rC];

  function handleDownloadPdf() {
    const beB = beBvsA ?? "never";
    const beC = beCvsA ?? "never";

    const configRows = (
      [
        { label: "Pi Cluster Only",           r: rA, be: null,  eff: effA },
        { label: "Silicon Edge Only",          r: rB, be: beB,   eff: effB },
        { label: "Hybrid (Silicon Hub + Pi)",  r: rC, be: beC,   eff: effC },
      ] as const
    ).map(({ label, r, be, eff }) => {
      const isBest = r.year3TCO === bestTCO;
      return `
        <tr style="${isBest ? "background:#e6f9ef" : ""}">
          <td><strong>${label}</strong>${isBest ? ' <span style="color:#0a7a3d;font-size:9px">[BEST VALUE]</span>' : ""}</td>
          <td>${fmt$(r.hardwareCost)}</td>
          <td>${r.nodeCount}</td>
          <td>${fmt$(r.monthlyPower)}</td>
          <td>${fmt$(r.monthlyBandwidth)}</td>
          <td>${fmt$(r.monthlyOps)}</td>
          <td><strong>${fmt$(r.monthlyTotal)}</strong></td>
          <td>${fmt$(r.year1TCO)}</td>
          <td><strong>${fmt$(r.year3TCO)}</strong></td>
          <td>${fmt$(r.year5TCO)}</td>
          <td>${be !== null ? be : "—"}</td>
          <td>${eff} GB/kWh</td>
        </tr>`;
    }).join("");

    // Current scenario section
    const currentSection = `
      <h2>Input Parameters</h2>
      <div class="grid">
        <div class="stat"><div class="label">Sensor Clusters</div><div class="value">${clusters}</div></div>
        <div class="stat"><div class="label">Data Rate / Cluster</div><div class="value">${dataRateMbps.toFixed(1)} Mbps</div></div>
        <div class="stat"><div class="label">Raw Monthly Data</div><div class="value">${fmtGB(rawGB)}</div></div>
        <div class="stat"><div class="label">Electricity Rate</div><div class="value">$${electricRate.toFixed(2)}/kWh</div></div>
        <div class="stat"><div class="label">Bandwidth Cost</div><div class="value">$${bwCostPerGB.toFixed(2)}/GB</div></div>
        <div class="stat"><div class="label">Ops Labor Rate</div><div class="value">$${opsRate}/hr</div></div>
        <div class="stat"><div class="label">Pi Model</div><div class="value">${piModel.label}</div></div>
        <div class="stat"><div class="label">Silicon Model</div><div class="value">${siModel.label}</div></div>
        <div class="stat"><div class="label">Compression (fixed)</div><div class="value">${Math.round(COMPRESSION_RATIO * 100)}%</div></div>
      </div>

      <h2>3-Configuration Cost Comparison</h2>
      <table>
        <thead>
          <tr>
            <th>Configuration</th>
            <th>Hardware (upfront)</th>
            <th>Nodes</th>
            <th>Monthly Power</th>
            <th>Monthly BW</th>
            <th>Monthly Ops</th>
            <th>Monthly Total</th>
            <th>1-yr TCO</th>
            <th>3-yr TCO</th>
            <th>5-yr TCO</th>
            <th>Break-Even vs Pi</th>
            <th>Efficiency</th>
          </tr>
        </thead>
        <tbody>${configRows}</tbody>
      </table>

      <h2>Break-Even vs Pi-Only Baseline</h2>
      <table>
        <thead><tr><th>Configuration</th><th>Break-Even</th><th>Status</th></tr></thead>
        <tbody>
          <tr>
            <td>Silicon Edge Only</td>
            <td>${beB}</td>
            <td>${beBvsA ? (beBvsA === "Immediate" || beBvsA.includes("month") ? '<span class="pass">Fast payback</span>' : '<span class="warn">Longer payback</span>') : '<span class="fail">Never (Pi cheaper at these settings)</span>'}</td>
          </tr>
          <tr>
            <td>Hybrid (Silicon Hub + Pi)</td>
            <td>${beC}</td>
            <td>${beCvsA ? (beCvsA === "Immediate" || beCvsA.includes("month") ? '<span class="pass">Fast payback</span>' : '<span class="warn">Longer payback</span>') : '<span class="fail">Never (Pi cheaper at these settings)</span>'}</td>
          </tr>
        </tbody>
      </table>

      <h2>Power Efficiency — GB Governed per kWh/month</h2>
      <div class="grid">
        <div class="stat"><div class="label">Pi Cluster Only</div><div class="value">${effA} GB/kWh</div><div style="font-size:9px;color:#666">No compression</div></div>
        <div class="stat"><div class="label">Silicon Edge Only</div><div class="value">${effB} GB/kWh</div><div style="font-size:9px;color:#666">${Math.round(COMPRESSION_RATIO*100)}% compressed</div></div>
        <div class="stat"><div class="label">Hybrid</div><div class="value">${effC} GB/kWh</div><div style="font-size:9px;color:#666">${Math.round(COMPRESSION_RATIO*100)}% compressed</div></div>
      </div>

      <h2>Environmental Impact (vs Pi-Only Baseline)</h2>
      <div class="grid">
        <div class="stat">
          <div class="label">Silicon Edge — CO₂ Saved/mo</div>
          <div class="value pass">${(rA.co2KgPerMonth - rB.co2KgPerMonth).toFixed(1)} kg</div>
          <div style="font-size:9px;color:#666">${((rA.co2KgPerMonth - rB.co2KgPerMonth)*12).toFixed(0)} kg/year</div>
        </div>
        <div class="stat">
          <div class="label">Bandwidth Saved (compressed)</div>
          <div class="value">${fmtGB(rA.rawGB - rB.compressedGB)}/mo</div>
          <div style="font-size:9px;color:#666">${Math.round(COMPRESSION_RATIO*100)}% reduction on the wire</div>
        </div>
        <div class="stat">
          <div class="label">Pi Cluster CO₂/mo</div>
          <div class="value">${rA.co2KgPerMonth.toFixed(1)} kg</div>
        </div>
        <div class="stat">
          <div class="label">Silicon Edge CO₂/mo</div>
          <div class="value">${rB.co2KgPerMonth.toFixed(1)} kg</div>
        </div>
      </div>`;

    // Saved scenario comparison section (only if both saved)
    let comparisonSection = "";
    if (scA && scB) {
      const bestA = scenarioBestResult(scA);
      const bestB = scenarioBestResult(scB);
      const diff = Math.abs(bestA.r.year3TCO - bestB.r.year3TCO);
      const cheaper = bestA.r.year3TCO < bestB.r.year3TCO ? "A" : bestB.r.year3TCO < bestA.r.year3TCO ? "B" : null;

      comparisonSection = `
        <div style="page-break-before:always"></div>
        <h2 style="font-size:14px;color:#3730a3">Scenario Comparison</h2>
        ${cheaper ? `<p style="color:#0a7a3d;font-weight:bold">Scenario ${cheaper} saves ${fmt$(diff)} over 3 years on the best configuration.</p>` : "<p>Both scenarios have identical 3-yr TCO on the best config.</p>"}

        <table>
          <thead>
            <tr>
              <th>Parameter</th>
              <th style="background:#eef2ff">Scenario A — ${scA.label}</th>
              <th style="background:#f5f3ff">Scenario B — ${scB.label}</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Clusters</td><td>${scA.clusters}</td><td>${scB.clusters}</td></tr>
            <tr><td>Data rate / cluster</td><td>${scA.dataRateMbps.toFixed(1)} Mbps</td><td>${scB.dataRateMbps.toFixed(1)} Mbps</td></tr>
            <tr><td>Electricity rate</td><td>$${scA.electricRate.toFixed(2)}/kWh</td><td>$${scB.electricRate.toFixed(2)}/kWh</td></tr>
            <tr><td>Bandwidth cost</td><td>$${scA.bwCostPerGB.toFixed(2)}/GB</td><td>$${scB.bwCostPerGB.toFixed(2)}/GB</td></tr>
            <tr><td>Ops labor rate</td><td>$${scA.opsRate}/hr</td><td>$${scB.opsRate}/hr</td></tr>
            <tr><td>Pi model</td><td>${scA.piModelLabel}</td><td>${scB.piModelLabel}</td></tr>
            <tr><td>Silicon model</td><td>${scA.siModelLabel}</td><td>${scB.siModelLabel}</td></tr>
            <tr style="background:#f0f9ff"><td><strong>Best config</strong></td><td><strong>${bestA.name}</strong></td><td><strong>${bestB.name}</strong></td></tr>
            <tr style="background:#f0f9ff"><td><strong>Best 3-yr TCO</strong></td><td><strong>${fmt$(bestA.r.year3TCO)}</strong></td><td><strong>${fmt$(bestB.r.year3TCO)}</strong></td></tr>
            <tr><td>Pi Cluster 3-yr TCO</td><td>${fmt$(scA.rA.year3TCO)}</td><td>${fmt$(scB.rA.year3TCO)}</td></tr>
            <tr><td>Silicon Edge 3-yr TCO</td><td>${fmt$(scA.rB.year3TCO)}</td><td>${fmt$(scB.rB.year3TCO)}</td></tr>
            <tr><td>Hybrid 3-yr TCO</td><td>${fmt$(scA.rC.year3TCO)}</td><td>${fmt$(scB.rC.year3TCO)}</td></tr>
            <tr><td>Break-even: Silicon vs Pi</td><td>${scA.beBvsA ?? "Never"}</td><td>${scB.beBvsA ?? "Never"}</td></tr>
            <tr><td>Break-even: Hybrid vs Pi</td><td>${scA.beCvsA ?? "Never"}</td><td>${scB.beCvsA ?? "Never"}</td></tr>
            <tr><td>Pi efficiency</td><td>${scA.effA} GB/kWh</td><td>${scB.effA} GB/kWh</td></tr>
            <tr><td>Silicon efficiency</td><td>${scA.effB} GB/kWh</td><td>${scB.effB} GB/kWh</td></tr>
            <tr><td>Hybrid efficiency</td><td>${scA.effC} GB/kWh</td><td>${scB.effC} GB/kWh</td></tr>
          </tbody>
        </table>

        <div style="page-break-before:always"></div>
        ${scenarioHtml(scA, "Scenario A Detail")}
        <div style="page-break-before:always"></div>
        ${scenarioHtml(scB, "Scenario B Detail")}`;
    }

    const body = currentSection + comparisonSection + `
      <p style="font-size:9px;color:#888;margin-top:16px">
        * Calculations use measured Nucleus + AI Governor compression (82%) on governed telemetry streams.
        Power efficiency figures use US average grid intensity (0.386 kg CO₂/kWh). Op labor reflects fully-loaded cost.
        All figures are estimates — actual results depend on sensor data characteristics, workload mix, and local rates.
      </p>`;

    openPrintReport(
      "Guardian Posse — Nucleus + AI Governor Deployment ROI Calculator",
      body,
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-8">

      {/* Header */}
      <div className="flex items-start gap-4">
        <div className="p-3 rounded-xl bg-emerald-900/40 border border-emerald-700/30">
          <BarChart3 className="w-7 h-7 text-emerald-400" />
        </div>
        <div className="flex-1">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-white">
                Nucleus + AI Governor — Deployment ROI Calculator
              </h1>
              <p className="text-white/50 text-sm mt-0.5">
                Pi cluster vs. Silicon edge server vs. Hybrid — 3-year total cost of ownership with
                measured {Math.round(COMPRESSION_RATIO * 100)}% governed-telemetry compression built in.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
              {/* Save scenario buttons */}
              <button
                onClick={() => saveScenario(0)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all
                  ${scA ? "border-indigo-500/60 bg-indigo-900/40 text-indigo-200 hover:bg-indigo-900/60" : "border-white/15 bg-white/5 text-white/60 hover:border-indigo-500/40 hover:text-indigo-300"}`}
                title="Save current inputs as Scenario A"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                {scA ? "Update A" : "Save as A"}
              </button>
              <button
                onClick={() => saveScenario(1)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all
                  ${scB ? "border-purple-500/60 bg-purple-900/40 text-purple-200 hover:bg-purple-900/60" : "border-white/15 bg-white/5 text-white/60 hover:border-purple-500/40 hover:text-purple-300"}`}
                title="Save current inputs as Scenario B"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                {scB ? "Update B" : "Save as B"}
              </button>
              <button
                onClick={handleDownloadPdf}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-sm font-semibold transition-colors shadow-lg shadow-emerald-900/30"
              >
                <Download className="w-4 h-4" />
                {bothSaved ? "Download PDF (A+B)" : "Download PDF"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Saved scenario status pills */}
      {(scA || scB) && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-white/40">Saved:</span>
          {scA && (
            <span className="flex items-center gap-1.5 text-xs bg-indigo-900/40 border border-indigo-600/30 text-indigo-300 px-2.5 py-1 rounded-full">
              <span className="font-bold">A</span> {scA.label}
              <button onClick={() => clearScenario(0)} className="text-indigo-400/60 hover:text-indigo-200 ml-0.5">
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {scB && (
            <span className="flex items-center gap-1.5 text-xs bg-purple-900/40 border border-purple-600/30 text-purple-300 px-2.5 py-1 rounded-full">
              <span className="font-bold">B</span> {scB.label}
              <button onClick={() => clearScenario(1)} className="text-purple-400/60 hover:text-purple-200 ml-0.5">
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {!bothSaved && (
            <span className="text-xs text-white/30 italic">
              Save {scA ? "Scenario B" : "Scenario A"} to unlock side-by-side comparison
            </span>
          )}
        </div>
      )}

      {/* Inputs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Deployment parameters */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-5">
          <h2 className="text-sm font-bold text-white/80 uppercase tracking-widest flex items-center gap-2">
            <Cpu className="w-4 h-4 text-emerald-400" /> Deployment Parameters
          </h2>

          <SliderInput
            label="Sensor clusters" value={clusters} min={1} max={100} step={1}
            onChange={setClusters} format={v => `${v} clusters`}
            hint="Each cluster = one independent sensor group (radiation monitor, OT node, etc.)"
          />
          <SliderInput
            label="Data rate per cluster" value={dataRateMbps} min={0.1} max={20} step={0.1}
            onChange={setDataRateMbps} format={v => `${v.toFixed(1)} Mbps`}
            hint="Raw sensor output before any compression"
          />

          <div className="space-y-2">
            <label className="text-xs text-white/70 font-medium">Pi model</label>
            <div className="grid grid-cols-2 gap-2">
              {PI_MODELS.map((m, i) => (
                <button key={m.id} onClick={() => setPiModelIdx(i)}
                  className={`text-xs px-3 py-2 rounded-lg border transition-all text-left
                    ${piModelIdx === i
                      ? "border-blue-500/60 bg-blue-900/30 text-blue-200"
                      : "border-white/10 bg-white/5 text-white/50 hover:border-white/20"}`}>
                  <div className="font-semibold">{m.label}</div>
                  <div className="text-[10px] mt-0.5 opacity-70">{fmt$(m.cost)} · {m.watts}W · 1 cluster</div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs text-white/70 font-medium">Silicon edge model</label>
            <div className="grid grid-cols-2 gap-2">
              {SI_MODELS.map((m, i) => (
                <button key={m.id} onClick={() => setSiModelIdx(i)}
                  className={`text-xs px-3 py-2 rounded-lg border transition-all text-left
                    ${siModelIdx === i
                      ? "border-violet-500/60 bg-violet-900/30 text-violet-200"
                      : "border-white/10 bg-white/5 text-white/50 hover:border-white/20"}`}>
                  <div className="font-semibold">{m.label}</div>
                  <div className="text-[10px] mt-0.5 opacity-70">{fmt$(m.cost)} · {m.watts}W · {m.clusters} clusters</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Cost parameters */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-5">
          <h2 className="text-sm font-bold text-white/80 uppercase tracking-widest flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-amber-400" /> Cost Parameters
          </h2>

          <SliderInput
            label="Electricity rate" value={electricRate} min={0.05} max={0.40} step={0.01}
            onChange={setElectricRate} format={v => `$${v.toFixed(2)}/kWh`}
            hint="US avg $0.12 · Commercial $0.10–0.18 · Industrial $0.07–0.12"
          />
          <SliderInput
            label="Bandwidth cost" value={bwCostPerGB} min={0.01} max={0.50} step={0.01}
            onChange={setBwCostPerGB} format={v => `$${v.toFixed(2)}/GB`}
            hint="4G LTE $0.05–0.15 · Dedicated fiber $0.01–0.05 · Satellite $0.20–0.50"
          />
          <SliderInput
            label="Ops labor rate" value={opsRate} min={25} max={200} step={5}
            onChange={setOpsRate} format={v => `$${v}/hr`}
            hint="Fully-loaded cost per hour for device management + maintenance"
          />

          {/* Key assumptions box */}
          <div className="bg-sky-950/30 border border-sky-700/30 rounded-xl p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs text-sky-300 font-semibold">
              <Info className="w-3.5 h-3.5" /> Fixed Assumptions (measured)
            </div>
            <div className="text-xs text-white/50 space-y-1">
              <div className="flex justify-between"><span>Nucleus + AI Governor compression</span><strong className="text-white">{Math.round(COMPRESSION_RATIO * 100)}%</strong></div>
              <div className="flex justify-between"><span>Pi cluster management overhead</span><strong className="text-white">0.5 hr/node/mo</strong></div>
              <div className="flex justify-between"><span>Silicon management overhead</span><strong className="text-white">0.08 hr/server/mo</strong></div>
              <div className="flex justify-between"><span>Grid CO₂ intensity</span><strong className="text-white">0.386 kg/kWh</strong></div>
              <div className="flex justify-between"><span>Raw monthly data volume</span><strong className="text-white">{fmtGB(rawGB)}</strong></div>
            </div>
          </div>
        </div>
      </div>

      {/* Summary banner */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Pi Cluster / server / mo",    val: fmt$(rA.monthlyTotal), sub: fmt$(rA.year3TCO) + " 3yr", color: "text-blue-300" },
          { label: "Silicon Edge / server / mo",   val: fmt$(rB.monthlyTotal), sub: fmt$(rB.year3TCO) + " 3yr", color: "text-violet-300" },
          { label: "Hybrid / server / mo",         val: fmt$(rC.monthlyTotal), sub: fmt$(rC.year3TCO) + " 3yr", color: "text-emerald-300" },
        ].map(item => (
          <div key={item.label} className="bg-white/5 border border-white/10 rounded-xl p-4 text-center">
            <div className={`text-2xl font-bold ${item.color}`}>{item.val}</div>
            <div className="text-xs text-white/50 mt-0.5">{item.label}</div>
            <div className="text-xs text-white/30 mt-1">{item.sub}</div>
          </div>
        ))}
      </div>

      {/* Break-even */}
      <div className="space-y-2">
        <h2 className="text-sm font-bold text-white/60 uppercase tracking-widest">Break-Even vs Pi-Only</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <BreakEvenBadge label="Silicon Edge" months={beBvsA} />
          <BreakEvenBadge label="Hybrid" months={beCvsA} />
        </div>
      </div>

      {/* Result cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {configs.map((cfg, i) => (
          <ResultCard
            key={cfg.name}
            cfg={cfg}
            res={results[i]}
            baseline={rA}
            isBest={results[i].year3TCO === bestTCO}
          />
        ))}
      </div>

      {/* Scenario comparison panel */}
      {bothSaved && (
        <ScenarioComparePanel
          scA={scA!}
          scB={scB!}
          onClearA={() => clearScenario(0)}
          onClearB={() => clearScenario(1)}
        />
      )}

      {/* Per-watt efficiency table */}
      <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
        <h2 className="text-sm font-bold text-white/80 uppercase tracking-widest mb-4 flex items-center gap-2">
          <Zap className="w-4 h-4 text-amber-400" /> Power Efficiency — GB governed per kWh/month
        </h2>
        <div className="grid grid-cols-3 gap-4 text-center">
          {[
            { label: "Pi Cluster", val: effA, color: "text-blue-300",    note: "No compression" },
            { label: "Silicon Edge", val: effB, color: "text-violet-300", note: `${Math.round(COMPRESSION_RATIO*100)}% compressed` },
            { label: "Hybrid", val: effC, color: "text-emerald-300",    note: `${Math.round(COMPRESSION_RATIO*100)}% compressed` },
          ].map(e => (
            <div key={e.label} className="bg-white/5 rounded-xl p-4">
              <div className={`text-3xl font-bold ${e.color}`}>{e.val}</div>
              <div className="text-xs text-white/50 mt-1">GB / kWh</div>
              <div className="text-xs font-semibold text-white mt-2">{e.label}</div>
              <div className="text-[10px] text-white/35">{e.note}</div>
            </div>
          ))}
        </div>
      </div>

      {/* CO2 savings */}
      <div className="bg-emerald-950/30 border border-emerald-700/30 rounded-2xl p-5">
        <h2 className="text-sm font-bold text-emerald-300 uppercase tracking-widest mb-3 flex items-center gap-2">
          <TrendingDown className="w-4 h-4" /> Environmental Impact (vs Pi-only baseline)
        </h2>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <div className="text-white/50 text-xs">Silicon edge — CO₂ saved per month</div>
            <div className="text-xl font-bold text-emerald-300 mt-0.5">
              {(rA.co2KgPerMonth - rB.co2KgPerMonth).toFixed(1)} kg
            </div>
            <div className="text-xs text-white/35">{((rA.co2KgPerMonth - rB.co2KgPerMonth) * 12).toFixed(0)} kg/year</div>
          </div>
          <div>
            <div className="text-white/50 text-xs">Bandwidth saved (no-compression → compressed)</div>
            <div className="text-xl font-bold text-sky-300 mt-0.5">
              {fmtGB(rA.rawGB - rB.compressedGB)}/mo
            </div>
            <div className="text-xs text-white/35">{Math.round(COMPRESSION_RATIO * 100)}% reduction on the wire</div>
          </div>
        </div>
      </div>

      <p className="text-[11px] text-white/25 text-center">
        * Calculations use measured Nucleus + AI Governor compression (82%) on governed telemetry streams.
        Power efficiency figures use US average grid intensity. Op labor reflects fully-loaded cost.
        All figures are estimates — actual results depend on sensor data characteristics, workload mix, and local rates.
      </p>
    </div>
  );
}
