import { useState, useMemo } from "react";
import { Waves, Info, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

// ─── Darcy-Weisbach pressure drop ──────────────────────────────────────────
// ΔP = f × (L/D) × (ρ × v² / 2)
// Churchill (1977) friction factor for all regimes

function churchillFriction(Re: number, relRoughness: number): number {
  const A = Math.pow(2.457 * Math.log(1 / ((7 / Re) ** 0.9 + 0.27 * relRoughness)), 16);
  const B = Math.pow(37530 / Re, 16);
  return 8 * Math.pow((8 / Re) ** 12 + 1 / (A + B) ** 1.5, 1 / 12);
}

function fmt3(v: number) { return v.toFixed(3); }
function fmt2(v: number) { return v.toFixed(2); }
function fmt1(v: number) { return v.toFixed(1); }

// Fluid presets (at ~20°C unless noted)
const FLUIDS: Record<string, { label: string; rho: number; mu: number; category: string }> = {
  water_20:     { label: "Water 20°C", rho: 998.2, mu: 1.002e-3, category: "Liquid" },
  water_60:     { label: "Water 60°C", rho: 983.2, mu: 0.467e-3, category: "Liquid" },
  crude_oil:    { label: "Crude Oil (30° API)", rho: 876, mu: 15e-3, category: "Liquid" },
  diesel:       { label: "Diesel / No.2 Fuel Oil", rho: 850, mu: 3e-3, category: "Liquid" },
  gasoline:     { label: "Gasoline", rho: 740, mu: 0.5e-3, category: "Liquid" },
  glycol_50:    { label: "50% Glycol/Water", rho: 1067, mu: 5.5e-3, category: "Liquid" },
  nat_gas:      { label: "Natural Gas (SG 0.65, 15°C)", rho: 0.78, mu: 1.1e-5, category: "Gas" },
  air_20:       { label: "Air 20°C", rho: 1.204, mu: 1.81e-5, category: "Gas" },
  steam_sat:    { label: "Steam (saturated 150°C)", rho: 2.547, mu: 1.43e-5, category: "Gas" },
};

// Pipe material roughness (mm)
const MATERIALS: Record<string, { label: string; e: number }> = {
  steel_new:     { label: "Carbon Steel — New", e: 0.046 },
  steel_used:    { label: "Carbon Steel — Used/Slightly Corroded", e: 0.15 },
  steel_corroded:{ label: "Carbon Steel — Heavily Corroded", e: 1.5 },
  ss:            { label: "Stainless Steel", e: 0.015 },
  galv:          { label: "Galvanized Steel", e: 0.15 },
  pvc:           { label: "PVC / HDPE", e: 0.0015 },
  cast_iron:     { label: "Cast Iron", e: 0.26 },
  fiberglass:    { label: "Fiberglass (FRP/GRE)", e: 0.005 },
};

export default function PipelinePressureDrop() {
  const params = useCalcParams();
  const [fluidKey,    setFluidKey]    = useState(params.fluid ?? "water_20");
  const [matKey,      setMatKey]      = useState(params.material ?? "steel_new");
  const [diameter,    setDiameter]    = useState(params.diameter ?? "");
  const [length,      setLength]      = useState(params.length ?? "");
  const [flowRate,    setFlowRate]    = useState(params.flow_rate ?? "");
  const [fittingPct,  setFittingPct]  = useState(params.fitting_pct ?? "0");
  const [linePress,   setLinePress]   = useState(params.line_press ?? "");
  const [units,       setUnits]       = useState<"si" | "us">("us");
  const [showRef,     setShowRef]     = useState(false);

  const fluid = FLUIDS[fluidKey];
  const mat   = MATERIALS[matKey];

  const r = useMemo(() => {
    const d_raw   = parseFloat(diameter)   || 0;
    const L_raw   = parseFloat(length)     || 0;
    const Q_raw   = parseFloat(flowRate)   || 0;
    const fitPct  = parseFloat(fittingPct) || 0;
    if (d_raw <= 0 || L_raw <= 0 || Q_raw <= 0) return null;

    // Convert inputs to SI (m, m, m³/s)
    const D_m   = units === "us" ? d_raw * 0.0254 : d_raw / 1000;        // inches→m or mm→m
    const L_m   = units === "us" ? L_raw * 0.3048 : L_raw;               // ft→m or m
    const L_eff = L_m * (1 + fitPct / 100);                               // effective length including fittings
    const Q_m3s = units === "us" ? Q_raw * 6.309e-5 : Q_raw / 3600;     // GPM→m³/s or m³/h→m³/s

    const A      = Math.PI / 4 * D_m * D_m;
    const v      = Q_m3s / A;                    // m/s
    const Re     = fluid.rho * v * D_m / fluid.mu;
    const relR   = mat.e / 1000 / D_m;           // dimensionless
    const f      = Re > 0 ? churchillFriction(Re, relR) : 0;
    const dP_Pa  = f * (L_eff / D_m) * (fluid.rho * v * v / 2);   // Pa — on effective length
    const dP_psi = dP_Pa * 1.4504e-4;
    const dP_kPa = dP_Pa / 1000;
    const dP_bar = dP_Pa / 1e5;

    const regime  = Re < 2300 ? "Laminar" : Re < 4000 ? "Transitional" : "Turbulent";
    const v_fps   = v * 3.2808;

    // Velocity check thresholds
    const vMax = fluid.category === "Gas" ? 30 : 3.0;   // m/s
    const vWarn = v > vMax;

    // Gas compressibility check — Darcy-Weisbach uses incompressible assumption.
    // Valid only when ΔP/P_inlet < ~10% for gas. Warn when exceeded.
    let compressWarn = false;
    if (fluid.category === "Gas" && linePress !== "") {
      const P_gauge_psi = parseFloat(linePress) || 0;
      const P_abs_Pa = (P_gauge_psi + 14.696) * 6894.76;  // psia → Pa
      if (P_abs_Pa > 0 && dP_Pa / P_abs_Pa > 0.10) {
        compressWarn = true;
      }
    }

    return { v, v_fps, Re, f, dP_Pa, dP_psi, dP_kPa, dP_bar, regime, relR, vWarn, vMax, L_eff, L_m, fitPct, compressWarn };
  }, [diameter, length, flowRate, fittingPct, linePress, units, fluidKey, matKey, fluid, mat]);

  return (
    <>
      <SiteMeta
        title="Pipeline Pressure Drop Calculator — Darcy-Weisbach | Kojie.works"
        description="Calculate pipeline pressure drop using Darcy-Weisbach with Churchill friction factor. Supports liquids, gases, crude oil, natural gas, steam. Licensed O&G engineering tool."
        canonical={`${BASE_URL}/pipeline-pressure-drop`}
      />
      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <Waves className="w-3.5 h-3.5 text-primary" />
              Oil & Gas / Process
            </div>
            <h1 className="text-3xl font-bold">Pipeline Pressure Drop</h1>
            <p className="text-muted-foreground">Darcy-Weisbach equation with Churchill friction factor (valid from laminar to fully turbulent). Used for oil, gas, water, steam, and process piping systems.</p>
          </div>

          {/* Unit toggle */}
          <div className="flex gap-2 items-center">
            <span className="text-sm text-muted-foreground">Units:</span>
            {(["us", "si"] as const).map(u => (
              <button key={u} onClick={() => setUnits(u)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${units === u ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>
                {u === "us" ? "US (in, ft, GPM)" : "SI (mm, m, m³/h)"}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 space-y-5">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Pipe & Flow Inputs</h2>

            {/* Fluid select */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-sm font-medium">Fluid</label>
                <select value={fluidKey} onChange={e => setFluidKey(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                  {Object.entries(FLUIDS).map(([k, f]) => (
                    <option key={k} value={k}>{f.label} ({f.category})</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Pipe Material</label>
                <select value={matKey} onChange={e => setMatKey(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                  {Object.entries(MATERIALS).map(([k, m]) => (
                    <option key={k} value={k}>{m.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                { label: `Internal Diameter (${units === "us" ? "inches" : "mm"})`, val: diameter, set: setDiameter, hint: "Pipe internal diameter" },
                { label: `Pipe Length (${units === "us" ? "feet" : "meters"})`,    val: length,   set: setLength,   hint: "Straight pipe length (fittings handled separately below)" },
                { label: `Flow Rate (${units === "us" ? "GPM" : "m³/h"})`,         val: flowRate, set: setFlowRate, hint: "Volumetric flow rate" },
                { label: "Fitting Losses (% of pipe length equivalent)", val: fittingPct, set: setFittingPct, hint: "Adds equivalent length for valves/fittings. 0 = straight pipe only. Typical: 10–30% for process piping, 20–50% for complex headers." },
                { label: "Line Pressure (psig) [optional — gas compressibility check]", val: linePress, set: setLinePress, hint: "Gas only. If entered, warns when ΔP/P exceeds 10% (limit of incompressible assumption)." },
              ].map(({ label, val, set, hint }) => (
                <div key={label} className="space-y-1">
                  <label className="text-sm font-medium">{label}</label>
                  <p className="text-xs text-muted-foreground">{hint}</p>
                  <input value={val} onChange={e => set(e.target.value)} placeholder="0"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                </div>
              ))}
            </div>
          </div>

          {r && (
            <div className="space-y-4">
              {r.compressWarn && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300 flex gap-2">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                  <span><strong className="text-red-200">Gas compressibility warning:</strong> Calculated ΔP exceeds 10% of inlet pressure. The Darcy-Weisbach equation uses incompressible flow assumption, which is only valid when ΔP/P_inlet &lt; 10%. For this operating condition, use a step-calculation method (Panhandle, Weymouth, or AGA equations) that accounts for changing gas density along the pipeline.</span>
                </div>
              )}
              {r.vWarn && (
                <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-400 flex items-center gap-2">
                  <Info className="w-4 h-4 shrink-0" />
                  Velocity {fmt1(r.v)} m/s exceeds typical maximum of {r.vMax} m/s for this fluid type. Consider a larger diameter.
                </div>
              )}
              {r.fitPct > 0 && (
                <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 px-4 py-3 text-xs text-blue-400 flex items-center gap-2">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  Effective length = {units === "us" ? fmt2(r.L_eff / 0.3048) : fmt2(r.L_eff)} {units === "us" ? "ft" : "m"} (straight pipe + {r.fitPct}% fitting allowance). Pressure drop calculated on full effective length.
                </div>
              )}

              {/* Main result */}
              <div className="rounded-2xl border border-primary/30 bg-primary/5 p-6">
                <p className="text-xs uppercase tracking-wider text-muted-foreground font-mono mb-1">Pressure Drop</p>
                <div className="flex flex-wrap gap-6">
                  <div><p className="text-4xl font-bold font-mono text-primary">{fmt2(r.dP_psi)} <span className="text-xl">psi</span></p></div>
                  <div><p className="text-4xl font-bold font-mono text-primary">{fmt2(r.dP_kPa)} <span className="text-xl">kPa</span></p></div>
                  <div><p className="text-2xl font-bold font-mono text-muted-foreground">{fmt3(r.dP_bar)} <span className="text-base">bar</span></p></div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { label: "Velocity",              value: `${fmt2(r.v)} m/s`,      sub: `${fmt1(r.v_fps)} ft/s` },
                  { label: "Reynolds Number",       value: r.Re.toExponential(3),  sub: r.regime },
                  { label: "Darcy Friction Factor", value: fmt3(r.f),              sub: "Churchill (1977) correlation" },
                  { label: "Relative Roughness",    value: r.relR.toExponential(3), sub: `ε/D = ${mat.e}mm roughness ÷ bore` },
                  { label: "Pressure Drop",         value: `${fmt3(r.dP_bar)} bar`, sub: `${fmt2(r.dP_psi)} psi / ${fmt2(r.dP_kPa)} kPa` },
                  { label: "Flow Regime",           value: r.regime,               sub: r.Re < 2300 ? "f = 64/Re" : r.Re < 4000 ? "Use caution" : "Colebrook-White valid" },
                ].map(m => (
                  <div key={m.label} className="rounded-xl border border-border bg-card p-4">
                    <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className="text-sm font-bold font-mono text-foreground mt-1">{m.value}</p>
                    <p className="text-[13px] text-muted-foreground mt-0.5">{m.sub}</p>
                  </div>
                ))}
              </div>

              <SaveToProject
                tool="pipeline-pressure-drop"
                toolLabel="Pipeline Pressure Drop Calculator"
                inputs={{ diameter, length, flowRate, fluid: fluid.label, material: mat.label, units }}
                outputs={{ dP_psi: r.dP_psi, dP_kPa: r.dP_kPa, velocity_ms: r.v, Re: r.Re, regime: r.regime }}
              />
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Darcy-Weisbach Reference</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-2">
                <p><span className="text-foreground font-mono">ΔP = f × (L/D) × (ρv²/2)</span> — Darcy-Weisbach equation</p>
                <p>Friction factor uses Churchill (1977) correlation valid for all Reynolds numbers (laminar, transitional, turbulent). Use the Fitting Losses field above to add equivalent length for valves and fittings (10–30% typical for process piping, 20–50% for complex headers). For compressible gas flows &gt;10% pressure drop, use step-calculation method (Panhandle, Weymouth, or AGA equations).</p>
                <p>Standards: ASME B31.3 (Process Piping), API RP 14E (O&G Production), Crane Technical Paper 410.</p>
              </div>
            )}
          </div>

        </div>
      </div>
    </>
  );
}
