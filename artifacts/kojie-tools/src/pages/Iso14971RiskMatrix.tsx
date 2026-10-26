import { useState, useMemo, useEffect } from "react";
import SiteMeta from "@/components/SiteMeta";
import { ShieldAlert, Info } from "lucide-react";
import { bridgeIso14971 } from "@/lib/calcDataBridge";

type Sev = 1 | 2 | 3 | 4 | 5;
type Prob = 1 | 2 | 3 | 4 | 5;

const SEVERITY: { v: Sev; label: string; sub: string }[] = [
  { v: 1, label: "Negligible",   sub: "Inconvenience or temporary discomfort" },
  { v: 2, label: "Minor",        sub: "Temporary injury, no medical intervention" },
  { v: 3, label: "Serious",      sub: "Injury requiring medical intervention" },
  { v: 4, label: "Critical",     sub: "Permanent impairment / life-threatening" },
  { v: 5, label: "Catastrophic", sub: "Patient death" },
];

const PROBABILITY: { v: Prob; label: string; sub: string }[] = [
  { v: 1, label: "Improbable", sub: "< 1 × 10⁻⁶ / use" },
  { v: 2, label: "Remote",     sub: "1 × 10⁻⁶ – 1 × 10⁻⁴" },
  { v: 3, label: "Occasional", sub: "1 × 10⁻⁴ – 1 × 10⁻³" },
  { v: 4, label: "Probable",   sub: "1 × 10⁻³ – 1 × 10⁻¹" },
  { v: 5, label: "Frequent",   sub: "> 1 × 10⁻¹ / use" },
];

// ISO 14971 Annex C – three-region risk acceptability matrix
// Returns: "broadly acceptable" | "ALARP" | "intolerable"
function classify(s: Sev, p: Prob): "acceptable" | "alarp" | "intolerable" {
  const score = s * p;
  if (s === 5 && p >= 3) return "intolerable";
  if (s === 4 && p >= 4) return "intolerable";
  if (score >= 15)        return "intolerable";
  if (score >= 6)         return "alarp";
  return "acceptable";
}

const REGION_STYLE = {
  acceptable:  { bg: "bg-emerald-500/15",  border: "border-emerald-500/40",  text: "text-emerald-300",  label: "Broadly Acceptable",  action: "No risk control required beyond good practice. Document rationale." },
  alarp:       { bg: "bg-amber-500/15",    border: "border-amber-500/40",    text: "text-amber-300",    label: "ALARP",               action: "Reduce risk As Low As Reasonably Practicable. Cost / benefit justification required per ISO 14971 §7.4." },
  intolerable: { bg: "bg-rose-500/15",     border: "border-rose-500/40",     text: "text-rose-300",     label: "Intolerable",         action: "Risk control measures REQUIRED before market release. Re-evaluate after mitigation." },
} as const;

