import { useState, useMemo } from "react";
import { TrendingUp, TrendingDown, Minus, CheckCircle2, AlertTriangle, Info } from "lucide-react";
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
  if (tcpi <= 1.0) return "green";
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
  const [ev,  setEv]  = useState(params.ev  ?? "");
  const [ac,  setAc]  = useState(params.ac  ?? "");
  const [eac, setEac] = useState(params.eac ?? "");
  const [showRef, setShowRef] = useState(false);

  const p = {
    bac: parseFloat(bac.replace(/,/g,"")) || 0,
    ev:  parseFloat(ev.replace(/,/g,""))  || 0,
    ac:  parseFloat(ac.replace(/,/g,""))  || 0,
    eac: parseFloat(eac.replace(/,/g,"")) || 0,
  };

  const ready = p.bac > 0 && p.ev > 0 && p.ac > 0;
  const eacReady = ready && p.eac > 0;

  const r = useMemo(() => {
    if (!ready) return null;
    const remainingWork  = p.bac - p.ev;
    const remainingBudget = p.bac - p.ac;
    const tcpiBac  = remainingBudget > 0 ? remainingWork / remainingBudget : 0;
    const cpi      = p.ev / p.ac;
    const eacCpi   = p.bac / cpi;

    const tcpiEac  = eacReady && (p.eac - p.ac) !== 0
      ? remainingWork / (p.eac - p.ac)
      : null;

    return { remainingWork, remainingBudget, tcpiBac, cpi, eacCpi, tcpiEac };
  }, [ready, p.bac, p.ev, p.ac, p.eac, eacReady]);

  const ragBac = r ? tcpiRag(r.tcpiBac) : null;
  const ragEac = r?.tcpiEac != null ? tcpiRag(r.tcpiEac) : null;

  const saveData = ready && r ? {
    tool: "TCPI Calculator",
    inputs: { bac: p.bac, ev: p.ev, ac: p.ac, eac: p.eac || undefined },
    outputs: { tcpi_bac: r.tcpiBac, tcpi_eac: r.tcpiEac, cpi: r.cpi },
  } : null;

  return (
    <>
      <SiteMeta
        title="TCPI Calculator — To-Complete Performance Index | Kojie.works"
        description="Calculate TCPI (To-Complete Performance Index) for EVM projects. TCPI-BAC and TCPI-EAC methods with plain-English interpretation and RAG status. Free project controls tool."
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
              To-Complete Performance Index — answers the question: "How efficiently must we work on the remaining scope to meet our target?" A TCPI ≤ 1.0 is achievable; above 1.0 requires improved performance.
            </p>
          </div>

          {/* Inputs */}
          <div className="rounded-2xl border border-border bg-card p-6 space-y-5">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Project Inputs</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { label: "BAC — Budget at Completion ($)", val: bac, set: setBac, hint: "Total authorized project budget" },
                { label: "EV — Earned Value ($)",          val: ev,  set: setEv,  hint: "Budgeted cost of work performed" },
                { label: "AC — Actual Cost ($)",           val: ac,  set: setAc,  hint: "Actual cost incurred to date" },
                { label: "EAC — Estimate at Completion ($) [optional]", val: eac, set: setEac, hint: "Leadership-approved revised estimate. Used for TCPI-EAC." },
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
          {r && ragBac && (
            <div className="space-y-4">
              {/* TCPI-BAC */}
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
                  <p>Remaining Work: <span className="font-mono text-foreground">{fmtM(r.remainingWork)}</span></p>
                  <p>Remaining Budget: <span className="font-mono text-foreground">{fmtM(r.remainingBudget)}</span></p>
                  <p className="mt-2 text-sm">
                    {r.tcpiBac <= 1.0
                      ? `You can finish the remaining work within the remaining budget, even if your current CPI (${fmt(r.cpi, 2)}) stays flat. The target is achievable.`
                      : r.tcpiBac <= 1.10
                      ? `You must work ${((r.tcpiBac - 1) * 100).toFixed(1)}% more efficiently than to-date to finish within BAC. Achievable with strong corrective action.`
                      : `Recovery to BAC is very unlikely. You must work ${((r.tcpiBac - 1) * 100).toFixed(1)}% more efficiently — significantly better than your current CPI of ${fmt(r.cpi, 2)}. Consider revising EAC.`}
                  </p>
                </div>
              </div>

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
                    If the revised EAC of {fmtM(p.eac)} is approved, you need a TCPI of {fmt(r.tcpiEac)} to finish within it.
                    {r.tcpiEac <= 1.0 ? " The revised estimate provides adequate headroom." : " The revised estimate is still tight — consider further buffer."}
                  </p>
                </div>
              )}

              {/* Supporting metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "Current CPI",  value: fmt(r.cpi, 3),          sub: r.cpi >= 1 ? "Under budget" : "Over budget" },
                  { label: "EAC (CPI)",    value: fmtM(r.eacCpi),         sub: "BAC ÷ CPI forecast" },
                  { label: "Remaining Work", value: fmtM(r.remainingWork), sub: "BAC − EV" },
                  { label: "Remaining Budget", value: fmtM(r.remainingBudget), sub: "BAC − AC" },
                ].map(m => (
                  <div key={m.label} className="rounded-xl border border-border bg-card p-4">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className="text-lg font-bold font-mono text-foreground mt-1">{m.value}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{m.sub}</p>
                  </div>
                ))}
              </div>

              {saveData && (
                <SaveToProject
                  tool="tcpi-calculator"
                  toolLabel="TCPI Calculator"
                  inputs={{ bac: p.bac, ev: p.ev, ac: p.ac, eac: p.eac || undefined }}
                  outputs={{ tcpi_bac: r!.tcpiBac, tcpi_eac: r!.tcpiEac, cpi: r!.cpi }}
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
                        ["≤ 0.95", "Very achievable", "Current efficiency more than sufficient"],
                        ["0.95 – 1.00", "Achievable", "Maintain current performance"],
                        ["1.00 – 1.10", "Challenging", "Identify and implement efficiencies"],
                        ["1.10 – 1.20", "Difficult", "Escalate to PM; reforecast EAC"],
                        ["> 1.20", "Effectively unachievable", "Revise EAC; report to sponsor"],
                      ].map(([r, i, a]) => (
                        <tr key={r} className="border-b border-border/40">
                          <td className="py-1.5 pr-4 text-primary">{r}</td>
                          <td className="py-1.5 pr-4">{i}</td>
                          <td className="py-1.5">{a}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p><span className="text-foreground font-semibold">Standard:</span> PMI PMBOK 7th Ed, ANSI/EIA-748. Note: if TCPI-BAC and TCPI-EAC diverge significantly, the EAC may need revision.</p>
              </div>
            )}
          </div>

        </div>
      </div>
    </>
  );
}
