import { useState, useMemo } from "react";
import { BarChart3, ChevronDown, ChevronUp, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmtM(v: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
}
function fmtPct(v: number) { return (v * 100).toFixed(1) + "%"; }
function fmtIdx(v: number) { return v.toFixed(3); }

const METHODS = [
  {
    id: "eac1",
    name: "EAC₁ — CPI Method",
    formula: "BAC ÷ CPI",
    when: "Use when: current CPI is expected to continue unchanged for the remaining work. Most common and most conservative.",
    calc: (bac: number, _pv: number, ev: number, ac: number) => ac > 0 ? bac / (ev / ac) : 0,
  },
  {
    id: "eac2",
    name: "EAC₂ — Remaining at Budget",
    formula: "AC + (BAC − EV)",
    when: "Use when: remaining work will be completed exactly on budget, regardless of past cost performance (optimistic).",
    calc: (_bac: number, _pv: number, ev: number, ac: number, bac: number) => ac + (bac - ev),
  },
  {
    id: "eac3",
    name: "EAC₃ — Remaining at CPI",
    formula: "AC + (BAC − EV) ÷ CPI",
    when: "Use when: CPI is expected to remain constant for remaining work (slightly different from EAC₁ — accounts for work burned).",
    calc: (bac: number, _pv: number, ev: number, ac: number) => {
      const cpi = ac > 0 ? ev / ac : 0;
      return cpi > 0 ? ac + (bac - ev) / cpi : 0;
    },
  },
  {
    id: "eac4",
    name: "EAC₄ — Composite CPI×SPI",
    formula: "AC + (BAC − EV) ÷ (CPI × SPI)",
    when: "Use when: schedule pressure is also contributing to cost overruns. Penalizes for both poor cost and schedule performance.",
    calc: (bac: number, pv: number, ev: number, ac: number) => {
      const cpi = ac > 0 ? ev / ac : 0;
      const spi = pv > 0 ? ev / pv : 0;
      const composite = cpi * spi;
      return composite > 0 ? ac + (bac - ev) / composite : 0;
    },
  },
];

export default function EACCalculator() {
  const params = useCalcParams();
  const [bac, setBac] = useState(params.bac ?? "");
  const [pv,  setPv]  = useState(params.pv  ?? "");
  const [ev,  setEv]  = useState(params.ev  ?? "");
  const [ac,  setAc]  = useState(params.ac  ?? "");
  const [showRef, setShowRef] = useState(false);

  const p = {
    bac: parseFloat(bac.replace(/,/g,"")) || 0,
    pv:  parseFloat(pv.replace(/,/g,""))  || 0,
    ev:  parseFloat(ev.replace(/,/g,""))  || 0,
    ac:  parseFloat(ac.replace(/,/g,""))  || 0,
  };
  const ready = p.bac > 0 && p.ev >= 0 && p.ac > 0;

  const r = useMemo(() => {
    if (!ready) return null;
    const cpi = p.ev / p.ac;
    const spi = p.pv > 0 ? p.ev / p.pv : null;
    const sv  = p.ev - p.pv;
    const cv  = p.ev - p.ac;
    const results = METHODS.map(m => {
      const eac = m.calc(p.bac, p.pv, p.ev, p.ac, p.bac);
      const vac  = p.bac - eac;
      const etc  = eac - p.ac;
      const tcpi = (p.bac - p.ac) !== 0 ? (p.bac - p.ev) / (eac - p.ac) : 0;
      return { ...m, eac, vac, etc, tcpi };
    });
    const lowest  = Math.min(...results.map(r => r.eac));
    const highest = Math.max(...results.map(r => r.eac));
    return { cpi, spi, sv, cv, results, lowest, highest, range: highest - lowest };
  }, [ready, p.bac, p.pv, p.ev, p.ac]);

  return (
    <>
      <SiteMeta
        title="EAC Calculator — Estimate at Completion (All Methods) | Kojie.works"
        description="Compare all four EVM Estimate at Completion (EAC) methods side-by-side: CPI method, remaining at budget, remaining at CPI, and composite CPI×SPI. Free project controls tool."
        canonical={`${BASE_URL}/eac-calculator`}
      />

      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <BarChart3 className="w-3.5 h-3.5 text-primary" />
              Earned Value Management
            </div>
            <h1 className="text-3xl font-bold">EAC Method Selector</h1>
            <p className="text-muted-foreground">Compare all four standard EAC forecasting methods side-by-side. Each method makes a different assumption about how remaining work will perform — choosing the right one depends on your project's cost and schedule trajectory.</p>
          </div>

          {/* Inputs */}
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">EVM Inputs</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { label: "BAC — Budget at Completion ($)", val: bac, set: setBac, hint: "Total authorized budget" },
                { label: "PV — Planned Value ($)",         val: pv,  set: setPv,  hint: "BCWS — Budgeted cost of work scheduled" },
                { label: "EV — Earned Value ($)",          val: ev,  set: setEv,  hint: "BCWP — Budgeted cost of work performed" },
                { label: "AC — Actual Cost ($)",           val: ac,  set: setAc,  hint: "ACWP — Actual cost incurred to date" },
              ].map(({ label, val, set, hint }) => (
                <div key={label} className="space-y-1">
                  <label className="text-sm font-medium">{label}</label>
                  <p className="text-xs text-muted-foreground">{hint}</p>
                  <input
                    value={val}
                    onChange={e => set(e.target.value)}
                    placeholder="0"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Current metrics banner */}
          {r && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "CPI", value: fmtIdx(r.cpi), color: r.cpi >= 1 ? "text-green-400" : "text-red-400", sub: r.cpi >= 1 ? "Under budget" : "Over budget" },
                { label: "SPI", value: r.spi != null ? fmtIdx(r.spi) : "—", color: r.spi != null && r.spi >= 1 ? "text-green-400" : "text-red-400", sub: r.spi != null ? (r.spi >= 1 ? "Ahead of schedule" : "Behind schedule") : "PV not entered" },
                { label: "Schedule Variance", value: fmtM(r.sv), color: r.sv >= 0 ? "text-green-400" : "text-red-400", sub: "EV − PV" },
                { label: "Cost Variance", value: fmtM(r.cv), color: r.cv >= 0 ? "text-green-400" : "text-red-400", sub: "EV − AC" },
              ].map(m => (
                <div key={m.label} className="rounded-xl border border-border bg-card p-4">
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                  <p className={`text-xl font-bold font-mono mt-1 ${m.color}`}>{m.value}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{m.sub}</p>
                </div>
              ))}
            </div>
          )}

          {/* EAC comparison table */}
          {r && (
            <div className="rounded-2xl border border-border bg-card overflow-hidden">
              <div className="px-6 py-4 border-b border-border">
                <h2 className="font-semibold text-foreground">EAC Comparison</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Forecast range: {fmtM(r.lowest)} — {fmtM(r.highest)} (spread: {fmtM(r.range)})</p>
              </div>
              <div className="divide-y divide-border">
                {r.results.map((m, i) => {
                  const isLowest  = m.eac === r.lowest;
                  const isHighest = m.eac === r.highest;
                  const pct = r.range > 0 ? (m.eac - r.lowest) / r.range : 0;
                  return (
                    <div key={m.id} className={`px-6 py-5 ${i === 0 ? "" : ""}`}>
                      <div className="flex items-start justify-between gap-4 mb-3">
                        <div>
                          <p className="font-semibold text-sm text-foreground">{m.name}</p>
                          <p className="text-xs font-mono text-muted-foreground">{m.formula}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-2xl font-bold font-mono text-foreground">{fmtM(m.eac)}</p>
                          <div className="flex gap-1.5 justify-end mt-1">
                            {isLowest  && <span className="text-[10px] bg-green-500/20 text-green-300 px-2 py-0.5 rounded-full">Most Optimistic</span>}
                            {isHighest && <span className="text-[10px] bg-red-500/20 text-red-300 px-2 py-0.5 rounded-full">Most Conservative</span>}
                          </div>
                        </div>
                      </div>

                      {/* Bar */}
                      <div className="w-full h-1.5 bg-white/5 rounded-full mb-3">
                        <div className="h-full bg-primary/60 rounded-full" style={{ width: `${10 + pct * 90}%` }} />
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-xs">
                        <div><p className="text-muted-foreground">VAC</p><p className={`font-mono font-semibold ${m.vac >= 0 ? "text-green-400" : "text-red-400"}`}>{fmtM(m.vac)}</p></div>
                        <div><p className="text-muted-foreground">ETC</p><p className="font-mono font-semibold text-foreground">{fmtM(m.etc)}</p></div>
                        <div><p className="text-muted-foreground">TCPI</p><p className={`font-mono font-semibold ${m.tcpi <= 1 ? "text-green-400" : m.tcpi <= 1.1 ? "text-yellow-400" : "text-red-400"}`}>{fmtIdx(m.tcpi)}</p></div>
                      </div>

                      <p className="text-xs text-muted-foreground mt-3 italic">{m.when}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {r && (
            <SaveToProject
              tool="eac-calculator"
              toolLabel="EAC Method Selector"
              inputs={{ bac: p.bac, pv: p.pv, ev: p.ev, ac: p.ac }}
              outputs={{ methods: r.results.map(m => ({ method: m.name, eac: m.eac, vac: m.vac })), cpi: r.cpi, spi: r.spi }}
            />
          )}

          {/* Reference */}
          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> EAC Method Selection Guide</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-2">
                <p>Per ANSI/EIA-748 and PMI PMBOK: use EAC₁ when CPI is stable for ≥15% project completion. Use EAC₄ when schedule slippage is also driving costs. EAC₂ is typically only used when remaining work scope has been completely re-planned.</p>
                <p>A tight cluster of all four EAC methods indicates a predictable project. A wide spread signals high forecast uncertainty — review assumptions with your controls team.</p>
              </div>
            )}
          </div>

        </div>
      </div>
    </>
  );
}
