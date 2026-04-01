import { useState, useMemo } from "react";
import { Settings, Info, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

const MATERIALS = [
  { label: "AISI 1020 (mild steel)", Ssy: 22000, Su: 65000 },
  { label: "AISI 1045 (medium carbon)", Ssy: 36500, Su: 82000 },
  { label: "AISI 4140 (alloy, HR)", Ssy: 52500, Su: 95000 },
  { label: "AISI 4140 (alloy, Q&T)", Ssy: 80000, Su: 148000 },
  { label: "AISI 316 SS", Ssy: 18700, Su: 75000 },
] as const;

const KEY_TABLE: Record<string, [number, number]> = {
  "0.5": [0.125, 0.125], "0.625": [0.1875, 0.1875],
  "0.75": [0.1875, 0.1875], "1": [0.25, 0.25],
  "1.25": [0.3125, 0.3125], "1.5": [0.375, 0.375],
  "2": [0.5, 0.5], "2.5": [0.625, 0.625], "3": [0.75, 0.75],
};

export default function ShaftKeyCalculator() {
  const [units, setUnits] = useCalcParams<"US" | "SI">("units", "US");
  const [power, setPower] = useCalcParams("power", "10");
  const [rpm, setRpm] = useCalcParams("rpm", "1750");
  const [matIdx, setMatIdx] = useCalcParams("matIdx", "1");
  const [SF, setSF] = useCalcParams("sf", "2");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const P = parseFloat(power) || 0;
    const RPM = parseFloat(rpm) || 0;
    const mat = MATERIALS[parseInt(matIdx)] ?? MATERIALS[1];
    const sf = parseFloat(SF) || 2;
    if (!P || !RPM) return null;
    const torque_lbft = units === "US" ? (P * 5252) / RPM : (P * 1000 * 9549) / RPM / 1.356;
    const torque_lbin = torque_lbft * 12;
    const torque_Nm = torque_lbft * 1.356;
    const Ssy_allow = mat.Ssy / sf;
    const d_in = Math.cbrt((16 * torque_lbin) / (Math.PI * Ssy_allow));
    const d_mm = d_in * 25.4;
    const sizes = Object.keys(KEY_TABLE).map(Number).sort((a, b) => a - b);
    const rec = sizes.find(s => s >= d_in) ?? sizes[sizes.length - 1];
    const [kw, kh] = KEY_TABLE[String(rec)] ?? [0.25, 0.25];
    const tau_key = torque_lbin / (kw * kh / 2 * rec);
    const bearing_stress = torque_lbin / (kw * (kh / 2) * rec);
    return { torque_lbft, torque_Nm, d_in, d_mm, rec, kw, kh, tau_key, bearing_stress, Ssy_allow, Su: mat.Su };
  }, [power, rpm, matIdx, SF, units]);

  const fmt2 = (v: number) => v.toFixed(2);
  const fmt3 = (v: number) => v.toFixed(3);
  const powerLabel = units === "US" ? "HP" : "kW";

  return (
    <>
      <SiteMeta
        title="Shaft Torsion & Key Sizing Calculator | ANSI B17.1 — Kojie Tools"
        description="Calculate shaft diameter from torque and material shear strength, then look up ANSI B17.1 square key dimensions. Ball and roller bearing. Input power, RPM, material, safety factor."
        canonical={`https://kojie.works${BASE_URL}/shaft-key-calculator`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Mechanical Engineering</p>
          <h1 className="text-3xl font-display font-bold text-foreground">Shaft Torsion &amp; Key Sizing</h1>
          <p className="text-muted-foreground mt-2">Minimum shaft diameter from torsional shear stress, with ANSI B17.1 square key lookup for power transmission.</p>
        </div>

        <div className="flex gap-2">
          {(["US", "SI"] as const).map(u => (
            <button key={u} onClick={() => setUnits(u)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${units === u ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}>{u === "US" ? "US (HP, in, psi)" : "SI (kW, mm, MPa)"}</button>
          ))}
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Power Transmission Inputs</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-semibold text-foreground">Power ({powerLabel})</label>
              <p className="text-xs text-muted-foreground mb-1">Transmitted power through the shaft</p>
              <input type="number" min="0.01" step="0.1" value={power} onChange={e => setPower(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Shaft Speed (RPM)</label>
              <p className="text-xs text-muted-foreground mb-1">Operating rotational speed</p>
              <input type="number" min="1" value={rpm} onChange={e => setRpm(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Shaft Material</label>
              <p className="text-xs text-muted-foreground mb-1">Steel grade — sets allowable shear stress</p>
              <select value={matIdx} onChange={e => setMatIdx(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm">
                {MATERIALS.map((m, i) => <option key={i} value={i}>{m.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Safety Factor</label>
              <p className="text-xs text-muted-foreground mb-1">2.0 typical for smooth; 3.0 for shock loads</p>
              <input type="number" min="1" max="10" step="0.5" value={SF} onChange={e => setSF(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        {r && (
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Shaft & Key Results</p>
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: "Torque", value: units === "US" ? `${fmt2(r.torque_lbft)} lb·ft` : `${fmt2(r.torque_Nm)} N·m`, sub: "At operating conditions" },
                { label: "Min Shaft Diameter", value: units === "US" ? `${fmt3(r.d_in)} in` : `${fmt2(r.d_mm)} mm`, sub: "Based on shear stress + SF" },
                { label: "Recommended Standard Shaft", value: `${r.rec} in (${(r.rec * 25.4).toFixed(1)} mm)`, sub: "Next standard size up" },
                { label: "ANSI Key Size (W × H)", value: `${r.kw} × ${r.kh} in`, sub: "Square key per ANSI B17.1" },
              ].map(({ label, value, sub }) => (
                <div key={label} className="rounded-xl border border-border bg-background p-4">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-lg font-bold text-primary mt-1">{value}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
                </div>
              ))}
            </div>
            <SaveToProject
              tool="shaft-key-calculator"
              toolLabel="Shaft Torsion & Key Sizing"
              inputs={{ power, rpm, matIdx, SF, units }}
              outputs={{ torque_lbft: fmt2(r.torque_lbft), d_in: fmt3(r.d_in), recShaft: String(r.rec), keySize: `${r.kw}x${r.kh}` }}
            />
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Shaft & Key Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
              <p><span className="text-foreground font-mono">τ = 16T / (π d³)</span> — Torsional shear stress. d = shaft diameter. T = torque.</p>
              <p><span className="text-foreground font-mono">d = ∛(16T / π × τ_allow)</span> — Minimum diameter from allowable shear stress. τ_allow = S_sy / SF ≈ 0.577 S_y / SF (von Mises).</p>
              <p>ANSI B17.1 key sizing: key width = key height = d/4 (approximate for small shafts). Check key in shear (τ = 2T / (W × L × d)) and bearing (σ = 4T / (H × L × d)). Standards: ANSI B17.1, AGMA 9002-B04.</p>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Engineering Disclaimer.</strong> Results are for preliminary sizing and educational reference only. Final shaft design must account for bending moments, combined loading (ASME elliptic or DE-Goodman), stress concentrations, and fatigue. All power transmission shafting for machinery must be reviewed by a licensed Mechanical PE.
          </div>
        </div>
      </div>
    </>
  );
}
