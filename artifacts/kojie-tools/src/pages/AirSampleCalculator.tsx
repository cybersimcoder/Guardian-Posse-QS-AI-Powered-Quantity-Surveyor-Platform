/**
 * Radiological Airborne Radioactivity Field Count Report
 *
 * Matches the standard HP Department Air Sample Calculation Sheet used
 * at nuclear D&D sites (Portsmouth GDP and similar facilities).
 *
 * Calculation chain:
 *  1. Flow Rate × Sample Time → Sample Volume (mL)
 *  2. Background CPM = Bkgd Counts / Bkgd Duration
 *  3. Gross CPM = Gross Counts / Count Duration
 *  4. Net CPM = Gross CPM − Background CPM
 *  5. Lc (dpm) = 1.645 × √(B/t_b) × (t_b/t_c) × CF
 *  6. Activity (dpm) = Net CPM × CF
 *  7. Air Conc (μCi/mL) = Activity(dpm) × 4.5E-7 / (V_mL × CE)
 *  8. DAC Fraction = Air Conc / DAC
 *  9. DAC-Hours = DAC Fraction × Sample Hours
 * 10. DAC-Hours w/PF = DAC-Hours / PF
 *
 * Refs: 10 CFR 835.209(c); DOE-STD-1098-2008; NRC RP Handbook
 */
