/**
 * Surface Contamination Count Analysis & Release Survey
 *
 * Solves the daily HP workflow: raw counts from swipe samples →
 * background-corrected activity → surface contamination (dpm/100cm²) →
 * MDC per point → comparison against 10 CFR 835 Appendix D release limits.
 *
 * Every smear collected at a nuclear D&D site requires this calculation.
 * Done by hand at most sites. This tool eliminates that paper process.
 *
 * Calculation chain (per survey point):
 *  1.  Bkgd CPM  = Background Counts / Background Duration
 *  2.  Gross CPM = Gross Counts / Count Duration
 *  3.  Net CPM   = Gross CPM − Bkgd CPM
 *  4.  Lc (CPM)  = 1.645 × √(B/t_b) × (t_b/t_c) × CF   [Currie critical level]
 *  5.  Activity (dpm) = Net CPM × CF
 *  6.  Surface Conc (dpm/100cm²) = Activity / (RE × Swipe_Area_cm² / 100)
 *  7.  MDC (dpm/100cm²) = Lc_dpm / (RE × Swipe_Area_cm² / 100)
 *  8.  Pass/Fail vs. 10 CFR 835 Appendix D limits (removable and total)
 *
 * Refs: 10 CFR 835 Appendix D; NUREG-1507; DOE-STD-1098-2008
 */
import { useState, useMemo, useEffect } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { DownloadGate } from "@/components/DownloadGate";
import { trackCalcUse } from "@/lib/calcTrack";
import { bridgeSmearInput } from "@/lib/calcDataBridge";
import {
  CheckCircle2, AlertTriangle, XCircle, Printer,
  Plus, Trash2, Info, ChevronDown, ArrowRight,
} from "lucide-react";
import { openNuclearReport } from "@/lib/openNuclearReport";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import NuclearAIPanel from "@/components/NuclearAIPanel";

// ── 10 CFR 835 Appendix D Surface Contamination Limits ────────────────────────
// Values in dpm/100cm²
const NUCLIDE_GROUPS = [
  {
    id: "transuranics",
    label: "Transuranics, Ra-223/224/226/228, Ac-227, Pa-231",
    short: "TRU / Ra / Ac / Pa",
    totalFixed: 20,
    removable: 10,
    ref: "10 CFR 835 App. D — highest hazard alpha-emitters",
  },
  {
    id: "sr90_i_tc",
    label: "Th-natural, Ra-natural, Th-230, Sr-90, I-125, I-129, Tc-99",
    short: "Th-nat / Sr-90 / I / Tc-99",
    totalFixed: 300,
    removable: 40,
    ref: "10 CFR 835 App. D — moderate-hazard beta/gamma",
  },
  {
    id: "u_uranium",
    label: "U-natural, U-234, U-235, U-238 and Th-232",
    short: "U-nat / Th-232",
    totalFixed: 1000,
    removable: 200,
    ref: "10 CFR 835 App. D — naturally occurring radioactive material",
  },
  {
    id: "beta_gamma",
    label: "All other beta/gamma emitters (Cs-137, Co-60, Am-241 on solid, etc.)",
    short: "All other β/γ",
    totalFixed: 5000,
    removable: 1000,
    ref: "10 CFR 835 App. D — general beta/gamma",
  },
  {
    id: "nrc_release",
    label: "NRC Unrestricted Release (NUREG-1507 surface guideline)",
    short: "NRC Release Criterion",
    totalFixed: 5000,
    removable: 1000,
    ref: "NUREG-1507 — 25 mrem/yr public dose constraint",
  },
  {
    id: "custom",
    label: "Custom / Site-Specific Release Criteria",
    short: "Custom",
    totalFixed: 0,
    removable: 0,
    ref: "Enter your site-specific limits below",
  },
];

// ── Types ─────────────────────────────────────────────────────────────────────
interface SurveyPoint {
  id: number;
  location: string;
  grossCounts: string;
  countDuration: string;     // minutes
  radiation: "alpha" | "beta";
  result?: PointResult;
}

interface PointResult {
  bkgdCpm: number;
  grossCpm: number;
  netCpm: number;
  activity_dpm: number;
  lc_dpm: number;
  surfaceConc: number;    // dpm/100cm²
  mdc: number;            // dpm/100cm²
  aboveRemovable: boolean;
  aboveTotal: boolean;
  nonDetect: boolean;
}

let _pid = 1;
const newPoint = (radiation: "alpha" | "beta" = "alpha"): SurveyPoint => ({
  id: _pid++,
  location: "",
  grossCounts: "",
  countDuration: "",
  radiation,
});

function n(v: string) { return parseFloat(v) || 0; }

