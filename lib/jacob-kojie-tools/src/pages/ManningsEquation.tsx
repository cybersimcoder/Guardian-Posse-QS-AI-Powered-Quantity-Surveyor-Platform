import { useState, useMemo } from "react";
import { Droplets, Info, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmt3(v: number) { return v.toFixed(3); }
function fmt2(v: number) { return v.toFixed(2); }
function fmt4(v: number) { return v.toFixed(4); }

type ChannelShape = "trapezoidal" | "rectangular" | "circular" | "triangular";
type SolveFor = "flow" | "slope" | "depth";

const N_VALUES: Record<string, number> = {
  "Concrete (smooth formed)":   0.012,
  "Concrete (rough)":           0.017,
  "Asphalt":                    0.016,
  "Cast iron pipe":             0.013,
  "Corrugated metal pipe":      0.024,
  "PVC / HDPE pipe":            0.010,
  "Vitrified clay pipe":        0.013,
  "Earth channel (clean)":      0.022,
  "Earth channel (weedy)":      0.035,
  "Rock cut channel":           0.040,
  "Grass-lined channel":        0.030,
  "Natural river (clean)":      0.030,
  "Natural river (irregular)":  0.050,
};

export default function ManningsEquation() {
  const params = useCalcParams();
  const [shape, setShape]     = useState<ChannelShape>((params.shape as ChannelShape) ?? "trapezoidal");
  const [solveFor, setSolveFor] = useState<SolveFor>((params.solve as SolveFor) ?? "flow");
  const [n, setN]             = useState(params.n ?? "0.013");
  const [slope, setSlope]     = useState(params.slope ?? "0.005");   // ft/ft or m/m
  const [depth, setDepth]     = useState(params.depth ?? "3.0");     // ft or m
  const [bottom, setBottom]   = useState(params.bottom ?? "6.0");    // ft or m (bottom width)
  const [side, setSide]       = useState(params.side ?? "2.0");      // H:V side slope ratio
  const [dia, setDia]         = useState(params.dia ?? "24");        // inches or mm for circular
  const [targetQ, setTargetQ] = useState(params.targetQ ?? "");
  const [units, setUnits]     = useState<"us" | "si">("us");
  const [material, setMaterial] = useState("PVC / HDPE pipe");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const nv    = parseFloat(n) || 0.013;
    const S     = parseFloat(slope) || 0;
    const y     = parseFloat(depth) || 0;
    const b     = parseFloat(bottom) || 0;
    const z     = parseFloat(side) || 0;   // H per V
    const D_in  = parseFloat(dia) || 24;
    const D     = units === "us" ? D_in / 12 : D_in / 1000; // convert to ft or m

    if (nv <= 0) return null;

    // Geometry helpers
    let A: number, P: number;  // flow area, wetted perimeter

    if (shape === "trapezoidal") {
      if (y <= 0 || b <= 0) return null;
      A = (b + z * y) * y;
      P = b + 2 * y * Math.sqrt(1 + z * z);
    } else if (shape === "rectangular") {
      if (y <= 0 || b <= 0) return null;
      A = b * y;
      P = b + 2 * y;
    } else if (shape === "triangular") {
      if (y <= 0 || z <= 0) return null;
      A = z * y * y;
      P = 2 * y * Math.sqrt(1 + z * z);
    } else {
      // Circular — full pipe: A = πD²/4, P = πD
      if (D <= 0) return null;
      A = Math.PI * D * D / 4;
      P = Math.PI * D;
    }

    const R = A / P;  // hydraulic radius
    const ku = units === "us" ? 1.486 : 1.0;  // Manning coefficient factor

    let Q: number, V: number;
    if (solveFor === "flow" || solveFor === "slope") {
      if (S <= 0) return null;
      V = (ku / nv) * Math.pow(R, 2 / 3) * Math.pow(S, 0.5);
      Q = V * A;
    } else {
      // solve for slope from target Q
      const Qv = parseFloat(targetQ) || 0;
      if (Qv <= 0) return null;
      V = Qv / A;
      const numerator = V * nv;
      const denominator = ku * Math.pow(R, 2 / 3);
      const S_calc = Math.pow(numerator / denominator, 2);
      return { Q: Qv, V, A, P, R, S: S_calc, shape, units };
    }

    return { Q, V, A, P, R, S, shape, units };
  }, [n, slope, depth, bottom, side, dia, units, shape, solveFor, targetQ]);

  const SHAPES: { val: ChannelShape; label: string }[] = [
    { val: "trapezoidal", label: "Trapezoidal" },
    { val: "rectangular", label: "Rectangular" },
    { val: "triangular",  label: "Triangular" },
    { val: "circular",    label: "Circular (full)" },
  ];

  const qUnit = units === "us" ? "cfs" : "m³/s";
  const vUnit = units === "us" ? "fps" : "m/s";
  const aUnit = units === "us" ? "ft²" : "m²";
  const rUnit = units === "us" ? "ft" : "m";

  return (
    <>
      <SiteMeta
        title="Manning's Equation Flow Calculator | Kojie.works"
        description="Calculate open-channel and full-pipe flow using Manning's equation. Supports trapezoidal, rectangular, triangular, and circular sections. Solve for flow, slope, or depth. Licensed civil engineering tool."
        canonical={`${BASE_URL}/mannings-equation`}
      />
      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <Droplets className="w-3.5 h-3.5 text-primary" />
              Civil Engineering
            </div>
            <h1 className="text-3xl font-bold">Manning's Equation Flow Calculator</h1>
            <p className="text-muted-foreground">Open-channel and full-pipe flow using Manning's equation: Q = (k/n)AR²/³S½. Solve for flow rate or channel slope for trapezoidal, rectangular, triangular, and circular sections.</p>
          </div>

          <div className="flex flex-wrap gap-3">
            <div className="flex gap-2 items-center">
              <span className="text-sm text-muted-foreground">Units:</span>
              {(["us", "si"] as const).map(u => (
                <button key={u} onClick={() => setUnits(u)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${u === units ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>
                  {u === "us" ? "US (ft, cfs)" : "SI (m, m³/s)"}
                </button>
              ))}
            </div>
            <div className="flex gap-2 items-center">
              <span className="text-sm text-muted-foreground">Solve for:</span>
              {(["flow", "slope"] as SolveFor[]).map(s => (
                <button key={s} onClick={() => setSolveFor(s)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold capitalize transition-colors ${s === solveFor ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>
                  {s === "flow" ? "Flow (Q)" : "Slope (S)"}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Channel / Pipe Configuration</h2>

            {/* Shape selector */}
            <div>
              <label className="text-sm font-medium block mb-2">Cross-Section Shape</label>
              <div className="flex flex-wrap gap-2">
                {SHAPES.map(s => (
                  <button key={s.val} onClick={() => setShape(s.val)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${shape === s.val ? "bg-primary text-primary-foreground" : "bg-background border border-border text-muted-foreground"}`}>
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Manning's n */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-sm font-medium">Material / Manning's n</label>
                <p className="text-xs text-muted-foreground">Select preset or enter custom n value below.</p>
                <select value={material} onChange={e => { setMaterial(e.target.value); setN(String(N_VALUES[e.target.value])); }}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary transition-colors">
                  {Object.keys(N_VALUES).map(k => <option key={k} value={k}>{k}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Manning's n (manual override)</label>
                <p className="text-xs text-muted-foreground">Dimensionless roughness coefficient. PVC = 0.010, earth = 0.022.</p>
                <input value={n} onChange={e => setN(e.target.value)} placeholder="0.013"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {shape !== "circular" ? (
                <>
                  {shape !== "triangular" && (
                    <div className="space-y-1">
                      <label className="text-sm font-medium">Bottom Width ({units === "us" ? "ft" : "m"})</label>
                      <p className="text-xs text-muted-foreground">Channel base width (b). For rectangular: full width.</p>
                      <input value={bottom} onChange={e => setBottom(e.target.value)} placeholder="0"
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                    </div>
                  )}
                  {(shape === "trapezoidal" || shape === "triangular") && (
                    <div className="space-y-1">
                      <label className="text-sm font-medium">Side Slope (H : 1V)</label>
                      <p className="text-xs text-muted-foreground">Horizontal run per vertical rise. Earth: 1.5:1 to 3:1. Concrete: 0.5:1 to 1:1.</p>
                      <input value={side} onChange={e => setSide(e.target.value)} placeholder="2.0"
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                    </div>
                  )}
                  <div className="space-y-1">
                    <label className="text-sm font-medium">Flow Depth ({units === "us" ? "ft" : "m"})</label>
                    <p className="text-xs text-muted-foreground">Normal depth (y). Keep 10–20% freeboard below top of bank.</p>
                    <input value={depth} onChange={e => setDepth(e.target.value)} placeholder="0"
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                  </div>
                </>
              ) : (
                <div className="space-y-1">
                  <label className="text-sm font-medium">Pipe Diameter ({units === "us" ? "inches" : "mm"})</label>
                  <p className="text-xs text-muted-foreground">Internal diameter. Calculated at full-flow capacity.</p>
                  <input value={dia} onChange={e => setDia(e.target.value)} placeholder="24"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                </div>
              )}

              {solveFor === "flow" ? (
                <div className="space-y-1">
                  <label className="text-sm font-medium">Channel Slope (ft/ft or m/m)</label>
                  <p className="text-xs text-muted-foreground">Longitudinal slope. 0.5% = 0.005. Steep channel: 1%+ = 0.01.</p>
                  <input value={slope} onChange={e => setSlope(e.target.value)} placeholder="0.005"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                </div>
              ) : (
                <div className="space-y-1">
                  <label className="text-sm font-medium">Target Flow Q ({qUnit})</label>
                  <p className="text-xs text-muted-foreground">Desired discharge. Calculator returns required slope.</p>
                  <input value={targetQ} onChange={e => setTargetQ(e.target.value)} placeholder="0"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                </div>
              )}
            </div>
          </div>

          {r && (
            <div className="space-y-4">
              {r.V > (units === "us" ? 10 : 3) && (
                <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-300 flex gap-2">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-orange-400" />
                  <span><strong>High velocity.</strong> Maximum permissible velocity for unlined earth channel is {units === "us" ? "5–6 fps" : "1.5–1.8 m/s"}. Check erosion potential — consider lining or grade breaks.</span>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {[
                  { label: `Flow Rate (Q)`,          value: `${fmt3(r.Q)} ${qUnit}`,   big: true },
                  { label: `Velocity (V)`,            value: `${fmt2(r.V)} ${vUnit}`,   big: true },
                  { label: solveFor === "slope" ? "Required Slope" : "Slope (S)",
                                                      value: fmt4(r.S),                  big: true },
                  { label: `Flow Area (A)`,           value: `${fmt2(r.A)} ${aUnit}` },
                  { label: `Wetted Perimeter (P)`,    value: `${fmt2(r.P)} ${rUnit}` },
                  { label: `Hydraulic Radius (R)`,    value: `${fmt3(r.R)} ${rUnit}` },
                ].map(m => (
                  <div key={m.label} className={`rounded-xl border p-4 ${(m as any).big ? "border-primary/30 bg-primary/5" : "border-border bg-card"}`}>
                    <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className={`font-bold font-mono mt-1 ${(m as any).big ? "text-2xl text-primary" : "text-base text-foreground"}`}>{m.value}</p>
                  </div>
                ))}
              </div>
              <SaveToProject
                tool="mannings-equation"
                toolLabel="Manning's Equation Flow Calculator"
                inputs={{ shape, n, slope, depth, bottom, side, dia, units }}
                outputs={{ flowRate: fmt3(r.Q), velocity: fmt2(r.V), hydraulicRadius: fmt3(r.R), slope: fmt4(r.S) }}
              />
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Manning's Equation Reference</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
                <p><span className="text-foreground font-mono">Q = (k/n) × A × R^(2/3) × S^(1/2)</span> — k = 1.486 US, 1.0 SI. n = Manning's roughness. A = flow area. R = A/P hydraulic radius. S = slope.</p>
                <p>Froude number Fr = V / √(g×D_h). Fr &lt;1 = subcritical, Fr = 1 = critical, Fr &gt;1 = supercritical. Critical slope Sc = gn²/R^(1/3).</p>
                <p>Freeboard guidelines: USBR recommends 0.5–1.5 ft (0.15–0.45 m) for Q up to 100 cfs; more for larger flows or wave action.</p>
                <p>Standards: ASCE 7, HEC-22 (urban stormwater), HEC-15 (roadside channels), FHWA HDS-4 (open channel hydraulics).</p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
            <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Engineering Disclaimer.</strong> Results are for preliminary planning and educational reference only. Hydraulic and drainage designs for construction must be reviewed and stamped by a licensed Civil or Environmental PE in the applicable jurisdiction and in compliance with local stormwater regulations.
            </div>
          </div>

        </div>
      </div>
    </>
  );
}
