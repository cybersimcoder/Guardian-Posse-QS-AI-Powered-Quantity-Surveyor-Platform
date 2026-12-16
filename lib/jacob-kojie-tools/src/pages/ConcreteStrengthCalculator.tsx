import { useState, useMemo } from "react";
import { Layers, Info, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmt2(v: number) { return v.toFixed(2); }
function fmt1(v: number) { return v.toFixed(1); }

// ACI 211.1 mix proportions per cubic yard by w/c ratio
// [w_c, cement_lb, water_lb, fa_lb, ca_lb]
const ACI_MIXES: [number, number, number, number, number][] = [
  [0.40, 752, 301, 1210, 1870],
  [0.45, 689, 310, 1240, 1880],
  [0.50, 627, 314, 1270, 1880],
  [0.55, 573, 315, 1290, 1880],
  [0.60, 527, 316, 1310, 1870],
  [0.65, 485, 315, 1330, 1860],
  [0.70, 450, 315, 1350, 1850],
];

export default function ConcreteStrengthCalculator() {
  const params = useCalcParams();
  const [wc, setWc]       = useState(params.wc ?? "0.50");
  const [cement, setCement] = useState(params.cement ?? "Type I/II");
  const [slump, setSlump] = useState(params.slump ?? "4");       // inches
  const [maxAgg, setMaxAgg] = useState(params.maxAgg ?? "0.75"); // inches
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const wc_r = parseFloat(wc) || 0;
    if (wc_r <= 0) return null;

    // ACI 211 f'c estimate from w/c (Abrams' law): f'c = A / B^(w/c)
    // Calibrated for Type I/II OPC at 28 days
    const A = 14000;  // psi
    const B = 4.0;
    const fc28 = A / Math.pow(B, wc_r);  // psi, 28-day

    // Strength at other ages (ACI 209 typical)
    const fc3  = fc28 * 0.40;
    const fc7  = fc28 * 0.70;
    const fc56 = fc28 * 1.10;
    const fc90 = fc28 * 1.15;

    // Air content estimate per slump (non-air-entrained, coarse agg ≥ 3/4 in)
    const airPct = 2.5;

    // Nearest ACI 211 mix
    const mix = ACI_MIXES.reduce((best, m) => Math.abs(m[0] - wc_r) < Math.abs(best[0] - wc_r) ? m : best);
    const [, cem_lb, water_lb, fa_lb, ca_lb] = mix;

    // Approximate yield (ft³/yd³ = 27)
    const vol_cem   = cem_lb / (3.15 * 62.4);      // ft³ cement
    const vol_water = water_lb / 62.4;               // ft³ water
    const vol_air   = 27 * airPct / 100;             // ft³
    const vol_total = vol_cem + vol_water + vol_air + fa_lb / (2.65 * 62.4) + ca_lb / (2.70 * 62.4);

    const unitWeight = (cem_lb + water_lb + fa_lb + ca_lb) / vol_total; // lb/ft³

    return { wc_r, fc28, fc3, fc7, fc56, fc90, cem_lb, water_lb, fa_lb, ca_lb, airPct, unitWeight };
  }, [wc, cement, slump, maxAgg]);

  const exposureClass = useMemo(() => {
    const wc_r = parseFloat(wc) || 0;
    if (wc_r <= 0.40) return { cls: "F2 / W2 / S3 / C2", note: "Severe exposure, deicers, aggressive soils or seawater" };
    if (wc_r <= 0.45) return { cls: "F1 / W1 / S2", note: "Moderate freeze-thaw or sulphate exposure" };
    if (wc_r <= 0.50) return { cls: "F0 / S1", note: "Mild exposure, interior protected members" };
    return { cls: "Not recommended for severe exposure", note: "ACI 318-19 Table 19.3.3: w/c ≤ 0.45 for F2/S2" };
  }, [wc]);

  return (
    <>
      <SiteMeta
        title="Concrete Mix Design & Strength Calculator | Kojie.works"
        description="Estimate 28-day compressive strength from water-cement ratio using ACI 211.1 and Abrams' law. Get approximate mix proportions per cubic yard. Licensed civil engineering tool."
        canonical={`${BASE_URL}/concrete-mix-design`}
      />
      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <Layers className="w-3.5 h-3.5 text-primary" />
              Civil Engineering
            </div>
            <h1 className="text-3xl font-bold">Concrete Mix Design & Strength</h1>
            <p className="text-muted-foreground">Estimates 28-day compressive strength from water-cement ratio using Abrams' law, with ACI 211.1 approximate mix proportions per cubic yard.</p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Mix Inputs</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { label: "Water-Cement Ratio (w/c)", val: wc, set: setWc, hint: "Mass of water ÷ mass of cement. Range 0.35–0.70. Lower = stronger." },
                { label: "Slump (inches)", val: slump, set: setSlump, hint: "Target workability: 3–4 in typical structural, 5–7 in pumped." },
                { label: "Maximum Aggregate Size (in)", val: maxAgg, set: setMaxAgg, hint: "3/8, 1/2, 3/4, or 1 inch. Controls coarse aggregate content." },
              ].map(({ label, val, set, hint }) => (
                <div key={label} className="space-y-1">
                  <label className="text-sm font-medium">{label}</label>
                  <p className="text-xs text-muted-foreground">{hint}</p>
                  <input value={val} onChange={e => set(e.target.value)} placeholder="0"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                </div>
              ))}
              <div className="space-y-1">
                <label className="text-sm font-medium">Cement Type</label>
                <p className="text-xs text-muted-foreground">Affects strength gain rate, not 28-day target.</p>
                <select value={cement} onChange={e => setCement(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary transition-colors">
                  {["Type I/II", "Type III (High Early)", "Type IV (Low Heat)", "Type V (Sulphate Resistant)", "SCM Blend (30% Fly Ash)"].map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {r && (
            <div className="space-y-4">
              {parseFloat(wc) > 0.60 && (
                <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-300 flex gap-2">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-orange-400" />
                  <span><strong>High w/c ratio.</strong> ACI 318-19 limits w/c to 0.45 for moderate sulphate exposure and 0.40 for deicers/seawater. Concrete above 0.60 may not meet durability requirements for structural or exterior applications.</span>
                </div>
              )}

              {/* Strength gain */}
              <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
                <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Estimated Compressive Strength (f'c)</h2>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {[
                    { label: "3-day", value: r.fc3 },
                    { label: "7-day", value: r.fc7 },
                    { label: "28-day", value: r.fc28, big: true },
                    { label: "56-day", value: r.fc56 },
                    { label: "90-day", value: r.fc90 },
                  ].map(m => (
                    <div key={m.label} className={`rounded-xl border p-3 text-center ${(m as any).big ? "border-primary/30 bg-primary/5" : "border-border"}`}>
                      <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                      <p className={`font-bold font-mono mt-1 ${(m as any).big ? "text-2xl text-primary" : "text-lg text-foreground"}`}>{fmt1(m.value)}</p>
                      <p className="text-[13px] text-muted-foreground">psi</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Mix proportions */}
              <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
                <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Approximate ACI 211.1 Mix Proportions — per Cubic Yard</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: "Cement",        value: `${r.cem_lb} lb` },
                    { label: "Water",         value: `${r.water_lb} lb` },
                    { label: "Fine Agg.",     value: `${r.fa_lb} lb` },
                    { label: "Coarse Agg.",   value: `${r.ca_lb} lb` },
                    { label: "Unit Weight",   value: `${fmt1(r.unitWeight)} lb/ft³` },
                    { label: "Air Content",   value: `${r.airPct}%` },
                    { label: "Exposure Class", value: exposureClass.cls },
                  ].map(m => (
                    <div key={m.label} className="rounded-xl border border-border bg-card p-3">
                      <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                      <p className="text-base font-bold font-mono text-foreground mt-1">{m.value}</p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">{exposureClass.note}</p>
              </div>

              <SaveToProject
                tool="concrete-mix-design"
                toolLabel="Concrete Mix Design Calculator"
                inputs={{ wc, cement, slump, maxAgg }}
                outputs={{ fc28: fmt2(r.fc28), fc7: fmt2(r.fc7), cementLb: r.cem_lb, waterLb: r.water_lb }}
              />
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Concrete Engineering Reference</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
                <p><span className="text-foreground font-mono">Abrams' Law: f'c = A / B^(w/c)</span> — A ≈ 14,000 psi, B ≈ 4.0 for Type I/II OPC at 28 days.</p>
                <p>ACI 211.1 proportions are for air-free concrete with 3/4-in maximum aggregate. Adjust fine/coarse aggregate for different aggregate sizes per ACI Table 6.3.6.</p>
                <p>ACI 318-19 §19.3.3 maximum w/c: 0.40 (F2, deicers, W2 watertight), 0.45 (F1, S2 moderate sulphate, C2 corrosion), 0.50 (S1 mild sulphate). No limit for F0/C0/S0/W0.</p>
                <p>Standards: ACI 211.1-91 (mix proportioning), ACI 318-19 (durability requirements), ACI 301-16 (structural concrete specifications).</p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
            <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Engineering Disclaimer.</strong> Results are for preliminary planning and educational reference only. Concrete mix designs for structural applications must be developed, tested, and approved by a licensed Professional Engineer (PE) in compliance with ACI 318-19 and local building code requirements.
            </div>
          </div>

        </div>
      </div>
    </>
  );
}
