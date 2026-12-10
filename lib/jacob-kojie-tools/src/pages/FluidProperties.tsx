import { useState } from "react";
import { Thermometer, Search, Printer, AlertTriangle, ExternalLink } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const API = () => `${window.location.origin}${import.meta.env.PROD ? "/api" : "/api-server/api"}`;

interface FluidResult {
  fluid: { key: string; name: string; symbol: string };
  type: string;
  units: { temperature: string; pressure: string; density: string; enthalpy: string; entropy: string };
  headers: string[];
  rows: Record<string, string>[];
  row_count: number;
  source: string;
  retrieved: string;
}

const FLUIDS = [
  { key: "water",    name: "Water / Steam",         symbol: "H₂O",  icon: "💧" },
  { key: "co2",      name: "Carbon Dioxide",         symbol: "CO₂",  icon: "🌬" },
  { key: "nitrogen", name: "Nitrogen",               symbol: "N₂",   icon: "⚗️" },
  { key: "oxygen",   name: "Oxygen",                 symbol: "O₂",   icon: "🔬" },
  { key: "methane",  name: "Methane (Natural Gas)",  symbol: "CH₄",  icon: "🔥" },
  { key: "propane",  name: "Propane",                symbol: "C₃H₈", icon: "🔥" },
  { key: "r134a",    name: "R-134a Refrigerant",     symbol: "HFC",  icon: "❄️" },
  { key: "hydrogen", name: "Hydrogen",               symbol: "H₂",   icon: "⚡" },
  { key: "ammonia",  name: "Ammonia",                symbol: "NH₃",  icon: "⚗️" },
  { key: "helium",   name: "Helium",                 symbol: "He",   icon: "🔵" },
  { key: "argon",    name: "Argon",                  symbol: "Ar",   icon: "🔵" },
];

const TYPES = [
  { val: "SatT", label: "Saturation — by Temperature" },
  { val: "SatP", label: "Saturation — by Pressure" },
  { val: "IsoT", label: "Isobaric / Isothermal Properties" },
];

const T_PRESETS: Record<string, { tLow: string; tHigh: string; tInc: string }> = {
  water: { tLow: "0", tHigh: "374", tInc: "25" },
  co2:   { tLow: "-56", tHigh: "31", tInc: "5" },
  methane: { tLow: "-182", tHigh: "-82", tInc: "10" },
  propane: { tLow: "-42", tHigh: "96", tInc: "10" },
  r134a:   { tLow: "-40", tHigh: "100", tInc: "10" },
  ammonia: { tLow: "-77", tHigh: "132", tInc: "10" },
  nitrogen:{ tLow: "-196", tHigh: "-147", tInc: "5" },
  oxygen:  { tLow: "-183", tHigh: "-118", tInc: "5" },
  hydrogen:{ tLow: "-253", tHigh: "-240", tInc: "2" },
  helium:  { tLow: "-271", tHigh: "-268", tInc: "0.5" },
  argon:   { tLow: "-186", tHigh: "-122", tInc: "5" },
};

