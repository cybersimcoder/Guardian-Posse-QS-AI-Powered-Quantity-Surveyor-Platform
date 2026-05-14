import { useState, useEffect } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Sun, AlertTriangle, Info, ChevronRight, TrendingDown } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}economizer-analysis`;

/* ─── ASHRAE climate data — hours per year below dry bulb thresholds ──────
   Source: ASHRAE 169-2021 representative cities, approximate annual bin data.
   Each entry: [city, state, zone, wb72, wb65, wb55, wb45, wb35]
   = hours/yr below that wet bulb (for waterside) / dry bulb (for airside)   */
const CLIMATES = [
  { id: "abilene-tx",    label: "Abilene, TX (2B)",             zone: "2B", wb72: 7300, wb65: 6100, wb55: 4400, wb45: 2800, wb35: 1100 },
  { id: "phoenix-az",   label: "Phoenix, AZ (2B)",              zone: "2B", wb72: 6800, wb65: 5600, wb55: 3800, wb45: 2200, wb35: 600  },
  { id: "las-vegas-nv", label: "Las Vegas, NV (3B)",            zone: "3B", wb72: 7100, wb65: 6000, wb55: 4600, wb45: 3100, wb35: 1200 },
  { id: "dallas-tx",    label: "Dallas, TX (2A)",               zone: "2A", wb72: 6800, wb65: 5400, wb55: 3600, wb45: 2000, wb35: 700  },
  { id: "san-jose-ca",  label: "San Jose, CA (3C)",             zone: "3C", wb72: 8400, wb65: 7800, wb55: 6800, wb45: 5200, wb35: 3200 },
  { id: "portland-or",  label: "Portland, OR (4C)",             zone: "4C", wb72: 8500, wb65: 7900, wb55: 6800, wb45: 5400, wb35: 3600 },
  { id: "chicago-il",   label: "Chicago, IL (5A)",              zone: "5A", wb72: 7600, wb65: 6600, wb55: 5300, wb45: 3800, wb35: 2200 },
  { id: "denver-co",    label: "Denver, CO (5B)",               zone: "5B", wb72: 7900, wb65: 7100, wb55: 5900, wb45: 4300, wb35: 2500 },
  { id: "new-york-ny",  label: "New York, NY (4A)",             zone: "4A", wb72: 7300, wb65: 6200, wb55: 4800, wb45: 3300, wb35: 1700 },
  { id: "seattle-wa",   label: "Seattle, WA (4C)",              zone: "4C", wb72: 8600, wb65: 8100, wb55: 7200, wb45: 5900, wb35: 4100 },
  { id: "atlanta-ga",   label: "Atlanta, GA (3A)",              zone: "3A", wb72: 6900, wb65: 5700, wb55: 4000, wb45: 2400, wb35: 900  },
  { id: "kansas-city",  label: "Kansas City, MO (4A)",          zone: "4A", wb72: 7400, wb65: 6300, wb55: 4900, wb45: 3200, wb35: 1600 },
  { id: "omaha-ne",     label: "Omaha, NE (5A)",                zone: "5A", wb72: 7600, wb65: 6600, wb55: 5200, wb45: 3700, wb35: 2100 },
  { id: "custom",       label: "Custom (enter hours manually)", zone: "—",  wb72: 0,    wb65: 0,    wb55: 0,    wb45: 0,    wb35: 0    },
];

type EcoType = "waterside" | "airside" | "indirect";

interface Results {
  climate:           string;
  freeCoolHrs:       number;
  partialCoolHrs:    number;
  mechCoolHrs:       number;
  freeCoolFraction:  number;
  annualLoadTonHrs:  number;
  freeCoolTonHrs:    number;
  mechCoolTonHrs:    number;
  chillerKwhMech:    number;
  chillerKwhFree:    number;
  chillerKwhSaved:   number;
  annualSavings:     number;
  co2Saved:          number;
  paybackYrs:        number;
}

function calcEco(
  loadTons: number,
  ecoType: EcoType,
  climateId: string,
  customFreeHrs: number,
  cwsSupplyF: number,
  chillerCop: number,
  elecRate: number,
  capCostPer: number
): Results {
  const climate = CLIMATES.find(c => c.id === climateId)!;

  // Threshold temperatures for different economizer types
  // Waterside: can use free cooling when OA wet bulb < (CWS supply - approach)
  // Airside: can use free cooling when OA dry bulb < DC supply air temp (~65°F for typical)
  // Indirect evap: wet bulb-based, works at higher temps than airside
  let freeHrs = 0, partialHrs = 0;
  if (climateId === "custom") {
    freeHrs = customFreeHrs;
    partialHrs = Math.round(freeHrs * 0.15);
  } else {
    if (ecoType === "waterside") {
      // Free cooling when OA WB < (CWS supply - 5°F approach temperature)
      // Select the nearest bin at or below that threshold
      const threshold = cwsSupplyF - 5;
      if (threshold >= 72)      { freeHrs = climate.wb72; partialHrs = Math.round((8760 - climate.wb72) * 0.3); }
      else if (threshold >= 65) { freeHrs = climate.wb65; partialHrs = Math.round((climate.wb72 - climate.wb65) * 0.5); }
      else if (threshold >= 55) { freeHrs = climate.wb55; partialHrs = Math.round((climate.wb65 - climate.wb55) * 0.5); }
      else if (threshold >= 45) { freeHrs = climate.wb45; partialHrs = Math.round((climate.wb55 - climate.wb45) * 0.5); }
      else                      { freeHrs = climate.wb35; partialHrs = Math.round((climate.wb45 - climate.wb35) * 0.5); }
    } else if (ecoType === "airside") {
      // Airside: free cooling when OA DB < 55°F (typical DC supply air condition)
      freeHrs = climate.wb55; partialHrs = Math.round((climate.wb65 - climate.wb55) * 0.6);
    } else {
      // Indirect evap: extends range by ~15°F vs airside
      freeHrs = climate.wb65; partialHrs = Math.round((climate.wb72 - climate.wb65) * 0.5);
    }
  }

  const mechCoolHrs = Math.max(0, 8760 - freeHrs - partialHrs);
  const freeCoolFraction = (freeHrs + partialHrs * 0.5) / 8760;

  const annualLoadTonHrs = loadTons * 8760;
  const freeCoolTonHrs   = loadTons * (freeHrs + partialHrs * 0.5);
  const mechCoolTonHrs   = annualLoadTonHrs - freeCoolTonHrs;

  // Energy: chiller kWh = ton-hrs × 12000 BTU/ton / (COP × 3412 BTU/kWh)
  const kwPerTon        = 12 / (chillerCop * 3.412); // kW/ton = kW consumed per ton of cooling
  const chillerKwhMech  = mechCoolTonHrs * kwPerTon;
  const chillerKwhFree  = freeCoolTonHrs * kwPerTon * 0.05; // economizer pump/fan energy ~5% of full chiller
  const chillerKwhSaved = freeCoolTonHrs * kwPerTon * 0.95;
  const annualSavings   = chillerKwhSaved * elecRate;
  const co2Saved        = chillerKwhSaved * 0.386 / 1000; // US avg 0.386 kg CO2/kWh → metric tons

  const capCost    = loadTons * capCostPer;
  const paybackYrs = annualSavings > 0 ? capCost / annualSavings : 999;

  return {
    climate: climate.label, freeCoolHrs: freeHrs, partialCoolHrs: partialHrs,
    mechCoolHrs, freeCoolFraction, annualLoadTonHrs, freeCoolTonHrs, mechCoolTonHrs,
    chillerKwhMech, chillerKwhFree, chillerKwhSaved, annualSavings,
    co2Saved, paybackYrs,
  };
}

export default function EconomizerAnalysis() {
  const [loadTons,      setLoadTons]      = useState("");
  const [ecoType,       setEcoType]       = useState<EcoType>("waterside");
  const [climateId,     setClimateId]     = useState("abilene-tx");
  const [customFreeHrs, setCustomFreeHrs] = useState("4000");
  const [cwsSupplyF,    setCwsSupplyF]    = useState("85");
  const [chillerCop,    setChillerCop]    = useState("6.0");
  const [elecRate,      setElecRate]      = useState("0.065");
  const [capCostPer,    setCapCostPer]    = useState("150");
  const [result,        setResult]        = useState<Results | null>(null);
  const [error,         setError]         = useState("");

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const t = p.get("tons");
    if (t) setLoadTons(t);
  }, []);

  function calculate() {
    setError(""); setResult(null);
    const lt   = parseFloat(loadTons);
    const cws  = parseFloat(cwsSupplyF);
    const cop  = parseFloat(chillerCop);
    const rate = parseFloat(elecRate);
    const cap  = parseFloat(capCostPer);
    const cfh  = parseFloat(customFreeHrs) || 0;

    if (isNaN(lt) || lt <= 0)    { setError("Enter a valid cooling load (tons)."); return; }
    if (cop < 1 || cop > 12)     { setError("Chiller COP must be 1–12."); return; }
    if (rate <= 0)               { setError("Enter a valid electricity rate."); return; }

    setResult(calcEco(lt, ecoType, climateId, cfh, cws, cop, rate, cap));
  }

  const inputs = {
    "Facility Cooling Load (tons)": loadTons,
    "Economizer Type": ecoType,
    "Climate / Location": CLIMATES.find(c => c.id === climateId)?.label,
    "CWS Supply Temp (°F)": cwsSupplyF,
    "Chiller COP": chillerCop,
    "Electricity Rate ($/kWh)": elecRate,
    "Capital Cost ($/ton)": capCostPer,
  };
  const outputs = result ? {
    "Free Cooling Hours/Year":      result.freeCoolHrs,
    "Partial Cooling Hours/Year":   result.partialCoolHrs,
    "Mechanical Cooling Hours/Year":result.mechCoolHrs,
    "Free Cooling Fraction (%)":    (result.freeCoolFraction * 100).toFixed(1),
    "Chiller kWh Saved/Year":       result.chillerKwhSaved.toFixed(0),
    "Annual Energy Savings ($)":    result.annualSavings.toFixed(0),
    "CO₂ Avoided (metric tons/yr)": result.co2Saved.toFixed(1),
    "Simple Payback (years)":       result.paybackYrs < 50 ? result.paybackYrs.toFixed(1) : "N/A",
  } : {};

  const fmt = (n: number, dec = 0) => n.toLocaleString(undefined, { maximumFractionDigits: dec, minimumFractionDigits: dec });

  return (
    <>
      <SiteMeta
        title="Economizer & Free Cooling Analysis — Data Center Energy Savings | Kojie Tools"
        description="Calculate hours per year at free cooling, energy savings, and payback for waterside economizer, airside economizer, and indirect evaporative cooling in data centers. ASHRAE climate zones."
        canonical={canonical}
        keywords="economizer analysis, free cooling, waterside economizer, airside economizer, data center energy savings, ASHRAE climate zones, chiller hours"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-widest">
            <Sun className="w-3.5 h-3.5 text-primary" />
            Data Center · Liquid Cooling
          </div>
          <h1 className="text-2xl font-bold font-display">Economizer / Free Cooling Analysis</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Calculate annual free cooling hours, chiller energy savings, and simple payback for waterside
            economizer, airside economizer, or indirect evaporative systems. Covers 13 ASHRAE climate locations
            including West Texas — critical for Abilene/Crusoe-scale AI campus planning.
          </p>
        </div>

        {/* Section 1 — Facility Load */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">1 · Facility Cooling Load</h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs text-muted-foreground mb-1">Total Cooling Load (tons) <span className="text-red-400">*</span></label>
              <input type="number" value={loadTons} onChange={e => setLoadTons(e.target.value)}
                placeholder="e.g. 95000"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">From Cooling Tower Sizing or CHW System Calculator</p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs text-muted-foreground mb-1">CWS Supply Temp (°F) <span className="text-[13px] text-muted-foreground">(waterside only)</span></label>
              <input type="number" value={cwsSupplyF} onChange={e => setCwsSupplyF(e.target.value)}
                placeholder="85" step="1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Determines free cooling threshold for waterside economizer</p>
            </div>
          </div>
        </div>

        {/* Section 2 — Economizer Type */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">2 · Economizer Type</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {([
              { key: "waterside",  label: "Waterside",          desc: "Cooling tower → plate-frame HX → bypass chiller. Best for West TX. Most efficient." },
              { key: "indirect",   label: "Indirect Evap",      desc: "Evaporative pre-cooling of OA → extends range vs airside. Moderate water use." },
              { key: "airside",    label: "Airside",            desc: "OA directly to IT hall (filtered). Simple, no water, works only in cool climates." },
            ] as { key: EcoType; label: string; desc: string }[]).map(t => (
              <button key={t.key} onClick={() => setEcoType(t.key)}
                className={`text-left p-3 rounded-xl border transition-colors ${ecoType === t.key ? "border-primary/40 bg-primary/8" : "border-border bg-card/50 hover:border-primary/20"}`}>
                <p className={`text-xs font-bold mb-1 ${ecoType === t.key ? "text-primary" : "text-foreground"}`}>{t.label}</p>
                <p className="text-[13px] text-muted-foreground leading-snug">{t.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Section 3 — Climate & Economics */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">3 · Climate & Economic Parameters</h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-xs text-muted-foreground mb-1">Location / Climate Zone</label>
              <select value={climateId} onChange={e => setClimateId(e.target.value)}
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50">
                {CLIMATES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>
            {climateId === "custom" && (
              <div className="col-span-2">
                <label className="block text-xs text-muted-foreground mb-1">Custom Free Cooling Hours/Year</label>
                <input type="number" value={customFreeHrs} onChange={e => setCustomFreeHrs(e.target.value)}
                  placeholder="4000" min="0" max="8760"
                  className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              </div>
            )}
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Chiller COP (full load)</label>
              <input type="number" value={chillerCop} onChange={e => setChillerCop(e.target.value)}
                placeholder="6.0" step="0.1" min="1" max="12"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">5–7 typical centrifugal · 3–4 for air-cooled DX</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Electricity Rate ($/kWh)</label>
              <input type="number" value={elecRate} onChange={e => setElecRate(e.target.value)}
                placeholder="0.065" step="0.001"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-muted-foreground mb-1">Economizer Capital Cost ($/ton)</label>
              <input type="number" value={capCostPer} onChange={e => setCapCostPer(e.target.value)}
                placeholder="150" step="10"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Waterside: $100–200/ton · Airside: $50–120/ton · Indirect: $120–250/ton</p>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl border border-red-500/30 bg-red-500/5 text-red-400 text-sm">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />{error}
          </div>
        )}

        <button onClick={calculate}
          className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-primary text-background font-bold text-sm hover:bg-primary/90 transition-colors">
          <TrendingDown className="w-4 h-4" />
          Run Economizer Analysis
        </button>

        {result && (
          <div className="space-y-5">
            {/* Annual hours breakdown */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Free Cooling",    val: fmt(result.freeCoolHrs),    unit: "hrs/yr", color: "text-green-400" },
                { label: "Partial Cooling", val: fmt(result.partialCoolHrs), unit: "hrs/yr", color: "text-yellow-400" },
                { label: "Mech. Cooling",   val: fmt(result.mechCoolHrs),    unit: "hrs/yr", color: "text-red-400" },
              ].map(c => (
                <div key={c.label} className="rounded-xl border border-border bg-card/60 p-3 text-center">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-1">{c.label}</p>
                  <p className={`text-xl font-bold font-display ${c.color}`}>{c.val}</p>
                  <p className="text-[13px] text-muted-foreground">{c.unit}</p>
                </div>
              ))}
            </div>

            {/* Annual hours bar */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest">Annual Operating Mode — {result.climate}</p>
              <div className="flex h-6 rounded-full overflow-hidden gap-0.5">
                <div className="bg-green-500/70" style={{ width: `${(result.freeCoolHrs / 8760 * 100).toFixed(1)}%` }} title={`Free: ${fmt(result.freeCoolHrs)} hrs`} />
                <div className="bg-yellow-500/70" style={{ width: `${(result.partialCoolHrs / 8760 * 100).toFixed(1)}%` }} title={`Partial: ${fmt(result.partialCoolHrs)} hrs`} />
                <div className="bg-red-500/40 flex-1" title={`Mechanical: ${fmt(result.mechCoolHrs)} hrs`} />
              </div>
              <div className="flex gap-4 text-[13px] text-muted-foreground">
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-green-500/70 inline-block" />Free {(result.freeCoolHrs / 8760 * 100).toFixed(1)}%</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-yellow-500/70 inline-block" />Partial {(result.partialCoolHrs / 8760 * 100).toFixed(1)}%</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-red-500/40 inline-block" />Mechanical {(result.mechCoolHrs / 8760 * 100).toFixed(1)}%</span>
              </div>
            </div>

            {/* Energy & savings */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Energy & Financial Impact</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {[
                  { label: "kWh Saved / Year",    val: fmt(result.chillerKwhSaved), sub: "vs full mechanical cooling" },
                  { label: "Annual $ Savings",     val: `$${fmt(result.annualSavings)}`, sub: `at $${elecRate}/kWh` },
                  { label: "CO₂ Avoided",          val: `${fmt(result.co2Saved)} t`,  sub: "metric tons/year" },
                  { label: "Free Cool Fraction",   val: `${(result.freeCoolFraction * 100).toFixed(1)}%`, sub: "of annual cooling hours" },
                  { label: "Capital Cost (est.)",  val: `$${fmt(parseFloat(loadTons) * parseFloat(capCostPer))}`, sub: `$${capCostPer}/ton × ${fmt(parseFloat(loadTons))} tons` },
                  { label: "Simple Payback",       val: result.paybackYrs < 50 ? `${result.paybackYrs.toFixed(1)} yrs` : "N/A", sub: "cap cost ÷ annual savings" },
                ].map(c => (
                  <div key={c.label}>
                    <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-0.5">{c.label}</p>
                    <p className="text-lg font-bold text-primary font-display">{c.val}</p>
                    <p className="text-[13px] text-muted-foreground">{c.sub}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* West Texas note if applicable */}
            {climateId === "abilene-tx" && (
              <div className="flex gap-2.5 p-3 rounded-xl border border-primary/20 bg-primary/5">
                <Sun className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
                <p className="text-[13px] text-muted-foreground leading-relaxed">
                  <strong className="text-foreground">Abilene/West Texas context:</strong> The 2B climate zone offers significant waterside economizer potential — 
                  roughly {fmt(result.freeCoolHrs)} hours per year where the cooling tower alone can serve the load without 
                  running chillers. Combined with on-site BESS and the region's strong wind resource, the Crusoe-scale 
                  campus has above-average free cooling opportunity compared to most US data center markets.
                </p>
              </div>
            )}

            {/* Connected tools */}
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-2">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Complete the Cooling Study</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { label: "Chilled Water System",  desc: "Size the CHW distribution loop from IT load",      href: `${BASE}chilled-water-system` },
                  { label: "Cooling Tower Sizing",   desc: "Size the heat rejection plant and water balance",   href: `${BASE}cooling-tower-sizing?tons=${loadTons}` },
                  { label: "PUE Calculator",         desc: "Benchmark power usage effectiveness post-design",   href: `${BASE}pue-calculator` },
                  { label: "Grid Feasibility Suite", desc: "Confirm utility capacity for the full campus",       href: `${BASE}dc-grid-feasibility` },
                ].map(t => (
                  <a key={t.label} href={t.href}
                    className="flex items-center justify-between px-3 py-2.5 rounded-lg border border-border bg-card hover:border-primary/40 hover:bg-primary/5 transition-colors group">
                    <div>
                      <p className="text-xs font-semibold text-foreground">{t.label}</p>
                      <p className="text-[13px] text-muted-foreground">{t.desc}</p>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary flex-shrink-0" />
                  </a>
                ))}
              </div>
            </div>

            <div className="flex gap-2.5 p-3 rounded-xl border border-border bg-muted/30">
              <Info className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0 mt-0.5" />
              <p className="text-[13px] text-muted-foreground leading-relaxed">
                Climate bin hours are approximate ASHRAE 169-2021 representative values.
                Waterside threshold = CWS supply − 5 °F approach. Economizer pump/fan energy estimated at 5% of full chiller power.
                CO₂ factor: 0.386 kg/kWh (US EPA eGRID national average).
                References: <span className="font-mono">ASHRAE 90.4-2022 §6.4</span>, <span className="font-mono">ASHRAE 169-2021</span>, <span className="font-mono">DOE/EIA-0035</span>.
              </p>
            </div>

            <SaveToProject
              tool="economizer-analysis"
              toolLabel="Economizer / Free Cooling Analysis"
              inputs={inputs}
              outputs={outputs}
              resultSummary={`${ecoType} economizer · ${fmt(result.freeCoolHrs)} free-cool hrs/yr · $${fmt(result.annualSavings)}/yr savings · ${result.paybackYrs < 50 ? result.paybackYrs.toFixed(1) + " yr payback" : "N/A payback"}`}
            />
          </div>
        )}
      </div>
    </>
  );
}
