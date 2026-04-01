import { useState, useMemo } from "react";
import { Settings, Info, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

const BOLT_GRADES = [
  { label: "SAE Grade 2 (1/4–3/4\")", Sp_psi: 55000 },
  { label: "SAE Grade 5 (1/4–1\")", Sp_psi: 85000 },
  { label: "SAE Grade 8 (1/4–1.5\")", Sp_psi: 120000 },
  { label: "ASTM A307 (low carbon)", Sp_psi: 33000 },
  { label: "ASTM A325 (structural)", Sp_psi: 92000 },
  { label: "ASTM A490 (structural)", Sp_psi: 130000 },
  { label: "ISO 8.8 metric", Sp_psi: 116000 },
  { label: "ISO 10.9 metric", Sp_psi: 144000 },
];

const BOLT_SIZES: Record<string, { At: number; pitch: number }> = {
  "1/4-20": { At: 0.0318, pitch: 1 / 20 },
  "5/16-18": { At: 0.0524, pitch: 1 / 18 },
  "3/8-16": { At: 0.0775, pitch: 1 / 16 },
  "7/16-14": { At: 0.1063, pitch: 1 / 14 },
  "1/2-13": { At: 0.1419, pitch: 1 / 13 },
  "9/16-12": { At: 0.182, pitch: 1 / 12 },
  "5/8-11": { At: 0.226, pitch: 1 / 11 },
  "3/4-10": { At: 0.334, pitch: 1 / 10 },
  "7/8-9": { At: 0.462, pitch: 1 / 9 },
  "1\"-8": { At: 0.606, pitch: 1 / 8 },
  "1 1/8-7": { At: 0.790, pitch: 1 / 7 },
  "1 1/4-7": { At: 0.969, pitch: 1 / 7 },
};

export default function FastenerTorqueCalculator() {
  const [units, setUnits] = useCalcParams<"US" | "SI">("units", "US");
  const [sizeKey, setSizeKey] = useCalcParams("sizeKey", "1/2-13");
  const [gradeIdx, setGradeIdx] = useCalcParams("gradeIdx", "1");
  const [mu, setMu] = useCalcParams("mu", "0.15");
  const [pct, setPct] = useCalcParams("pct", "75");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const grade = BOLT_GRADES[parseInt(gradeIdx)] ?? BOLT_GRADES[1];
    const size = BOLT_SIZES[sizeKey];
    const muv = parseFloat(mu) || 0.15;
    const pctv = parseFloat(pct) || 75;
    if (!size) return null;
    const { At, pitch } = size;
    const d_nom = parseFloat(sizeKey.replace(/[^0-9/.]/g, "")) || 0.5;
    const Fi = (pctv / 100) * grade.Sp_psi * At;
    const T_lbin = muv * Fi * d_nom * (1 + pitch / (Math.PI * d_nom));
    const T_lbft = T_lbin / 12;
    const T_Nm = T_lbft * 1.356;
    const sigma_bolt = Fi / At;
    return { Fi_lbf: Fi, Fi_kN: Fi * 0.004448, T_lbft, T_Nm, sigma_psi: sigma_bolt, sigma_MPa: sigma_bolt * 0.006895, Sp: grade.Sp_psi, At };
  }, [sizeKey, gradeIdx, mu, pct]);

  const fmt0 = (v: number) => v.toFixed(0);
  const fmt2 = (v: number) => v.toFixed(2);
  const isUS = units === "US";

  return (
    <>
      <SiteMeta
        title="Fastener Torque & Bolt Preload Calculator | SAE Grade 5/8, A325 — Kojie Tools"
        description="Calculate bolt tightening torque and preload clamping force for SAE Grade 2/5/8, ASTM A325/A490, and ISO 8.8/10.9 fasteners. Friction coefficient and proof load percentage."
        canonical={`https://kojie.works${BASE_URL}/fastener-torque-calculator`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Mechanical Engineering</p>
          <h1 className="text-3xl font-display font-bold text-foreground">Fastener Torque &amp; Preload</h1>
          <p className="text-muted-foreground mt-2">Tightening torque and clamping force for SAE, ASTM, and ISO bolts. Uses the K-factor torque equation with friction coefficient.</p>
        </div>

        <div className="flex gap-2">
          {(["US", "SI"] as const).map(u => (
            <button key={u} onClick={() => setUnits(u)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${units === u ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}>{u === "US" ? "US (in, lbf, lb·ft)" : "SI (mm, kN, N·m)"}</button>
          ))}
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Fastener Parameters</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-semibold text-foreground">Bolt Size (UNC)</label>
              <p className="text-xs text-muted-foreground mb-1">Nominal diameter and thread pitch</p>
              <select value={sizeKey} onChange={e => setSizeKey(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm">
                {Object.keys(BOLT_SIZES).map(k => <option key={k} value={k}>{k}</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Bolt Grade / Class</label>
              <p className="text-xs text-muted-foreground mb-1">Sets proof load strength Sp</p>
              <select value={gradeIdx} onChange={e => setGradeIdx(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm">
                {BOLT_GRADES.map((g, i) => <option key={i} value={i}>{g.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Friction Coefficient μ</label>
              <p className="text-xs text-muted-foreground mb-1">Dry steel: 0.20, Lubricated: 0.12–0.15, Zinc: 0.17</p>
              <input type="number" min="0.05" max="0.4" step="0.01" value={mu} onChange={e => setMu(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">% of Proof Load</label>
              <p className="text-xs text-muted-foreground mb-1">75% typical (ASME/VDI). 90–100% for critical joints.</p>
              <input type="number" min="50" max="100" step="5" value={pct} onChange={e => setPct(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        {r && (
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Torque & Preload Results</p>
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: "Target Preload Fi", value: isUS ? `${fmt0(r.Fi_lbf)} lbf` : `${r.Fi_kN.toFixed(2)} kN`, sub: `${pct}% of proof load` },
                { label: "Bolt Stress", value: isUS ? `${fmt0(r.sigma_psi)} psi` : `${r.sigma_MPa.toFixed(1)} MPa`, sub: `Sp = ${fmt0(r.Sp)} psi (${((r.sigma_psi / r.Sp) * 100).toFixed(0)}% of Sp)` },
                { label: "Tightening Torque", value: isUS ? `${fmt2(r.T_lbft)} lb·ft` : `${fmt2(r.T_Nm)} N·m`, sub: "T = μ × Fi × d_nom × factor" },
                { label: "Tensile Stress Area", value: `${r.At.toFixed(4)} in²`, sub: "Per ASME B18.2.1" },
              ].map(({ label, value, sub }) => (
                <div key={label} className="rounded-xl border border-border bg-background p-4">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-xl font-bold text-primary mt-1">{value}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
                </div>
              ))}
            </div>
            <SaveToProject
              tool="fastener-torque-calculator"
              toolLabel="Fastener Torque & Preload Calculator"
              inputs={{ sizeKey, gradeIdx, mu, pct, units }}
              outputs={{ preload_lbf: fmt0(r.Fi_lbf), torque_lbft: fmt2(r.T_lbft), torque_Nm: fmt2(r.T_Nm) }}
            />
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Fastener Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
              <p><span className="text-foreground font-mono">T = K × Fi × d</span> — Nut factor K = μ × (1 + p/(π×d)) accounts for both thread and bearing face friction. K ≈ 0.20 dry, 0.15 lubricated (MoS₂), 0.12 PTFE-coated.</p>
              <p>Torque scatter: ±25–30% for production tightening. Bolt-load uncertainty is the primary cause of joint failure. Hydraulic tensioning or ultrasonics remove this uncertainty for critical flanges.</p>
              <p>ASME PCC-1 (pressure vessel flange joints) requires controlled tightening and bolt load verification. Standards: ASME B18.2.1, SAE J429, ASTM F3125 (A325/A490), ISO 898-1, VDI 2230.</p>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Engineering Disclaimer.</strong> Results are for preliminary planning and maintenance reference only. Fastener torque specs for pressure vessels, structural connections, and safety-critical joints must follow applicable standards (ASME PCC-1, AISC, OEM specs) and be verified by a licensed Mechanical or Structural PE.
          </div>
        </div>
      </div>
    </>
  );
}
