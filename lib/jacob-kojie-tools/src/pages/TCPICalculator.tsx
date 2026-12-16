import { useState, useMemo } from "react";
import { TrendingUp, TrendingDown, AlertTriangle, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmt(v: number, d = 3) { return v.toFixed(d); }
function fmtM(v: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
}

type RAG = "green" | "yellow" | "red";
function tcpiRag(tcpi: number): RAG {
  if (tcpi <= 1.0)  return "green";
  if (tcpi <= 1.10) return "yellow";
  return "red";
}
const RAG_STYLE: Record<RAG, { border: string; bg: string; text: string; badge: string }> = {
  green:  { border: "border-green-500/30",  bg: "bg-green-500/10",  text: "text-green-400",  badge: "bg-green-500/20 text-green-300" },
  yellow: { border: "border-yellow-500/30", bg: "bg-yellow-500/10", text: "text-yellow-400", badge: "bg-yellow-500/20 text-yellow-300" },
  red:    { border: "border-red-500/30",    bg: "bg-red-500/10",    text: "text-red-400",    badge: "bg-red-500/20 text-red-300" },
};

export default function TCPICalculator() {
  const params = useCalcParams();
  const [bac, setBac] = useState(params.bac ?? "");
  const [pv,  setPv]  = useState(params.pv  ?? "");
  const [ev,  setEv]  = useState(params.ev  ?? "");
  const [ac,  setAc]  = useState(params.ac  ?? "");
  const [eac, setEac] = useState(params.eac ?? "");
  const [showRef, setShowRef] = useState(false);

  const p = {
    bac: parseFloat(bac.replace(/,/g, "")) || 0,
    pv:  parseFloat(pv.replace(/,/g, ""))  || 0,
    ev:  parseFloat(ev.replace(/,/g, ""))  || 0,
    ac:  parseFloat(ac.replace(/,/g, ""))  || 0,
    eac: parseFloat(eac.replace(/,/g, "")) || 0,
  };

  const ready    = p.bac > 0 && p.ev >= 0 && p.ac > 0;
  const eacReady = ready && p.eac > 0;
  const pvReady  = p.pv > 0;

  const r = useMemo(() => {
    if (!ready) return null;

    const remainingWork   = p.bac - p.ev;
    const remainingBudget = p.bac - p.ac;
    const overBudget      = remainingBudget <= 0;

    const cpi = p.ev > 0 ? p.ev / p.ac : null;
    const spi = pvReady && p.ev >= 0 ? p.ev / p.pv : null;

    const tcpiBac = !overBudget ? remainingWork / remainingBudget : null;
    const tcpiEac = eacReady && (p.eac - p.ac) !== 0
      ? remainingWork / (p.eac - p.ac)
      : null;

    const eacCpi = cpi && cpi > 0 ? p.bac / cpi : null;

    // EAC method companions (shown when EAC is entered)
    const vac = eacReady ? p.bac - p.eac : null;
    const etc = eacReady ? p.eac - p.ac  : null;

    // SV / CV
    const sv = pvReady ? p.ev - p.pv : null;
    const cv = p.ev - p.ac;

    return { remainingWork, remainingBudget, overBudget, tcpiBac, tcpiEac, cpi, spi, eacCpi, vac, etc, sv, cv };
  }, [ready, eacReady, pvReady, p.bac, p.pv, p.ev, p.ac, p.eac]);

  const ragBac = r?.tcpiBac != null ? tcpiRag(r.tcpiBac) : null;
  const ragEac = r?.tcpiEac != null ? tcpiRag(r.tcpiEac) : null;

  return (
    <>
      <SiteMeta
        title="TCPI Calculator — To-Complete Performance Index | Kojie.works"
        description="Calculate TCPI (To-Complete Performance Index) for EVM projects. TCPI-BAC and TCPI-EAC with SPI, VAC, CPI companion metrics. RAG status and plain-English interpretation. Licensed project controls tool."
        canonical={`${BASE_URL}/tcpi-calculator`}
      />

      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

          {/* Header */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <TrendingUp className="w-3.5 h-3.5 text-primary" />
              Earned Value Management
            </div>
            <h1 className="text-3xl font-bold text-foreground">TCPI Calculator</h1>
            <p className="text-muted-foreground">
              To-Complete Performance Index — answers: "How efficiently must we work on the remaining scope to meet our target?" TCPI ≤ 1.0 is achievable; above 1.0 requires improved performance.
            </p>
          </div>

          {/* Inputs */}
          <div className="rounded-2xl border border-border bg-card p-6 space-y-5">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Project Inputs</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { label: "BAC — Budget at Completion ($)", val: bac, set: setBac, hint: "Total authorized project budget" },
                { label: "EV — Earned Value ($)",          val: ev,  set: setEv,  hint: "BCWP — Budgeted cost of work physically performed" },
                { label: "AC — Actual Cost ($)",           val: ac,  set: setAc,  hint: "ACWP — Actual cost incurred to date" },
                { label: "PV — Planned Value ($) [optional]", val: pv, set: setPv, hint: "BCWS — Enables SPI and Schedule Variance display" },
                { label: "EAC — Estimate at Completion ($) [optional]", val: eac, set: setEac, hint: "Leadership-approved revised estimate. Enables TCPI-EAC, VAC, and ETC." },
              ].map(({ label, val, set, hint }) => (
                <div key={label} className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">{label}</label>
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

          {/* Results */}
          {r && (
            <div className="space-y-4">

              {/* Over-budget critical warning */}
              {r.overBudget && (
                <div className="rounded-2xl border border-red-500/40 bg-red-500/10 px-5 py-4 flex gap-3">
                  <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                  <div className="text-sm text-red-300 space-y-1">
                    <p className="font-semibold text-red-200">AC exceeds BAC — remaining budget is negative ({fmtM(r.remainingBudget)})</p>
                    <p>TCPI-BAC is mathematically undefined when there is no remaining budget. Recovery to BAC is not possible. An approved EAC (revised budget) is required — enter it above to compute TCPI-EAC against the new target.</p>
                  </div>
                </div>
              )}

              {/* TCPI-BAC */}
              {r.tcpiBac != null && ragBac && (
                <div className={`rounded-2xl border ${RAG_STYLE[ragBac].border} ${RAG_STYLE[ragBac].bg} p-6`}>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-wider text-muted-foreground font-mono mb-1">TCPI — BAC Method</p>
                      <p className="text-xs text-muted-foreground mb-2 font-mono">(BAC − EV) ÷ (BAC − AC)</p>
                      <p className={`text-5xl font-bold font-mono ${RAG_STYLE[ragBac].text}`}>{fmt(r.tcpiBac)}</p>
                    </div>
                    <span className={`text-xs font-semibold px-3 py-1 rounded-full shrink-0 ${RAG_STYLE[ragBac].badge}`}>
                      {ragBac === "green" ? "ACHIEVABLE" : ragBac === "yellow" ? "CHALLENGING" : "CRITICAL"}
                    </span>
                  </div>
                  <div className="mt-4 space-y-1 text-sm text-muted-foreground">
                    <p>Remaining Work: <span className="font-mono text-foreground">{fmtM(r.remainingWork)}</span>
                      &nbsp;·&nbsp; Remaining Budget: <span className="font-mono text-foreground">{fmtM(r.remainingBudget)}</span></p>
                    <p className="mt-2">
                      {r.tcpiBac <= 1.0
                        ? `Current CPI (${r.cpi ? fmt(r.cpi, 3) : "—"}) is sufficient. You can complete the remaining scope within the remaining budget without any efficiency improvement.`
                        : r.tcpiBac <= 1.10
                        ? `You must work ${((r.tcpiBac - 1) * 100).toFixed(1)}% more efficiently than to-date. Your current CPI is ${r.cpi ? fmt(r.cpi, 3) : "—"}. Achievable with strong corrective action and clear recovery plan.`
                        : `Recovery to BAC is effectively unachievable. You must work ${((r.tcpiBac - 1) * 100).toFixed(1)}% more efficiently — far above your current CPI of ${r.cpi ? fmt(r.cpi, 3) : "—"}. Escalate: revise EAC and report to sponsor.`}
                    </p>
                  </div>
                </div>
              )}

              {/* TCPI-EAC */}
              {r.tcpiEac != null && ragEac && (
                <div className={`rounded-2xl border ${RAG_STYLE[ragEac].border} ${RAG_STYLE[ragEac].bg} p-6`}>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-wider text-muted-foreground font-mono mb-1">TCPI — EAC Method</p>
                      <p className="text-xs text-muted-foreground mb-2 font-mono">(BAC − EV) ÷ (EAC − AC)</p>
                      <p className={`text-5xl font-bold font-mono ${RAG_STYLE[ragEac].text}`}>{fmt(r.tcpiEac)}</p>
                    </div>
                    <span className={`text-xs font-semibold px-3 py-1 rounded-full shrink-0 ${RAG_STYLE[ragEac].badge}`}>
                      {ragEac === "green" ? "ACHIEVABLE" : ragEac === "yellow" ? "CHALLENGING" : "CRITICAL"}
                    </span>
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">
                    Against the revised EAC of {fmtM(p.eac)}, you need a TCPI of {fmt(r.tcpiEac)} to complete within budget.
                    {r.tcpiEac <= 1.0 ? " The revised estimate provides adequate headroom." : " The revised estimate is still tight — validate assumptions."}
                    {r.vac != null && (
                      <span className={r.vac < 0 ? " VAC: " : " VAC: "}>
                        {" "}Variance at Completion (VAC): <span className={`font-mono font-semibold ${r.vac >= 0 ? "text-green-400" : "text-red-400"}`}>{fmtM(r.vac)}</span>
                      </span>
                    )}
                  </p>
                </div>
              )}

              {/* Supporting metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  r.cpi   != null && { label: "CPI",  value: fmt(r.cpi, 3),  sub: r.cpi >= 1 ? "Under budget" : "Over budget",  color: r.cpi >= 1 ? "text-green-400" : "text-red-400" },
                  r.spi   != null && { label: "SPI",  value: fmt(r.spi, 3),  sub: r.spi >= 1 ? "Ahead of schedule" : "Behind schedule", color: r.spi >= 1 ? "text-green-400" : "text-red-400" },
                  r.eacCpi != null && { label: "EAC (CPI method)", value: fmtM(r.eacCpi), sub: "BAC ÷ CPI forecast",    color: "text-foreground" },
                  r.vac   != null && { label: "VAC",  value: fmtM(r.vac),    sub: "BAC − EAC",                           color: r.vac >= 0 ? "text-green-400" : "text-red-400" },
                  r.etc   != null && { label: "ETC",  value: fmtM(r.etc),    sub: "EAC − AC (cost to complete)",         color: "text-foreground" },
                  r.cv    != null && { label: "CV",   value: fmtM(r.cv),     sub: "EV − AC (cost variance)",             color: r.cv >= 0 ? "text-green-400" : "text-red-400" },
                  r.sv    != null && { label: "SV",   value: fmtM(r.sv),     sub: "EV − PV (schedule variance)",         color: r.sv >= 0 ? "text-green-400" : "text-red-400" },
                  { label: "Remaining Work", value: fmtM(r.remainingWork), sub: "BAC − EV", color: "text-foreground" },
                ].filter(Boolean).map((m: any) => (
                  <div key={m.label} className="rounded-xl border border-border bg-card p-4">
                    <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className={`text-lg font-bold font-mono mt-1 ${m.color}`}>{m.value}</p>
                    <p className="text-[13px] text-muted-foreground mt-0.5">{m.sub}</p>
                  </div>
                ))}
              </div>

              {/* Cross-calculator link: open EAC with same inputs */}
              {ready && r && (() => {
                const qs = new URLSearchParams({ bac, ev, ac });
                if (pv) qs.set("pv", pv);
                if (eac) qs.set("eac", eac);
                return (
                  <a
                    href={`${BASE_URL}/eac-calculator?${qs.toString()}`}
                    className="flex items-center gap-2 w-full rounded-xl border border-primary/20 bg-primary/5 px-5 py-3.5 text-sm font-semibold text-primary hover:bg-primary/10 transition-colors"
                  >
                    <TrendingUp className="w-4 h-4 shrink-0" />
                    <span>Compare all 4 EAC forecasting methods with these values →</span>
                    <span className="ml-auto text-xs font-normal text-muted-foreground">BAC, EV, AC{pv ? ", PV" : ""}{eac ? ", EAC" : ""} pre-filled</span>
                  </a>
                );
              })()}

              {ready && r && (
                <SaveToProject
                  tool="tcpi-calculator"
                  toolLabel="TCPI Calculator"
                  inputs={{ bac: p.bac, pv: p.pv || undefined, ev: p.ev, ac: p.ac, eac: p.eac || undefined }}
                  outputs={{ tcpi_bac: r.tcpiBac, tcpi_eac: r.tcpiEac, cpi: r.cpi, spi: r.spi, vac: r.vac }}
                />
              )}
            </div>
          )}

          {/* Reference */}
          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> TCPI Reference & Interpretation Guide</span>
              {showRef ? <TrendingDown className="w-4 h-4" /> : <TrendingUp className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 space-y-4 text-sm text-muted-foreground border-t border-border pt-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs font-mono border-collapse">
                    <thead><tr className="border-b border-border">
                      <th className="text-left py-2 pr-4 text-foreground">TCPI Range</th>
                      <th className="text-left py-2 pr-4 text-foreground">Interpretation</th>
                      <th className="text-left py-2 text-foreground">Recommended Action</th>
                    </tr></thead>
                    <tbody>
                      {[
                        ["≤ 0.95", "Very achievable", "Current efficiency is more than sufficient"],
                        ["0.95 – 1.00", "Achievable", "Maintain current performance"],
                        ["1.00 – 1.10", "Challenging", "Identify efficiencies; implement corrective action"],
                        ["1.10 – 1.20", "Difficult", "Escalate to PM; reforecast EAC immediately"],
                        ["> 1.20", "Effectively unachievable", "Revise EAC; brief sponsor; change approach"],
                        ["Undefined / Negative", "AC > BAC", "Budget exhausted; EAC revision mandatory"],
                      ].map(([range, interp, action]) => (
                        <tr key={range} className="border-b border-border/40">
                          <td className="py-1.5 pr-4 text-primary">{range}</td>
                          <td className="py-1.5 pr-4">{interp}</td>
                          <td className="py-1.5">{action}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="space-y-1">
                  <p><span className="text-foreground font-semibold">Key formulas:</span></p>
                  <p className="font-mono text-xs">TCPI-BAC = (BAC − EV) ÷ (BAC − AC)</p>
                  <p className="font-mono text-xs">TCPI-EAC = (BAC − EV) ÷ (EAC − AC)</p>
                  <p className="font-mono text-xs">CPI = EV ÷ AC &nbsp;|&nbsp; SPI = EV ÷ PV &nbsp;|&nbsp; VAC = BAC − EAC &nbsp;|&nbsp; ETC = EAC − AC</p>
                </div>
                <p><span className="text-foreground font-semibold">Standard:</span> PMI PMBOK 7th Ed, ANSI/EIA-748. When TCPI-BAC and TCPI-EAC diverge by more than 0.10, the EAC may need re-evaluation. A TCPI &gt; 1.10 with no corrective plan is a reportable variance event under most contracts.</p>
              </div>
            )}
          </div>

        </div>
      </div>
    </>
  );
}
