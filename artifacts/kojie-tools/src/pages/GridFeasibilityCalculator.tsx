import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import {
  Zap, CheckCircle2, AlertTriangle, XCircle,
  ChevronRight, ExternalLink, Info, Activity,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}dc-grid-feasibility`;

/* ─── Types ─────────────────────────────────────────────────────────────── */
type ScoreLevel = "green" | "yellow" | "red" | "na";

interface ScoreDim {
  label: string;
  value: string;
  level: ScoreLevel;
  note: string;
}

interface Results {
  totalKw: number;
  totalKva: number;
  totalMva: number;
  kvar: number;
  peakKw: number;
  gridUtilPct: number;
  voltDropPct: number;
  faultKa: number;
  pfCorrKvar: number;
  harmonicLevel: "low" | "moderate" | "high";
  dims: ScoreDim[];
  verdict: "FEASIBLE" | "CONDITIONAL" | "NOT FEASIBLE";
  verdictColor: "green" | "yellow" | "red";
  xfmrKva: number;
  xfmrStdKva: number;
}

/* ─── Constants ─────────────────────────────────────────────────────────── */
const XFMR_STANDARD_KVA = [
  300, 500, 750, 1000, 1500, 2000, 2500, 3750, 5000,
  7500, 10000, 12500, 15000, 20000, 25000, 30000
];

function nextStdKva(kva: number) {
  return XFMR_STANDARD_KVA.find(s => s >= kva) ?? Math.ceil(kva * 1.25 / 500) * 500;
}

function scoreColor(level: ScoreLevel): string {
  if (level === "green")  return "text-green-400";
  if (level === "yellow") return "text-yellow-400";
  if (level === "red")    return "text-red-400";
  return "text-muted-foreground";
}
function scoreBg(level: ScoreLevel): string {
  if (level === "green")  return "border-green-500/30 bg-green-500/5";
  if (level === "yellow") return "border-yellow-500/30 bg-yellow-500/5";
  if (level === "red")    return "border-red-500/30 bg-red-500/5";
  return "border-border bg-card/50";
}
function scoreIcon(level: ScoreLevel) {
  if (level === "green")  return <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" />;
  if (level === "yellow") return <AlertTriangle className="w-4 h-4 text-yellow-400 flex-shrink-0" />;
  if (level === "red")    return <XCircle className="w-4 h-4 text-red-400 flex-shrink-0" />;
  return <Info className="w-4 h-4 text-muted-foreground flex-shrink-0" />;
}

/* ─── Calculator logic ──────────────────────────────────────────────────── */
function runCalc(
  itKw: number, pue: number, pf: number, upsType: string,
  peakFactor: number, utilityKv: number, substationMva: number,
  faultMva: number, distanceMi: number, connectionType: string,
  xfmrZPct: number, targetPf: number
): Results {
  const totalKw  = itKw * pue;
  const totalKva = totalKw / pf;
  const totalMva = totalKva / 1000;
  const kvar     = totalKva * Math.sin(Math.acos(pf));
  const peakKw   = totalKw * peakFactor;
  const peakMva  = (peakKw / pf) / 1000;

  const gridUtilPct = (peakMva / substationMva) * 100;

  const zPerMile = connectionType === "underground" ? 0.25 : 0.40;
  const voltDropPct = (peakMva * distanceMi * zPerMile * 100) / (utilityKv * utilityKv);

  const faultKa = (faultMva * 1000) / (Math.sqrt(3) * utilityKv);

  const pfCorrKvar = pf < targetPf
    ? totalKw * (Math.tan(Math.acos(pf)) - Math.tan(Math.acos(targetPf)))
    : 0;

  const harmonicLevel: "low" | "moderate" | "high" =
    upsType === "active" ? "low" : upsType === "12pulse" ? "moderate" : "high";

  const xfmrKva    = totalKva * 1.25;
  const xfmrStdKva = nextStdKva(xfmrKva);

  const dims: ScoreDim[] = [];

  const capLevel: ScoreLevel =
    gridUtilPct < 60 ? "green" : gridUtilPct < 80 ? "yellow" : "red";
  dims.push({
    label: "Grid Capacity",
    value: `${gridUtilPct.toFixed(1)}% of substation`,
    level: capLevel,
    note: capLevel === "green"
      ? "Adequate headroom — this substation can absorb your load."
      : capLevel === "yellow"
        ? "Approaching capacity. Coordinate with utility for load-flow study."
        : "Substation at or over capacity. Utility upgrade or alternate POI required.",
  });

  const vdLevel: ScoreLevel =
    voltDropPct < 3 ? "green" : voltDropPct < 5 ? "yellow" : "red";
  dims.push({
    label: "Voltage Profile",
    value: `~${voltDropPct.toFixed(2)}% drop at POI`,
    level: vdLevel,
    note: vdLevel === "green"
      ? "Voltage drop within NEC/ANSI limits."
      : vdLevel === "yellow"
        ? "Borderline. Consider capacitor bank or tap changer at substation."
        : "Excessive voltage drop. Requires feeder upgrade, additional transformer tap, or STATCOM.",
  });

  const scLevel: ScoreLevel =
    faultKa < 35 ? "green" : faultKa < 65 ? "yellow" : "red";
  dims.push({
    label: "Short Circuit Adequacy",
    value: `${faultKa.toFixed(1)} kA fault @ POI`,
    level: scLevel,
    note: scLevel === "green"
      ? "Fault level within standard equipment withstand ratings."
      : scLevel === "yellow"
        ? "High fault level — specify switchgear rated ≥65 kA. Verify arc flash study required."
        : "Extreme fault level. Current-limiting reactors or high-impedance transformers needed.",
  });

  const pfLevel: ScoreLevel =
    pf >= 0.95 ? "green" : pf >= 0.90 ? "yellow" : "red";
  dims.push({
    label: "Power Factor Compliance",
    value: pf >= targetPf ? `${(pf * 100).toFixed(0)}% PF — compliant` : `${(pf * 100).toFixed(0)}% PF — correction needed`,
    level: pfLevel,
    note: pfLevel === "green"
      ? "Power factor meets typical utility minimum of 0.95."
      : pfLevel === "yellow"
        ? `Add ${pfCorrKvar > 0 ? pfCorrKvar.toFixed(0) + " kVAR" : "capacitor banks"} to reach ${(targetPf * 100).toFixed(0)}% PF target.`
        : `Significant reactive demand. ${pfCorrKvar.toFixed(0)} kVAR correction required. Utility may assess demand charges.`,
  });

  const harmLevel: ScoreLevel =
    harmonicLevel === "low" ? "green" : harmonicLevel === "moderate" ? "yellow" : "red";
  dims.push({
    label: "Harmonic Compliance (IEEE 519)",
    value: harmonicLevel === "low" ? "Low THD (≤5%)" : harmonicLevel === "moderate" ? "Moderate THD (~8–12%)" : "High THD (~20–30%)",
    level: harmLevel,
    note: harmonicLevel === "low"
      ? "Active PFC topology keeps harmonics within IEEE 519 limits at the PCC."
      : harmonicLevel === "moderate"
        ? "12-pulse rectifiers reduce harmonics but a harmonic load flow study is recommended."
        : "6-pulse UPS topology produces significant harmonics. Passive/active filters or 12-pulse transformer required for IEEE 519 compliance.",
  });

  const redCount    = dims.filter(d => d.level === "red").length;
  const yellowCount = dims.filter(d => d.level === "yellow").length;

  const verdict: "FEASIBLE" | "CONDITIONAL" | "NOT FEASIBLE" =
    redCount > 0 ? "NOT FEASIBLE" : yellowCount > 0 ? "CONDITIONAL" : "FEASIBLE";
  const verdictColor: "green" | "yellow" | "red" =
    verdict === "FEASIBLE" ? "green" : verdict === "CONDITIONAL" ? "yellow" : "red";

  return {
    totalKw, totalKva, totalMva, kvar, peakKw,
    gridUtilPct, voltDropPct, faultKa, pfCorrKvar,
    harmonicLevel, dims, verdict, verdictColor,
    xfmrKva, xfmrStdKva,
  };
}

/* ─── Component ─────────────────────────────────────────────────────────── */
export default function GridFeasibilityCalculator() {
  const [itKw,         setItKw]         = useState("");
  const [pue,          setPue]          = useState("1.4");
  const [pf,           setPf]           = useState("0.92");
  const [upsType,      setUpsType]      = useState("6pulse");
  const [peakFactor,   setPeakFactor]   = useState("1.15");
  const [utilityKv,    setUtilityKv]    = useState("13.8");
  const [substationMva,setSubMva]       = useState("");
  const [faultMva,     setFaultMva]     = useState("");
  const [distanceMi,   setDistanceMi]   = useState("");
  const [connType,     setConnType]     = useState("overhead");
  const [xfmrZPct,     setXfmrZPct]    = useState("5.75");
  const [targetPf,     setTargetPf]     = useState("0.95");

  const [result, setResult] = useState<Results | null>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const it    = parseFloat(itKw);
    const pueV  = parseFloat(pue);
    const pfV   = parseFloat(pf);
    const peak  = parseFloat(peakFactor);
    const kv    = parseFloat(utilityKv);
    const subMv = parseFloat(substationMva);
    const fltMv = parseFloat(faultMva);
    const dist  = parseFloat(distanceMi);
    const xz    = parseFloat(xfmrZPct);
    const tpf   = parseFloat(targetPf);

    if (isNaN(it) || it <= 0)   { setError("Enter a valid IT load (kW)."); return; }
    if (isNaN(pueV) || pueV < 1){ setError("PUE must be ≥ 1.0."); return; }
    if (isNaN(pfV) || pfV <= 0 || pfV > 1) { setError("Power factor must be 0.1–1.0."); return; }
    if (isNaN(kv) || kv <= 0)   { setError("Enter a valid utility voltage (kV)."); return; }
    if (isNaN(subMv) || subMv <= 0) { setError("Enter the substation available capacity (MVA)."); return; }
    if (isNaN(fltMv) || fltMv <= 0) { setError("Enter the utility fault capacity at POI (MVA)."); return; }
    if (isNaN(dist) || dist < 0)    { setError("Enter distance from substation (miles)."); return; }

    setResult(runCalc(it, pueV, pfV, upsType, peak, kv, subMv, fltMv, dist, connType, xz, tpf));
  }

  const verdictBg = result
    ? result.verdictColor === "green"  ? "border-green-500/40 bg-green-500/10"
    : result.verdictColor === "yellow" ? "border-yellow-500/40 bg-yellow-500/10"
    : "border-red-500/40 bg-red-500/10"
    : "";
  const verdictText = result
    ? result.verdictColor === "green"  ? "text-green-400"
    : result.verdictColor === "yellow" ? "text-yellow-400"
    : "text-red-400"
    : "";

  const pfCorrUrl = result
    ? `${BASE}power-factor-correction?kw=${result.totalKw.toFixed(0)}&pf=${pf}&target=${targetPf}`
    : `${BASE}power-factor-correction`;
  const faultUrl = result
    ? `${BASE}fault-current-calculator?kv=${utilityKv}&mva=${faultMva}`
    : `${BASE}fault-current-calculator`;
  const genUrl = result
    ? `${BASE}generator-sizing-calculator?it=${result.totalKw.toFixed(0)}&pf=${pf}`
    : `${BASE}generator-sizing-calculator`;

  const inputs = {
    "IT Load (kW)": itKw,
    "PUE": pue,
    "Power Factor": pf,
    "UPS Topology": upsType,
    "Peak Demand Factor": peakFactor,
    "Utility Voltage (kV)": utilityKv,
    "Substation Available MVA": substationMva,
    "Fault Capacity at POI (MVA)": faultMva,
    "Distance from Substation (mi)": distanceMi,
    "Connection Type": connType,
    "Transformer Impedance (%)": xfmrZPct,
    "Target Power Factor": targetPf,
  };

  const outputs = result ? {
    "Total Facility Demand (kW)": result.totalKw.toFixed(1),
    "Total Apparent Power (kVA)": result.totalKva.toFixed(1),
    "Total Apparent Power (MVA)": result.totalMva.toFixed(3),
    "Reactive Demand (kVAR)": result.kvar.toFixed(1),
    "Peak Demand (kW)": result.peakKw.toFixed(1),
    "Grid Capacity Utilization (%)": result.gridUtilPct.toFixed(1),
    "Estimated Voltage Drop (%)": result.voltDropPct.toFixed(2),
    "Fault Current at POI (kA)": result.faultKa.toFixed(1),
    "PF Correction Required (kVAR)": result.pfCorrKvar.toFixed(1),
    "Harmonic Level": result.harmonicLevel,
    "Recommended Transformer (std kVA)": result.xfmrStdKva,
    "Feasibility Verdict": result.verdict,
  } : {};

  return (
    <>
      <SiteMeta
        title="Data Center Grid Feasibility Suite — Utility Interconnection Calculator | Kojie Tools"
        description="Determine if your data center can connect to the local power grid. Calculates grid capacity utilization, voltage drop, fault current, power factor compliance, and harmonic assessment — producing a formal Utility Interconnection Feasibility Study."
        canonical={canonical}
        keywords="data center grid connection, utility interconnection study, grid feasibility, power factor compliance, IEEE 519, fault current, voltage drop, substation capacity"
      />

      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-widest">
            <Zap className="w-3.5 h-3.5 text-primary" />
            Data Center · Electrical Engineering
          </div>
          <h1 className="text-2xl font-bold font-display text-foreground">
            Data Center Grid Feasibility Suite
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            The first question for any data center site: <strong className="text-foreground">can you actually get the power?</strong>{" "}
            Enter your facility load profile and utility parameters to receive a formal
            Utility Interconnection Feasibility Study — covering capacity, voltage profile,
            fault levels, power factor, and harmonics.
          </p>
        </div>

        {/* ── SECTION 1: Facility Load Profile ── */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">
            1 · Facility Load Profile
          </h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">IT Load (kW) <span className="text-red-400">*</span></label>
              <input type="number" value={itKw} onChange={e => setItKw(e.target.value)}
                placeholder="e.g. 5000" min="0"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Nameplate IT equipment load</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">PUE Target</label>
              <input type="number" value={pue} onChange={e => setPue(e.target.value)}
                placeholder="1.4" step="0.05" min="1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">1.2 = hyperscale, 1.4–1.6 = typical, 2.0 = older facility</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Estimated Power Factor</label>
              <input type="number" value={pf} onChange={e => setPf(e.target.value)}
                placeholder="0.92" step="0.01" min="0.1" max="1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">0.90–0.95 typical for large UPS loads</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Peak Demand Factor</label>
              <input type="number" value={peakFactor} onChange={e => setPeakFactor(e.target.value)}
                placeholder="1.15" step="0.05" min="1" max="2"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">1.15 = 15% demand surge contingency</p>
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-muted-foreground mb-1">UPS Topology (harmonics)</label>
              <select value={upsType} onChange={e => setUpsType(e.target.value)}
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50">
                <option value="6pulse">6-Pulse Rectifier (standard — high harmonic load, ~25% THD)</option>
                <option value="12pulse">12-Pulse Rectifier (reduced harmonics — ~8–12% THD)</option>
                <option value="active">Active PFC / PWM / IGBT Front-End (low harmonics — ≤5% THD)</option>
              </select>
            </div>
          </div>
        </div>

        {/* ── SECTION 2: Utility Interconnection Parameters ── */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">
              2 · Utility Interconnection Parameters
            </h2>
            <span className="text-[13px] text-muted-foreground">From your utility pre-application study</span>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Utility Service Voltage (kV) <span className="text-red-400">*</span></label>
              <select value={utilityKv} onChange={e => setUtilityKv(e.target.value)}
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50">
                <option value="4.16">4.16 kV</option>
                <option value="12.47">12.47 kV</option>
                <option value="13.2">13.2 kV</option>
                <option value="13.8">13.8 kV (common US distribution)</option>
                <option value="25">25 kV</option>
                <option value="34.5">34.5 kV</option>
                <option value="69">69 kV (sub-transmission)</option>
                <option value="115">115 kV (transmission)</option>
                <option value="138">138 kV (transmission)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Substation Available Capacity (MVA) <span className="text-red-400">*</span></label>
              <input type="number" value={substationMva} onChange={e => setSubMva(e.target.value)}
                placeholder="e.g. 20" min="0"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Remaining headroom on serving substation</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Fault Capacity at POI (MVA) <span className="text-red-400">*</span></label>
              <input type="number" value={faultMva} onChange={e => setFaultMva(e.target.value)}
                placeholder="e.g. 500" min="0"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Three-phase short circuit MVA (from utility interconnection study)</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Distance from Substation (miles) <span className="text-red-400">*</span></label>
              <input type="number" value={distanceMi} onChange={e => setDistanceMi(e.target.value)}
                placeholder="e.g. 2.5" step="0.1" min="0"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-muted-foreground mb-1">Feeder Connection Type</label>
              <select value={connType} onChange={e => setConnType(e.target.value)}
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50">
                <option value="overhead">Overhead Line (~0.40 Ω/mi typical impedance)</option>
                <option value="underground">Underground Cable (~0.25 Ω/mi typical impedance)</option>
              </select>
            </div>
          </div>
        </div>

        {/* ── SECTION 3: Design Parameters ── */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">
            3 · Site Electrical Design Parameters
          </h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Transformer Impedance (%Z)</label>
              <input type="number" value={xfmrZPct} onChange={e => setXfmrZPct(e.target.value)}
                placeholder="5.75" step="0.25" min="1" max="15"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">5.75% standard; higher = lower through-fault current</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Target Power Factor</label>
              <input type="number" value={targetPf} onChange={e => setTargetPf(e.target.value)}
                placeholder="0.95" step="0.01" min="0.5" max="1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Most utilities require ≥ 0.95 lagging</p>
            </div>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl border border-red-500/30 bg-red-500/5 text-red-400 text-sm">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            {error}
          </div>
        )}

        {/* Calculate button */}
        <button
          onClick={calculate}
          className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-primary text-background font-bold text-sm hover:bg-primary/90 transition-colors"
        >
          <Activity className="w-4 h-4" />
          Run Grid Feasibility Analysis
        </button>

        {/* ── RESULTS ── */}
        {result && (
          <div className="space-y-5">
            {/* Verdict banner */}
            <div className={`rounded-xl border p-5 ${verdictBg}`}>
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-1">Interconnection Verdict</p>
                  <p className={`text-3xl font-bold font-display ${verdictText}`}>{result.verdict}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {result.verdict === "FEASIBLE"
                      ? "All five feasibility dimensions pass. This site can proceed to formal utility application."
                      : result.verdict === "CONDITIONAL"
                        ? "One or more dimensions require mitigation. Conditional approval possible with engineering remediation."
                        : "Critical issues identified. Utility upgrade or alternate site selection may be required."}
                  </p>
                </div>
                <div className="text-right space-y-1">
                  <p className="text-xs text-muted-foreground font-mono">Facility Demand</p>
                  <p className="text-xl font-bold text-foreground font-display">{result.totalMva.toFixed(2)} MVA</p>
                  <p className="text-[13px] text-muted-foreground font-mono">{result.totalKw.toFixed(0)} kW @ PUE {pue}</p>
                </div>
              </div>
            </div>

            {/* Demand summary cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Total kW",  val: result.totalKw.toFixed(0),  unit: "kW"   },
                { label: "Total kVA", val: result.totalKva.toFixed(0), unit: "kVA"  },
                { label: "kVAR",      val: result.kvar.toFixed(0),     unit: "kVAR" },
                { label: "Peak kW",   val: result.peakKw.toFixed(0),   unit: "kW"   },
              ].map(c => (
                <div key={c.label} className="rounded-xl border border-border bg-card/60 p-3 text-center">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-1">{c.label}</p>
                  <p className="text-xl font-bold text-primary font-display">{c.val}</p>
                  <p className="text-[13px] text-muted-foreground">{c.unit}</p>
                </div>
              ))}
            </div>

            {/* Scorecard */}
            <div className="space-y-2">
              <h3 className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-widest">Feasibility Scorecard</h3>
              {result.dims.map(d => (
                <div key={d.label} className={`rounded-xl border p-4 ${scoreBg(d.level)}`}>
                  <div className="flex items-start gap-3">
                    {scoreIcon(d.level)}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-bold text-foreground">{d.label}</span>
                        <span className={`text-xs font-mono font-bold ${scoreColor(d.level)}`}>{d.value}</span>
                      </div>
                      <p className="text-[13px] text-muted-foreground mt-0.5 leading-snug">{d.note}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Service Entrance Recommendation */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Service Entrance Recommendation</h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-[13px] text-muted-foreground font-mono uppercase">Required Transformer</p>
                  <p className="font-bold text-foreground">{result.xfmrStdKva.toLocaleString()} kVA</p>
                  <p className="text-[13px] text-muted-foreground">Next standard size ≥ {result.xfmrKva.toFixed(0)} kVA (125% of demand)</p>
                </div>
                <div>
                  <p className="text-[13px] text-muted-foreground font-mono uppercase">Fault Current at POI</p>
                  <p className="font-bold text-foreground">{result.faultKa.toFixed(1)} kA</p>
                  <p className="text-[13px] text-muted-foreground">Spec switchgear with adequate interrupting rating</p>
                </div>
                {result.pfCorrKvar > 0 && (
                  <div className="col-span-2">
                    <p className="text-[13px] text-muted-foreground font-mono uppercase">PF Correction Required</p>
                    <p className="font-bold text-foreground">{result.pfCorrKvar.toFixed(0)} kVAR capacitor bank</p>
                    <p className="text-[13px] text-muted-foreground">To reach {(parseFloat(targetPf) * 100).toFixed(0)}% PF target at service entrance</p>
                  </div>
                )}
              </div>
            </div>

            {/* Connected tools */}
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Connected Tools — Continue Your Study</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { label: "Arc Flash Calculator", desc: "NFPA 70E · PPE category · IEEE 1584", href: `${BASE}arc-flash-calculator` },
                  { label: "Fault Current Calculator", desc: `Available ${result.faultKa.toFixed(1)} kA · NEC 110.9`, href: faultUrl },
                  { label: "Power Factor Correction", desc: result.pfCorrKvar > 0 ? `${result.pfCorrKvar.toFixed(0)} kVAR needed → cap bank sizing` : "Cap bank sizing · kVAR → μF", href: pfCorrUrl },
                  { label: "Generator Sizing", desc: `${result.totalKw.toFixed(0)} kW total load → emergency gen`, href: genUrl },
                  { label: "Voltage Drop Calculator", desc: "Branch + feeder VD · NEC 3%/5% check", href: `${BASE}voltage-drop-calculator` },
                  { label: "Wire Sizing (NEC 310)", desc: "Service entrance conductor sizing", href: `${BASE}wire-sizing-calculator` },
                ].map(t => (
                  <a
                    key={t.label}
                    href={t.href}
                    className="flex items-center justify-between px-3 py-2.5 rounded-lg border border-border bg-card hover:border-primary/40 hover:bg-primary/5 transition-colors group"
                  >
                    <div>
                      <p className="text-xs font-semibold text-foreground">{t.label}</p>
                      <p className="text-[13px] text-muted-foreground">{t.desc}</p>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary transition-colors flex-shrink-0" />
                  </a>
                ))}
              </div>
            </div>

            {/* Regulatory note */}
            <div className="flex gap-2.5 p-3 rounded-xl border border-border bg-muted/30">
              <Info className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0 mt-0.5" />
              <p className="text-[13px] text-muted-foreground leading-relaxed">
                This tool provides a preliminary screening assessment. A formal utility interconnection study, load-flow analysis, 
                and short-circuit study should be commissioned from a licensed Professional Engineer before submitting an 
                interconnection application. References: <span className="font-mono">IEEE 1547-2018</span>, <span className="font-mono">IEEE 519-2022</span>, 
                <span className="font-mono"> ANSI C84.1</span>, utility-specific interconnection tariffs.
              </p>
            </div>

            <SaveToProject
              tool="grid-feasibility-calculator"
              toolLabel="Data Center Grid Feasibility Suite"
              inputs={inputs}
              outputs={outputs}
              resultSummary={`${result.verdict} — ${result.totalMva.toFixed(2)} MVA @ ${utilityKv} kV (${result.gridUtilPct.toFixed(0)}% grid utilization)`}
            />
          </div>
        )}

        {/* Info block (pre-results) */}
        {!result && (
          <div className="rounded-xl border border-border bg-card/40 p-5 space-y-3">
            <h3 className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-widest">What This Suite Covers</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                { icon: <Activity className="w-3.5 h-3.5" />, label: "Grid Capacity", desc: "Demand vs available substation MVA — utilization %" },
                { icon: <Zap className="w-3.5 h-3.5" />, label: "Voltage Profile", desc: "Feeder voltage drop from substation to your POI" },
                { icon: <AlertTriangle className="w-3.5 h-3.5" />, label: "Short Circuit Adequacy", desc: "Fault kA at POI — switchgear withstand rating check" },
                { icon: <CheckCircle2 className="w-3.5 h-3.5" />, label: "Power Factor Compliance", desc: "Reactive demand, kVAR correction, utility PF tariffs" },
                { icon: <ExternalLink className="w-3.5 h-3.5" />, label: "Harmonic Assessment", desc: "UPS topology → THD estimate → IEEE 519 outlook" },
                { icon: <ChevronRight className="w-3.5 h-3.5" />, label: "Service Entrance Design", desc: "Transformer kVA, fault current, links to 6 related tools" },
              ].map(item => (
                <div key={item.label} className="flex items-start gap-2.5">
                  <div className="text-primary mt-0.5">{item.icon}</div>
                  <div>
                    <p className="text-xs font-semibold text-foreground">{item.label}</p>
                    <p className="text-[13px] text-muted-foreground">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
