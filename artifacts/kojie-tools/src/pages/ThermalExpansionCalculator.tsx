import { useState, useMemo } from "react";
import { Thermometer, Info, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

const MATERIALS = [
  { label: "Carbon Steel (A36)", alpha_F: 6.5e-6 },
  { label: "Stainless Steel 304", alpha_F: 9.6e-6 },
  { label: "Stainless Steel 316", alpha_F: 8.9e-6 },
  { label: "Aluminum 6061", alpha_F: 13.1e-6 },
  { label: "Copper", alpha_F: 9.4e-6 },
  { label: "Cast Iron", alpha_F: 5.9e-6 },
  { label: "Brass (70/30)", alpha_F: 10.4e-6 },
  { label: "Inconel 625", alpha_F: 7.1e-6 },
  { label: "PVC", alpha_F: 28.0e-6 },
  { label: "Concrete", alpha_F: 5.5e-6 },
];

export default function ThermalExpansionCalculator() {
  const [units, setUnits] = useCalcParams<"US" | "SI">("units", "US");
  const [matIdx, setMatIdx] = useCalcParams("matIdx", "0");
  const [L0, setL0] = useCalcParams("L0", "100");
  const [T1, setT1] = useCalcParams("T1", "70");
  const [T2, setT2] = useCalcParams("T2", "300");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const mat = MATERIALS[parseInt(matIdx)] ?? MATERIALS[0];
    const L = parseFloat(L0) || 0;
    const t1 = parseFloat(T1) || 0;
    const t2 = parseFloat(T2) || 0;
    if (!L) return null;
    const isUS = units === "US";
    const alpha = isUS ? mat.alpha_F : mat.alpha_F * 1.8;
    const dT = t2 - t1;
    const dL = alpha * L * dT;
    const strain = alpha * dT;
    const stress_psi = 29e6 * strain;
    return { dL, dT, strain, stress_psi, stress_MPa: stress_psi * 0.006895, alpha };
  }, [matIdx, L0, T1, T2, units]);

  const fmt4 = (v: number) => v.toFixed(4);
  const fmt6 = (v: number) => v.toExponential(3);
  const isUS = units === "US";
  const lenUnit = isUS ? "in" : "mm";
  const tempUnit = isUS ? "°F" : "°C";

  return (
    <>
      <SiteMeta
        title="Thermal Expansion Calculator | Linear Expansion of Metals — Kojie Tools"
        description="Calculate linear and thermal expansion for steel, aluminum, copper, stainless, cast iron, and more. Thermal stress for constrained members. US (°F, in) and SI (°C, mm)."
        canonical={`https://kojie.works${BASE_URL}/thermal-expansion-calculator`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Mechanical Engineering</p>
          <h1 className="text-3xl font-display font-bold text-foreground">Thermal Expansion Calculator</h1>
          <p className="text-muted-foreground mt-2">Linear expansion from temperature change for 10 common engineering materials. Also shows constrained thermal stress for fully fixed members.</p>
        </div>

        <div className="flex gap-2">
          {(["US", "SI"] as const).map(u => (
            <button key={u} onClick={() => setUnits(u)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${units === u ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}>{u === "US" ? "US (°F, in, psi)" : "SI (°C, mm, MPa)"}</button>
          ))}
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Expansion Inputs</p>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="text-sm font-semibold text-foreground">Material</label>
              <p className="text-xs text-muted-foreground mb-1">Sets coefficient of thermal expansion α</p>
              <select value={matIdx} onChange={e => setMatIdx(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm">
                {MATERIALS.map((m, i) => <option key={i} value={i}>{m.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Initial Length ({lenUnit})</label>
              <p className="text-xs text-muted-foreground mb-1">Dimension at reference temperature</p>
              <input type="number" min="0.01" step="1" value={L0} onChange={e => setL0(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Initial Temperature ({tempUnit})</label>
              <input type="number" step="1" value={T1} onChange={e => setT1(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Final Temperature ({tempUnit})</label>
              <input type="number" step="1" value={T2} onChange={e => setT2(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        {r && (
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Expansion Results</p>
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: "α (CTE)", value: fmt6(r.alpha) + ` /°${isUS ? "F" : "C"}`, sub: "Coefficient of thermal expansion" },
                { label: "ΔT", value: `${r.dT.toFixed(1)} ${tempUnit}`, sub: r.dT >= 0 ? "Temperature rise" : "Temperature drop" },
                { label: "Linear Expansion ΔL", value: `${r.dL.toFixed(4)} ${lenUnit}`, sub: "α × L₀ × ΔT" },
                { label: "Thermal Stress (fixed)", value: isUS ? `${(r.stress_psi).toFixed(0)} psi` : `${r.stress_MPa.toFixed(2)} MPa`, sub: "If fully constrained — E × α × ΔT" },
              ].map(({ label, value, sub }) => (
                <div key={label} className="rounded-xl border border-border bg-background p-4">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-xl font-bold text-primary mt-1">{value}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
                </div>
              ))}
            </div>
            <SaveToProject
              tool="thermal-expansion-calculator"
              toolLabel="Thermal Expansion Calculator"
              inputs={{ matIdx, L0, T1, T2, units }}
              outputs={{ dL: r.dL.toFixed(4), dT: r.dT.toFixed(1), stress_psi: r.stress_psi.toFixed(0) }}
            />
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Thermal Expansion Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
              <p><span className="text-foreground font-mono">ΔL = α × L₀ × ΔT</span> — Linear thermal expansion. α in /°F or /°C.</p>
              <p><span className="text-foreground font-mono">σ_thermal = E × α × ΔT</span> — Thermal stress in fully constrained member. Uses E = 29 Mpsi (carbon steel) for all materials — adjust for aluminum (E ≈ 10 Mpsi) and copper (E ≈ 17 Mpsi).</p>
              <p>Pipe expansion loops: allow ¾–1 in of expansion per 100 ft per 100°F rise for carbon steel. Expansion joints, bellows, or swing offsets absorb movement. Standards: ASME B31.3 (process piping), ASME B31.1 (power piping).</p>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Engineering Disclaimer.</strong> Results are for preliminary planning and educational reference only. Thermal stress values use approximate material properties. Piping, pressure vessel, and structural thermal analysis must be performed by a licensed Mechanical or Process PE per applicable ASME standards.
          </div>
        </div>
      </div>
    </>
  );
}
