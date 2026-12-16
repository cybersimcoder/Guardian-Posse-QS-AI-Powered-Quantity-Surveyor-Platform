import { useState } from "react";
import { Gauge, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}psv-sizing`;

// API 520 Part I — Standard orifice designations (effective area, in²)
const ORIFICES = [
  { id: "D", area: 0.110 }, { id: "E", area: 0.196 }, { id: "F", area: 0.307 },
  { id: "G", area: 0.503 }, { id: "H", area: 0.785 }, { id: "J", area: 1.287 },
  { id: "K", area: 1.838 }, { id: "L", area: 2.853 }, { id: "M", area: 3.600 },
  { id: "N", area: 4.340 }, { id: "P", area: 6.380 }, { id: "Q", area: 11.050 },
  { id: "R", area: 16.000 }, { id: "T", area: 26.000 },
];

// C constant from ratio of specific heats k (API 520 Table 2)
function gasConstantC(k: number): number {
  // C = 520 × sqrt(k × (2/(k+1))^((k+1)/(k-1)))
  const exp = (k + 1) / (k - 1);
  return 520 * Math.sqrt(k * Math.pow(2 / (k + 1), exp));
}

function selectOrifice(reqArea: number) {
  return ORIFICES.find(o => o.area >= reqArea) ?? ORIFICES[ORIFICES.length - 1];
}

const GAS_PRESETS: Record<string, { label: string; MW: number; k: number }> = {
  methane:   { label: "Methane (CH₄)", MW: 16.04, k: 1.31 },
  ethane:    { label: "Ethane (C₂H₆)", MW: 30.07, k: 1.19 },
  propane:   { label: "Propane (C₃H₈)", MW: 44.10, k: 1.13 },
  hydrogen:  { label: "Hydrogen (H₂)", MW: 2.016, k: 1.41 },
  nitrogen:  { label: "Nitrogen (N₂)", MW: 28.01, k: 1.40 },
  steam:     { label: "Steam (H₂O)", MW: 18.02, k: 1.33 },
  h2s:       { label: "Hydrogen Sulfide (H₂S)", MW: 34.08, k: 1.32 },
  co2:       { label: "Carbon Dioxide (CO₂)", MW: 44.01, k: 1.30 },
  air:       { label: "Air", MW: 28.97, k: 1.40 },
  custom:    { label: "Custom gas", MW: 28.97, k: 1.40 },
};

const LIQUID_PRESETS: Record<string, { label: string; SG: number }> = {
  water:     { label: "Water", SG: 1.000 },
  crude_30:  { label: "Crude Oil 30°API", SG: 0.876 },
  crude_40:  { label: "Crude Oil 40°API", SG: 0.825 },
  diesel:    { label: "Diesel", SG: 0.850 },
  glycol_50: { label: "50% Glycol/Water", SG: 1.067 },
  custom:    { label: "Custom liquid", SG: 1.000 },
};

export default function PSVSizingCalculator() {
  const [phase, setPhase]          = useState<"gas" | "liquid">("gas");
  const [gasPreset, setGasPreset]  = useState("methane");
  const [MW, setMW]                = useState("16.04");
  const [kRatio, setKRatio]        = useState("1.31");
  const [W, setW]                  = useState("");            // lb/hr (gas) or GPM (liquid)
  const [setPressure, setSetPressure] = useState("");        // psig
  const [overPct, setOverPct]      = useState("10");         // %
  const [backPressure, setBackPressure] = useState("0");     // psig
  const [tempF, setTempF]          = useState("100");         // °F
  const [Z, setZ]                  = useState("1.0");
  const [SG, setSG]                = useState("0.876");
  const [liqPreset, setLiqPreset]  = useState("crude_30");
  const [showRef, setShowRef]      = useState(false);

  const [result, setResult] = useState<null | {
    reqArea: number; orifice: typeof ORIFICES[0];
    P1: number; C: number; Kd: number;
    massFlow?: number; details: string;
  }>(null);
  const [error, setError] = useState("");

  function handleGasPreset(key: string) {
    setGasPreset(key);
    if (key !== "custom") {
      setMW(String(GAS_PRESETS[key].MW));
      setKRatio(String(GAS_PRESETS[key].k));
    }
  }
  function handleLiqPreset(key: string) {
    setLiqPreset(key);
    if (key !== "custom") setSG(String(LIQUID_PRESETS[key].SG));
  }

  function calculate() {
    setError(""); setResult(null);
    try {
      const setPsi   = parseFloat(setPressure);
      const ovr      = parseFloat(overPct) / 100;
      const bkPsi    = parseFloat(backPressure) || 0;
      if (isNaN(setPsi) || setPsi <= 0) throw new Error("Enter a valid set pressure (psig)");
      if (isNaN(parseFloat(W)) || parseFloat(W) <= 0) throw new Error("Enter a valid flow rate");

      // Relieving pressure (psia) = (set_psig × (1 + overpressure)) + 14.696
      const P1 = setPsi * (1 + ovr) + 14.696;
      const Kd = 0.975;  // effective discharge coefficient (gas, no rupture disk)
      const Kb = 1.0;    // back pressure correction (conventional valve, balanced assumed)
      const Kc = 1.0;    // no rupture disk combination

      if (phase === "gas") {
        const MWnum = parseFloat(MW);
        const kNum  = parseFloat(kRatio);
        const Znum  = parseFloat(Z);
        const Tnum  = parseFloat(tempF) + 459.67; // °R
        const flow  = parseFloat(W); // lb/hr
        if (isNaN(MWnum) || MWnum <= 0) throw new Error("Enter molecular weight");
        if (isNaN(kNum)  || kNum  <= 0) throw new Error("Enter k (ratio of specific heats)");
        if (isNaN(flow)  || flow  <= 0) throw new Error("Enter required relieving capacity (lb/hr)");

        const C    = gasConstantC(kNum);
        // A = W / (C × Kd × P1 × Kb × Kc) × √(T×Z/M)
        const A    = (flow / (C * Kd * P1 * Kb * Kc)) * Math.sqrt((Tnum * Znum) / MWnum);
        const orifice = selectOrifice(A);
        setResult({ reqArea: A, orifice, P1, C, Kd, details: `${flow.toFixed(0)} lb/hr · T=${parseFloat(tempF)}°F · Z=${Znum} · M=${MWnum}` });
      } else {
        // Liquid (API 520-I, Section 5.6.4)
        // A = Q / (38 × Kd × Kw × Kc × Kv) × √(G/ΔP)
        const Kw   = 1.0;  // back pressure correction (conventional)
        const Kv   = 1.0;  // viscosity correction (assume water-like)
        const Kd_l = 0.65; // liquid discharge coefficient
        const flow = parseFloat(W); // GPM
        const Gnum = parseFloat(SG);
        const dP   = P1 - bkPsi - 14.696; // differential psi
        if (isNaN(flow) || flow <= 0) throw new Error("Enter flow rate (GPM)");
        if (isNaN(Gnum) || Gnum <= 0) throw new Error("Enter specific gravity");
        if (dP <= 0) throw new Error("Back pressure must be less than relieving pressure");

        const A = (flow / (38 * Kd_l * Kw * Kc * Kv)) * Math.sqrt(Gnum / dP);
        const orifice = selectOrifice(A);
        setResult({ reqArea: A, orifice, P1, C: 0, Kd: Kd_l, details: `${flow.toFixed(1)} GPM · SG=${Gnum} · ΔP=${dP.toFixed(1)} psi` });
      }
    } catch (e: any) { setError(e.message); }
  }

  return (
    <>
      <SiteMeta
        title="PSV Sizing Calculator — API 520 Part I Relief Valve"
        description="Size pressure safety valves per API 520 Part I for gas/vapor and liquid service. Calculates required orifice area and selects standard API designation (D–T)."
        canonical={canonical}
      />

      <div className="max-w-3xl mx-auto px-4 py-10">
        <nav className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5">
          <span>OIL &amp; GAS</span><span className="opacity-40">/</span><span>PROCESS SAFETY</span>
        </nav>

        <div className="flex items-start gap-3 mb-6">
          <Gauge className="text-orange-400 mt-1 shrink-0" size={22} />
          <div>
            <h1 className="text-3xl font-display font-bold tracking-tight">PSV Relief Valve Sizing</h1>
            <p className="text-muted-foreground mt-1">
              API 520 Part I — required effective orifice area for gas/vapor and liquid service. Selects standard API letter designation (D through T).
            </p>
          </div>
        </div>

        {/* Phase toggle */}
        <div className="flex gap-2 mb-6">
          {(["gas","liquid"] as const).map(p => (
            <button key={p} onClick={() => { setPhase(p); setResult(null); setError(""); }}
              className={`px-5 py-2 rounded-full text-sm font-medium border transition-colors ${
                phase === p ? "bg-primary text-black border-primary" : "border-border text-muted-foreground hover:border-primary/50"
              }`}
            >
              {p === "gas" ? "Gas / Vapor" : "Liquid"}
            </button>
          ))}
        </div>

        {/* ── Common inputs ── */}
        <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-4">
          <h2 className="text-xs font-semibold tracking-widest text-muted-foreground">VALVE &amp; VESSEL CONDITIONS</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">
                {phase === "gas" ? "Required Relieving Capacity (lb/hr)" : "Required Relieving Flow (GPM)"}
              </label>
              <input type="number" min="0" step="any" value={W} onChange={e => setW(e.target.value)}
                placeholder="0"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Set Pressure (psig)</label>
              <input type="number" min="0" step="any" value={setPressure} onChange={e => setSetPressure(e.target.value)}
                placeholder="0"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Allowable Overpressure (%)</label>
              <select value={overPct} onChange={e => setOverPct(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                <option value="10">10% (single valve, non-fire case)</option>
                <option value="16">16% (single valve, fire case)</option>
                <option value="21">21% (multiple valves)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Back Pressure (psig)</label>
              <input type="number" min="0" step="any" value={backPressure} onChange={e => setBackPressure(e.target.value)}
                placeholder="0"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
          </div>
        </div>

        {/* ── Gas inputs ── */}
        {phase === "gas" && (
          <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-4">
            <h2 className="text-xs font-semibold tracking-widest text-muted-foreground">GAS / VAPOR PROPERTIES</h2>
            <div>
              <label className="block text-sm font-medium mb-1">Gas Preset</label>
              <select value={gasPreset} onChange={e => handleGasPreset(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                {Object.entries(GAS_PRESETS).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Mol. Weight (M)</label>
                <input type="number" min="1" step="any" value={MW} onChange={e => setMW(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">k (Cp/Cv)</label>
                <input type="number" min="1" step="0.01" value={kRatio} onChange={e => setKRatio(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Compressibility Z</label>
                <input type="number" min="0.5" max="2" step="0.01" value={Z} onChange={e => setZ(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Relieving Temperature (°F)</label>
              <input type="number" step="any" value={tempF} onChange={e => setTempF(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
          </div>
        )}

        {/* ── Liquid inputs ── */}
        {phase === "liquid" && (
          <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-4">
            <h2 className="text-xs font-semibold tracking-widest text-muted-foreground">LIQUID PROPERTIES</h2>
            <div>
              <label className="block text-sm font-medium mb-1">Fluid Preset</label>
              <select value={liqPreset} onChange={e => handleLiqPreset(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                {Object.entries(LIQUID_PRESETS).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Specific Gravity (relative to water)</label>
              <input type="number" min="0.1" step="0.001" value={SG} onChange={e => setSG(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
          </div>
        )}

        <button onClick={calculate}
          className="w-full bg-primary text-black font-bold py-3 rounded-xl hover:bg-primary/90 transition-colors mb-5">
          Calculate Required Orifice Area
        </button>

        {error && (
          <div className="flex gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/30 rounded-xl p-4 mb-5">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            {error}
          </div>
        )}

        {result && (
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-6 mb-5">
            <h2 className="text-xs font-semibold tracking-widest text-muted-foreground mb-4">SIZING RESULT</h2>
            <div className="grid grid-cols-3 gap-4 mb-4">
              <div className="text-center">
                <p className="text-xs text-muted-foreground mb-1">Required Area</p>
                <p className="text-2xl font-mono font-bold text-primary">{result.reqArea.toFixed(4)} in²</p>
              </div>
              <div className="text-center border-x border-border">
                <p className="text-xs text-muted-foreground mb-1">API Orifice</p>
                <p className="text-4xl font-mono font-bold text-primary">{result.orifice.id}</p>
                <p className="text-xs text-muted-foreground">{result.orifice.area} in² effective</p>
              </div>
              <div className="text-center">
                <p className="text-xs text-muted-foreground mb-1">Relieving Pressure</p>
                <p className="text-2xl font-mono font-bold text-foreground">{result.P1.toFixed(1)} psia</p>
              </div>
            </div>
            <div className="bg-black/20 rounded-lg p-3 text-xs text-muted-foreground space-y-1">
              <p><strong className="text-foreground">Basis:</strong> {result.details}</p>
              <p><strong className="text-foreground">Kd:</strong> {result.Kd} · Kb = 1.0 (conventional) · Kc = 1.0 (no rupture disk)</p>
              {phase === "gas" && <p><strong className="text-foreground">C constant:</strong> {result.C.toFixed(1)} (from k={kRatio})</p>}
              <p className="text-yellow-400">Select next larger orifice if required area exceeds {result.orifice.area} in².</p>
            </div>

            {/* Orifice ladder */}
            <div className="mt-4">
              <p className="text-xs text-muted-foreground mb-2">API 520 Standard Orifice Designations:</p>
              <div className="flex flex-wrap gap-2">
                {ORIFICES.map(o => (
                  <div key={o.id} className={`px-2 py-1 rounded text-xs font-mono border ${
                    o.id === result.orifice.id
                      ? "border-primary bg-primary/20 text-primary font-bold"
                      : o.area < result.reqArea
                      ? "border-red-400/30 text-red-400/60 line-through"
                      : "border-border text-muted-foreground"
                  }`}>
                    {o.id} <span className="opacity-60">{o.area}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <button onClick={() => setShowRef(r => !r)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-2">
          {showRef ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
          API 520 calculation basis &amp; assumptions
        </button>
        {showRef && (
          <div className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground space-y-2">
            <p><strong className="text-foreground">Standard:</strong> API Standard 520, Part I — Sizing, Selection, and Installation of Pressure-relieving Devices (10th Ed.).</p>
            <p><strong className="text-foreground">Gas equation:</strong> A = W ÷ (C × Kd × P₁ × Kb × Kc) × √(TZ/M) — Section 5.6.3.2.</p>
            <p><strong className="text-foreground">Liquid equation:</strong> A = Q ÷ (38 × Kd × Kw × Kc × Kv) × √(G/ΔP) — Section 5.6.4.</p>
            <p><strong className="text-foreground">C constant:</strong> Derived from ratio of specific heats k. C = 520√(k(2/(k+1))^((k+1)/(k-1))).</p>
            <p><strong className="text-foreground">Assumptions:</strong> Conventional valve (Kb=1.0), no rupture disk (Kc=1.0), viscosity correction Kv=1.0, ideal gas (Z input). Verify Kb for back pressure &gt;10% of set pressure with manufacturer.</p>
          </div>
        )}

        <div className="mt-6 flex gap-3 text-xs text-yellow-400 bg-yellow-400/5 border border-yellow-400/20 rounded-xl p-4">
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          Sizing results must be verified by a licensed process engineer before equipment selection. This tool does not account for fire case heat flux, two-phase flow, reaction forces, or back pressure derating — all of which may govern.
        </div>
      </div>
    </>
  );
}
