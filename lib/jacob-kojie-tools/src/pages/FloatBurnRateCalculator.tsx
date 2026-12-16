import { useState, useMemo } from "react";
import { Clock, Info, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmt1(v: number) { return v.toFixed(1); }
function fmt2(v: number) { return v.toFixed(2); }

type RAG = "green" | "yellow" | "red";
function floatRag(projectedFloat: number, originalFloat: number): RAG {
  const ratio = originalFloat > 0 ? projectedFloat / originalFloat : 0;
  if (projectedFloat >= 0 && ratio >= 0.5) return "green";
  if (projectedFloat >= 0 && ratio >= 0.2) return "yellow";
  return "red";
}
const RS: Record<RAG, { border: string; bg: string; text: string; badge: string }> = {
  green:  { border: "border-green-500/30",  bg: "bg-green-500/10",  text: "text-green-400",  badge: "bg-green-500/20 text-green-300" },
  yellow: { border: "border-yellow-500/30", bg: "bg-yellow-500/10", text: "text-yellow-400", badge: "bg-yellow-500/20 text-yellow-300" },
  red:    { border: "border-red-500/30",    bg: "bg-red-500/10",    text: "text-red-400",    badge: "bg-red-500/20 text-red-300" },
};

export default function FloatBurnRateCalculator() {
  const params = useCalcParams();
  const [origFloat, setOrigFloat]       = useState(params.orig_float ?? "");
  const [currentFloat, setCurrentFloat] = useState(params.current_float ?? "");
  const [pctComplete, setPctComplete]   = useState(params.pct_complete ?? "");
  const [remainDur, setRemainDur]       = useState(params.remain_dur ?? "");
  const [critThresh, setCritThresh]     = useState(params.crit_thresh ?? "10");
  const [showRef, setShowRef]           = useState(false);

  const p = {
    orig:    parseFloat(origFloat)    || 0,
    current: parseFloat(currentFloat),
    pct:     parseFloat(pctComplete)  || 0,
    remain:  parseFloat(remainDur)    || 0,
    thresh:  parseFloat(critThresh)   ?? 10,
  };
  const ready = p.orig > 0 && !isNaN(p.current) && p.pct > 0 && p.pct <= 100;

  const r = useMemo(() => {
    if (!ready) return null;
    const consumed   = p.orig - p.current;
    const burnPerPct = p.pct > 0 ? consumed / p.pct : 0;   // float days burned per 1% complete
    const remainPct  = 100 - p.pct;
    const projAtComp = p.current - burnPerPct * remainPct;  // projected float at 100%

    // Trend: float days per work day (if remain_dur provided)
    const burnPerDay = p.remain > 0 ? (p.current - projAtComp) / p.remain : null;

    // Days until zero float
    const daysToZero = burnPerDay != null && burnPerDay > 0 ? p.current / burnPerDay : null;

    // Days until near-critical threshold
    const thresh = isNaN(p.thresh) ? 10 : p.thresh;
    const alreadyNearcrit = p.current <= thresh;
    const daysToThresh = burnPerDay != null && burnPerDay > 0 && !alreadyNearcrit
      ? (p.current - thresh) / burnPerDay
      : null;

    // Health
    const rag = floatRag(projAtComp, p.orig);

    return { consumed, burnPerPct, projAtComp, burnPerDay, daysToZero, daysToThresh, alreadyNearcrit, thresh, rag, remainPct };
  }, [ready, p.orig, p.current, p.pct, p.remain, p.thresh]);

  const rag = r?.rag ?? "green";

  return (
    <>
      <SiteMeta
        title="Schedule Float Burn Rate Calculator | Kojie.works"
        description="Track how quickly your project is consuming schedule float. Calculate float burn rate per percent complete, project remaining float at completion, and days to zero float. Licensed project controls tool."
        canonical={`${BASE_URL}/float-burn-rate`}
      />

      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <Clock className="w-3.5 h-3.5 text-primary" />
              Schedule Controls
            </div>
            <h1 className="text-3xl font-bold">Float Burn Rate Calculator</h1>
            <p className="text-muted-foreground">Schedule float is a leading indicator of project health — it's being consumed before problems appear in cost or delivery. This tool tracks how fast you're burning through it and projects how much you'll have left at completion.</p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Schedule Inputs</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { label: "Original Total Float (days)", val: origFloat, set: setOrigFloat, hint: "Float on the controlling path at project baseline" },
                { label: "Current Total Float (days)",  val: currentFloat, set: setCurrentFloat, hint: "Float today on the critical/near-critical path (can be negative)" },
                { label: "Current % Complete",          val: pctComplete, set: setPctComplete, hint: "Physical or schedule % complete today (1–100)" },
                { label: "Remaining Duration (days) [optional]", val: remainDur, set: setRemainDur, hint: "Working days remaining in the schedule. Used to compute daily burn rate." },
                { label: "Near-Critical Threshold (days float)", val: critThresh, set: setCritThresh, hint: "Float level considered near-critical. Default: 10 days. Activities below this are treated as effectively critical for monitoring." },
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

          {r && (
            <div className="space-y-4">
              {/* Main projection */}
              <div className={`rounded-2xl border ${RS[rag].border} ${RS[rag].bg} p-6`}>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-muted-foreground font-mono mb-1">Projected Float at Completion</p>
                    <p className={`text-5xl font-bold font-mono ${RS[rag].text}`}>{fmt1(r.projAtComp)} <span className="text-xl">days</span></p>
                  </div>
                  <span className={`text-xs font-semibold px-3 py-1 rounded-full shrink-0 ${RS[rag].badge}`}>
                    {rag === "green" ? "ADEQUATE" : rag === "yellow" ? "MARGINAL" : r.projAtComp < 0 ? "NEGATIVE" : "CRITICAL"}
                  </span>
                </div>
                <p className="mt-3 text-sm text-muted-foreground">
                  {r.projAtComp >= 0
                    ? `At the current float burn rate of ${fmt2(r.burnPerPct)} days per 1% of progress, you'll arrive at completion with ${fmt1(r.projAtComp)} days of float remaining.`
                    : `At the current burn rate you're projected to go ${Math.abs(r.projAtComp).toFixed(1)} days negative before the project ends. This is a late-delivery signal.`}
                </p>
              </div>

              {/* Near-critical warning */}
              {r.alreadyNearcrit && (
                <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-300 flex gap-2">
                  <Clock className="w-4 h-4 shrink-0 mt-0.5 text-orange-400" />
                  <span><strong>Near-critical:</strong> Current float ({fmt1(p.current)} days) is at or below the {fmt1(r.thresh)}-day threshold. This path should be treated as effectively critical and monitored daily.</span>
                </div>
              )}

              {/* Metric cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "Float Consumed",   value: `${fmt1(r.consumed)} days`, sub: `${fmt2(r.consumed / p.orig * 100)}% of original` },
                  { label: "Burn Rate",        value: `${fmt2(r.burnPerPct)} d/%`, sub: "Float days per % complete" },
                  { label: "Remaining %",      value: `${fmt1(r.remainPct)}%`, sub: "Work still to complete" },
                  r.daysToZero != null && r.daysToZero > 0
                    ? { label: "Days to Zero Float", value: `${fmt1(r.daysToZero)} days`, sub: "At current burn rate (0 float)" }
                    : r.burnPerDay != null
                    ? { label: "Daily Burn Rate", value: `${fmt2(r.burnPerDay)} d/day`, sub: "Schedule float per work day" }
                    : { label: "Daily Burn Rate", value: "—", sub: "Enter remaining duration" },
                  r.daysToThresh != null && r.daysToThresh > 0
                    ? { label: `Days to ≤${fmt1(r.thresh)}-day Float`, value: `${fmt1(r.daysToThresh)} days`, sub: "Days until near-critical threshold" }
                    : r.alreadyNearcrit
                    ? { label: `Near-Critical Status`, value: "NOW", sub: `Already at/below ${fmt1(r.thresh)}-day threshold` }
                    : null,
                ].filter(Boolean).map((m: any) => (
                  <div key={m.label} className="rounded-xl border border-border bg-card p-4">
                    <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className="text-lg font-bold font-mono text-foreground mt-1">{m.value}</p>
                    <p className="text-[13px] text-muted-foreground mt-0.5">{m.sub}</p>
                  </div>
                ))}
              </div>

              <SaveToProject
                tool="float-burn-rate"
                toolLabel="Float Burn Rate Calculator"
                inputs={{ origFloat: p.orig, currentFloat: p.current, pctComplete: p.pct, remainDur: p.remain || undefined, critThresh: r.thresh }}
                outputs={{ projectedFloat: r.projAtComp, burnPerPct: r.burnPerPct, consumed: r.consumed, daysToZero: r.daysToZero ?? undefined, daysToThresh: r.daysToThresh ?? undefined, alreadyNearcrit: r.alreadyNearcrit, ragStatus: r.rag }}
              />
            </div>
          )}

          {/* Reference */}
          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Float Management Reference</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
                <p><span className="text-foreground font-semibold">Total Float</span> is the amount of time a path can be delayed without delaying the project end date. Unlike cost variance, it's a leading indicator — problems show in float before they show in spend.</p>
                <p><span className="text-foreground font-semibold">Float consumption patterns:</span></p>
                <ul className="list-disc list-inside space-y-1 pl-2">
                  <li>Flat float (not decreasing) — healthy; not on the critical path</li>
                  <li>Linear decline — work is progressing but recovery is keeping pace</li>
                  <li>Accelerating decline — schedule risk is compounding; escalate</li>
                  <li>Negative float — project completion date is overrun unless recovery actions taken</li>
                </ul>
                <p><span className="text-foreground font-semibold">Benchmark thresholds:</span> &gt;50% of original float remaining = adequate; 20–50% = watch closely; &lt;20% = escalate to project leadership. Negative float = critical.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
