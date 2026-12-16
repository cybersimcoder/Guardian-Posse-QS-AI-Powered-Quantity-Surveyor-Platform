import { useState, useMemo } from "react";
import { Layers, Info, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmt2(v: number) { return v.toFixed(2); }
function fmt1(v: number) { return v.toFixed(1); }

type FootingShape = "strip" | "square" | "circular";

// Terzaghi bearing capacity factors
function terzaghiFactors(phi_deg: number) {
  const phi = phi_deg * Math.PI / 180;
  if (phi_deg === 0) return { Nc: 5.14, Nq: 1.0, Ng: 0.0 };
  const Nq = Math.exp(Math.PI * Math.tan(phi)) * Math.pow(Math.tan(Math.PI / 4 + phi / 2), 2);
  const Nc = (Nq - 1) / Math.tan(phi);
  const Ng = 2 * (Nq + 1) * Math.tan(phi);  // Meyerhof version
  return { Nc, Nq, Ng };
}

export default function SoilBearingCapacity() {
  const params = useCalcParams();
  const [shape, setShape]     = useState<FootingShape>((params.shape as FootingShape) ?? "strip");
  const [phi, setPhi]         = useState(params.phi ?? "30");      // internal friction angle °
  const [c, setC]             = useState(params.c ?? "0");         // cohesion, ksf or kPa
  const [gamma, setGamma]     = useState(params.gamma ?? "120");   // unit weight, pcf or kN/m³
  const [Df, setDf]           = useState(params.Df ?? "3");        // depth of footing, ft or m
  const [B, setB]             = useState(params.B ?? "4");         // footing width, ft or m
  const [FS, setFS]           = useState(params.FS ?? "3.0");
  const [units, setUnits]     = useState<"us" | "si">("us");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const phi_v  = parseFloat(phi)  || 0;
    const c_v    = parseFloat(c)    || 0;
    const g_v    = parseFloat(gamma) || (units === "us" ? 120 : 18.85);
    const Df_v   = parseFloat(Df)   || 0;
    const B_v    = parseFloat(B)    || 0;
    const FS_v   = parseFloat(FS)   || 3.0;

    if (B_v <= 0 || Df_v < 0) return null;

    const { Nc, Nq, Ng } = terzaghiFactors(phi_v);

    let qu: number;
    // Terzaghi bearing capacity formula with shape factors
    if (shape === "strip") {
      qu = c_v * Nc + g_v * Df_v * Nq + 0.5 * g_v * B_v * Ng;
    } else if (shape === "square") {
      qu = 1.3 * c_v * Nc + g_v * Df_v * Nq + 0.4 * g_v * B_v * Ng;
    } else {
      // Circular
      qu = 1.3 * c_v * Nc + g_v * Df_v * Nq + 0.3 * g_v * B_v * Ng;
    }

    const qa = qu / FS_v;  // allowable bearing capacity

    // Convert units display
    const pUnit = units === "us" ? "ksf" : "kPa";
    const qu_disp = units === "us" ? qu / 1000 : qu;  // pcf×ft terms → ksf
    const qa_disp = units === "us" ? qa / 1000 : qa;

    return { qu: qu_disp, qa: qa_disp, Nc, Nq, Ng, pUnit, phi_v, c_v, FS_v };
  }, [phi, c, gamma, Df, B, FS, shape, units]);

  const SHAPES: { val: FootingShape; label: string }[] = [
    { val: "strip",    label: "Strip" },
    { val: "square",   label: "Square" },
    { val: "circular", label: "Circular" },
  ];

  return (
    <>
      <SiteMeta
        title="Soil Bearing Capacity Calculator — Terzaghi | Kojie.works"
        description="Calculate ultimate and allowable soil bearing capacity using Terzaghi's bearing capacity equation for strip, square, and circular footings. Licensed civil geotechnical tool."
        canonical={`${BASE_URL}/soil-bearing-capacity`}
      />
      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <Layers className="w-3.5 h-3.5 text-primary" />
              Civil Engineering
            </div>
            <h1 className="text-3xl font-bold">Soil Bearing Capacity Calculator</h1>
            <p className="text-muted-foreground">Calculates ultimate and allowable bearing capacity for strip, square, and circular footings using Terzaghi's general bearing capacity equation.</p>
          </div>

          <div className="flex gap-2 items-center">
            <span className="text-sm text-muted-foreground">Units:</span>
            {(["us", "si"] as const).map(u => (
              <button key={u} onClick={() => setUnits(u)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${units === u ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>
                {u === "us" ? "US (ft, pcf, ksf)" : "SI (m, kN/m³, kPa)"}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Footing & Soil Parameters</h2>

            <div>
              <label className="text-sm font-medium block mb-2">Footing Shape</label>
              <div className="flex flex-wrap gap-2">
                {SHAPES.map(s => (
                  <button key={s.val} onClick={() => setShape(s.val)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${shape === s.val ? "bg-primary text-primary-foreground" : "bg-background border border-border text-muted-foreground"}`}>
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { label: "Friction Angle φ (°)",          val: phi,   set: setPhi,   hint: "Internal friction angle. Sand: 28–36°, dense gravel: 35–45°, clay: 0°." },
                { label: `Cohesion c (${units === "us" ? "psf" : "kPa"})`,            val: c,     set: setC,     hint: "Effective cohesion. Sand/gravel: 0. Soft clay: 100–500 psf (5–25 kPa)." },
                { label: `Unit Weight γ (${units === "us" ? "pcf" : "kN/m³"})`,        val: gamma, set: setGamma, hint: units === "us" ? "Typical soil: 110–130 pcf. Saturated: +8–10 pcf." : "Typical soil: 17–21 kN/m³." },
                { label: `Footing Depth Df (${units === "us" ? "ft" : "m"})`,          val: Df,    set: setDf,    hint: "Depth from ground surface to bottom of footing. Min per code + frost depth." },
                { label: `Footing Width B (${units === "us" ? "ft" : "m"})`,           val: B,     set: setB,     hint: "Width of footing (B). For strip: width of wall footing. For circular: diameter." },
                { label: "Factor of Safety (FS)",          val: FS,    set: setFS,    hint: "Minimum FS = 3.0 per ASCE 7 for conventional foundations. Reduce to 2.5 with settlement analysis." },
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
              {r.phi_v === 0 && r.c_v === 0 && (
                <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-300 flex gap-2">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-orange-400" />
                  <span>Both cohesion and friction angle are zero — enter at least one soil strength parameter.</span>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {[
                  { label: `Ultimate Capacity (qu)`,     value: `${fmt2(r.qu)} ${r.pUnit}`, big: true },
                  { label: `Allowable Capacity (qa)`,    value: `${fmt2(r.qa)} ${r.pUnit}`, big: true },
                  { label: `Factor of Safety`,           value: fmt1(r.FS_v),                big: false },
                  { label: `Nc (Terzaghi)`,              value: fmt2(r.Nc) },
                  { label: `Nq (Terzaghi)`,              value: fmt2(r.Nq) },
                  { label: `Nγ (Meyerhof)`,              value: fmt2(r.Ng) },
                ].map(m => (
                  <div key={m.label} className={`rounded-xl border p-4 ${(m as any).big ? "border-primary/30 bg-primary/5" : "border-border bg-card"}`}>
                    <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className={`font-bold font-mono mt-1 ${(m as any).big ? "text-2xl text-primary" : "text-base text-foreground"}`}>{m.value}</p>
                  </div>
                ))}
              </div>
              <SaveToProject
                tool="soil-bearing-capacity"
                toolLabel="Soil Bearing Capacity Calculator"
                inputs={{ shape, phi, c, gamma, Df, B, FS, units }}
                outputs={{ ultimateCapacity: fmt2(r.qu), allowableCapacity: fmt2(r.qa), capacityUnit: r.pUnit, Nc: fmt2(r.Nc), Nq: fmt2(r.Nq) }}
              />
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Geotechnical Reference</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
                <p><span className="text-foreground font-mono">Strip: qu = cNc + γDfNq + 0.5γBNγ</span></p>
                <p><span className="text-foreground font-mono">Square: qu = 1.3cNc + γDfNq + 0.4γBNγ</span></p>
                <p><span className="text-foreground font-mono">Circular: qu = 1.3cNc + γDfNq + 0.3γBNγ</span></p>
                <p>Terzaghi factors assume general shear failure. For loose sand or soft clay (local shear), reduce φ and c by 2/3. Nq = e^(π tanφ) × tan²(45 + φ/2). Nc = (Nq−1)/tanφ.</p>
                <p>Always verify with site-specific geotechnical investigation per ASCE 7-22 Ch. 18. Presumptive values may be used for light residential per IBC Table 1806.2. Standards: FHWA NHI-10-024, AASHTO LRFD Bridge Design.</p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
            <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Engineering Disclaimer.</strong> Results are for preliminary planning and educational reference only. They are not a substitute for a site-specific geotechnical investigation or review by a licensed Geotechnical or Structural PE. All foundation designs must be verified by a licensed PE in the applicable jurisdiction before construction.
            </div>
          </div>

        </div>
      </div>
    </>
  );
}