function calcPoint(
  pt: SurveyPoint,
  bkgdCpm: number, bkgdCounts: number, bkgdDuration: number,
  CF: number, RE: number, areaFactor: number,
  removableLimit: number, totalLimit: number,
): PointResult {
  const tc = n(pt.countDuration);
  const G  = n(pt.grossCounts);
  const tb = bkgdDuration;
  const B  = bkgdCounts;

  const grossCpm = tc > 0 ? G / tc : 0;
  const netCpm   = grossCpm - bkgdCpm;

  // Lc (dpm) = 1.645 × √(B/t_b) × (t_b/t_c) × CF
  const lc_dpm = (tb > 0 && tc > 0 && B >= 0)
    ? 1.645 * Math.sqrt(B / tb) * (tb / tc) * CF
    : 0;

  const activity_dpm = netCpm > 0 ? netCpm * CF : 0;
  const nonDetect    = activity_dpm <= lc_dpm || netCpm <= 0;

  // Surface concentration: divide by RE and normalize to dpm/100cm²
  const effectiveDpm  = nonDetect ? lc_dpm : activity_dpm;  // if ND, report as < MDC
  const surfaceConc   = nonDetect ? 0 : effectiveDpm / areaFactor / RE;
  const mdc           = areaFactor > 0 ? lc_dpm / areaFactor / RE : 0;

  return {
    bkgdCpm,
    grossCpm,
    netCpm,
    activity_dpm: nonDetect ? 0 : activity_dpm,
    lc_dpm,
    surfaceConc,
    mdc,
    aboveRemovable: !nonDetect && surfaceConc > removableLimit,
    aboveTotal:     !nonDetect && surfaceConc > totalLimit,
    nonDetect,
  };
}

function fmtN(v: number, d = 2): string {
  if (!isFinite(v) || v === 0) return "0";
  if (Math.abs(v) >= 10000) return v.toExponential(2);
  return v.toFixed(d);
}
function fmtCpm(v: number) { return v.toFixed(2); }