import { useState, useMemo, useEffect } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { DownloadGate } from "@/components/DownloadGate";
import CrossCalcBanner from "@/components/CrossCalcBanner";
import { trackCalcUse } from "@/lib/calcTrack";
import { useTranslation } from "react-i18next";
import { bridgeDac, bridgeAirSample } from "@/lib/calcDataBridge";
import {
  FlaskConical, Wind, Printer, CheckCircle2, AlertTriangle,
  Info, ChevronDown, Plus, Trash2, Activity, RefreshCw,
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { openNuclearReport } from "@/lib/openNuclearReport";
import { PLATFORM_URL } from "@/lib/platform";
import NuclearAIPanel from "@/components/NuclearAIPanel";

// ── Constants ─────────────────────────────────────────────────────────────────
// Exact derivations (matches RadiationUnitConverter.tsx and SI definitions):
//   1 dpm = (1/60) Bq = 1/(60 × 3.7×10⁴) µCi = 4.5045045×10⁻⁷ µCi
//   1 ft³ = (0.3048 m)³ × 10⁶ mL/m³ = 0.028316846592 m³ × 10⁶ = 28,316.846592 mL
const CF_DPM_TO_UCI = 4.5045e-7;   // 1 dpm = 4.5045×10⁻⁷ µCi (exact 4.5045045e-7)
const FT3_TO_ML = 28316.846592;    // 1 ft³ = 28,316.85 mL (exact, ft³ = 0.3048³ m³)
const L_TO_ML = 1000;              // 1 L = 1,000 mL (exact)

// ── Types ─────────────────────────────────────────────────────────────────────
interface Issue {
  id: number;
  samplerIdNum: string;
  calDue: string;
  rwpNum: string;
  taskNo: string;
  onDate: string;
  onTime: string;
  offDate: string;
  offTime: string;
  sampleTimeMin: string;
  flowRateOn: string;
  flowRateOff: string;
  flowUnit: "Lpm" | "cfm";
  avgFlowRate: string;   // auto or manual
  avgOverride: boolean;
  sampleVolMl: string;   // auto or manual
  volOverride: boolean;
}

interface CountRow {
  bkgdDuration: string;    // minutes
  bkgdCounts: string;      // counts
  grossDuration: string;   // minutes
  grossCounts: string;     // counts
  correctionFactor: string; // CF = 1/efficiency (dpm/CPM)
}

interface CrewMember { name: string; badge: string; }

let _id = 1;
const newIssue = (): Issue => ({
  id: _id++,
  samplerIdNum: "", calDue: "", rwpNum: "", taskNo: "",
  onDate: "", onTime: "", offDate: "", offTime: "",
  sampleTimeMin: "", flowRateOn: "", flowRateOff: "",
  flowUnit: "Lpm", avgFlowRate: "", avgOverride: false,
  sampleVolMl: "", volOverride: false,
});

const emptyCount = (): CountRow => ({ bkgdDuration: "", bkgdCounts: "", grossDuration: "", grossCounts: "", correctionFactor: "1" });

// ── Helpers ───────────────────────────────────────────────────────────────────
function n(v: string) { return parseFloat(v) || 0; }

function calcCount(c: CountRow) {
  const tb = n(c.bkgdDuration);
  const B  = n(c.bkgdCounts);
  const tc = n(c.grossDuration);
  const G  = n(c.grossCounts);
  const CF = n(c.correctionFactor) || 1;

  const bkgdCpm  = tb > 0 ? B / tb : 0;
  const grossCpm = tc > 0 ? G / tc : 0;
  const netCpm   = grossCpm - bkgdCpm;

  // Lc (dpm) = 1.645 × √(B/t_b) × (t_b/t_c) × CF
  const lc_dpm = (tb > 0 && tc > 0 && B >= 0)
    ? 1.645 * Math.sqrt(B / tb) * (tb / tc) * CF
    : 0;

  const activity_dpm = netCpm > 0 ? netCpm * CF : 0;

  return { bkgdCpm, grossCpm, netCpm, lc_dpm, activity_dpm, CF, tb, tc };
}

function fmt(v: number, decimals = 4): string {
  if (!isFinite(v) || v === 0) return "0";
  return v.toFixed(decimals);
}
function fmtSci(v: number): string {
  if (!isFinite(v) || v === 0) return "0";
  if (Math.abs(v) < 0.001 || Math.abs(v) > 99999) return v.toExponential(4);
  return v.toPrecision(5).replace(/\.?0+$/, "");
}
function fmtCpm(v: number): string { return Math.abs(v) < 0.001 ? "0.0000" : v.toFixed(4); }

const RESPIRATOR_OPTIONS = [
  { label: "Half-face Air Purifying (APR) — PF 10",   pf: 10  },
  { label: "Full-face APR — PF 50",                    pf: 50  },
  { label: "PAM (Powered Air-Purifying) — PF 50",      pf: 50  },
  { label: "SCBA / SAR Positive-Pressure — PF 1000",   pf: 1000 },
  { label: "No Respiratory Protection — PF 1",         pf: 1   },
];
const CE_OPTIONS = [
  { label: "Low-Volume (LV) or PAM — CE 0.8",          ce: 0.8 },
  { label: "High-Volume (HV) — CE 0.5",                ce: 0.5 },
];

const RADNET_STATES = [
  ["AL","Alabama"],["AK","Alaska"],["AZ","Arizona"],["AR","Arkansas"],["CA","California"],
  ["CO","Colorado"],["CT","Connecticut"],["DE","Delaware"],["FL","Florida"],["GA","Georgia"],
  ["HI","Hawaii"],["ID","Idaho"],["IL","Illinois"],["IN","Indiana"],["IA","Iowa"],
  ["KS","Kansas"],["KY","Kentucky"],["LA","Louisiana"],["ME","Maine"],["MD","Maryland"],
  ["MA","Massachusetts"],["MI","Michigan"],["MN","Minnesota"],["MS","Mississippi"],["MO","Missouri"],
  ["MT","Montana"],["NE","Nebraska"],["NV","Nevada"],["NH","New Hampshire"],["NJ","New Jersey"],
  ["NM","New Mexico"],["NY","New York"],["NC","North Carolina"],["ND","North Dakota"],["OH","Ohio"],
  ["OK","Oklahoma"],["OR","Oregon"],["PA","Pennsylvania"],["RI","Rhode Island"],["SC","South Carolina"],
  ["SD","South Dakota"],["TN","Tennessee"],["TX","Texas"],["UT","Utah"],["VT","Vermont"],
  ["VA","Virginia"],["WA","Washington"],["WV","West Virginia"],["WI","Wisconsin"],["WY","Wyoming"],
];

// ── Main Component ────────────────────────────────────────────────────────────
export default function AirSampleCalculator() {

  useEffect(() => { trackCalcUse("air-sample-calculator"); }, []);

  // ── Bridge: load DAC values from DAC Calculator (B1 consumer) ──────────────
  const { t } = useTranslation();
  const [dacBridge, setDacBridge] = useState(() => bridgeDac.load());

  // ─ Sample header ─
  const [sampleId,      setSampleId]      = useState("");
  const [site,          setSite]          = useState("");
  const [rctStart,      setRctStart]      = useState("");
  const [rctStop,       setRctStop]       = useState("");
  const [badge1,        setBadge1]        = useState("");
  const [badge2,        setBadge2]        = useState("");
  const [building,      setBuilding]      = useState("");
  const [location,      setLocation]      = useState("");
  const [workActivity,  setWorkActivity]  = useState("");
  const [sampleReason,  setSampleReason]  = useState("");
  const [samplerType,   setSamplerType]   = useState("");
  const [respiratorType,setRespiratorType]= useState("");
  const [alphaDacInput, setAlphaDacInput] = useState("");   // μCi/mL — e.g. 9e-12 for Am-241
  const [betaDacInput,  setBetaDacInput]  = useState("");   // μCi/mL
  const [showInfo,      setShowInfo]      = useState(false);

  // ─ EPA RadNet reference panel ─
  const [radnetState,   setRadnetState]   = useState("KS");
  const [radnetData,    setRadnetData]    = useState<{ avgUremHr: number; mremPerYear: number; note: string } | null>(null);
  const [radnetLoading, setRadnetLoading] = useState(false);
  const [radnetError,   setRadnetError]   = useState("");

  async function loadRadnet() {
    setRadnetLoading(true); setRadnetError(""); setRadnetData(null);
    try {
      const apiPrefix = import.meta.env.PROD ? "/api" : "/api-server/api";
      const r = await fetch(`${window.location.origin}${apiPrefix}/epa/radnet?state=${radnetState}`);
      const j = await r.json();
      if (!r.ok) { setRadnetError(j.error ?? "RadNet lookup failed"); return; }
      setRadnetData(j.ambientGamma ?? null);
    } catch { setRadnetError("Could not reach RadNet API — check network"); }
    finally { setRadnetLoading(false); }
  }

  // ─ Issuance ─
  const [issues, setIssues] = useState<Issue[]>([newIssue()]);
  const updateIssue = (id: number, patch: Partial<Issue>) =>
    setIssues(prev => prev.map(i => i.id === id ? { ...i, ...patch } : i));
  const removeIssue = (id: number) => setIssues(prev => prev.filter(i => i.id !== id));

  // ─ Work crew ─
  const [workerName,  setWorkerName]  = useState("");
  const [workerBadge, setWorkerBadge] = useState("");
  const [crew, setCrew] = useState<CrewMember[]>([{ name: "", badge: "" }, { name: "", badge: "" }, { name: "", badge: "" }]);

  // ─ Counter ─
  const [counterModel, setCounterModel] = useState("");
  const [counterSn,    setCounterSn]    = useState("");
  const [calDue,       setCalDue]       = useState("");

  // ─ Field counts ─
  const [alpha, setAlpha] = useState<CountRow>(emptyCount());
  const [beta,  setBeta]  = useState<CountRow>(emptyCount());

  // ─ Protection & CE ─
  const [pfIdx, setPfIdx] = useState(1);   // default Full-face PF=50
  const [ceIdx, setCeIdx] = useState(0);   // default Low-Vol CE=0.8
  const PF = RESPIRATOR_OPTIONS[pfIdx].pf;
  const CE = CE_OPTIONS[ceIdx].ce;

  // ── Derived: issuance totals ──────────────────────────────────────────────
  const issueCalcs = useMemo(() => issues.map(iss => {
    // Auto-compute sample time from on/off timestamps
    let sampleTimeMin = n(iss.sampleTimeMin);
    if (!iss.sampleTimeMin && iss.onDate && iss.onTime && iss.offDate && iss.offTime) {
      const on  = new Date(`${iss.onDate}T${iss.onTime}`);
      const off = new Date(`${iss.offDate}T${iss.offTime}`);
      if (off > on) sampleTimeMin = (off.getTime() - on.getTime()) / 60000;
    }

    // Auto-compute average flow rate
    const flowOn  = n(iss.flowRateOn);
    const flowOff = n(iss.flowRateOff);
    let avgFlow = iss.avgOverride ? n(iss.avgFlowRate) : (flowOn + flowOff) / 2;
    if (!iss.flowRateOn && !iss.flowRateOff) avgFlow = 0;

    // Auto-compute sample volume
    const convFactor = iss.flowUnit === "cfm" ? FT3_TO_ML : L_TO_ML;
    let volMl = iss.volOverride ? n(iss.sampleVolMl) : avgFlow * sampleTimeMin * convFactor;

    return { ...iss, sampleTimeMin, avgFlow, volMl };
  }), [issues]);

  const totalMinutes  = useMemo(() => issueCalcs.reduce((s, i) => s + i.sampleTimeMin, 0), [issueCalcs]);
  const totalVolumeMl = useMemo(() => issueCalcs.reduce((s, i) => s + i.volMl, 0), [issueCalcs]);
  const sampleHours   = totalMinutes / 60;

  // ── Field count calculations ──────────────────────────────────────────────
  const aCalc = useMemo(() => calcCount(alpha), [alpha]);
  const bCalc = useMemo(() => calcCount(beta),  [beta]);

  // ── Air concentration & DAC ───────────────────────────────────────────────
  const V  = totalVolumeMl;
  const alphaDac = parseFloat(alphaDacInput) || 0;
  const betaDac  = parseFloat(betaDacInput)  || 0;

  const alphaAirConc = (V > 0 && CE > 0 && aCalc.activity_dpm > 0)
    ? aCalc.activity_dpm * CF_DPM_TO_UCI / (V * CE) : 0;
  const betaAirConc  = (V > 0 && CE > 0 && bCalc.activity_dpm > 0)
    ? bCalc.activity_dpm * CF_DPM_TO_UCI / (V * CE) : 0;

  const alphaDacFrac = alphaDac > 0 ? alphaAirConc / alphaDac : 0;
  const betaDacFrac  = betaDac  > 0 ? betaAirConc  / betaDac  : 0;

  const alphaDacHrs  = alphaDacFrac * sampleHours;
  const betaDacHrs   = betaDacFrac  * sampleHours;
  const totalDacHrs  = alphaDacHrs + betaDacHrs;
  const dacHrsWPF    = PF > 0 ? totalDacHrs / PF : totalDacHrs;

  const hasResult    = aCalc.activity_dpm > 0 || bCalc.activity_dpm > 0;
  const aboveReportable = totalDacHrs > 0.1;

  // ── Bridge: publish CEDE estimate to ALARA Calculator (B2 producer) ───────
  // 2,000 DAC-hrs = 1 ALI ≈ 5,000 mrem CEDE per 10 CFR 835 App A
  useEffect(() => {
    if (totalDacHrs <= 0) return;
    bridgeAirSample.save({
      sampleId, building, location, workActivity,
      totalDacHrs:    +totalDacHrs.toFixed(4),
      dacHrsWithPF:   +dacHrsWPF.toFixed(4),
      sampleHours:    +sampleHours.toFixed(2),
      cedeEstimate_mrem: +(totalDacHrs * 2.5).toFixed(2),
      alphaAirConc_uCi_mL: alphaAirConc,
      betaAirConc_uCi_mL:  betaAirConc,
      pf: PF,
    });
  }, [totalDacHrs, dacHrsWPF, sampleHours, sampleId, building, location, workActivity, alphaAirConc, betaAirConc, PF]);

  // ── Field helpers ─────────────────────────────────────────────────────────
  const fieldCls = "w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40";
  const labelCls = "text-[13px] font-mono text-muted-foreground uppercase tracking-wider";

  function handlePrint() {
    openNuclearReport({
      title:    "Radiological Air Sample Field Count Report",
      subtitle: "DAC-Hour Assessment · 10 CFR 835 Airborne Radioactivity Evaluation",
      standard: "10 CFR 835.209 · 10 CFR 835.702 · DOE-STD-1098-2008 · EPA-402-R-11-001",
      surveyId:    sampleId,
      date:        new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      facility:    site,
      location:    [building, location].filter(Boolean).join(" / "),
      preparedBy:  samplerType,
      instrument:  counterModel,
      instrSn:     counterSn,
      calDue:      calDue,
      purpose:     workActivity,
      inputs: [
        { label: "Sample Type / Sampler",      value: samplerType || "—" },
        { label: "Work Activity",              value: workActivity || "—" },
        { label: "Sample Reason",              value: sampleReason || "—" },
        { label: "Respirator Used",            value: respiratorType || "None" },
        { label: "Total Sample Time",          value: totalMinutes.toFixed(1), unit: "min", note: `= ${sampleHours.toFixed(3)} hrs` },
        { label: "Total Sample Volume",        value: V > 0 ? V.toExponential(4) : "0", unit: "mL" },
        { label: "Protection Factor (PF)",     value: PF.toString(), note: RESPIRATOR_OPTIONS[pfIdx].label },
        { label: "Collection Efficiency (CE)", value: CE.toString(), note: CE_OPTIONS[ceIdx].label },
        { label: "Alpha DAC",                  value: alphaDacInput || "not entered", unit: "µCi/mL" },
        { label: "Beta/Gamma DAC",             value: betaDacInput  || "not entered", unit: "µCi/mL" },
      ],
      calcChain: hasResult ? [
        {
          step:    "Background Subtraction — Alpha",
          formula: `Net α CPM = Gross α CPM − Background α CPM = ${fmtCpm(aCalc.grossCpm)} − ${fmtCpm(aCalc.bkgdCpm)}`,
          result:  `Net α CPM = ${fmtCpm(aCalc.netCpm)} · Activity = ${fmtSci(aCalc.activity_dpm)} dpm`,
        },
        {
          step:    "Background Subtraction — Beta/Gamma",
          formula: `Net β CPM = ${fmtCpm(bCalc.grossCpm)} − ${fmtCpm(bCalc.bkgdCpm)}`,
          result:  `Net β CPM = ${fmtCpm(bCalc.netCpm)} · Activity = ${fmtSci(bCalc.activity_dpm)} dpm`,
        },
        {
          step:    "Air Concentration — Alpha",
          formula: `C_α = Activity / (Volume × CE) = ${fmtSci(aCalc.activity_dpm)} dpm × (1/2.22×10⁶) / (${V > 0 ? V.toExponential(3) : "V"} mL × ${CE})`,
          result:  alphaAirConc > 0 ? `${fmtSci(alphaAirConc)} µCi/mL` : "Below detection",
        },
        {
          step:    "Air Concentration — Beta/Gamma",
          formula: `C_β = ${fmtSci(bCalc.activity_dpm)} dpm × (1/2.22×10⁶) / (${V > 0 ? V.toExponential(3) : "V"} mL × ${CE})`,
          result:  betaAirConc > 0 ? `${fmtSci(betaAirConc)} µCi/mL` : "Below detection",
        },
        {
          step:    "DAC Fractions",
          formula: `α fraction = C_α / DAC_α; β fraction = C_β / DAC_β`,
          result:  `α: ${fmtSci(alphaDacFrac)} · β: ${fmtSci(betaDacFrac)} · Total: ${fmtSci(alphaDacFrac + betaDacFrac)}`,
        },
        {
          step:    "DAC-Hours",
          formula: `DAC-hrs = Σ(C/DAC) × sample hours = ${fmtSci(alphaDacFrac + betaDacFrac)} × ${sampleHours.toFixed(3)} hrs`,
          result:  `${totalDacHrs.toFixed(4)} DAC-hrs unprotected · ${dacHrsWPF.toFixed(4)} with PF=${PF}`,
        },
      ] : [],
      results: [
        { label: "Alpha Air Concentration",    value: alphaAirConc > 0 ? fmtSci(alphaAirConc) : "< LLD", unit: "µCi/mL",    status: "INFO" },
        { label: "Beta/Gamma Air Concentration", value: betaAirConc > 0 ? fmtSci(betaAirConc) : "< LLD", unit: "µCi/mL",   status: "INFO" },
        { label: "Alpha DAC Fraction",         value: fmtSci(alphaDacFrac), status: alphaDacFrac >= 1 ? "FAIL" : alphaDacFrac > 0.1 ? "WARN" : "PASS" },
        { label: "Beta DAC Fraction",          value: fmtSci(betaDacFrac),  status: betaDacFrac  >= 1 ? "FAIL" : betaDacFrac  > 0.1 ? "WARN" : "PASS" },
        { label: "Total DAC-Hours (unprotected)", value: totalDacHrs.toFixed(4), unit: "DAC-hrs", status: totalDacHrs >= 100 ? "FAIL" : totalDacHrs >= 40 ? "WARN" : totalDacHrs >= 12 ? "INFO" : "PASS" },
        { label: "DAC-Hours with PF",          value: dacHrsWPF.toFixed(4),   unit: `DAC-hrs (PF=${PF})`, status: dacHrsWPF >= 100 ? "FAIL" : dacHrsWPF >= 12 ? "WARN" : "PASS" },
        { label: "CEDE Estimate",              value: `${(totalDacHrs * 2.5).toFixed(2)} mrem`, note: "2,000 DAC-hrs = 1 ALI ≈ 5,000 mrem per 10 CFR 835 App A", status: "INFO" },
        { label: "Above 0.1 DAC-hr Reportable", value: aboveReportable ? "YES — Report required" : "NO",  status: aboveReportable ? "WARN" : "PASS" },
      ],
      findings: hasResult ? [
        totalDacHrs >= 100
          ? "PROTECTIVE ACTION LEVEL EXCEEDED (≥100 DAC-hrs): Suspend work. Management notification and dose assessment required per 10 CFR 835.204."
          : totalDacHrs >= 40
          ? "INVESTIGATION LEVEL (≥40 DAC-hrs): Bioassay / internal dose investigation required per DOE-STD-1098-2008."
          : totalDacHrs >= 12
          ? "WEEKLY TRIGGER (≥12 DAC-hrs): Enhanced monitoring and RWP review required."
          : totalDacHrs > 0.1
          ? "Above 0.1 DAC-hr: Document in radiological work records."
          : "Sample results below ARA threshold. Standard controls apply.",
        ...( alphaDacFrac + betaDacFrac >= 0.1 ? ["Σ(C/DAC) ≥ 0.1: Confirm Airborne Radioactivity Area posting is in place per 10 CFR 835.603 Appendix A."] : []),
      ] : ["No count data entered — enter gross/background counts to generate findings."],
      references: [
        "10 CFR 835.209 — DAC values for airborne radioactivity; 2,000 DAC-hrs = 1 ALI",
        "10 CFR 835.603 / Appendix A — Airborne Radioactivity Area posting thresholds",
        "10 CFR 835.702 — Respiratory protection requirements",
        "DOE-STD-1098-2008 — Radiological Control Standard (Sections 5–6)",
        "EPA-402-R-11-001 — EPA Radiogenic Cancer Risk Models (dose context)",
        "Currie (1968) — Decision threshold and detection limit definitions",
      ],
    });
  }

  function CountRowInput({ label, value, onChange, row }: { label: string; value: CountRow; onChange: (v: CountRow) => void; row: "α" | "β" }) {
    const c = calcCount(value);
    const rowColor = row === "α" ? "text-orange-400" : "text-blue-400";
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <span className={`text-sm font-bold font-mono ${rowColor} w-4 shrink-0`}>{row}</span>
          <div className="grid grid-cols-5 gap-2 flex-1">
            <div className="space-y-1">
              <label className={labelCls}>Bkgd Duration (min)</label>
              <input type="number" step="any" min="0" value={value.bkgdDuration}
                onChange={e => onChange({ ...value, bkgdDuration: e.target.value })}
                placeholder="min" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Bkgd Counts</label>
              <input type="number" step="any" min="0" value={value.bkgdCounts}
                onChange={e => onChange({ ...value, bkgdCounts: e.target.value })}
                placeholder="counts" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Gross Duration (min)</label>
              <input type="number" step="any" min="0" value={value.grossDuration}
                onChange={e => onChange({ ...value, grossDuration: e.target.value })}
                placeholder="min" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Gross Counts</label>
              <input type="number" step="any" min="0" value={value.grossCounts}
                onChange={e => onChange({ ...value, grossCounts: e.target.value })}
                placeholder="counts" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Correction Factor</label>
              <input type="number" step="any" min="0" value={value.correctionFactor}
                onChange={e => onChange({ ...value, correctionFactor: e.target.value })}
                placeholder="1" className={fieldCls} />
            </div>
          </div>
        </div>

        {/* Computed row */}
        <div className="ml-6 grid grid-cols-4 gap-3 text-xs bg-muted/20 rounded-lg px-3 py-2">
          <div>
            <p className="text-muted-foreground text-[13px]">Bkgd CPM</p>
            <p className="font-mono text-foreground">{fmtCpm(c.bkgdCpm)}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-[13px]">Gross CPM</p>
            <p className="font-mono text-foreground">{fmtCpm(c.grossCpm)}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-[13px]">Net CPM</p>
            <p className={`font-mono font-bold ${c.netCpm < 0 ? "text-muted-foreground" : "text-foreground"}`}>{fmtCpm(c.netCpm)}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-[13px]">Counter Lc (dpm)</p>
            <p className="font-mono text-foreground">{fmtSci(c.lc_dpm)}</p>
          </div>
          <div className="col-span-2">
            <p className="text-muted-foreground text-[13px]">Activity (dpm)</p>
            <p className={`font-mono font-bold text-sm ${c.activity_dpm <= 0 ? "text-muted-foreground" : rowColor}`}>{c.activity_dpm > 0 ? fmtSci(c.activity_dpm) : c.netCpm <= 0 ? "ND (< Lc)" : "—"}</p>
          </div>
          <div className="col-span-2">
            <p className="text-muted-foreground text-[13px]">Formula: Lc = 1.645 × √(B/t_b) × (t_b/t_c) × CF</p>
            <p className="text-muted-foreground/60 font-mono text-[13px]">Activity = Net CPM × CF</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground px-4 sm:px-6 py-10">
      <SiteMeta
        title="Air Sample Field Count Report — Radiological HP | Kojie"
        description="Complete radiological airborne field count calculator: flow rate → sample volume → net CPM → activity → air concentration → DAC fraction → DAC-hours with protection factor."
        keywords="air sample calculator nuclear, DAC fraction calculator, radiological airborne activity, HP field count report, DAC-hours nuclear, airborne radioactivity monitoring"
        canonical={`${PLATFORM_URL}/air-sample-calculator`}
        jsonLd={[{
          "@context": "https://schema.org", "@type": "SoftwareApplication",
          "name": "Radiological Air Sample Field Count Report",
          "applicationCategory": "BusinessApplication",
          "applicationSubCategory": "Nuclear Engineering / Health Physics",
          "operatingSystem": "Web",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
          "description": "Complete HP air sample chain: flow rate → sample volume → field count → activity → air concentration → DAC fraction → DAC-hours with respirator PF adjustment.",
          "url": "https://kojie.works/kojie-tools/air-sample-calculator",
          "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
        }]}
      />

      <div className="max-w-6xl mx-auto space-y-6">

        {/* ── Header ──────────────────────────────────────────────────────── */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <FlaskConical className="w-3.5 h-3.5" /> Free Tool · No Login Required
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">
            Radiological Airborne Field Count Report
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-3xl">
            Complete HP air sample chain — flow rate → sample volume → field count → activity →
            air concentration → DAC fraction → DAC-hours with protection factor adjustment.
            Matches site HP department calculation sheets.
          </p>
          <button onClick={() => setShowInfo(v => !v)}
            className="flex items-center gap-1 text-xs text-primary/70 hover:text-primary">
            <Info className="w-3.5 h-3.5" /> {showInfo ? "Hide" : "Show"} formula reference
          </button>
          {showInfo && (
            <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground leading-relaxed space-y-2 max-w-3xl">
              <p><strong className="text-foreground">Sample Volume</strong> = Avg Flow Rate × Sample Time × Unit Conversion (1 L/min = 1,000 mL/min; 1 cfm = 28,320 mL/min)</p>
              <p><strong className="text-foreground">Lc (dpm)</strong> = 1.645 × √(B/t_b) × (t_b/t_c) × CF — Critical level; if Activity &lt; Lc the sample is non-detect.</p>
              <p><strong className="text-foreground">Activity (dpm)</strong> = Net CPM × CF, where CF = Correction Factor = 1/counting efficiency</p>
              <p><strong className="text-foreground">Air Concentration (μCi/mL)</strong> = Activity(dpm) × 4.5×10⁻⁷ / (V_mL × CE) — CE = 0.8 for LV/PAM, 0.5 for HV</p>
              <p><strong className="text-foreground">DAC Fraction</strong> = Air Conc / DAC (enter site-specific alpha/beta DAC values in μCi/mL)</p>
              <p><strong className="text-foreground">DAC-Hours</strong> = DAC Fraction × Sample Hours — regulatory intake limit: 2,000 DAC-hrs = 1 ALI</p>
              <p><strong className="text-foreground">DAC-Hours w/PF</strong> = DAC-Hours / PF — accounts for respirator protection (Full-face PF=50, PAM PF=50, SAR PF=1,000)</p>
            </div>
          )}

          {/* ── EPA RadNet Ambient Background Reference ── */}
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 max-w-3xl">
            <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
              <div className="flex items-center gap-2">
                <Activity size={13} className="text-primary" />
                <p className="text-[13px] font-semibold text-primary tracking-widest">EPA RADNET — AMBIENT GAMMA BACKGROUND REFERENCE</p>
              </div>
              <div className="flex items-center gap-2">
                <select value={radnetState} onChange={e => setRadnetState(e.target.value)}
                  className="bg-background border border-border rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-primary">
                  {RADNET_STATES.map(([code, name]) => (
                    <option key={code} value={code}>{name}</option>
                  ))}
                </select>
                <button onClick={loadRadnet} disabled={radnetLoading}
                  className="flex items-center gap-1.5 bg-primary text-black text-xs font-semibold py-1 px-3 rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-60">
                  {radnetLoading ? <RefreshCw size={11} className="animate-spin" /> : <RefreshCw size={11} />}
                  {radnetLoading ? "Loading…" : "Load Background"}
                </button>
              </div>
            </div>
            {radnetData ? (
              <div className="flex flex-wrap gap-4 items-center text-xs">
                <span className="text-muted-foreground">
                  Ambient gamma: <strong className="text-foreground">{radnetData.avgUremHr} µR/hr</strong>{" "}
                  = <strong className="text-foreground">{radnetData.mremPerYear} mrem/yr</strong>
                </span>
                {radnetData.note && <span className="text-muted-foreground/60 italic text-[13px]">{radnetData.note}</span>}
              </div>
            ) : (
              <p className="text-[13px] text-muted-foreground/70">
                Select state and load to see NCRP-160 ambient gamma dose rate for site background context. Use for HP dosimetry narrative — not a direct input to count calculations.
              </p>
            )}
            {radnetError && <p className="text-[13px] text-red-400 mt-1">{radnetError}</p>}
          </div>
        </div>

        {/* ── TOP: Sample Identification ──────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-foreground">Sample Identification</h2>
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className={labelCls}>Sample ID / Logbook #</label>
              <input value={sampleId} onChange={e => setSampleId(e.target.value)} placeholder="e.g. AS-2024-0092" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Site</label>
              <input value={site} onChange={e => setSite(e.target.value)} placeholder="e.g. Portsmouth GDP" className={fieldCls} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className={labelCls}>RCT Start</label>
                <input type="time" value={rctStart} onChange={e => setRctStart(e.target.value)} className={fieldCls} />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>RCT Stop</label>
                <input type="time" value={rctStop}  onChange={e => setRctStop(e.target.value)}  className={fieldCls} />
              </div>
            </div>
          </div>
          <div className="grid sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className={labelCls}>Building</label>
              <input value={building} onChange={e => setBuilding(e.target.value)} placeholder="X-326" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Location</label>
              <input value={location} onChange={e => setLocation(e.target.value)} placeholder="Cell 3-A, Level 2" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Work Activity</label>
              <input value={workActivity} onChange={e => setWorkActivity(e.target.value)} placeholder="Concrete removal" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Sample Reason</label>
              <input value={sampleReason} onChange={e => setSampleReason(e.target.value)} placeholder="BZ / Routine / ALARA" className={fieldCls} />
            </div>
          </div>
          <div className="grid sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className={labelCls}>Sampler Type</label>
              <input value={samplerType} onChange={e => setSamplerType(e.target.value)} placeholder="Low-Vol / PAM / High-Vol" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Respirator Type</label>
              <input value={respiratorType} onChange={e => setRespiratorType(e.target.value)} placeholder="Full-Face APR / SCBA / None" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Alpha DAC (μCi/mL)</label>
              <input type="number" step="any" value={alphaDacInput} onChange={e => setAlphaDacInput(e.target.value)}
                placeholder="e.g. 9e-12 for Am-241" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Beta DAC (μCi/mL)</label>
              <input type="number" step="any" value={betaDacInput} onChange={e => setBetaDacInput(e.target.value)}
                placeholder="e.g. 3e-8 for Tc-99" className={fieldCls} />
            </div>
          </div>

          {/* Cross-calc banner — load DAC values from DAC Calculator (B1) */}
          {dacBridge && (dacBridge.alphaDac_uCi_mL || dacBridge.betaDac_uCi_mL) && (
            <div className="mt-3">
              <CrossCalcBanner
                tool={t("bridges.toolDac")}
                detail={[
                  dacBridge.alphaIsotope ? `α: ${dacBridge.alphaIsotope} (${dacBridge.alphaDac_uCi_mL?.toExponential(2)} μCi/mL)` : null,
                  dacBridge.betaIsotope  ? `β/γ: ${dacBridge.betaIsotope} (${dacBridge.betaDac_uCi_mL?.toExponential(2)} μCi/mL)` : null,
                ].filter(Boolean).join(" · ")}
                storageKey="kojie_xc_air_dac"
                onLoad={() => {
                  if (dacBridge.alphaDac_uCi_mL) setAlphaDacInput(dacBridge.alphaDac_uCi_mL.toExponential(3));
                  if (dacBridge.betaDac_uCi_mL)  setBetaDacInput(dacBridge.betaDac_uCi_mL.toExponential(3));
                  if (dacBridge.facility) setBuilding(b => b || (dacBridge.facility ?? b));
                  if (dacBridge.location) setLocation(l => l || (dacBridge.location ?? l));
                  setDacBridge(null);
                }}
              />
            </div>
          )}
        </div>

        {/* ── ISSUANCE TABLE ───────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-foreground">Issuance Information</h2>
              <p className="text-[13px] text-muted-foreground mt-0.5">Track sampler deployment periods. Sample volume auto-computes from flow rate × time.</p>
            </div>
            {issues.length < 6 && (
              <button onClick={() => setIssues(p => [...p, newIssue()])}
                className="flex items-center gap-1 text-xs text-primary border border-primary/30 px-2.5 py-1.5 rounded-lg hover:bg-primary/10 transition-colors">
                <Plus className="w-3.5 h-3.5" /> Add Issue
              </button>
            )}
          </div>

          <div className="space-y-4">
            {issueCalcs.map((iss, idx) => (
              <div key={iss.id} className="border border-border/50 rounded-xl p-4 space-y-3 bg-background/20">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-mono text-primary uppercase tracking-widest">{["First","Second","Third","Fourth","Fifth","Sixth"][idx]} Issue</span>
                  {issues.length > 1 && (
                    <button onClick={() => removeIssue(iss.id)} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
                  )}
                </div>
                <div className="grid sm:grid-cols-4 gap-2">
                  <div className="space-y-1">
                    <label className={labelCls}>Sampler ID #</label>
                    <input value={iss.samplerIdNum} onChange={e => updateIssue(iss.id, { samplerIdNum: e.target.value })} placeholder="S-1047" className={fieldCls} />
                  </div>
                  <div className="space-y-1">
                    <label className={labelCls}>Cal Due Date</label>
                    <input type="date" value={iss.calDue} onChange={e => updateIssue(iss.id, { calDue: e.target.value })} className={fieldCls} />
                  </div>
                  <div className="space-y-1">
                    <label className={labelCls}>RWP Number</label>
                    <input value={iss.rwpNum} onChange={e => updateIssue(iss.id, { rwpNum: e.target.value })} placeholder="RWP-24-0831" className={fieldCls} />
                  </div>
                  <div className="space-y-1">
                    <label className={labelCls}>Task No.</label>
                    <input value={iss.taskNo} onChange={e => updateIssue(iss.id, { taskNo: e.target.value })} placeholder="T-04" className={fieldCls} />
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="space-y-1">
                    <label className={labelCls}>Sampler On — Date</label>
                    <input type="date" value={iss.onDate} onChange={e => updateIssue(iss.id, { onDate: e.target.value })} className={fieldCls} />
                  </div>
                  <div className="space-y-1">
                    <label className={labelCls}>Time</label>
                    <input type="time" value={iss.onTime} onChange={e => updateIssue(iss.id, { onTime: e.target.value })} className={fieldCls} />
                  </div>
                  <div className="space-y-1">
                    <label className={labelCls}>Sampler Off — Date</label>
                    <input type="date" value={iss.offDate} onChange={e => updateIssue(iss.id, { offDate: e.target.value })} className={fieldCls} />
                  </div>
                  <div className="space-y-1">
                    <label className={labelCls}>Time</label>
                    <input type="time" value={iss.offTime} onChange={e => updateIssue(iss.id, { offTime: e.target.value })} className={fieldCls} />
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                  <div className="space-y-1">
                    <label className={labelCls}>Flow Rate On</label>
                    <div className="flex gap-1">
                      <input type="number" step="any" min="0" value={iss.flowRateOn}
                        onChange={e => updateIssue(iss.id, { flowRateOn: e.target.value })}
                        placeholder="0.0" className={`${fieldCls} flex-1`} />
                      <div className="relative">
                        <select value={iss.flowUnit} onChange={e => updateIssue(iss.id, { flowUnit: e.target.value as "Lpm"|"cfm" })}
                          className="h-full bg-background/60 border border-border rounded-lg px-2 py-2 text-xs text-foreground appearance-none pr-5">
                          <option value="Lpm">L/m</option>
                          <option value="cfm">cfm</option>
                        </select>
                        <ChevronDown className="absolute right-1 top-2.5 w-2.5 h-2.5 text-muted-foreground pointer-events-none" />
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className={labelCls}>Flow Rate Off</label>
                    <input type="number" step="any" min="0" value={iss.flowRateOff}
                      onChange={e => updateIssue(iss.id, { flowRateOff: e.target.value })}
                      placeholder="0.0" className={fieldCls} />
                  </div>
                  <div className="space-y-1">
                    <label className={labelCls}>
                      Sample Time (min)
                      {iss.sampleTimeMin && <span className="text-primary/50 ml-1">manual</span>}
                    </label>
                    <input type="number" step="any" min="0" value={iss.sampleTimeMin}
                      onChange={e => updateIssue(iss.id, { sampleTimeMin: e.target.value })}
                      placeholder={iss.sampleTimeMin ? undefined : `auto: ${iss.sampleTimeMin || fmt(issueCalcs.find(c=>c.id===iss.id)?.sampleTimeMin||0,1)}`}
                      className={fieldCls} />
                  </div>
                  <div className="space-y-1">
                    <label className={labelCls}>Sample Volume (mL)</label>
                    <div className="flex items-center gap-1">
                      {iss.volOverride ? (
                        <input type="number" step="any" min="0" value={iss.sampleVolMl}
                          onChange={e => updateIssue(iss.id, { sampleVolMl: e.target.value })}
                          className={`${fieldCls} flex-1`} />
                      ) : (
                        <div className={`${fieldCls} flex-1 text-primary font-mono`}>
                          {iss.volMl > 0 ? iss.volMl.toFixed(0) : "—"}
                        </div>
                      )}
                      <button onClick={() => updateIssue(iss.id, { volOverride: !iss.volOverride })}
                        className="text-[13px] text-primary/50 hover:text-primary shrink-0" title="Override volume">
                        {iss.volOverride ? "↩" : "✎"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Totals row */}
          <div className="grid grid-cols-2 gap-4 bg-primary/5 border border-primary/20 rounded-xl px-4 py-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-mono text-muted-foreground text-xs">Total Minutes</span>
              <span className="font-display font-bold text-primary text-lg">{totalMinutes.toFixed(1)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-mono text-muted-foreground text-xs">Total Sample Volume (mL)</span>
              <span className="font-display font-bold text-primary text-lg">{totalVolumeMl.toFixed(0)}</span>
            </div>
          </div>
          <p className="text-[13px] text-muted-foreground">Note: 1 ft³ = 28,320 mL · 1 L = 1,000 mL · Average Flow Rate = (Flow On + Flow Off) / 2</p>
        </div>

        {/* ── WORK CREW ─────────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-foreground">Work Crew Information for BZ Sampling</h2>
          <div className="space-y-2">
            <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Worker Wearing BZ (Highest Potential Intake)</p>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className={labelCls}>Name</label>
                <input value={workerName} onChange={e => setWorkerName(e.target.value)} placeholder="Full name" className={fieldCls} />
              </div>
              <div className="space-y-1">
                <label className={labelCls}>Badge #</label>
                <input value={workerBadge} onChange={e => setWorkerBadge(e.target.value)} placeholder="Badge number" className={fieldCls} />
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Other Crew Members Associated with this BZ Sample</p>
            {crew.map((m, i) => (
              <div key={i} className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className={labelCls}>Name {i+1}</label>
                  <input value={m.name} onChange={e => setCrew(prev => prev.map((c,j)=>j===i?{...c,name:e.target.value}:c))}
                    placeholder="Full name" className={fieldCls} />
                </div>
                <div className="space-y-1">
                  <label className={labelCls}>Badge #</label>
                  <input value={m.badge} onChange={e => setCrew(prev => prev.map((c,j)=>j===i?{...c,badge:e.target.value}:c))}
                    placeholder="Badge number" className={fieldCls} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── FIELD COUNT ───────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-5">
          <div>
            <h2 className="text-sm font-bold text-foreground">Field Count Information</h2>
            <p className="text-[13px] text-muted-foreground mt-0.5">Enter raw counts for alpha and beta/gamma separately. Correction Factor = 1/counting efficiency.</p>
          </div>
          <div className="grid sm:grid-cols-3 gap-3 pb-3 border-b border-border">
            <div className="space-y-1">
              <label className={labelCls}>Counter Probe Model</label>
              <input value={counterModel} onChange={e => setCounterModel(e.target.value)} placeholder="e.g. HP-260" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Counter Probe S/N</label>
              <input value={counterSn} onChange={e => setCounterSn(e.target.value)} placeholder="Serial number" className={fieldCls} />
            </div>
            <div className="space-y-1">
              <label className={labelCls}>Calibration Due Date</label>
              <input type="date" value={calDue} onChange={e => setCalDue(e.target.value)} className={fieldCls} />
            </div>
          </div>

          <CountRowInput label="Alpha" value={alpha} onChange={setAlpha} row="α" />
          <CountRowInput label="Beta"  value={beta}  onChange={setBeta}  row="β" />
        </div>

        {/* ── PROTECTION FACTORS ────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-foreground">Protection Factor & Collection Efficiency</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className={labelCls}>Respiratory Protection (PF)</label>
              {RESPIRATOR_OPTIONS.map((opt, i) => (
                <label key={i} className="flex items-center gap-2.5 cursor-pointer text-sm">
                  <input type="radio" checked={pfIdx === i} onChange={() => setPfIdx(i)}
                    className="accent-primary" />
                  <span className={pfIdx === i ? "text-foreground font-medium" : "text-muted-foreground"}>
                    {opt.label}
                  </span>
                </label>
              ))}
            </div>
            <div className="space-y-2">
              <label className={labelCls}>Collection Efficiency (CE)</label>
              {CE_OPTIONS.map((opt, i) => (
                <label key={i} className="flex items-center gap-2.5 cursor-pointer text-sm">
                  <input type="radio" checked={ceIdx === i} onChange={() => setCeIdx(i)}
                    className="accent-primary" />
                  <span className={ceIdx === i ? "text-foreground font-medium" : "text-muted-foreground"}>
                    {opt.label}
                  </span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* ── RESULTS PANEL ─────────────────────────────────────────────────── */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "α Air Conc (μCi/mL)", value: fmtSci(alphaAirConc), sub: `α DAC Frac: ${fmtSci(alphaDacFrac)}`, color: "text-orange-400" },
            { label: "β Air Conc (μCi/mL)", value: fmtSci(betaAirConc),  sub: `β DAC Frac: ${fmtSci(betaDacFrac)}`,  color: "text-blue-400"   },
            { label: "Total DAC-Hours",      value: fmt(totalDacHrs, 6),  sub: `(${fmt(sampleHours,2)} hrs × combined frac)`, color: aboveReportable ? "text-yellow-400" : "text-primary" },
            { label: `DAC-Hours w/ PF=${PF}`, value: fmt(dacHrsWPF, 6),   sub: `Total ÷ ${PF} — effective intake`,  color: "text-primary"    },
          ].map(card => (
            <div key={card.label} className="bg-card border border-border rounded-2xl p-4 space-y-1">
              <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{card.label}</p>
              <p className={`text-2xl font-display font-bold ${card.color}`}>{card.value}</p>
              <p className="text-[13px] text-muted-foreground">{card.sub}</p>
            </div>
          ))}
        </div>

        {aboveReportable && (
          <div className="flex items-start gap-3 bg-yellow-400/10 border border-yellow-400/30 rounded-xl px-4 py-3 text-sm">
            <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-yellow-400">DAC-Hours ≥ 0.1 — Reportable Intake</p>
              <p className="text-muted-foreground text-xs mt-0.5">Per 10 CFR 835.701 and DOE-STD-1098-2008, intakes ≥ 0.1 DAC-hour require bioassay follow-up and formal dose assessment. Notify the site RSO.</p>
            </div>
          </div>
        )}

        {/* ── FORMAL REPORT ─────────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="bg-muted/40 border-b border-border px-6 py-4 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <Wind className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-bold text-foreground">Radiological Airborne Radioactivity Field Count Report</h2>
            </div>
            <DownloadGate
              onProceed={handlePrint}
              label="Print Calc Sheet"
              className="flex items-center gap-2 text-xs bg-primary text-primary-foreground px-4 py-2 rounded-lg font-bold hover:bg-primary/90 transition-colors disabled:opacity-60"
            >
              <Printer className="w-3.5 h-3.5" /> Print Calc Sheet
            </DownloadGate>
          </div>

          <div className="p-6 space-y-0">

            {/* ID block */}
            <div className="border border-border rounded-t-lg grid grid-cols-3 sm:grid-cols-6 divide-x divide-border text-xs">
              {[
                ["Sample ID / Logbook #", sampleId || "—"],
                ["Site", site || "—"],
                ["RCT Start", rctStart || "—"],
                ["RCT Stop",  rctStop  || "—"],
                ["Badge #1",  badge1   || "—"],
                ["Badge #2",  badge2   || "—"],
              ].map(([k,v]) => (
                <div key={k} className="px-3 py-2">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wide mb-0.5">{k}</p>
                  <p className="text-foreground font-medium truncate">{v}</p>
                </div>
              ))}
            </div>

            {/* Air Sample Info block */}
            <div className="border border-border border-t-0 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-x divide-border text-xs">
              {[
                ["Building", building || "—"],
                ["Location", location || "—"],
                ["Work Activity", workActivity || "—"],
                ["Sample Reason", sampleReason || "—"],
                ["Sampler Type", samplerType || "—"],
                ["Alpha DAC (μCi/mL)", alphaDacInput || "—"],
                ["Beta DAC (μCi/mL)",  betaDacInput  || "—"],
              ].map(([k,v]) => (
                <div key={k} className="px-3 py-2">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wide mb-0.5">{k}</p>
                  <p className="text-foreground font-medium truncate">{v}</p>
                </div>
              ))}
            </div>

            {/* Issuance table */}
            <div className="border border-border border-t-0 overflow-x-auto">
              <table className="w-full text-xs min-w-[700px]">
                <thead>
                  <tr className="bg-muted/20 border-b border-border">
                    <th className="px-3 py-2 text-left font-mono text-[13px] text-muted-foreground uppercase">Issue</th>
                    <th className="px-3 py-2 text-left font-mono text-[13px] text-muted-foreground uppercase">Sampler ID</th>
                    <th className="px-3 py-2 text-left font-mono text-[13px] text-muted-foreground uppercase">RWP #</th>
                    <th className="px-3 py-2 text-left font-mono text-[13px] text-muted-foreground uppercase">On (Date/Time)</th>
                    <th className="px-3 py-2 text-left font-mono text-[13px] text-muted-foreground uppercase">Off (Date/Time)</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Time (min)</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Flow On</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Flow Off</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Avg Flow</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Vol (mL)</th>
                  </tr>
                </thead>
                <tbody>
                  {issueCalcs.map((iss, i) => (
                    <tr key={iss.id} className="border-b border-border/40">
                      <td className="px-3 py-2 text-muted-foreground">{["1st","2nd","3rd","4th","5th","6th"][i]}</td>
                      <td className="px-3 py-2 font-mono text-foreground">{iss.samplerIdNum || "—"}</td>
                      <td className="px-3 py-2 font-mono text-foreground">{iss.rwpNum || "—"}</td>
                      <td className="px-3 py-2 font-mono text-foreground">{iss.onDate && iss.onTime ? `${iss.onDate} ${iss.onTime}` : "—"}</td>
                      <td className="px-3 py-2 font-mono text-foreground">{iss.offDate && iss.offTime ? `${iss.offDate} ${iss.offTime}` : "—"}</td>
                      <td className="px-3 py-2 text-right font-mono text-foreground">{iss.sampleTimeMin > 0 ? iss.sampleTimeMin.toFixed(1) : "—"}</td>
                      <td className="px-3 py-2 text-right font-mono text-foreground">{iss.flowRateOn || "—"}</td>
                      <td className="px-3 py-2 text-right font-mono text-foreground">{iss.flowRateOff || "—"}</td>
                      <td className="px-3 py-2 text-right font-mono text-foreground">{iss.avgFlow > 0 ? iss.avgFlow.toFixed(3) : "—"}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-foreground">{iss.volMl > 0 ? iss.volMl.toFixed(0) : "—"}</td>
                    </tr>
                  ))}
                  <tr className="bg-muted/20 font-bold border-t border-border">
                    <td colSpan={5} className="px-3 py-2 text-muted-foreground font-mono text-[13px] uppercase">Totals</td>
                    <td className="px-3 py-2 text-right font-mono text-primary">{totalMinutes.toFixed(1)}</td>
                    <td colSpan={3} />
                    <td className="px-3 py-2 text-right font-mono text-primary">{totalVolumeMl.toFixed(0)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Field Count table */}
            <div className="border border-border border-t-0 overflow-x-auto">
              <div className="bg-muted/20 px-4 py-2 border-b border-border">
                <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest">Field Count Information — Counter: {counterModel || "—"} · S/N: {counterSn || "—"} · Cal Due: {calDue || "—"}</p>
              </div>
              <table className="w-full text-xs min-w-[700px]">
                <thead>
                  <tr className="bg-muted/10 border-b border-border">
                    <th className="px-3 py-2 text-left font-mono text-[13px] text-muted-foreground uppercase">Type</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Bkgd Duration (min)</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Bkgd Counts</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Gross Duration (min)</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Gross Counts</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Corr. Factor</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Net CPM</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Activity (dpm)</th>
                    <th className="px-3 py-2 text-right font-mono text-[13px] text-muted-foreground uppercase">Counter Lc (dpm)</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { label: "α Information", c: aCalc, color: "text-orange-400", row: alpha },
                    { label: "β Information", c: bCalc, color: "text-blue-400",   row: beta  },
                  ].map(({ label, c, color, row }) => (
                    <tr key={label} className="border-b border-border/40">
                      <td className={`px-3 py-2.5 font-bold font-mono ${color}`}>{label}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-foreground">{row.bkgdDuration || "—"}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-foreground">{row.bkgdCounts || "—"}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-foreground">{row.grossDuration || "—"}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-foreground">{row.grossCounts || "—"}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-foreground">{row.correctionFactor || "1"}</td>
                      <td className={`px-3 py-2.5 text-right font-mono font-semibold ${c.netCpm < 0 ? "text-muted-foreground" : "text-foreground"}`}>{fmtCpm(c.netCpm)}</td>
                      <td className={`px-3 py-2.5 text-right font-mono font-bold ${c.activity_dpm > 0 ? color : "text-muted-foreground"}`}>
                        {c.activity_dpm > 0 ? fmtSci(c.activity_dpm) : c.netCpm <= 0 ? "ND" : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-foreground">{fmtSci(c.lc_dpm)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Calculation of Air Concentration & DAC-Hours */}
            <div className="border border-border border-t-0">
              <div className="bg-muted/20 px-4 py-2 border-b border-border">
                <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest">Calculation of Air Concentration, Percent DAC and DAC-Hours</p>
              </div>
              <div className="grid sm:grid-cols-2 divide-x divide-border">
                {/* Alpha */}
                <div className="p-4 space-y-2 text-xs">
                  <p className="font-mono text-[13px] text-orange-400 uppercase tracking-wider font-bold">α (Alpha)</p>
                  {[
                    ["α Activity (dpm)", aCalc.activity_dpm > 0 ? fmtSci(aCalc.activity_dpm) : "ND"],
                    ["× CF (4.5×10⁻⁷ μCi/dpm)", "4.5×10⁻⁷"],
                    ["÷ V (mL)", totalVolumeMl.toFixed(0) || "—"],
                    ["÷ CE", CE.toString()],
                    ["= α Air Conc (μCi/mL)", fmtSci(alphaAirConc)],
                    ["÷ Alpha DAC (μCi/mL)", alphaDacInput || "—"],
                    ["= α DAC Fraction", fmtSci(alphaDacFrac)],
                    ["× Hours", fmt(sampleHours, 3)],
                    ["= α DAC-Hours", fmt(alphaDacHrs, 6)],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3">
                      <span className="text-muted-foreground">{k}</span>
                      <span className="font-mono text-foreground font-semibold">{v}</span>
                    </div>
                  ))}
                </div>
                {/* Beta */}
                <div className="p-4 space-y-2 text-xs">
                  <p className="font-mono text-[13px] text-blue-400 uppercase tracking-wider font-bold">β (Beta)</p>
                  {[
                    ["β Activity (dpm)", bCalc.activity_dpm > 0 ? fmtSci(bCalc.activity_dpm) : "ND"],
                    ["× CF (4.5×10⁻⁷ μCi/dpm)", "4.5×10⁻⁷"],
                    ["÷ V (mL)", totalVolumeMl.toFixed(0) || "—"],
                    ["÷ CE", CE.toString()],
                    ["= β Air Conc (μCi/mL)", fmtSci(betaAirConc)],
                    ["÷ Beta DAC (μCi/mL)", betaDacInput || "—"],
                    ["= β DAC Fraction", fmtSci(betaDacFrac)],
                    ["× Hours", fmt(sampleHours, 3)],
                    ["= β DAC-Hours", fmt(betaDacHrs, 6)],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3">
                      <span className="text-muted-foreground">{k}</span>
                      <span className="font-mono text-foreground font-semibold">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
              {/* Summary row */}
              <div className="border-t border-border grid sm:grid-cols-3 divide-x divide-border text-xs">
                <div className="p-4 space-y-1">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Total DAC-Hours</p>
                  <p className={`text-xl font-display font-bold ${aboveReportable ? "text-yellow-400" : "text-primary"}`}>{fmt(totalDacHrs, 6)}</p>
                </div>
                <div className="p-4 space-y-1">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">DAC-Hours w/ PF={PF} ({RESPIRATOR_OPTIONS[pfIdx].label.split("—")[0].trim()})</p>
                  <p className="text-xl font-display font-bold text-primary">{fmt(dacHrsWPF, 6)}</p>
                  <p className="text-[13px] text-muted-foreground">= Total DAC-Hrs ÷ {PF}</p>
                </div>
                <div className="p-4 space-y-1">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Status</p>
                  {totalDacHrs === 0 ? (
                    <p className="text-muted-foreground text-sm">No data entered</p>
                  ) : aboveReportable ? (
                    <div className="flex items-center gap-1.5 text-yellow-400 font-bold text-sm">
                      <AlertTriangle className="w-4 h-4" /> ≥ 0.1 DAC-Hr — Reportable
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-primary font-bold text-sm">
                      <CheckCircle2 className="w-4 h-4" /> &lt; 0.1 DAC-Hr — Non-Reportable
                    </div>
                  )}
                  <p className="text-[13px] text-muted-foreground">Notes: F(N)=50, PAM=50, Supplied Air=1,000</p>
                </div>
              </div>
            </div>

            {/* Signature block */}
            <div className="border border-border border-t-0 rounded-b-lg grid grid-cols-2 divide-x divide-border text-xs">
              {["Performed by (RCT/HP)", "Supervisor Review"].map(label => (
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
              Verify all DAC values against 10 CFR 835 Appendix A or site-specific RCM. Correction factors must be current instrument calibration values.
            </p>
          </div>
        </div>

        {hasResult && (
          <NuclearAIPanel
            calculator="air-sample-calculator"
            inputs={{ sampleHours: sampleHours.toFixed(2), totalVolumeMl: totalVolumeMl.toFixed(0), respiratorPF: PF }}
            outputs={{ totalDacHrs, dacHrsWithPF: dacHrsWPF, aboveReportable, alphaAirConc_uCi_mL: alphaAirConc, betaAirConc_uCi_mL: betaAirConc }}
          />
        )}
        <CalcLeadCapture hasResult={hasResult} source="air-sample-calculator" />
      </div>
    </div>
  );
}
