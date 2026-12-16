import { useState, useMemo } from "react";
import { Radiation, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import NuclearAIPanel from "@/components/NuclearAIPanel";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

// SA (Bq/g) = ln(2) × N_A / (M_r × t½_s)
// N_A = 6.02214076e23, ln(2) = 0.693147
const NA = 6.02214076e23;
const LN2 = 0.693147180559;

// [symbol, name, atomicMass (g/mol), halfLife_years, common use note]
const ISOTOPES: [string, string, number, number, string][] = [
  ["H-3",   "Tritium",              3.016,   12.32,      "ORNL water systems, research reactors, tritium facility"],
  ["C-14",  "Carbon-14",           14.003,   5730,       "ORNL organic materials, KUMC biomedical research, fuel graphite"],
  ["Na-22", "Sodium-22",           21.994,   2.6019,     "PET physics research"],
  ["Co-57", "Cobalt-57",           56.936,   0.7442,     "Calibration sources, Mössbauer spectroscopy"],
  ["Co-60", "Cobalt-60",           59.933,   5.2713,     "ANO activation product, sterilisation, teletherapy sources"],
  ["Sr-90", "Strontium-90",        89.907,   28.79,      "Reactor fission product, bone seeker, D&D source term"],
  ["Tc-99m","Technetium-99m",      98.906,   6.006e-5,   "Nuclear medicine imaging (0.527 hours)"],
  ["I-125", "Iodine-125",         124.904,   0.08219,    "Brachytherapy, radioimmunoassay"],
  ["I-131", "Iodine-131",         130.905,   0.02190,    "Thyroid therapy, fission product (8 days)"],
  ["Cs-134","Cesium-134",         133.906,   2.0652,     "Post-accident fission product, ORNL leaks"],
  ["Cs-137","Cesium-137",         136.907,   30.17,      "Most common D&D isotope, ANO activation, calibration"],
  ["Ba-133","Barium-133",         132.906,   10.539,     "Check sources, ORNL standards"],
  ["Ra-226","Radium-226",         226.025,   1600,       "Legacy NORM, instrument calibration, ORNL heritage sites"],
  ["Pu-239","Plutonium-239",      239.052,   24100,      "ANO fuel, D&D SNM source term"],
  ["Pu-241","Plutonium-241",      241.057,   14.329,     "Fuel decay product, Am-241 ingrowth parent"],
  ["Am-241","Americium-241",      241.057,   432.2,      "Smoke detectors, Pu-241 daughter, D&D source term"],
  ["U-235", "Uranium-235",        235.044,   7.04e8,     "Fuel isotope, enrichment calculations"],
  ["U-238", "Uranium-238",        238.051,   4.468e9,    "Natural uranium matrix, NORM, fuel"],
  ["Np-237","Neptunium-237",      237.048,   2.14e6,     "Transmutation product, deep geologic disposal"],
  ["Th-232","Thorium-232",        232.038,   1.405e10,   "NORM, thorium fuel cycle"],
];

function halfLifeInSeconds(t_years: number): number {
  return t_years * 365.25 * 24 * 3600;
}

function specificActivity_Bq_g(M_r: number, t_years: number): number {
  const t_s = halfLifeInSeconds(t_years);
  return (LN2 * NA) / (M_r * t_s);
}

function formatBig(n: number, digits = 4): string {
  if (n === 0) return "0";
  const exp = Math.floor(Math.log10(Math.abs(n)));
  const mantissa = n / Math.pow(10, exp);
  if (Math.abs(exp) < 4) return n.toPrecision(digits);
  return `${mantissa.toFixed(digits - 1)} × 10^${exp}`;
}

function formatWithUnits(SA_Bq_g: number) {
  return {
    Bq_g:  SA_Bq_g,
    Ci_g:  SA_Bq_g / 3.7e10,
    TBq_g: SA_Bq_g / 1e12,
    Bq_kg: SA_Bq_g * 1000,
    Ci_kg: SA_Bq_g * 1000 / 3.7e10,
    GBq_g: SA_Bq_g / 1e9,
  };
}

function formatHL(years: number): string {
  if (years < 1/365.25/24) return `${(years * 365.25 * 24 * 60).toFixed(2)} min`;
  if (years < 1/365.25)   return `${(years * 365.25 * 24).toFixed(2)} hours`;
  if (years < 1)           return `${(years * 365.25).toFixed(1)} days`;
  if (years < 100)         return `${years.toFixed(2)} years`;
  if (years < 1e6)         return `${(years/1000).toFixed(2)} ky`;
  if (years < 1e9)         return `${(years/1e6).toFixed(2)} My`;
  return `${(years/1e9).toFixed(2)} Gy`;
}

export default function SpecificActivityCalculator() {
  const [selected, setSelected]   = useState("Cs-137");
  const [customM,  setCustomM]    = useState("");
  const [customHL, setCustomHL]   = useState("");
  const [hlUnit,   setHlUnit]     = useState<"years" | "days" | "hours">("years");
  const [useCustom,setUseCustom]  = useState(false);
  const [mass,     setMass]       = useState("");
  const [showRef,  setShowRef]    = useState(false);

  const preset = ISOTOPES.find(i => i[0] === selected);

  const { M_r, t_years } = useMemo(() => {
    if (useCustom) {
      const M = parseFloat(customM);
      let hl = parseFloat(customHL);
      if (hlUnit === "days")  hl /= 365.25;
      if (hlUnit === "hours") hl /= 365.25 * 24;
      return { M_r: M || 0, t_years: hl || 0 };
    }
    if (!preset) return { M_r: 0, t_years: 0 };
    return { M_r: preset[2], t_years: preset[3] };
  }, [useCustom, customM, customHL, hlUnit, preset]);

  const results = useMemo(() => {
    if (!M_r || !t_years) return null;
    const SA_Bq_g = specificActivity_Bq_g(M_r, t_years);
    const units = formatWithUnits(SA_Bq_g);
    const massN = parseFloat(mass);
    const totalActivity = massN > 0 ? {
      MBq: units.Bq_g * massN / 1e6,
      mCi: units.Ci_g * massN * 1000,
      TBq: units.Bq_g * massN / 1e12,
      Ci:  units.Ci_g * massN,
    } : null;
    return { SA_Bq_g, units, totalActivity };
  }, [M_r, t_years, mass]);

  return (
    <>
      <SiteMeta
        title="Specific Activity Calculator — Ci/g, Bq/g for Any Radionuclide"
        description="Licensed specific activity calculator for any radionuclide. Enter atomic mass and half-life, or choose from 20 common isotopes (H-3, C-14, Co-60, Cs-137, Pu-239, Am-241, U-235, and more). Output in Ci/g, Bq/g, TBq/kg. Used for nuclear D&D source terms at ANO, ORNL, and research reactors."
        url={`https://kojie.works${BASE_URL}/specific-activity-calculator`}
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "Specific Activity Calculator",
          "description": "Specific activity calculator for radionuclides. Pre-loaded with 20 common isotopes. Output in Ci/g, Bq/g, TBq/kg.",
          "applicationCategory": "EngineeringApplication",
          "operatingSystem": "Web Browser",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        }}
      />

      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div>
          <p className="text-xs font-mono tracking-widest text-primary/70 uppercase mb-1">LICENSED CALCULATOR BUNDLE</p>
          <h1 className="text-4xl font-display font-black text-foreground tracking-tight">Specific Activity Calculator</h1>
          <p className="text-lg font-display text-primary mt-1">Ci/g · Bq/g · TBq/kg — Any Radionuclide</p>
          <p className="text-muted-foreground mt-3 leading-relaxed">
            Calculate the specific activity (radioactivity per gram) for any radionuclide using the fundamental relationship
            SA = λ × N<sub>A</sub> / M. Pre-loaded with 20 isotopes common in nuclear decommissioning D&D source terms, ORNL research, and ANO reactor operations.
          </p>
        </div>

        {/* Isotope Selector */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Radionuclide</h2>
            <button onClick={() => setUseCustom(!useCustom)}
              className={`text-xs font-mono border rounded-lg px-3 py-1.5 transition-colors ${useCustom ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}>
              {useCustom ? "← Back to List" : "Custom Isotope"}
            </button>
          </div>

          {!useCustom ? (
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {ISOTOPES.map(([sym]) => (
                <button key={sym} onClick={() => setSelected(sym)}
                  className={`py-2 px-1 rounded-lg text-xs font-mono border transition-colors ${selected === sym ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}>
                  {sym}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Atomic Mass (g/mol)</label>
                <input type="number" step="0.001" value={customM} onChange={e => setCustomM(e.target.value)}
                  placeholder="e.g. 137.0"
                  className="w-full bg-input border border-border rounded-lg px-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              </div>
              <div>
                <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Half-Life</label>
                <div className="flex gap-2">
                  <input type="number" step="any" value={customHL} onChange={e => setCustomHL(e.target.value)}
                    placeholder="e.g. 30.17"
                    className="flex-1 bg-input border border-border rounded-lg px-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
                  <select value={hlUnit} onChange={e => setHlUnit(e.target.value as any)}
                    className="bg-card border border-border rounded-lg px-3 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50">
                    <option value="years">years</option>
                    <option value="days">days</option>
                    <option value="hours">hours</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {!useCustom && preset && (
            <div className="text-sm text-muted-foreground leading-relaxed">
              <span className="font-semibold text-foreground">{preset[0]} — {preset[1]}</span>
              <span className="ml-2 text-xs font-mono text-primary/70">M = {preset[2]} g/mol · t½ = {formatHL(preset[3])}</span>
              <p className="mt-1 text-xs">{preset[4]}</p>
            </div>
          )}
        </div>

        {/* Optional mass */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-3">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Total Activity from Mass <span className="text-muted-foreground/40 normal-case font-normal">(optional)</span></h2>
          <input type="number" step="any" value={mass} onChange={e => setMass(e.target.value)}
            placeholder="Mass in grams — e.g. 0.001 g (1 mg)"
            className="w-full bg-input border border-border rounded-lg px-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
        </div>

        {/* Results */}
        {results && (
          <div className="bg-card border border-border rounded-xl p-5 space-y-5">
            <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Specific Activity — {!useCustom ? selected : "Custom Isotope"}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { val: results.units.Ci_g,  unit: "Ci/g",   label: "Curies per gram" },
                { val: results.units.Bq_g,  unit: "Bq/g",   label: "Becquerels per gram" },
                { val: results.units.GBq_g, unit: "GBq/g",  label: "Gigabecquerels/g" },
                { val: results.units.TBq_g, unit: "TBq/g",  label: "Terabecquerels/g" },
                { val: results.units.Ci_kg, unit: "Ci/kg",  label: "Curies per kilogram" },
                { val: results.units.Bq_kg, unit: "Bq/kg",  label: "Becquerels per kg" },
              ].map(({ val, unit, label }) => (
                <div key={unit} className="bg-background rounded-lg p-4 text-center">
                  <div className="text-xl font-display font-black text-primary leading-tight">{formatBig(val)}</div>
                  <div className="text-xs font-mono text-primary/80 mt-0.5">{unit}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{label}</div>
                </div>
              ))}
            </div>

            {results.totalActivity && (
              <>
                <div className="border-t border-border pt-4">
                  <div className="text-xs font-mono tracking-widest text-muted-foreground uppercase mb-3">Total Activity in {mass} g</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { val: results.totalActivity.Ci,  unit: "Ci" },
                      { val: results.totalActivity.mCi, unit: "mCi" },
                      { val: results.totalActivity.MBq, unit: "MBq" },
                      { val: results.totalActivity.TBq, unit: "TBq" },
                    ].map(({ val, unit }) => (
                      <div key={unit} className="bg-background rounded-lg p-3 text-center">
                        <div className="text-xl font-display font-black text-foreground">{formatBig(val, 4)}</div>
                        <div className="text-xs font-mono text-muted-foreground mt-0.5">{unit}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            <p className="text-xs text-muted-foreground/60">
              SA = ln(2) × N<sub>A</sub> / (M × t½) · N<sub>A</sub> = 6.02214076×10²³ mol⁻¹ · 1 Ci = 3.7×10¹⁰ Bq (exactly)
            </p>
            {results && (
              <NuclearAIPanel
                calculator="specific-activity-calculator"
                inputs={{ isotope: selected, mass_g: mass }}
                outputs={{ specificActivity_Ci_g: results.units.Ci_g, specificActivity_Bq_g: results.units.Bq_g, specificActivity_GBq_g: results.units.GBq_g, totalActivity_Ci: results.totalActivity?.Ci }}
              />
            )}
          </div>
        )}

        {/* Reference */}
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <button onClick={() => setShowRef(!showRef)} className="w-full flex items-center justify-between px-5 py-4 text-sm font-semibold text-foreground hover:bg-foreground/5 transition-colors">
            <div className="flex items-center gap-2"><Radiation className="w-4 h-4 text-primary" /> Key Isotope Reference (D&D Source Terms)</div>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-5 pb-5 border-t border-border mt-4">
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono">
                  <thead><tr className="text-muted-foreground border-b border-border">
                    <th className="text-left py-2 pr-3">Isotope</th>
                    <th className="text-left py-2 pr-3">Half-Life</th>
                    <th className="text-left py-2 pr-3">SA (Ci/g)</th>
                    <th className="text-left py-2">SA (TBq/g)</th>
                  </tr></thead>
                  <tbody className="divide-y divide-border/50">
                    {ISOTOPES.slice(0,12).map(([sym, , M_r, t_yr]) => {
                      const sa = specificActivity_Bq_g(M_r, t_yr);
                      return (
                        <tr key={sym} className={selected === sym ? "text-primary" : "text-muted-foreground"}>
                          <td className="py-1.5 pr-3 font-bold text-foreground">{sym}</td>
                          <td className="py-1.5 pr-3">{formatHL(t_yr)}</td>
                          <td className="py-1.5 pr-3">{formatBig(sa / 3.7e10, 4)}</td>
                          <td className="py-1.5">{formatBig(sa / 1e12, 4)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
