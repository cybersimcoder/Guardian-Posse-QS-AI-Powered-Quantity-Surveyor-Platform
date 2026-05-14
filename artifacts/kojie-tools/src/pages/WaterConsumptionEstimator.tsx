import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Droplets, AlertTriangle, Info, ChevronRight } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}water-consumption-estimator`;

/* ─── Texas aquifer / water source data ─────────────────────────────────── */
const TX_SOURCES = {
  edwards_trinity: {
    label: "Edwards-Trinity Plateau Aquifer (Taylor County)",
    typicalYieldGpm: 500, depletionRisk: "Moderate",
    notes: "Primary groundwater source for Abilene area. Taylor County GCD regulates. Permits required for > 25,000 gpd (17 GPM).",
    permitThresholdGpd: 25000,
  },
  colorado_river: {
    label: "Colorado River Municipal Water Authority (CRMWA)",
    typicalYieldGpm: null, depletionRisk: "Low (managed)",
    notes: "Surface water authority serving Abilene. Large industrial withdrawals require TCEQ water rights and CRMWA contract. Lead time: 12–24 months.",
    permitThresholdGpd: 0,
  },
  city_abilene: {
    label: "City of Abilene Municipal Supply",
    typicalYieldGpm: null, depletionRisk: "Low (managed)",
    notes: "Served by Lake Fort Phantom Hill + CRMWA. Industrial accounts > 1 MGD require special contract. Typical industrial rate: $2.50–4.00/kgal.",
    permitThresholdGpd: 0,
  },
  custom: {
    label: "Custom / Other Source",
    typicalYieldGpm: null, depletionRisk: "Unknown",
    notes: "Enter your own permit threshold and water cost.",
    permitThresholdGpd: 0,
  },
};
type SourceKey = keyof typeof TX_SOURCES;

interface Results {
  makeupGpm:       number;
  makeupGpd:       number;
  makeupMgd:       number;
  makeupAcFtYr:    number;
  blowdownGpm:     number;
  blowdownGpd:     number;
  annualWaterCost: number;
  co2MakeupTons:   number;  // CO2 embedded in water treatment/pumping
  exceedsThreshold: boolean;
  tceqFlag:        boolean;  // > 1 MGD triggers TCEQ large-user notice
  waterCostPerMwh: number;
  waterM3PerMwh:   number;
}

function calcWater(
  makeupGpm: number, blowdownGpm: number, itMw: number,
  waterRate: number, sourceKey: SourceKey
): Results {
  const src = TX_SOURCES[sourceKey];
  const makeupGpd   = makeupGpm * 60 * 24;
  const makeupMgd   = makeupGpd / 1_000_000;
  const makeupAcFtYr= makeupGpd * 365 / 325851;   // 1 acre-foot = 325,851 gallons
  const blowdownGpd = blowdownGpm * 60 * 24;

  const annualGal      = makeupGpd * 365;
  const annualKgal     = annualGal / 1000;
  const annualWaterCost= annualKgal * waterRate;

  // Embedded CO2: ~0.5 kg CO2 per m³ treated municipal water (pumping + treatment)
  const annualM3       = annualGal * 0.003785;    // gal → m³
  const co2MakeupTons  = annualM3 * 0.5 / 1000;  // kg → metric tons

  const exceedsThreshold = src.permitThresholdGpd > 0 && makeupGpd > src.permitThresholdGpd;
  const tceqFlag = makeupMgd >= 1.0; // TCEQ Large Water User registration threshold

  // Water consumption per MWh
  const annualMwh    = itMw * 8760;
  const waterCostPerMwh = annualMwh > 0 ? annualWaterCost / annualMwh : 0;
  const waterM3PerMwh   = annualMwh > 0 ? annualM3 / annualMwh : 0;   // WUE metric

  return { makeupGpm, makeupGpd, makeupMgd, makeupAcFtYr, blowdownGpm, blowdownGpd,
           annualWaterCost, co2MakeupTons, exceedsThreshold, tceqFlag, waterCostPerMwh, waterM3PerMwh };
}

export default function WaterConsumptionEstimator() {
  const [makeupGpm,   setMakeupGpm]   = useState("");
  const [blowdownGpm, setBlowdownGpm] = useState("");
  const [itMw,        setItMw]        = useState("");
  const [sourceKey,   setSourceKey]   = useState<SourceKey>("edwards_trinity");
  const [waterRate,   setWaterRate]   = useState("3.00");
  const [result,      setResult]      = useState<Results | null>(null);
  const [error,       setError]       = useState("");

  function calculate() {
    setError(""); setResult(null);
    const mu = parseFloat(makeupGpm);
    const bd = parseFloat(blowdownGpm) || 0;
    const it = parseFloat(itMw) || 1;
    const wr = parseFloat(waterRate) || 3.00;

    if (isNaN(mu) || mu <= 0)  { setError("Enter a valid makeup water flow (GPM) from the Cooling Tower Sizing Calculator."); return; }
    if (wr <= 0)               { setError("Enter a valid water rate ($/kgal)."); return; }

    setResult(calcWater(mu, bd, it, wr, sourceKey));
  }

  const src = TX_SOURCES[sourceKey];

  const inputs = {
    "Makeup Water (GPM)":       makeupGpm,
    "Blowdown (GPM)":           blowdownGpm || "0",
    "IT Load (MW)":             itMw || "—",
    "Water Source":             src.label,
    "Water Rate ($/kgal)":      waterRate,
  };
  const outputs = result ? {
    "Makeup Flow (GPM)":         result.makeupGpm.toFixed(1),
    "Makeup Flow (MGD)":         result.makeupMgd.toFixed(3),
    "Annual Consumption (AF/yr)":result.makeupAcFtYr.toFixed(1),
    "Annual Water Cost ($)":     result.annualWaterCost.toFixed(0),
    "Water Cost per MWh ($/MWh)":result.waterCostPerMwh.toFixed(2),
    "WUE (L/kWh)":              (result.waterM3PerMwh * 1000).toFixed(3),
    "TCEQ Large-User Flag":      result.tceqFlag ? "YES — registration required" : "No",
    "Embedded CO₂ (MT/yr)":     result.co2MakeupTons.toFixed(1),
  } : {};

  const fmt = (n: number, dec = 0) => n.toLocaleString(undefined, { maximumFractionDigits: dec, minimumFractionDigits: dec });

  return (
    <>
      <SiteMeta
        title="Water Consumption & Texas Water Rights Estimator | Kojie Tools"
        description="Convert cooling tower makeup water to daily GPD, MGD, and acre-feet per year for Texas water rights permitting. TCEQ large-user thresholds, Edwards-Trinity aquifer, CRMWA. WUE metric and annual water cost."
        canonical={canonical}
        keywords="water consumption estimator, Texas water rights, TCEQ, acre-feet, cooling tower water use, MGD, water usage effectiveness, WUE, Edwards-Trinity aquifer, CRMWA, Abilene TX"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-widest">
            <Droplets className="w-3.5 h-3.5 text-primary" />
            Data Center · Water & Permitting
          </div>
          <h1 className="text-2xl font-bold font-display">Water Consumption & Texas Water Rights Estimator</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Convert cooling tower makeup water flow to GPD, MGD, and acre-feet per year for Texas water
            rights permitting. Flags TCEQ large-user thresholds, Taylor County groundwater permit requirements,
            and CRMWA contract triggers. Calculates annual water cost and WUE metric for hyperscale data centers.
          </p>
        </div>

        {/* Inputs from cooling tower */}
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 flex items-start gap-2">
          <Info className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
          <p className="text-[13px] text-muted-foreground">
            Use the <a href={`${BASE}cooling-tower-sizing`} className="text-primary hover:underline">Cooling Tower Sizing Calculator</a> to obtain
            makeup water (GPM) and blowdown (GPM) values, then paste them here.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">1 · Water Flows</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Total Makeup Water (GPM) <span className="text-red-400">*</span></label>
              <input type="number" value={makeupGpm} onChange={e => setMakeupGpm(e.target.value)}
                placeholder="e.g. 2800"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Evaporation + blowdown + drift from cooling tower</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Blowdown Flow (GPM)</label>
              <input type="number" value={blowdownGpm} onChange={e => setBlowdownGpm(e.target.value)}
                placeholder="0"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">From cooling tower water balance (informational)</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">IT Load (MW)</label>
              <input type="number" value={itMw} onChange={e => setItMw(e.target.value)}
                placeholder="336"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">For WUE calculation (L/kWh)</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Water Rate ($/kgal)</label>
              <input type="number" value={waterRate} onChange={e => setWaterRate(e.target.value)}
                placeholder="3.00" step="0.25"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Abilene industrial water: $2.50–4.00/kgal (2024)</p>
            </div>
          </div>
        </div>

        {/* Water source */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">2 · Texas Water Source</h2>
          <div className="space-y-2">
            {(Object.entries(TX_SOURCES) as [SourceKey, typeof src][]).map(([k, v]) => (
              <button key={k} onClick={() => setSourceKey(k)}
                className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors ${sourceKey === k ? "border-primary/50 bg-primary/8" : "border-border bg-card/50 hover:border-primary/20"}`}>
                <p className={`text-xs font-bold ${sourceKey === k ? "text-primary" : "text-foreground"}`}>{v.label}</p>
                <p className="text-[13px] text-muted-foreground mt-0.5 leading-snug">{v.notes}</p>
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl border border-red-500/30 bg-red-500/5 text-red-400 text-sm">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />{error}
          </div>
        )}

        <button onClick={calculate}
          className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-primary text-background font-bold text-sm hover:bg-primary/90 transition-colors">
          <Droplets className="w-4 h-4" />
          Calculate Water Consumption & Rights
        </button>

        {result && (
          <div className="space-y-5">
            {/* TCEQ alert if triggered */}
            {(result.tceqFlag || result.exceedsThreshold) && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 space-y-1">
                <p className="text-xs font-bold text-red-400 uppercase tracking-widest">Permitting Alert</p>
                {result.tceqFlag && <p className="text-xs text-red-400">≥ 1 MGD: TCEQ Large Water User registration required (31 TAC §297.11). Contact TCEQ Water Rights Division.</p>}
                {result.exceedsThreshold && <p className="text-xs text-red-400">{TX_SOURCES[sourceKey].label}: Groundwater Conservation District permit required. Contact Taylor County GCD.</p>}
              </div>
            )}

            {/* Key metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Makeup Flow",        val: `${result.makeupGpm.toFixed(0)} GPM`,    sub: `${result.makeupMgd.toFixed(3)} MGD` },
                { label: "Annual Consumption", val: `${result.makeupAcFtYr.toFixed(0)} AF/yr`, sub: "Acre-feet per year" },
                { label: "Annual Water Cost",  val: `$${result.annualWaterCost >= 1e6 ? (result.annualWaterCost/1e6).toFixed(1)+"M" : fmt(result.annualWaterCost)}`, sub: `At $${waterRate}/kgal` },
                { label: "WUE",                val: `${(result.waterM3PerMwh * 1000).toFixed(3)} L/kWh`, sub: "Water usage effectiveness" },
              ].map(c => (
                <div key={c.label} className="rounded-xl border border-border bg-card/60 p-3 text-center">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-1">{c.label}</p>
                  <p className="text-xl font-bold text-primary font-display">{c.val}</p>
                  <p className="text-[13px] text-muted-foreground">{c.sub}</p>
                </div>
              ))}
            </div>

            {/* Permitting summary */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Water Volume Conversions</h3>
              <div className="space-y-1.5">
                {[
                  { l: "Makeup flow",              v: `${result.makeupGpm.toFixed(1)} GPM` },
                  { l: "Daily makeup",             v: `${fmt(result.makeupGpd)} GPD = ${result.makeupMgd.toFixed(3)} MGD` },
                  { l: "Annual consumption",       v: `${fmt(result.makeupAcFtYr, 1)} acre-feet/year (AF/yr)` },
                  { l: "Annual volume (gallons)",  v: `${fmt(result.makeupGpd * 365)} gal/yr` },
                  { l: "Blowdown to drain",        v: `${result.blowdownGpm.toFixed(1)} GPM = ${fmt(result.blowdownGpd)} GPD` },
                  { l: "TCEQ 1 MGD threshold",     v: result.tceqFlag ? "⚠ EXCEEDED — Large Water User registration" : "✓ Below threshold" },
                ].map(r => (
                  <div key={r.l} className="flex items-center justify-between py-1 border-b border-border/40 last:border-0">
                    <span className="text-xs text-muted-foreground">{r.l}</span>
                    <span className="text-xs font-mono text-foreground">{r.v}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* WUE context */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">WUE Benchmarking</h3>
              <p className="text-[13px] text-muted-foreground mb-2">Industry WUE targets (L/kWh IT load):</p>
              <div className="space-y-1">
                {[
                  { tier: "Best-in-class (Google/Microsoft 2023)", wue: 0.25, compare: result.waterM3PerMwh * 1000 },
                  { tier: "Hyperscale industry average 2023",       wue: 0.49 },
                  { tier: "ASHRAE 90.4 baseline (water-cooled)",     wue: 1.00 },
                  { tier: "This facility",                           wue: result.waterM3PerMwh * 1000, highlight: true },
                ].map(b => (
                  <div key={b.tier} className="flex items-center justify-between py-1 border-b border-border/40 last:border-0">
                    <span className={`text-xs ${b.highlight ? "font-bold text-foreground" : "text-muted-foreground"}`}>{b.tier}</span>
                    <span className={`text-xs font-mono ${b.highlight ? "text-primary font-bold" : "text-foreground"}`}>{b.wue.toFixed(3)} L/kWh</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Connected tools */}
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-2">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Related Tools</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { label: "Cooling Tower Sizing",    desc: "Get GPM and MGD values from tower water balance",   href: `${BASE}cooling-tower-sizing` },
                  { label: "Economizer / Free Cooling",desc: "Reduce water use with free cooling hours/yr",       href: `${BASE}economizer-analysis` },
                  { label: "Chilled Water System",    desc: "Primary loop design — impacts cooling tower flow",   href: `${BASE}chilled-water-system` },
                  { label: "PUE Calculator",          desc: "Lower PUE → lower cooling load → lower water use",  href: `${BASE}pue-calculator` },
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
                1 acre-foot = 325,851 US gallons = 1,233.5 m³. WUE = annual water consumption (L) ÷ annual IT energy (kWh).
                Embedded CO₂ estimated at 0.5 kg CO₂/m³ for treated municipal supply (EPRI 2013).
                TCEQ threshold: Texas Water Code §11.024 — users diverting ≥ 10,000 AF/yr require individual permit; ≥ 1 MGD requires large-user declaration.
                Taylor County GCD regulates groundwater — contact at (325) 691-0333.
                References: <span className="font-mono">TCEQ Water Rights Division (31 TAC §297)</span>,
                <span className="font-mono"> Texas Water Code Chapter 11</span>,
                <span className="font-mono"> Green Grid WUE Metric v1.1 (2011)</span>.
              </p>
            </div>

            <SaveToProject tool="water-consumption-estimator" toolLabel="Water Consumption & Texas Water Rights Estimator"
              inputs={inputs} outputs={outputs}
              resultSummary={`${result.makeupMgd.toFixed(3)} MGD · ${result.makeupAcFtYr.toFixed(0)} AF/yr · WUE ${(result.waterM3PerMwh*1000).toFixed(3)} L/kWh · $${result.annualWaterCost >= 1e6 ? (result.annualWaterCost/1e6).toFixed(1)+"M" : fmt(result.annualWaterCost)}/yr`} />
          </div>
        )}
      </div>
    </>
  );
}
