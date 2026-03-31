import { useState, useMemo } from "react";
import { Layers, Info, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmt3(v: number) { return v.toFixed(3); }
function fmt4(v: number) { return v.toFixed(4); }

// ASME B31.3 Process Piping: t_min = (P × D) / (2 × (SE + PY))
// where:
//   P  = design pressure (psi)
//   D  = outside diameter (in)
//   S  = allowable stress (psi)
//   E  = weld joint quality factor
//   Y  = temperature coefficient (0.4 for ferritic steels ≤900°F, 0 for austenitic ≤900°F)
//   CA = corrosion allowance (in)
//   t  = t_calc + CA = minimum required thickness

// Common material allowable stresses at 100°F (ASME B31.3 Table A-1, approximate)
const MATERIALS: Record<string, { label: string; S: number; Y: number; note: string }> = {
  a106b:   { label: "A106 Gr. B — Carbon Steel Seamless",       S: 17500, Y: 0.4, note: "Most common process piping carbon steel" },
  a53b:    { label: "A53 Gr. B — Welded & Seamless",            S: 15000, Y: 0.4, note: "General service, lower allowable than A106" },
  a335p11: { label: "A335 P11 — 1¼Cr-½Mo Alloy",               S: 17500, Y: 0.4, note: "High-temperature alloy, 900°F service" },
  a312tp316: { label: "A312 TP316 — 316L Stainless Seamless",   S: 16700, Y: 0.4, note: "Corrosion-resistant austenitic SS. Y=0.4 per ASME B31.3 current edition." },
  a312tp304: { label: "A312 TP304 — 304 Stainless Seamless",    S: 16900, Y: 0.4, note: "Standard austenitic SS. Y=0.4 per ASME B31.3 current edition." },
  a333_6:  { label: "A333 Gr. 6 — Low Temp Carbon Steel",       S: 17500, Y: 0.4, note: "Rated to −50°F, used in LNG and cold service" },
  a358:    { label: "A358 TP316 — Stainless EFW",               S: 15700, Y: 0.4, note: "Electric fusion welded SS. Y=0.4 per ASME B31.3 current edition." },
  custom:  { label: "Custom / Other",                            S: 0,     Y: 0.4, note: "Enter allowable stress manually below" },
};

// Weld Joint Quality Factors (ASME B31.3 Table 302.3.4)
const WELD_FACTORS: Record<string, { label: string; E: number }> = {
  seamless: { label: "Seamless (no weld)",               E: 1.00 },
  erw_100:  { label: "ERW — Type E1 (100% examined)",    E: 1.00 },
  erw_85:   { label: "ERW — Type E2 (not examined)",     E: 0.85 },
  saw:      { label: "SAW — Submerged Arc Welded",       E: 0.95 },
  efw:      { label: "EFW — Electric Fusion Welded",     E: 0.80 },
};

// Standard pipe schedules (OD in, wall in) — NPS 1/2 through 24"
// Simplified subset — actual selection would use full ASME B36.10 table
const PIPE_ODS: Record<string, number> = {
  "0.5":  0.840, "0.75": 1.050, "1.0":  1.315, "1.25": 1.660, "1.5":  1.900,
  "2.0":  2.375, "2.5":  2.875, "3.0":  3.500, "4.0":  4.500, "6.0":  6.625,
  "8.0":  8.625, "10.0": 10.750, "12.0": 12.750, "14.0": 14.0, "16.0": 16.0,
  "18.0": 18.0, "20.0": 20.0, "24.0": 24.0,
};

// Schedule wall thicknesses (for reference chart only)
const SCH_WALLS: Record<string, number[]> = {
  // [OD, Sch 40 wall, Sch 80 wall, Sch 160 wall, XXH wall] (inches)
  "2.375": [0.154, 0.218, 0.343, 0.436],
  "3.500": [0.216, 0.300, 0.438, 0.600],
  "4.500": [0.237, 0.337, 0.531, 0.674],
  "6.625": [0.280, 0.432, 0.718, 0.864],
  "8.625": [0.322, 0.500, 0.906, 0.875],
  "10.750":[0.365, 0.594, 1.125, 1.000],
  "12.750":[0.406, 0.688, 1.312, 1.000],
};

export default function PipeWallThickness() {
  const params = useCalcParams();
  const [matKey,    setMatKey]   = useState(params.material ?? "a106b");
  const [weldKey,   setWeldKey]  = useState(params.weld ?? "seamless");
  const [npsKey,    setNpsKey]   = useState(params.nps ?? "4.0");
  const [odCustom,  setOdCustom] = useState(params.od ?? "");
  const [pressure,  setPressure] = useState(params.pressure ?? "");
  const [temp,      setTemp]     = useState(params.temp ?? "");
  const [ca,        setCa]       = useState(params.ca ?? "0.0625");
  const [millTol,   setMillTol]  = useState(params.mill_tol ?? "12.5");
  const [customS,   setCustomS]  = useState(params.custom_s ?? "");
  const [showRef,   setShowRef]  = useState(false);
  const [useCustomOD, setUseCustomOD] = useState(false);

  const mat    = MATERIALS[matKey];
  const weld   = WELD_FACTORS[weldKey];
  const npsOD  = PIPE_ODS[npsKey] ?? 4.5;
  const OD     = useCustomOD ? (parseFloat(odCustom) || 0) : npsOD;
  const S_used = matKey === "custom" ? (parseFloat(customS) || 0) : mat.S;

  const r = useMemo(() => {
    const P  = parseFloat(pressure)  || 0;
    const T  = parseFloat(temp)      || 70;
    const CA = parseFloat(ca)        || 0;
    const mt = (parseFloat(millTol) || 12.5) / 100;

    if (P <= 0 || OD <= 0 || S_used <= 0) return null;

    // Temperature derating — Y factor changes for high temp (B31.3 para 304.1.1)
    // For ferritic steel above 900°F, Y = 0.5 — simplify: apply above 850°F
    const Y = T > 850 ? 0.5 : mat.Y;
    const E = weld.E;

    // t_calc = (P × D) / (2 × (S × E + P × Y))
    const t_calc = (P * OD) / (2 * (S_used * E + P * Y));

    // t_min = t_calc + CA  (this is the minimum required thickness including CA)
    const t_min = t_calc + CA;

    // t_ordered = t_min / (1 - mill_tolerance) — thickness to order accounting for mill undertolerance
    const t_ordered = t_min / (1 - mt);

    // Schedule recommendation + MAWP from actual ordered schedule wall
    // IMPORTANT: MAWP computed from t_calc would just return P (circular).
    // Correct MAWP = rated pressure of the selected schedule after mill tolerance and corrosion allowance.
    const odStr = OD.toFixed(3);
    const walls = SCH_WALLS[odStr] ?? null;
    let recSch = "—";
    let t_sch: number | null = null;
    let mawp: number | null = null;
    if (walls) {
      const schLabels = ["Sch 40", "Sch 80", "Sch 160", "XXH"];
      const idx = walls.findIndex(w => w >= t_ordered);
      if (idx >= 0) {
        recSch = schLabels[idx];
        t_sch = walls[idx];
        // Usable wall = schedule wall after mill tolerance and corrosion
        const t_net = t_sch * (1 - mt) - CA;
        if (t_net > 0) {
          mawp = (2 * S_used * E * t_net) / (OD - 2 * Y * t_net);
        }
      } else {
        recSch = "Heavier than XXH — verify";
      }
    }

    return { t_calc, t_min, t_ordered, mawp, t_sch, Y, recSch, OD, CA, P, S_used, E };
  }, [pressure, temp, ca, millTol, OD, S_used, mat.Y, weld.E]);

  return (
    <>
      <SiteMeta
        title="ASME B31.3 Pipe Wall Thickness Calculator | Kojie.works"
        description="Calculate minimum pipe wall thickness per ASME B31.3 Process Piping code. Includes corrosion allowance, mill tolerance, weld joint factor, and MAWP. Free O&G engineering tool."
        canonical={`${BASE_URL}/pipe-wall-thickness`}
      />
      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <Layers className="w-3.5 h-3.5 text-primary" />
              ASME B31.3 — Process Piping
            </div>
            <h1 className="text-3xl font-bold">Pipe Wall Thickness</h1>
            <p className="text-muted-foreground">ASME B31.3 minimum wall thickness calculation for process piping. Includes corrosion allowance, mill undertolerance, weld joint quality factor, and MAWP back-calculation.</p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 space-y-5">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Design Inputs</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Material */}
              <div className="space-y-1">
                <label className="text-sm font-medium">Pipe Material</label>
                <select value={matKey} onChange={e => setMatKey(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                  {Object.entries(MATERIALS).map(([k, m]) => (
                    <option key={k} value={k}>{m.label}</option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground">{mat.note}</p>
              </div>

              {/* Custom S if custom material */}
              {matKey === "custom" && (
                <div className="space-y-1">
                  <label className="text-sm font-medium">Allowable Stress S (psi)</label>
                  <p className="text-xs text-muted-foreground">From ASME B31.3 Table A-1 at design temperature</p>
                  <input value={customS} onChange={e => setCustomS(e.target.value)} placeholder="17500"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary" />
                </div>
              )}

              {/* Weld factor */}
              <div className="space-y-1">
                <label className="text-sm font-medium">Weld Joint Quality Factor (E)</label>
                <select value={weldKey} onChange={e => setWeldKey(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                  {Object.entries(WELD_FACTORS).map(([k, w]) => (
                    <option key={k} value={k}>{w.label} (E={w.E})</option>
                  ))}
                </select>
              </div>

              {/* NPS or custom OD */}
              <div className="space-y-2">
                <label className="text-sm font-medium">Pipe Size</label>
                <div className="flex items-center gap-2 mb-1">
                  <input type="checkbox" id="customOD" checked={useCustomOD} onChange={e => setUseCustomOD(e.target.checked)} className="rounded" />
                  <label htmlFor="customOD" className="text-xs text-muted-foreground cursor-pointer">Enter custom OD</label>
                </div>
                {!useCustomOD ? (
                  <select value={npsKey} onChange={e => setNpsKey(e.target.value)}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                    {Object.entries(PIPE_ODS).map(([nps, od]) => (
                      <option key={nps} value={nps}>NPS {nps}" (OD = {od}")</option>
                    ))}
                  </select>
                ) : (
                  <input value={odCustom} onChange={e => setOdCustom(e.target.value)} placeholder="Outside diameter (inches)"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary" />
                )}
              </div>

              {[
                { label: "Design Pressure (psi)", val: pressure, set: setPressure, hint: "Maximum allowable design pressure" },
                { label: "Design Temperature (°F)", val: temp, set: setTemp, hint: "Maximum operating temperature (affects Y coefficient)" },
                { label: "Corrosion Allowance CA (inches)", val: ca, set: setCa, hint: "Typical: 0.0625\" (1/16\") to 0.125\" (1/8\") for carbon steel in hydrocarbon service" },
                { label: "Mill Undertolerance (%)", val: millTol, set: setMillTol, hint: "ASME B36.10 standard: 12.5% for seamless pipe" },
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
              {/* Key result */}
              <div className="rounded-2xl border border-primary/30 bg-primary/5 p-6">
                <p className="text-xs uppercase tracking-wider text-muted-foreground font-mono mb-1">Minimum Order Thickness</p>
                <p className="text-5xl font-bold font-mono text-primary">{fmt4(r.t_ordered)}"</p>
                <p className="text-sm text-muted-foreground mt-2">t_calc {fmt4(r.t_calc)}" + CA {fmt4(r.CA)}" = t_min {fmt4(r.t_min)}" → ordered {fmt4(r.t_ordered)}" (after {millTol}% mill tolerance)</p>
                {r.recSch !== "—" && (
                  <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/20 text-primary text-sm font-semibold">
                    Recommended Schedule: {r.recSch}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "t_calc", value: `${fmt4(r.t_calc)}"`, sub: "Pressure design thickness (no CA)" },
                  { label: "MAWP", value: r.mawp != null ? `${Math.round(r.mawp)} psi` : "—", sub: r.mawp != null ? `${r.recSch} rated pressure (actual wall, post-CA & mill tol.)` : "Select NPS with schedule data for MAWP" },
                  { label: "S allowable", value: `${r.S_used.toLocaleString()} psi`, sub: `E = ${r.E}` },
                  { label: "Y coefficient", value: `${r.Y}`, sub: r.Y > 0.4 ? "High-temp derating (>900°F)" : "Standard (≤900°F, all ductile metals)" },
                ].map(m => (
                  <div key={m.label} className="rounded-xl border border-border bg-card p-4">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className="text-lg font-bold font-mono text-foreground mt-1">{m.value}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{m.sub}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-orange-500/20 bg-orange-500/5 px-4 py-3 text-xs text-orange-400 flex gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                This tool is for preliminary engineering use only. Final thickness selection must be verified by a licensed engineer per applicable code and jurisdictional requirements.
              </div>

              <SaveToProject
                tool="pipe-wall-thickness"
                toolLabel="ASME B31.3 Pipe Wall Thickness"
                inputs={{ material: mat.label, weld: weld.label, OD: r.OD, pressure: r.P, ca: r.CA }}
                outputs={{ t_calc: r.t_calc, t_min: r.t_min, t_ordered: r.t_ordered, mawp: r.mawp, recSch: r.recSch }}
              />
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> ASME B31.3 Reference</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-2">
                <p><span className="text-foreground font-mono">t_m = (P×D) / (2×(S×E + P×Y)) + CA</span></p>
                <p><span className="text-foreground font-semibold">Y coefficient (ASME B31.3 Table 304.1.1):</span> Y = 0.4 for ALL ductile metals at ≤900°F — this includes both ferritic and austenitic steels per current B31.3 editions (2010 and later). Y = 0.5 for all metals above 900°F. Y = 0.0 applies only to cast iron and brittle materials. Older references citing Y=0.0 for austenitic SS below 900°F are outdated.</p>
                <p><span className="text-foreground font-semibold">MAWP:</span> The tool computes MAWP from the actual selected schedule wall thickness after mill tolerance and corrosion allowance — this is the useful value. Computing MAWP from t_calc directly always returns the design pressure P (mathematically circular) and is not shown.</p>
                <p>Mill tolerance: ASME B36.10 specifies ±12.5% for seamless, ±0.01" for welded. Corrosion allowance: 0" for SS, 0.0625" for light service CS, 0.125"+ for sour or erosive service. Code: ASME B31.3 Para 304.1.2.</p>
              </div>
            )}
          </div>

        </div>
      </div>
    </>
  );
}
