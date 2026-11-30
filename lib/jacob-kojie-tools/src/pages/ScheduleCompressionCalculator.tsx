import { useState, useMemo } from "react";
import { Zap, Info, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmtM(v: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
}
function fmt1(v: number) { return v.toFixed(1); }

export default function ScheduleCompressionCalculator() {
  const params = useCalcParams();
  const [mode, setMode] = useState<"crash" | "fasttrack">("crash");

  // Crashing inputs
  const [origDur, setOrigDur]           = useState(params.orig_dur ?? "");
  const [targetDur, setTargetDur]       = useState(params.target_dur ?? "");
  const [crashPerDay, setCrashPerDay]   = useState(params.crash_per_day ?? "");
  const [crashLimit, setCrashLimit]     = useState(params.crash_limit ?? "");
  const [origCost, setOrigCost]         = useState(params.orig_cost ?? "");
  const [indirectRate, setIndirectRate] = useState(params.indirect_rate ?? "");

  // Fast-tracking inputs
  const [ftActivities, setFtActivities] = useState(params.ft_activities ?? "");
  const [ftPctOverlap, setFtPctOverlap] = useState(params.ft_overlap ?? "");
  const [ftRework, setFtRework]         = useState(params.ft_rework ?? "25");

  const [showRef, setShowRef] = useState(false);

  const pC = {
    orig:     parseFloat(origDur)    || 0,
    target:   parseFloat(targetDur)  || 0,
    cpdDay:   parseFloat(crashPerDay) || 0,
    limit:    parseFloat(crashLimit) || 0,
    oCost:    parseFloat(origCost.replace(/,/g,"")) || 0,
    indirect: parseFloat(indirectRate.replace(/,/g,"")) || 0,
  };
  const pFT = {
    activities: parseFloat(ftActivities) || 0,
    overlap:    parseFloat(ftPctOverlap) / 100 || 0,
    rework:     parseFloat(ftRework) / 100 || 0,
  };

  const rCrash = useMemo(() => {
    if (mode !== "crash" || pC.orig <= 0 || pC.target <= 0) return null;
    const needed  = pC.orig - pC.target;
    if (needed <= 0) return { needed: 0, achievable: true, daysCrashed: 0, crashCost: 0, indirectSavings: 0, netCostImpact: 0, totalCost: pC.oCost, limitHit: false, hasIndirect: false };
    const maxCrash    = pC.limit > 0 ? Math.min(needed, pC.limit) : needed;
    const achievable  = maxCrash >= needed;
    const daysCrashed = achievable ? needed : maxCrash;
    const crashCost   = daysCrashed * pC.cpdDay;
    const indirectSavings = pC.indirect > 0 ? daysCrashed * pC.indirect : 0;
    const netCostImpact   = crashCost - indirectSavings;   // negative = crashing saves money overall
    const totalCost   = pC.oCost + netCostImpact;
    const hasIndirect = pC.indirect > 0;
    return { needed, achievable, daysCrashed, crashCost, indirectSavings, netCostImpact, totalCost, limitHit: !achievable, hasIndirect };
  }, [mode, pC.orig, pC.target, pC.cpdDay, pC.limit, pC.oCost, pC.indirect]);

  const rFT = useMemo(() => {
    if (mode !== "fasttrack" || pFT.activities <= 0 || pFT.overlap <= 0) return null;
    const savedDays     = pFT.activities * pFT.overlap;         // days compressed
    const reworkRisk    = savedDays * pFT.rework;               // days potentially lost to rework
    const netSaved      = savedDays - reworkRisk;
    const riskLevel     = pFT.rework > 0.30 ? "High" : pFT.rework > 0.15 ? "Medium" : "Low";
    return { savedDays, reworkRisk, netSaved, riskLevel };
  }, [mode, pFT.activities, pFT.overlap, pFT.rework]);

  return (
    <>
      <SiteMeta
        title="Schedule Compression Calculator — Crashing vs Fast-Tracking | Kojie.works"
        description="Calculate schedule crashing cost and fast-tracking risk trade-offs. Determine how many days you can compress, the additional cost, and net schedule gain. Licensed project controls tool."
        canonical={`${BASE_URL}/schedule-compression`}
      />

      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <Zap className="w-3.5 h-3.5 text-primary" />
              Schedule Controls
            </div>
            <h1 className="text-3xl font-bold">Schedule Compression Estimator</h1>
            <p className="text-muted-foreground">Two strategies: <strong>Crashing</strong> adds resources (costs money, reduces risk) and <strong>Fast-Tracking</strong> overlaps activities (free but adds rework risk). Use this tool to quantify the trade-off.</p>
          </div>

          {/* Mode selector */}
          <div className="flex gap-2">
            {(["crash", "fasttrack"] as const).map(m => (
              <button key={m} onClick={() => setMode(m)}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${mode === m ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}>
                {m === "crash" ? "Crashing" : "Fast-Tracking"}
              </button>
            ))}
          </div>

          {mode === "crash" && (
            <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Crashing Inputs</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { label: "Original Duration (days)", val: origDur, set: setOrigDur, hint: "Current project or activity duration" },
                  { label: "Target Duration (days)", val: targetDur, set: setTargetDur, hint: "Required completion in days" },
                  { label: "Direct Crash Cost per Day ($)", val: crashPerDay, set: setCrashPerDay, hint: "Additional daily DIRECT cost to compress (overtime, equipment, extra crew)" },
                  { label: "Daily Indirect Cost Rate ($/day) [optional]", val: indirectRate, set: setIndirectRate, hint: "Site overhead saved per day compressed: site mgmt, equipment rental, insurance, temp facilities. On major decom/construction sites this often exceeds direct crash cost." },
                  { label: "Maximum Crashable Days", val: crashLimit, set: setCrashLimit, hint: "Technical limit (optional). Leave blank if unlimited." },
                  { label: "Original Project Cost ($)", val: origCost, set: setOrigCost, hint: "Total cost before crashing (for total cost calculation)" },
                ].map(({ label, val, set, hint }) => (
                  <div key={label} className="space-y-1">
                    <label className="text-sm font-medium">{label}</label>
                    <p className="text-xs text-muted-foreground">{hint}</p>
                    <input value={val} onChange={e => set(e.target.value)} placeholder="0"
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {mode === "fasttrack" && (
            <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Fast-Tracking Inputs</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { label: "Duration of Activities to Overlap (days)", val: ftActivities, set: setFtActivities, hint: "Sum of durations of sequential activities you will run in parallel" },
                  { label: "Overlap % (how much to parallelize)", val: ftPctOverlap, set: setFtPctOverlap, hint: "e.g. 50 = run next activity 50% concurrently with predecessor" },
                  { label: "Estimated Rework Risk (%)", val: ftRework, set: setFtRework, hint: "% of time savings likely lost to rework (industry default: 25%). 10–15% = low, 25–40% = medium, 40%+ = high risk" },
                ].map(({ label, val, set, hint }) => (
                  <div key={label} className="space-y-1">
                    <label className="text-sm font-medium">{label}</label>
                    <p className="text-xs text-muted-foreground">{hint}</p>
                    <input value={val} onChange={e => set(e.target.value)} placeholder="0"
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Crashing results */}
          {rCrash && mode === "crash" && (
            <div className="space-y-4">
              <div className={`rounded-2xl border p-6 ${rCrash.achievable ? "border-green-500/30 bg-green-500/10" : "border-yellow-500/30 bg-yellow-500/10"}`}>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-muted-foreground font-mono mb-1">Days Compressed</p>
                    <p className={`text-5xl font-bold font-mono ${rCrash.achievable ? "text-green-400" : "text-yellow-400"}`}>{fmt1(rCrash.daysCrashed)} <span className="text-xl">days</span></p>
                  </div>
                  <span className={`text-xs font-semibold px-3 py-1 rounded-full shrink-0 ${rCrash.achievable ? "bg-green-500/20 text-green-300" : "bg-yellow-500/20 text-yellow-300"}`}>
                    {rCrash.achievable ? "TARGET ACHIEVABLE" : "PARTIAL RECOVERY"}
                  </span>
                </div>
                {rCrash.limitHit && (
                  <div className="mt-3 flex items-center gap-2 text-yellow-400 text-sm">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Technical crash limit reached at {pC.limit} days. You can only recover {fmt1(rCrash.daysCrashed)} of the {fmt1(rCrash.needed)} days needed.</span>
                  </div>
                )}
              </div>
              {rCrash.hasIndirect && rCrash.netCostImpact <= 0 && (
                <div className="rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-300 flex gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-green-400" />
                  <span>Indirect savings ({fmtM(rCrash.indirectSavings)}) exceed the direct crash cost ({fmtM(rCrash.crashCost)}). Crashing this schedule is <strong>cost-neutral or beneficial overall</strong> — site overhead savings offset the premium labor and equipment cost.</span>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { label: "Direct Crash Cost",  value: fmtM(rCrash.crashCost),  sub: `${fmt1(rCrash.daysCrashed)} days × ${fmtM(pC.cpdDay)}/day`, color: "text-foreground" },
                  ...(rCrash.hasIndirect ? [
                    { label: "Indirect Savings",   value: fmtM(rCrash.indirectSavings), sub: `${fmt1(rCrash.daysCrashed)} days × ${fmtM(pC.indirect)}/day site overhead`, color: "text-green-400" },
                    { label: "Net Cost Impact",    value: fmtM(rCrash.netCostImpact),  sub: rCrash.netCostImpact <= 0 ? "Net savings!" : "Net additional cost", color: rCrash.netCostImpact <= 0 ? "text-green-400" : "text-red-400" },
                  ] : []),
                  ...(pC.oCost > 0 ? [{ label: "New Total Cost", value: fmtM(rCrash.totalCost), sub: rCrash.hasIndirect ? "With net crashing impact" : `+${fmt1(rCrash.crashCost/pC.oCost*100)}% over original`, color: "text-foreground" }] : []),
                  { label: "Direct Cost / Day Saved", value: fmtM(pC.cpdDay), sub: "Per calendar day compressed (direct only)", color: "text-foreground" },
                ].map(m => (
                  <div key={m.label} className="rounded-xl border border-border bg-card p-4">
                    <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className={`text-xl font-bold font-mono mt-1 ${(m as any).color ?? "text-foreground"}`}>{m.value}</p>
                    <p className="text-[13px] text-muted-foreground mt-0.5">{m.sub}</p>
                  </div>
                ))}
              </div>
              <SaveToProject
                tool="schedule-compression"
                toolLabel="Schedule Compression Estimator"
                inputs={{ mode: "crash", origDur: pC.orig, targetDur: pC.target, crashPerDay: pC.cpdDay, indirectRate: pC.indirect, crashLimit: pC.limit, origCost: pC.oCost }}
                outputs={{ daysCrashed: rCrash.daysCrashed, crashCost: rCrash.crashCost, indirectSavings: rCrash.indirectSavings, netCostImpact: rCrash.netCostImpact, totalCost: rCrash.totalCost, achievable: rCrash.achievable }}
              />
            </div>
          )}

          {/* Fast-tracking results */}
          {rFT && mode === "fasttrack" && (
            <div className="space-y-4">
              <div className={`rounded-2xl border p-6 ${rFT.riskLevel === "Low" ? "border-green-500/30 bg-green-500/10" : rFT.riskLevel === "Medium" ? "border-yellow-500/30 bg-yellow-500/10" : "border-red-500/30 bg-red-500/10"}`}>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-muted-foreground font-mono mb-1">Net Schedule Gain</p>
                    <p className={`text-5xl font-bold font-mono ${rFT.riskLevel === "Low" ? "text-green-400" : rFT.riskLevel === "Medium" ? "text-yellow-400" : "text-red-400"}`}>{fmt1(rFT.netSaved)} <span className="text-xl">days</span></p>
                  </div>
                  <span className={`text-xs font-semibold px-3 py-1 rounded-full shrink-0 ${rFT.riskLevel === "Low" ? "bg-green-500/20 text-green-300" : rFT.riskLevel === "Medium" ? "bg-yellow-500/20 text-yellow-300" : "bg-red-500/20 text-red-300"}`}>
                    {rFT.riskLevel.toUpperCase()} REWORK RISK
                  </span>
                </div>
                <p className="mt-3 text-sm text-muted-foreground">
                  Gross compression of {fmt1(rFT.savedDays)} days, less {fmt1(rFT.reworkRisk)} days expected rework. Net gain: {fmt1(rFT.netSaved)} days.
                  {rFT.riskLevel === "High" ? " High rework risk — validate interfaces carefully and consider crashing as a lower-risk alternative." : ""}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: "Gross Compression",  value: `${fmt1(rFT.savedDays)} days`, sub: "Before rework allowance" },
                  { label: "Rework Allowance",   value: `${fmt1(rFT.reworkRisk)} days`, sub: `At ${pFT.rework*100}% rework rate` },
                  { label: "Net Schedule Gain",  value: `${fmt1(rFT.netSaved)} days`, sub: "Realistic gain" },
                ].map(m => (
                  <div key={m.label} className="rounded-xl border border-border bg-card p-4">
                    <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className="text-xl font-bold font-mono text-foreground mt-1">{m.value}</p>
                    <p className="text-[13px] text-muted-foreground mt-0.5">{m.sub}</p>
                  </div>
                ))}
              </div>
              <SaveToProject
                tool="schedule-compression"
                toolLabel="Schedule Compression Estimator"
                inputs={{ mode: "fast-track", activities: pFT.activities, overlapPct: pFT.overlap * 100, reworkPct: pFT.rework * 100 }}
                outputs={{ grossCompression: rFT.savedDays, reworkAllowance: rFT.reworkRisk, netScheduleGain: rFT.netSaved, riskLevel: rFT.riskLevel }}
              />
            </div>
          )}

          {/* Reference */}
          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Crashing vs Fast-Tracking Guide</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-foreground font-semibold mb-1">Crashing</p>
                    <ul className="list-disc list-inside space-y-1 pl-1">
                      <li>Add resources to shorten duration</li>
                      <li>Always costs additional money</li>
                      <li>Does not increase scope risk</li>
                      <li>Apply only to critical path</li>
                      <li>Has a technical minimum duration limit</li>
                    </ul>
                  </div>
                  <div>
                    <p className="text-foreground font-semibold mb-1">Fast-Tracking</p>
                    <ul className="list-disc list-inside space-y-1 pl-1">
                      <li>Overlap sequential activities</li>
                      <li>No direct additional cost</li>
                      <li>Increases rework and coordination risk</li>
                      <li>Apply to activities with design/data dependencies</li>
                      <li>Can cause net schedule loss if rework is severe</li>
                    </ul>
                  </div>
                </div>
                <p><span className="text-foreground">Best practice:</span> Start with fast-tracking on lower-risk interfaces, then crash the remaining gap. Document your assumptions for the baseline change log. Source: PMI PMBOK 7th Ed.</p>
              </div>
            )}
          </div>

        </div>
      </div>
    </>
  );
}
