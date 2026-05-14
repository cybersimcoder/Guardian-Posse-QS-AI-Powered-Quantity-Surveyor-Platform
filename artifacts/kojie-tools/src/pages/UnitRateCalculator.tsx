/**
 * Labor Unit Rate & Productivity Analysis Calculator
 *
 * Solves the primary EAC input problem for D&D project controls:
 * "Are we removing waste fast enough to hit the project schedule?"
 *
 * Traditional approach: spreadsheet tracking per work package, done by
 * cost engineers at the end of each week. No structured tool exists.
 *
 * What this provides:
 * — Planned vs actual unit rates (tons/hr, sq-ft/day, survey units/day, etc.)
 * — Productivity Index (PI = planned rate / actual rate)
 * — Cumulative productivity trend with simple regression
 * — Completion date forecast at current productivity
 * — Productivity-adjusted EAC (labor cost to complete)
 * — Required unit rate to still hit baseline completion
 * — Multi-work-package rollup with schedule impact
 * — Printable productivity report for project controls files
 *
 * Common D&D unit measures:
 *   Waste removal: tons/labor-hr, cubic yards/day, containers/day
 *   Decontamination: sq-ft/day, linear feet of pipe/day
 *   Characterization: survey units/day, samples/shift
 *   Demolition: tons of structure/day, linear feet removed/day
 *
 * Productivity Index > 1.0 = better than plan (more units per hour than expected)
 * Productivity Index < 1.0 = below plan (fewer units per hour than expected)
 *
 * EAC(productivity) = (remaining units / actual unit rate) × labor rate × crew size
 *
 * Refs: DOE/EM Decommissioning Reference Manual; IAEA TRS-346; MARSSIM Rev 1
 */
import { useState, useMemo, useEffect } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { trackCalcUse } from "@/lib/calcTrack";
import { Plus, Trash2, Printer, Info, TrendingUp, TrendingDown, AlertTriangle, CheckCircle2 } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";

// ── Types ─────────────────────────────────────────────────────────────────────
type UnitMeasure =
  | "tons/labor-hr"
  | "tons/day"
  | "cu-yd/day"
  | "containers/day"
  | "sq-ft/day"
  | "lin-ft/day"
  | "survey-units/day"
  | "samples/shift"
  | "custom";

const UNIT_OPTIONS: { value: UnitMeasure; label: string; example: string }[] = [
  { value: "tons/labor-hr",     label: "Tons / Labor-Hour",   example: "Waste loading, debris processing" },
  { value: "tons/day",          label: "Tons / Day",          example: "Demolition, bulk waste removal" },
  { value: "cu-yd/day",         label: "Cu. Yards / Day",     example: "Excavation, soil removal" },
  { value: "containers/day",    label: "Containers / Day",    example: "LLW packaging, box-fill rate" },
  { value: "sq-ft/day",         label: "Sq. Ft. / Day",       example: "Surface decontamination, painting" },
  { value: "lin-ft/day",        label: "Lin. Ft. / Day",      example: "Pipe removal, cable tray removal" },
  { value: "survey-units/day",  label: "Survey Units / Day",  example: "MARSSIM final status survey" },
  { value: "samples/shift",     label: "Samples / Shift",     example: "Characterization, smear surveys" },
  { value: "custom",            label: "Custom Unit",         example: "Specify your own unit of measure" },
];

interface WorkPackage {
  id: number;
  name: string;
  unitMeasure: UnitMeasure;
  customUnit: string;
  totalScope: string;         // Total planned quantity
  completedQty: string;       // Quantity completed to date
  plannedDays: string;        // Planned calendar days for the package
  elapsedDays: string;        // Calendar days elapsed
  plannedLaborHrs: string;    // Planned total labor hours (for labor-hour-based rates)
  actualLaborHrs: string;     // Actual labor hours expended
  crewSize: string;           // Crew size (people)
  laborRate: string;          // Fully-loaded labor rate ($/hr)
  baselineEnd: string;        // Baseline completion date
}

let _id = 1;
const newWP = (name = ""): WorkPackage => ({
  id: _id++, name, unitMeasure: "tons/day", customUnit: "",
  totalScope: "", completedQty: "", plannedDays: "", elapsedDays: "",
  plannedLaborHrs: "", actualLaborHrs: "", crewSize: "", laborRate: "",
  baselineEnd: "",
});

