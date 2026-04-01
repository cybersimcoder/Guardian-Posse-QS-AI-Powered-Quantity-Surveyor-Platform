import { useState, useMemo } from "react";
import { Settings, Info, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

const MATERIALS_SPRING = [
  { label: "Music Wire (ASTM A228)", G_psi: 11.5e6, Su_coeff: 0.67 },
  { label: "Hard Drawn (ASTM A227)", G_psi: 11.5e6, Su_coeff: 0.60 },
  { label: "Chrome-Vanadium (ASTM A232)", G_psi: 11.5e6, Su_coeff: 0.65 },
  { label: "Chrome-Silicon (ASTM A401)", G_psi: 11.5e6, Su_coeff: 0.65 },
  { label: "302 Stainless (ASTM A313)", G_psi: 10.0e6, Su_coeff: 0.58 },
];

export default function SpringDesignCalculator() {
  const [units, setUnits] = useCalcParams<"US" | "SI">("units", "US");
  const [d, setD] = useCalcParams("d", "0.125");
  const [D, setDo] = useCalcParams("D", "1.0");
  const [Na, setNa] = useCalcParams("Na", "10");
  const [Lf, setLf] = useCalcParams("Lf", "3.0");
  const [matIdx, setMatIdx] = useCalcParams("matIdx", "0");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const isUS = units === "US";
    const d_in = isUS ? parseFloat(d) : parseFloat(d) / 25.4;
    const D_in = isUS ? parseFloat(D) : parseFloat(D) / 25.4;
    const na = parseFloat(Na) || 0;
    const Lf_in = isUS ? parseFloat(Lf) : parseFloat(Lf) / 25.4;
    const mat = MATERIALS_SPRING[parseInt(matIdx)] ?? MATERIALS_SPRING[0];
    if (!d_in || !D_in || !na || !Lf_in) return null;
    const C = D_in / d_in;
    const k_lbperin = (mat.G_psi * d_in ** 4) / (8 * D_in ** 3 * na);
    const Ls = (na + 2) * d_in;
    const delta_max = Lf_in - Ls;
    const F_max = k_lbperin * delta_max;
    const Kw = (4 * C - 1) / (4 * C - 4) + 0.615 / C;
    const tau_max = (Kw * 8 * F_max * D_in) / (Math.PI * d_in ** 3);
    const Su_approx = mat.Su_coeff * 350000 / d_in ** 0.146;
    const Sys = 0.65 * Su_approx;
    return {
      C, k_lbperin, k_Nmm: k_lbperin * 175.127,
      Ls_in: Ls, Ls_mm: Ls * 25.4,
      delta_max_in: delta_max, delta_max_mm: delta_max * 25.4,
      F_max_lbf: F_max, F_max_N: F_max * 4.448,
      tau_max_psi: tau_max, tau_max_MPa: tau_max * 0.006895,
      Sys_psi: Sys, Sys_MPa: Sys * 0.006895,
      SF: Sys / tau_max, Kw,
    };
  }, [d, D, Na, Lf, matIdx, units]);

  const fmt2 = (v: number) => v.toFixed(2);
  const fmt0 = (v: number) => v.toFixed(0);
  const isUS = units === "US";

  return (
    <>
      <SiteMeta
        title="Compression Spring Design Calculator | Rate, Stress, Solid Height — Kojie Tools"
        description="Calculate compression spring rate, solid height, maximum deflection, Wahl stress correction, and safety factor. Music wire, hard-drawn, chrome-vanadium, stainless steel."
        canonical={`https://kojie.works${BASE_URL}/spring-design-calculator`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Mechanical Engineering</p>
          <h1 className="text-3xl font-display font-bold text-foreground">Compression Spring Design</h1>
          <p className="text-muted-foreground mt-2">Spring rate, solid height, maximum deflection and force, Wahl-corrected shear stress, and safety factor for helical compression springs.</p>
        </div>

        <div className="flex gap-2">
          {(["US", "SI"] as const).map(u => (
            <button key={u} onClick={() => setUnits(u)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${units === u ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}>{u === "US" ? "US (in, lbf, psi)" : "SI (mm, N, MPa)"}</button>
          ))}
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Spring Geometry & Material</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-semibold text-foreground">Wire Diameter d ({isUS ? "in" : "mm"})</label>
              <p className="text-xs text-muted-foreground mb-1">Diameter of the spring wire</p>
              <input type="number" min="0.01" step="0.01" value={d} onChange={e => setD(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Mean Coil Diameter D ({isUS ? "in" : "mm"})</label>
              <p className="text-xs text-muted-foreground mb-1">Center-to-center of wire, not OD</p>
              <input type="number" min="0.1" step="0.1" value={D} onChange={e => setDo(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Active Coils (Na)</label>
              <p className="text-xs text-muted-foreground mb-1">Number of active (free) coils</p>
              <input type="number" min="2" step="1" value={Na} onChange={e => setNa(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Free Length Lf ({isUS ? "in" : "mm"})</label>
              <p className="text-xs text-muted-foreground mb-1">Unloaded spring length</p>
              <input type="number" min="0.1" step="0.1" value={Lf} onChange={e => setLf(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div className="col-span-2">
              <label className="text-sm font-semibold text-foreground">Wire Material</label>
              <p className="text-xs text-muted-foreground mb-1">Sets shear modulus G and ultimate tensile strength</p>
              <select value={matIdx} onChange={e => setMatIdx(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm">
                {MATERIALS_SPRING.map((m, i) => <option key={i} value={i}>{m.label}</option>)}
              </select>
            </div>
          </div>
        </div>

        {r && (
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Spring Results</p>
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: "Spring Index C", value: r.C.toFixed(2), sub: "D/d — target 4–12 for good design" },
                { label: "Spring Rate k", value: isUS ? `${r.k_lbperin.toFixed(2)} lb/in` : `${r.k_Nmm.toFixed(2)} N/mm`, sub: "Force per unit deflection" },
                { label: "Solid Height Ls", value: isUS ? `${r.Ls_in.toFixed(3)} in` : `${r.Ls_mm.toFixed(2)} mm`, sub: "(Na + 2) × d (closed+ground ends)" },
                { label: "Max Deflection", value: isUS ? `${r.delta_max_in.toFixed(3)} in` : `${r.delta_max_mm.toFixed(2)} mm`, sub: "Lf − Ls (to solid)" },
                { label: "Force at Solid", value: isUS ? `${r.F_max_lbf.toFixed(1)} lbf` : `${r.F_max_N.toFixed(1)} N`, sub: "Max force (fully compressed)" },
                { label: "Safety Factor", value: r.SF.toFixed(2), sub: r.SF >= 1.2 ? "✓ Acceptable" : "⚠ Increase d or reduce load" },
              ].map(({ label, value, sub }) => (
                <div key={label} className="rounded-xl border border-border bg-background p-4">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-xl font-bold text-primary mt-1">{value}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
                </div>
              ))}
            </div>
            <SaveToProject
              tool="spring-design-calculator"
              toolLabel="Compression Spring Design Calculator"
              inputs={{ d, D, Na, Lf, matIdx, units }}
              outputs={{ springRate: isUS ? `${r.k_lbperin.toFixed(2)} lb/in` : `${r.k_Nmm.toFixed(2)} N/mm`, C: r.C.toFixed(2), SF: r.SF.toFixed(2) }}
            />
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Spring Engineering Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
              <p><span className="text-foreground font-mono">k = Gd⁴ / (8D³Na)</span> — Spring rate. G = shear modulus (11.5 Mpsi for steel, 10.0 for SS).</p>
              <p><span className="text-foreground font-mono">Kw = (4C−1)/(4C−4) + 0.615/C</span> — Wahl stress correction factor for curvature + direct shear. τ = Kw × 8FD/(πd³).</p>
              <p>Spring index C = D/d. C &lt; 4: difficult to manufacture; C &gt; 12: buckling risk. S_sy ≈ 0.65 S_u for static loading. For fatigue, use Goodman or modified Goodman diagram. Standards: SAE HS-788, ASTM A228/A227/A232/A313.</p>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Engineering Disclaimer.</strong> Results are for preliminary spring selection and educational reference only. Springs for safety-critical applications (pressure relief, valve actuation, suspension) must be designed to fatigue life requirements and reviewed by a licensed Mechanical PE.
          </div>
        </div>
      </div>
    </>
  );
}
