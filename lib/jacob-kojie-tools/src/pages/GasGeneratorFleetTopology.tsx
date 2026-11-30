import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Zap, Clock, AlertTriangle, CheckCircle2, TrendingUp, Settings } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}gas-generator-fleet-topology`;

/* ─── Generator fleet options ────────────────────────────────────────────── */
const FLEET_OPTIONS = [
  {
    key: "recip_small",
    label: "Small NG Recip",
    sublabel: "CAT G3516 / Cummins QSK60G",
    unitMw: 1.5,
    heatRate: 9800,
    capexPerKw: 750,
    omPerKwh: 0.013,
    leadTimeMonths: 8,
    startupMin: 1,
    partLoad75eff: 0.92, // efficiency relative to full load
    partLoad50eff: 0.83,
    maintenanceKhrOil: 500,
    maintenanceKhrOverhaul: 20000,
    fuelFlexibility: "High — 700–1,150 BTU/SCF, H₂S < 200 ppm",
    noxLbMmbtu: 0.8,
    footprintM2PerMw: 25,
    containerized: true,
    pros: ["Fastest delivery — 6–10 months", "Modular — add units as load grows", "Fast start < 2 min", "High fuel flexibility", "Proven in oil-field power"],
    cons: ["Lower efficiency than CCGT", "Higher $/kW at large scale (>100 MW)", "Oil & filter changes every 500 hrs"],
  },
  {
    key: "recip_mid",
    label: "Mid NG Recip",
    sublabel: "Wärtsilä 20V31SG / CAT G3616",
    unitMw: 10.0,
    heatRate: 9100,
    capexPerKw: 700,
    omPerKwh: 0.010,
    leadTimeMonths: 14,
    startupMin: 2,
    partLoad75eff: 0.94,
    partLoad50eff: 0.87,
    maintenanceKhrOil: 1000,
    maintenanceKhrOverhaul: 30000,
    fuelFlexibility: "High — 800–1,150 BTU/SCF, H₂S < 100 ppm",
    noxLbMmbtu: 0.6,
    footprintM2PerMw: 20,
    containerized: true,
    pros: ["Best efficiency among recips", "12–16 month delivery vs 6-yr turbines", "Modular — 10 MW per unit", "Excellent part-load performance", "Strong field service network"],
    cons: ["Requires more sophisticated fuel conditioning than small recip", "Higher upfront cost vs small engines", "Heavier — needs reinforced foundation"],
  },
  {
    key: "recip_large",
    label: "Large NG Recip",
    sublabel: "Wärtsilä 34SG / MAN 51/60G",
    unitMw: 22.0,
    heatRate: 8600,
    capexPerKw: 650,
    omPerKwh: 0.008,
    leadTimeMonths: 20,
    startupMin: 4,
    partLoad75eff: 0.95,
    partLoad50eff: 0.88,
    maintenanceKhrOil: 2000,
    maintenanceKhrOverhaul: 60000,
    fuelFlexibility: "Medium — 900–1,100 BTU/SCF, H₂S < 50 ppm",
    noxLbMmbtu: 0.5,
    footprintM2PerMw: 18,
    containerized: false,
    pros: ["Highest recip efficiency ~40%", "Low O&M cost per kWh", "Longest overhaul interval", "Lowest NOx of recip class"],
    cons: ["18–22 month delivery", "Less fuel flexibility — needs clean gas", "Not easily containerized", "Requires engineered foundation"],
  },
  {
    key: "gt_small",
    label: "Small Gas Turbine",
    sublabel: "Solar Taurus 70 / GE LM1600",
    unitMw: 8.0,
    heatRate: 11200,
    capexPerKw: 900,
    omPerKwh: 0.007,
    leadTimeMonths: 30,
    startupMin: 8,
    partLoad75eff: 0.78,
    partLoad50eff: 0.61,
    maintenanceKhrOil: 8000,
    maintenanceKhrOverhaul: 25000,
    fuelFlexibility: "Low — requires 950–1,050 BTU/SCF, H₂S < 5 ppm, dry gas",
    noxLbMmbtu: 0.3,
    footprintM2PerMw: 15,
    containerized: true,
    pros: ["Compact footprint", "Long oil-change intervals", "Low NOx with DLE combustors", "High availability when fully serviced"],
    cons: ["2.5-year lead time", "Poor part-load efficiency (falls off sharply)", "Strict gas quality spec", "Higher heat rate than recip"],
  },
  {
    key: "gt_medium",
    label: "Medium Gas Turbine",
    sublabel: "GE LM6000 / Siemens SGT-600",
    unitMw: 42.0,
    heatRate: 10500,
    capexPerKw: 950,
    omPerKwh: 0.006,
    leadTimeMonths: 54,
    startupMin: 12,
    partLoad75eff: 0.76,
    partLoad50eff: 0.58,
    maintenanceKhrOil: 12000,
    maintenanceKhrOverhaul: 32000,
    fuelFlexibility: "Low — 950–1,050 BTU/SCF, H₂S < 4 ppm, dew-point controlled dry gas",
    noxLbMmbtu: 0.25,
    footprintM2PerMw: 12,
    containerized: false,
    pros: ["Best power density per footprint", "Lowest O&M $/kWh at scale", "Lowest NOx — DLN combustors", "Proven 100+ MW package"],
    cons: ["4.5-YEAR LEAD TIME — backordered through 2028+", "Very poor efficiency at <75% load", "Strictest gas spec — must condition to pipeline quality", "Not modular — single point of failure"],
  },
];

const REDUNDANCY = {
  N:    { label: "N (No redundancy)",       factor: 1.0, desc: "Minimum unit count to meet load. Any failure = outage." },
  N1:   { label: "N+1 (One spare unit)",     factor: 1.0, spareUnits: 1, desc: "One extra unit held in reserve. Common for 99.9% uptime targets." },
  "2N": { label: "2N (Full redundant fleet)",factor: 2.0, desc: "Double the required units. Uptime Institute Tier IV. Used by hyperscalers." },
};
type RedundKey = keyof typeof REDUNDANCY;

const fmtM  = (n: number) => n >= 1e9 ? `$${(n/1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n/1e6).toFixed(1)}M` : `$${(n/1e3).toFixed(0)}K`;
const fmt   = (n: number, d = 1) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const months = (m: number) => m < 12 ? `${m} mo` : m % 12 === 0 ? `${m/12} yr` : `${(m/12).toFixed(1)} yr`;

export default function GasGeneratorFleetTopology() {
  const [targetMw,   setTargetMw]   = useState(50);
  const [redundancy, setRedundancy] = useState<RedundKey>("N1");
  const [gasCostMmbtu, setGasCostMmbtu] = useState(3.50);
  const [annualKwhM, setAnnualKwhM] = useState(8760 * 50); // approx 50MW × 8760 hrs/yr — auto-derived

  // Derived from target
  const annualKwh = targetMw * 1_000 * 8_760;

  const fleets = useMemo(() => {
    return FLEET_OPTIONS.map(opt => {
      const redund = REDUNDANCY[redundancy];
      const unitsForLoad = Math.ceil(targetMw / opt.unitMw);
      const spareUnits   = redundancy === "2N" ? unitsForLoad : (redundancy === "N1" ? 1 : 0);
      const totalUnits   = unitsForLoad + spareUnits;
      const totalNameplateMw = totalUnits * opt.unitMw;
      const capexTotal   = totalNameplateMw * 1_000 * opt.capexPerKw;
      const annualOMCost = annualKwh * opt.omPerKwh;
      const fuelCostPerKwh = (opt.heatRate * gasCostMmbtu) / 1_000_000;
      const annualFuelCost = annualKwh * fuelCostPerKwh;
      const annualTotal  = annualOMCost + annualFuelCost;

      // Online date from now
      const nowMs = Date.now();
      const onlineDate = new Date(nowMs + opt.leadTimeMonths * 30.44 * 24 * 3600 * 1000);
      const onlineStr  = onlineDate.toLocaleDateString("en-US", { month: "short", year: "numeric" });

      // Part load economics (typical data center loads 60–80% of peak)
      const partLoadHeatRate75 = opt.heatRate / opt.partLoad75eff;
      const partLoadHeatRate50 = opt.heatRate / opt.partLoad50eff;

      return {
        ...opt,
        unitsForLoad, totalUnits, totalNameplateMw,
        capexTotal, annualOMCost, annualFuelCost, annualTotal,
        fuelCostPerKwh, onlineStr,
        partLoadHeatRate75, partLoadHeatRate50,
      };
    });
  }, [targetMw, redundancy, gasCostMmbtu, annualKwh]);

  // Sort by lead time for the comparison table (ascending)
  const sortedFleets = [...fleets].sort((a, b) => a.leadTimeMonths - b.leadTimeMonths);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Gas Generator Fleet Topology — Kojie.works"
        description="Compare small/mid/large NG reciprocating engines vs gas turbines for data center power: lead time, CapEx, efficiency, fuel cost, NOx, and part-load performance."
        canonical={canonical}
      />
      <div className="max-w-6xl mx-auto px-4 py-10 space-y-8">
        {/* Header */}
        <div>
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-1">Data Center · Power Infrastructure</p>
          <h1 className="text-3xl font-display font-black text-foreground tracking-tight flex items-center gap-3">
            <Settings className="w-8 h-8 text-primary" />
            Gas Generator Fleet Topology
          </h1>
          <p className="text-muted-foreground mt-2 text-sm max-w-2xl">
            Compare five prime mover topologies side-by-side for your target load. Lead time is the critical variable — large turbines are backordered 4–6 years. NG reciprocating engines deliver in 8–20 months. This calculator shows exactly what that difference costs and earns.
          </p>
        </div>

        {/* Alert banner */}
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-5 py-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-red-300">Turbine Backorder Alert (April 2026)</p>
            <p className="text-xs text-muted-foreground mt-1">Medium gas turbines (GE LM6000, Siemens SGT-600) are on 4–5 year lead times. New orders cannot be placed until 2028. Projected turbine price increase: <strong className="text-red-300">195% by end of 2025 vs 2019 baseline</strong> (TechCrunch, 2026). NG reciprocating engines remain available in 8–20 months.</p>
          </div>
        </div>

        {/* Inputs */}
        <section className="bg-card border border-border rounded-xl p-5">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest mb-4">Configuration</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <label className="block text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">Target Load (MW)</label>
              <p className="text-[13px] text-muted-foreground/70 mb-1.5">Total continuous power needed for your data center IT load + cooling.</p>
              <div className="flex items-center gap-2">
                <input type="number" min={1} max={2000} step={1} value={targetMw}
                  onChange={e => setTargetMw(parseFloat(e.target.value) || 1)}
                  className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground font-mono focus:outline-none focus:ring-1 focus:ring-primary" />
                <span className="text-xs text-muted-foreground font-mono">MW</span>
              </div>
            </div>
            <div>
              <label className="block text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">Redundancy Level</label>
              <p className="text-[13px] text-muted-foreground/70 mb-1.5">Determines total unit count and CapEx.</p>
              <div className="space-y-1">
                {(Object.entries(REDUNDANCY) as [RedundKey, typeof REDUNDANCY[RedundKey]][]).map(([k, v]) => (
                  <button key={k} onClick={() => setRedundancy(k)}
                    className={`w-full text-left rounded-lg border px-3 py-1.5 text-xs transition-colors ${redundancy === k ? "bg-primary/10 border-primary text-primary font-bold" : "border-border text-muted-foreground hover:bg-muted"}`}>
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">Fuel Cost ($/MMBTU)</label>
              <p className="text-[13px] text-muted-foreground/70 mb-1.5">Wellhead or delivered NG. Permian: $1–4. Henry Hub spot: ~$3.50.</p>
              <div className="flex items-center gap-2">
                <input type="number" min={0} max={20} step={0.25} value={gasCostMmbtu}
                  onChange={e => setGasCostMmbtu(parseFloat(e.target.value) || 0)}
                  className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground font-mono focus:outline-none focus:ring-1 focus:ring-primary" />
                <span className="text-xs text-muted-foreground font-mono">$/MMBTU</span>
              </div>
            </div>
          </div>
        </section>

        {/* Comparison table */}
        <section className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-border/60">
            <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Fleet Comparison — {targetMw} MW Target · {REDUNDANCY[redundancy].label}</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border/40 bg-muted/30">
                  <th className="text-left px-4 py-3 font-mono text-muted-foreground uppercase tracking-wider text-[13px] w-40">Metric</th>
                  {sortedFleets.map(f => (
                    <th key={f.key} className={`text-center px-3 py-3 font-mono uppercase tracking-wider text-[13px] ${f.leadTimeMonths >= 48 ? "text-red-400" : "text-primary"}`}>
                      {f.label}
                      <div className="font-normal normal-case text-muted-foreground text-[13px] mt-0.5">{f.sublabel}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  {
                    label: "⏱ Lead Time",
                    key: "leadTime",
                    render: (f: typeof fleets[0]) => (
                      <span className={`font-bold font-mono ${f.leadTimeMonths >= 48 ? "text-red-400" : f.leadTimeMonths >= 24 ? "text-yellow-400" : "text-green-400"}`}>
                        {months(f.leadTimeMonths)}
                      </span>
                    ),
                    highlight: true,
                  },
                  {
                    label: "Online By",
                    key: "online",
                    render: (f: typeof fleets[0]) => <span className="font-mono text-foreground">{f.onlineStr}</span>,
                  },
                  {
                    label: "Units Required",
                    key: "units",
                    render: (f: typeof fleets[0]) => <span className="font-mono text-foreground">{f.unitsForLoad} + {f.totalUnits - f.unitsForLoad} spare = {f.totalUnits}</span>,
                  },
                  {
                    label: "Unit Size",
                    key: "unitMw",
                    render: (f: typeof fleets[0]) => <span className="font-mono text-foreground">{f.unitMw} MW ea</span>,
                  },
                  {
                    label: "Total Nameplate",
                    key: "nameplate",
                    render: (f: typeof fleets[0]) => <span className="font-mono text-foreground">{fmt(f.totalNameplateMw)} MW</span>,
                  },
                  {
                    label: "CapEx ($/kW)",
                    key: "capexkw",
                    render: (f: typeof fleets[0]) => <span className="font-mono text-foreground">${f.capexPerKw}/kW</span>,
                  },
                  {
                    label: "Total CapEx",
                    key: "capex",
                    render: (f: typeof fleets[0]) => <span className="font-mono text-foreground font-bold">{fmtM(f.capexTotal)}</span>,
                  },
                  {
                    label: "Heat Rate",
                    key: "heatRate",
                    render: (f: typeof fleets[0]) => <span className="font-mono text-foreground">{f.heatRate.toLocaleString()} BTU/kWh</span>,
                  },
                  {
                    label: "Fuel Cost/kWh",
                    key: "fuelkwh",
                    render: (f: typeof fleets[0]) => <span className="font-mono text-foreground">${(f.fuelCostPerKwh * 100).toFixed(2)}¢</span>,
                  },
                  {
                    label: "Annual Fuel",
                    key: "annfuel",
                    render: (f: typeof fleets[0]) => <span className="font-mono text-foreground">{fmtM(f.annualFuelCost)}/yr</span>,
                  },
                  {
                    label: "Annual O&M",
                    key: "annom",
                    render: (f: typeof fleets[0]) => <span className="font-mono text-foreground">{fmtM(f.annualOMCost)}/yr</span>,
                  },
                  {
                    label: "Annual Total Op",
                    key: "anntot",
                    render: (f: typeof fleets[0]) => <span className="font-mono text-foreground font-bold">{fmtM(f.annualTotal)}/yr</span>,
                  },
                  {
                    label: "75% Load HR",
                    key: "hr75",
                    render: (f: typeof fleets[0]) => <span className={`font-mono ${f.partLoadHeatRate75 > 13000 ? "text-red-400" : "text-foreground"}`}>{fmt(f.partLoadHeatRate75, 0)} BTU/kWh</span>,
                  },
                  {
                    label: "50% Load HR",
                    key: "hr50",
                    render: (f: typeof fleets[0]) => <span className={`font-mono ${f.partLoadHeatRate50 > 18000 ? "text-red-400" : "text-foreground"}`}>{fmt(f.partLoadHeatRate50, 0)} BTU/kWh</span>,
                  },
                  {
                    label: "Startup Time",
                    key: "startup",
                    render: (f: typeof fleets[0]) => <span className="font-mono text-foreground">{'< '}{f.startupMin} min</span>,
                  },
                  {
                    label: "NOx Emissions",
                    key: "nox",
                    render: (f: typeof fleets[0]) => <span className="font-mono text-foreground">{f.noxLbMmbtu} lb/MMBTU</span>,
                  },
                  {
                    label: "Containerized",
                    key: "container",
                    render: (f: typeof fleets[0]) => f.containerized
                      ? <span className="text-green-400 font-bold">✓ Yes</span>
                      : <span className="text-muted-foreground">No</span>,
                  },
                  {
                    label: "Fuel Flexibility",
                    key: "fuel",
                    render: (f: typeof fleets[0]) => <span className="text-foreground text-[13px] leading-tight">{f.fuelFlexibility}</span>,
                  },
                ].map((row, ri) => (
                  <tr key={row.key} className={`border-b border-border/20 ${row.highlight ? "bg-primary/5" : ri % 2 === 0 ? "" : "bg-muted/10"}`}>
                    <td className={`px-4 py-2.5 font-mono text-[13px] uppercase tracking-wider ${row.highlight ? "text-primary font-bold" : "text-muted-foreground"}`}>{row.label}</td>
                    {sortedFleets.map(f => (
                      <td key={f.key} className="px-3 py-2.5 text-center">{row.render(f)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Pros / Cons cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {sortedFleets.map(f => (
            <div key={f.key} className={`rounded-xl border p-4 space-y-3 ${f.leadTimeMonths >= 48 ? "border-red-500/30 bg-red-500/5" : "border-border bg-card"}`}>
              <div>
                <div className={`text-xs font-bold font-mono ${f.leadTimeMonths >= 48 ? "text-red-400" : "text-primary"}`}>{f.label}</div>
                <div className="text-[13px] text-muted-foreground">{f.sublabel}</div>
                <div className={`text-sm font-bold font-mono mt-1 ${f.leadTimeMonths >= 48 ? "text-red-400" : "text-green-400"}`}>{months(f.leadTimeMonths)} delivery</div>
              </div>
              <div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Pros</div>
                <ul className="space-y-1">
                  {f.pros.map((p, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-2.5 h-2.5 text-green-400 shrink-0 mt-0.5" />
                      <span className="text-[13px] text-muted-foreground leading-tight">{p}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Cons</div>
                <ul className="space-y-1">
                  {f.cons.map((c, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <AlertTriangle className={`w-2.5 h-2.5 shrink-0 mt-0.5 ${f.key === "gt_medium" && i === 0 ? "text-red-400" : "text-yellow-400"}`} />
                      <span className={`text-[13px] leading-tight ${f.key === "gt_medium" && i === 0 ? "text-red-300 font-bold" : "text-muted-foreground"}`}>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>

        {/* Recommendation logic */}
        <section className="bg-primary/5 border border-primary/30 rounded-xl p-5 space-y-3">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest flex items-center gap-2">
            <TrendingUp className="w-4 h-4" /> Recommendation for {targetMw} MW Target
          </h2>
          {(() => {
            const bestRecip = sortedFleets.find(f => !f.key.startsWith("gt"));
            const bestTotal = bestRecip ? fmtM(bestRecip.capexTotal) : "—";
            const bestOnline = bestRecip?.onlineStr ?? "—";
            const turbine = sortedFleets.find(f => f.key === "gt_medium");
            const turbOnline = turbine?.onlineStr ?? "—";
            const revLost = turbine ? fmtM((turbine.leadTimeMonths - (bestRecip?.leadTimeMonths ?? 0)) / 12 * targetMw * 1_000 * 8_760 * 0.065) : "—";
            return (
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>
                  <span className="text-foreground font-semibold">Best path to power in 2025–2026:</span> {bestRecip?.label} ({bestRecip?.sublabel}) — {bestRecip?.unitsForLoad} units at {bestRecip?.unitMw} MW each, online by <span className="text-primary font-bold">{bestOnline}</span>, total CapEx {bestTotal}.
                </p>
                <p>
                  <span className="text-foreground font-semibold">Medium turbine comparison:</span> A comparable {turbine?.unitMw}-MW turbine fleet would not be online until <span className="text-red-400 font-bold">{turbOnline}</span> — {((turbine?.leadTimeMonths ?? 0) - (bestRecip?.leadTimeMonths ?? 0))} months later. At $0.065/kWh on {targetMw} MW, that delay costs approximately <span className="text-red-400 font-bold">{revLost}</span> in foregone power value while waiting.
                </p>
                <p className="text-xs">
                  Strategy: Deploy NG recip fleet now to monetize stranded gas immediately. Add combined cycle turbines in 5–6 years when backlog clears and load has grown to justify the larger unit size and higher CapEx.
                </p>
              </div>
            );
          })()}
        </section>

        <SaveToProject tool="gas-generator-fleet-topology" toolLabel="Gas Generator Fleet Topology" inputs={{ targetMw, redundancy, gasCostMmbtu }} outputs={{ recommendedFleet: sortedFleets[0]?.label, leadTimeMonths: sortedFleets[0]?.leadTimeMonths, capexTotal: sortedFleets[0]?.capexTotal }} />
      </div>
    </div>
  );
}