// ── Component ─────────────────────────────────────────────────────────────────
export default function SmearAnalysisCalculator() {

  useEffect(() => { trackCalcUse("smear-analysis-calculator"); }, []);

  // ─ Survey Header ─
  const [surveyId,     setSurveyId]     = useState("");
  const [surveyDate,   setSurveyDate]   = useState("");
  const [site,         setSite]         = useState("");
  const [building,     setBuilding]     = useState("");
  const [location,     setLocation]     = useState("");
  const [rct,          setRct]          = useState("");
  const [rwpNum,       setRwpNum]       = useState("");
  const [purpose,      setPurpose]      = useState("");
  const [showInfo,     setShowInfo]     = useState(false);

  // ─ Instrument ─
  const [instrModel, setInstrModel] = useState("");
  const [instrSn,    setInstrSn]    = useState("");
  const [instrCal,   setInstrCal]   = useState("");

  // ─ Background (single shared background count) ─
  const [bkgdCounts,   setBkgdCounts]   = useState("");
  const [bkgdDuration, setBkgdDuration] = useState("");  // minutes
  const [cf,           setCf]           = useState("1"); // correction factor
  const [cfBeta,       setCfBeta]       = useState("1"); // separate CF for beta if needed

  // ─ Smear parameters ─
  const [swipeArea, setSwipeArea] = useState("100");   // cm²
  const [reAlpha,   setReAlpha]   = useState("0.10");  // removal efficiency
  const [reBeta,    setReBeta]    = useState("0.10");
  const [groupIdx,  setGroupIdx]  = useState(3);       // default All β/γ
  const [customTotal,    setCustomTotal]    = useState("");
  const [customRemovable,setCustomRemovable]= useState("");

  const group = NUCLIDE_GROUPS[groupIdx];
  const removableLimit = group.id === "custom" ? (parseFloat(customRemovable) || 0) : group.removable;
  const totalLimit     = group.id === "custom" ? (parseFloat(customTotal)     || 0) : group.totalFixed;

  // ─ Survey Points ─
  const [points, setPoints] = useState<SurveyPoint[]>([
    newPoint("alpha"), newPoint("beta"),
  ]);
  const addPoint = (rad: "alpha" | "beta") =>
    setPoints(prev => [...prev, newPoint(rad)]);
  const removePoint = (id: number) =>
    setPoints(prev => prev.filter(p => p.id !== id));
  const updatePoint = (id: number, patch: Partial<SurveyPoint>) =>
    setPoints(prev => prev.map(p => p.id === id ? { ...p, ...patch } : p));

  // ─ Computed ─
  const bkgdCpm_n     = n(bkgdDuration) > 0 ? n(bkgdCounts) / n(bkgdDuration) : 0;
  const areaFactor    = n(swipeArea) / 100;  // normalizes dpm to per 100cm²

  const results = useMemo(() => points.map(pt => ({
    ...pt,
    result: calcPoint(
      pt,
      bkgdCpm_n, n(bkgdCounts), n(bkgdDuration),
      pt.radiation === "alpha" ? n(cf) : n(cfBeta),
      pt.radiation === "alpha" ? n(reAlpha) : n(reBeta),
      areaFactor,
      removableLimit, totalLimit,
    ),
  })), [points, bkgdCpm_n, bkgdCounts, bkgdDuration, cf, cfBeta, reAlpha, reBeta, areaFactor, removableLimit, totalLimit]);

  const alphaResults = results.filter(r => r.radiation === "alpha");
  const betaResults  = results.filter(r => r.radiation === "beta");

  const stats = useMemo(() => {
    const detected = results.filter(r => !r.result?.nonDetect && r.result !== undefined);
    const all = results.map(r => r.result?.surfaceConc || 0);
    const values = detected.map(r => r.result!.surfaceConc);
    const avg = values.length > 0 ? values.reduce((s, v) => s + v, 0) / values.length : 0;
    const max = values.length > 0 ? Math.max(...values) : 0;
    const aboveRemovable = results.filter(r => r.result?.aboveRemovable).length;
    const aboveTotal     = results.filter(r => r.result?.aboveTotal).length;
    const nonDetects     = results.filter(r => r.result?.nonDetect).length;
    return { avg, max, aboveRemovable, aboveTotal, nonDetects, detected: detected.length, total: results.length };
  }, [results]);

  const surveyPass = stats.aboveTotal === 0 && stats.aboveRemovable === 0;
  const hasResults = results.some(r => r.result && (n(r.grossCounts) > 0 || n(r.countDuration) > 0));

  useEffect(() => {
    if (hasResults && stats.max > 0) {
      bridgeSmearInput.save({ dpmPer100: stats.max, groupId: group.id, groupLabel: group.short });
    }
  }, [hasResults, stats.max, group.id, group.short]); // eslint-disable-line react-hooks/exhaustive-deps

  const fieldCls   = "w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40";
  const labelCls   = "text-[13px] font-mono text-muted-foreground uppercase tracking-wider";

  function handlePrint() {
    openNuclearReport({
      title:    "Surface Contamination Count Analysis",
      subtitle: "Swipe / Smear Release Survey — 10 CFR 835 Appendix D",
      standard: "10 CFR 835 Appendix D · NUREG-1507 · DOE-STD-1098-2008",
      surveyId:    surveyId,
      date:        surveyDate || new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      facility:    site,
      location:    [building, location].filter(Boolean).join(" / "),
      preparedBy:  rct,
      rwpNumber:   rwpNum,
      purpose:     purpose,
      instrument:  instrModel,
      instrSn:     instrSn,
      calDue:      instrCal,
      inputs: [
        { label: "Nuclide / Release Group",        value: group.label,     note: group.ref },
        { label: "Removable Limit",               value: removableLimit.toString(), unit: "dpm/100 cm²" },
        { label: "Total (Fixed) Limit",            value: totalLimit.toString(),     unit: "dpm/100 cm²" },
        { label: "Background Counts",             value: bkgdCounts,       unit: "counts" },
        { label: "Background Duration",           value: bkgdDuration,     unit: "min" },
        { label: "Background CPM",                value: bkgdCpm_n.toFixed(3), unit: "CPM" },
        { label: "Alpha Counting Factor (CF)",    value: cf },
        { label: "Beta Counting Factor (CF)",     value: cfBeta },
        { label: "Alpha Removal Efficiency (RE)", value: `${(parseFloat(reAlpha) * 100).toFixed(1)}%` },
        { label: "Beta Removal Efficiency (RE)",  value: `${(parseFloat(reBeta)  * 100).toFixed(1)}%` },
        { label: "Swipe Area",                    value: swipeArea, unit: "cm²" },
      ],
      results: [
        { label: "Survey Pass / Fail",                    value: surveyPass ? "PASS — RELEASE CRITERIA MET" : "FAIL — ABOVE LIMITS",       status: surveyPass ? "PASS" : "FAIL" },
        { label: "Total Survey Points",                   value: stats.total.toString() },
        { label: "Detected Points",                       value: stats.detected.toString(),     status: "INFO" },
        { label: "Non-Detect (ND) Points",                value: stats.nonDetects.toString(),   status: stats.nonDetects > 0 ? "ND" : "PASS" },
        { label: "Points Above Removable Limit",          value: stats.aboveRemovable.toString(), status: stats.aboveRemovable > 0 ? "WARN" : "PASS" },
        { label: "Points Above Total (Fixed) Limit",      value: stats.aboveTotal.toString(),     status: stats.aboveTotal > 0 ? "FAIL" : "PASS" },
        { label: "Max Surface Concentration",             value: stats.max > 0 ? fmtN(stats.max) : "< MDC", unit: "dpm/100 cm²", status: stats.max > totalLimit ? "FAIL" : stats.max > removableLimit ? "WARN" : "PASS" },
        { label: "Avg Surface Concentration (detected)",  value: stats.avg > 0 ? fmtN(stats.avg) : "< MDC", unit: "dpm/100 cm²", status: "INFO" },
      ],
      pointTable: hasResults ? {
        headers: ["Pt", "Rad", "Location", "Gross CPM", "Net CPM", "Activity (dpm)", "Lc (dpm)", "Surface (dpm/100cm²)", "MDC"],
        rows: results.map((pt, i) => {
          const r = pt.result;
          if (!r) return { cells: [String(i + 1), pt.radiation, pt.location || "—", "—", "—", "—", "—", "—", "—"], status: "INFO" as const };
          return {
            cells: [
              String(i + 1),
              pt.radiation === "alpha" ? "α" : "β",
              pt.location || "—",
              r.grossCpm.toFixed(2),
              r.netCpm.toFixed(2),
              r.nonDetect ? "ND" : fmtN(r.activity_dpm),
              fmtN(r.lc_dpm),
              r.nonDetect ? `< ${fmtN(r.mdc)}` : fmtN(r.surfaceConc),
              fmtN(r.mdc),
            ],
            status: r.nonDetect ? "ND" as const : r.aboveTotal ? "FAIL" as const : r.aboveRemovable ? "WARN" as const : "PASS" as const,
          };
        }),
      } : undefined,
      findings: [
        surveyPass
          ? "All survey points meet 10 CFR 835 Appendix D release criteria. Proceed to next release step per site Release Survey Procedure."
          : `RELEASE CRITERIA NOT MET: ${stats.aboveTotal} point(s) above total limit · ${stats.aboveRemovable} point(s) above removable limit. Decontamination and resurvey required.`,
        ...( stats.nonDetects > 0 ? [`${stats.nonDetects} non-detect result(s) present. Results reported as < MDC per NUREG-1507 Lc methodology. MDC values shown in point table.`] : []),
      ],
      references: [
        "10 CFR 835 Appendix D — Surface Contamination Values (dpm/100 cm²)",
        "NUREG-1507 — Minimum Detectable Concentrations with Typical Radiation Survey Instruments",
        "DOE-STD-1098-2008 — Radiological Control Standard (Section 4.5, Surface Contamination)",
        "Currie (1968) — Limits for Qualitative Detection and Quantitative Determination (Lc formula basis)",
      ],
    });
  }

  function PointRow({ pt }: { pt: typeof results[0] }) {
    const r = pt.result;
    const isAlpha = pt.radiation === "alpha";
    const radColor = isAlpha ? "text-orange-400" : "text-blue-400";
    const radBg    = isAlpha ? "bg-orange-400/5 border-orange-400/10" : "bg-blue-400/5 border-blue-400/10";

    return (
      <div className={`border rounded-xl p-3 space-y-3 ${radBg}`}>
        <div className="flex items-center gap-2">
          <span className={`text-xs font-bold font-mono ${radColor} w-4`}>{isAlpha ? "α" : "β"}</span>
          <div className="grid grid-cols-3 gap-2 flex-1">
            <div className="space-y-1">
              <label className={labelCls}>Location / ID</label>
              <input value={pt.location} onChange={e => updatePoint(pt.id, { location: e.target.value })}
                placeholder="e.g. Cell 3-A NE corner" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Gross Counts</label>
              <input type="number" step="any" min="0" value={pt.grossCounts}
                onChange={e => updatePoint(pt.id, { grossCounts: e.target.value })}
                placeholder="counts" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Count Duration (min)</label>
              <input type="number" step="any" min="0" value={pt.countDuration}
                onChange={e => updatePoint(pt.id, { countDuration: e.target.value })}
                placeholder="min" className={fieldCls} />
            </div>
          </div>
          <button onClick={() => removePoint(pt.id)}
            className="text-muted-foreground hover:text-destructive ml-1"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>

        {/* Computed results */}
        {r && (n(pt.grossCounts) > 0 || n(pt.countDuration) > 0) && (
          <div className="ml-6 grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs bg-muted/10 rounded-lg px-3 py-2">
            <div>
              <p className="text-muted-foreground text-[13px]">Net CPM</p>
              <p className={`font-mono font-bold ${r.netCpm < 0 ? "text-muted-foreground" : "text-foreground"}`}>{fmtCpm(r.netCpm)}</p>
            </div>
            <div>
              <p className="text-muted-foreground text-[13px]">Activity (dpm)</p>
              <p className={`font-mono ${r.nonDetect ? "text-muted-foreground" : radColor}`}>
                {r.nonDetect ? "ND" : fmtN(r.activity_dpm)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-[13px]">Lc / MDC (dpm)</p>
              <p className="font-mono text-foreground">{fmtN(r.lc_dpm)}</p>
            </div>
            <div>
              <p className="text-muted-foreground text-[13px]">Surface (dpm/100cm²)</p>
              <p className={`font-mono font-bold text-base ${r.nonDetect ? "text-muted-foreground" : r.aboveTotal ? "text-red-400" : r.aboveRemovable ? "text-yellow-400" : "text-primary"}`}>
                {r.nonDetect ? `< ${fmtN(r.mdc)}` : fmtN(r.surfaceConc)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-[13px]">MDC (dpm/100cm²)</p>
              <p className="font-mono text-foreground">{fmtN(r.mdc)}</p>
            </div>
            <div className="flex items-center">
              {r.nonDetect ? (
                <span className="flex items-center gap-1 text-primary text-xs font-bold"><CheckCircle2 className="w-3.5 h-3.5" /> ND — Pass</span>
              ) : r.aboveTotal ? (
                <span className="flex items-center gap-1 text-red-400 text-xs font-bold"><XCircle className="w-3.5 h-3.5" /> Above Limit</span>
              ) : r.aboveRemovable ? (
                <span className="flex items-center gap-1 text-yellow-400 text-xs font-bold"><AlertTriangle className="w-3.5 h-3.5" /> Above Removable</span>
              ) : (
                <span className="flex items-center gap-1 text-primary text-xs font-bold"><CheckCircle2 className="w-3.5 h-3.5" /> Pass</span>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground px-4 sm:px-6 py-10">
      <SiteMeta
        title="Surface Contamination Smear Analysis — 10 CFR 835 Release Survey | Kojie"
        description="Radiological swipe/smear count analysis: raw counts → background-corrected CPM → dpm/100cm² → MDC → pass/fail vs. 10 CFR 835 Appendix D release limits. Printable release survey report."
        keywords="smear analysis nuclear, surface contamination calculator, dpm 100cm2 release criteria, 10 CFR 835 surface limits, swipe test nuclear, release survey HP calculator, MDC smear"
        canonical={`${PLATFORM_URL}/smear-analysis-calculator`}
        jsonLd={[{
          "@context": "https://schema.org", "@type": "SoftwareApplication",
          "name": "Surface Contamination Count Analysis & Release Survey",
          "applicationCategory": "BusinessApplication",
          "applicationSubCategory": "Nuclear Engineering / Health Physics",
          "operatingSystem": "Web",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
          "description": "Raw counts → background subtraction → dpm/100cm² → MDC → 10 CFR 835 Appendix D pass/fail. Formal printable release survey report.",
          "url": "https://kojie.works/kojie-tools/smear-analysis-calculator",
          "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
        }]}
      />

      <div className="max-w-5xl mx-auto space-y-6">

        {/* ── Header ───────────────────────────────────────────────────────── */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <CheckCircle2 className="w-3.5 h-3.5" /> Free Tool · No Login Required
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold">
            Surface Contamination Count Analysis
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-3xl">
            Raw counts from swipe samples → background-corrected activity → dpm/100cm² →
            MDC per point → pass/fail against 10 CFR 835 Appendix D release limits.
            Generates a printable release survey report.
          </p>
          <button onClick={() => setShowInfo(v => !v)}
            className="flex items-center gap-1 text-xs text-primary/70 hover:text-primary">
            <Info className="w-3.5 h-3.5" /> {showInfo ? "Hide" : "Show"} formula reference
          </button>
          {showInfo && (
            <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground leading-relaxed space-y-2 max-w-3xl">
              <p><strong className="text-foreground">Net CPM</strong> = Gross CPM − Background CPM</p>
              <p><strong className="text-foreground">Lc (dpm)</strong> = 1.645 × √(B/t_b) × (t_b/t_c) × CF — Currie critical level. If Activity ≤ Lc, result is Non-Detect (ND).</p>
              <p><strong className="text-foreground">Activity (dpm)</strong> = Net CPM × CF — Correction Factor = 1/counting efficiency</p>
              <p><strong className="text-foreground">Surface Conc (dpm/100cm²)</strong> = Activity(dpm) / (RE × Swipe_Area_cm²/100) — Removal Efficiency: 10% is standard for dry alpha/beta smears; use 33% for wet smears on smooth surfaces.</p>
              <p><strong className="text-foreground">MDC (dpm/100cm²)</strong> = Lc(dpm) / (RE × Swipe_Area_cm²/100) — Minimum Detectable Concentration for this survey configuration.</p>
              <p><strong className="text-foreground">Release Criteria</strong> — Per 10 CFR 835 Appendix D. Removable limit is for single-swipe result. Total Fixed + Removable is the absolute surface limit.</p>
            </div>
          )}
        </div>

        {/* ── Survey Header ─────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-foreground">Survey Identification</h2>
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className={labelCls}>Survey ID / Logbook #</label>
              <input value={surveyId} onChange={e => setSurveyId(e.target.value)} placeholder="SV-2024-0214" className={fieldCls} />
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
              <label className={labelCls}>Building / Area</label>
              <input value={building} onChange={e => setBuilding(e.target.value)} placeholder="X-326" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Location Description</label>
              <input value={location} onChange={e => setLocation(e.target.value)} placeholder="Cell 3-A, Floor Level" className={fieldCls} />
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
          <div className="space-y-1">
            <label className={labelCls}>Survey Purpose</label>
            <input value={purpose} onChange={e => setPurpose(e.target.value)}
              placeholder="e.g. Pre-job survey, Post-decon release survey, Material release survey" className={fieldCls} />
          </div>
        </div>

        {/* ── Instrument & Background ───────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-foreground">Instrument Information & Background Count</h2>
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className={labelCls}>Instrument Model</label>
              <input value={instrModel} onChange={e => setInstrModel(e.target.value)} placeholder="HP-260 / Ludlum 2241" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Serial Number</label>
              <input value={instrSn} onChange={e => setInstrSn(e.target.value)} placeholder="SN-XXXXX" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Calibration Due Date</label>
              <input type="date" value={instrCal} onChange={e => setInstrCal(e.target.value)} className={fieldCls} />
            </div>
          </div>
          <div className="border-t border-border pt-4">
            <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-3">
              Background Count — taken before survey, used for all point calculations
            </p>
            <div className="grid sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label className={labelCls}>Background Counts</label>
                <input type="number" step="any" min="0" value={bkgdCounts}
                  onChange={e => setBkgdCounts(e.target.value)} placeholder="counts" className={fieldCls} />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Background Duration (min)</label>
                <input type="number" step="any" min="0" value={bkgdDuration}
                  onChange={e => setBkgdDuration(e.target.value)} placeholder="min" className={fieldCls} />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>α Correction Factor (CF)</label>
                <input type="number" step="any" min="0" value={cf}
                  onChange={e => setCf(e.target.value)} placeholder="1" className={fieldCls} />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>β Correction Factor (CF)</label>
                <input type="number" step="any" min="0" value={cfBeta}
                  onChange={e => setCfBeta(e.target.value)} placeholder="1" className={fieldCls} />
              </div>
            </div>
            {n(bkgdDuration) > 0 && n(bkgdCounts) >= 0 && (
              <div className="mt-2 flex items-center gap-3 bg-muted/20 rounded-lg px-3 py-2 text-xs">
                <span className="text-muted-foreground">Background CPM:</span>
                <span className="font-mono font-bold text-foreground">{fmtCpm(bkgdCpm_n)}</span>
                <span className="text-muted-foreground ml-4">σ_bkgd:</span>
                <span className="font-mono text-foreground">{n(bkgdDuration) > 0 ? fmtCpm(Math.sqrt(n(bkgdCounts)) / n(bkgdDuration)) : "—"}</span>
              </div>
            )}
          </div>
        </div>

        {/* ── Smear Parameters ─────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-foreground">Smear Parameters & Release Criteria</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className={labelCls}>Swipe Area (cm²)</label>
              <input type="number" step="any" min="1" value={swipeArea}
                onChange={e => setSwipeArea(e.target.value)} placeholder="100" className={fieldCls} />
              <p className="text-[13px] text-muted-foreground">Standard = 100 cm²</p>
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Alpha Removal Efficiency (RE)</label>
              <input type="number" step="0.01" min="0.01" max="1" value={reAlpha}
                onChange={e => setReAlpha(e.target.value)} placeholder="0.10" className={fieldCls} />
              <p className="text-[13px] text-muted-foreground">Dry alpha smear = 0.10; wet = 0.25–0.33</p>
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Beta Removal Efficiency (RE)</label>
              <input type="number" step="0.01" min="0.01" max="1" value={reBeta}
                onChange={e => setReBeta(e.target.value)} placeholder="0.10" className={fieldCls} />
              <p className="text-[13px] text-muted-foreground">Dry beta smear = 0.10; fixed surface = 1.0</p>
            </div>
          </div>

          <div className="space-y-2">
            <label className={labelCls}>Nuclide Group / Release Standard (10 CFR 835 Appendix D)</label>
            <div className="space-y-1.5">
              {NUCLIDE_GROUPS.map((g, i) => (
                <label key={g.id} className="flex items-start gap-2.5 cursor-pointer">
                  <input type="radio" checked={groupIdx === i} onChange={() => setGroupIdx(i)}
                    className="accent-primary mt-0.5" />
                  <div>
                    <span className={`text-sm ${groupIdx === i ? "text-foreground font-medium" : "text-muted-foreground"}`}>{g.label}</span>
                    {groupIdx === i && (
                      <p className="text-[13px] text-primary/70">{g.ref}</p>
                    )}
                  </div>
                  {groupIdx === i && g.id !== "custom" && (
                    <span className="ml-auto text-xs font-mono text-primary shrink-0">
                      Rem: {g.removable} / Total: {g.totalFixed} dpm/100cm²
                    </span>
                  )}
                </label>
              ))}
            </div>
            {group.id === "custom" && (
              <div className="grid sm:grid-cols-2 gap-3 pt-2">
                <div className="space-y-1">
                  <label className={labelCls}>Custom Removable Limit (dpm/100cm²)</label>
                  <input type="number" step="any" min="0" value={customRemovable}
                    onChange={e => setCustomRemovable(e.target.value)} placeholder="e.g. 200" className={fieldCls} />
                </div>
                <div className="space-y-1">
                  <label className={labelCls}>Custom Total Fixed+Removable Limit (dpm/100cm²)</label>
                  <input type="number" step="any" min="0" value={customTotal}
                    onChange={e => setCustomTotal(e.target.value)} placeholder="e.g. 1000" className={fieldCls} />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Survey Points ─────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 className="text-sm font-bold text-foreground">Survey Points</h2>
              <p className="text-[13px] text-muted-foreground mt-0.5">One row per smear collected. Each point uses the shared background count above.</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => addPoint("alpha")}
                className="flex items-center gap-1 text-xs text-orange-400 border border-orange-400/30 px-2.5 py-1.5 rounded-lg hover:bg-orange-400/10">
                <Plus className="w-3.5 h-3.5" /> Add α Point
              </button>
              <button onClick={() => addPoint("beta")}
                className="flex items-center gap-1 text-xs text-blue-400 border border-blue-400/30 px-2.5 py-1.5 rounded-lg hover:bg-blue-400/10">
                <Plus className="w-3.5 h-3.5" /> Add β Point
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {results.map(pt => <PointRow key={pt.id} pt={pt} />)}
          </div>
        </div>

        {/* ── Survey Summary ─────────────────────────────────────────────────── */}
        {hasResults && (
          <div className={`rounded-2xl border p-5 space-y-4 ${surveyPass ? "bg-primary/5 border-primary/20" : "bg-red-400/5 border-red-400/20"}`}>
            <div className="flex items-center gap-3">
              {surveyPass
                ? <CheckCircle2 className="w-6 h-6 text-primary" />
                : <XCircle className="w-6 h-6 text-red-400" />}
              <div>
                <h2 className={`text-lg font-display font-bold ${surveyPass ? "text-primary" : "text-red-400"}`}>
                  {surveyPass ? "Survey Pass — All Points Within Limits" : `Survey Fail — ${stats.aboveTotal > 0 ? stats.aboveTotal + " point(s) exceed total limit" : stats.aboveRemovable + " point(s) exceed removable limit"}`}
                </h2>
                <p className="text-xs text-muted-foreground">
                  Limits: Removable {removableLimit > 0 ? removableLimit : "—"} dpm/100cm² · Total Fixed+Removable {totalLimit > 0 ? totalLimit : "—"} dpm/100cm² · {group.short}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              {[
                { label: "Total Points",           value: stats.total,                color: "text-foreground" },
                { label: "Non-Detects (ND)",       value: stats.nonDetects,           color: "text-primary" },
                { label: "Above Removable Limit",  value: stats.aboveRemovable,       color: stats.aboveRemovable > 0 ? "text-yellow-400" : "text-primary" },
                { label: "Above Total Limit",      value: stats.aboveTotal,           color: stats.aboveTotal > 0 ? "text-red-400" : "text-primary" },
              ].map(c => (
                <div key={c.label} className="bg-muted/20 rounded-xl px-3 py-2.5">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{c.label}</p>
                  <p className={`text-2xl font-display font-bold ${c.color}`}>{c.value}</p>
                </div>
              ))}
            </div>
            {stats.detected > 0 && (
              <div className="grid sm:grid-cols-2 gap-3 text-sm">
                <div className="bg-muted/20 rounded-xl px-3 py-2.5">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Average (detected points)</p>
                  <p className="text-2xl font-display font-bold text-foreground">{fmtN(stats.avg)} <span className="text-xs font-normal text-muted-foreground">dpm/100cm²</span></p>
                </div>
                <div className="bg-muted/20 rounded-xl px-3 py-2.5">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Maximum Detected</p>
                  <p className={`text-2xl font-display font-bold ${stats.max > totalLimit ? "text-red-400" : stats.max > removableLimit ? "text-yellow-400" : "text-foreground"}`}>
                    {fmtN(stats.max)} <span className="text-xs font-normal text-muted-foreground">dpm/100cm²</span>
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── FORMAL REPORT ─────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="bg-muted/40 border-b border-border px-6 py-4 flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 className="text-lg font-bold text-foreground">Surface Contamination Release Survey</h2>
              <p className="text-xs text-muted-foreground">Per 10 CFR 835 Appendix D · {group.short}</p>
            </div>
            <DownloadGate
              onProceed={handlePrint}
              label="Print Calc Sheet"
              className="flex items-center gap-2 text-xs bg-primary text-primary-foreground px-4 py-2 rounded-lg font-bold hover:bg-primary/90 disabled:opacity-60"
            >
              <Printer className="w-3.5 h-3.5" /> Print Calc Sheet
            </DownloadGate>
          </div>

          <div className="p-6 space-y-0">
            {/* Header block */}
            <div className="border border-border rounded-t-lg grid grid-cols-2 sm:grid-cols-4 divide-x divide-border text-xs">
              {[
                ["Survey ID / Logbook #", surveyId || "—"],
                ["Date", surveyDate || "—"],
                ["Site", site || "—"],
                ["Building / Location", `${building || "—"} / ${location || "—"}`],
                ["RCT / HP", rct || "—"],
                ["RWP Number", rwpNum || "—"],
                ["Instrument", `${instrModel || "—"} · S/N ${instrSn || "—"}`],
                ["Cal Due", instrCal || "—"],
              ].map(([k, v]) => (
                <div key={k} className="px-3 py-2">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wide mb-0.5">{k}</p>
                  <p className="text-foreground font-medium truncate">{v}</p>
                </div>
              ))}
            </div>

            {/* Survey parameters */}
            <div className="border border-border border-t-0 grid grid-cols-3 sm:grid-cols-6 divide-x divide-border text-xs">
              {[
                ["Bkgd Counts", bkgdCounts || "—"],
                ["Bkgd Duration (min)", bkgdDuration || "—"],
                ["Background CPM", n(bkgdDuration) > 0 ? fmtCpm(bkgdCpm_n) : "—"],
                ["Swipe Area (cm²)", swipeArea || "100"],
                ["α RE", reAlpha || "—"],
                ["β RE", reBeta || "—"],
              ].map(([k, v]) => (
                <div key={k} className="px-3 py-2">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wide mb-0.5">{k}</p>
                  <p className="text-foreground font-medium">{v}</p>
                </div>
              ))}
            </div>

            {/* Release limits row */}
            <div className="border border-border border-t-0 bg-muted/10 px-4 py-2 text-xs flex items-center gap-6">
              <span className="font-bold text-foreground">{group.label}</span>
              <span className="text-muted-foreground">Removable Limit: <strong className="text-foreground">{removableLimit > 0 ? removableLimit : "—"} dpm/100cm²</strong></span>
              <span className="text-muted-foreground">Total Fixed+Removable: <strong className="text-foreground">{totalLimit > 0 ? totalLimit : "—"} dpm/100cm²</strong></span>
            </div>

            {/* Results table */}
            <div className="border border-border border-t-0 overflow-x-auto">
              <table className="w-full text-xs min-w-[700px]">
                <thead>
                  <tr className="bg-muted/20 border-b border-border">
                    <th className="px-3 py-2 text-left font-mono text-[13px] text-muted-foreground uppercase">#</th>
                    <th className="px-3 py-2 text-left font-mono text-[13px] text-muted-foreground uppercase">Location / ID</th>
                    <th className="px-3 py-2 text-center font-mono text-[13px] text-muted-foreground uppercase">Type</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Gross Cts</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Duration (min)</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Net CPM</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Activity (dpm)</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Surface (dpm/100cm²)</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">MDC (dpm/100cm²)</th>
                    <th className="px-3 py-2 text-center font-mono text-[13px] text-muted-foreground uppercase">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((pt, i) => {
                    const r = pt.result;
                    const isAlpha = pt.radiation === "alpha";
                    return (
                      <tr key={pt.id} className="border-b border-border/40">
                        <td className="px-3 py-2 text-muted-foreground">{i + 1}</td>
                        <td className="px-3 py-2 text-foreground">{pt.location || "—"}</td>
                        <td className={`px-3 py-2 text-center font-mono font-bold ${isAlpha ? "text-orange-400" : "text-blue-400"}`}>{isAlpha ? "α" : "β"}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{pt.grossCounts || "—"}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{pt.countDuration || "—"}</td>
                        <td className={`px-3 py-2 text-right font-mono ${r && r.netCpm < 0 ? "text-muted-foreground" : "text-foreground"}`}>{r ? fmtCpm(r.netCpm) : "—"}</td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{r ? (r.nonDetect ? "ND" : fmtN(r.activity_dpm)) : "—"}</td>
                        <td className={`px-3 py-2 text-right font-mono font-semibold ${r?.aboveTotal ? "text-red-400" : r?.aboveRemovable ? "text-yellow-400" : "text-foreground"}`}>
                          {r ? (r.nonDetect ? `< ${fmtN(r.mdc)}` : fmtN(r.surfaceConc)) : "—"}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">{r ? fmtN(r.mdc) : "—"}</td>
                        <td className="px-3 py-2 text-center">
                          {!r ? "—" : r.nonDetect ? (
                            <span className="text-primary font-bold text-[13px]">ND / PASS</span>
                          ) : r.aboveTotal ? (
                            <span className="text-red-400 font-bold text-[13px]">FAIL — ABOVE TOTAL</span>
                          ) : r.aboveRemovable ? (
                            <span className="text-yellow-400 font-bold text-[13px]">FAIL — REMOVABLE</span>
                          ) : (
                            <span className="text-primary font-bold text-[13px]">PASS</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Summary block */}
            {hasResults && (
              <div className="border border-border border-t-0 grid sm:grid-cols-4 divide-x divide-border text-xs">
                {[
                  ["Total Points", stats.total.toString()],
                  ["Non-Detects", stats.nonDetects.toString()],
                  ["Maximum Detected (dpm/100cm²)", stats.max > 0 ? fmtN(stats.max) : "All ND"],
                  ["Average Detected (dpm/100cm²)", stats.avg > 0 ? fmtN(stats.avg) : "All ND"],
                ].map(([k, v]) => (
                  <div key={k} className="px-4 py-3">
                    <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wide mb-0.5">{k}</p>
                    <p className="text-foreground font-bold font-mono text-sm">{v}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Survey verdict */}
            <div className="border border-border border-t-0 px-4 py-3">
              <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-bold ${surveyPass ? "bg-primary/10 text-primary" : "bg-red-400/10 text-red-400"}`}>
                {surveyPass ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                {surveyPass
                  ? "SURVEY PASS — All Points Within 10 CFR 835 Appendix D Limits"
                  : `SURVEY FAIL — Remediation Required · ${stats.aboveTotal} point(s) above total limit · ${stats.aboveRemovable} above removable limit`}
              </div>
              {purpose && <p className="text-xs text-muted-foreground mt-1.5">Purpose: {purpose}</p>}
            </div>

            {/* Signature block */}
            <div className="border border-border border-t-0 rounded-b-lg grid grid-cols-2 divide-x divide-border text-xs">
              {["Performed by (RCT/HP)", "Supervisor Review / HP Supervisor"].map(label => (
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
              Verify all release criteria against current site-specific RCM and 10 CFR 835 Appendix D.
              Removal efficiency values must be validated per site HP procedures.
            </p>
          </div>
        </div>

        <NuclearAIPanel
          calculator="smear-converter"
          inputs={{ nuclideGroup: group.short, measurementPoints: results.length }}
          outputs={{ avgSurfaceConc_dpm100cm2: stats.avg, maxSurfaceConc_dpm100cm2: stats.max, aboveRemovableLimit: stats.aboveRemovable, aboveTotalLimit: stats.aboveTotal, nonDetects: stats.nonDetects }}
        />
        <CalcLeadCapture hasResult={hasResults} source="smear-analysis-calculator" />

        {hasResults && stats.max > 0 && (
          <div className="px-6 pb-6">
            <a
              href="/kojie-tools/smear-converter"
              className="flex items-center justify-between w-full p-4 rounded-xl bg-primary/5 border border-primary/20 hover:bg-primary/10 transition-colors group"
            >
              <div>
                <p className="text-[13px] font-mono text-primary uppercase tracking-wider mb-0.5">Next Step in the HP Workflow</p>
                <p className="text-sm font-semibold text-foreground">Convert surface reading → volumetric activity → 10 CFR 61 Waste Class</p>
                <p className="text-xs text-muted-foreground mt-0.5">Max detected: {fmtN(stats.max)} dpm/100cm² — pre-loaded in next tool</p>
              </div>
              <ArrowRight className="w-5 h-5 text-primary group-hover:translate-x-1 transition-transform shrink-0 ml-4" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
