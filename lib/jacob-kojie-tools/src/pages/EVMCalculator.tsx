import { useState, useMemo, useEffect } from "react";
import { TrendingUp, TrendingDown, Minus, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";
import { bridgeEvm } from "@/lib/calcDataBridge";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmt(v: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
}
function fmtPct(v: number) { return (v * 100).toFixed(1) + "%"; }
function fmtIdx(v: number) { return v.toFixed(3); }

type Health = "good" | "warn" | "bad";
function indexHealth(v: number, gt1good: boolean): Health {
  if (gt1good) return v >= 1.05 ? "good" : v >= 0.95 ? "warn" : "bad";
  return v <= 0.95 ? "good" : v <= 1.05 ? "warn" : "bad";
}
const HC: Record<Health, { text: string; icon: typeof CheckCircle2; label: string }> = {
  good: { text: "text-green-400", icon: CheckCircle2, label: "On Track" },
  warn: { text: "text-yellow-400", icon: Minus,       label: "Caution" },
  bad:  { text: "text-red-400",   icon: AlertTriangle, label: "At Risk" },
};

interface MetricCard {
  id: string;
  label: string;
  formula: string;
  value: string;
  raw?: number;
  health?: Health;
  sub?: string;
  positive?: boolean;
  tooltip: string;
}

export default function EVMCalculator() {
  const params = useCalcParams();
  const [bac, setBac] = useState(params.bac ?? "");
  const [pv,  setPv]  = useState(params.pv  ?? "");
  const [ev,  setEv]  = useState(params.ev  ?? "");
  const [ac,  setAc]  = useState(params.ac  ?? "");
  const [showRef, setShowRef] = useState(false);

  const bacN = parseFloat(bac.replace(/,/g, "")) || 0;
  const pvN  = parseFloat(pv.replace(/,/g, ""))  || 0;
  const evN  = parseFloat(ev.replace(/,/g, ""))  || 0;
  const acN  = parseFloat(ac.replace(/,/g, ""))  || 0;

  const ready = bacN > 0 && pvN > 0 && evN > 0 && acN > 0;

  const metrics = useMemo<MetricCard[]>(() => {
    if (!ready) return [];
    const sv   = evN - pvN;
    const cv   = evN - acN;
    const spi  = pvN > 0 ? evN / pvN : 0;
    const cpi  = acN > 0 ? evN / acN : 0;
    const eac  = cpi > 0 ? bacN / cpi : bacN;
    const etc  = eac - acN;
    const vac  = bacN - eac;
    const tcpi = (bacN - evN) > 0 ? (bacN - evN) / (bacN - acN) : 0;
    const pctComplete = bacN > 0 ? evN / bacN : 0;
    const pctSchedule = bacN > 0 ? pvN / bacN : 0;

    return [
      { id: "sv",  label: "Schedule Variance",         formula: "EV − PV",    value: fmt(sv),   raw: sv,   health: sv >= 0 ? "good" : sv >= -pvN*0.05 ? "warn" : "bad", positive: sv >= 0, sub: sv >= 0 ? "Ahead of plan" : "Behind plan", tooltip: "Positive = ahead of schedule. Negative = behind schedule." },
      { id: "cv",  label: "Cost Variance",             formula: "EV − AC",    value: fmt(cv),   raw: cv,   health: cv >= 0 ? "good" : cv >= -acN*0.05 ? "warn" : "bad", positive: cv >= 0, sub: cv >= 0 ? "Under budget" : "Over budget", tooltip: "Positive = under budget. Negative = over budget." },
      { id: "spi", label: "Schedule Performance Index",formula: "EV ÷ PV",    value: fmtIdx(spi), health: indexHealth(spi, true),  sub: spi > 1 ? "Faster than planned" : spi < 1 ? "Slower than planned" : "On schedule", tooltip: "SPI > 1.0: delivering more work than planned. SPI < 1.0: behind schedule." },
      { id: "cpi", label: "Cost Performance Index",    formula: "EV ÷ AC",    value: fmtIdx(cpi), health: indexHealth(cpi, true),  sub: cpi > 1 ? "Under budget efficiency" : cpi < 1 ? "Over budget efficiency" : "On budget", tooltip: "CPI > 1.0: getting more value per dollar spent. CPI < 1.0: spending more than earned." },
      { id: "eac", label: "Estimate at Completion",    formula: "BAC ÷ CPI",  value: fmt(eac),  sub: `Original BAC: ${fmt(bacN)}`, tooltip: "Forecast of total project cost if current CPI continues for remaining work." },
      { id: "etc", label: "Estimate to Complete",      formula: "EAC − AC",   value: fmt(etc),  sub: `Remaining budget needed`, tooltip: "How much more money is needed to finish the project." },
      { id: "vac", label: "Variance at Completion",    formula: "BAC − EAC",  value: fmt(vac),  raw: vac, health: vac >= 0 ? "good" : vac >= -bacN*0.05 ? "warn" : "bad", positive: vac >= 0, sub: vac >= 0 ? "Forecast under budget" : "Forecast over budget", tooltip: "Positive = projected to finish under budget. Negative = projected over budget." },
      { id: "tcpi",label: "To-Complete Performance Index", formula: "(BAC−EV)÷(BAC−AC)", value: fmtIdx(tcpi), health: indexHealth(tcpi, false), sub: tcpi <= 1 ? "Achievable efficiency target" : "Efficiency must improve to recover", tooltip: "TCPI ≤ 1.0: the remaining work can be done within remaining budget at current rate. TCPI > 1.0: must work more efficiently to finish on budget." },
      { id: "pct_complete", label: "% Work Complete",  formula: "EV ÷ BAC",  value: fmtPct(pctComplete), sub: `PV implies ${fmtPct(pctSchedule)} of work was planned`, tooltip: "How much of the total project scope has actually been earned." },
    ];
  }, [ready, bacN, pvN, evN, acN]);

  const overallHealth: Health = useMemo(() => {
    if (!ready) return "warn";
    const spi = pvN > 0 ? evN / pvN : 1;
    const cpi = acN > 0 ? evN / acN : 1;
    if (spi >= 0.95 && cpi >= 0.95) return "good";
    if (spi < 0.85 || cpi < 0.85) return "bad";
    return "warn";
  }, [ready, pvN, evN, acN]);

  const ohMeta = HC[overallHealth];
  const OhIcon = ohMeta.icon;

  const evmResult = useMemo(() => {
    if (!ready) return null;
    const spi = pvN > 0 ? evN / pvN : 0;
    const cpi = acN > 0 ? evN / acN : 0;
    const eac = cpi > 0 ? bacN / cpi : bacN;
    const sv  = evN - pvN;
    const cv  = evN - acN;
    return { spi, cpi, eac, sv, cv };
  }, [ready, bacN, pvN, evN, acN]);

  useEffect(() => {
    if (ready && bacN > 0 && pvN > 0 && evN > 0 && acN > 0) {
      const spi  = pvN > 0 ? evN / pvN : 0;
      const cpi  = acN > 0 ? evN / acN : 0;
      const eac  = cpi > 0 ? bacN / cpi : bacN;
      const etc  = eac - acN;
      const vac  = bacN - eac;
      const tcpi = (bacN - evN) > 0 ? (bacN - evN) / (bacN - acN) : 0;
      const sv   = evN - pvN;
      const cv   = evN - acN;
      const pctComplete = bacN > 0 ? evN / bacN : 0;
      bridgeEvm.save({ bac: bacN, pv: pvN, ev: evN, ac: acN, spi, cpi, eac, etc, vac, tcpi, sv, cv, pctComplete });
    }
  }, [ready, bacN, pvN, evN, acN]);

  const REF_ROWS = [
    { term: "BAC", full: "Budget at Completion", def: "The total authorized budget for the project." },
    { term: "PV",  full: "Planned Value",         def: "The authorized budget for work scheduled to be done by the status date. PV = BAC × % planned complete." },
    { term: "EV",  full: "Earned Value",          def: "The authorized budget for work actually accomplished. EV = BAC × % actual complete." },
    { term: "AC",  full: "Actual Cost",            def: "Actual costs incurred for work accomplished through the status date." },
    { term: "SV",  full: "Schedule Variance",      def: "EV − PV. Positive = ahead; negative = behind." },
    { term: "CV",  full: "Cost Variance",          def: "EV − AC. Positive = under budget; negative = over budget." },
    { term: "SPI", full: "Schedule Perf. Index",   def: "EV/PV. >1.0 = ahead of schedule; <1.0 = behind." },
    { term: "CPI", full: "Cost Perf. Index",       def: "EV/AC. >1.0 = under budget; <1.0 = over budget." },
    { term: "EAC", full: "Estimate at Completion", def: "BAC/CPI. Forecast of total cost if current CPI continues." },
    { term: "ETC", full: "Estimate to Complete",   def: "EAC − AC. How much more is needed to finish." },
    { term: "VAC", full: "Variance at Completion", def: "BAC − EAC. Final over/under budget forecast." },
    { term: "TCPI",full: "To-Complete Perf. Index",def: "(BAC−EV)/(BAC−AC). Efficiency needed to finish on budget. ≤1.0 is achievable." },
  ];

  return (
    <div className="min-h-screen bg-background">
      <SiteMeta
        title="EVM Calculator — Earned Value Management | SPI, CPI, EAC, TCPI"
        description="Licensed Earned Value Management calculator for project controllers. Calculate SPI, CPI, EAC, ETC, VAC, TCPI. Schedule and cost performance indices with RAG status indicators."
        canonical={`${BASE_URL}/evm-calculator`}
        keywords="earned value management, EVM calculator, SPI, CPI, EAC, TCPI, schedule performance index, cost performance index, project control, project controller"
        type="SoftwareApplication"
        breadcrumbs={[
          { name: "Home", url: `${BASE_URL}/` },
          { name: "EVM Calculator", url: `${BASE_URL}/evm-calculator` },
        ]}
        faqs={[
          { q: "What is Earned Value Management?", a: "EVM is a project control technique that integrates scope, schedule, and cost to assess project performance and forecast final results." },
          { q: "What is a good SPI value?", a: "SPI (Schedule Performance Index) = EV/PV. Values ≥ 1.0 mean you are ahead of schedule; < 1.0 means behind. Values between 0.95–1.05 are generally acceptable." },
          { q: "What is a good CPI value?", a: "CPI (Cost Performance Index) = EV/AC. Values ≥ 1.0 mean under budget; < 1.0 means over budget. CPI is generally more predictive than SPI for final cost outcomes." },
          { q: "What does TCPI > 1 mean?", a: "A TCPI (To-Complete Performance Index) > 1.0 means the team must work more efficiently than it has to date in order to finish within the remaining budget — a recovery scenario." },
        ]}
      />

      {/* Hero */}
      <div className="max-w-4xl mx-auto px-4 pt-12 pb-8">
        <div className="flex items-center gap-2 text-xs font-mono text-primary mb-4 uppercase tracking-widest">
          <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
          Licensed Calculator Bundle
        </div>
        <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground mb-3 leading-tight">
          EVM Calculator
        </h1>
        <h2 className="text-2xl md:text-3xl font-display text-primary font-bold mb-4">
          Earned Value Management
        </h2>
        <p className="text-muted-foreground leading-relaxed max-w-2xl">
          Calculate SPI, CPI, EAC, ETC, VAC, and TCPI from your BAC, PV, EV, and AC. 
          Full RAG status indicators for schedule and cost health reporting to upper management.
        </p>
      </div>

      {/* Calculator Card */}
      <div className="max-w-4xl mx-auto px-4 pb-12 space-y-6">
        <div className="bg-card border border-border rounded-2xl p-6 space-y-6">
          <h3 className="text-sm font-mono text-muted-foreground uppercase tracking-widest">Input Values</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { label: "BAC — Budget at Completion", sub: "Total authorized project budget", val: bac, set: setBac, placeholder: "e.g. 5,000,000" },
              { label: "PV — Planned Value",         sub: "Budgeted cost of work scheduled",  val: pv,  set: setPv,  placeholder: "e.g. 2,750,000" },
              { label: "EV — Earned Value",          sub: "Budgeted cost of work performed",  val: ev,  set: setEv,  placeholder: "e.g. 2,500,000" },
              { label: "AC — Actual Cost",           sub: "Actual cost incurred to date",     val: ac,  set: setAc,  placeholder: "e.g. 2,650,000" },
            ].map(({ label, sub, val, set, placeholder }) => (
              <div key={label} className="space-y-1">
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{label}</label>
                <p className="text-[13px] text-muted-foreground">{sub}</p>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground font-mono">$</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={val}
                    onChange={e => set(e.target.value)}
                    placeholder={placeholder}
                    className="w-full pl-7 pr-3 py-2.5 rounded-xl bg-background/60 border border-border text-sm font-mono text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Results */}
        {ready && (
          <div className="space-y-4 animate-in fade-in duration-300">

            {/* Overall health banner */}
            <div className={`flex items-center gap-3 px-5 py-4 rounded-2xl border ${
              overallHealth === "good" ? "bg-green-500/8 border-green-500/30" :
              overallHealth === "warn" ? "bg-yellow-500/8 border-yellow-500/30" :
              "bg-red-500/8 border-red-500/30"
            }`}>
              <OhIcon className={`w-5 h-5 ${ohMeta.text}`} />
              <div>
                <p className={`font-bold text-sm ${ohMeta.text}`}>Project Health: {ohMeta.label}</p>
                <p className="text-xs text-muted-foreground">Based on SPI and CPI relative to 0.95 threshold</p>
              </div>
            </div>

            {/* Metric grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {metrics.map(m => {
                const h = m.health;
                const Icon = h ? HC[h].icon : null;
                const isVariance = m.raw !== undefined;
                const isPositive = m.positive;
                return (
                  <div key={m.id} className={`bg-card border rounded-2xl p-4 space-y-2 ${
                    h === "good" ? "border-green-500/20" : h === "warn" ? "border-yellow-500/20" : h === "bad" ? "border-red-500/20" : "border-border"
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{m.label}</p>
                        <p className="text-[13px] font-mono text-muted-foreground/60 mt-0.5">{m.formula}</p>
                      </div>
                      {Icon && <Icon className={`w-4 h-4 shrink-0 ${HC[h!].text}`} />}
                    </div>
                    <p className={`text-2xl font-mono font-black ${
                      isVariance
                        ? isPositive ? "text-green-400" : "text-red-400"
                        : h ? HC[h].text : "text-foreground"
                    }`}>{m.value}</p>
                    {m.sub && <p className="text-[13px] text-muted-foreground">{m.sub}</p>}
                    <p className="text-[13px] text-muted-foreground/70 leading-relaxed border-t border-border/40 pt-2">{m.tooltip}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {evmResult && (
          <SaveToProject
            tool="evm-calculator"
            toolLabel="EVM Calculator"
            inputs={{ bac: bacN, pv: pvN, ev: evN, ac: acN }}
            outputs={{ spi: +evmResult.spi.toFixed(3), cpi: +evmResult.cpi.toFixed(3), eac: +evmResult.eac.toFixed(0), sv: +evmResult.sv.toFixed(0), cv: +evmResult.cv.toFixed(0) }}
            resultSummary={`SPI ${evmResult.spi.toFixed(2)} · CPI ${evmResult.cpi.toFixed(2)} · EAC $${evmResult.eac.toLocaleString("en-US", { maximumFractionDigits: 0 })}`}
          />
        )}

        {/* Reference table */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <button
            onClick={() => setShowRef(r => !r)}
            className="w-full flex items-center justify-between px-5 py-4 text-sm font-semibold text-foreground hover:bg-muted/20 transition-colors"
          >
            <span className="flex items-center gap-2"><Info className="w-4 h-4 text-primary" /> EVM Reference Card</span>
            {showRef ? <span className="text-muted-foreground text-xs">▲ Hide</span> : <span className="text-muted-foreground text-xs">▼ Show</span>}
          </button>
          {showRef && (
            <div className="border-t border-border overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-muted/20 text-left">
                    <th className="px-4 py-2 font-mono text-muted-foreground uppercase tracking-wider w-16">Term</th>
                    <th className="px-4 py-2 font-mono text-muted-foreground uppercase tracking-wider">Full Name</th>
                    <th className="px-4 py-2 font-mono text-muted-foreground uppercase tracking-wider">Definition</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {REF_ROWS.map(row => (
                    <tr key={row.term} className="hover:bg-muted/10">
                      <td className="px-4 py-2.5 font-mono font-bold text-primary">{row.term}</td>
                      <td className="px-4 py-2.5 text-foreground font-medium">{row.full}</td>
                      <td className="px-4 py-2.5 text-muted-foreground leading-relaxed">{row.def}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* KPI Cheat Sheet for upper management */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-primary" /> Executive Reporting Guide
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            {[
              { title: "SPI & CPI at a Glance", rows: [["≥ 1.05","Green — ahead/under"],["0.95–1.05","Amber — on track"],["< 0.95","Red — behind/over"]] },
              { title: "TCPI Interpretation", rows: [["≤ 1.0","Achievable — no recovery needed"],["1.0–1.10","Challenging — monitoring required"],["> 1.10","Improbable — rebaseline review"]] },
              { title: "Schedule vs Cost Priority", rows: [["CPI","Best predictor of final cost"],["SPI","Most useful early in project"],["Both < 1","High risk — escalate immediately"]] },
            ].map(card => (
              <div key={card.title} className="bg-background/50 rounded-xl p-3 border border-border/60">
                <p className="font-mono font-bold text-muted-foreground uppercase tracking-wider text-[13px] mb-2">{card.title}</p>
                {card.rows.map(([key, val]) => (
                  <div key={key} className="flex justify-between items-center py-0.5">
                    <span className="font-mono text-primary">{key}</span>
                    <span className="text-muted-foreground text-right ml-2">{val}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
