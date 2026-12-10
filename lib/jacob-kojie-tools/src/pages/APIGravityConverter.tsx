import { useState } from "react";
import { Droplets, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}api-gravity-converter`;

// Oil classification by API gravity
function classifyOil(api: number): { label: string; color: string; desc: string } {
  if (api < 10)  return { label: "Extra-Heavy / Bitumen", color: "text-red-400",    desc: "Denser than water. Tar sands, heavy bitumen. Requires diluent for pipeline transport." };
  if (api < 22.3) return { label: "Heavy Crude",           color: "text-orange-400", desc: "Below API gravity cut for heavy oil. High viscosity, high sulfur typical. Venezuelan Boscan, Cold Lake." };
  if (api < 31.1) return { label: "Medium Crude",          color: "text-yellow-400", desc: "Moderate viscosity and refining yield. West Texas Sour, Oman Blend." };
  if (api < 45)  return { label: "Light Crude",            color: "text-emerald-400",desc: "High API, lower viscosity. Preferred feedstock for gasoline yield. WTI (39.6°), Brent (38.1°)." };
  return             { label: "Ultra-Light / Condensate",  color: "text-primary",    desc: "Natural gas condensate or ultra-light crude. Very low viscosity. Eagle Ford condensate >50° API." };
}

// Well-known crude reference points
const CRUDE_REFS = [
  { name: "WTI (West Texas Intermediate)", api: 39.6 },
  { name: "Brent Blend",                   api: 38.1 },
  { name: "Arab Light (Saudi Aramco)",      api: 33.0 },
  { name: "Arab Heavy",                     api: 27.0 },
  { name: "Venezuelan Boscan",              api: 10.1 },
  { name: "Eagle Ford Condensate",          api: 52.0 },
  { name: "Alaska North Slope",             api: 26.0 },
  { name: "Natural Gasoline / NGL",         api: 70.0 },
  { name: "Fresh Water",                    api: 10.0 },
];

// Temperature correction (volume correction factor) — approximate
// ASTM D1250 / API MPMS Chapter 11
// ΔV/V ≈ -β × ΔT where β ≈ 0.00035 + 0.00035 × (API - 30) / 20 — simplified
function thermalExpansionCoeff(api: number): number {
  // Simplified oil thermal expansion coefficient per °F
  if (api < 30) return 0.000340;
  if (api < 40) return 0.000370;
  if (api < 50) return 0.000400;
  return 0.000430;
}

interface Result {
  api: number; SG: number;
  density_lbgal: number;
  density_kgm3: number;
  density_lbft3: number;
  density_lbbbl: number;
  viscosity_note: string;
  classification: ReturnType<typeof classifyOil>;
  // Temperature correction
  corrected?: { tempF: number; SG_corr: number; api_corr: number; density_corr: number };
}

export default function APIGravityConverter() {
  const [inputMode, setInputMode] = useState<"api"|"sg">("api");
  const [apiVal,    setApiVal]    = useState("");
  const [sgVal,     setSgVal]     = useState("");
  const [tempF,     setTempF]     = useState("60"); // reference temp is 60°F
  const [result,    setResult]    = useState<Result | null>(null);
  const [error,     setError]     = useState("");

  function calculate() {
    setError(""); setResult(null);
    let api: number, sg: number;

    if (inputMode === "api") {
      api = parseFloat(apiVal);
      if (isNaN(api) || api < -10 || api > 100) { setError("API gravity must be between -10 and 100"); return; }
      sg = 141.5 / (api + 131.5);
    } else {
      sg = parseFloat(sgVal);
      if (isNaN(sg) || sg <= 0) { setError("Enter a positive specific gravity"); return; }
      if (sg > 2.0)             { setError("Specific gravity >2.0 is outside normal petroleum range"); return; }
      api = 141.5 / sg - 131.5;
    }

    const density_lbgal = sg * 8.33454;     // lb/US gal (water = 8.33454 lb/gal @ 60°F)
    const density_kgm3  = sg * 999.012;     // kg/m³ (water = 999.012 kg/m³ @ 60°F)
    const density_lbft3 = sg * 62.366;      // lb/ft³
    const density_lbbbl = density_lbgal * 42; // lb/bbl

    const classification = classifyOil(api);

    // Viscosity approximation note
    let viscosity_note = "";
    if (api < 10)  viscosity_note = ">10,000 cP — pumping requires diluent or heating";
    else if (api < 22) viscosity_note = "100–10,000 cP — heavy oil handling";
    else if (api < 31) viscosity_note = "5–100 cP — normal pipeline transport";
    else if (api < 45) viscosity_note = "1–5 cP — light crude, easy handling";
    else              viscosity_note = "<1 cP — condensate viscosity";

    // Temperature correction from 60°F to actual
    const tF = parseFloat(tempF);
    let corrected: Result["corrected"];
    if (!isNaN(tF) && tF !== 60) {
      const beta = thermalExpansionCoeff(api); // per °F
      const SG_corr = sg * (1 - beta * (tF - 60));
      const api_corr = 141.5 / SG_corr - 131.5;
      corrected = { tempF: tF, SG_corr, api_corr, density_corr: SG_corr * 8.33454 };
    }

    setResult({ api, SG: sg, density_lbgal, density_kgm3, density_lbft3, density_lbbbl, viscosity_note, classification, corrected });
  }

  return (
    <>
      <SiteMeta
        title="API Gravity & Density Converter — °API ↔ SG ↔ lb/gal ↔ kg/m³"
        description="Convert between API gravity, specific gravity, and petroleum density in lb/gal, kg/m³, and lb/bbl. Includes crude oil classification, viscosity range, and temperature correction."
        canonical={canonical}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <nav className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5">
          <span>OIL &amp; GAS</span><span className="opacity-40">/</span><span>FLUID PROPERTIES</span>
        </nav>

        <div className="flex items-start gap-3 mb-6">
          <Droplets className="text-amber-400 mt-1 shrink-0" size={22} />
          <div>
            <h1 className="text-3xl font-display font-bold tracking-tight">API Gravity &amp; Density Converter</h1>
            <p className="text-muted-foreground mt-1">
              °API ↔ specific gravity ↔ lb/gal ↔ kg/m³ ↔ lb/bbl. Crude oil classification, viscosity range, and temperature correction from API 60°F reference.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-5">
          <div className="flex gap-2">
            {[["api","°API Gravity"],["sg","Specific Gravity"]].map(([v,l]) => (
              <button key={v} onClick={() => { setInputMode(v as "api"|"sg"); setResult(null); setError(""); }}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold border transition-colors ${
                  inputMode === v ? "bg-primary text-black border-primary" : "border-border text-muted-foreground hover:border-primary/50"
                }`}>
                {l}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-4">
            {inputMode === "api" ? (
              <div>
                <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">API Gravity (°API)</label>
                <input type="number" step="0.1" value={apiVal} onChange={e => setApiVal(e.target.value)}
                  placeholder="e.g. 35.5"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                <p className="text-xs text-muted-foreground mt-1">Water = 10.0°API · WTI = 39.6°API</p>
              </div>
            ) : (
              <div>
                <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Specific Gravity (SG)</label>
                <input type="number" step="0.001" value={sgVal} onChange={e => setSgVal(e.target.value)}
                  placeholder="e.g. 0.850"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                <p className="text-xs text-muted-foreground mt-1">Relative to fresh water at 60°F (SG=1.000)</p>
              </div>
            )}
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Actual Temperature (°F)</label>
              <input type="number" step="1" value={tempF} onChange={e => setTempF(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <p className="text-xs text-muted-foreground mt-1">Leave at 60°F to skip temperature correction</p>
            </div>
          </div>

          {/* Quick reference presets */}
          <div>
            <p className="text-xs text-muted-foreground mb-2">Quick presets:</p>
            <div className="flex flex-wrap gap-2">
              {CRUDE_REFS.slice(0,6).map(c => (
                <button key={c.name} onClick={() => { setInputMode("api"); setApiVal(String(c.api)); setResult(null); }}
                  className="px-3 py-1 rounded-full text-xs border border-border text-muted-foreground hover:border-amber-400/50 hover:text-amber-400 transition-colors">
                  {c.name} ({c.api}°)
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="flex gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/30 rounded-xl p-3">
              <Info size={14} className="shrink-0 mt-0.5"/>{error}
            </div>
          )}
          <button onClick={calculate}
            className="w-full bg-primary text-black font-bold py-3 rounded-xl hover:bg-primary/90 transition-colors">
            Convert →
          </button>
        </div>

        {result && (
          <div className="space-y-4">
            {/* Classification banner */}
            <div className={`rounded-xl border border-amber-400/30 bg-amber-400/5 px-6 py-4`}>
              <p className={`text-xl font-bold ${result.classification.color}`}>{result.classification.label}</p>
              <p className="text-xs text-muted-foreground mt-1">{result.classification.desc}</p>
            </div>

            {/* Conversion grid */}
            <div className="rounded-xl border border-border bg-card p-6">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-4">Density &amp; Gravity — at 60°F reference</p>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { label: "API Gravity",        val: `${result.api.toFixed(2)} °API` },
                  { label: "Specific Gravity",   val: result.SG.toFixed(4) },
                  { label: "Density",            val: `${result.density_lbgal.toFixed(3)} lb/gal` },
                  { label: "Density",            val: `${result.density_kgm3.toFixed(1)} kg/m³` },
                  { label: "Density",            val: `${result.density_lbft3.toFixed(2)} lb/ft³` },
                  { label: "Weight per barrel",  val: `${result.density_lbbbl.toFixed(1)} lb/bbl` },
                ].map((r,i) => (
                  <div key={i} className="flex items-center justify-between border-b border-border/50 py-2">
                    <span className="text-xs text-muted-foreground">{r.label}</span>
                    <span className="font-mono font-bold text-primary">{r.val}</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground mt-3">Viscosity range: {result.viscosity_note}</p>
            </div>

            {/* Temperature correction */}
            {result.corrected && (
              <div className="rounded-xl border border-border bg-card p-5">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">
                  Temperature Correction — at {result.corrected.tempF}°F
                </p>
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">SG corrected</p>
                    <p className="font-mono font-bold text-foreground">{result.corrected.SG_corr.toFixed(4)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">API corrected</p>
                    <p className="font-mono font-bold text-foreground">{result.corrected.api_corr.toFixed(2)}°</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Density</p>
                    <p className="font-mono font-bold text-foreground">{result.corrected.density_corr.toFixed(3)} lb/gal</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  ASTM D1250 / API MPMS Ch. 11 simplified thermal expansion. For fiscal measurement, use full VCF tables.
                </p>
              </div>
            )}

            {/* All crude reference */}
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-2">Crude Reference — °API at 60°F</p>
              <div className="grid grid-cols-2 gap-1 text-xs">
                {CRUDE_REFS.map(c => (
                  <div key={c.name} className="flex justify-between py-1 border-b border-border/30">
                    <span className="text-muted-foreground">{c.name}</span>
                    <span className="font-mono text-foreground">{c.api}°</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="flex gap-2 text-xs text-muted-foreground border border-border rounded-xl p-3 mt-5">
          <Info size={12} className="shrink-0 mt-0.5"/>
          API gravity formula: °API = 141.5/SG − 131.5 where SG is relative to water at 60°F. Established by the American Petroleum Institute and used globally for crude oil pricing, pipeline operations, and refinery feedstock analysis.
        </div>
      </div>
    </>
  );
}
