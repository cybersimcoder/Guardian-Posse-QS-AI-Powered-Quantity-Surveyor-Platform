import { useState, useMemo } from "react";
import {
  Cpu, Zap, DollarSign, TrendingDown, Server, Activity,
  BarChart3, CheckCircle, AlertTriangle, Info, Download,
  BookmarkPlus, GitCompare, X, Droplets, Wind, Flame,
} from "lucide-react";
import { openPrintReport } from "../lib/print-report";
import { ClusterAdminReport } from "../components/ClusterAdminReport";

// ── Types ─────────────────────────────────────────────────────────────────────
interface Config {
  name: string;
  color: string;
  accent: string;
  icon: React.ReactNode;
  desc: string;
}

interface CalcResult {
  // cost
  hardwareCost: number;
  monthlyPower: number;
  monthlyBandwidth: number;
  monthlyOps: number;
  monthlyTotal: number;
  year1TCO: number;
  year3TCO: number;
  year5TCO: number;
  // power
  powerKwh: number;           // IT power only (kWh/mo)
  facilityKwh: number;        // total incl. cooling overhead
  coolingKwh: number;         // HVAC kWh/mo
  coolingCost: number;        // cooling electricity cost/mo
  peakWatts: number;          // peak draw (W)
  demandCharge: number;       // $/mo demand charge
  // water
  waterLitersPerMonth: number;
  waterCostPerMonth: number;
  // air / CO2
  co2KgPerMonth: number;      // facility-level (incl. cooling)
  // data
  nodeCount: number;
  compressedGB: number;
  rawGB: number;
}

interface EnvInputs {
  puePi:          number;   // PUE for Pi deployment (passive cooling)
  pueSi:          number;   // PUE for Silicon edge rack
  wueSiLPerKwh:  number;   // liters of water per kWh — Silicon cooling
  wuePiLPerKwh:  number;   // liters of water per kWh — Pi (near-zero)
  waterCostPerM3: number;  // $/m³
  demandChargePer_kW: number; // $/kW/month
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

// ── Compute helpers ────────────────────────────────────────────────────────────
function buildResult(params: {
  nodeCount: number;
  wattsPerNode: number;
  hardwareCost: number;
  monthlyBandwidth: number;
  monthlyOps: number;
  electricRate: number;
  pue: number;
  wueLPerKwh: number;
  waterCostPerM3: number;
  demandChargePer_kW: number;
  compressedGB: number;
  rawGB: number;
}): CalcResult {
  const {
    nodeCount, wattsPerNode, hardwareCost, monthlyBandwidth, monthlyOps,
    electricRate, pue, wueLPerKwh, waterCostPerM3, demandChargePer_kW,
    compressedGB, rawGB,
  } = params;

  const peakWatts      = nodeCount * wattsPerNode;
  const powerKwh       = peakWatts * 24 * 30 / 1000;
  const facilityKwh    = powerKwh * pue;
  const coolingKwh     = facilityKwh - powerKwh;

  const monthlyPower   = facilityKwh * electricRate;
  const coolingCost    = coolingKwh * electricRate;
  const demandCharge   = (peakWatts / 1000) * demandChargePer_kW;

  const waterLitersPerMonth = facilityKwh * wueLPerKwh;
  const waterCostPerMonth   = (waterLitersPerMonth / 1000) * waterCostPerM3;

  const monthlyTotal   = monthlyPower + monthlyBandwidth + monthlyOps + demandCharge + waterCostPerMonth;
  const co2KgPerMonth  = facilityKwh * CO2_PER_KWH;

  return {
    hardwareCost,
    monthlyPower, monthlyBandwidth, monthlyOps, monthlyTotal,
    year1TCO: hardwareCost + monthlyTotal * 12,
    year3TCO: hardwareCost + monthlyTotal * 36,
    year5TCO: hardwareCost + monthlyTotal * 60,
    powerKwh, facilityKwh, coolingKwh, coolingCost,
    peakWatts, demandCharge,
    waterLitersPerMonth, waterCostPerMonth,
    co2KgPerMonth,
    nodeCount, compressedGB, rawGB,
  };
}

function calcPiCluster(
  clusters: number, piModel: typeof PI_MODELS[0],
  electricRate: number, bwCostPerGB: number, opsRate: number, rawGB: number,
  env: EnvInputs,
): CalcResult {
  const nodeCount = Math.ceil(clusters / piModel.clusters);
  return buildResult({
    nodeCount,
    wattsPerNode: piModel.watts,
    hardwareCost: nodeCount * piModel.cost,
    monthlyBandwidth: rawGB * bwCostPerGB,
    monthlyOps: nodeCount * piModel.manage * opsRate,
    electricRate,
    pue:              env.puePi,
    wueLPerKwh:       env.wuePiLPerKwh,
    waterCostPerM3:   env.waterCostPerM3,
    demandChargePer_kW: env.demandChargePer_kW,
    compressedGB: rawGB,
    rawGB,
  });
}

function calcSilicon(
  clusters: number, siModel: typeof SI_MODELS[0],
  electricRate: number, bwCostPerGB: number, opsRate: number, rawGB: number,
  env: EnvInputs,
): CalcResult {
  const nodeCount = Math.ceil(clusters / siModel.clusters);
  const compGB    = rawGB * (1 - COMPRESSION_RATIO);
  return buildResult({
    nodeCount,
    wattsPerNode: siModel.watts,
    hardwareCost: nodeCount * siModel.cost,
    monthlyBandwidth: compGB * bwCostPerGB,
    monthlyOps: nodeCount * siModel.manage * opsRate,
    electricRate,
    pue:              env.pueSi,
    wueLPerKwh:       env.wueSiLPerKwh,
    waterCostPerM3:   env.waterCostPerM3,
    demandChargePer_kW: env.demandChargePer_kW,
    compressedGB: compGB,
    rawGB,
  });
}

function calcHybrid(
  clusters: number, piModel: typeof PI_MODELS[0], siModel: typeof SI_MODELS[0],
  electricRate: number, bwCostPerGB: number, opsRate: number, rawGB: number,
  env: EnvInputs,
): CalcResult {
  const piCount   = clusters;
  const siCount   = 1;
  const compGB    = rawGB * (1 - COMPRESSION_RATIO);

  // Weighted average PUE / WUE by power contribution
  const piWatts   = piCount * piModel.watts;
  const siWatts   = siCount * siModel.watts;
  const totalW    = piWatts + siWatts;
  const weightedPue = totalW > 0
    ? (piWatts * env.puePi + siWatts * env.pueSi) / totalW : 1.0;
  const weightedWue = totalW > 0
    ? (piWatts * env.wuePiLPerKwh + siWatts * env.wueSiLPerKwh) / totalW : 0;

  const peakWatts   = totalW;
  const powerKwh    = peakWatts * 24 * 30 / 1000;
  const facilityKwh = powerKwh * weightedPue;
  const coolingKwh  = facilityKwh - powerKwh;
  const monthlyPower = facilityKwh * electricRate;
  const coolingCost  = coolingKwh * electricRate;
  const demandCharge = (peakWatts / 1000) * env.demandChargePer_kW;

  const waterLitersPerMonth = facilityKwh * weightedWue;
  const waterCostPerMonth   = (waterLitersPerMonth / 1000) * env.waterCostPerM3;

  const monthlyBandwidth = compGB * bwCostPerGB;
  const monthlyOps = (siCount * siModel.manage + piCount * 0.20) * opsRate;
  const monthlyTotal = monthlyPower + monthlyBandwidth + monthlyOps + demandCharge + waterCostPerMonth;
  const co2KgPerMonth = facilityKwh * CO2_PER_KWH;

  const hardwareCost = piCount * piModel.cost + siCount * siModel.cost;

  return {
    hardwareCost,
    monthlyPower, monthlyBandwidth, monthlyOps, monthlyTotal,
    year1TCO: hardwareCost + monthlyTotal * 12,
    year3TCO: hardwareCost + monthlyTotal * 36,
    year5TCO: hardwareCost + monthlyTotal * 60,
    powerKwh, facilityKwh, coolingKwh, coolingCost,
    peakWatts, demandCharge,
    waterLitersPerMonth, waterCostPerMonth,
    co2KgPerMonth,
    nodeCount: piCount + siCount,
    compressedGB: compGB,
    rawGB,
  };
}

// ── Format helpers ─────────────────────────────────────────────────────────────
function fmt$(n: number) { return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 0 }); }
function fmtKwh(n: number) { return n.toLocaleString("en-US", { maximumFractionDigits: 1 }) + " kWh"; }
function fmtGB(n: number)  { return n.toLocaleString("en-US", { maximumFractionDigits: 1 }) + " GB"; }
function fmtL(n: number)   { return n >= 1000 ? `${(n / 1000).toFixed(1)} m³` : `${Math.round(n)} L`; }
function fmtW(n: number)   { return n >= 1000 ? `${(n / 1000).toFixed(2)} kW` : `${Math.round(n)} W`; }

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
      <div className={`h-2 rounded-full ${color} transition-all duration-500`} style={{ width: `${pct}%` }} />
    </div>
  );
}

