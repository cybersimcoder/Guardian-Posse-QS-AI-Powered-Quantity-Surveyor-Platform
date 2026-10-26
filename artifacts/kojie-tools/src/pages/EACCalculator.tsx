import { useState, useMemo } from "react";
import { BarChart3, ChevronDown, ChevronUp, Info, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmtM(v: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
}
function fmtPct(v: number) { return (v * 100).toFixed(1) + "%"; }
function fmtIdx(v: number) { return v.toFixed(3); }

// Four distinct EAC methods per PMBOK 6 / ANSI EIA-748
// Note: EAC = BAC/CPI and EAC = AC + (BAC-EV)/CPI are mathematically identical.
// Method 3 is the manager's independent bottom-up estimate — the most reliable when available.
const METHOD_META = [
  {
    id: "eac1",
    name: "EAC₁ — Efficiency Continuation",
    formula: "BAC ÷ CPI",
    note: "Mathematically equivalent to AC + (BAC−EV)/CPI. Assumes past cost performance continues unchanged.",
    when: "Use when: CPI has been stable for ≥15% of project. Most widely used for mature projects with consistent performance.",
    needsEtc: false,
  },
  {
    id: "eac2",
    name: "EAC₂ — Remaining at Budget",
    formula: "AC + (BAC − EV)",
    note: "Treats past overruns as sunk and assumes all remaining work will be done exactly on budget.",
    when: "Use when: the cost overrun was a one-time anomaly and the path forward has been re-planned.",
    needsEtc: false,
  },
  {
    id: "eac3",
    name: "EAC₃ — Manager's Independent Estimate",
    formula: "AC + ETC (bottom-up)",
    note: "Requires a fresh Estimate to Complete (ETC) developed by the controls team or PM.",
    when: "Use when: the team has done a bottom-up re-estimate. Most reliable when available — reflects current scope and actual conditions rather than historical CPI.",
    needsEtc: true,
  },
  {
    id: "eac4",
    name: "EAC₄ — Composite CPI×SPI",
    formula: "AC + (BAC − EV) ÷ (CPI × SPI)",
    note: "Composite index penalizes both cost and schedule inefficiency. Requires PV to compute SPI.",
    when: "Use when: schedule pressure is driving cost overruns (overtime, late-delivery penalties, out-of-sequence work).",
    needsEtc: false,
  },
];

export default function EACCalculator() {
  const params = useCalcParams();
  const [bac, setBac] = useState(params.bac ?? "");
  const [pv,  setPv]  = useState(params.pv  ?? "");
  const [ev,  setEv]  = useState(params.ev  ?? "");
  const [ac,  setAc]  = useState(params.ac  ?? "");
  const [etc, setEtc] = useState(params.etc ?? "");
  const [showRef, setShowRef] = useState(false);

  const p = {
    bac: parseFloat(bac.replace(/,/g, "")) || 0,
    pv:  parseFloat(pv.replace(/,/g, ""))  || 0,
    ev:  parseFloat(ev.replace(/,/g, ""))  || 0,
    ac:  parseFloat(ac.replace(/,/g, ""))  || 0,
    etc: parseFloat(etc.replace(/,/g, "")) || 0,
  };
  const ready = p.bac > 0 && p.ev >= 0 && p.ac > 0;

  const r = useMemo(() => {
    if (!ready) return null;

    const cpi = p.ev / p.ac;
    const spi = p.pv > 0 ? p.ev / p.pv : null;
    const sv  = p.pv > 0 ? p.ev - p.pv : null;
    const cv  = p.ev - p.ac;

    // Four distinct EAC forecasts
    const eac1 = p.ac > 0 && p.ev > 0 ? (p.bac * p.ac) / p.ev : null;
    const eac2 = p.ac + (p.bac - p.ev);
    const eac3 = p.etc > 0 ? p.ac + p.etc : null;
    const eac4 = (spi != null && spi > 0 && cpi > 0)
      ? p.ac + (p.bac - p.ev) / (cpi * spi)
      : null;

    const all = [eac1, eac2, eac3, eac4];
    const validEacs = all.filter((v): v is number => v !== null);
    const lowest  = validEacs.length > 0 ? Math.min(...validEacs) : null;
    const highest = validEacs.length > 0 ? Math.max(...validEacs) : null;
    const range   = lowest != null && highest != null ? highest - lowest : 0;

    const results = [eac1, eac2, eac3, eac4].map((eacVal, i) => {
      const meta = METHOD_META[i];
      if (eacVal == null) return { ...meta, eac: null, vac: null, etc_out: null, tcpi: null, isLowest: false, isHighest: false };
      const vac   = p.bac - eacVal;
      const etc_out = eacVal - p.ac;
      const remainBudget = p.bac - p.ac;
      const tcpi  = remainBudget !== 0 && (eacVal - p.ac) > 0 ? (p.bac - p.ev) / (eacVal - p.ac) : null;
      return {
        ...meta,
        eac: eacVal,
        vac,
        etc_out,
        tcpi,
        isLowest:  lowest  != null && eacVal === lowest,
        isHighest: highest != null && eacVal === highest,
        pct: range > 0 && lowest != null ? (eacVal - lowest) / range : 0,
      };
    });

    return { cpi, spi, sv, cv, results, lowest, highest, range };
  }, [ready, p.bac, p.pv, p.ev, p.ac, p.etc]);

  return (
    <>
      <SiteMeta
        title="EAC Calculator — Estimate at Completion (All 4 PMBOK Methods) | Kojie.works"
        description="Compare all four PMBOK EAC forecasting methods side-by-side: CPI continuation, remaining at budget, manager's bottom-up ETC, and composite CPI×SPI. Licensed project controls tool."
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
                { label: "PV — Planned Value ($)",          val: pv,  set: setPv,  hint: "BCWS — needed for SPI and EAC₄" },
                { label: "EV — Earned Value ($)",           val: ev,  set: setEv,  hint: "BCWP — budgeted cost of work physically performed" },
                { label: "AC — Actual Cost ($)",            val: ac,  set: setAc,  hint: "ACWP — actual cost incurred to date" },
                { label: "ETC — Estimate to Complete ($) [optional]", val: etc, set: setEtc, hint: "Manager's bottom-up cost estimate to complete. Required for EAC₃." },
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

          {/* Metrics banner */}
          {r && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "CPI",               value: fmtIdx(r.cpi), color: r.cpi >= 1 ? "text-green-400" : "text-red-400", sub: r.cpi >= 1 ? "Under budget" : "Over budget" },
                { label: "SPI",               value: r.spi != null ? fmtIdx(r.spi) : "—", color: r.spi != null && r.spi >= 1 ? "text-green-400" : "text-yellow-400", sub: r.spi != null ? (r.spi >= 1 ? "Ahead of schedule" : "Behind schedule") : "Enter PV to compute" },
                { label: "Cost Variance",      value: fmtM(r.cv), color: r.cv >= 0 ? "text-green-400" : "text-red-400", sub: "EV − AC" },
                { label: "Schedule Variance",  value: r.sv != null ? fmtM(r.sv) : "—", color: r.sv != null && r.sv >= 0 ? "text-green-400" : "text-red-400", sub: r.sv != null ? "EV − PV" : "Enter PV to compute" },
              ].map(m => (
                <div key={m.label} className="rounded-xl border border-border bg-card p-4">
                  <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                  <p className={`text-xl font-bold font-mono mt-1 ${m.color}`}>{m.value}</p>
                  <p className="text-[13px] text-muted-foreground mt-0.5">{m.sub}</p>
                </div>
              ))}
            </div>
          )}

          {/* EAC comparison */}
          {r && (
            <div className="rounded-2xl border border-border bg-card overflow-hidden">
              <div className="px-6 py-4 border-b border-border">
                <h2 className="font-semibold text-foreground">EAC Comparison</h2>
                {r.lowest != null && r.highest != null && (
                  <p className="text-xs text-muted-foreground mt-0.5">Forecast range: {fmtM(r.lowest)} — {fmtM(r.highest)} (spread: {fmtM(r.range)})</p>
                )}
              </div>
              <div className="divide-y divide-border">
                {r.results.map((m, i) => (
                  <div key={m.id} className="px-6 py-5">
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div>
                        <p className="font-semibold text-sm text-foreground">{m.name}</p>
                        <p className="text-xs font-mono text-muted-foreground">{m.formula}</p>
                      </div>
                      <div className="text-right shrink-0">
                        {m.eac != null ? (
                          <>
                            <p className="text-2xl font-bold font-mono text-foreground">{fmtM(m.eac)}</p>
                            <div className="flex gap-1.5 justify-end mt-1">
                              {m.isLowest  && <span className="text-[13px] bg-green-500/20 text-green-300 px-2 py-0.5 rounded-full">Most Optimistic</span>}
                              {m.isHighest && <span className="text-[13px] bg-red-500/20 text-red-300 px-2 py-0.5 rounded-full">Most Conservative</span>}
                            </div>
                          </>
                        ) : (
                          <p className="text-sm text-muted-foreground italic">
                            {m.id === "eac3" ? "Enter ETC above to compute" : m.id === "eac4" ? "Enter PV above to compute" : "—"}
                          </p>
                        )}
                      </div>
                    </div>

                    {m.eac != null && (
                      <>
                        <div className="w-full h-1.5 bg-border rounded-full mb-3">
                          <div className="h-full bg-primary/60 rounded-full" style={{ width: `${10 + ((m as any).pct ?? 0) * 90}%` }} />
                        </div>
                        <div className="grid grid-cols-3 gap-3 text-xs">
                          <div><p className="text-muted-foreground">VAC</p><p className={`font-mono font-semibold ${(m.vac ?? 0) >= 0 ? "text-green-400" : "text-red-400"}`}>{fmtM(m.vac ?? 0)}</p></div>
                          <div><p className="text-muted-foreground">ETC</p><p className="font-mono font-semibold text-foreground">{fmtM(m.etc_out ?? 0)}</p></div>
                          <div><p className="text-muted-foreground">TCPI</p><p className={`font-mono font-semibold ${(m.tcpi ?? 0) <= 1 ? "text-green-400" : (m.tcpi ?? 0) <= 1.1 ? "text-yellow-400" : "text-red-400"}`}>{m.tcpi != null ? fmtIdx(m.tcpi) : "—"}</p></div>
                        </div>
                      </>
                    )}

                    <p className="text-xs text-muted-foreground mt-3 italic">{m.when}</p>
                    {m.note && <p className="text-[13px] text-muted-foreground/70 mt-1">{m.note}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {ready && r && (() => {
            const qs = new URLSearchParams({ bac, ev, ac });
            if (pv) qs.set("pv", pv);
            const bestEac = r.results.find(m => m.eac != null && m.isLowest);
            if (bestEac?.eac) qs.set("eac", String(Math.round(bestEac.eac)));
            return (
              <a
                href={`${BASE_URL}/tcpi-calculator?${qs.toString()}`}
                className="flex items-center gap-2 w-full rounded-xl border border-primary/20 bg-primary/5 px-5 py-3.5 text-sm font-semibold text-primary hover:bg-primary/10 transition-colors"
              >
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span>Check TCPI — what efficiency is needed to finish within budget? →</span>
                <span className="ml-auto text-xs font-normal text-muted-foreground">BAC, EV, AC{pv ? ", PV" : ""} pre-filled</span>
              </a>
            );
          })()}

          {ready && r && (
            <SaveToProject
              tool="eac-calculator"
              toolLabel="EAC Method Selector"
              inputs={{ bac: p.bac, pv: p.pv, ev: p.ev, ac: p.ac, etc: p.etc || undefined }}
              outputs={{
                eac1: r.results[0].eac,
                eac2: r.results[1].eac,
                eac3: r.results[2].eac,
                eac4: r.results[3].eac,
                cpi: r.cpi,
                spi: r.spi,
              }}
            />
          )}

          {/* Reference */}
          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> EAC Method Selection Guide</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
                <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-4 py-3 flex gap-2 text-xs text-amber-400">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span><strong>Important:</strong> EAC₁ (BAC/CPI) and "remaining at CPI" (AC+(BAC−EV)/CPI) produce identical numbers — they are algebraically the same formula. This tool replaces the redundant method with EAC₃, the manager's independent bottom-up estimate, which provides genuinely different information.</span>
                </div>
                <p>Per ANSI/EIA-748 and PMI PMBOK: use EAC₁ when CPI is stable for ≥15% project completion. Use EAC₄ when schedule slippage is also driving costs. EAC₃ (manager's estimate) is the most reliable forecast when available because it reflects current scope, recent actuals, and team knowledge — not just historical efficiency ratios.</p>
                <p>A tight cluster of all four EAC methods indicates a predictable project. A wide spread signals high forecast uncertainty — review assumptions with your controls team and escalate to the sponsor if spread exceeds 10% of BAC.</p>
              </div>
            )}
          </div>

        </div>
      </div>
    </>
  );
}