export default function FluidProperties() {
  const [fluid, setFluid] = useState("water");
  const [type, setType] = useState("SatT");
  const [tUnit, setTUnit] = useState("C");
  const [pUnit, setPUnit] = useState("MPa");
  const [tLow, setTLow] = useState("0");
  const [tHigh, setTHigh] = useState("374");
  const [tInc, setTInc] = useState("25");
  const [pLow, setPLow] = useState("0.1");
  const [pHigh, setPHigh] = useState("10");
  const [pInc, setPInc] = useState("1");
  const [result, setResult] = useState<FluidResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function selectFluid(key: string) {
    setFluid(key);
    const preset = T_PRESETS[key];
    if (preset) { setTLow(preset.tLow); setTHigh(preset.tHigh); setTInc(preset.tInc); }
  }

  async function run() {
    setLoading(true); setError(""); setResult(null);
    try {
      const params = new URLSearchParams({ fluid, type, tLow, tHigh, tInc, pLow, pHigh, pInc, tUnit, pUnit });
      const res = await fetch(`${API()}/nist/properties?${params}`);
      const json = await res.json();
      if (!res.ok) { setError(json.error ?? "Query failed"); return; }
      setResult(json);
    } catch { setError("Network error"); }
    finally { setLoading(false); }
  }

  const phaseHeader = (h: string) => {
    const lh = h.toLowerCase();
    if (lh.includes("liquid") || lh.includes("liq")) return "bg-blue-500/10 text-blue-300";
    if (lh.includes("vapor") || lh.includes("vap") || lh.includes("gas")) return "bg-orange-500/10 text-orange-300";
    return "";
  };

  return (
    <>
      <SiteMeta
        title="Fluid Properties Lookup — Density, Viscosity, Cp · Kojie Tools"
        description="Licensed fluid properties lookup for engineering calculations. Density, dynamic viscosity, kinematic viscosity, specific heat, thermal conductivity, and Prandtl number for water, air, oils, refrigerants, and process fluids over a temperature range."
        keywords="fluid properties calculator, density viscosity table, water properties, air properties, dynamic viscosity, kinematic viscosity, Prandtl number"
        path="/fluid-properties"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "Fluid Properties Lookup",
          "applicationCategory": "EngineeringApplication",
          "operatingSystem": "Web",
          "isAccessibleForFree": true,
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        }}
      />
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-6xl mx-auto px-4 py-10 space-y-8">

        {/* Header */}
        <div className="space-y-2">
          <p className="text-[13px] font-mono text-primary tracking-widest uppercase flex items-center gap-2">
            <Thermometer className="w-3 h-3" /> Licensed Calculator Bundle · Live NIST Data
          </p>
          <h1 className="text-3xl font-display font-bold tracking-tight" style={{ fontVariant: "small-caps" }}>
            Fluid Thermodynamic Properties
          </h1>
          <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed">
            Real thermodynamic data from the NIST Chemistry WebBook (IAPWS-IF97 / REFPROP formulations) — saturation tables, superheated steam, and phase properties for engineering calculations.
          </p>
        </div>

        {/* Form */}
        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          {/* Fluid selector */}
          <div>
            <p className="text-xs font-mono text-muted-foreground mb-2">Fluid</p>
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
              {FLUIDS.map(f => (
                <button key={f.key} onClick={() => selectFluid(f.key)}
                  className={`p-3 rounded-xl border text-center transition-all ${fluid === f.key ? "bg-primary/10 border-primary/40 text-primary" : "border-border hover:border-border/80 text-muted-foreground hover:text-foreground"}`}>
                  <div className="text-lg mb-0.5">{f.icon}</div>
                  <div className="text-[13px] font-mono font-bold leading-tight">{f.symbol}</div>
                  <div className="text-[13px] leading-tight mt-0.5">{f.name.split("(")[0].trim()}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Property type + units */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-mono text-muted-foreground mb-1.5">Property Table Type</label>
              <select className="w-full bg-background border border-border rounded-xl px-3 py-3 text-sm focus:outline-none focus:border-primary"
                value={type} onChange={e => setType(e.target.value)}>
                {TYPES.map(t => <option key={t.val} value={t.val}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-mono text-muted-foreground mb-1.5">Temperature Unit</label>
              <select className="w-full bg-background border border-border rounded-xl px-3 py-3 text-sm focus:outline-none focus:border-primary"
                value={tUnit} onChange={e => setTUnit(e.target.value)}>
                <option value="C">°C — Celsius</option>
                <option value="K">K — Kelvin</option>
                <option value="F">°F — Fahrenheit</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-mono text-muted-foreground mb-1.5">Pressure Unit</label>
              <select className="w-full bg-background border border-border rounded-xl px-3 py-3 text-sm focus:outline-none focus:border-primary"
                value={pUnit} onChange={e => setPUnit(e.target.value)}>
                <option value="MPa">MPa</option>
                <option value="bar">bar</option>
                <option value="atm">atm</option>
                <option value="psia">psia</option>
              </select>
            </div>
          </div>

          {/* Range inputs */}
          {(type === "SatT" || type === "IsoT") && (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-mono text-muted-foreground mb-1.5">T Low (°{tUnit})</label>
                <input className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-sm font-mono focus:outline-none focus:border-primary"
                  value={tLow} onChange={e => setTLow(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-mono text-muted-foreground mb-1.5">T High (°{tUnit})</label>
                <input className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-sm font-mono focus:outline-none focus:border-primary"
                  value={tHigh} onChange={e => setTHigh(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-mono text-muted-foreground mb-1.5">T Increment</label>
                <input className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-sm font-mono focus:outline-none focus:border-primary"
                  value={tInc} onChange={e => setTInc(e.target.value)} />
              </div>
            </div>
          )}
          {(type === "SatP" || type === "IsoT") && (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-mono text-muted-foreground mb-1.5">P Low ({pUnit})</label>
                <input className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-sm font-mono focus:outline-none focus:border-primary"
                  value={pLow} onChange={e => setPLow(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-mono text-muted-foreground mb-1.5">P High ({pUnit})</label>
                <input className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-sm font-mono focus:outline-none focus:border-primary"
                  value={pHigh} onChange={e => setPHigh(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-mono text-muted-foreground mb-1.5">P Increment</label>
                <input className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-sm font-mono focus:outline-none focus:border-primary"
                  value={pInc} onChange={e => setPInc(e.target.value)} />
              </div>
            </div>
          )}

          <button onClick={run} disabled={loading}
            className="w-full py-3 bg-primary text-black font-bold rounded-xl text-sm flex items-center justify-center gap-2 hover:bg-primary/90 transition-colors disabled:opacity-50">
            <Search className="w-4 h-4" />
            {loading ? "Querying NIST…" : "Get Fluid Properties"}
          </button>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-bold text-red-400">Error</p>
              <p className="text-xs text-muted-foreground mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {result && (
          <div className="space-y-4" id="fluid-results">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-foreground">{result.fluid.name} ({result.fluid.symbol}) — {TYPES.find(t => t.val === result.type)?.label}</p>
                <p className="text-xs font-mono text-muted-foreground">{result.row_count} data points · T: {tUnit} · P: {pUnit} · ρ: {result.units.density} · h,s: {result.units.enthalpy}</p>
              </div>
              <button onClick={() => window.print()} className="text-xs font-mono text-muted-foreground hover:text-foreground flex items-center gap-1.5 print:hidden">
                <Printer className="w-3.5 h-3.5" /> Print Table
              </button>
            </div>

            <div className="bg-card border border-border rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs min-w-max">
                  <thead>
                    <tr className="border-b border-border bg-background/40">
                      {result.headers.map((h, i) => (
                        <th key={i} className={`px-3 py-2.5 text-left font-mono whitespace-nowrap ${phaseHeader(h)}`}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((row, ri) => (
                      <tr key={ri} className="border-b border-border/40 hover:bg-background/30 transition-colors">
                        {result.headers.map((h, ci) => (
                          <td key={ci} className="px-3 py-2 font-mono text-foreground whitespace-nowrap">
                            {row[h] ?? "—"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex items-center justify-between text-[13px] font-mono text-muted-foreground border-t border-border pt-3">
              <span>{result.source}</span>
              <a href="https://webbook.nist.gov/chemistry/fluid/" target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1 hover:text-primary transition-colors">
                NIST WebBook <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        )}

        <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground leading-relaxed print:hidden">
          <span className="font-bold text-foreground">Data source:</span> NIST Chemistry WebBook, National Institute of Standards and Technology. Water/steam uses IAPWS-IF97 formulation. Other fluids use NIST REFPROP equations. Data is provided as-is for engineering reference — verify against your system's operating conditions before design use.
        </div>
      </div>
      <style>{`@media print { .print\\:hidden { display: none !important; } }`}</style>
    </div>
    </>
  );
}
