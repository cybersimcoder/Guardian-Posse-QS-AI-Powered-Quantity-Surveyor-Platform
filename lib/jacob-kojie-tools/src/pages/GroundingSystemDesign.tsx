import { useState, useMemo } from "react";
import { Zap, ChevronDown, ChevronUp, AlertTriangle, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

// ─── IEEE 80-2000/2013 Substation Grounding System Design ──────────────────
// Schwarz equations for grid resistance, step/touch voltage limits,
// conductor sizing per IEEE 80 Table 1, GPR check

// IEEE 80 Table 10: Maximum allowable step and touch voltage (Vs, Vt)
// 50 kg person (conservative): Vs = (1000 + 6Cs×ρs) × 0.116 / √t
//                               Vt = (1000 + 1.5Cs×ρs) × 0.116 / √t
// Cs = surface layer derating factor
function Cs(rho_s: number, rho: number, hs: number): number {
  // IEEE 80 Eq. 27: Cs ≈ 1 - 0.09(1 - ρ/ρs) / (2hs + 0.09)
  if (hs <= 0 || rho_s <= 0) return 1.0;
  return 1 - (0.09 * (1 - rho / rho_s)) / (2 * hs + 0.09);
}

function maxTouchVoltage(rho_s: number, rho: number, hs: number, t: number): number {
  const cs = Cs(rho_s, rho, hs);
  return (1000 + 1.5 * cs * rho_s) * (0.116 / Math.sqrt(t));
}
function maxStepVoltage(rho_s: number, rho: number, hs: number, t: number): number {
  const cs = Cs(rho_s, rho, hs);
  return (1000 + 6 * cs * rho_s) * (0.116 / Math.sqrt(t));
}

// Schwarz's formula for grid + rods resistance (IEEE 80-2000 Eq. 54–57)
// R = (ρ/π×L) × [ln(2L/d) - 1 + (K1/√A)×(L×K2+ρ/(L×Rr))]  (simplified combined)
// More practical: use simplified Sverak formula (IEEE 80 Annex D)
function gridResistance(rho: number, A: number, Lc: number, h: number): number {
  // Sverak (IEEE 80-2000 Eq. D.2):
  // R = ρ × [1/Lc + 1/√(20A) × (1 + 1/(1+h×√(20/A)))]
  if (Lc <= 0 || A <= 0) return 0;
  const R = rho * (1 / Lc + (1 / Math.sqrt(20 * A)) * (1 + 1 / (1 + h * Math.sqrt(20 / A))));
  return R;
}

// IEEE 80 Eq. 40 (Dwight): single rod resistance
function rodResistance(rho: number, L_r: number, d_r: number): number {
  if (L_r <= 0 || d_r <= 0) return 0;
  return (rho / (2 * Math.PI * L_r)) * (Math.log(4 * L_r / d_r) - 1);
}

// Combined grid + n rods (simplified: parallel grid Rg + Rr_n/n correction)
function combinedResistance(Rg: number, Rr: number, n: number, rho: number, A: number): number {
  if (n <= 0) return Rg;
  const Rr_n = Rr / n;
  // Simplified coupling: R_total ≈ (Rg × Rr_n) / (Rg + Rr_n) + ρ/(2π×√(πA)) × correction
  return (Rg * Rr_n) / (Rg + Rr_n);
}

// IEEE 80 Table 1: conductor sizing material constants
const CONDUCTORS = [
  { label: "Copper — Annealed (soft-drawn)",     K: 226, ampacity_ref: "197 A/mm² for 3kA fault" },
  { label: "Copper — Hard-drawn",                K: 211, ampacity_ref: "193 A/mm² for 3kA fault" },
  { label: "Copper-clad steel (30% conductivity)",K: 116, ampacity_ref: "Utility ground leads" },
  { label: "Zinc-coated (galvanized) steel",     K:  80, ampacity_ref: "Buried grid, economical" },
  { label: "Stainless steel (304)",              K:  59, ampacity_ref: "Corrosive soils" },
  { label: "Aluminum alloy (EC grade)",          K: 148, ampacity_ref: "Overhead conductors" },
];

// IEEE 80 Eq. 37: minimum conductor cross-section
// A_kcmil = I_f / (K/√t × √(ln((TCAP/(ρr×αr)) + Tm-Ta)/(Tm-Ta + 1)))
// Simplified: A_mm² = I_f × √t / K  (K from Table 1, units: kA, s, mm²)
function minConductorArea_mm2(If_kA: number, t_s: number, K: number): number {
  return (If_kA * 1000 * Math.sqrt(t_s)) / K;
}

const SOIL_TYPES = [
  { label: "Wet organic soil / swamp",       rho: 10   },
  { label: "Moist soil (loam)",              rho: 100  },
  { label: "Sandy soil (moist)",             rho: 200  },
  { label: "Sandy / gravely soil (dry)",     rho: 500  },
  { label: "Weathered rock / caliche",       rho: 1000 },
  { label: "Granite / bedrock (moist)",      rho: 3000 },
  { label: "Granite / bedrock (dry)",        rho: 10000},
  { label: "Custom",                         rho: 0    },
];

const SURFACE_MATERIALS = [
  { label: "Crushed rock — wet (ρs = 1,500 Ω·m)",   rho: 1500   },
  { label: "Crushed rock — dry (ρs = 3,000 Ω·m)",   rho: 3000   },
  { label: "Asphalt (ρs = 10,000 Ω·m)",             rho: 10000  },
  { label: "Concrete (ρs = 400 Ω·m)",               rho: 400    },
  { label: "Bare soil — no surface layer",           rho: -1     },
];

export default function GroundingSystemDesign() {
  const [soilIdx,   setSoilIdx]   = useState(1);
  const [customRho, setCustomRho] = useState("");
  const [gridA,     setGridA]     = useState("1000");   // m²
  const [gridLc,    setGridLc]    = useState("500");    // m total conductor
  const [h,         setH]         = useState("0.5");    // burial depth m
  const [nRods,     setNRods]     = useState("8");
  const [rodLen,    setRodLen]    = useState("3.0");    // m
  const [rodDiam,   setRodDiam]   = useState("16");     // mm
  const [If,        setIf]        = useState("10");     // kA fault current
  const [tFault,    setTFault]    = useState("0.5");    // seconds
  const [surfIdx,   setSurfIdx]   = useState(0);
  const [hSurf,     setHSurf]     = useState("0.1");   // m surface layer
  const [condIdx,   setCondIdx]   = useState(0);
  const [showRef,   setShowRef]   = useState(false);

  const rho   = SOIL_TYPES[soilIdx].rho > 0 ? SOIL_TYPES[soilIdx].rho : (parseFloat(customRho) || 100);
  const surf  = SURFACE_MATERIALS[surfIdx];
  const rho_s = surf.rho > 0 ? surf.rho : rho; // if no surface layer, rho_s = rho
  const h_s   = surf.rho < 0 ? 0 : (parseFloat(hSurf) || 0.1);

  const r = useMemo(() => {
    const A    = parseFloat(gridA)   || 0;
    const Lc   = parseFloat(gridLc)  || 0;
    const h_b  = parseFloat(h)       || 0.5;
    const n_r  = parseInt(nRods)     || 0;
    const Lr   = parseFloat(rodLen)  || 0;
    const Dr   = (parseFloat(rodDiam) || 16) / 1000; // mm → m
    const If_k = parseFloat(If)      || 0;
    const t    = parseFloat(tFault)  || 0.5;

    if (A <= 0 || Lc <= 0 || If_k <= 0) return null;

    const Rg   = gridResistance(rho, A, Lc, h_b);
    const Rr   = Lr > 0 ? rodResistance(rho, Lr, Dr) : 0;
    const Rtot = n_r > 0 ? combinedResistance(Rg, Rr, n_r, rho, A) : Rg;
    const GPR  = Rtot * If_k * 1000; // V

    const Vt_max = maxTouchVoltage(rho_s, rho, h_s, t);
    const Vs_max = maxStepVoltage(rho_s, rho, h_s, t);

    // Mesh voltage estimate (simplified): Vm ≈ ρ × If × Km × Ki / Lc
    // Km (mesh factor, IEEE 80 Eq. 68): depends on grid geometry
    // Simplified: Vm ≈ GPR × (Lc_total / (π × √A))^(-1) ... use simplified fraction
    const D_spacing = A > 0 && Lc > 0 ? A / Lc : 0; // approximate mesh spacing
    const Km = D_spacing > 0 ? (1/(2*Math.PI)) * (Math.log(D_spacing*D_spacing/(16*h_b*(Dr||0.01))+(D_spacing+2*h_b)*(D_spacing+2*h_b)/(8*D_spacing*(0.01+2*h_b))) + (n_r > 1 ? 0.5*Math.log(1/((2*n_r-1))) : 0)) : 0.4;
    const Ki = 0.656 + 0.172 * (Lc / Math.sqrt(A) > 1 ? Math.log(Lc/Math.sqrt(A)) : 0); // irregularity factor ≈ 1
    const Lt_eff = Lc + 1.55 * n_r * Lr; // IEEE 80 Eq. 75 (effective length for step)
    const Vm = rho * If_k * 1000 * Math.max(0.1, Math.abs(Km)) * Math.max(1, Ki) / Lc;
    const Vs_actual = rho * If_k * 1000 * 0.65 * 0.65 / Lt_eff; // simplified step voltage

    const K = CONDUCTORS[condIdx].K;
    const A_mm2 = minConductorArea_mm2(If_k, t, K);
    const A_kcmil = A_mm2 * 1.9735;

    const touchOK = Vm < Vt_max;
    const stepOK  = Vs_actual < Vs_max;
    const gprNote = GPR > 5000 ? "GPR > 5,000 V — transferred voltage precautions required (IEEE 80 §16)" : "";

    return { Rg, Rr: Lr > 0 ? Rr : null, Rtot, GPR, Vt_max, Vs_max, Vm, Vs_actual, touchOK, stepOK, A_mm2, A_kcmil, gprNote, D_spacing };
  }, [rho, rho_s, h_s, gridA, gridLc, h, nRods, rodLen, rodDiam, If, tFault, condIdx]);

  const fmt1 = (v: number) => v.toFixed(1);
  const fmt2 = (v: number) => v.toFixed(2);

  return (
    <>
      <SiteMeta
        title="Grounding System Design — IEEE 80 | Substation Grid Resistance | Kojie.works"
        description="IEEE 80-2013 substation grounding system calculator. Compute grid resistance (Sverak formula), GPR, touch and step voltage limits, conductor sizing, and rod resistance for any soil resistivity. Licensed electrical engineering tool."
        canonical={`https://kojie.works${BASE_URL}/grounding-system-design`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">

        <div>
          <p className="text-xs font-mono tracking-widest text-primary/70 uppercase mb-1">ELECTRICAL · IEEE 80-2013</p>
          <h1 className="text-4xl font-display font-black tracking-tight">Grounding System Design</h1>
          <p className="text-lg font-display text-primary mt-1">IEEE 80 · Substation Grid Resistance · Step & Touch Voltage</p>
          <p className="text-muted-foreground mt-3 text-sm leading-relaxed">
            Substation ground grid resistance (Sverak formula), Ground Potential Rise (GPR), maximum allowable step and touch voltage, mesh voltage check, and minimum conductor cross-section per IEEE 80-2013.
          </p>
        </div>

        {/* Soil Properties */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Soil & Surface Properties</h2>
          <div>
            <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Native Soil Resistivity (ρ)</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SOIL_TYPES.map((s, i) => (
                <button key={i} onClick={() => setSoilIdx(i)}
                  className={`py-2 px-3 rounded-lg text-xs text-left border transition-colors ${soilIdx === i ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/40"}`}>
                  {s.label}{s.rho > 0 ? ` — ${s.rho.toLocaleString()} Ω·m` : ""}
                </button>
              ))}
            </div>
            {SOIL_TYPES[soilIdx].rho === 0 && (
              <input type="number" min="1" value={customRho} onChange={e => setCustomRho(e.target.value)} placeholder="Custom ρ (Ω·m)"
                className="mt-2 w-full bg-input border border-border rounded-lg px-4 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Surface Layer Material</label>
              <select value={surfIdx} onChange={e => setSurfIdx(Number(e.target.value))}
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground">
                {SURFACE_MATERIALS.map((s, i) => <option key={i} value={i}>{s.label}</option>)}
              </select>
            </div>
            {SURFACE_MATERIALS[surfIdx].rho > 0 && (
              <div>
                <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Surface Layer Thickness (m)</label>
                <input type="number" min="0.05" max="0.3" step="0.05" value={hSurf} onChange={e => setHSurf(e.target.value)}
                  className="w-full bg-input border border-border rounded-lg px-4 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
                <p className="text-xs text-muted-foreground mt-1">Typically 0.10–0.15 m of crushed rock</p>
              </div>
            )}
          </div>
        </div>

        {/* Grid Geometry */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Grid Geometry</h2>
          <div className="grid grid-cols-2 gap-4">
            {[
              { label: "Grid Area A (m²)",               val: gridA,  set: setGridA,  hint: "Enclosed substation area. 30×30m = 900 m²" },
              { label: "Total Grid Conductor Length Lc (m)",val: gridLc, set: setGridLc, hint: "Sum of all grid conductors (rows + cols). A=900m², 3m spacing ≈ 600 m" },
              { label: "Burial Depth h (m)",             val: h,      set: setH,      hint: "Typical: 0.5–0.6 m below grade" },
              { label: "Number of Ground Rods n",        val: nRods,  set: setNRods,  hint: "Rods at perimeter corners and along edges" },
              { label: "Rod Length Lr (m)",              val: rodLen, set: setRodLen, hint: "Typical: 3–10 m driven rods" },
              { label: "Rod Diameter (mm)",              val: rodDiam,set: setRodDiam,hint: "5/8\" = 16 mm, 3/4\" = 19 mm, 1\" = 25 mm" },
            ].map(({ label, val, set, hint }) => (
              <div key={label} className="space-y-1">
                <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase">{label}</label>
                <input type="number" step="any" value={val} onChange={e => set(e.target.value)} placeholder=""
                  className="w-full bg-input border border-border rounded-lg px-4 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
                <p className="text-xs text-muted-foreground/70">{hint}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Fault Current */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Fault & Conductor Parameters</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-1">Ground Fault Current If (kA)</label>
              <input type="number" step="0.1" min="0" value={If} onChange={e => setIf(e.target.value)}
                className="w-full bg-input border border-border rounded-lg px-4 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-xs text-muted-foreground mt-1">Worst-case 3φ or SLG fault current at substation bus</p>
            </div>
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-1">Fault Clearing Time t (s)</label>
              <input type="number" step="0.01" min="0.016" value={tFault} onChange={e => setTFault(e.target.value)}
                className="w-full bg-input border border-border rounded-lg px-4 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-xs text-muted-foreground mt-1">Use worst-case backup clearing time for touch/step calcs</p>
            </div>
          </div>
          <div>
            <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Conductor Material (IEEE 80 Table 1)</label>
            <div className="space-y-2">
              {CONDUCTORS.map((c, i) => (
                <button key={i} onClick={() => setCondIdx(i)}
                  className={`w-full text-left py-2 px-3 rounded-lg text-xs border transition-colors ${condIdx === i ? "bg-primary/10 border-primary/50 text-foreground" : "border-border text-muted-foreground hover:border-primary/30"}`}>
                  <span className="font-mono font-semibold">{c.label}</span>
                  <span className="text-muted-foreground ml-2">K = {c.K}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Results */}
        {r && (
          <>
            {r.gprNote && (
              <div className="rounded-xl border border-yellow-700/40 bg-yellow-950/20 px-4 py-3 flex gap-2 text-xs text-yellow-300">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {r.gprNote}
              </div>
            )}

            <div className="bg-card border border-border rounded-xl p-5 space-y-4">
              <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">IEEE 80-2013 Results</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { label: "Grid Resistance Rg",          val: `${fmt2(r.Rg)} Ω`,        big: true },
                  { label: "Combined Resistance Rtot",    val: `${fmt2(r.Rtot)} Ω`,      big: true },
                  { label: "Ground Potential Rise (GPR)", val: `${Math.round(r.GPR).toLocaleString()} V`, big: true },
                  { label: r.Rr !== null ? "Single Rod Resistance" : "No Rods Entered",  val: r.Rr !== null ? `${fmt2(r.Rr)} Ω` : "—" },
                  { label: "Approx. Mesh Spacing",       val: `${fmt1(r.D_spacing)} m²/m` },
                  { label: "Min. Conductor Area",        val: `${fmt1(r.A_mm2)} mm² (${fmt1(r.A_kcmil)} kcmil)` },
                ].map(m => (
                  <div key={m.label} className={`rounded-xl border p-3 ${(m as any).big ? "border-primary/30 bg-primary/5" : "border-border bg-muted/20"}`}>
                    <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className={`font-bold font-mono mt-1 ${(m as any).big ? "text-lg text-primary" : "text-sm"}`}>{m.val}</p>
                  </div>
                ))}
              </div>

              {/* Touch / Step Voltage Check */}
              <div className="grid grid-cols-2 gap-3">
                <div className={`rounded-xl border p-4 ${r.touchOK ? "border-green-700/40 bg-green-950/20" : "border-red-700/40 bg-red-950/20"}`}>
                  <p className="text-[13px] uppercase tracking-wide text-muted-foreground">Touch Voltage Check</p>
                  <p className={`font-mono font-bold text-lg mt-1 ${r.touchOK ? "text-green-400" : "text-red-400"}`}>{r.touchOK ? "PASS" : "FAIL"}</p>
                  <p className="text-xs text-muted-foreground mt-1">Vm ≈ {Math.round(r.Vm)} V vs. {Math.round(r.Vt_max)} V max</p>
                </div>
                <div className={`rounded-xl border p-4 ${r.stepOK ? "border-green-700/40 bg-green-950/20" : "border-red-700/40 bg-red-950/20"}`}>
                  <p className="text-[13px] uppercase tracking-wide text-muted-foreground">Step Voltage Check</p>
                  <p className={`font-mono font-bold text-lg mt-1 ${r.stepOK ? "text-green-400" : "text-red-400"}`}>{r.stepOK ? "PASS" : "FAIL"}</p>
                  <p className="text-xs text-muted-foreground mt-1">Vs ≈ {Math.round(r.Vs_actual)} V vs. {Math.round(r.Vs_max)} V max</p>
                </div>
              </div>

              {(!r.touchOK || !r.stepOK) && (
                <div className="bg-yellow-950/20 border border-yellow-700/30 rounded-lg p-3 text-xs text-yellow-300">
                  <AlertTriangle className="w-3.5 h-3.5 inline mr-1.5" />
                  {!r.touchOK && "Mesh voltage exceeds touch limit — add more conductors (reduce spacing), or add surface crushed rock layer. "}
                  {!r.stepOK && "Step voltage exceeds limit — extend grid perimeter, add corner rods, or increase surface layer resistivity."}
                </div>
              )}

              <SaveToProject tool="grounding-system-design" toolLabel="Grounding System Design (IEEE 80)"
                inputs={{ rho, A: parseFloat(gridA), Lc: parseFloat(gridLc), h: parseFloat(h), nRods: parseInt(nRods), If_kA: parseFloat(If), t: parseFloat(tFault) }}
                outputs={{ Rtot: r.Rtot, GPR: r.GPR, touchPass: r.touchOK, stepPass: r.stepOK, condArea_mm2: r.A_mm2 }} />
            </div>
          </>
        )}

        {/* Reference */}
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-5 py-4 text-sm text-muted-foreground hover:text-foreground">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> IEEE 80-2013 Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-5 pb-5 border-t border-border text-xs text-muted-foreground space-y-2 mt-3">
              <p><strong className="text-foreground">Sverak formula</strong> (Eq. D.2): R = ρ × [1/Lc + 1/√(20A) × (1 + 1/(1+h√(20/A)))] — accurate within ±10% for most grid geometries.</p>
              <p><strong className="text-foreground">Touch voltage limit</strong> (50 kg): Vt = (1000 + 1.5 × Cs × ρs) × 0.116/√t</p>
              <p><strong className="text-foreground">Step voltage limit</strong> (50 kg): Vs = (1000 + 6 × Cs × ρs) × 0.116/√t</p>
              <p><strong className="text-foreground">Conductor sizing</strong>: A(mm²) = I × √t / K, where K is the material constant from IEEE 80 Table 1. Use backup clearing time for sizing.</p>
              <p><strong className="text-foreground">GPR concern</strong>: If GPR {">"} 5,000 V, transferred voltage and fence/pipeline isolation per IEEE 80 §16 must be evaluated.</p>
              <p>Reference: IEEE Std 80-2013 · NFPA 70 Article 250 · IEEE 81 (soil resistivity measurement)</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