export default function Iso14971RiskMatrix() {
  const [sev, setSev]   = useState<Sev>(3);
  const [prob, setProb] = useState<Prob>(3);

  const region  = classify(sev, prob);
  const style   = REGION_STYLE[region];
  const score   = sev * prob;

  // ── Bridge → Guardian Risk Register + Part 11 Assessor ──────────────────
  // Region drives two downstream consumers:
  //   • Guardian QS Risk Register filters intolerable findings into the
  //     program-level register (operational interest = region !== acceptable).
  //   • Part 11 Assessor adds a +5 pt threshold penalty when an intolerable
  //     biomed risk is open (high-risk software cannot ship with material gaps).
  useEffect(() => {
    bridgeIso14971.save({ severity: sev, probability: prob, region, score });
  }, [sev, prob, region, score]);

  const grid = useMemo(() => {
    const rows: { s: Sev; cells: { p: Prob; r: ReturnType<typeof classify> }[] }[] = [];
    ([5, 4, 3, 2, 1] as Sev[]).forEach(s => {
      rows.push({
        s,
        cells: ([1, 2, 3, 4, 5] as Prob[]).map(p => ({ p, r: classify(s, p) })),
      });
    });
    return rows;
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="ISO 14971 Risk Matrix — Medical Device Risk Acceptability"
        description="Licensed ISO 14971:2019 risk evaluation matrix. Severity × probability → broadly acceptable / ALARP / intolerable region with risk control guidance."
        path="/iso-14971-risk-matrix"
      />

      <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
        <header className="space-y-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-emerald-400" />
            <h1 className="text-2xl md:text-3xl font-bold">ISO 14971 Risk Matrix</h1>
          </div>
          <p className="text-sm text-muted-foreground max-w-3xl">
            Medical device risk evaluation per <span className="font-mono text-foreground">ISO 14971:2019</span> §5.5
            and Annex C — severity of harm × probability of occurrence → risk acceptability region.
          </p>
        </header>

        <div className="grid md:grid-cols-2 gap-4">
          {/* SEVERITY */}
          <div className="bg-card border border-border rounded-xl p-4 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Severity of Harm (S)</div>
            <div className="space-y-1.5">
              {SEVERITY.map(o => (
                <button
                  key={o.v}
                  onClick={() => setSev(o.v)}
                  className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                    sev === o.v
                      ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300"
                      : "bg-background border-border text-muted-foreground hover:border-emerald-500/30 hover:text-foreground"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold">S{o.v} · {o.label}</span>
                  </div>
                  <div className="text-[13px] opacity-70 mt-0.5">{o.sub}</div>
                </button>
              ))}
            </div>
          </div>

          {/* PROBABILITY */}
          <div className="bg-card border border-border rounded-xl p-4 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Probability of Occurrence (P)</div>
            <div className="space-y-1.5">
              {PROBABILITY.map(o => (
                <button
                  key={o.v}
                  onClick={() => setProb(o.v)}
                  className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                    prob === o.v
                      ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300"
                      : "bg-background border-border text-muted-foreground hover:border-emerald-500/30 hover:text-foreground"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold">P{o.v} · {o.label}</span>
                  </div>
                  <div className="text-[13px] opacity-70 mt-0.5">{o.sub}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* RESULT */}
        <div className={`rounded-xl border-2 p-5 ${style.bg} ${style.border}`}>
          <div className="flex items-baseline justify-between flex-wrap gap-3">
            <div>
              <div className="text-xs font-mono uppercase tracking-wider opacity-70">Risk Region</div>
              <div className={`text-2xl font-bold ${style.text}`}>{style.label}</div>
            </div>
            <div className="text-right">
              <div className="text-xs font-mono uppercase tracking-wider opacity-70">Risk Score</div>
              <div className={`text-2xl font-bold font-mono ${style.text}`}>{score}</div>
              <div className="text-[13px] opacity-60 font-mono">S{sev} × P{prob}</div>
            </div>
          </div>
          <div className={`text-sm mt-3 ${style.text} opacity-90`}>{style.action}</div>
        </div>

        {/* MATRIX */}
        <div className="bg-card border border-border rounded-xl p-4 overflow-x-auto">
          <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-3">5 × 5 Acceptability Matrix</div>
          <table className="w-full text-xs">
            <thead>
              <tr>
                <th className="p-1.5 text-left text-muted-foreground font-mono">S ↓ / P →</th>
                {[1, 2, 3, 4, 5].map(p => (
                  <th key={p} className="p-1.5 text-center text-muted-foreground font-mono">P{p}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.map(row => (
                <tr key={row.s}>
                  <td className="p-1.5 font-mono text-muted-foreground">S{row.s}</td>
                  {row.cells.map(cell => {
                    const cs = REGION_STYLE[cell.r];
                    const isSelected = row.s === sev && cell.p === prob;
                    return (
                      <td key={cell.p} className="p-1">
                        <button
                          onClick={() => { setSev(row.s); setProb(cell.p); }}
                          className={`w-full h-10 rounded border ${cs.bg} ${cs.border} ${cs.text} font-mono text-xs font-bold transition-all ${
                            isSelected ? "ring-2 ring-foreground" : "hover:opacity-80"
                          }`}
                        >
                          {row.s * cell.p}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap gap-3 mt-3 text-[13px]">
            {(["acceptable", "alarp", "intolerable"] as const).map(k => (
              <div key={k} className="flex items-center gap-1.5">
                <div className={`w-3 h-3 rounded ${REGION_STYLE[k].bg} ${REGION_STYLE[k].border} border`} />
                <span className={REGION_STYLE[k].text}>{REGION_STYLE[k].label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-card/50 border border-border rounded-xl p-4 text-xs text-muted-foreground space-y-1">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <span className="text-foreground font-semibold">Standard reference:</span> ISO 14971:2019 — Medical
              devices — Application of risk management to medical devices. Annex C provides examples of risk
              acceptability matrices; the actual thresholds must be defined in your organization&apos;s Risk Management
              Plan (RMP) per §4.4.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
