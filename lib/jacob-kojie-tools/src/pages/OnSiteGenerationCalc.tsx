import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Zap, AlertTriangle, Info, ChevronRight, Flame } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}on-site-generation`;

/* ─── Generator / Plant types ────────────────────────────────────────────── */
const GEN_TYPES = {
  gt_simple: {
    label: "Simple Cycle Gas Turbine",
    heatRate: 10500, // BTU/kWh (HHV)
    efficiency: 0.325, plantFactor: 0.95,
    capexPerKw: 900, omPerKwh: 0.006, co2LbPerMmbtu: 117,
    desc: "Fast start (< 10 min). Ideal for peaking and backup. Lower efficiency than combined cycle. GE LM6000 / SGT-800 class.",
  },
  gt_combined: {
    label: "Combined Cycle Gas Turbine (CCGT)",
    heatRate: 6500, efficiency: 0.524, plantFactor: 0.92,
    capexPerKw: 1400, omPerKwh: 0.004, co2LbPerMmbtu: 117,
    desc: "Highest efficiency for natural gas. Gas turbine + heat recovery steam generator + steam turbine. 45–60 min startup. Best for baseload.",
  },
  diesel: {
    label: "Diesel Reciprocating Engine",
    heatRate: 9200, efficiency: 0.370, plantFactor: 0.90,
    capexPerKw: 600, omPerKwh: 0.015, co2LbPerMmbtu: 161,
    desc: "Fast start, high reliability. No pipeline required. Fuel logistics intensive at 100 MW+. NFPA 110 compliant for data centers.",
  },
  ng_recip: {
    label: "Natural Gas Reciprocating Engine",
    heatRate: 9800, efficiency: 0.348, plantFactor: 0.90,
    capexPerKw: 700, omPerKwh: 0.010, co2LbPerMmbtu: 117,
    desc: "Lower NOx than diesel. Modular — easy to add capacity. Slower startup than diesel. CAT G3600 / Wartsila 31 class.",
  },
  micro: {
    label: "Microgrid + Solar + BESS",
    heatRate: 0, efficiency: 1.0, plantFactor: 0.30, // capacity factor for solar
    capexPerKw: 2200, omPerKwh: 0.008, co2LbPerMmbtu: 0,
    desc: "Zero direct emissions. West Texas: 1,800+ kWh/kW-yr solar resource. Combined with BESS for dispatchability. Cannot fully replace firm power alone.",
  },
};

type GenKey = keyof typeof GEN_TYPES;

/* ─── Fuel properties ────────────────────────────────────────────────────── */
const FUELS = {
  natgas:  { label: "Natural Gas",  btuPerUnit: 1020000, unit: "MSCF", lbCo2PerMmbtu: 117, pricePerUnit: 3.50 },
  lng:     { label: "LNG",          btuPerUnit: 3350000, unit: "MMBtu", lbCo2PerMmbtu: 117, pricePerUnit: 4.20 },
  diesel:  { label: "Diesel #2",    btuPerUnit: 138000,  unit: "gallon", lbCo2PerMmbtu: 161, pricePerUnit: 3.80 },
};
type FuelKey = keyof typeof FUELS;

interface Results {
  genMw:             number;
  unitsRequired:     number;
  unitSizeMw:        number;
  heatInputMmbtuHr:  number;
  fuelConsumption:   number;
  fuelUnit:          string;
  annualFuelCost:    number;
  annualFuelMmbtu:   number;
  co2TonsPerYear:    number;
  capexM:            number;
  annualOmM:         number;
  lcoe:              number;
  plantCapacityMw:   number;
}

const UNIT_SIZES = [1, 5, 10, 20, 25, 50, 75, 100, 150, 200, 250, 300];

function calcGen(
  loadMw: number, genKey: GenKey, fuelKey: FuelKey,
  customHeatRate: number, fuelPrice: number, capacityFactor: number
): Results {
  const gen  = GEN_TYPES[genKey];
  const fuel = FUELS[fuelKey];
  const hr   = customHeatRate || gen.heatRate;

  // N+1 unit sizing
  const unitSizeMw    = UNIT_SIZES.find(s => s * 3 >= loadMw && s >= 1) ?? 300; // try to use 3-4 units
  const unitsRequired = Math.ceil(loadMw / unitSizeMw) + 1; // N+1
  const plantCapacityMw = unitsRequired * unitSizeMw;

  // Heat input
  const heatInputMmbtuHr = loadMw * 1000 * hr / 1_000_000; // MMBTU/hr at full load

  // Fuel consumption (per hour at full load)
  // fuel.btuPerUnit in BTU per unit
  const fuelPerHr = (heatInputMmbtuHr * 1_000_000) / fuel.btuPerUnit;

  // Annual consumption (at given capacity factor)
  const annualHours     = 8760 * capacityFactor;
  const annualFuel      = fuelPerHr * annualHours;
  const annualFuelMmbtu = heatInputMmbtuHr * annualHours;
  const annualFuelCost  = annualFuel * fuelPrice;

  // CO2 emissions (metric tons/yr)
  const co2LbPerYear  = annualFuelMmbtu * fuel.lbCo2PerMmbtu;
  const co2TonsPerYear = co2LbPerYear * 0.000453592; // lb → metric tons

  // CapEx
  const capexM      = (gen.capexPerKw * loadMw * 1000) / 1_000_000;

  // Annual O&M
  const annualKwh  = loadMw * 1000 * annualHours;
  const annualOmM  = (gen.omPerKwh * annualKwh) / 1_000_000;

  // LCOE (simple, 20-year, 8% discount — approximate)
  const annualCapexRecovery = (capexM * 1_000_000) * 0.08 / (1 - Math.pow(1.08, -20));
  const lcoe = (annualCapexRecovery + annualOmM * 1_000_000 + annualFuelCost) / annualKwh; // $/kWh

  return {
    genMw: loadMw, unitsRequired, unitSizeMw, heatInputMmbtuHr, fuelConsumption: fuelPerHr,
    fuelUnit: fuel.unit, annualFuelCost, annualFuelMmbtu,
    co2TonsPerYear, capexM, annualOmM, lcoe, plantCapacityMw,
  };
}

export default function OnSiteGenerationCalc() {
  const [loadMw,      setLoadMw]    = useState("");
  const [genKey,      setGenKey]    = useState<GenKey>("gt_combined");
  const [fuelKey,     setFuelKey]   = useState<FuelKey>("natgas");
  const [customHr,    setCustomHr]  = useState("");
  const [fuelPrice,   setFuelPrice] = useState("");
  const [capFactor,   setCapFactor] = useState("85");
  const [result,      setResult]    = useState<Results | null>(null);
  const [error,       setError]     = useState("");

  const gen  = GEN_TYPES[genKey];
  const fuel = FUELS[fuelKey];

  function calculate() {
    setError(""); setResult(null);
    const lm  = parseFloat(loadMw);
    const hr  = parseFloat(customHr) || 0;
    const fp  = parseFloat(fuelPrice) || fuel.pricePerUnit;
    const cf  = parseFloat(capFactor) / 100;

    if (isNaN(lm) || lm <= 0)  { setError("Enter a valid generation load (MW)."); return; }
    if (cf <= 0 || cf > 1)     { setError("Capacity factor must be 1–100%."); return; }
    if (hr > 0 && hr < 3000)   { setError("Heat rate must be > 3,000 BTU/kWh."); return; }

    setResult(calcGen(lm, genKey, fuelKey, hr, fp, cf));
  }

  const inputs = {
    "Generation Required (MW)":   loadMw,
    "Plant Type":                  gen.label,
    "Fuel":                        fuel.label,
    "Capacity Factor (%)":         capFactor,
    "Custom Heat Rate (BTU/kWh)":  customHr || String(gen.heatRate),
    "Fuel Price ($/unit)":         fuelPrice || String(fuel.pricePerUnit),
  };
  const outputs = result ? {
    "Plant Capacity (MW)":         result.plantCapacityMw.toFixed(0),
    "Generator Units (N+1)":       result.unitsRequired,
    "Unit Size (MW each)":         result.unitSizeMw,
    "Heat Input (MMBTU/hr)":       result.heatInputMmbtuHr.toFixed(1),
    "Fuel Flow (per hour)":        `${result.fuelConsumption.toFixed(1)} ${result.fuelUnit}/hr`,
    "Annual Fuel (MMBTU)":         result.annualFuelMmbtu.toFixed(0),
    "Annual Fuel Cost ($M)":       result.annualFuelCost.toFixed(1),
    "CO₂ Emissions (MT/yr)":       result.co2TonsPerYear.toFixed(0),
    "CapEx Estimate ($M)":         result.capexM.toFixed(0),
    "Annual O&M ($M)":             result.annualOmM.toFixed(2),
    "Approx. LCOE ($/kWh)":        result.lcoe.toFixed(4),
  } : {};

  const fmt = (n: number, dec = 0) => n.toLocaleString(undefined, { maximumFractionDigits: dec, minimumFractionDigits: dec });

  return (
    <>
      <SiteMeta
        title="On-Site Power Generation Sizing — Gas Turbine, Combined Cycle & BESS | Kojie Tools"
        description="Size self-contained on-site power generation for hyperscale data centers. Simple cycle, combined cycle gas turbine, diesel, NG reciprocating, and microgrid. Fuel consumption, annual cost, CO₂, CapEx, and LCOE."
        canonical={canonical}
        keywords="on-site generation, gas turbine sizing, combined cycle, diesel generator, data center power, fuel consumption, MMBTU, LCOE, self-contained power"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-widest">
            <Flame className="w-3.5 h-3.5 text-primary" />
            Data Center · Power Infrastructure
          </div>
          <h1 className="text-2xl font-bold font-display">On-Site Power Generation Sizing</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Size self-contained on-site power generation for hyperscale data center campuses.
            Covers simple cycle gas turbines, combined cycle (CCGT), diesel and natural gas reciprocating
            engines, and microgrid + solar + BESS configurations. Outputs heat input, fuel consumption,
            annual fuel cost, CO₂ emissions, CapEx estimate, and approximate LCOE.
          </p>
        </div>

        {/* Load */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">1 · Generation Requirement</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Required Generation (MW) <span className="text-red-400">*</span></label>
              <input type="number" value={loadMw} onChange={e => setLoadMw(e.target.value)}
                placeholder="336" step="1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Full facility demand — IT + cooling + BOP</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Annual Capacity Factor (%)</label>
              <input type="number" value={capFactor} onChange={e => setCapFactor(e.target.value)}
                placeholder="85" step="5" min="1" max="100"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Data centers: 85–95% for baseload generation</p>
            </div>
          </div>
        </div>

        {/* Plant type */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">2 · Generation Technology</h2>
          <div className="space-y-2">
            {(Object.entries(GEN_TYPES) as [GenKey, typeof gen][]).map(([k, v]) => (
              <button key={k} onClick={() => setGenKey(k)}
                className={`w-full text-left px-3 py-3 rounded-xl border transition-colors ${genKey === k ? "border-primary/50 bg-primary/8" : "border-border bg-card/50 hover:border-primary/20"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1">
                    <p className={`text-xs font-bold ${genKey === k ? "text-primary" : "text-foreground"}`}>{v.label}</p>
                    <p className="text-[13px] text-muted-foreground mt-0.5 leading-snug">{v.desc}</p>
                  </div>
                  <div className="flex-shrink-0 text-right space-y-0.5">
                    {v.heatRate > 0 && <p className="text-[13px] font-mono text-muted-foreground">{v.heatRate.toLocaleString()} BTU/kWh</p>}
                    <p className="text-[13px] font-mono text-muted-foreground">{(v.efficiency * 100).toFixed(1)}% efficiency</p>
                    <p className="text-[13px] font-mono text-muted-foreground">~${v.capexPerKw}/kW</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Fuel */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">3 · Fuel & Economics</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Fuel Type</label>
              <select value={fuelKey} onChange={e => setFuelKey(e.target.value as FuelKey)}
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50">
                {Object.entries(FUELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Fuel Price ($ / {fuel.unit})</label>
              <input type="number" value={fuelPrice} onChange={e => setFuelPrice(e.target.value)}
                placeholder={String(fuel.pricePerUnit)} step="0.10"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Leave blank for EIA 2024 reference price</p>
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-muted-foreground mb-1">Custom Heat Rate (BTU/kWh) <span className="text-[13px] text-muted-foreground">— leave blank for technology default</span></label>
              <input type="number" value={customHr} onChange={e => setCustomHr(e.target.value)}
                placeholder={`Default: ${gen.heatRate.toLocaleString()} BTU/kWh`} step="100"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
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
          <Zap className="w-4 h-4" />
          Size Generation Plant
        </button>

        {result && (
          <div className="space-y-5">
            {/* Key metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Plant Capacity",   val: `${result.plantCapacityMw} MW`, sub: `${result.unitsRequired} units × ${result.unitSizeMw} MW (N+1)` },
                { label: "Heat Input",       val: `${result.heatInputMmbtuHr.toFixed(0)} MMBTU/hr`, sub: "At full load" },
                { label: "Annual Fuel Cost", val: `$${result.annualFuelCost >= 1e6 ? (result.annualFuelCost/1e6).toFixed(1)+"M" : fmt(result.annualFuelCost)}`, sub: `${fmt(result.annualFuelMmbtu)} MMBTU/yr` },
                { label: "CO₂ Emissions",    val: `${fmt(result.co2TonsPerYear)} MT/yr`, sub: "Metric tons CO₂" },
              ].map(c => (
                <div key={c.label} className="rounded-xl border border-border bg-card/60 p-3 text-center">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-1">{c.label}</p>
                  <p className="text-lg font-bold text-primary font-display">{c.val}</p>
                  <p className="text-[13px] text-muted-foreground">{c.sub}</p>
                </div>
              ))}
            </div>

            {/* Financial */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Economics</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: "CapEx (est.)",     val: `$${result.capexM.toFixed(0)}M`,   sub: `~$${gen.capexPerKw}/kW installed` },
                  { label: "Annual O&M",       val: `$${result.annualOmM.toFixed(1)}M`, sub: `$${(gen.omPerKwh * 100).toFixed(1)}¢/kWh` },
                  { label: "Fuel / hr",        val: `${result.fuelConsumption.toFixed(1)} ${result.fuelUnit}`, sub: "At full load" },
                  { label: "Approx. LCOE",     val: `$${(result.lcoe * 100).toFixed(2)}¢/kWh`, sub: "20-yr, 8% discount rate" },
                ].map(c => (
                  <div key={c.label}>
                    <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-0.5">{c.label}</p>
                    <p className="text-lg font-bold text-foreground font-display">{c.val}</p>
                    <p className="text-[13px] text-muted-foreground">{c.sub}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* West TX context */}
            <div className="flex gap-2.5 p-3 rounded-xl border border-primary/20 bg-primary/5">
              <Flame className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
              <p className="text-[13px] text-muted-foreground leading-relaxed">
                <strong className="text-foreground">West Texas context:</strong> Abilene area has Atmos Energy and CoServ gas infrastructure.
                For a {result.genMw} MW plant, gas supply would require a dedicated {result.heatInputMmbtuHr > 200 ? "large" : "medium"}-diameter pipeline tap ({result.heatInputMmbtuHr.toFixed(0)} MMBTU/hr peak).
                {genKey === "gt_combined" && " CCGT is the preferred choice for baseload data center self-supply — highest efficiency, lowest $/MWh at scale, proven at 200–500 MW."}
                {genKey === "micro" && " West Texas (Taylor County) averages 5.8–6.2 sun-hours/day — among the best solar resources in the US. BESS + solar cannot meet firm 24/7 load alone; pair with gas backup."}
              </p>
            </div>

            {/* Connected tools */}
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-2">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Complete Your Power Study</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { label: "BESS Sizing",           desc: "Size battery storage to pair with on-site generation",      href: `${BASE}bess-sizing?kw=${(parseFloat(loadMw)*1000).toFixed(0)}` },
                  { label: "Grid Feasibility Suite", desc: "Verify grid interconnection if self-supply is partial",     href: `${BASE}dc-grid-feasibility` },
                  { label: "Generator Sizing",       desc: "Diesel/gas generator kVA + fuel runtime for building UPS",  href: `${BASE}generator-sizing-calculator` },
                  { label: "Water Consumption",      desc: "Estimate cooling water rights for TX permitting",           href: `${BASE}water-consumption-estimator` },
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
                Heat rates: CCGT 6,300–6,700 BTU/kWh (modern F/H-class), Simple cycle 9,500–11,000 BTU/kWh, Diesel 8,800–9,500 BTU/kWh, NG recip 8,500–10,000 BTU/kWh.
                CapEx excludes site development, gas interconnection, substation, and cooling systems.
                CO₂ emissions use EPA AP-42 combustion factors (natural gas: 117 lb CO₂/MMBTU; diesel: 161 lb CO₂/MMBTU).
                LCOE is approximate — does not include gas pipeline, transmission, or site-specific permitting costs.
                References: <span className="font-mono">EIA Annual Energy Outlook 2024</span>,
                <span className="font-mono"> NREL Annual Technology Baseline 2024</span>,
                <span className="font-mono"> EPA AP-42 Stationary Combustion Ch. 1.4</span>.
              </p>
            </div>

            <SaveToProject tool="on-site-generation" toolLabel="On-Site Power Generation Sizing"
              inputs={inputs} outputs={outputs}
              resultSummary={`${result.plantCapacityMw} MW plant · ${result.unitsRequired}× ${result.unitSizeMw} MW (N+1) · $${result.capexM.toFixed(0)}M CapEx · ${fmt(result.co2TonsPerYear)} MT CO₂/yr`} />
          </div>
        )}
      </div>
    </>
  );
}
