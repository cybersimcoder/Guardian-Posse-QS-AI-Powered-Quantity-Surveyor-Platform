import { useState, useMemo } from "react";
import { Droplets, ChevronDown, ChevronUp, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

// ─── DP Flow — ISO 5167 / ASME MFC orifice plate ──────────────────────────
// Q (m³/s) = Cd × ε × (π/4) × d² × √(2ΔP/ρ) / √(1 - β⁴)
// Cd = 0.6101 (sharp-edge orifice, β 0.2–0.75)
// β = d/D (diameter ratio)
// ε = 1.0 for liquids

const Cd = 0.6101; // ISO 5167 sharp-edge orifice discharge coefficient

// Fluid density at standard conditions (kg/m³)
const FLUIDS: Record<string, { label: string; density: number; unit: string; viscosity: number }> = {
  water_20: { label: "Water 20°C (68°F)", density: 998.2, unit: "m³/h", viscosity: 1.002e-3 },
  water_60: { label: "Water 60°C (140°F)", density: 983.2, unit: "m³/h", viscosity: 0.467e-3 },
  water_100: { label: "Water 100°C (212°F)", density: 958.4, unit: "m³/h", viscosity: 0.282e-3 },
  air_std: { label: "Air — Standard (20°C, 1 atm)", density: 1.204, unit: "Nm³/h", viscosity: 1.81e-5 },
  steam_100: { label: "Steam — Saturated 100°C", density: 0.598, unit: "kg/h", viscosity: 1.21e-5 },
  steam_150: { label: "Steam — Saturated 150°C", density: 2.547, unit: "kg/h", viscosity: 1.43e-5 },
  natgas: { label: "Natural Gas (SG 0.6)", density: 0.72, unit: "Nm³/h", viscosity: 1.1e-5 },
};

// DP unit conversion to Pa
const DP_UNITS: Record<string, { label: string; toPa: number }> = {
  inH2O: { label: "inH₂O (inches water column)", toPa: 249.089 },
  kPa:   { label: "kPa (kilopascal)", toPa: 1000 },
  psi:   { label: "psi (pounds per square inch)", toPa: 6894.76 },
  mbar:  { label: "mbar (millibar)", toPa: 100 },
  bar:   { label: "bar", toPa: 100000 },
  Pa:    { label: "Pa (pascal)", toPa: 1 },
};

function flowFromDP(dp_Pa: number, D_m: number, d_m: number, rho: number): number {
  const beta = d_m / D_m;
  const A_orifice = Math.PI / 4 * d_m * d_m;
  const E = 1 / Math.sqrt(1 - Math.pow(beta, 4)); // velocity of approach factor
  return Cd * E * A_orifice * Math.sqrt(2 * dp_Pa / rho); // m³/s
}

function reynoldsNumber(Q_m3s: number, D_m: number, rho: number, mu: number): number {
  const v = Q_m3s / (Math.PI / 4 * D_m * D_m);
  return rho * v * D_m / mu;
}

function inToM(inches: number) { return inches * 0.0254; }
function m3sToGPM(m3s: number) { return m3s * 15850.3; }
function m3sToM3h(m3s: number) { return m3s * 3600; }

// 4-20mA → flow (most common ORNL field use)
function maToFlow(mA: number, Q_max: number): number {
  const pct = (mA - 4) / 16;
  if (pct < 0) return 0;
  return Q_max * Math.sqrt(pct); // square root characteristic of DP transmitters
}

export default function DPFlowCalculator() {
  const [calcMode, setCalcMode] = useState<"ma_to_flow" | "dp_to_flow">("ma_to_flow");
  const [fluidKey, setFluidKey] = useState("water_20");
  const [dpUnit, setDpUnit]     = useState("inH2O");
  const [pipeIn, setPipeIn]     = useState("");
  const [orifIn, setOrifIn]     = useState("");
  const [dpVal, setDpVal]       = useState("");
  const [dpMax, setDpMax]       = useState("");
  const [qMax,  setQMax]        = useState("");
  const [maVal, setMaVal]       = useState("");
  const [showRef, setShowRef]   = useState(false);

  const fluid = FLUIDS[fluidKey];

  const results = useMemo(() => {
    if (calcMode === "ma_to_flow") {
      const mA = parseFloat(maVal);
      const Qmax = parseFloat(qMax);
      if (isNaN(mA) || isNaN(Qmax) || Qmax <= 0) return null;
      if (mA < 4 || mA > 20) return { error: "4–20mA signal must be between 4 mA (0% flow) and 20 mA (100% flow)" };
      const pct_dp = (mA - 4) / 16;
      const pct_flow = Math.sqrt(pct_dp);
      const Q = Qmax * pct_flow;
      return { mode: "ma", Q, Qmax, pct_flow, pct_dp, mA };
    } else {
      const D_in = parseFloat(pipeIn);
      const d_in = parseFloat(orifIn);
      const dp   = parseFloat(dpVal);
      if (isNaN(D_in) || isNaN(d_in) || isNaN(dp) || D_in <= 0 || d_in <= 0 || dp < 0) return null;
      const D_m = inToM(D_in);
      const d_m = inToM(d_in);
      if (d_m >= D_m) return { error: "Orifice bore must be smaller than pipe diameter." };
      const beta = d_m / D_m;
      if (beta < 0.1 || beta > 0.75) return { error: `Beta ratio β = ${beta.toFixed(3)} is outside ISO 5167 range of 0.1–0.75. Adjust bore or pipe size.` };
      const dp_Pa = dp * DP_UNITS[dpUnit].toPa;
      const Q_m3s = flowFromDP(dp_Pa, D_m, d_m, fluid.density);
      const Re    = reynoldsNumber(Q_m3s, D_m, fluid.density, fluid.viscosity);
      const Q_gpm = m3sToGPM(Q_m3s);
      const Q_m3h = m3sToM3h(Q_m3s);
      const Q_ls  = Q_m3s * 1000;
      const v_ms  = Q_m3s / (Math.PI / 4 * D_m * D_m);
      return { mode: "dp", Q_m3s, Q_gpm, Q_m3h, Q_ls, Re, v_ms, beta, D_m, d_m };
    }
  }, [calcMode, maVal, qMax, pipeIn, orifIn, dpVal, dpUnit, fluid]);

  return (
    <>
      <SiteMeta
        title="DP Flow Calculator — Differential Pressure to Flow Rate | Orifice Plate"
        description="Free differential pressure flow calculator for orifice plates and DP transmitters. Convert ΔP to flow (GPM, m³/h) or 4–20mA signal to flow rate. Covers water, steam, air, natural gas. ISO 5167. Used at ORNL and ANO process instrumentation."
        url={`https://kojie.works${BASE_URL}/dp-flow-calculator`}
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "Differential Pressure Flow Calculator",
          "description": "DP to flow rate calculator using ISO 5167 orifice plate method. Includes 4-20mA to flow conversion for DP transmitters.",
          "applicationCategory": "EngineeringApplication",
          "operatingSystem": "Web Browser",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        }}
      />

      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div>
          <p className="text-xs font-mono tracking-widest text-primary/70 uppercase mb-1">FREE TOOL · NO LOGIN REQUIRED</p>
          <h1 className="text-4xl font-display font-black text-foreground tracking-tight">DP Flow Calculator</h1>
          <p className="text-lg font-display text-primary mt-1">Differential Pressure → Flow Rate · ISO 5167</p>
          <p className="text-muted-foreground mt-3 leading-relaxed">
            Convert differential pressure (ΔP) to volumetric flow rate for orifice plates, or convert a 4–20mA transmitter signal directly to flow rate using the square root extraction characteristic.
            Used at ORNL process instrumentation systems and ANO reactor coolant monitoring.
          </p>
        </div>

        {/* Mode Toggle */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Calculation Mode</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button onClick={() => setCalcMode("ma_to_flow")}
              className={`py-3 px-4 rounded-lg text-sm text-left font-semibold border transition-colors ${calcMode === "ma_to_flow" ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/40"}`}>
              <div className="font-bold">4–20mA → Flow</div>
              <div className="text-xs font-normal mt-0.5 opacity-70">Field troubleshooting — know your transmitter signal</div>
            </button>
            <button onClick={() => setCalcMode("dp_to_flow")}
              className={`py-3 px-4 rounded-lg text-sm text-left font-semibold border transition-colors ${calcMode === "dp_to_flow" ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/40"}`}>
              <div className="font-bold">ΔP → Flow (Orifice)</div>
              <div className="text-xs font-normal mt-0.5 opacity-70">ISO 5167 — pipe and orifice sizing</div>
            </button>
          </div>
        </div>

        {/* Inputs */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-5">
          {calcMode === "ma_to_flow" ? (
            <>
              <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">4–20mA Transmitter Signal to Flow</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Transmitter Output (mA)</label>
                  <input type="number" step="0.01" min="4" max="20" value={maVal} onChange={e => setMaVal(e.target.value)}
                    placeholder="4.00 – 20.00 mA"
                    className="w-full bg-input border border-border rounded-lg px-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
                </div>
                <div>
                  <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Maximum Flow (any unit)</label>
                  <input type="number" step="0.1" value={qMax} onChange={e => setQMax(e.target.value)}
                    placeholder="e.g. 500 (GPM, m³/h, etc.)"
                    className="w-full bg-input border border-border rounded-lg px-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
                </div>
              </div>
              <p className="text-xs text-muted-foreground/60">20mA = 100% flow (maximum). 4mA = 0% flow. Output is in the same units as your maximum flow input.</p>
            </>
          ) : (
            <>
              <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Orifice Plate Calculation (ISO 5167)</h2>

              {/* Fluid */}
              <div>
                <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Fluid</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {Object.entries(FLUIDS).map(([k, f]) => (
                    <button key={k} onClick={() => setFluidKey(k)}
                      className={`py-2 px-3 rounded-lg text-xs text-left border transition-colors ${fluidKey === k ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}>
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Pipe + Orifice */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Pipe Inside Diameter (inches)</label>
                  <input type="number" step="0.01" value={pipeIn} onChange={e => setPipeIn(e.target.value)}
                    placeholder="e.g. 4.026 (4-inch Sch 40)"
                    className="w-full bg-input border border-border rounded-lg px-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
                </div>
                <div>
                  <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Orifice Bore Diameter (inches)</label>
                  <input type="number" step="0.001" value={orifIn} onChange={e => setOrifIn(e.target.value)}
                    placeholder="e.g. 2.813 (β ≈ 0.7)"
                    className="w-full bg-input border border-border rounded-lg px-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
                </div>
              </div>

              {/* DP */}
              <div>
                <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Differential Pressure (ΔP)</label>
                <div className="flex gap-2">
                  <input type="number" step="0.01" value={dpVal} onChange={e => setDpVal(e.target.value)}
                    placeholder="e.g. 100"
                    className="flex-1 bg-input border border-border rounded-lg px-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
                  <select value={dpUnit} onChange={e => setDpUnit(e.target.value)}
                    className="bg-card border border-border rounded-lg px-3 py-3 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50">
                    {Object.entries(DP_UNITS).map(([k, u]) => <option key={k} value={k}>{u.label}</option>)}
                  </select>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Results */}
        {results && (
          <div className={`rounded-xl border p-5 space-y-4 ${(results as any).error ? "bg-red-950/30 border-red-800/50" : "bg-card border-border"}`}>
            {(results as any).error ? (
              <div className="flex items-start gap-3"><Info className="w-5 h-5 text-red-400 mt-0.5 flex-shrink-0" /><p className="text-red-300 text-sm">{(results as any).error}</p></div>
            ) : results.mode === "ma" ? (
              <>
                <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Flow Result</h2>
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-background rounded-lg p-4 text-center">
                    <div className="text-3xl font-display font-black text-primary">{((results as any).Q as number).toFixed(2)}</div>
                    <div className="text-xs text-muted-foreground mt-1 font-mono">Flow (your units)</div>
                  </div>
                  <div className="bg-background rounded-lg p-4 text-center">
                    <div className="text-3xl font-display font-black text-foreground">{((results as any).pct_flow * 100).toFixed(1)}<span className="text-sm font-normal">%</span></div>
                    <div className="text-xs text-muted-foreground mt-1 font-mono">% of Max Flow</div>
                  </div>
                  <div className="bg-background rounded-lg p-4 text-center">
                    <div className="text-3xl font-display font-black text-foreground">{((results as any).pct_dp * 100).toFixed(1)}<span className="text-sm font-normal">%</span></div>
                    <div className="text-xs text-muted-foreground mt-1 font-mono">% of Max ΔP</div>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground/60">Flow% = √(ΔP%) — inherent square root characteristic of all differential pressure flow measurements. At 50% mA span, flow is 70.7% of maximum (not 50%).</p>
              </>
            ) : (
              <>
                <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Flow Result — ISO 5167 Orifice</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-background rounded-lg p-4 text-center">
                    <div className="text-2xl font-display font-black text-primary">{((results as any).Q_gpm as number).toFixed(1)}</div>
                    <div className="text-xs text-muted-foreground mt-1 font-mono">GPM</div>
                  </div>
                  <div className="bg-background rounded-lg p-4 text-center">
                    <div className="text-2xl font-display font-black text-foreground">{((results as any).Q_m3h as number).toFixed(3)}</div>
                    <div className="text-xs text-muted-foreground mt-1 font-mono">m³/h</div>
                  </div>
                  <div className="bg-background rounded-lg p-4 text-center">
                    <div className="text-2xl font-display font-black text-foreground">{((results as any).Q_ls as number).toFixed(3)}</div>
                    <div className="text-xs text-muted-foreground mt-1 font-mono">L/s</div>
                  </div>
                  <div className="bg-background rounded-lg p-4 text-center">
                    <div className="text-2xl font-display font-black text-foreground">{((results as any).v_ms as number).toFixed(2)}</div>
                    <div className="text-xs text-muted-foreground mt-1 font-mono">m/s Pipe Velocity</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 text-sm">
                  <div className="bg-background/50 rounded-lg p-3 text-center">
                    <div className="font-mono text-foreground font-bold">β = {((results as any).beta as number).toFixed(4)}</div>
                    <div className="text-xs text-muted-foreground mt-1">Beta Ratio d/D</div>
                  </div>
                  <div className="bg-background/50 rounded-lg p-3 text-center">
                    <div className="font-mono text-foreground font-bold">Cd = {Cd}</div>
                    <div className="text-xs text-muted-foreground mt-1">Discharge Coeff</div>
                  </div>
                  <div className="bg-background/50 rounded-lg p-3 text-center">
                    <div className={`font-mono font-bold ${(results as any).Re > 5000 ? "text-green-400" : "text-red-400"}`}>Re {((results as any).Re as number).toLocaleString("en-US", {maximumFractionDigits:0})}</div>
                    <div className="text-xs text-muted-foreground mt-1">Reynolds No.</div>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground/60">ISO 5167 sharp-edge orifice plate (flange taps). Cd = 0.6101. Valid for Re &gt; 5,000 and β 0.1–0.75. For other meter types (venturi, flow nozzle), Cd values differ.</p>
              </>
            )}
          </div>
        )}

        {/* Reference */}
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <button onClick={() => setShowRef(!showRef)} className="w-full flex items-center justify-between px-5 py-4 text-sm font-semibold text-foreground hover:bg-white/5 transition-colors">
            <div className="flex items-center gap-2"><Droplets className="w-4 h-4 text-primary" /> DP Flow Reference — Common Pipe Sizes</div>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-5 pb-5 border-t border-border mt-4 space-y-3">
              <table className="w-full text-xs font-mono">
                <thead><tr className="text-muted-foreground border-b border-border">
                  <th className="text-left py-2 pr-3">NPS</th><th className="text-left py-2 pr-3">Schedule</th><th className="text-left py-2 pr-3">ID (in)</th><th className="text-left py-2">ID (mm)</th>
                </tr></thead>
                <tbody className="divide-y divide-border/50 text-muted-foreground">
                  {[["1\"","Sch 40","1.049","26.64"],["2\"","Sch 40","2.067","52.50"],["3\"","Sch 40","3.068","77.93"],
                    ["4\"","Sch 40","4.026","102.3"],["6\"","Sch 40","6.065","154.1"],["8\"","Sch 40","7.981","202.7"],
                    ["10\"","Sch 40","10.020","254.5"],["12\"","Sch 40","11.938","303.2"]].map(r => (
                    <tr key={r[0]}><td className="py-1.5 pr-3 font-bold text-foreground">{r[0]}</td><td className="py-1.5 pr-3">{r[1]}</td><td className="py-1.5 pr-3">{r[2]}</td><td className="py-1.5">{r[3]}</td></tr>
                  ))}
                </tbody>
              </table>
              <p className="text-xs text-muted-foreground">Standard DP range for orifice plates: 0–100 inH₂O (0–25 kPa). 0–250 inH₂O common in high-flow nuclear process systems.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
