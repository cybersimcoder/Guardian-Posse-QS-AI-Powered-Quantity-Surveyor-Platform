import { useState, useEffect } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Wind, AlertTriangle, Info, ChevronRight, Droplets } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}cooling-tower-sizing`;

/* ─── Tower cell capacities (tons, for reference sizes) ─────────────────── */
const CELL_SIZES = [500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 8000, 10000];
function cellsNeeded(towerTons: number, cellSize: number, redundancy: boolean) {
  const n = Math.ceil(towerTons / cellSize);
  return redundancy ? n + 1 : n;
}

/* ─── Results ────────────────────────────────────────────────────────────── */
interface Results {
  heatRejectionTons:    number;
  heatRejectionMW:      number;
  condenserGpm:         number;
  evaporationGpm:       number;
  blowdownGpm:          number;
  driftGpm:             number;
  makeupGpm:            number;
  makeupMgd:            number;
  cellOptions:          { size: number; cells: number; cellsR: number }[];
  approachF:            number;
  rangeF:               number;
  cwsSupplyF:           number;
  cwsReturnF:           number;
  basinVolGal:          number;
  fanHpEst:             number;
}

function calcTower(
  heatRejKw: number,
  wetBulbF: number,
  cwsSupplyF: number,
  rangeF: number,
  coc: number,
  driftPct: number
): Results {
  // 1 cooling tower ton = 15,000 BTU/hr of heat rejection
  const heatRejBtu    = heatRejKw * 3412.14;
  const heatRejTons   = heatRejBtu / 15000;
  const heatRejMW     = heatRejKw / 1000;
  const cwsReturnF    = cwsSupplyF + rangeF;
  const approachF     = cwsSupplyF - wetBulbF;

  // Condenser water flow (GPM): Q = BTU/hr / (500 × ΔT)
  const condenserGpm  = heatRejBtu / (500 * rangeF);

  // Makeup water components
  const evaporationGpm = 0.00085 * rangeF * condenserGpm; // 0.85% per 10°F range
  const blowdownGpm    = evaporationGpm / (coc - 1);
  const driftGpm       = (driftPct / 100) * condenserGpm;
  const makeupGpm      = evaporationGpm + blowdownGpm + driftGpm;
  const makeupMgd      = makeupGpm * 60 * 24 / 1_000_000;

  // Cell options
  const cellOptions = CELL_SIZES.map(s => ({
    size:   s,
    cells:  cellsNeeded(heatRejTons, s, false),
    cellsR: cellsNeeded(heatRejTons, s, true),
  }));

  // Basin volume: ~1–2 gallons per GPM of condenser flow (rule of thumb, use 1.5)
  const basinVolGal = condenserGpm * 1.5;

  // Fan HP estimate: ~0.1 HP per tower ton (counterflow induced draft)
  const fanHpEst = heatRejTons * 0.10;

  return {
    heatRejectionTons: heatRejTons, heatRejectionMW: heatRejMW,
    condenserGpm, evaporationGpm, blowdownGpm, driftGpm, makeupGpm, makeupMgd,
    cellOptions, approachF, rangeF, cwsSupplyF, cwsReturnF,
    basinVolGal, fanHpEst,
  };
}

export default function CoolingTowerSizing() {
  const [mode,       setMode]      = useState<"kw"|"tons">("kw");
  const [heatKw,     setHeatKw]    = useState("");
  const [heatTons,   setHeatTons]  = useState("");
  const [wetBulbF,   setWetBulbF]  = useState("72");
  const [cwsSupply,  setCwsSupply] = useState("85");
  const [rangeF,     setRangeF]    = useState("10");
  const [coc,        setCoc]       = useState("5");
  const [driftPct,   setDriftPct]  = useState("0.001");
  const [result,     setResult]    = useState<Results | null>(null);
  const [error,      setError]     = useState("");

  // Pre-fill from URL param ?tons=
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const t = p.get("tons");
    if (t) { setHeatTons(t); setMode("tons"); }
  }, []);

  function calculate() {
    setError(""); setResult(null);
    const wb   = parseFloat(wetBulbF);
    const sup  = parseFloat(cwsSupply);
    const rng  = parseFloat(rangeF);
    const cocV = parseFloat(coc);
    const dri  = parseFloat(driftPct);

    let heatKwVal = 0;
    if (mode === "kw") {
      heatKwVal = parseFloat(heatKw);
      if (isNaN(heatKwVal) || heatKwVal <= 0) { setError("Enter a valid heat rejection load (kW)."); return; }
    } else {
      const t = parseFloat(heatTons);
      if (isNaN(t) || t <= 0) { setError("Enter a valid cooling tower load (tons)."); return; }
      heatKwVal = t * 15000 / 3412.14; // convert tower tons → kW
    }
    if (isNaN(wb) || wb < 40 || wb > 90) { setError("Wet bulb temp must be 40–90 °F."); return; }
    if (isNaN(sup) || sup <= wb)          { setError("CWS supply temp must be above wet bulb temp."); return; }
    if (isNaN(rng) || rng < 5 || rng > 30){ setError("Range must be 5–30 °F."); return; }
    if (cocV < 2 || cocV > 10)            { setError("Cycles of concentration: 2–10."); return; }

    setResult(calcTower(heatKwVal, wb, sup, rng, cocV, dri));
  }

  const inputs = {
    "Heat Rejection Mode": mode === "kw" ? "kW" : "Tower Tons",
    "Heat Rejection": mode === "kw" ? `${heatKw} kW` : `${heatTons} tower tons`,
    "Design Wet Bulb (°F)": wetBulbF,
    "CWS Supply Temp (°F)": cwsSupply,
    "Temperature Range (°F)": rangeF,
    "Cycles of Concentration": coc,
    "Drift Rate (%)": driftPct,
  };
  const outputs = result ? {
    "Tower Tons":               result.heatRejectionTons.toFixed(0),
    "Condenser Flow (GPM)":     result.condenserGpm.toFixed(0),
    "Approach (°F)":            result.approachF.toFixed(1),
    "CWS Return Temp (°F)":     result.cwsReturnF.toFixed(1),
    "Evaporation Loss (GPM)":   result.evaporationGpm.toFixed(1),
    "Blowdown (GPM)":           result.blowdownGpm.toFixed(1),
    "Total Makeup Water (GPM)": result.makeupGpm.toFixed(1),
    "Makeup Water (MGD)":       result.makeupMgd.toFixed(3),
    "Basin Volume (gal)":       result.basinVolGal.toFixed(0),
    "Fan HP Estimate":          result.fanHpEst.toFixed(0),
  } : {};

  const fmt = (n: number, dec = 0) => n.toLocaleString(undefined, { maximumFractionDigits: dec, minimumFractionDigits: dec });

  return (
    <>
      <SiteMeta
        title="Cooling Tower Sizing Calculator — Heat Rejection, Makeup Water & Cell Count | Kojie Tools"
        description="Size cooling towers for hyperscale data centers. Calculate tower tons, condenser GPM, evaporation and makeup water, cell count, and basin volume from heat rejection load and design conditions."
        canonical={canonical}
        keywords="cooling tower sizing, tower tons, condenser water flow, makeup water, evaporation loss, blowdown, data center cooling, heat rejection"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-widest">
            <Wind className="w-3.5 h-3.5 text-primary" />
            Data Center · Liquid Cooling
          </div>
          <h1 className="text-2xl font-bold font-display">Cooling Tower Sizing Calculator</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Size the heat rejection plant for a chilled water system. Calculate tower tons, condenser water flow,
            makeup water consumption, blowdown rate, cell count, and basin volume from your design heat load
            and climate conditions. Built for hyperscale AI campus cooling plants.
          </p>
        </div>

        {/* Section 1 — Heat Load */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">1 · Heat Rejection Load</h2>
          <div className="flex gap-2 mb-1">
            {(["kw","tons"] as const).map(m => (
              <button key={m} onClick={() => setMode(m)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-colors ${mode === m ? "bg-primary text-background" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
                {m === "kw" ? "Enter kW" : "Enter Tower Tons"}
              </button>
            ))}
          </div>
          {mode === "kw" ? (
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Total Heat Rejection (kW) <span className="text-red-400">*</span></label>
              <input type="number" value={heatKw} onChange={e => setHeatKw(e.target.value)}
                placeholder="e.g. 403200 for 336 MW IT at PUE 1.2"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Total facility heat = IT kW × PUE (from CHW System Calculator)</p>
            </div>
          ) : (
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Cooling Tower Tons <span className="text-red-400">*</span></label>
              <input type="number" value={heatTons} onChange={e => setHeatTons(e.target.value)}
                placeholder="e.g. 95000"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">1 cooling tower ton = 15,000 BTU/hr heat rejection</p>
            </div>
          )}
        </div>

        {/* Section 2 — Design Conditions */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">2 · Design Conditions</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Design Wet Bulb Temp (°F) <span className="text-red-400">*</span></label>
              <input type="number" value={wetBulbF} onChange={e => setWetBulbF(e.target.value)}
                placeholder="72" step="1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">ASHRAE 0.4% summer WB · Abilene TX ≈ 72 °F</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">CWS Supply Temp (°F)</label>
              <input type="number" value={cwsSupply} onChange={e => setCwsSupply(e.target.value)}
                placeholder="85" step="1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Condenser supply to chiller · typically 75–85 °F</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Temperature Range (°F)</label>
              <input type="number" value={rangeF} onChange={e => setRangeF(e.target.value)}
                placeholder="10" step="1" min="5" max="30"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Return − supply temp · 10 °F standard</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Cycles of Concentration</label>
              <input type="number" value={coc} onChange={e => setCoc(e.target.value)}
                placeholder="5" step="0.5" min="2" max="10"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">3–6 typical · higher = less blowdown</p>
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-muted-foreground mb-1">Drift Rate (%)</label>
              <select value={driftPct} onChange={e => setDriftPct(e.target.value)}
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50">
                <option value="0.001">0.001% — Modern drift eliminators (CTI standard)</option>
                <option value="0.005">0.005% — Standard drift eliminators</option>
                <option value="0.02">0.02% — Older tower / no eliminators</option>
                <option value="0.2">0.2% — Legacy / open basin</option>
              </select>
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
          <Wind className="w-4 h-4" />
          Size Cooling Tower System
        </button>

        {result && (
          <div className="space-y-5">
            {/* Key metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Tower Tons",      val: fmt(result.heatRejectionTons),    unit: "tons" },
                { label: "Condenser Flow",  val: fmt(result.condenserGpm),         unit: "GPM" },
                { label: "Makeup Water",    val: fmt(result.makeupGpm),            unit: "GPM" },
                { label: "Makeup Water",    val: result.makeupMgd.toFixed(3),      unit: "MGD" },
              ].map(c => (
                <div key={c.label + c.unit} className="rounded-xl border border-border bg-card/60 p-3 text-center">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-1">{c.label}</p>
                  <p className="text-xl font-bold text-primary font-display">{c.val}</p>
                  <p className="text-[13px] text-muted-foreground">{c.unit}</p>
                </div>
              ))}
            </div>

            {/* Design conditions */}
            <div className="rounded-xl border border-border bg-card p-4">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest mb-3">Design Conditions</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                {[
                  { label: "Wet Bulb",     val: `${wetBulbF} °F` },
                  { label: "CWS Supply",   val: `${result.cwsSupplyF} °F` },
                  { label: "CWS Return",   val: `${result.cwsReturnF} °F` },
                  { label: "Approach",     val: `${result.approachF.toFixed(1)} °F` },
                ].map(c => (
                  <div key={c.label}>
                    <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-0.5">{c.label}</p>
                    <p className="font-bold text-foreground">{c.val}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Water balance */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Water Balance</h3>
              <div className="space-y-1.5">
                {[
                  { label: "Condenser circulation", val: fmt(result.condenserGpm), unit: "GPM", pct: null },
                  { label: "Evaporation loss",      val: fmt(result.evaporationGpm, 1), unit: "GPM", pct: ((result.evaporationGpm / result.condenserGpm) * 100).toFixed(2) + "%" },
                  { label: "Blowdown / bleed-off",  val: fmt(result.blowdownGpm, 1), unit: "GPM",  pct: ((result.blowdownGpm / result.condenserGpm) * 100).toFixed(3) + "%" },
                  { label: "Drift loss",             val: result.driftGpm.toFixed(2), unit: "GPM", pct: driftPct + "%" },
                  { label: "Total makeup required",  val: fmt(result.makeupGpm, 1), unit: "GPM",   pct: null, bold: true },
                  { label: "Makeup water",           val: result.makeupMgd.toFixed(3), unit: "MGD",pct: null, bold: true },
                ].map(r => (
                  <div key={r.label} className={`flex items-center justify-between py-1.5 border-b border-border/40 last:border-0 ${r.bold ? "font-bold" : ""}`}>
                    <span className={`text-xs ${r.bold ? "text-foreground" : "text-muted-foreground"}`}>{r.label}</span>
                    <div className="flex items-center gap-3">
                      {r.pct && <span className="text-[13px] font-mono text-muted-foreground">{r.pct}</span>}
                      <span className={`text-xs font-mono ${r.bold ? "text-primary" : "text-foreground"}`}>{r.val} {r.unit}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Cell count table */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="px-4 pt-3 pb-2 border-b border-border">
                <p className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Cell Count by Tower Size — {fmt(result.heatRejectionTons)} Tower Tons</p>
                <p className="text-[13px] text-muted-foreground mt-0.5">N = minimum cells · N+1 = recommended with standby redundancy</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left px-4 py-2 font-mono text-muted-foreground">Cell Rating (tons)</th>
                      <th className="text-right px-4 py-2 font-mono text-muted-foreground">N (minimum)</th>
                      <th className="text-right px-4 py-2 font-mono text-muted-foreground">N+1 (with standby)</th>
                      <th className="text-right px-4 py-2 font-mono text-muted-foreground">GPM / Cell</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.cellOptions.filter(c => c.cells <= 50).map(c => (
                      <tr key={c.size} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                        <td className="px-4 py-2 font-mono font-bold text-foreground">{fmt(c.size)}</td>
                        <td className="px-4 py-2 text-right font-mono text-foreground">{c.cells}</td>
                        <td className="px-4 py-2 text-right font-mono text-primary font-bold">{c.cellsR}</td>
                        <td className="px-4 py-2 text-right font-mono text-muted-foreground">{fmt(result.condenserGpm / c.cells)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Infrastructure note */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Infrastructure Estimates</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-[13px] font-mono text-muted-foreground uppercase">Basin Volume (est.)</p>
                  <p className="font-bold text-foreground">{fmt(result.basinVolGal)} gal</p>
                  <p className="text-[13px] text-muted-foreground">~1.5 gal per GPM condenser flow</p>
                </div>
                <div>
                  <p className="text-[13px] font-mono text-muted-foreground uppercase">Fan HP (est.)</p>
                  <p className="font-bold text-foreground">{fmt(result.fanHpEst)} HP total</p>
                  <p className="text-[13px] text-muted-foreground">~0.10 HP per tower ton (induced draft)</p>
                </div>
              </div>
            </div>

            {/* Connected tools */}
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-2">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Continue Your System Design</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { label: "Economizer / Free Cooling", desc: "Hours per year at free cooling · West TX climate", href: `${BASE}economizer-analysis?tons=${result.heatRejectionTons.toFixed(0)}` },
                  { label: "CHW System Calculator",     desc: "Size the chilled water distribution loop",          href: `${BASE}chilled-water-system` },
                  { label: "LMTD Heat Exchanger",       desc: "Primary/secondary isolation plate frame",           href: `${BASE}heat-exchanger-lmtd` },
                  { label: "Grid Feasibility Suite",    desc: "Confirm grid capacity before the cooling plant",    href: `${BASE}dc-grid-feasibility` },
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
                1 cooling tower ton = 15,000 BTU/hr (vs 12,000 BTU/hr for a refrigeration ton).
                Evaporation: 0.85% of condenser flow per 10 °F range. Makeup = evaporation + blowdown + drift.
                Cell sizing is indicative — actual selection depends on manufacturer performance curves at design wet bulb.
                References: <span className="font-mono">CTI STD-201-RS</span>, <span className="font-mono">ASHRAE Handbook — HVAC Systems & Equipment Ch. 40</span>.
              </p>
            </div>

            <SaveToProject
              tool="cooling-tower-sizing"
              toolLabel="Cooling Tower Sizing Calculator"
              inputs={inputs}
              outputs={outputs}
              resultSummary={`${fmt(result.heatRejectionTons)} tower tons · ${fmt(result.condenserGpm)} GPM CWS · ${result.makeupMgd.toFixed(3)} MGD makeup`}
            />
          </div>
        )}
      </div>
    </>
  );
}