// ── Result card ───────────────────────────────────────────────────────────────
function ResultCard({ cfg, res, baseline, isBest }: { cfg: Config; res: CalcResult; baseline: CalcResult; isBest: boolean }) {
  const savingsVsBaseline = baseline.year3TCO - res.year3TCO;
  const pctSaving = baseline.year3TCO > 0 ? (savingsVsBaseline / baseline.year3TCO) * 100 : 0;

  return (
    <div className={`relative rounded-2xl border p-5 flex flex-col gap-4 transition-all
      ${isBest ? "border-emerald-500/60 bg-emerald-950/30 shadow-lg shadow-emerald-900/20" : "border-white/10 bg-white/5"}`}>

      {isBest && (
        <div className="absolute -top-3 left-4 flex items-center gap-1.5 bg-emerald-500 text-black text-xs font-bold px-3 py-0.5 rounded-full">
          <CheckCircle className="w-3 h-3" /> BEST VALUE
        </div>
      )}

      <div className="flex items-start justify-between gap-2">
        <div>
          <div className={`flex items-center gap-2 font-bold text-base ${cfg.accent}`}>{cfg.icon}{cfg.name}</div>
          <p className="text-xs text-white/50 mt-0.5">{cfg.desc}</p>
        </div>
        <div className="text-right shrink-0">
          <div className="text-2xl font-bold text-white">{fmt$(res.year3TCO)}</div>
          <div className="text-xs text-white/50">3-year TCO</div>
        </div>
      </div>

      {savingsVsBaseline > 0 && (
        <div className="flex items-center gap-2 bg-emerald-900/40 border border-emerald-600/30 rounded-lg px-3 py-2">
          <TrendingDown className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-sm text-emerald-300 font-medium">
            Saves {fmt$(savingsVsBaseline)} over 3 years
            <span className="text-emerald-500 ml-1">({pctSaving.toFixed(0)}% less than Pi-only)</span>
          </span>
        </div>
      )}

      {/* Cost metrics */}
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
          <div className="text-white/50 text-xs mb-0.5">Monthly power (facility)</div>
          <div className="font-semibold text-amber-300">{fmt$(res.monthlyPower)}</div>
          <Bar value={res.monthlyPower} max={baseline.monthlyPower * 1.5} color="bg-amber-400" />
        </div>
        <div>
          <div className="text-white/50 text-xs mb-0.5">IT + cooling draw</div>
          <div className="font-semibold text-white">{fmtKwh(res.facilityKwh)}/mo</div>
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
          <div className="text-white/50 text-xs mb-0.5">Peak demand charge</div>
          <div className="font-semibold text-orange-300">{fmt$(res.demandCharge)}/mo</div>
        </div>
      </div>

      {/* Water / Air / Power sub-block */}
      <div className="border-t border-white/10 pt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div className="col-span-2 text-[10px] font-bold text-white/30 uppercase tracking-widest mb-0.5">Water · Air · Power</div>
        <div>
          <div className="text-white/50 text-xs mb-0.5 flex items-center gap-1"><Flame className="w-3 h-3 text-orange-400" />Peak draw</div>
          <div className="font-semibold text-orange-200">{fmtW(res.peakWatts)}</div>
          <Bar value={res.peakWatts} max={baseline.peakWatts * 1.5} color="bg-orange-400" />
        </div>
        <div>
          <div className="text-white/50 text-xs mb-0.5 flex items-center gap-1"><Wind className="w-3 h-3 text-cyan-400" />Cooling kWh/mo</div>
          <div className="font-semibold text-cyan-200">{fmtKwh(res.coolingKwh)}</div>
        </div>
        <div>
          <div className="text-white/50 text-xs mb-0.5 flex items-center gap-1"><Droplets className="w-3 h-3 text-blue-400" />Water/mo</div>
          <div className="font-semibold text-blue-200">{fmtL(res.waterLitersPerMonth)}</div>
          <Bar value={res.waterLitersPerMonth} max={baseline.waterLitersPerMonth * 1.5 + 1} color="bg-blue-400" />
        </div>
        <div>
          <div className="text-white/50 text-xs mb-0.5">Water cost/mo</div>
          <div className="font-semibold text-blue-300">{fmt$(res.waterCostPerMonth)}</div>
        </div>
        <div>
          <div className="text-white/50 text-xs mb-0.5">CO₂ (facility)/mo</div>
          <div className={`font-semibold ${res.co2KgPerMonth < baseline.co2KgPerMonth ? "text-emerald-400" : "text-white"}`}>
            {res.co2KgPerMonth < baseline.co2KgPerMonth
              ? `−${(baseline.co2KgPerMonth - res.co2KgPerMonth).toFixed(1)} kg`
              : `${res.co2KgPerMonth.toFixed(1)} kg`}
          </div>
        </div>
        <div>
          <div className="text-white/50 text-xs mb-0.5">5-year TCO</div>
          <div className="font-semibold text-white">{fmt$(res.year5TCO)}</div>
        </div>
      </div>

      {/* Monthly total */}
      <div className="border-t border-white/10 pt-3 flex items-baseline justify-between">
        <div className="text-white/50 text-xs">Monthly total (all-in)</div>
        <div className="font-bold text-white text-lg">{fmt$(res.monthlyTotal)}/mo</div>
      </div>
    </div>
  );
}

