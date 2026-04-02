import { useState } from "react";
import { CircuitBoard, ChevronDown, ChevronUp, AlertTriangle, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}pcb-trace-width`;

// IPC-2221A constants: I = k × ΔT^0.44 × A^0.725
// A = cross-section area in mil²
const K_EXTERNAL = 0.048;
const K_INTERNAL = 0.024;

// Copper weight → thickness conversion (1 oz/ft² = 1.378 mil thickness)
const CU_WEIGHT_OPTIONS = [
  { label: "0.5 oz (0.69 mil / 17.5 μm)",  oz: 0.5,  mil: 0.689 },
  { label: "1 oz (1.37 mil / 34.8 μm)",     oz: 1,    mil: 1.378 },
  { label: "2 oz (2.75 mil / 69.9 μm)",     oz: 2,    mil: 2.756 },
  { label: "3 oz (4.13 mil / 104.9 μm)",    oz: 3,    mil: 4.134 },
  { label: "4 oz (5.51 mil / 139.9 μm)",    oz: 4,    mil: 5.512 },
];

// Standard finished widths to suggest
const STD_WIDTHS_MIL = [4,5,6,7,8,10,12,15,20,25,30,40,50,60,75,100,125,150,200,250];

function nearestStdWidth(w_mil: number): number {
  return STD_WIDTHS_MIL.find(s => s >= w_mil) ?? Math.ceil(w_mil / 10) * 10;
}

// ρ copper at 20°C = 1.724e-8 Ω·m
const RHO_CU = 1.724e-8; // Ω·m

// Temperature coefficient of resistance for copper
const ALPHA_CU = 0.00393; // per °C

interface Result {
  layer: string;
  I: number; deltaT: number; cu_mil: number;
  area_mil2: number; width_mil: number; width_mm: number; width_std_mil: number;
  // With standard width
  actual_I_cap: number;
  // Resistance (per unit length)
  R_per_inch: number; // Ω/inch
  R_per_cm: number;   // Ω/cm
  // For given trace length
  R_total?: number; V_drop?: number; P_diss?: number; len_in?: number;
}

export default function PCBTraceWidth() {
  const [layer,   setLayer]   = useState("external");
  const [current, setCurrent] = useState("");         // A
  const [deltaT,  setDeltaT]  = useState("10");      // °C above ambient
  const [cuIdx,   setCuIdx]   = useState(1);          // index into CU_WEIGHT_OPTIONS (default 1 oz)
  const [lenIn,   setLenIn]   = useState("");          // trace length inches
  const [showRef, setShowRef] = useState(false);
  const [result,  setResult]  = useState<Result | null>(null);
  const [error,   setError]   = useState("");

  function calculate() {
    setError(""); setResult(null);
    const I  = parseFloat(current);
    const dT = parseFloat(deltaT) || 10;
    const cu = CU_WEIGHT_OPTIONS[cuIdx];

    if (!I || I <= 0)  { setError("Enter a positive current (A)"); return; }
    if (dT <= 0 || dT > 100) { setError("Temperature rise must be 1–100°C"); return; }

    const k = layer === "external" ? K_EXTERNAL : K_INTERNAL;

    // IPC-2221A: A (mil²) = (I / (k × ΔT^0.44))^(1/0.725)
    const area_mil2 = Math.pow(I / (k * Math.pow(dT, 0.44)), 1 / 0.725);
    const width_mil = area_mil2 / cu.mil;
    const width_mm  = width_mil * 0.0254;
    const width_std = nearestStdWidth(width_mil);

    // Actual current capacity with standard width
    const area_std   = width_std * cu.mil;
    const actual_I   = k * Math.pow(dT, 0.44) * Math.pow(area_std, 0.725);

    // Resistance per unit length (Ω/inch):
    // R = ρ × L / (W × t)
    // 1 inch = 0.0254 m; 1 mil = 25.4×10⁻⁶ m
    const W_m = width_mil * 25.4e-6;   // m
    const t_m = cu.mil   * 25.4e-6;    // m
    const R_per_m   = RHO_CU / (W_m * t_m); // Ω/m
    const R_per_inch = R_per_m * 0.0254;
    const R_per_cm   = R_per_m * 0.01;

    let R_total: number | undefined;
    let V_drop: number | undefined;
    let P_diss: number | undefined;
    let len_in: number | undefined;

    const ln = parseFloat(lenIn);
    if (ln > 0) {
      R_total = R_per_inch * ln;
      V_drop  = I * R_total;
      P_diss  = I * I * R_total;
      len_in  = ln;
    }

    setResult({
      layer, I, deltaT: dT, cu_mil: cu.mil,
      area_mil2, width_mil, width_mm, width_std_mil: width_std,
      actual_I_cap: actual_I,
      R_per_inch, R_per_cm,
      R_total, V_drop, P_diss, len_in,
    });
  }

  return (
    <>
      <SiteMeta
        title="PCB Trace Width Calculator — IPC-2221A Current Carrying Capacity"
        description="IPC-2221A PCB trace width for a given current and temperature rise. External and internal copper layers, resistance per unit length, voltage drop, and power dissipation."
        canonical={canonical}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <nav className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5">
          <span>COMPUTER &amp; ELECTRONICS</span><span className="opacity-40">/</span><span>PCB DESIGN</span>
        </nav>

        <div className="flex items-start gap-3 mb-6">
          <CircuitBoard className="text-primary mt-1 shrink-0" size={22} />
          <div>
            <h1 className="text-3xl font-display font-bold tracking-tight">PCB Trace Width Calculator</h1>
            <p className="text-muted-foreground mt-1">
              IPC-2221A — minimum trace width for DC current carrying capacity. External and internal copper layers, standard width selection, resistance per length, voltage drop, and power dissipation.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-5">
          <div className="flex gap-2">
            {[["external","External (Outer Layer)"],["internal","Internal (Inner Layer)"]].map(([v,l]) => (
              <button key={v} onClick={() => { setLayer(v); setResult(null); }}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold border transition-colors ${
                  layer === v ? "bg-primary text-black border-primary" : "border-border text-muted-foreground hover:border-primary/50"
                }`}>
                {l}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground -mt-2">
            {layer === "external"
              ? "External traces can dissipate heat to air — higher current capacity (k=0.048)."
              : "Internal traces are sandwiched in laminate — lower current capacity (k=0.024). Use 50% of external."}
          </p>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Trace Current (A)</label>
              <input type="number" min="0" step="any" value={current} onChange={e => setCurrent(e.target.value)}
                placeholder="e.g. 3"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <p className="text-xs text-muted-foreground mt-1">Continuous DC current</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Max Temp Rise (°C)</label>
              <input type="number" min="1" max="100" step="1" value={deltaT} onChange={e => setDeltaT(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <p className="text-xs text-muted-foreground mt-1">Typical: 10°C signal, 20–40°C power</p>
            </div>
          </div>

          <div>
            <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Copper Weight</label>
            <select value={cuIdx} onChange={e => { setCuIdx(parseInt(e.target.value)); setResult(null); }}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
              {CU_WEIGHT_OPTIONS.map((c, i) => <option key={i} value={i}>{c.label}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Trace Length (inches) — optional</label>
            <input type="number" min="0" step="any" value={lenIn} onChange={e => setLenIn(e.target.value)}
              placeholder="e.g. 3.5"
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            <p className="text-xs text-muted-foreground mt-1">Needed for voltage drop and power dissipation</p>
          </div>

          {error && (
            <div className="flex gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/30 rounded-xl p-3">
              <AlertTriangle size={14} className="shrink-0 mt-0.5"/>{error}
            </div>
          )}

          <button onClick={calculate}
            className="w-full bg-primary text-black font-bold py-3 rounded-xl hover:bg-primary/90 transition-colors">
            Calculate Trace Width →
          </button>
        </div>

        {result && (
          <div className="space-y-4">
            {/* Main width result */}
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-6">
              <p className="text-xs font-mono text-primary uppercase tracking-widest mb-4">IPC-2221A — {result.layer} layer · {result.I} A · ΔT {result.deltaT}°C</p>
              <div className="grid grid-cols-3 gap-4 text-center mb-4">
                <div className="bg-black/20 rounded-lg p-4">
                  <p className="text-xs text-muted-foreground mb-1">Min Width (exact)</p>
                  <p className="text-2xl font-mono font-bold text-primary">{result.width_mil.toFixed(1)} mil</p>
                  <p className="text-xs text-muted-foreground">{result.width_mm.toFixed(3)} mm</p>
                </div>
                <div className="bg-black/20 rounded-lg p-4">
                  <p className="text-xs text-muted-foreground mb-1">Recommended Width</p>
                  <p className="text-2xl font-mono font-bold text-foreground">{result.width_std_mil} mil</p>
                  <p className="text-xs text-muted-foreground">{(result.width_std_mil * 0.0254).toFixed(3)} mm</p>
                </div>
                <div className="bg-black/20 rounded-lg p-4">
                  <p className="text-xs text-muted-foreground mb-1">Capacity at Std Width</p>
                  <p className="text-2xl font-mono font-bold text-foreground">{result.actual_I_cap.toFixed(2)} A</p>
                  <p className="text-xs text-muted-foreground">with {result.width_std_mil} mil trace</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Cross-section area = {result.area_mil2.toFixed(1)} mil² · Cu {result.cu_mil.toFixed(3)} mil ({CU_WEIGHT_OPTIONS[cuIdx].oz} oz) thick
              </p>
            </div>

            {/* Resistance */}
            <div className="rounded-xl border border-border bg-card p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Trace Resistance (ρ_Cu = 1.724×10⁻⁸ Ω·m)</p>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Resistance per inch</p>
                  <p className="font-mono font-bold text-primary">{(result.R_per_inch * 1000).toFixed(3)} mΩ/in</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Resistance per cm</p>
                  <p className="font-mono font-bold text-primary">{(result.R_per_cm * 1000).toFixed(3)} mΩ/cm</p>
                </div>
                {result.R_total !== undefined && result.len_in !== undefined && (
                  <>
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Total R ({result.len_in}")</p>
                      <p className="font-mono font-bold text-foreground">{(result.R_total! * 1000).toFixed(2)} mΩ</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Voltage drop</p>
                      <p className="font-mono font-bold text-foreground">{(result.V_drop! * 1000).toFixed(2)} mV</p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-xs text-muted-foreground mb-1">Power dissipation (I²R)</p>
                      <p className="font-mono font-bold text-foreground">{(result.P_diss! * 1000).toFixed(2)} mW</p>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="flex gap-2 text-xs text-muted-foreground border border-border rounded-xl p-3">
              <Info size={12} className="shrink-0 mt-0.5"/>
              IPC-2221A values assume uniform current flow, no solder mask, and ambient temperature 25°C. For traces near thermal vias, high-power planes, or dense BGA areas, apply additional derating. Via current handling requires separate calculation (via area = 2πr × length).
            </div>
          </div>
        )}

        <button onClick={() => setShowRef(r => !r)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mt-5">
          {showRef ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
          IPC-2221A equations
        </button>
        {showRef && (
          <div className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground space-y-2 mt-2">
            <p><strong className="text-foreground">IPC-2221A current capacity:</strong> I = k × ΔT^0.44 × A^0.725 where A = cross-section area (mil²), ΔT = temp rise above ambient (°C), k = 0.048 external / 0.024 internal.</p>
            <p><strong className="text-foreground">Width:</strong> W = A / t where t = copper thickness in mil (1 oz = 1.378 mil per IPC-2221A Table 2-4).</p>
            <p><strong className="text-foreground">Trace resistance:</strong> R = ρ × L / (W × t) — use ρ_Cu = 1.724×10⁻⁸ Ω·m at 20°C. Temperature correction: R(T) = R₀[1 + α(T−20)] where α_Cu = 0.00393/°C.</p>
            <p><strong className="text-foreground">Note:</strong> IPC-2221A was issued 1998; the curves were based on MIL-STD-275 research. IPC-9592A (2012) provides improved models for fine-line traces below 10 mil — for fine-pitch designs, verify against the updated standard or vendor modeling tools.</p>
          </div>
        )}
      </div>
    </>
  );
}
