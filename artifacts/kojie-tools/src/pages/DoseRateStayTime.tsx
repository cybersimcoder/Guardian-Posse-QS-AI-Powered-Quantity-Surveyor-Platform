/**
 * Dose Rate Survey, Stay Time & Radiological Area Posting Calculator
 *
 * The most-frequently-used calculation in Health Physics field work.
 * Performed before every job in every radiation area — currently done
 * mentally or with a pocket calculator and documented on paper.
 *
 * This tool solves:
 *  1. Inverse Square Law: D₂ = D₁ × (r₁ / r₂)²
 *  2. Stay Time: t_max = dose_budget / dose_rate
 *  3. 10 CFR 835.603 / 10 CFR 20 Area Posting (by dose rate at 30 cm)
 *  4. Multi-location combined dose for a single job
 *  5. Annual dose fraction and remaining budget
 *  6. Printable stay time authorization sheet
 *
 * Refs: 10 CFR 835.603; 10 CFR 835.202; DOE-STD-1098-2008
 *       Annual dose limit: 5,000 mrem TED (10 CFR 835.202)
 */
import { useState, useMemo, useEffect } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import { trackCalcUse } from "@/lib/calcTrack";
import {
  AlertTriangle, CheckCircle2, Printer, Info,
  Plus, Trash2, ShieldAlert, Clock, Activity, ArrowRight,
} from "lucide-react";
import { openNuclearReport } from "@/lib/openNuclearReport";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import { bridgeDoseRate } from "@/lib/calcDataBridge";

const BASE = import.meta.env.BASE_URL as string;

// ── Posting Thresholds — 10 CFR 835.603 ──────────────────────────────────────
// Radiation Area and High Radiation Area thresholds: 30 cm from accessible surface.
// Very High Radiation Area threshold: 500 rad/hr measured at 1 METER from the source
// per 10 CFR 835.603(a)(3) — different reference distance than RA/HRA.
const POSTING_LEVELS = [
  {
    id: "uncontrolled",
    label: "No Posting Required",
    sublabel: "< 5 mrem/hr at 30 cm",
    threshold: 0,
    maxRate: 5,
    color: "text-primary",
    bg: "bg-primary/5 border-primary/20",
    sign: null,
    ref: "Below 10 CFR 835 threshold",
  },
  {
    id: "radiation_area",
    label: "RADIATION AREA",
    sublabel: "≥ 5 mrem/hr but < 100 mrem/hr at 30 cm",
    threshold: 5,
    maxRate: 100,
    color: "text-yellow-400",
    bg: "bg-yellow-400/5 border-yellow-400/20",
    sign: "Magenta & Yellow — CAUTION RADIATION AREA",
    ref: "10 CFR 835.603(a)(1)",
  },
  {
    id: "high_radiation",
    label: "HIGH RADIATION AREA",
    sublabel: "≥ 100 mrem/hr but < 500 rad/hr at 30 cm",
    threshold: 100,
    maxRate: 500000,
    color: "text-orange-400",
    bg: "bg-orange-400/5 border-orange-400/20",
    sign: "Magenta — DANGER HIGH RADIATION AREA · Dose alarming dosimeter required",
    ref: "10 CFR 835.603(a)(2) — continuous communication or direct observation required",
  },
  {
    id: "very_high",
    label: "VERY HIGH RADIATION AREA",
    sublabel: "≥ 500 rad/hr at 1 m from source (lethal potential)",
    threshold: 500000,
    maxRate: Infinity,
    color: "text-red-400",
    bg: "bg-red-400/10 border-red-400/30",
    sign: "Magenta — GRAVE DANGER VERY HIGH RADIATION AREA · Physical barriers required",
    ref: "10 CFR 835.603(a)(3) — 500 rad/hr at 1 m; physical controls to prevent inadvertent entry required",
  },
];

function getPosting(rateAt30cm: number) {
  if (rateAt30cm >= 500000) return POSTING_LEVELS[3];
  if (rateAt30cm >= 100)    return POSTING_LEVELS[2];
  if (rateAt30cm >= 5)      return POSTING_LEVELS[1];
  return POSTING_LEVELS[0];
}

// ── Dose rate units ───────────────────────────────────────────────────────────
const RATE_UNITS: { label: string; toMremHr: number }[] = [
  { label: "mrem/hr",  toMremHr: 1       },
  { label: "mR/hr",    toMremHr: 1       },  // ≈ 1 mR/hr = 1 mrem/hr for gamma
  { label: "µSv/hr",   toMremHr: 0.1     },  // 1 µSv = 0.1 mrem
  { label: "mSv/hr",   toMremHr: 100     },  // 1 mSv = 100 mrem
  { label: "R/hr",     toMremHr: 1000    },
  { label: "rad/hr",   toMremHr: 1000    },
  { label: "Gy/hr",    toMremHr: 100000  },  // 1 Gy = 100 rad = 100,000 mrem
];

// ── Distance units ────────────────────────────────────────────────────────────
const DIST_UNITS: { label: string; toCm: number }[] = [
  { label: "cm", toCm: 1   },
  { label: "ft", toCm: 30.48 },
  { label: "in", toCm: 2.54  },
  { label: "m",  toCm: 100  },
];

// ── Dose limit sources ────────────────────────────────────────────────────────
const ANNUAL_LIMITS = [
  { label: "DOE 5,000 mrem/yr (10 CFR 835.202 — occupational TED)", value: 5000 },
  { label: "NRC 5,000 mrem/yr (10 CFR 20.1201 — occupational)",      value: 5000 },
  { label: "Extremity 50,000 mrem/yr (10 CFR 835.202(a)(3))",        value: 50000 },
  { label: "Skin / Shallow Dose 50,000 mrem/yr",                      value: 50000 },
  { label: "Lens of Eye 15,000 mrem/yr",                              value: 15000 },
  { label: "Site ALARA Action Level — 100 mrem/yr",                   value: 100 },
  { label: "Site ALARA Action Level — 500 mrem/yr",                   value: 500 },
  { label: "Custom",                                                   value: 0   },
];