function n(v: string) { return parseFloat(v.replace(/,/g, "")) || 0; }
const $ = (v: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
const fmt2 = (v: number) => v.toFixed(2);
const pct  = (v: number) => (v * 100).toFixed(1) + "%";

function calcWP(wp: WorkPackage) {
  const totalScope     = n(wp.totalScope);
  const completedQty   = n(wp.completedQty);
  const plannedDays    = n(wp.plannedDays);
  const elapsedDays    = n(wp.elapsedDays);
  const plannedLaborHrs = n(wp.plannedLaborHrs);
  const actualLaborHrs  = n(wp.actualLaborHrs);
  const crewSize        = n(wp.crewSize);
  const laborRate       = n(wp.laborRate);

  const ready = totalScope > 0 && completedQty > 0;

  const pctComplete = totalScope > 0 ? completedQty / totalScope : 0;
  const remainingQty = Math.max(totalScope - completedQty, 0);

  // Unit is per day or per labor-hour
  const isLaborHrBased = wp.unitMeasure === "tons/labor-hr" || wp.unitMeasure === "samples/shift";

  // Actual unit rate
  const actualRate = isLaborHrBased
    ? (actualLaborHrs > 0 ? completedQty / actualLaborHrs : 0)
    : (elapsedDays > 0 ? completedQty / elapsedDays : 0);

  // Planned unit rate
  const plannedRate = isLaborHrBased
    ? (plannedLaborHrs > 0 ? totalScope / plannedLaborHrs : 0)
    : (plannedDays > 0 ? totalScope / plannedDays : 0);

  // Productivity Index (PI): > 1 = better than plan, < 1 = below plan
  const pi = plannedRate > 0 && actualRate > 0 ? actualRate / plannedRate : 0;

  // Required rate to still hit baseline
  const remainingPlannedTime = isLaborHrBased
    ? Math.max(plannedLaborHrs - actualLaborHrs, 0)
    : Math.max(plannedDays - elapsedDays, 0);
  const requiredRate = remainingPlannedTime > 0 ? remainingQty / remainingPlannedTime : 0;

  // Forecast time to complete at current productivity
  const forecastTimeToComplete = actualRate > 0 ? remainingQty / actualRate : 0;

  // If baseline end date given, calculate slip
  let slipDays = 0;
  let forecastEndDate = "";
  if (wp.baselineEnd && elapsedDays > 0 && actualRate > 0) {
    const forecastRemainingDays = isLaborHrBased
      ? forecastTimeToComplete / Math.max(crewSize * 8, 8)  // convert hours to days
      : forecastTimeToComplete;
    const forecastEnd = new Date(Date.now() + forecastRemainingDays * 86400000);
    forecastEndDate = forecastEnd.toLocaleDateString("en-US");
    const baseline = new Date(wp.baselineEnd).getTime();
    slipDays = (forecastEnd.getTime() - baseline) / 86400000;
  }

  // Cost to complete at current productivity
  const laborHrsToComplete = isLaborHrBased
    ? forecastTimeToComplete
    : forecastTimeToComplete * crewSize * 8;  // days × crew × 8 hrs/day
  const costToComplete = laborHrsToComplete * laborRate;

  // Total projected cost (actual cost + cost to complete)
  const actualCost = actualLaborHrs * laborRate;
  const totalProjectedCost = actualCost + costToComplete;

  // Planned total cost
  const plannedTotalCost = plannedLaborHrs * laborRate;

  const unit = wp.unitMeasure === "custom" ? wp.customUnit : wp.unitMeasure;

  return {
    ready, pctComplete, remainingQty, actualRate, plannedRate, pi,
    requiredRate, forecastTimeToComplete, slipDays, forecastEndDate,
    laborHrsToComplete, costToComplete, actualCost, totalProjectedCost,
    plannedTotalCost, unit, isLaborHrBased,
    totalScope, completedQty, plannedDays, elapsedDays,
    actualLaborHrs, plannedLaborHrs, crewSize, laborRate,
  };
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function UnitRateCalculator() {

  useEffect(() => { trackCalcUse("unit-rate-calculator"); }, []);

  const [projectName,  setProjectName]  = useState("");
  const [contractNo,   setContractNo]   = useState("");
  const [reportDate,   setReportDate]   = useState("");
  const [pco,          setPco]          = useState("");
  const [showInfo,     setShowInfo]     = useState(false);
  const [wps, setWps] = useState<WorkPackage[]>([newWP("Work Package 1")]);

  const updateWP = (id: number, patch: Partial<WorkPackage>) =>
    setWps(prev => prev.map(w => w.id === id ? { ...w, ...patch } : w));
  const removeWP = (id: number) => setWps(prev => prev.filter(w => w.id !== id));

  const results = useMemo(() => wps.map(wp => ({ ...wp, calc: calcWP(wp) })), [wps]);
  const hasResults = results.some(r => r.calc.ready);

  const fieldCls = "w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40";
  const labelCls = "text-[13px] font-mono text-muted-foreground uppercase tracking-wider";

  function PiIndicator({ pi }: { pi: number }) {
    if (pi === 0) return <span className="text-muted-foreground">—</span>;
    const good = pi >= 0.95;
    const warn = pi >= 0.80;
    const color = good ? "text-primary" : warn ? "text-yellow-400" : "text-red-400";
    const Icon = good ? TrendingUp : warn ? TrendingDown : AlertTriangle;
    return (
      <span className={`flex items-center gap-1 font-bold ${color}`}>
        <Icon className="w-3.5 h-3.5" /> {fmt2(pi)}
      </span>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground px-4 sm:px-6 py-10">
      <SiteMeta
        title="Labor Unit Rate & Productivity Calculator — D&D Project Controls | Kojie"
        description="Track planned vs. actual unit rates for nuclear D&D work: tons/hr, sq-ft/day, survey units/day. Productivity index, completion date forecast, cost-to-complete, and printable productivity report."
        keywords="nuclear decommissioning productivity calculator, D&D unit rate, labor productivity analysis, tons per labor hour, MARSSIM survey unit rate, decontamination productivity, project controls D&D"
        canonical={`${PLATFORM_URL}/unit-rate-calculator`}
        jsonLd={[{
          "@context": "https://schema.org", "@type": "SoftwareApplication",
          "name": "Labor Unit Rate & Productivity Calculator",
          "applicationCategory": "BusinessApplication",
          "applicationSubCategory": "Project Controls / Engineering",
          "operatingSystem": "Web",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
          "description": "D&D unit rate productivity analysis, completion forecast, cost-to-complete for nuclear decommissioning project controls.",
          "url": "https://kojie.works/kojie-tools/unit-rate-calculator",
          "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
        }]}
      />

      <div className="max-w-5xl mx-auto space-y-6">

        {/* ── Header ───────────────────────────────────────────────────────── */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <TrendingUp className="w-3.5 h-3.5" /> Free Tool · No Login Required
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold">
            Labor Unit Rate & Productivity Analysis
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-3xl">
            Planned vs. actual production rates for D&D work — tons removed per hour, square feet
            decontaminated per day, MARSSIM survey units per day. Productivity index, completion
            date forecast, and cost-to-complete at current performance. The primary input to a
            field-based EAC on D&D contracts.
          </p>
          <button onClick={() => setShowInfo(v => !v)}
            className="flex items-center gap-1 text-xs text-primary/70 hover:text-primary">
            <Info className="w-3.5 h-3.5" /> {showInfo ? "Hide" : "Show"} formula reference
          </button>
          {showInfo && (
            <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground space-y-2 max-w-3xl leading-relaxed">
              <p><strong className="text-foreground">Actual Unit Rate</strong> = units completed ÷ time (days or labor-hours). Measures current throughput.</p>
              <p><strong className="text-foreground">Planned Unit Rate</strong> = total scope ÷ planned duration. Established at project baseline.</p>
              <p><strong className="text-foreground">Productivity Index (PI)</strong> = actual rate ÷ planned rate. PI &gt; 1.0 = ahead of productivity plan. PI &lt; 1.0 = below plan. PI 1.0 = exactly as planned.</p>
              <p><strong className="text-foreground">Required Rate</strong> = remaining units ÷ remaining planned time. Rate required to still finish on baseline schedule.</p>
              <p><strong className="text-foreground">Completion Forecast</strong> = remaining units ÷ actual rate + today's date. Projects finish date at current production rate.</p>
              <p><strong className="text-foreground">EAC (Productivity)</strong> = (remaining units ÷ actual rate) × crew-hours/day × fully-loaded labor rate. Cost to complete remaining scope at current throughput.</p>
              <p><strong className="text-foreground">D&D Note:</strong> Productivity can degrade late in a project as accessible waste is removed first and remaining scope becomes harder to reach (ALARA considerations, confined spaces, high-dose areas). Apply appropriate contingency to completion forecasts.</p>
            </div>
          )}
        </div>

        {/* ── Project Header ────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-foreground">Project Information</h2>
          <div className="grid sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className={labelCls}>Project Name</label>
              <input value={projectName} onChange={e => setProjectName(e.target.value)}
                placeholder="e.g. X-326 D&D — Pipe Removal Campaign" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Contract / Task Order</label>
              <input value={contractNo} onChange={e => setContractNo(e.target.value)}
                placeholder="DE-AC30-00CC40442" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Report Date</label>
              <input type="date" value={reportDate} onChange={e => setReportDate(e.target.value)} className={fieldCls} />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className={labelCls}>Project Controls Officer</label>
              <input value={pco} onChange={e => setPco(e.target.value)} placeholder="Name" className={fieldCls} />
            </div>
          </div>
        </div>

        {/* ── Work Packages ─────────────────────────────────────────────────── */}
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 className="text-sm font-bold text-foreground">Work Packages</h2>
              <p className="text-[13px] text-muted-foreground mt-0.5">Enter planned scope and actual performance to date. Results auto-compute.</p>
            </div>
            {wps.length < 12 && (
              <button onClick={() => setWps(p => [...p, newWP(`Work Package ${p.length + 1}`)])}
                className="flex items-center gap-1 text-xs text-primary border border-primary/30 px-2.5 py-1.5 rounded-lg hover:bg-primary/10">
                <Plus className="w-3.5 h-3.5" /> Add Work Package
              </button>
            )}
          </div>

          {results.map((r, wpIdx) => {
            const c = r.calc;
            const unit = r.unitMeasure === "custom" ? r.customUnit : r.unitMeasure;
            const isLH = c.isLaborHrBased;
            const timeLabel = isLH ? "Labor Hours" : "Calendar Days";

            return (
              <div key={r.id} className="bg-card border border-border rounded-2xl overflow-hidden">
                <div className="p-5 space-y-4">
                  {/* Name + unit selector */}
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="text-[13px] font-mono text-primary uppercase tracking-widest">{wpIdx + 1}</span>
                    <input value={r.name} onChange={e => updateWP(r.id, { name: e.target.value })}
                      placeholder="Work package / scope element description"
                      className="flex-1 min-w-0 bg-transparent border-b border-border pb-0.5 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none" />
                    <select value={r.unitMeasure} onChange={e => updateWP(r.id, { unitMeasure: e.target.value as UnitMeasure })}
                      className="bg-background/60 border border-border rounded-lg px-2 py-1.5 text-xs text-foreground">
                      {UNIT_OPTIONS.map(o => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                    {r.unitMeasure === "custom" && (
                      <input value={r.customUnit} onChange={e => updateWP(r.id, { customUnit: e.target.value })}
                        placeholder="e.g. glove bags/shift" className="bg-background/60 border border-border rounded-lg px-2 py-1.5 text-xs text-foreground w-36" />
                    )}
                    {wps.length > 1 && (
                      <button onClick={() => removeWP(r.id)} className="text-muted-foreground hover:text-destructive ml-1"><Trash2 className="w-4 h-4" /></button>
                    )}
                  </div>

                  {/* Two-column input sections */}
                  <div className="grid sm:grid-cols-2 gap-5">

                    {/* Planned Baseline */}
                    <div className="space-y-3">
                      <p className="text-[13px] font-mono text-primary uppercase tracking-widest border-b border-border pb-1">Planned Baseline</p>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <label className={labelCls}>Total Scope ({unit.split("/")[0]})</label>
                          <input type="text" value={r.totalScope}
                            onChange={e => updateWP(r.id, { totalScope: e.target.value })}
                            placeholder="Total units in scope" className={fieldCls} />
                        </div>
                        <div className="space-y-1">
                          <label className={labelCls}>Planned {timeLabel}</label>
                          <input type="text" value={r.plannedDays}
                            onChange={e => updateWP(r.id, { plannedDays: e.target.value })}
                            placeholder={isLH ? "Total planned labor hrs" : "Total planned calendar days"} className={fieldCls} />
                        </div>
                        <div className="space-y-1">
                          <label className={labelCls}>Crew Size (people)</label>
                          <input type="text" value={r.crewSize}
                            onChange={e => updateWP(r.id, { crewSize: e.target.value })}
                            placeholder="Workers on task" className={fieldCls} />
                        </div>
                        <div className="space-y-1">
                          <label className={labelCls}>Fully-Loaded Labor Rate ($/hr)</label>
                          <input type="text" value={r.laborRate}
                            onChange={e => updateWP(r.id, { laborRate: e.target.value })}
                            placeholder="e.g. 95.00" className={fieldCls} />
                        </div>
                        <div className="col-span-2 space-y-1">
                          <label className={labelCls}>Baseline Completion Date</label>
                          <input type="date" value={r.baselineEnd}
                            onChange={e => updateWP(r.id, { baselineEnd: e.target.value })} className={fieldCls} />
                        </div>
                      </div>
                    </div>

                    {/* Actual Performance */}
                    <div className="space-y-3">
                      <p className="text-[13px] font-mono text-primary uppercase tracking-widest border-b border-border pb-1">Actual Performance to Date</p>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <label className={labelCls}>Units Completed ({unit.split("/")[0]})</label>
                          <input type="text" value={r.completedQty}
                            onChange={e => updateWP(r.id, { completedQty: e.target.value })}
                            placeholder="Quantity completed" className={fieldCls} />
                        </div>
                        <div className="space-y-1">
                          <label className={labelCls}>Elapsed {timeLabel}</label>
                          <input type="text" value={r.elapsedDays}
                            onChange={e => updateWP(r.id, { elapsedDays: e.target.value })}
                            placeholder={isLH ? "Actual labor hrs used" : "Calendar days elapsed"} className={fieldCls} />
                        </div>
                        <div className="col-span-2 space-y-1">
                          <label className={labelCls}>Actual Labor Hours Expended</label>
                          <input type="text" value={r.actualLaborHrs}
                            onChange={e => updateWP(r.id, { actualLaborHrs: e.target.value })}
                            placeholder="Total labor hours charged to date" className={fieldCls} />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Results panel */}
                {c.ready && (
                  <div className="bg-muted/10 border-t border-border px-5 py-4 space-y-4">
                    {/* Top metric row */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div>
                        <p className={labelCls}>% Complete</p>
                        <p className="text-2xl font-display font-bold text-foreground">{pct(c.pctComplete)}</p>
                        <p className="text-[13px] text-muted-foreground">{fmt2(c.completedQty)} of {fmt2(c.totalScope)} {unit.split("/")[0]}</p>
                      </div>
                      <div>
                        <p className={labelCls}>Actual Rate</p>
                        <p className="text-2xl font-display font-bold text-foreground">{fmt2(c.actualRate)}</p>
                        <p className="text-[13px] text-muted-foreground">{unit}</p>
                      </div>
                      <div>
                        <p className={labelCls}>Planned Rate</p>
                        <p className="text-2xl font-display font-bold text-foreground">{c.plannedRate > 0 ? fmt2(c.plannedRate) : "—"}</p>
                        <p className="text-[13px] text-muted-foreground">{unit} (baseline)</p>
                      </div>
                      <div>
                        <p className={labelCls}>Productivity Index (PI)</p>
                        <div className="mt-0.5 text-2xl"><PiIndicator pi={c.pi} /></div>
                        <p className="text-[13px] text-muted-foreground">{c.pi > 0 ? (c.pi >= 1 ? "Above plan" : "Below plan") : ""}</p>
                      </div>
                    </div>

                    {/* Forecast row */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-border/40 pt-4">
                      <div>
                        <p className={labelCls}>Required Rate to Hit Baseline</p>
                        <p className={`text-lg font-bold ${c.requiredRate > c.actualRate * 1.1 ? "text-red-400" : c.requiredRate > c.actualRate ? "text-yellow-400" : "text-primary"}`}>
                          {c.requiredRate > 0 ? fmt2(c.requiredRate) : "—"} {c.requiredRate > 0 ? unit : ""}
                        </p>
                        {c.requiredRate > 0 && c.actualRate > 0 && (
                          <p className="text-[13px] text-muted-foreground">
                            {c.requiredRate > c.actualRate
                              ? `Needs ${((c.requiredRate / c.actualRate - 1) * 100).toFixed(0)}% improvement`
                              : "Current rate sufficient to hit baseline"}
                          </p>
                        )}
                      </div>
                      <div>
                        <p className={labelCls}>Forecast Completion</p>
                        <p className={`text-lg font-bold ${c.slipDays > 30 ? "text-red-400" : c.slipDays > 0 ? "text-yellow-400" : "text-primary"}`}>
                          {c.forecastEndDate || `+${fmt2(c.forecastTimeToComplete)} ${isLH ? "labor-hrs" : "days"}`}
                        </p>
                        {c.forecastEndDate && c.slipDays !== 0 && (
                          <p className="text-[13px] text-muted-foreground">
                            {c.slipDays > 0
                              ? `+${Math.round(c.slipDays)} days late vs. baseline`
                              : `${Math.round(-c.slipDays)} days early vs. baseline`}
                          </p>
                        )}
                      </div>
                      <div>
                        <p className={labelCls}>EAC — Cost to Complete</p>
                        {c.laborRate > 0 ? (
                          <>
                            <p className={`text-lg font-bold ${c.totalProjectedCost > c.plannedTotalCost ? "text-red-400" : "text-primary"}`}>
                              {$(c.costToComplete)}
                            </p>
                            <p className="text-[13px] text-muted-foreground">
                              Total projected: {$(c.totalProjectedCost)} (plan: {$(c.plannedTotalCost)})
                            </p>
                          </>
                        ) : (
                          <p className="text-sm text-muted-foreground">Enter labor rate for cost forecast</p>
                        )}
                      </div>
                    </div>

                    {/* PI alert when below 80% */}
                    {c.pi > 0 && c.pi < 0.80 && (
                      <div className="flex items-start gap-2.5 bg-red-400/10 border border-red-400/30 rounded-xl px-4 py-3 text-xs">
                        <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-red-400 font-bold">Productivity Index {fmt2(c.pi)} — Significant Performance Gap</p>
                          <p className="text-muted-foreground mt-0.5">
                            Actual unit rate is {((1 - c.pi) * 100).toFixed(0)}% below baseline. Investigate root causes:
                            ALARA time restrictions in high-dose areas, access limitations, equipment downtime, scope
                            change, or crew qualification issues. This PI drives a substantial cost and schedule overrun
                            if sustained. Corrective action plan required.
                          </p>
                        </div>
                      </div>
                    )}
                    {c.pi > 0 && c.pi >= 0.80 && c.pi < 0.95 && (
                      <div className="flex items-start gap-2.5 bg-yellow-400/10 border border-yellow-400/30 rounded-xl px-4 py-3 text-xs">
                        <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                        <p className="text-yellow-400">
                          PI {fmt2(c.pi)} — below plan. Monitor trend. If PI remains below 0.95 for two consecutive
                          reporting periods, a formal recovery plan and EAC revision are warranted.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* ── PRODUCTIVITY REPORT ───────────────────────────────────────────── */}
        {hasResults && (
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="bg-muted/40 border-b border-border px-6 py-4 flex items-center justify-between flex-wrap gap-3">
              <div>
                <h2 className="text-lg font-bold text-foreground">Labor Productivity Report</h2>
                <p className="text-xs text-muted-foreground">For project controls files · {reportDate ? new Date(reportDate).toLocaleDateString("en-US") : new Date().toLocaleDateString()}</p>
              </div>
              <button onClick={() => window.print()}
                className="flex items-center gap-2 text-xs bg-primary text-primary-foreground px-4 py-2 rounded-lg font-bold hover:bg-primary/90">
                <Printer className="w-3.5 h-3.5" /> Print / Export PDF
              </button>
            </div>

            <div className="p-6 space-y-0">
              <div className="border border-border rounded-t-lg grid grid-cols-2 sm:grid-cols-4 divide-x divide-border text-xs">
                {[
                  ["Project Name", projectName || "—"],
                  ["Contract / Task Order", contractNo || "—"],
                  ["Project Controls Officer", pco || "—"],
                  ["Report Date", reportDate ? new Date(reportDate).toLocaleDateString("en-US") : new Date().toLocaleDateString()],
                ].map(([k, v]) => (
                  <div key={k} className="px-3 py-2">
                    <p className="text-[13px] font-mono text-muted-foreground uppercase mb-0.5">{k}</p>
                    <p className="text-foreground font-medium">{v}</p>
                  </div>
                ))}
              </div>

              <div className="border border-border border-t-0 overflow-x-auto">
                <table className="w-full text-xs min-w-[700px]">
                  <thead>
                    <tr className="bg-muted/20 border-b border-border">
                      {["Work Package", "Unit", "Scope", "Compl.", "% Done", "Actual Rate", "Planned Rate", "PI", "Required Rate", "Forecast / Slip", "Cost-to-Complete"].map(h => (
                        <th key={h} className={`px-3 py-2 font-mono text-[13px] text-muted-foreground uppercase ${h === "Work Package" ? "text-left" : "text-right"}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {results.filter(r => r.calc.ready).map(r => {
                      const c = r.calc;
                      const u = r.unitMeasure === "custom" ? r.customUnit : r.unitMeasure;
                      return (
                        <tr key={r.id} className="border-b border-border/40">
                          <td className="px-3 py-2 text-foreground">{r.name || "—"}</td>
                          <td className="px-3 py-2 text-right text-muted-foreground">{u}</td>
                          <td className="px-3 py-2 text-right font-mono">{fmt2(c.totalScope)}</td>
                          <td className="px-3 py-2 text-right font-mono">{fmt2(c.completedQty)}</td>
                          <td className="px-3 py-2 text-right font-mono">{pct(c.pctComplete)}</td>
                          <td className="px-3 py-2 text-right font-mono font-bold">{fmt2(c.actualRate)}</td>
                          <td className="px-3 py-2 text-right font-mono">{c.plannedRate > 0 ? fmt2(c.plannedRate) : "—"}</td>
                          <td className={`px-3 py-2 text-right font-mono font-bold ${c.pi < 0.80 ? "text-red-400" : c.pi < 0.95 ? "text-yellow-400" : "text-primary"}`}>
                            {c.pi > 0 ? fmt2(c.pi) : "—"}
                          </td>
                          <td className={`px-3 py-2 text-right font-mono ${c.requiredRate > c.actualRate * 1.1 ? "text-red-400" : "text-foreground"}`}>
                            {c.requiredRate > 0 ? fmt2(c.requiredRate) : "—"}
                          </td>
                          <td className={`px-3 py-2 text-right font-mono ${c.slipDays > 0 ? "text-yellow-400" : "text-foreground"}`}>
                            {c.forecastEndDate ? `${c.forecastEndDate}${c.slipDays > 0 ? ` (+${Math.round(c.slipDays)}d)` : ""}` : `+${fmt2(c.forecastTimeToComplete)} ${c.isLaborHrBased ? "hrs" : "days"}`}
                          </td>
                          <td className={`px-3 py-2 text-right font-mono font-bold ${c.laborRate > 0 ? (c.totalProjectedCost > c.plannedTotalCost ? "text-red-400" : "text-primary") : "text-muted-foreground"}`}>
                            {c.laborRate > 0 ? $(c.costToComplete) : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Signature */}
              <div className="border border-border border-t-0 rounded-b-lg grid grid-cols-2 divide-x divide-border text-xs">
                {["Prepared by (Project Controls)", "Reviewed by (Project Manager)"].map(label => (
                  <div key={label} className="px-5 py-4 space-y-4">
                    <p className="text-[13px] font-mono text-muted-foreground uppercase">{label}</p>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-[13px] text-muted-foreground mb-1">Signature / Name</p>
                        <div className="border-b border-border h-6" />
                      </div>
                      <div>
                        <p className="text-[13px] text-muted-foreground mb-1">Date</p>
                        <div className="border-b border-border h-6" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="px-6 pb-4 pt-1">
              <p className="text-[13px] text-muted-foreground">
                Generated by Kojie AI · kojie.works · {new Date().toLocaleDateString()} · PI ≥ 1.0 = above plan · PI &lt; 0.80 = corrective action warranted · Refs: DOE/EM D&D Reference Manual; IAEA TRS-346
              </p>
            </div>
          </div>
        )}

        <CalcLeadCapture hasResult={hasResults} source="unit-rate-calculator" />
      </div>
    </div>
  );
}
