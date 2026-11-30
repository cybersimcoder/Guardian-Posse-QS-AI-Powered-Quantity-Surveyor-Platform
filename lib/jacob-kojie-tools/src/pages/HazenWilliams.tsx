import { useState, useMemo } from "react";
import { Droplets, Info, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmt2(v: number) { return v.toFixed(2); }
function fmt3(v: number) { return v.toFixed(3); }
function fmt1(v: number) { return v.toFixed(1); }

type SolveMode = "headloss" | "flow" | "size";

const C_VALUES: Record<string, number> = {
  "Ductile iron (new)":             140,
  "Ductile iron (10 yr)":           130,
  "Cast iron (new)":                130,
  "Cast iron (old, tuberculated)":   80,
  "PVC / HDPE":                     150,
  "Copper tubing":                  130,
  "Galvanized steel":               120,
  "Steel (welded/seamless)":        120,
  "Concrete (smooth)":              120,
  "Concrete (rough)":               100,
  "Vitrified clay":                 110,
  "Asbestos cement":                140,
};

// Standard pipe ID table (nominal → internal diameter, inches)
const PIPE_SIZES = [1, 1.25, 1.5, 2, 2.5, 3, 4, 6, 8, 10, 12, 16, 18, 20, 24, 30, 36];

export default function HazenWilliams() {
  const params = useCalcParams();
  const [mode, setMode]   = useState<SolveMode>((params.mode as SolveMode) ?? "headloss");
  const [C, setC]         = useState(params.C ?? "150");
  const [D, setD]         = useState(params.D ?? "4");         // pipe dia, inches or mm
  const [L, setL]         = useState(params.L ?? "1000");      // pipe length, ft or m
  const [Q, setQ]         = useState(params.Q ?? "500");       // flow, GPM or L/s
  const [hf, setHf]       = useState(params.hf ?? "20");       // head loss, ft or m
  const [units, setUnits] = useState<"us" | "si">("us");
  const [material, setMaterial] = useState("PVC / HDPE");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const Cv  = parseFloat(C) || 150;
    const Dv  = parseFloat(D) || 0;   // in or mm
    const Lv  = parseFloat(L) || 0;   // ft or m
    const Qv  = parseFloat(Q) || 0;   // GPM or L/s
    const hfv = parseFloat(hf) || 0;  // ft or m

    if (Dv <= 0 || Lv <= 0) return null;

    // Convert to US for Hazen-Williams: Q_gpm, D_in, L_ft
    const D_in  = units === "us" ? Dv : Dv / 25.4;
    const L_ft  = units === "us" ? Lv : Lv * 3.2808;
    const Q_gpm = units === "us" ? Qv : Qv * 15.8508;
    const hf_ft = units === "us" ? hfv : hfv * 3.2808;

    const A_ft2 = Math.PI * (D_in / 12) ** 2 / 4;  // pipe area, ft²

    let H_ft: number, Q_gpm_calc: number, D_in_calc: number, V_fps: number;

    if (mode === "headloss") {
      // hf = 10.67 × L × Q^1.852 / (C^1.852 × D^4.87)  [US: ft, GPM, in]
      H_ft = 10.67 * L_ft * Math.pow(Q_gpm, 1.852) / (Math.pow(Cv, 1.852) * Math.pow(D_in, 4.87));
      Q_gpm_calc = Q_gpm;
      D_in_calc = D_in;
      V_fps = Q_gpm_calc / (449 * A_ft2);

    } else if (mode === "flow") {
      // Q = 0.2785 × C × D^2.63 × S^0.54  where S = hf/L
      const S = hf_ft / L_ft;
      Q_gpm_calc = 0.2785 * Cv * Math.pow(D_in, 2.63) * Math.pow(S, 0.54);
      H_ft = hf_ft;
      D_in_calc = D_in;
      V_fps = Q_gpm_calc / (449 * A_ft2);

    } else {
      // size: D = [(10.67 × L × Q^1.852) / (C^1.852 × hf)]^(1/4.87)
      D_in_calc = Math.pow(
        (10.67 * L_ft * Math.pow(Q_gpm, 1.852)) / (Math.pow(Cv, 1.852) * hf_ft),
        1 / 4.87
      );
      // next standard size
      const nextStd = PIPE_SIZES.find(s => s >= D_in_calc) ?? PIPE_SIZES[PIPE_SIZES.length - 1];
      H_ft = 10.67 * L_ft * Math.pow(Q_gpm, 1.852) / (Math.pow(Cv, 1.852) * Math.pow(nextStd, 4.87));
      Q_gpm_calc = Q_gpm;
      const A_std = Math.PI * (nextStd / 12) ** 2 / 4;
      V_fps = Q_gpm_calc / (449 * A_std);
      D_in_calc = nextStd;
    }

    // Convert back to display units
    const H_disp  = units === "us" ? H_ft : H_ft / 3.2808;
    const Q_disp  = units === "us" ? Q_gpm_calc : Q_gpm_calc / 15.8508;
    const D_disp  = units === "us" ? D_in_calc : D_in_calc * 25.4;
    const V_disp  = units === "us" ? V_fps : V_fps * 0.3048;
    const S_disp  = H_ft / L_ft;

    const hUnit = units === "us" ? "ft" : "m";
    const qUnit = units === "us" ? "GPM" : "L/s";
    const dUnit = units === "us" ? "in" : "mm";
    const vUnit = units === "us" ? "fps" : "m/s";

    const pressureDrop_psi = units === "us" ? H_ft * 0.4335 : H_ft / 3.2808 * 9.81;  // psi or kPa

    return { H_disp, Q_disp, D_disp, V_disp, S_disp, pressureDrop_psi, hUnit, qUnit, dUnit, vUnit, pressureUnit: units === "us" ? "psi" : "kPa" };
  }, [C, D, L, Q, hf, mode, units]);

  const MODES: { val: SolveMode; label: string }[] = [
    { val: "headloss", label: "Head Loss (hf)" },
    { val: "flow",     label: "Flow Rate (Q)" },
    { val: "size",     label: "Pipe Size (D)" },
  ];

  return (
    <>
      <SiteMeta
        title="Hazen-Williams Pipe Sizing Calculator | Kojie.works"
        description="Calculate head loss, flow rate, or required pipe diameter for water supply systems using the Hazen-Williams equation. Includes velocity and pressure drop. Licensed civil engineering tool."
        canonical={`${BASE_URL}/hazen-williams`}
      />
      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <Droplets className="w-3.5 h-3.5 text-primary" />
              Civil Engineering
            </div>
            <h1 className="text-3xl font-bold">Hazen-Williams Pipe Sizing</h1>
            <p className="text-muted-foreground">Calculates head loss, flow rate, or required pipe diameter for water distribution and building supply systems. Includes pipe velocity and equivalent pressure drop.</p>
          </div>

          <div className="flex flex-wrap gap-3">
            <div className="flex gap-2 items-center">
              <span className="text-sm text-muted-foreground">Units:</span>
              {(["us", "si"] as const).map(u => (
                <button key={u} onClick={() => setUnits(u)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${u === units ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>
                  {u === "us" ? "US (GPM, in, ft)" : "SI (L/s, mm, m)"}
                </button>
              ))}
            </div>
            <div className="flex gap-2 items-center">
              <span className="text-sm text-muted-foreground">Solve for:</span>
              {MODES.map(m => (
                <button key={m.val} onClick={() => setMode(m.val)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${mode === m.val ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Pipe & System Inputs</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-sm font-medium">Pipe Material / C Factor</label>
                <p className="text-xs text-muted-foreground">Higher C = smoother, less friction. PVC = 150, old cast iron = 80.</p>
                <select value={material} onChange={e => { setMaterial(e.target.value); setC(String(C_VALUES[e.target.value])); }}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary transition-colors">
                  {Object.keys(C_VALUES).map(k => <option key={k} value={k}>{k} (C={C_VALUES[k]})</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Hazen-Williams C (manual)</label>
                <p className="text-xs text-muted-foreground">Override the C factor if required.</p>
                <input value={C} onChange={e => setC(e.target.value)} placeholder="150"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
              </div>
              {mode !== "size" && (
                <div className="space-y-1">
                  <label className="text-sm font-medium">Pipe Inside Diameter ({units === "us" ? "inches" : "mm"})</label>
                  <p className="text-xs text-muted-foreground">Internal diameter. Common sizes: {units === "us" ? "2, 3, 4, 6, 8, 10, 12 in" : "50, 75, 100, 150, 200 mm"}.</p>
                  <input value={D} onChange={e => setD(e.target.value)} placeholder="4"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                </div>
              )}
              <div className="space-y-1">
                <label className="text-sm font-medium">Pipe Length ({units === "us" ? "ft" : "m"})</label>
                <p className="text-xs text-muted-foreground">Equivalent pipe length including fittings (add 10–20% for elbows/valves).</p>
                <input value={L} onChange={e => setL(e.target.value)} placeholder="1000"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
              </div>
              {mode !== "flow" && (
                <div className="space-y-1">
                  <label className="text-sm font-medium">Flow Rate ({units === "us" ? "GPM" : "L/s"})</label>
                  <p className="text-xs text-muted-foreground">{units === "us" ? "Gallons per minute." : "Liters per second."}</p>
                  <input value={Q} onChange={e => setQ(e.target.value)} placeholder="500"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                </div>
              )}
              {mode !== "headloss" && (
                <div className="space-y-1">
                  <label className="text-sm font-medium">Allowable Head Loss ({units === "us" ? "ft" : "m"})</label>
                  <p className="text-xs text-muted-foreground">Maximum friction head loss for the run. Check available system pressure.</p>
                  <input value={hf} onChange={e => setHf(e.target.value)} placeholder="20"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                </div>
              )}
            </div>
          </div>

          {r && (
            <div className="space-y-4">
              {r.V_disp > (units === "us" ? 8 : 2.5) && (
                <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-300 flex gap-2">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-orange-400" />
                  <span><strong>High velocity.</strong> AWWA recommends {units === "us" ? "≤ 8 fps" : "≤ 2.5 m/s"} for distribution mains to limit erosion and water hammer. Consider upsizing pipe diameter.</span>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {[
                  { label: `Head Loss (hf)`,        value: `${fmt2(r.H_disp)} ${r.hUnit}`,         big: true },
                  { label: `Flow Rate (Q)`,          value: `${fmt2(r.Q_disp)} ${r.qUnit}`,         big: true },
                  { label: mode === "size" ? "Required D (calc)" : `Pipe Diameter`,
                                                     value: `${fmt1(r.D_disp)} ${r.dUnit}`,          big: true },
                  { label: "Velocity",               value: `${fmt2(r.V_disp)} ${r.vUnit}` },
                  { label: "Hydraulic Gradient (S)", value: fmt3(r.S_disp) },
                  { label: `Equiv. Pressure Drop`,   value: `${fmt2(r.pressureDrop_psi)} ${r.pressureUnit}` },
                ].map(m => (
                  <div key={m.label} className={`rounded-xl border p-4 ${(m as any).big ? "border-primary/30 bg-primary/5" : "border-border bg-card"}`}>
                    <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className={`font-bold font-mono mt-1 ${(m as any).big ? "text-2xl text-primary" : "text-base text-foreground"}`}>{m.value}</p>
                  </div>
                ))}
              </div>
              <SaveToProject
                tool="hazen-williams"
                toolLabel="Hazen-Williams Pipe Sizing Calculator"
                inputs={{ C, D, L, Q, hf, mode, units }}
                outputs={{ headLoss: fmt2(r.H_disp), flowRate: fmt2(r.Q_disp), pipeDia: fmt1(r.D_disp), velocity: fmt2(r.V_disp) }}
              />
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Hazen-Williams Reference</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
                <p><span className="text-foreground font-mono">V = 0.849 × C × R^0.63 × S^0.54</span> (SI) where R = D/4 for full pipe, S = hf/L.</p>
                <p><span className="text-foreground font-mono">hf = 10.67 × L × Q^1.852 / (C^1.852 × D^4.87)</span> (US customary: GPM, inches, feet).</p>
                <p>H-W is empirical for water at 60°F (15.6°C). For temperatures significantly different or for viscous fluids, use Darcy-Weisbach with Moody friction factor. H-W is not valid for non-Newtonian fluids or steam.</p>
                <p>AWWA velocity guidelines: 2–5 fps (0.6–1.5 m/s) for gravity mains, up to 8 fps (2.4 m/s) for force mains. Check minimum velocity (scour) ≥ 2 fps for pipes carrying solids. Standards: AWWA M11, M17, NFPA 24 (fire service mains).</p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
            <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Engineering Disclaimer.</strong> Results are for preliminary planning and educational reference only. Water distribution and fire protection designs must be reviewed and stamped by a licensed Civil or Fire Protection PE in the applicable jurisdiction per AWWA, NFPA, and local code requirements.
            </div>
          </div>

        </div>
      </div>
    </>
  );
}