// ── Types ─────────────────────────────────────────────────────────────────────
interface WorkLocation {
  id: number;
  name: string;
  distValue: string;
  distUnit: number;        // index into DIST_UNITS
  useISL: boolean;         // if false, manual dose rate entry
  manualRate: string;      // mrem/hr
  manualRateUnit: number;  // index into RATE_UNITS
  durationMin: string;
}

let _wid = 1;
const newLoc = (): WorkLocation => ({
  id: _wid++,
  name: "",
  distValue: "",
  distUnit: 0,
  useISL: true,
  manualRate: "",
  manualRateUnit: 0,
  durationMin: "",
});

function n(v: string) { return parseFloat(v) || 0; }
function fmtTime(hrs: number): string {
  if (!isFinite(hrs) || hrs <= 0) return "—";
  if (hrs >= 24) return `${hrs.toFixed(1)} hr`;
  if (hrs >= 1)  return `${Math.floor(hrs)}h ${Math.round((hrs % 1) * 60)}m`;
  const mins = hrs * 60;
  if (mins >= 1) return `${mins.toFixed(1)} min`;
  return `${(mins * 60).toFixed(0)} sec`;
}
function fmtRate(r: number): string {
  if (r >= 1000)  return `${(r/1000).toFixed(2)} R/hr`;
  if (r >= 1)     return `${r.toFixed(2)} mrem/hr`;
  if (r >= 0.001) return `${(r * 1000).toFixed(2)} µrem/hr`;
  return r.toExponential(2) + " mrem/hr";
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function DoseRateStayTime() {

  useEffect(() => { trackCalcUse("dose-rate-stay-time"); }, []);

  // ─ Survey context ─
  const [surveyId,   setSurveyId]   = useState("");
  const [surveyDate, setSurveyDate] = useState("");
  const [site,       setSite]       = useState("");
  const [building,   setBuilding]   = useState("");
  const [location,   setLocation]   = useState("");
  const [rct,        setRct]        = useState("");
  const [rwpNum,     setRwpNum]     = useState("");
  const [instrument, setInstrument] = useState("");
  const [instrSn,    setInstrSn]    = useState("");
  const [calDue,     setCalDue]     = useState("");
  const [showInfo,   setShowInfo]   = useState(false);

  // ─ Source measurement ─
  const [measRate,     setMeasRate]     = useState("");
  const [measRateUnit, setMeasRateUnit] = useState(0);
  const [measDist,     setMeasDist]     = useState("30");
  const [measDistUnit, setMeasDistUnit] = useState(0);  // cm
  const [bgRate,       setBgRate]       = useState("0");
  const [bgRateUnit,   setBgRateUnit]   = useState(0);

  // ─ Work locations ─
  const [locations, setLocations] = useState<WorkLocation[]>([newLoc()]);
  const updateLoc = (id: number, patch: Partial<WorkLocation>) =>
    setLocations(prev => prev.map(l => l.id === id ? { ...l, ...patch } : l));
  const removeLoc = (id: number) =>
    setLocations(prev => prev.filter(l => l.id !== id));

  // ─ Dose budget ─
  const [budgetMrem,      setBudgetMrem]      = useState("100");
  const [alaraGoalPct,    setAlaraGoalPct]    = useState("50");
  const [annualLimitIdx,  setAnnualLimitIdx]  = useState(0);
  const [customLimit,     setCustomLimit]     = useState("");
  const [ytdDose,         setYtdDose]         = useState("");

  // ── Computed: source rate in mrem/hr at measurement distance ──────────────
  const measRateInMremHr = n(measRate) * RATE_UNITS[measRateUnit].toMremHr;
  const bgRateInMremHr   = n(bgRate)   * RATE_UNITS[bgRateUnit].toMremHr;
  const netMeasRate      = Math.max(measRateInMremHr - bgRateInMremHr, 0);
  const measDistCm       = n(measDist) * DIST_UNITS[measDistUnit].toCm;

  // ── ISL: dose rate at 30 cm (for posting determination) ──────────────────
  const rateAt30cm = measDistCm > 0 && netMeasRate > 0
    ? netMeasRate * Math.pow(measDistCm / 30, 2)
    : 0;

  const posting = getPosting(rateAt30cm);

  // ── Computed: per-location dose rates and doses ───────────────────────────
  const locResults = useMemo(() => locations.map(loc => {
    const distCm = n(loc.distValue) * DIST_UNITS[loc.distUnit].toCm;
    let rateAtLoc = 0;

    if (loc.useISL) {
      // ISL from source measurement
      rateAtLoc = (measDistCm > 0 && distCm > 0 && netMeasRate > 0)
        ? netMeasRate * Math.pow(measDistCm / distCm, 2)
        : 0;
    } else {
      // Manual entry
      rateAtLoc = n(loc.manualRate) * RATE_UNITS[loc.manualRateUnit].toMremHr;
    }

    const durationHr = n(loc.durationMin) / 60;
    const doseAtLoc  = rateAtLoc * durationHr;
    const postAtLoc  = getPosting(rateAtLoc);

    return { ...loc, distCm, rateAtLoc, durationHr, doseAtLoc, postAtLoc };
  }), [locations, measDistCm, netMeasRate]);

  const totalPlannedDose = locResults.reduce((s, l) => s + l.doseAtLoc, 0);

  // ── Stay time calculations ─────────────────────────────────────────────────
  const budget    = n(budgetMrem);
  const alaraGoal = budget * (n(alaraGoalPct) / 100);

  const annualLimit = annualLimitIdx === ANNUAL_LIMITS.length - 1
    ? n(customLimit)
    : ANNUAL_LIMITS[annualLimitIdx].value;
  const ytd         = n(ytdDose);
  const remaining   = Math.max(annualLimit - ytd, 0);
  const pctUsed     = annualLimit > 0 ? (ytd / annualLimit) * 100 : 0;

  // Stay times for each location
  const stayTimes = locResults.map(l => ({
    id: l.id,
    budget:     l.rateAtLoc > 0 ? budget  / l.rateAtLoc : Infinity,
    alaraGoal:  l.rateAtLoc > 0 ? alaraGoal / l.rateAtLoc : Infinity,
    remaining:  l.rateAtLoc > 0 ? remaining / l.rateAtLoc : Infinity,
  }));

  // ── Helpers ───────────────────────────────────────────────────────────────
  const hasResult = netMeasRate > 0;
  const fieldCls  = "w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40";

  // Save to bridge for ALARA Calculator cross-link
  useEffect(() => {
    if (!hasResult || totalPlannedDose <= 0) return;
    const firstLoc = locResults[0];
    bridgeDoseRate.save({
      locationName: (firstLoc as any)?.name || "Survey Location",
      doseRateMremHr: rateAt30cm,
      stayTimeMin: stayTimes[0]?.budget * 60 || 0,
      doseMrem: totalPlannedDose,
    });
  }, [hasResult, totalPlannedDose, rateAt30cm]);
  const labelCls  = "text-[13px] font-mono text-muted-foreground uppercase tracking-wider";

  function handlePrint() {
    openNuclearReport({
      title:    "Dose Rate Survey, Stay Time & Area Posting",
      subtitle: "Inverse Square Law · Stay Time Authorization · 10 CFR 835 Area Posting",
      standard: "10 CFR 835.603 · 10 CFR 835.202 · DOE-STD-1098-2008",
      surveyId:    surveyId,
      date:        surveyDate || new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      facility:    site,
      location:    [building, location].filter(Boolean).join(" / "),
      preparedBy:  rct,
      rwpNumber:   rwpNum,
      instrument:  instrument,
      instrSn:     instrSn,
      calDue:      calDue,
      inputs: [
        { label: "Measured Dose Rate",       value: `${measRate} ${RATE_UNITS[measRateUnit].label}`,   note: `= ${measRateInMremHr.toFixed(4)} mrem/hr` },
        { label: "Measurement Distance",     value: `${measDist} ${DIST_UNITS[measDistUnit].label}`,   note: `= ${measDistCm.toFixed(1)} cm` },
        { label: "Background Rate",          value: `${bgRate} ${RATE_UNITS[bgRateUnit].label}`,        note: `= ${bgRateInMremHr.toFixed(4)} mrem/hr` },
        { label: "Net Measured Rate",        value: netMeasRate.toFixed(4),  unit: "mrem/hr" },
        { label: "Dose Budget (job limit)",  value: budgetMrem,              unit: "mrem" },
        { label: "ALARA Goal",              value: `${alaraGoalPct}% = ${alaraGoal.toFixed(1)}`, unit: "mrem" },
        { label: "Annual Dose Limit",        value: ANNUAL_LIMITS[annualLimitIdx].value.toString(), unit: "mrem/yr", note: ANNUAL_LIMITS[annualLimitIdx].label },
        { label: "Year-to-Date Dose",        value: ytdDose || "0",          unit: "mrem" },
      ],
      calcChain: hasResult ? [
        {
          step:    "Background Subtraction",
          formula: `Net = Gross − Background = ${measRateInMremHr.toFixed(4)} − ${bgRateInMremHr.toFixed(4)} mrem/hr`,
          result:  `${netMeasRate.toFixed(4)} mrem/hr at ${measDistCm.toFixed(1)} cm`,
        },
        {
          step:    "Inverse Square Law → Rate at 30 cm",
          formula: `H_30 = H_meas × (d_meas / 30)² = ${netMeasRate.toFixed(4)} × (${measDistCm.toFixed(1)}/30)²`,
          result:  fmtRate(rateAt30cm) + " at 30 cm",
        },
        {
          step:    "10 CFR 835.603 Posting Determination",
          formula: "Compare H_30 cm against RA (≥5), HRA (≥100), VHRA (≥500,000 mrem/hr) thresholds",
          result:  posting.label + " — " + posting.ref,
        },
        {
          step:    "Stay Time (budget limit)",
          formula: `t_max = Budget / H_loc = ${budgetMrem} mrem ÷ H (mrem/hr)`,
          result:  locResults[0] ? fmtTime(stayTimes[0]?.budget) + " at primary location" : "See location table",
        },
      ] : [],
      results: hasResult ? [
        { label: "Net Rate at Measurement Point", value: fmtRate(netMeasRate),  status: "INFO" },
        { label: "Rate at 30 cm (posting ref.)",  value: fmtRate(rateAt30cm),   unit: "at 30 cm", status: rateAt30cm >= 100000 ? "FAIL" : rateAt30cm >= 100 ? "WARN" : rateAt30cm >= 5 ? "INFO" : "PASS" },
        { label: "Area Posting Category",         value: posting.label,          status: rateAt30cm >= 100000 ? "FAIL" : rateAt30cm >= 100 ? "WARN" : rateAt30cm >= 5 ? "INFO" : "PASS", note: posting.ref },
        { label: "Required Posting Sign",         value: posting.sign ?? "None required", status: posting.sign ? "INFO" : "PASS" },
        { label: "Total Planned Dose",            value: `${totalPlannedDose.toFixed(2)} mrem`, unit: `of ${budgetMrem} mrem budget`, status: totalPlannedDose > parseFloat(budgetMrem) ? "FAIL" : totalPlannedDose > alaraGoal ? "WARN" : "PASS" },
      ] : [],
      pointTable: locResults.length > 0 && hasResult ? {
        headers: ["Location / Task", "Distance", "Rate", "Duration", "Dose", "Stay Time (Budget)", "Stay Time (ALARA)", "Posting"],
        rows: locResults.map((loc, i) => ({
          cells: [
            loc.name || `Location ${i + 1}`,
            `${loc.distValue} ${DIST_UNITS[loc.distUnit].label}`,
            fmtRate(loc.rateAtLoc),
            `${loc.durationMin} min`,
            `${loc.doseAtLoc.toFixed(2)} mrem`,
            fmtTime(stayTimes[i]?.budget ?? Infinity),
            fmtTime(stayTimes[i]?.alaraGoal ?? Infinity),
            loc.postAtLoc.label,
          ],
          status: loc.doseAtLoc > parseFloat(budgetMrem) ? "FAIL" as const
            : loc.postAtLoc.id === "very_high"      ? "FAIL" as const
            : loc.postAtLoc.id === "high_radiation" ? "WARN" as const
            : loc.postAtLoc.id === "radiation_area" ? "INFO" as const
            : "PASS" as const,
        })),
      } : undefined,
      findings: hasResult ? [
        `Area posting: ${posting.label}. ${posting.sign ? `Required sign: ${posting.sign}.` : "No posting sign required."} (${posting.ref})`,
        ...( posting.id === "high_radiation" ? ["HIGH RADIATION AREA: Continuous communication or direct observation of worker required. Dose-alarming dosimeter required (10 CFR 835.502)."] : []),
        ...( posting.id === "very_high"      ? ["VERY HIGH RADIATION AREA: Physical barriers preventing inadvertent entry are REQUIRED. RADIOLOGICAL CONTROL APPROVAL REQUIRED before entry."] : []),
        ...( totalPlannedDose > parseFloat(budgetMrem) ? [`DOSE BUDGET EXCEEDED: Planned dose (${totalPlannedDose.toFixed(2)} mrem) > job budget (${budgetMrem} mrem). Replanning required before work proceeds.`] : []),
      ] : ["No dose rate entered — enter measured rate to generate findings."],
      references: [
        "10 CFR 835.202 — Occupational dose limits (5,000 mrem/yr TED)",
        "10 CFR 835.603(a)(1) — Radiation Area: ≥ 5 mrem/hr at 30 cm from source",
        "10 CFR 835.603(a)(2) — High Radiation Area: ≥ 100 mrem/hr at 30 cm",
        "10 CFR 835.603(a)(3) — Very High Radiation Area: ≥ 500 rad/hr at 1 m from source",
        "10 CFR 835.502 — Dosimetry requirements for high radiation areas",
        "DOE-STD-1098-2008 — Radiological Control Standard",
      ],
    });
  }

  function UnitSelect({ options, value, onChange }: { options: { label: string }[]; value: number; onChange: (v: number) => void }) {
    return (
      <div className="relative">
        <select value={value} onChange={e => onChange(Number(e.target.value))}
          className="bg-background/60 border border-border rounded-lg px-2 py-2 text-xs text-foreground appearance-none pr-5 h-full">
          {options.map((o, i) => <option key={i} value={i}>{o.label}</option>)}
        </select>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground px-4 sm:px-6 py-10">
      <SiteMeta
        title="Dose Rate, Stay Time & Radiological Area Posting Calculator | Kojie"
        description="Inverse square law, stay time from dose budget, and 10 CFR 835.603 area posting — the most-used daily HP calculation. Multi-location combined dose with printable stay time authorization."
        keywords="dose rate stay time calculator, inverse square law radiation, 10 CFR 835 area posting, HP stay time authorization, radiation area high radiation area posting, ISL dose rate HP"
        canonical={`${PLATFORM_URL}/dose-rate-stay-time`}
        jsonLd={[{
          "@context": "https://schema.org", "@type": "SoftwareApplication",
          "name": "Dose Rate Survey, Stay Time & Area Posting Calculator",
          "applicationCategory": "BusinessApplication",
          "applicationSubCategory": "Nuclear Engineering / Health Physics",
          "operatingSystem": "Web",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
          "description": "Inverse square law + stay time + 10 CFR 835.603 area posting + multi-location combined dose. Printable stay time authorization sheet.",
          "url": "https://kojie.works/kojie-tools/dose-rate-stay-time",
          "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
        }]}
      />

      <div className="max-w-5xl mx-auto space-y-6">

        {/* ── Header ───────────────────────────────────────────────────────── */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <Activity className="w-3.5 h-3.5" /> Free Tool · No Login Required
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold">
            Dose Rate, Stay Time & Area Posting
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-3xl">
            Inverse square law · stay time from dose budget · 10 CFR 835.603 area posting — the
            most-used calculation in field HP. Multi-location dose planning with printable stay time
            authorization.
          </p>
          <button onClick={() => setShowInfo(v => !v)}
            className="flex items-center gap-1 text-xs text-primary/70 hover:text-primary">
            <Info className="w-3.5 h-3.5" /> {showInfo ? "Hide" : "Show"} formula reference
          </button>
          {showInfo && (
            <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground space-y-2 max-w-3xl">
              <p><strong className="text-foreground">Inverse Square Law</strong> — D₂ = D₁ × (r₁/r₂)² — doubling the distance reduces dose rate by a factor of 4. Valid for point sources and small sources in open geometry.</p>
              <p><strong className="text-foreground">Stay Time</strong> — t_max = Dose_Budget(mrem) ÷ Dose_Rate(mrem/hr). The simplest and most critical HP calculation — determines how long a worker can safely remain in a radiation area.</p>
              <p><strong className="text-foreground">Area Posting (10 CFR 835.603)</strong> — Based on dose rate at 30 cm from accessible surface: &lt;5 mrem/hr = no posting; ≥5 = Radiation Area; ≥100 mrem/hr = High Radiation Area. Very High Radiation Area: ≥500 rad/hr at <strong className="text-foreground">1 m</strong> from source per 10 CFR 835.603(a)(3) — different reference distance than RA/HRA.</p>
              <p><strong className="text-foreground">Dose Budget</strong> — The job-specific dose allotment, set by HP supervision. Typically 100 mrem per task for ALARA compliance at most D&D sites. The ALARA goal is a fraction of the budget (commonly 50%).</p>
              <p><strong className="text-foreground">Annual Limit</strong> — 10 CFR 835.202: 5,000 mrem/yr TED for radiation workers. Enter year-to-date dose to get remaining budget and stay times against the annual limit.</p>
            </div>
          )}
        </div>

        {/* ── Survey Context ─────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-foreground">Survey Information</h2>
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className={labelCls}>Survey ID / Job No.</label>
              <input value={surveyId} onChange={e => setSurveyId(e.target.value)} placeholder="DS-2024-0412" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Survey Date</label>
              <input type="date" value={surveyDate} onChange={e => setSurveyDate(e.target.value)} className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Site</label>
              <input value={site} onChange={e => setSite(e.target.value)} placeholder="Portsmouth GDP" className={fieldCls} />
            </div>
          </div>
          <div className="grid sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className={labelCls}>Building</label>
              <input value={building} onChange={e => setBuilding(e.target.value)} placeholder="X-326" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Location / Job Description</label>
              <input value={location} onChange={e => setLocation(e.target.value)} placeholder="Cell 3-A pipe removal" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>RCT / HP Technician</label>
              <input value={rct} onChange={e => setRct(e.target.value)} placeholder="Name" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>RWP Number</label>
              <input value={rwpNum} onChange={e => setRwpNum(e.target.value)} placeholder="RWP-24-0831" className={fieldCls} />
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className={labelCls}>Survey Instrument</label>
              <input value={instrument} onChange={e => setInstrument(e.target.value)} placeholder="Ludlum 2241 / RO-20" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Serial Number</label>
              <input value={instrSn} onChange={e => setInstrSn(e.target.value)} placeholder="SN-XXXXX" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Calibration Due Date</label>
              <input type="date" value={calDue} onChange={e => setCalDue(e.target.value)} className={fieldCls} />
            </div>
          </div>
        </div>

        {/* ── Source Measurement ─────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-foreground">Source Measurement</h2>
            <p className="text-[13px] text-muted-foreground mt-0.5">Enter the measured dose rate and the distance at which it was taken. All work locations below use inverse square law from this measurement.</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div className="space-y-1">
                <label className={labelCls}>Measured Dose Rate</label>
                <div className="flex gap-2">
                  <input type="number" step="any" min="0" value={measRate}
                    onChange={e => setMeasRate(e.target.value)}
                    placeholder="0.0" className={`${fieldCls} flex-1`} />
                  <UnitSelect options={RATE_UNITS} value={measRateUnit} onChange={setMeasRateUnit} />
                </div>
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Distance of Measurement</label>
                <div className="flex gap-2">
                  <input type="number" step="any" min="0" value={measDist}
                    onChange={e => setMeasDist(e.target.value)}
                    placeholder="30" className={`${fieldCls} flex-1`} />
                  <UnitSelect options={DIST_UNITS} value={measDistUnit} onChange={setMeasDistUnit} />
                </div>
                <p className="text-[13px] text-muted-foreground">Standard HP survey distance: 30 cm from accessible surface</p>
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Background Dose Rate (subtract)</label>
                <div className="flex gap-2">
                  <input type="number" step="any" min="0" value={bgRate}
                    onChange={e => setBgRate(e.target.value)}
                    placeholder="0" className={`${fieldCls} flex-1`} />
                  <UnitSelect options={RATE_UNITS} value={bgRateUnit} onChange={setBgRateUnit} />
                </div>
              </div>
            </div>

            {/* Live results box */}
            <div className="space-y-3">
              <div className={`border rounded-2xl p-4 space-y-3 ${posting.bg}`}>
                <div>
                  <p className={labelCls}>Net Dose Rate at {n(measDist).toFixed(0)} {DIST_UNITS[measDistUnit].label}</p>
                  <p className={`text-3xl font-display font-bold mt-1 ${posting.color}`}>
                    {hasResult ? fmtRate(netMeasRate) : "—"}
                  </p>
                </div>
                <div>
                  <p className={labelCls}>Dose Rate at 30 cm (posting basis)</p>
                  <p className={`text-2xl font-display font-bold ${posting.color}`}>
                    {rateAt30cm > 0 ? fmtRate(rateAt30cm) : "—"}
                  </p>
                </div>
                <div className="border-t border-border/30 pt-3">
                  <div className={`flex items-center gap-2 font-bold text-sm ${posting.color}`}>
                    <ShieldAlert className="w-4 h-4" />
                    {posting.label}
                  </div>
                  <p className="text-[13px] text-muted-foreground mt-1">{posting.sublabel}</p>
                  {posting.sign && <p className="text-[13px] text-muted-foreground">{posting.sign}</p>}
                  <p className="text-[13px] text-muted-foreground/60 mt-0.5">{posting.ref}</p>
                </div>
              </div>

              {posting.id === "high_radiation" && (
                <div className="flex items-start gap-2 bg-orange-400/10 border border-orange-400/30 rounded-xl px-3 py-2 text-xs">
                  <AlertTriangle className="w-3.5 h-3.5 text-orange-400 mt-0.5 shrink-0" />
                  <p className="text-muted-foreground">High Radiation Area: continuous HP or physical barrier required. Dosimeter dose alarming. Written authorization before entry.</p>
                </div>
              )}
              {posting.id === "very_high" && (
                <div className="flex items-start gap-2 bg-red-400/10 border border-red-400/30 rounded-xl px-3 py-2 text-xs">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-400 mt-0.5 shrink-0" />
                  <p className="text-muted-foreground">Very High Radiation Area: lethal potential. Physical controls (locks, interlocks) mandatory. Written authorization from RSO required.</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── Dose Budget ───────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-foreground">Dose Budget & Annual Limits</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className={labelCls}>Job Dose Budget (mrem)</label>
              <input type="number" step="any" min="0" value={budgetMrem}
                onChange={e => setBudgetMrem(e.target.value)}
                placeholder="100" className={fieldCls} />
              <p className="text-[13px] text-muted-foreground">Typical ALARA task budget: 100 mrem</p>
            </div>
            <div className="space-y-1">
              <label className={labelCls}>ALARA Goal (% of budget)</label>
              <input type="number" step="any" min="1" max="100" value={alaraGoalPct}
                onChange={e => setAlaraGoalPct(e.target.value)}
                placeholder="50" className={fieldCls} />
              <p className="text-[13px] text-muted-foreground">Stay time target at {alaraGoalPct}% = {(budget * n(alaraGoalPct)/100).toFixed(1)} mrem</p>
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Year-to-Date Dose (mrem)</label>
              <input type="number" step="any" min="0" value={ytdDose}
                onChange={e => setYtdDose(e.target.value)}
                placeholder="0" className={fieldCls} />
            </div>
          </div>
          <div className="space-y-2">
            <label className={labelCls}>Annual Dose Limit</label>
            {ANNUAL_LIMITS.map((l, i) => (
              <label key={i} className="flex items-center gap-2.5 cursor-pointer text-sm">
                <input type="radio" checked={annualLimitIdx === i} onChange={() => setAnnualLimitIdx(i)} className="accent-primary" />
                <span className={annualLimitIdx === i ? "text-foreground font-medium" : "text-muted-foreground"}>{l.label}</span>
              </label>
            ))}
            {annualLimitIdx === ANNUAL_LIMITS.length - 1 && (
              <input type="number" step="any" min="0" value={customLimit}
                onChange={e => setCustomLimit(e.target.value)}
                placeholder="Custom annual limit (mrem)" className={`${fieldCls} max-w-xs mt-1`} />
            )}
          </div>
          {annualLimit > 0 && (
            <div className="grid sm:grid-cols-3 gap-3 text-sm bg-muted/10 rounded-xl px-4 py-3">
              <div>
                <p className={labelCls}>Annual Limit</p>
                <p className="font-display font-bold text-foreground">{annualLimit.toLocaleString()} mrem</p>
              </div>
              <div>
                <p className={labelCls}>YTD Dose Used</p>
                <p className={`font-display font-bold ${pctUsed > 80 ? "text-yellow-400" : "text-foreground"}`}>{ytdDose || "0"} mrem ({pctUsed.toFixed(1)}%)</p>
              </div>
              <div>
                <p className={labelCls}>Remaining Budget</p>
                <p className={`font-display font-bold ${remaining < budget ? "text-yellow-400" : "text-primary"}`}>{remaining.toLocaleString()} mrem</p>
              </div>
            </div>
          )}
        </div>

        {/* ── Work Locations ─────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 className="text-sm font-bold text-foreground">Work Locations</h2>
              <p className="text-[13px] text-muted-foreground mt-0.5">Each location gets a dose rate via ISL from the source measurement, or enter manually. Planned duration → dose contribution.</p>
            </div>
            {locations.length < 8 && (
              <button onClick={() => setLocations(p => [...p, newLoc()])}
                className="flex items-center gap-1 text-xs text-primary border border-primary/30 px-2.5 py-1.5 rounded-lg hover:bg-primary/10">
                <Plus className="w-3.5 h-3.5" /> Add Location
              </button>
            )}
          </div>

          <div className="space-y-3">
            {locResults.map((loc, idx) => {
              const st = stayTimes.find(s => s.id === loc.id)!;
              const hasLocResult = loc.rateAtLoc > 0;
              return (
                <div key={loc.id} className="border border-border/50 rounded-xl p-4 space-y-3 bg-background/20">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-mono text-primary uppercase tracking-widest">Location {idx + 1}</span>
                    {locations.length > 1 && (
                      <button onClick={() => removeLoc(loc.id)} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
                    )}
                  </div>
                  <div className="grid sm:grid-cols-4 gap-2 items-end">
                    <div className="sm:col-span-2 space-y-1">
                      <label className={labelCls}>Location Name</label>
                      <input value={loc.name} onChange={e => updateLoc(loc.id, { name: e.target.value })}
                        placeholder="e.g. Worker position at pipe flange" className={fieldCls} />
                    </div>

                    {loc.useISL ? (
                      <div className="space-y-1">
                        <label className={labelCls}>Distance from Source</label>
                        <div className="flex gap-1">
                          <input type="number" step="any" min="0" value={loc.distValue}
                            onChange={e => updateLoc(loc.id, { distValue: e.target.value })}
                            placeholder="dist" className={`${fieldCls} flex-1`} />
                          <UnitSelect options={DIST_UNITS} value={loc.distUnit}
                            onChange={v => updateLoc(loc.id, { distUnit: v })} />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <label className={labelCls}>Measured Rate at Location</label>
                        <div className="flex gap-1">
                          <input type="number" step="any" min="0" value={loc.manualRate}
                            onChange={e => updateLoc(loc.id, { manualRate: e.target.value })}
                            placeholder="rate" className={`${fieldCls} flex-1`} />
                          <UnitSelect options={RATE_UNITS} value={loc.manualRateUnit}
                            onChange={v => updateLoc(loc.id, { manualRateUnit: v })} />
                        </div>
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className={labelCls}>Planned Duration (min)</label>
                      <input type="number" step="any" min="0" value={loc.durationMin}
                        onChange={e => updateLoc(loc.id, { durationMin: e.target.value })}
                        placeholder="min" className={fieldCls} />
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <input type="checkbox" checked={!loc.useISL} onChange={e => updateLoc(loc.id, { useISL: !e.target.checked })}
                        className="accent-primary" />
                      <span className="text-muted-foreground">Enter measured rate directly (instead of ISL)</span>
                    </label>
                  </div>

                  {hasLocResult && (
                    <div className={`grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs rounded-xl px-3 py-2.5 border ${loc.postAtLoc.bg}`}>
                      <div>
                        <p className="text-muted-foreground text-[13px]">Dose Rate at Location</p>
                        <p className={`font-mono font-bold text-base ${loc.postAtLoc.color}`}>{fmtRate(loc.rateAtLoc)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-[13px]">Posting</p>
                        <p className={`font-bold text-xs ${loc.postAtLoc.color}`}>{loc.postAtLoc.label}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-[13px]">Dose for {loc.durationMin || 0} min</p>
                        <p className={`font-mono font-bold text-base ${loc.doseAtLoc > budget ? "text-red-400" : loc.doseAtLoc > alaraGoal ? "text-yellow-400" : "text-primary"}`}>
                          {loc.doseAtLoc > 0 ? loc.doseAtLoc.toFixed(2) : "—"} mrem
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-[13px]">Stay Time</p>
                        <div className="space-y-0.5">
                          <p className="font-mono text-foreground text-[13px]">Budget: <strong className="text-primary">{fmtTime(st.budget)}</strong></p>
                          <p className="font-mono text-foreground text-[13px]">ALARA: <strong className="text-primary">{fmtTime(st.alaraGoal)}</strong></p>
                          {annualLimit > 0 && <p className="font-mono text-foreground text-[13px]">Annual rem.: <strong className="text-primary">{fmtTime(st.remaining)}</strong></p>}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Total dose summary */}
          {hasResult && (
            <div className={`rounded-xl border px-4 py-3 flex items-center justify-between flex-wrap gap-3 ${totalPlannedDose > budget ? "bg-red-400/5 border-red-400/20" : totalPlannedDose > alaraGoal ? "bg-yellow-400/5 border-yellow-400/20" : "bg-primary/5 border-primary/20"}`}>
              <div>
                <p className={labelCls}>Total Planned Dose (all locations)</p>
                <p className={`text-2xl font-display font-bold ${totalPlannedDose > budget ? "text-red-400" : totalPlannedDose > alaraGoal ? "text-yellow-400" : "text-primary"}`}>
                  {totalPlannedDose.toFixed(2)} mrem
                </p>
              </div>
              <div className="text-right text-sm">
                {totalPlannedDose > budget ? (
                  <div className="flex items-center gap-1.5 text-red-400 font-bold"><AlertTriangle className="w-4 h-4" /> Exceeds budget — reduce time or add shielding</div>
                ) : totalPlannedDose > alaraGoal ? (
                  <div className="flex items-center gap-1.5 text-yellow-400 font-bold"><AlertTriangle className="w-4 h-4" /> Above ALARA goal ({alaraGoal.toFixed(1)} mrem)</div>
                ) : (
                  <div className="flex items-center gap-1.5 text-primary font-bold"><CheckCircle2 className="w-4 h-4" /> Within budget and ALARA goal</div>
                )}
                <p className="text-xs text-muted-foreground mt-1">Budget: {budget} mrem · ALARA goal: {alaraGoal.toFixed(1)} mrem</p>
              </div>
            </div>
          )}
        </div>

        {/* ALARA next step prompt */}
        {hasResult && (
          <div className="rounded-xl border border-secondary/20 bg-secondary/5 px-4 py-3 flex items-center gap-4 flex-wrap">
            <div className="w-8 h-8 rounded-lg bg-secondary/10 flex items-center justify-center shrink-0">
              <ArrowRight className="w-4 h-4 text-secondary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-foreground">Track this dose event against a worker's annual limit</p>
              <p className="text-[13px] text-muted-foreground mt-0.5">Use the ALARA Calculator to log this job's dose, compare against the 5,000 mrem/yr 10 CFR 835.202 limit, and track cumulative exposure over the year.</p>
            </div>
            <a
              href={`${BASE}alara-calculator`}
              className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary/10 border border-secondary/20 text-secondary text-xs font-bold hover:bg-secondary/20 transition-colors whitespace-nowrap"
            >
              ALARA Calculator →
            </a>
          </div>
        )}

        {/* ── FORMAL REPORT ─────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="bg-muted/40 border-b border-border px-6 py-4 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-bold text-foreground">Stay Time Authorization Sheet</h2>
            </div>
            <button onClick={handlePrint}
              className="flex items-center gap-2 text-xs bg-primary text-primary-foreground px-4 py-2 rounded-lg font-bold hover:bg-primary/90">
              <Printer className="w-3.5 h-3.5" /> Print Calc Sheet
            </button>
          </div>

          <div className="p-6 space-y-0">
            {/* Header block */}
            <div className="border border-border rounded-t-lg grid grid-cols-2 sm:grid-cols-4 divide-x divide-border text-xs">
              {[
                ["Survey ID / Job No.", surveyId || "—"],
                ["Date", surveyDate || "—"],
                ["Site", site || "—"],
                ["Building / Location", `${building || "—"} / ${location || "—"}`],
                ["RCT / HP Tech", rct || "—"],
                ["RWP Number", rwpNum || "—"],
                ["Instrument", `${instrument || "—"} · S/N ${instrSn || "—"}`],
                ["Cal Due", calDue || "—"],
              ].map(([k, v]) => (
                <div key={k} className="px-3 py-2">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wide mb-0.5">{k}</p>
                  <p className="text-foreground font-medium truncate">{v}</p>
                </div>
              ))}
            </div>

            {/* Source measurement summary */}
            <div className="border border-border border-t-0 grid grid-cols-2 sm:grid-cols-5 divide-x divide-border text-xs">
              {[
                ["Measured Rate", `${measRate || "—"} ${RATE_UNITS[measRateUnit].label}`],
                ["At Distance", `${measDist || "—"} ${DIST_UNITS[measDistUnit].label}`],
                ["Background", `${bgRate || "0"} ${RATE_UNITS[bgRateUnit].label}`],
                ["Net Rate at 30 cm", hasResult ? fmtRate(rateAt30cm) : "—"],
                ["Area Posting Required", posting.label],
              ].map(([k, v]) => (
                <div key={k} className="px-3 py-2">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wide mb-0.5">{k}</p>
                  <p className={`font-medium ${k === "Area Posting Required" ? posting.color : "text-foreground"}`}>{v}</p>
                </div>
              ))}
            </div>

            {/* Dose budget */}
            <div className="border border-border border-t-0 grid grid-cols-2 sm:grid-cols-4 divide-x divide-border text-xs">
              {[
                ["Job Dose Budget", `${budget} mrem`],
                ["ALARA Goal", `${alaraGoal.toFixed(1)} mrem (${alaraGoalPct}%)`],
                ["Annual Limit", annualLimit > 0 ? `${annualLimit.toLocaleString()} mrem` : "—"],
                ["Remaining Annual Budget", remaining > 0 ? `${remaining.toLocaleString()} mrem` : "—"],
              ].map(([k, v]) => (
                <div key={k} className="px-3 py-2">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wide mb-0.5">{k}</p>
                  <p className="text-foreground font-medium">{v}</p>
                </div>
              ))}
            </div>

            {/* Locations table */}
            <div className="border border-border border-t-0 overflow-x-auto">
              <table className="w-full text-xs min-w-[700px]">
                <thead>
                  <tr className="bg-muted/20 border-b border-border">
                    <th className="px-3 py-2 text-left font-mono text-[13px] text-muted-foreground uppercase">#</th>
                    <th className="px-3 py-2 text-left font-mono text-[13px] text-muted-foreground uppercase">Location</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Dist. from Source</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Dose Rate</th>
                    <th className="px-3 py-2 text-center font-mono text-[13px] text-muted-foreground uppercase">Posting</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Stay Time (Budget)</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Stay Time (ALARA)</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Planned (min)</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Dose (mrem)</th>
                  </tr>
                </thead>
                <tbody>
                  {locResults.map((loc, i) => {
                    const st = stayTimes.find(s => s.id === loc.id)!;
                    return (
                      <tr key={loc.id} className="border-b border-border/40">
                        <td className="px-3 py-2 text-muted-foreground">{i+1}</td>
                        <td className="px-3 py-2 text-foreground">{loc.name || "—"}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">
                          {loc.useISL ? `${loc.distValue || "—"} ${DIST_UNITS[loc.distUnit].label}` : "Direct"}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-foreground">{loc.rateAtLoc > 0 ? fmtRate(loc.rateAtLoc) : "—"}</td>
                        <td className={`px-3 py-2 text-center font-bold text-[13px] ${loc.postAtLoc.color}`}>{loc.postAtLoc.label}</td>
                        <td className="px-3 py-2 text-right font-mono text-primary font-semibold">{st ? fmtTime(st.budget) : "—"}</td>
                        <td className="px-3 py-2 text-right font-mono text-primary">{st ? fmtTime(st.alaraGoal) : "—"}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{loc.durationMin || "—"}</td>
                        <td className={`px-3 py-2 text-right font-mono font-bold ${loc.doseAtLoc > budget ? "text-red-400" : loc.doseAtLoc > alaraGoal ? "text-yellow-400" : "text-foreground"}`}>
                          {loc.doseAtLoc > 0 ? loc.doseAtLoc.toFixed(2) : "—"}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-muted/20 border-t border-border font-bold">
                    <td colSpan={7} className="px-3 py-2 text-muted-foreground font-mono text-[13px] uppercase">Total Planned Dose</td>
                    <td colSpan={2} className={`px-3 py-2 text-right font-mono font-bold ${totalPlannedDose > budget ? "text-red-400" : "text-primary"}`}>
                      {totalPlannedDose.toFixed(2)} mrem
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Authorization */}
            <div className="border border-border border-t-0 px-4 py-3 text-xs space-y-2">
              <p className="font-bold text-foreground">
                Authorization: Stay times above are the maximum permitted for this job under the stated dose budget.
                Workers must leave the area when time expires or when their dosimeter reaches the budget limit,
                whichever occurs first.
              </p>
              {posting.id !== "uncontrolled" && (
                <p className="text-muted-foreground">Required posting: <strong className={posting.color}>{posting.label}</strong> — {posting.sign}</p>
              )}
            </div>

            {/* Signature block */}
            <div className="border border-border border-t-0 rounded-b-lg grid grid-cols-2 divide-x divide-border text-xs">
              {["Prepared by (RCT/HP)", "Approved by (HP Supervisor)"].map(label => (
                <div key={label} className="px-5 py-4 space-y-4">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wide">{label}</p>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-[13px] text-muted-foreground mb-1">Signature / Name</p>
                      <div className="border-b border-border h-6" />
                    </div>
                    <div>
                      <p className="text-[13px] text-muted-foreground mb-1">Badge # / Date</p>
                      <div className="border-b border-border h-6" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="px-6 pb-4 pt-1">
            <p className="text-[13px] text-muted-foreground">
              Generated by Kojie AI — Nuclear Decommissioning Tools · kojie.works · {new Date().toLocaleDateString()} ·
              ISL applies to point sources in open geometry only. Verify with direct measurement for extended or irregular sources.
              Stay times reflect external dose only — consult HP for internal exposure controls.
            </p>
          </div>
        </div>

        {hasResult && (
          <NuclearAIPanel
            calculator="dose-rate-stay-time"
            inputs={{ measRate, bgRate, distance_cm: measDist, budgetMrem }}
            outputs={{ netRate_mremHr: netMeasRate, rateAt30cm_mremHr: rateAt30cm, posting: posting.label }}
          />
        )}
        <CalcLeadCapture hasResult={hasResult} source="dose-rate-stay-time" />
      </div>
    </div>
  );
}