// ── Slider input ──────────────────────────────────────────────────────────────
function SliderInput({ label, value, min, max, step, onChange, format, hint }: {
  label: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void; format: (v: number) => string; hint?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between items-baseline">
        <label className="text-xs text-white/70 font-medium">{label}</label>
        <span className="text-sm font-bold text-white">{format(value)}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="w-full accent-emerald-400 h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer" />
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
    <div className={`flex items-center gap-2 rounded-lg px-3 py-2 border ${fast ? "bg-emerald-950/40 border-emerald-600/30" : "bg-sky-950/40 border-sky-600/30"}`}>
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

function ScenarioComparePanel({ scA, scB, onClearA, onClearB }: {
  scA: SavedScenario; scB: SavedScenario; onClearA: () => void; onClearB: () => void;
}) {
  const bestA = scenarioBestResult(scA);
  const bestB = scenarioBestResult(scB);

  const rows = [
    { label: "Clusters",              keyA: (s: SavedScenario) => `${s.clusters}` },
    { label: "Data rate / cluster",   keyA: (s: SavedScenario) => `${s.dataRateMbps.toFixed(1)} Mbps` },
    { label: "Electricity rate",      keyA: (s: SavedScenario) => `$${s.electricRate.toFixed(2)}/kWh` },
    { label: "Bandwidth cost",        keyA: (s: SavedScenario) => `$${s.bwCostPerGB.toFixed(2)}/GB` },
    { label: "Ops labor rate",        keyA: (s: SavedScenario) => `$${s.opsRate}/hr` },
    { label: "Pi model",              keyA: (s: SavedScenario) => s.piModelLabel },
    { label: "Silicon model",         keyA: (s: SavedScenario) => s.siModelLabel },
    { label: "Raw monthly data",      keyA: (s: SavedScenario) => fmtGB(s.rawGB) },
  ];

  const metricRows: { label: string; fn: (s: SavedScenario) => { val: string; color?: string }; highlight?: boolean }[] = [
    { label: "Best config",          fn: s => ({ val: scenarioBestResult(s).name, color: "text-emerald-300" }), highlight: true },
    { label: "3-yr TCO (best)",      fn: s => ({ val: fmt$(scenarioBestResult(s).r.year3TCO), color: "text-white font-bold" }), highlight: true },
    { label: "Pi — 3yr TCO",         fn: s => ({ val: fmt$(s.rA.year3TCO) }) },
    { label: "Silicon — 3yr TCO",    fn: s => ({ val: fmt$(s.rB.year3TCO) }) },
    { label: "Hybrid — 3yr TCO",     fn: s => ({ val: fmt$(s.rC.year3TCO) }) },
    { label: "Break-even: Si vs Pi", fn: s => ({ val: s.beBvsA ?? "Never" }) },
    { label: "Break-even: Hy vs Pi", fn: s => ({ val: s.beCvsA ?? "Never" }) },
    { label: "Pi water/mo",          fn: s => ({ val: fmtL(s.rA.waterLitersPerMonth) }) },
    { label: "Silicon water/mo",     fn: s => ({ val: fmtL(s.rB.waterLitersPerMonth) }) },
    { label: "Hybrid water/mo",      fn: s => ({ val: fmtL(s.rC.waterLitersPerMonth) }) },
    { label: "Pi peak draw",         fn: s => ({ val: fmtW(s.rA.peakWatts) }) },
    { label: "Silicon peak draw",    fn: s => ({ val: fmtW(s.rB.peakWatts) }) },
    { label: "Pi CO₂/mo",            fn: s => ({ val: `${s.rA.co2KgPerMonth.toFixed(1)} kg` }) },
    { label: "Silicon CO₂/mo",       fn: s => ({ val: `${s.rB.co2KgPerMonth.toFixed(1)} kg` }) },
    { label: "Pi efficiency",        fn: s => ({ val: `${s.effA} GB/kWh` }) },
    { label: "Silicon efficiency",   fn: s => ({ val: `${s.effB} GB/kWh` }) },
    { label: "Hybrid efficiency",    fn: s => ({ val: `${s.effC} GB/kWh` }) },
    { label: "Monthly total (best)", fn: s => ({ val: fmt$(scenarioBestResult(s).r.monthlyTotal) + "/mo" }) },
  ];

  const tco3A = bestA.r.year3TCO;
  const tco3B = bestB.r.year3TCO;
  const cheaper = tco3A < tco3B ? "A" : tco3B < tco3A ? "B" : null;
  const diff = Math.abs(tco3A - tco3B);

  return (
    <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
      <div className="bg-gradient-to-r from-indigo-950/60 to-purple-950/60 border-b border-white/10 p-5">
        <div className="flex items-center gap-2 mb-4">
          <GitCompare className="w-5 h-5 text-indigo-300" />
          <h2 className="text-sm font-bold text-white uppercase tracking-widest">Scenario Comparison</h2>
        </div>
        <div className="grid grid-cols-[1fr_1fr_1fr] gap-3">
          <div />
          {[
            { sc: scA, label: "Scenario A", color: "bg-indigo-600/30 border-indigo-500/40 text-indigo-200", onClear: onClearA },
            { sc: scB, label: "Scenario B", color: "bg-purple-600/30 border-purple-500/40 text-purple-200", onClear: onClearB },
          ].map(({ sc, label, color, onClear }) => (
            <div key={label} className={`rounded-xl border px-4 py-3 ${color}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-widest">{label}</span>
                <button onClick={onClear} className="text-white/30 hover:text-white/70 transition-colors" title={`Clear ${label}`}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-xs text-white/50 mt-1">{sc.clusters} clusters · ${sc.electricRate.toFixed(2)}/kWh</div>
            </div>
          ))}
        </div>
      </div>

      {cheaper ? (
        <div className={`px-5 py-3 border-b border-white/10 flex items-center gap-3 ${cheaper === "A" ? "bg-indigo-950/40" : "bg-purple-950/40"}`}>
          <TrendingDown className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-sm text-emerald-300 font-medium">
            Scenario {cheaper} saves <strong>{fmt$(diff)}</strong> over 3 years
            <span className="text-emerald-500 ml-1">({cheaper === "A" ? scA.label : scB.label})</span>
          </span>
        </div>
      ) : (
        <div className="px-5 py-3 border-b border-white/10 bg-white/5">
          <span className="text-sm text-white/50">Both scenarios have identical 3-yr TCO on the best config.</span>
        </div>
      )}

      <div className="p-5 space-y-1">
        <h3 className="text-xs font-bold text-white/40 uppercase tracking-widest mb-3">Input Parameters</h3>
        {rows.map(({ label, keyA }) => {
          const vA = keyA(scA); const vB = keyA(scB); const differs = vA !== vB;
          return (
            <div key={label} className={`grid grid-cols-[1fr_1fr_1fr] gap-3 py-1.5 rounded-lg px-2 ${differs ? "bg-amber-950/20 border border-amber-700/20" : ""}`}>
              <div className="text-xs text-white/40">{label}</div>
              <div className={`text-xs font-semibold ${differs ? "text-indigo-200" : "text-white/70"}`}>{vA}</div>
              <div className={`text-xs font-semibold ${differs ? "text-purple-200" : "text-white/70"}`}>{vB}</div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-white/10 p-5 space-y-1">
        <h3 className="text-xs font-bold text-white/40 uppercase tracking-widest mb-3">Results</h3>
        {metricRows.map(({ label, fn, highlight }) => {
          const rA = fn(scA); const rB = fn(scB);
          return (
            <div key={label} className={`grid grid-cols-[1fr_1fr_1fr] gap-3 py-2 rounded-lg px-2 ${highlight ? "bg-white/5 border border-white/10" : ""}`}>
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
      { name: "Pi Cluster Only",          r: s.rA, be: null,            eff: s.effA },
      { name: "Silicon Edge Only",         r: s.rB, be: s.beBvsA ?? "never", eff: s.effB },
      { name: "Hybrid (Silicon Hub + Pi)", r: s.rC, be: s.beCvsA ?? "never", eff: s.effC },
    ] as const
  ).map(({ name, r, be, eff }) => {
    const isBest = r.year3TCO === s.bestTCO;
    return `
      <tr style="${isBest ? "background:#e6f9ef" : ""}">
        <td><strong>${name}</strong>${isBest ? ' <span style="color:#0a7a3d;font-size:9px">[BEST VALUE]</span>' : ""}</td>
        <td>${fmt$(r.hardwareCost)}</td><td>${r.nodeCount}</td>
        <td>${fmt$(r.monthlyPower)}</td><td>${fmt$(r.monthlyBandwidth)}</td><td>${fmt$(r.monthlyOps)}</td>
        <td><strong>${fmt$(r.monthlyTotal)}</strong></td>
        <td>${fmt$(r.year1TCO)}</td><td><strong>${fmt$(r.year3TCO)}</strong></td><td>${fmt$(r.year5TCO)}</td>
        <td>${be !== null ? be : "—"}</td><td>${eff} GB/kWh</td>
        <td>${fmtW(r.peakWatts)}</td><td>${fmtKwh(r.coolingKwh)}</td>
        <td>${fmtL(r.waterLitersPerMonth)}</td><td>${fmt$(r.waterCostPerMonth)}</td>
        <td>${r.co2KgPerMonth.toFixed(1)} kg</td>
      </tr>`;
  }).join("");

  return `
    <h2>${label}: ${s.label}</h2>
    <div class="grid">
      <div class="stat"><div class="label">Sensor Clusters</div><div class="value">${s.clusters}</div></div>
      <div class="stat"><div class="label">Data Rate / Cluster</div><div class="value">${s.dataRateMbps.toFixed(1)} Mbps</div></div>
      <div class="stat"><div class="label">Raw Monthly Data</div><div class="value">${fmtGB(s.rawGB)}</div></div>
      <div class="stat"><div class="label">Electricity Rate</div><div class="value">$${s.electricRate.toFixed(2)}/kWh</div></div>
      <div class="stat"><div class="label">Best Config</div><div class="value pass">${best.name}</div></div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Config</th><th>Hardware</th><th>Nodes</th>
          <th>Pwr/mo</th><th>BW/mo</th><th>Ops/mo</th><th>Total/mo</th>
          <th>1yr TCO</th><th>3yr TCO</th><th>5yr TCO</th><th>Break-Even</th><th>Efficiency</th>
          <th>Peak Draw</th><th>Cooling kWh</th><th>Water/mo</th><th>Water Cost</th><th>CO₂/mo</th>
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

  // Water · Air · Power inputs
  const [puePi,             setPuePi]             = useState(1.05);
  const [pueSi,             setPueSi]             = useState(1.35);
  const [wueSi,             setWueSi]             = useState(1.5);   // L/kWh
  const [waterCostPerM3,    setWaterCostPerM3]    = useState(4.0);   // $/m³
  const [demandChargePer_kW, setDemandChargePer_kW] = useState(15.0); // $/kW/mo

  const [savedScenarios, setSavedScenarios] = useState<[SavedScenario | null, SavedScenario | null]>([null, null]);

  const piModel = PI_MODELS[piModelIdx];
  const siModel = SI_MODELS[siModelIdx];

  const env: EnvInputs = useMemo(() => ({
    puePi,
    pueSi,
    wueSiLPerKwh: wueSi,
    wuePiLPerKwh: 0.05,  // Pi passive cooling — near-zero water
    waterCostPerM3,
    demandChargePer_kW,
  }), [puePi, pueSi, wueSi, waterCostPerM3, demandChargePer_kW]);

  const rawGB = useMemo(() => clusters * dataRateMbps * 3600 * 24 * 30 / 8 / 1024, [clusters, dataRateMbps]);

  const rA = useMemo(() => calcPiCluster(clusters, piModel, electricRate, bwCostPerGB, opsRate, rawGB, env),
    [clusters, piModel, electricRate, bwCostPerGB, opsRate, rawGB, env]);
  const rB = useMemo(() => calcSilicon(clusters, siModel, electricRate, bwCostPerGB, opsRate, rawGB, env),
    [clusters, siModel, electricRate, bwCostPerGB, opsRate, rawGB, env]);
  const rC = useMemo(() => calcHybrid(clusters, piModel, siModel, electricRate, bwCostPerGB, opsRate, rawGB, env),
    [clusters, piModel, siModel, electricRate, bwCostPerGB, opsRate, rawGB, env]);

  const bestTCO = Math.min(rA.year3TCO, rB.year3TCO, rC.year3TCO);
  const beBvsA  = breakEven(rA, rB);
  const beCvsA  = breakEven(rA, rC);

  const effA = rA.powerKwh > 0 ? (rawGB / rA.powerKwh).toFixed(1) : "—";
  const effB = rB.powerKwh > 0 ? (rawGB / rB.powerKwh).toFixed(1) : "—";
  const effC = rC.powerKwh > 0 ? (rawGB / rC.powerKwh).toFixed(1) : "—";

  function buildCurrentScenario(label: string): SavedScenario {
    return { label, clusters, dataRateMbps, electricRate, bwCostPerGB, opsRate,
      piModelLabel: piModel.label, siModelLabel: siModel.label, rawGB,
      rA, rB, rC, bestTCO, beBvsA, beCvsA, effA, effB, effC };
  }

  function saveScenario(slot: 0 | 1) {
    const label = `${clusters} clusters · $${electricRate.toFixed(2)}/kWh`;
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
    { name: "Pi Cluster Only",           color: "border-blue-500/40",    accent: "text-blue-300",    icon: <Cpu className="w-4 h-4" />,    desc: `${rA.nodeCount} × ${piModel.label} — raw throughput, passive cooling` },
    { name: "Silicon Edge Only",          color: "border-violet-500/40",  accent: "text-violet-300",  icon: <Server className="w-4 h-4" />, desc: `${rB.nodeCount} × ${siModel.label} — ${Math.round(COMPRESSION_RATIO * 100)}% compression, AI Governor` },
    { name: "Hybrid (Silicon Hub + Pi)", color: "border-emerald-500/40", accent: "text-emerald-300", icon: <Activity className="w-4 h-4" />, desc: `1 × ${siModel.label} + ${clusters} × ${piModel.label} — Pi collects, Silicon governs` },
  ];
  const results = [rA, rB, rC];

  function handleDownloadPdf() {
    const beB = beBvsA ?? "never";
    const beC = beCvsA ?? "never";

    const configRows = (
      [
        { label: "Pi Cluster Only",          r: rA, be: null, eff: effA },
        { label: "Silicon Edge Only",         r: rB, be: beB,  eff: effB },
        { label: "Hybrid (Silicon Hub + Pi)", r: rC, be: beC,  eff: effC },
      ] as const
    ).map(({ label, r, be, eff }) => {
      const isBest = r.year3TCO === bestTCO;
      return `
        <tr style="${isBest ? "background:#e6f9ef" : ""}">
          <td><strong>${label}</strong>${isBest ? ' <span style="color:#0a7a3d;font-size:9px">[BEST VALUE]</span>' : ""}</td>
          <td>${fmt$(r.hardwareCost)}</td><td>${r.nodeCount}</td>
          <td>${fmt$(r.monthlyPower)}</td><td>${fmt$(r.monthlyBandwidth)}</td><td>${fmt$(r.monthlyOps)}</td>
          <td><strong>${fmt$(r.monthlyTotal)}</strong></td>
          <td>${fmt$(r.year1TCO)}</td><td><strong>${fmt$(r.year3TCO)}</strong></td><td>${fmt$(r.year5TCO)}</td>
          <td>${be !== null ? be : "—"}</td><td>${eff} GB/kWh</td>
        </tr>`;
    }).join("");

    const wapRows = (
      [
        { label: "Pi Cluster Only",          r: rA },
        { label: "Silicon Edge Only",         r: rB },
        { label: "Hybrid (Silicon Hub + Pi)", r: rC },
      ] as const
    ).map(({ label, r }) => `
      <tr>
        <td>${label}</td>
        <td>${fmtW(r.peakWatts)}</td>
        <td>${fmtKwh(r.powerKwh)}</td>
        <td>${fmtKwh(r.coolingKwh)}</td>
        <td>${fmtKwh(r.facilityKwh)}</td>
        <td>${fmt$(r.coolingCost)}/mo</td>
        <td>${fmt$(r.demandCharge)}/mo</td>
        <td>${fmtL(r.waterLitersPerMonth)}</td>
        <td>${fmt$(r.waterCostPerMonth)}/mo</td>
        <td>${r.co2KgPerMonth.toFixed(1)} kg/mo</td>
      </tr>`).join("");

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
        <div class="stat"><div class="label">Pi PUE</div><div class="value">${puePi.toFixed(2)}</div></div>
        <div class="stat"><div class="label">Silicon PUE</div><div class="value">${pueSi.toFixed(2)}</div></div>
        <div class="stat"><div class="label">Silicon WUE</div><div class="value">${wueSi.toFixed(1)} L/kWh</div></div>
        <div class="stat"><div class="label">Water Cost</div><div class="value">$${waterCostPerM3.toFixed(2)}/m³</div></div>
        <div class="stat"><div class="label">Demand Charge</div><div class="value">$${demandChargePer_kW.toFixed(0)}/kW/mo</div></div>
        <div class="stat"><div class="label">Compression (fixed)</div><div class="value">${Math.round(COMPRESSION_RATIO * 100)}%</div></div>
      </div>

      <h2>3-Configuration Cost Comparison</h2>
      <table>
        <thead><tr>
          <th>Configuration</th><th>Hardware</th><th>Nodes</th>
          <th>Monthly Power</th><th>Monthly BW</th><th>Monthly Ops</th><th>Monthly Total</th>
          <th>1-yr TCO</th><th>3-yr TCO</th><th>5-yr TCO</th><th>Break-Even vs Pi</th><th>Efficiency</th>
        </tr></thead>
        <tbody>${configRows}</tbody>
      </table>

      <h2>Water · Air · Power Breakdown</h2>
      <table>
        <thead><tr>
          <th>Configuration</th><th>Peak Draw</th><th>IT kWh/mo</th><th>Cooling kWh/mo</th>
          <th>Facility kWh/mo</th><th>Cooling Cost/mo</th><th>Demand Charge/mo</th>
          <th>Water/mo</th><th>Water Cost/mo</th><th>CO₂/mo</th>
        </tr></thead>
        <tbody>${wapRows}</tbody>
      </table>

      <h2>Savings vs Pi-Only Baseline (Water · Air · Power)</h2>
      <div class="grid">
        <div class="stat"><div class="label">Silicon — Power saved/mo</div><div class="value pass">${fmt$(rA.monthlyPower - rB.monthlyPower)}</div></div>
        <div class="stat"><div class="label">Silicon — Cooling kWh saved/mo</div><div class="value">${fmtKwh(rA.coolingKwh - rB.coolingKwh > 0 ? rA.coolingKwh - rB.coolingKwh : 0)}</div></div>
        <div class="stat"><div class="label">Silicon — Water saved/mo</div><div class="value">${fmtL(rB.waterLitersPerMonth - rA.waterLitersPerMonth > 0 ? rB.waterLitersPerMonth - rA.waterLitersPerMonth : 0)} less</div></div>
        <div class="stat"><div class="label">Silicon — CO₂ saved/mo</div><div class="value pass">${(rA.co2KgPerMonth - rB.co2KgPerMonth).toFixed(1)} kg</div></div>
        <div class="stat"><div class="label">Bandwidth saved (compression)</div><div class="value">${fmtGB(rA.rawGB - rB.compressedGB)}/mo</div></div>
        <div class="stat"><div class="label">Peak draw delta (Si vs Pi)</div><div class="value">${fmtW(Math.abs(rA.peakWatts - rB.peakWatts))}</div></div>
      </div>`;

    let comparisonSection = "";
    if (scA && scB) {
      const bestA = scenarioBestResult(scA);
      const bestB = scenarioBestResult(scB);
      const diff = Math.abs(bestA.r.year3TCO - bestB.r.year3TCO);
      const cheaper = bestA.r.year3TCO < bestB.r.year3TCO ? "A" : bestB.r.year3TCO < bestA.r.year3TCO ? "B" : null;
      comparisonSection = `
        <div style="page-break-before:always"></div>
        <h2 style="font-size:14px;color:#3730a3">Scenario Comparison</h2>
        ${cheaper ? `<p style="color:#0a7a3d;font-weight:bold">Scenario ${cheaper} saves ${fmt$(diff)} over 3 years.</p>` : "<p>Both scenarios have identical 3-yr TCO.</p>"}
        <table>
          <thead><tr><th>Parameter</th><th style="background:#eef2ff">Scenario A — ${scA.label}</th><th style="background:#f5f3ff">Scenario B — ${scB.label}</th></tr></thead>
          <tbody>
            <tr><td>Clusters</td><td>${scA.clusters}</td><td>${scB.clusters}</td></tr>
            <tr><td>Data rate / cluster</td><td>${scA.dataRateMbps.toFixed(1)} Mbps</td><td>${scB.dataRateMbps.toFixed(1)} Mbps</td></tr>
            <tr><td>Electricity rate</td><td>$${scA.electricRate.toFixed(2)}/kWh</td><td>$${scB.electricRate.toFixed(2)}/kWh</td></tr>
            <tr style="background:#f0f9ff"><td><strong>Best config</strong></td><td><strong>${bestA.name}</strong></td><td><strong>${bestB.name}</strong></td></tr>
            <tr style="background:#f0f9ff"><td><strong>Best 3-yr TCO</strong></td><td><strong>${fmt$(bestA.r.year3TCO)}</strong></td><td><strong>${fmt$(bestB.r.year3TCO)}</strong></td></tr>
            <tr><td>Pi water/mo</td><td>${fmtL(scA.rA.waterLitersPerMonth)}</td><td>${fmtL(scB.rA.waterLitersPerMonth)}</td></tr>
            <tr><td>Silicon water/mo</td><td>${fmtL(scA.rB.waterLitersPerMonth)}</td><td>${fmtL(scB.rB.waterLitersPerMonth)}</td></tr>
            <tr><td>Pi peak draw</td><td>${fmtW(scA.rA.peakWatts)}</td><td>${fmtW(scB.rA.peakWatts)}</td></tr>
            <tr><td>Silicon peak draw</td><td>${fmtW(scA.rB.peakWatts)}</td><td>${fmtW(scB.rB.peakWatts)}</td></tr>
            <tr><td>Pi CO₂/mo</td><td>${scA.rA.co2KgPerMonth.toFixed(1)} kg</td><td>${scB.rA.co2KgPerMonth.toFixed(1)} kg</td></tr>
            <tr><td>Silicon CO₂/mo</td><td>${scA.rB.co2KgPerMonth.toFixed(1)} kg</td><td>${scB.rB.co2KgPerMonth.toFixed(1)} kg</td></tr>
          </tbody>
        </table>
        <div style="page-break-before:always"></div>
        ${scenarioHtml(scA, "Scenario A Detail")}
        <div style="page-break-before:always"></div>
        ${scenarioHtml(scB, "Scenario B Detail")}`;
    }

    openPrintReport("Guardian Posse — Pi vs Edge Server ROI Calculator", currentSection + comparisonSection + `
      <p style="font-size:9px;color:#888;margin-top:16px">
        * Nucleus + AI Governor compression measured at 82%. PUE/WUE values are user-configurable defaults.
        Water usage based on facility-level WUE. CO₂ at US average 0.386 kg/kWh. Peak demand charge applied to nameplate watts.
        All figures are estimates — actual results depend on sensor characteristics, workload mix, cooling infrastructure, and local rates.
      </p>`);
  }

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-8">
      <ClusterAdminReport
        pageTitle="Pi ROI Calculator"
        getData={() => [
          { title: "Pi ROI Calculator Summary", rows: [
            { label: "Pi Clusters", value: clusters },
            { label: "Data Rate (Mbps)", value: dataRateMbps },
            { label: "Electric Rate ($/kWh)", value: electricRate },
            { label: "BW Cost ($/GB)", value: bwCostPerGB },
            { label: "Ops Rate ($/hr)", value: opsRate },
            { label: "Saved Scenarios", value: (savedScenarios ?? []).length },
          ]},
        ]}
      />

      {/* Header */}
      <div className="flex items-start gap-4">
        <div className="p-3 rounded-xl bg-emerald-900/40 border border-emerald-700/30">
          <BarChart3 className="w-7 h-7 text-emerald-400" />
        </div>
        <div className="flex-1">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-white">Nucleus + AI Governor — Deployment ROI Calculator</h1>
              <p className="text-white/50 text-sm mt-0.5">
                Pi cluster vs. Silicon edge vs. Hybrid — TCO with {Math.round(COMPRESSION_RATIO * 100)}% compression,
                water usage, air cooling overhead, peak power demand, and CO₂.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
              <button onClick={() => saveScenario(0)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all
                  ${scA ? "border-indigo-500/60 bg-indigo-900/40 text-indigo-200 hover:bg-indigo-900/60" : "border-white/15 bg-white/5 text-white/60 hover:border-indigo-500/40 hover:text-indigo-300"}`}>
                <BookmarkPlus className="w-3.5 h-3.5" />{scA ? "Update A" : "Save as A"}
              </button>
              <button onClick={() => saveScenario(1)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all
                  ${scB ? "border-purple-500/60 bg-purple-900/40 text-purple-200 hover:bg-purple-900/60" : "border-white/15 bg-white/5 text-white/60 hover:border-purple-500/40 hover:text-purple-300"}`}>
                <BookmarkPlus className="w-3.5 h-3.5" />{scB ? "Update B" : "Save as B"}
              </button>
              <button onClick={handleDownloadPdf}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-sm font-semibold transition-colors shadow-lg shadow-emerald-900/30">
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
              <button onClick={() => clearScenario(0)} className="text-indigo-400/60 hover:text-indigo-200 ml-0.5"><X className="w-3 h-3" /></button>
            </span>
          )}
          {scB && (
            <span className="flex items-center gap-1.5 text-xs bg-purple-900/40 border border-purple-600/30 text-purple-300 px-2.5 py-1 rounded-full">
              <span className="font-bold">B</span> {scB.label}
              <button onClick={() => clearScenario(1)} className="text-purple-400/60 hover:text-purple-200 ml-0.5"><X className="w-3 h-3" /></button>
            </span>
          )}
          {!bothSaved && (
            <span className="text-xs text-white/30 italic">Save {scA ? "Scenario B" : "Scenario A"} to unlock side-by-side comparison</span>
          )}
        </div>
      )}

      {/* ── Inputs ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Deployment parameters */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-5">
          <h2 className="text-sm font-bold text-white/80 uppercase tracking-widest flex items-center gap-2">
            <Cpu className="w-4 h-4 text-emerald-400" /> Deployment
          </h2>
          <SliderInput label="Sensor clusters" value={clusters} min={1} max={100} step={1}
            onChange={setClusters} format={v => `${v} clusters`}
            hint="Each cluster = one independent sensor group" />
          <SliderInput label="Data rate per cluster" value={dataRateMbps} min={0.1} max={20} step={0.1}
            onChange={setDataRateMbps} format={v => `${v.toFixed(1)} Mbps`}
            hint="Raw sensor output before compression" />
          <div className="space-y-2">
            <label className="text-xs text-white/70 font-medium">Pi model</label>
            <div className="grid grid-cols-2 gap-2">
              {PI_MODELS.map((m, i) => (
                <button key={m.id} onClick={() => setPiModelIdx(i)}
                  className={`text-xs px-3 py-2 rounded-lg border transition-all text-left
                    ${piModelIdx === i ? "border-blue-500/60 bg-blue-900/30 text-blue-200" : "border-white/10 bg-white/5 text-white/50 hover:border-white/20"}`}>
                  <div className="font-semibold">{m.label}</div>
                  <div className="text-[10px] mt-0.5 opacity-70">{fmt$(m.cost)} · {m.watts}W</div>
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
                    ${siModelIdx === i ? "border-violet-500/60 bg-violet-900/30 text-violet-200" : "border-white/10 bg-white/5 text-white/50 hover:border-white/20"}`}>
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
            <DollarSign className="w-4 h-4 text-amber-400" /> Cost
          </h2>
          <SliderInput label="Electricity rate" value={electricRate} min={0.05} max={0.40} step={0.01}
            onChange={setElectricRate} format={v => `$${v.toFixed(2)}/kWh`}
            hint="US avg $0.12 · Commercial $0.10–0.18 · Industrial $0.07–0.12" />
          <SliderInput label="Bandwidth cost" value={bwCostPerGB} min={0.01} max={0.50} step={0.01}
            onChange={setBwCostPerGB} format={v => `$${v.toFixed(2)}/GB`}
            hint="4G LTE $0.05–0.15 · Fiber $0.01–0.05 · Satellite $0.20–0.50" />
          <SliderInput label="Ops labor rate" value={opsRate} min={25} max={200} step={5}
            onChange={setOpsRate} format={v => `$${v}/hr`}
            hint="Fully-loaded cost per hour for device management" />
          <SliderInput label="Peak demand charge" value={demandChargePer_kW} min={0} max={50} step={1}
            onChange={setDemandChargePer_kW} format={v => `$${v}/kW/mo`}
            hint="Commercial demand tariff — $10–25 typical US utility" />

          <div className="bg-sky-950/30 border border-sky-700/30 rounded-xl p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs text-sky-300 font-semibold">
              <Info className="w-3.5 h-3.5" /> Fixed (measured)
            </div>
            <div className="text-xs text-white/50 space-y-1">
              <div className="flex justify-between"><span>Compression ratio</span><strong className="text-white">{Math.round(COMPRESSION_RATIO * 100)}%</strong></div>
              <div className="flex justify-between"><span>Pi management overhead</span><strong className="text-white">0.5 hr/node/mo</strong></div>
              <div className="flex justify-between"><span>Silicon management</span><strong className="text-white">0.08 hr/server/mo</strong></div>
              <div className="flex justify-between"><span>Raw monthly data</span><strong className="text-white">{fmtGB(rawGB)}</strong></div>
            </div>
          </div>
        </div>

        {/* Water · Air · Power parameters */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-5">
          <h2 className="text-sm font-bold text-white/80 uppercase tracking-widest flex items-center gap-2">
            <Droplets className="w-4 h-4 text-blue-400" /> Water · Air · Power
          </h2>
          <SliderInput label="Pi deployment PUE" value={puePi} min={1.0} max={1.3} step={0.01}
            onChange={setPuePi} format={v => v.toFixed(2)}
            hint="Power Usage Effectiveness — Pi passive cooling ≈ 1.05" />
          <SliderInput label="Silicon edge PUE" value={pueSi} min={1.0} max={2.0} step={0.05}
            onChange={setPueSi} format={v => v.toFixed(2)}
            hint="Edge rack with active air cooling ≈ 1.3–1.5" />
          <SliderInput label="Silicon cooling WUE" value={wueSi} min={0} max={5} step={0.1}
            onChange={setWueSi} format={v => `${v.toFixed(1)} L/kWh`}
            hint="Water Usage Effectiveness — air-cooled edge ≈ 0.5–2.0 L/kWh" />
          <SliderInput label="Water cost" value={waterCostPerM3} min={0.5} max={15} step={0.5}
            onChange={setWaterCostPerM3} format={v => `$${v.toFixed(2)}/m³`}
            hint="Municipal average $3–6 · Industrial $1–4 · Arid regions $8–15" />

          <div className="bg-blue-950/30 border border-blue-700/30 rounded-xl p-3 space-y-1.5">
            <div className="text-xs text-white/50 space-y-1">
              <div className="flex justify-between"><span>Pi water usage (passive)</span><strong className="text-white">0.05 L/kWh</strong></div>
              <div className="flex justify-between"><span>Grid CO₂ intensity</span><strong className="text-white">0.386 kg/kWh</strong></div>
              <div className="flex justify-between"><span>Pi total facility kWh/mo</span><strong className="text-white">{fmtKwh(rA.facilityKwh)}</strong></div>
              <div className="flex justify-between"><span>Silicon facility kWh/mo</span><strong className="text-white">{fmtKwh(rB.facilityKwh)}</strong></div>
            </div>
          </div>
        </div>
      </div>

      {/* Summary banner */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Pi Cluster / mo",    val: fmt$(rA.monthlyTotal), sub: fmt$(rA.year3TCO) + " 3yr", color: "text-blue-300" },
          { label: "Silicon Edge / mo",   val: fmt$(rB.monthlyTotal), sub: fmt$(rB.year3TCO) + " 3yr", color: "text-violet-300" },
          { label: "Hybrid / mo",         val: fmt$(rC.monthlyTotal), sub: fmt$(rC.year3TCO) + " 3yr", color: "text-emerald-300" },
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
          <ResultCard key={cfg.name} cfg={cfg} res={results[i]} baseline={rA} isBest={results[i].year3TCO === bestTCO} />
        ))}
      </div>

      {/* Scenario comparison panel */}
      {bothSaved && (
        <ScenarioComparePanel scA={scA!} scB={scB!} onClearA={() => clearScenario(0)} onClearB={() => clearScenario(1)} />
      )}

      {/* ── Water · Air · Power savings panel ── */}
      <div className="bg-gradient-to-br from-blue-950/40 to-cyan-950/30 border border-blue-700/30 rounded-2xl p-6 space-y-5">
        <h2 className="text-sm font-bold text-blue-300 uppercase tracking-widest flex items-center gap-2">
          <Droplets className="w-4 h-4" /><Wind className="w-4 h-4" /><Flame className="w-4 h-4 text-orange-400" />
          Water · Air · Power Savings (Silicon vs Pi baseline)
        </h2>

        {/* 3-col savings overview */}
        <div className="grid grid-cols-3 gap-4 text-center">
          {[
            {
              icon: <Flame className="w-5 h-5 text-orange-400" />,
              label: "Peak power delta",
              val: fmtW(Math.abs(rA.peakWatts - rB.peakWatts)),
              sub: rA.peakWatts > rB.peakWatts
                ? `Silicon uses ${fmtW(rA.peakWatts - rB.peakWatts)} less` : `Pi uses ${fmtW(rB.peakWatts - rA.peakWatts)} less`,
              color: "text-orange-300",
            },
            {
              icon: <Wind className="w-5 h-5 text-cyan-400" />,
              label: "Cooling kWh saved/mo",
              val: fmtKwh(Math.max(0, rA.coolingKwh - rB.coolingKwh)),
              sub: `Pi: ${fmtKwh(rA.coolingKwh)} · Si: ${fmtKwh(rB.coolingKwh)}`,
              color: "text-cyan-300",
            },
            {
              icon: <Droplets className="w-5 h-5 text-blue-400" />,
              label: "Water delta/mo",
              val: fmtL(Math.abs(rA.waterLitersPerMonth - rB.waterLitersPerMonth)),
              sub: rB.waterLitersPerMonth > rA.waterLitersPerMonth
                ? `Silicon uses ${fmtL(rB.waterLitersPerMonth - rA.waterLitersPerMonth)} more`
                : `Silicon uses ${fmtL(rA.waterLitersPerMonth - rB.waterLitersPerMonth)} less`,
              color: "text-blue-300",
            },
          ].map(m => (
            <div key={m.label} className="bg-white/5 rounded-xl p-4">
              <div className="flex justify-center mb-2">{m.icon}</div>
              <div className={`text-2xl font-bold ${m.color}`}>{m.val}</div>
              <div className="text-xs text-white/50 mt-1">{m.label}</div>
              <div className="text-[10px] text-white/30 mt-1">{m.sub}</div>
            </div>
          ))}
        </div>

        {/* Detailed per-config table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-white/40 uppercase tracking-widest border-b border-white/10">
                <th className="text-left py-2 pr-4">Config</th>
                <th className="text-right py-2 px-3">Peak (W)</th>
                <th className="text-right py-2 px-3">IT kWh/mo</th>
                <th className="text-right py-2 px-3">Cooling kWh</th>
                <th className="text-right py-2 px-3">Facility kWh</th>
                <th className="text-right py-2 px-3">Cooling $/mo</th>
                <th className="text-right py-2 px-3">Demand $/mo</th>
                <th className="text-right py-2 px-3">Water/mo</th>
                <th className="text-right py-2 px-3">Water $/mo</th>
                <th className="text-right py-2 px-3">CO₂/mo</th>
              </tr>
            </thead>
            <tbody>
              {[
                { label: "Pi Cluster Only",          r: rA, accent: "text-blue-300" },
                { label: "Silicon Edge Only",         r: rB, accent: "text-violet-300" },
                { label: "Hybrid (Si Hub + Pi)",      r: rC, accent: "text-emerald-300" },
              ].map(({ label, r, accent }) => (
                <tr key={label} className="border-b border-white/5">
                  <td className={`py-2 pr-4 font-semibold ${accent}`}>{label}</td>
                  <td className="text-right py-2 px-3 text-white/80">{fmtW(r.peakWatts)}</td>
                  <td className="text-right py-2 px-3 text-white/80">{fmtKwh(r.powerKwh)}</td>
                  <td className="text-right py-2 px-3 text-cyan-300">{fmtKwh(r.coolingKwh)}</td>
                  <td className="text-right py-2 px-3 text-white/80">{fmtKwh(r.facilityKwh)}</td>
                  <td className="text-right py-2 px-3 text-amber-300">{fmt$(r.coolingCost)}</td>
                  <td className="text-right py-2 px-3 text-orange-300">{fmt$(r.demandCharge)}</td>
                  <td className="text-right py-2 px-3 text-blue-300">{fmtL(r.waterLitersPerMonth)}</td>
                  <td className="text-right py-2 px-3 text-blue-200">{fmt$(r.waterCostPerMonth)}</td>
                  <td className={`text-right py-2 px-3 ${r.co2KgPerMonth < rA.co2KgPerMonth ? "text-emerald-400" : "text-white/80"}`}>
                    {r.co2KgPerMonth.toFixed(1)} kg
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-[10px] text-white/25">
          Cooling WUE applies facility-level water use effectiveness to Silicon deployment. Pi passive cooling modeled at 0.05 L/kWh.
          PUE applied to nameplate IT watts. Demand charge on peak draw at nameplate.
        </p>
      </div>

      {/* Power efficiency table */}
      <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
        <h2 className="text-sm font-bold text-white/80 uppercase tracking-widest mb-4 flex items-center gap-2">
          <Zap className="w-4 h-4 text-amber-400" /> Power Efficiency — GB governed per kWh/month
        </h2>
        <div className="grid grid-cols-3 gap-4 text-center">
          {[
            { label: "Pi Cluster",   val: effA, color: "text-blue-300",    note: "No compression · passive cooling" },
            { label: "Silicon Edge", val: effB, color: "text-violet-300",  note: `${Math.round(COMPRESSION_RATIO * 100)}% compression · PUE ${pueSi.toFixed(2)}` },
            { label: "Hybrid",       val: effC, color: "text-emerald-300", note: `${Math.round(COMPRESSION_RATIO * 100)}% compression · blended PUE` },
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
          <TrendingDown className="w-4 h-4" /> Environmental Impact (facility-level, vs Pi-only baseline)
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div>
            <div className="text-white/50 text-xs">Silicon — CO₂ saved/mo</div>
            <div className="text-xl font-bold text-emerald-300 mt-0.5">{(rA.co2KgPerMonth - rB.co2KgPerMonth).toFixed(1)} kg</div>
            <div className="text-xs text-white/35">{((rA.co2KgPerMonth - rB.co2KgPerMonth) * 12).toFixed(0)} kg/year</div>
          </div>
          <div>
            <div className="text-white/50 text-xs">Bandwidth saved (compression)</div>
            <div className="text-xl font-bold text-sky-300 mt-0.5">{fmtGB(rA.rawGB - rB.compressedGB)}/mo</div>
            <div className="text-xs text-white/35">{Math.round(COMPRESSION_RATIO * 100)}% reduction on the wire</div>
          </div>
          <div>
            <div className="text-white/50 text-xs">Pi facility CO₂/mo</div>
            <div className="text-xl font-bold text-white/80 mt-0.5">{rA.co2KgPerMonth.toFixed(1)} kg</div>
            <div className="text-xs text-white/35">incl. PUE {puePi.toFixed(2)} overhead</div>
          </div>
          <div>
            <div className="text-white/50 text-xs">Silicon facility CO₂/mo</div>
            <div className="text-xl font-bold text-white/80 mt-0.5">{rB.co2KgPerMonth.toFixed(1)} kg</div>
            <div className="text-xs text-white/35">incl. PUE {pueSi.toFixed(2)} overhead</div>
          </div>
        </div>
      </div>

      <p className="text-[11px] text-white/25 text-center">
        * Nucleus + AI Governor compression measured at 82%. PUE/WUE values adjustable above.
        CO₂ at US avg 0.386 kg/kWh applied to full facility load. All figures are estimates — actual results
        depend on sensor data characteristics, workload mix, cooling infrastructure, and local utility rates.
      </p>
    </div>
  );
}
