import { useState, useMemo } from "react";
import { Activity, Info, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmt3(v: number) { return v.toFixed(3); }
function fmt2(v: number) { return v.toFixed(2); }
function fmt1(v: number) { return v.toFixed(1); }

type BeamType = "simple" | "cantilever" | "fixed_fixed";

export default function BeamCalculator() {
  const params = useCalcParams();
  const [beamType, setBeamType] = useState<BeamType>((params.type as BeamType) ?? "simple");
  const [load, setLoad]     = useState(params.load ?? "");       // kips or kN
  const [span, setSpan]     = useState(params.span ?? "");       // ft or m
  const [E, setE]           = useState(params.E ?? "29000");     // ksi or GPa
  const [I, setI]           = useState(params.I ?? "");          // in⁴ or mm⁴/1e6
  const [units, setUnits]   = useState<"us" | "si">("us");
  const [loadType, setLoadType] = useState<"udl" | "point">("udl");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const w = parseFloat(load) || 0;
    const L = parseFloat(span) || 0;
    const Ev = parseFloat(E) || 0;
    const Iv = parseFloat(I) || 0;
    if (w <= 0 || L <= 0) return null;

    let Rmax: number, Vmax: number, Mmax: number, delta: number;
    let unit_M: string, unit_V: string, unit_d: string;

    if (units === "us") {
      const L_in = L * 12;  // span in inches for deflection
      unit_M = "kip·ft"; unit_V = "kips"; unit_d = "in";

      if (loadType === "udl") {
        // w in kips/ft
        if (beamType === "simple") {
          Vmax = w * L / 2;
          Mmax = w * L * L / 8;
          Rmax = Vmax;
          delta = Iv > 0 && Ev > 0 ? (5 * (w / 12) * Math.pow(L_in, 4)) / (384 * Ev * Iv) : 0;
        } else if (beamType === "cantilever") {
          Vmax = w * L;
          Mmax = w * L * L / 2;
          Rmax = Vmax;
          delta = Iv > 0 && Ev > 0 ? ((w / 12) * Math.pow(L_in, 4)) / (8 * Ev * Iv) : 0;
        } else {
          // Fixed-fixed UDL
          Vmax = w * L / 2;
          Mmax = w * L * L / 12;   // fixed-end moment; mid-span = wL²/24
          Rmax = Vmax;
          delta = Iv > 0 && Ev > 0 ? ((w / 12) * Math.pow(L_in, 4)) / (384 * Ev * Iv) : 0;
        }
      } else {
        // Point load P in kips at mid-span (simple/fixed) or at free end (cantilever)
        const P = w;
        if (beamType === "simple") {
          Vmax = P / 2;
          Mmax = P * L / 4;
          Rmax = Vmax;
          delta = Iv > 0 && Ev > 0 ? (P * 1000 * Math.pow(L_in, 3)) / (48 * Ev * Iv) : 0;
        } else if (beamType === "cantilever") {
          Vmax = P;
          Mmax = P * L;
          Rmax = Vmax;
          delta = Iv > 0 && Ev > 0 ? (P * 1000 * Math.pow(L_in, 3)) / (3 * Ev * Iv) : 0;
        } else {
          Vmax = P / 2;
          Mmax = P * L / 8;
          Rmax = Vmax;
          delta = Iv > 0 && Ev > 0 ? (P * 1000 * Math.pow(L_in, 3)) / (192 * Ev * Iv) : 0;
        }
      }
    } else {
      // SI: w in kN/m or kN, L in m, E in GPa, I in cm⁴
      const E_kN_m2 = Ev * 1e6;            // GPa → kN/m²
      const I_m4 = Iv * 1e-8;              // cm⁴ → m⁴
      unit_M = "kN·m"; unit_V = "kN"; unit_d = "mm";

      if (loadType === "udl") {
        if (beamType === "simple") {
          Vmax = w * L / 2; Mmax = w * L * L / 8; Rmax = Vmax;
          delta = I_m4 > 0 && E_kN_m2 > 0 ? (5 * w * Math.pow(L, 4)) / (384 * E_kN_m2 * I_m4) * 1000 : 0;
        } else if (beamType === "cantilever") {
          Vmax = w * L; Mmax = w * L * L / 2; Rmax = Vmax;
          delta = I_m4 > 0 && E_kN_m2 > 0 ? (w * Math.pow(L, 4)) / (8 * E_kN_m2 * I_m4) * 1000 : 0;
        } else {
          Vmax = w * L / 2; Mmax = w * L * L / 12; Rmax = Vmax;
          delta = I_m4 > 0 && E_kN_m2 > 0 ? (w * Math.pow(L, 4)) / (384 * E_kN_m2 * I_m4) * 1000 : 0;
        }
      } else {
        const P = w;
        if (beamType === "simple") {
          Vmax = P / 2; Mmax = P * L / 4; Rmax = Vmax;
          delta = I_m4 > 0 && E_kN_m2 > 0 ? (P * Math.pow(L, 3)) / (48 * E_kN_m2 * I_m4) * 1000 : 0;
        } else if (beamType === "cantilever") {
          Vmax = P; Mmax = P * L; Rmax = Vmax;
          delta = I_m4 > 0 && E_kN_m2 > 0 ? (P * Math.pow(L, 3)) / (3 * E_kN_m2 * I_m4) * 1000 : 0;
        } else {
          Vmax = P / 2; Mmax = P * L / 8; Rmax = Vmax;
          delta = I_m4 > 0 && E_kN_m2 > 0 ? (P * Math.pow(L, 3)) / (192 * E_kN_m2 * I_m4) * 1000 : 0;
        }
      }
    }

    const span_val = parseFloat(span) || 1;
    const L_in = span_val * (units === "us" ? 12 : 1000);
    const L360 = L_in / 360;
    const L240 = L_in / 240;

    return { Rmax, Vmax, Mmax, delta, L360, L240, unit_M, unit_V, unit_d };
  }, [load, span, E, I, beamType, loadType, units]);

  const BEAM_TYPES = [
    { val: "simple",      label: "Simply Supported" },
    { val: "cantilever",  label: "Cantilever" },
    { val: "fixed_fixed", label: "Fixed-Fixed" },
  ] as const;

  const LOAD_TYPES = [
    { val: "udl",   label: units === "us" ? "UDL (kips/ft)" : "UDL (kN/m)" },
    { val: "point", label: units === "us" ? "Point Load (kips)" : "Point Load (kN)" },
  ] as const;

  return (
    <>
      <SiteMeta
        title="Beam Load & Deflection Calculator | Kojie.works"
        description="Calculate reactions, maximum shear, bending moment, and mid-span deflection for simply supported, cantilever, and fixed-fixed beams. UDL and point load. Free civil structural tool."
        canonical={`${BASE_URL}/beam-calculator`}
      />
      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <Activity className="w-3.5 h-3.5 text-primary" />
              Civil Engineering
            </div>
            <h1 className="text-3xl font-bold">Beam Load & Deflection Calculator</h1>
            <p className="text-muted-foreground">Computes reactions, maximum shear, bending moment, and mid-span deflection for simply supported, cantilever, and fixed-fixed beams under UDL or point load.</p>
          </div>

          <div className="flex flex-wrap gap-3">
            <div className="flex gap-2 items-center">
              <span className="text-sm text-muted-foreground">Units:</span>
              {(["us", "si"] as const).map(u => (
                <button key={u} onClick={() => setUnits(u)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${units === u ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>
                  {u === "us" ? "US (kips, ft, in)" : "SI (kN, m, cm⁴)"}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Beam Configuration</h2>

            <div className="space-y-3">
              <div>
                <label className="text-sm font-medium block mb-2">Beam Type</label>
                <div className="flex flex-wrap gap-2">
                  {BEAM_TYPES.map(t => (
                    <button key={t.val} onClick={() => setBeamType(t.val)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${beamType === t.val ? "bg-primary text-primary-foreground" : "bg-background border border-border text-muted-foreground"}`}>
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-sm font-medium block mb-2">Load Type</label>
                <div className="flex flex-wrap gap-2">
                  {LOAD_TYPES.map(t => (
                    <button key={t.val} onClick={() => setLoadType(t.val as "udl" | "point")} className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${loadType === t.val ? "bg-primary text-primary-foreground" : "bg-background border border-border text-muted-foreground"}`}>
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  label: loadType === "udl" ? `Load Intensity (${units === "us" ? "kips/ft" : "kN/m"})` : `Point Load (${units === "us" ? "kips" : "kN"})`,
                  val: load, set: setLoad,
                  hint: loadType === "udl" ? "Uniformly distributed load including self-weight, DL + LL" : "Concentrated load at mid-span (simple/fixed) or free end (cantilever)",
                },
                { label: `Span / Length (${units === "us" ? "ft" : "m"})`, val: span, set: setSpan, hint: "Clear span for simple/fixed, projection length for cantilever" },
                { label: `Modulus of Elasticity E (${units === "us" ? "ksi" : "GPa"})`, val: E, set: setE, hint: units === "us" ? "Steel = 29,000 ksi. Concrete = 33w^1.5√f'c ksi (≈ 3,600 ksi for 4,000 psi)" : "Steel = 200 GPa. Concrete ≈ 25 GPa for 30 MPa." },
                { label: `Moment of Inertia I (${units === "us" ? "in⁴" : "cm⁴"})`, val: I, set: setI, hint: units === "us" ? "W8×31 = 110 in⁴, W12×53 = 425 in⁴. Leave blank to skip deflection." : "HEA 200 = 3,690 cm⁴. Leave blank to skip deflection." },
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
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: "Max Reaction (R)", value: `${fmt2(r.Rmax)} ${r.unit_V}`, big: true },
                  { label: "Max Shear (V)",    value: `${fmt2(r.Vmax)} ${r.unit_V}`, big: true },
                  { label: "Max Moment (M)",   value: `${fmt2(r.Mmax)} ${r.unit_M}`, big: true },
                  { label: "Max Deflection",   value: parseFloat(I) > 0 ? `${fmt3(r.delta)} ${r.unit_d}` : "—", big: true },
                  { label: "L/360 limit",      value: parseFloat(I) > 0 ? `${fmt2(r.L360)} ${r.unit_d}` : "—" },
                  { label: "L/240 limit",      value: parseFloat(I) > 0 ? `${fmt2(r.L240)} ${r.unit_d}` : "—" },
                  { label: "L/Δ check",        value: parseFloat(I) > 0 && r.delta > 0 ? `L/${fmt1(parseFloat(span) * (units === "us" ? 12 : 1000) / r.delta)}` : "—" },
                ].map(m => (
                  <div key={m.label} className={`rounded-xl border p-4 ${(m as any).big ? "border-primary/30 bg-primary/5" : "border-border bg-card"}`}>
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className={`font-bold font-mono mt-1 ${(m as any).big ? "text-xl text-primary" : "text-base text-foreground"}`}>{m.value}</p>
                  </div>
                ))}
              </div>

              {parseFloat(I) > 0 && r.delta > r.L240 && (
                <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-300 flex gap-2">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-orange-400" />
                  <span><strong>Deflection exceeds L/240.</strong> IBC live load deflection limit for floor members is L/360; for combined DL+LL it is L/240. Increase section depth or reduce span.</span>
                </div>
              )}

              <SaveToProject
                tool="beam-calculator"
                toolLabel="Beam Load & Deflection Calculator"
                inputs={{ beamType, loadType, load, span, E, I, units }}
                outputs={{ reaction: fmt2(r.Rmax), maxShear: fmt2(r.Vmax), maxMoment: fmt2(r.Mmax), maxDeflection: fmt3(r.delta) }}
              />
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Beam Engineering Reference</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
                <p><strong className="text-foreground">Simply Supported UDL:</strong> R = wL/2, M_max = wL²/8 (mid-span), δ = 5wL⁴/(384EI)</p>
                <p><strong className="text-foreground">Simply Supported Point (mid):</strong> R = P/2, M_max = PL/4, δ = PL³/(48EI)</p>
                <p><strong className="text-foreground">Cantilever UDL:</strong> R = wL, M_max = wL²/2 (fixed end), δ = wL⁴/(8EI)</p>
                <p><strong className="text-foreground">Cantilever Point (tip):</strong> R = P, M_max = PL, δ = PL³/(3EI)</p>
                <p><strong className="text-foreground">Fixed-Fixed UDL:</strong> R = wL/2, M_end = wL²/12, M_mid = wL²/24, δ = wL⁴/(384EI)</p>
                <p>IBC deflection limits: L/360 (live load, floor), L/240 (D+L, floor), L/120 (roof, non-structural). Standards: AISC 360-22, ACI 318-19, ASCE 7-22.</p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
            <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Engineering Disclaimer.</strong> Results are for preliminary planning and educational reference only. They are not a substitute for review and stamping by a licensed Professional Engineer (PE). All structural designs used in construction must be reviewed and sealed by a PE licensed in the applicable jurisdiction per state licensing laws and IBC requirements.
            </div>
          </div>

        </div>
      </div>
    </>
  );
}
