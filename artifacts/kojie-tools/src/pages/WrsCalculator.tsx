import { useState, useEffect, useRef } from "react";
import { useAuth } from "@clerk/react";
import { BarChart2, CheckCircle2, AlertTriangle, Info, ChevronDown, FlaskConical, FileText, ChevronRight } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import RegGuideCallout from "@/components/RegGuideCallout";
import { PLATFORM_URL } from "@/lib/platform";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import FailCTA from "@/components/FailCTA";
import { trackCalcUse } from "@/lib/calcTrack";
import { bridgeDcgl } from "@/lib/calcDataBridge";
import CrossCalcBanner from "@/components/CrossCalcBanner";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import { adjustedReferenceBackground, calculateMarssimWrs } from "@/lib/marssimWrs";
import { SignEvidencePanel, WrsEvidencePanel } from "@/components/MarssimEvidence";
import { MIN_EFFECTIVE_SIGN_SAMPLE_SIZE } from "@/lib/marssimEvidence";
import MarssimMultiRocWrs from "@/components/MarssimMultiRocWrs";
import { consumePiSurveyHandoff, type PiSurveyHandoff } from "@/lib/piCalculatorBridge";

function parseValues(raw: string): number[] {
  return raw.split(/[\s,\n]+/).map(s => s.trim()).filter(s => s !== "").map(Number).filter(n => !isNaN(n));
}


import { findNuclide, ISOTOPES_REVISION } from "@/ontology/isotopes";

const MARSSIM_ORDER = ["C-14","H-3","Co-60","Cs-137","Sr-90","Tc-99","Ni-63","Fe-55","Mn-54","Eu-152","Eu-154","I-129","Ra-226","Th-232","U-238","U-235","Pu-239","Pu-240","Am-241"];
const MARSSIM_NUCLIDES = MARSSIM_ORDER
  .map((id) => findNuclide(id))
  .filter((n): n is NonNullable<typeof n> => !!n && typeof n.dcglW_dpm_100cm2 === "number")
  .map((n) => ({ id: n.id, label: n.label || n.id, dcglW: n.dcglW_dpm_100cm2!, unit: "dpm/100cm²" as const }));

const ISOTOPES = [
  ...MARSSIM_NUCLIDES,
  { id: "custom", label: "Custom Isotope", dcglW: 0, unit: "dpm/100cm²" as const }
];

function PiSurveyReceiver({ onImport, onUnavailable }: {
  onImport: (value: PiSurveyHandoff) => void;
  onUnavailable: () => void;
}) {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const handled = useRef(false);
  useEffect(() => {
    if (!isLoaded || handled.current) return;
    handled.current = true;
    const imported = consumePiSurveyHandoff(isSignedIn ? userId ?? "" : "");
    if (imported) onImport(imported);
    else onUnavailable();
  }, [isLoaded, isSignedIn, userId, onImport, onUnavailable]);
  return null;
}

export interface WrsRow {
  id: number;
  nuclideId: string;
  customNuclideName: string;
  useCustomDcgl: boolean;
  customDcgl: string;
  referenceRaw: string;
  surveyRaw: string;
  mixtureMeasured: string;
  basisConfirmed: boolean;
}

// ── Standard normal CDF (Abramowitz & Stegun rational approximation) ──────────
function normCDF(z: number): number {
  if (z < -8) return 0;
  if (z > 8) return 1;
  const a1 = 0.319381530, a2 = -0.356563782, a3 = 1.781477937;
  const a4 = -1.821255978, a5 = 1.330274429;
  const k = 1 / (1 + 0.2316419 * Math.abs(z));
  const poly = k * (a1 + k * (a2 + k * (a3 + k * (a4 + k * a5))));
  const pdf = Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
  const p = 1 - pdf * poly;
  return z >= 0 ? p : 1 - p;
}

// ── Sign Test ─────────────────────────────────────────────────────────────────
// H₀: median ≥ DCGL_W (area not cleared)
// H_A: median < DCGL_W (area cleared — reject H₀)
// S⁻ = count of measurements strictly below DCGL_W
// Under H₀: S⁻ ~ Binomial(n_eff, 0.5)  where n_eff excludes ties at DCGL_W
// P-value = P(X ≥ S⁻ | Binomial(n_eff, 0.5))  using continuity-corrected normal approx.
// PASS if p-value ≤ α (0.05) — sufficient statistical evidence that area is below DCGL_W
function signTest(measurements: number[], dcglW: number, alpha = 0.05) {
  const n = measurements.length;
  const sMinus = measurements.filter(m => m < dcglW).length;
  const sPlus  = measurements.filter(m => m > dcglW).length;
  const nTied  = measurements.filter(m => m === dcglW).length;
  const nEff   = n - nTied;
  if (nEff < MIN_EFFECTIVE_SIGN_SAMPLE_SIZE) return null;

  // Continuity-corrected normal approximation for upper tail P(X >= sMinus)
  // Z = (sMinus - 0.5 - nEff*0.5) / sqrt(nEff*0.25)
  const mu   = nEff * 0.5;
  const sd   = Math.sqrt(nEff * 0.25);
  const Z    = (sMinus - 0.5 - mu) / sd;
  const pValue = 1 - normCDF(Z);   // P(X >= sMinus)

  const pass = pValue <= alpha;

  // Critical S⁻ needed to achieve significance
  // Find smallest c where P(X >= c) <= alpha, i.e. c = ceil(mu + Z_alpha*sd + 0.5)
  const critSMinus = Math.ceil(mu + 1.645 * sd + 0.5);

  return { sMinus, sPlus, nTied, nEff, Z, pValue, pass, critSMinus, alpha, n };
}

// ── Stat helpers ──────────────────────────────────────────────────────────────
function stats(vals: number[]) {
  if (!vals.length) return null;
  const sorted = [...vals].sort((a, b) => a - b);
  const n = sorted.length;
  const mean = vals.reduce((s, v) => s + v, 0) / n;
  const median = n % 2 ? sorted[Math.floor(n / 2)] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  return { n, min: sorted[0].toFixed(1), max: sorted[n - 1].toFixed(1), mean: mean.toFixed(1), median: median.toFixed(1) };
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function WrsCalculator() {
  const params = useCalcParams();
  const [activeTest, setActiveTest] = useState<"wrs" | "sign">("wrs");
  const [piImportNote, setPiImportNote] = useState<string | null>(null);
  const [piImport, setPiImport] = useState<PiSurveyHandoff | null>(null);

  // WRS state
  const [wrsRows, setWrsRows] = useState<WrsRow[]>([
    {
      id: 1,
      nuclideId: "C-14",
      customNuclideName: "",
      useCustomDcgl: false,
      customDcgl: params.dcglw ?? "",
      referenceRaw: params.bg ?? "120 105 95 140 115 108 130",
      surveyRaw: params.sv ?? "4100 3800 4200 3950 4050 3900 4150",
      mixtureMeasured: "3900",
      basisConfirmed: false,
    }
  ]);

  const [showWrsDetails, setShowWrsDetails] = useState(false);
  const [showReportMeta, setShowReportMeta] = useState(false);
  const [wrsDcglBridge, setWrsDcglBridge] = useState(() => bridgeDcgl.load());

  // Report metadata
  const [meta, setMeta] = useState({
    organization: params.organization ?? "", reportTitle: params.reportTitle ?? "",
    facility: "", surveyUnit: "", isotope: "", units: "dpm/100cm²",
    preparedBy: "", reviewedBy: "", reportDate: new Date().toISOString().slice(0, 10),
    reportNo: "", projectNo: "", refArea: "",
  });
  const setMetaField = (k: keyof typeof meta) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setMeta(p => ({ ...p, [k]: e.target.value }));

  const importPiSurvey = (imported: PiSurveyHandoff) => {
    setPiImport(imported);
    const known = ISOTOPES.some(isotope => isotope.id === imported.nuclide);
    setWrsRows([{
      id: 1,
      nuclideId: known ? imported.nuclide : "custom",
      customNuclideName: known ? "" : imported.nuclide,
      useCustomDcgl: !known,
      customDcgl: "",
      referenceRaw: imported.reference.join(" "),
      surveyRaw: imported.survey.join(" "),
      mixtureMeasured: "",
      basisConfirmed: false,
    }]);
    setMeta(current => ({ ...current, surveyUnit: imported.surveyUnitId, isotope: imported.nuclide }));
    setActiveTest("wrs");
    setPiImportNote(`Pi packet ${imported.packetId} from ${imported.nodeId} prefilled ${imported.reference.length} reference and ${imported.survey.length} survey readings. Review units, calibration, reference area, and DCGL; receipt ${imported.receiptHash} proves packet integrity, not measurement quality or clearance.`);
  };

  // Sign Test state
  const [signMeasRaw,  setSignMeasRaw]  = useState(params.measurements ?? "1820 2340 980 1540 3200 760 1100 4100 2800 1650 890 2100 1380 960 3700 1240 2650 1480 820 1720");
  const [signDcglRaw,  setSignDcglRaw]  = useState(params.dcglw ?? "5000");
  const [showSignDetails, setShowSignDetails] = useState(false);
  const [dcglBridge, setDcglBridge] = useState(() => bridgeDcgl.load());

  // WRS calculations per row
  const wrsCalculations = wrsRows.map(row => {
    const isotope = ISOTOPES.find(i => i.id === row.nuclideId);
    const nuclideLabel = row.nuclideId === "custom" ? row.customNuclideName.trim() : isotope?.label || row.nuclideId;
    const dcglW = row.useCustomDcgl || row.nuclideId === "custom"
      ? Number(row.customDcgl)
      : (isotope?.dcglW ?? 0);

    const bg = parseValues(row.referenceRaw);
    const sv = parseValues(row.surveyRaw);
    const mixtureInputPresent = row.mixtureMeasured.trim() !== "";
    const mix = Number(row.mixtureMeasured);
    const fraction = mixtureInputPresent && Number.isFinite(mix) && mix >= 0 && dcglW > 0
      ? mix / dcglW
      : null;
    const adjustedBg = Number.isFinite(dcglW) && dcglW >= 0 ? adjustedReferenceBackground(bg, dcglW) : [];
    const result = (nuclideLabel && bg.length >= 3 && sv.length >= 3 && Number.isFinite(dcglW) && dcglW > 0)
      ? calculateMarssimWrs({ reference: bg, survey: sv, dcglW })
      : null;

    return { row, isotope, nuclideLabel, dcglW, bg, sv, adjustedBg, mix, fraction, result };
  });

  const validWrs = wrsCalculations.filter(c => c.result);
  const wrsResult = validWrs.length > 0 ? validWrs[0].result : null; // Keep a single WRS result reference for trackCalcUse
  const wrsComplete = wrsCalculations.length > 0 && validWrs.length === wrsCalculations.length;
  const wrsPass = wrsComplete && validWrs.every(c => c.result?.pass);
  const mixtureComplete = wrsCalculations.length > 0 && wrsCalculations.every(c => c.fraction !== null);
  const mixtureSum = wrsCalculations.reduce((sum, c) => sum + (c.fraction ?? 0), 0);
  const allDcglBasesConfirmed = wrsRows.length > 0 && wrsRows.every(row => row.basisConfirmed);
  const normalizedNuclideIds = wrsRows.map(row =>
    (row.nuclideId === "custom" ? row.customNuclideName : row.nuclideId).trim().toLowerCase(),
  );
  const duplicateNuclides = new Set(
    normalizedNuclideIds.filter((id, index, ids) => id && ids.indexOf(id) !== index),
  );
  const hasDuplicateNuclides = duplicateNuclides.size > 0;
  const anyEmcExceedance = wrsCalculations.some(
    calc => calc.dcglW > 0 && calc.sv.some(value => value > calc.dcglW * 3),
  );
  const approvalReviewReady =
    wrsPass &&
    mixtureComplete &&
    mixtureSum <= 1 &&
    allDcglBasesConfirmed &&
    !hasDuplicateNuclides &&
    !anyEmcExceedance;

  // Sign Test calculation
  const signMeas  = parseValues(signMeasRaw);
  const signDcglW = Number(signDcglRaw) || 0;
  const signInputReady = signMeas.length >= 4 && signDcglW > 0;
  const signTiedCount = signMeas.filter((measurement) => measurement === signDcglW).length;
  const signEffectiveN = signMeas.length - signTiedCount;
  const signInsufficient = signInputReady && signEffectiveN < MIN_EFFECTIVE_SIGN_SAMPLE_SIZE;
  const signResult = signInputReady ? signTest(signMeas, signDcglW) : null;

  // Engineering interpretation notes for report
  const wrsEngNote = validWrs.length > 0 ? (
    !wrsComplete
      ? "WRS REVIEW REQUIRED — One or more radionuclide rows are incomplete or invalid. No overall WRS decision may be made until every listed radionuclide has a positive applicable DCGL_W and at least three reference and three survey measurements."
      : !wrsPass
      ? `WRS FAIL — One or more radionuclides failed the Wilcoxon Rank Sum test. The survey unit is statistically elevated above background and cannot be released for unrestricted use per MARSSIM NUREG-1575 Ch.9. Required: (1) identify and remediate elevated sub-areas using individual measurement data; (2) re-survey with same or augmented sample size after remediation; (3) resubmit to WRS test. Document in a Corrective Action Report per NUREG-1757 §3.7. Do not proceed to Final Status Survey submission until this test passes.`
      : `WRS PASS — All radionuclides passed the Wilcoxon Rank Sum statistical test. This statistical result supports, but does not itself authorize, a Class 1 survey-unit release decision. Document each result in the Survey Unit Summary Report and resolve the mixture, DCGL-basis, EMC, and qualified-review controls.`
  ) : undefined;

  const signEngNote = signResult ? (
    !signResult.pass
      ? `Sign Test FAIL — S− (${signResult.sMinus}) exceeds the critical value at n=${signResult.n} measurements (p=${signResult.pValue.toFixed(4)}). The survey unit has statistically more below-DCGL readings than required for clearance. Required: targeted decontamination and re-survey. For Class 2/3 areas, the Sign Test is the governing statistical decision per NUREG-1575 §9.3.4.`
      : `Sign Test PASS — S− (${signResult.sMinus}), p=${signResult.pValue.toFixed(4)} at n=${signResult.n} measurements. Survey unit meets MARSSIM clearance criterion for Class 2/3 areas per NUREG-1575 §9.3.4. Document in your Survey Unit Summary Report. Verify no individual measurements exceed DCGL_EMC (3× DCGL_W = ${(signDcglW * 3).toLocaleString()} dpm/100cm²).`
  ) : undefined;

  useEffect(() => {
    if (!wrsResult) return;
    trackCalcUse("wrs", { pass: wrsResult.pass });
  }, [wrsResult]);

  useEffect(() => {
    if (!signResult) return;
    trackCalcUse("sign-test-wrs-page", { pass: signResult.pass });
  }, [signResult]);
  const signStats  = stats(signMeas);
  const signDcglEmc = signDcglW * 3;
  const emcViolations = signMeas.filter(m => m > signDcglEmc);

  // ── Sign Test Report Generator ────────────────────────────────────────────
  const generateSignReport = () => {
    const esc = (s: string) => s ? String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;") : "";
    const safe = (s: string, fallback = "—") => esc(s) || fallback;
    if (!signResult) return;

    const fmt = (n: number) => {
      if (Number.isInteger(n)) return n.toLocaleString();
      const s = n.toString();
      return s.length > 10 ? n.toFixed(4) : s;
    };

    const now = new Date();
    const reportDate = meta.reportDate || now.toISOString().slice(0, 10);
    const verdict = signResult.pass
      ? "PASS — SURVEY UNIT MEETS MARSSIM CLEARANCE CRITERION"
      : "FAIL — REMEDIATION OR ADDITIONAL SURVEY REQUIRED";
    const verdictColor = signResult.pass ? "#16a34a" : "#dc2626";
    const dcglEmc = signDcglW * 3;
    const emcViol = signMeas.filter(m => m > dcglEmc);

    const measRows = signMeas.map((v, i) => {
      const below  = v < signDcglW;
      const excEmc = v > dcglEmc;
      const excDcgl = v > signDcglW;
      const sign   = excEmc ? "EMC REVIEW" : excDcgl ? "S⁺ (above DCGL_W)" : below ? "S⁻ (below DCGL_W)" : "= DCGL_W (tied, excl.)";
      const cls    = excEmc ? "fail" : excDcgl ? "warn" : "pass";
      return `<tr>
        <td>M${i+1}</td>
        <td>${fmt(v)}</td>
        <td class="${cls}">${sign}</td>
      </tr>`;
    }).join("");

    const emcSection = `
      <section>
        <h2>4. Elevated Measurement Comparison (EMC)</h2>
        <p>Per NUREG-1575 §8.5 and NUREG-1757 Vol. 2, each individual measurement must also be compared to
           DCGL<sub>EMC</sub> = 3 × DCGL<sub>W</sub>. An EMC exceedance requires a Non-Conformance Report (NCR)
           and investigation, independent of the Sign Test result.</p>
        <table>
          <thead><tr><th>Parameter</th><th>Value</th></tr></thead>
          <tbody>
            <tr><td>DCGL<sub>W</sub></td><td>${signDcglW.toLocaleString()} ${safe(meta.units, "dpm/100cm²")}</td></tr>
            <tr><td>DCGL<sub>EMC</sub> (= 3 × DCGL<sub>W</sub>)</td><td>${dcglEmc.toLocaleString()} ${safe(meta.units, "dpm/100cm²")}</td></tr>
            <tr><td>EMC exceedances</td><td class="${emcViol.length > 0 ? "fail" : "pass"}">${emcViol.length} of ${signMeas.length}${emcViol.length > 0 ? " — NCR REQUIRED FOR EACH" : " — None"}</td></tr>
          </tbody>
        </table>
      </section>`;

    const engText = signResult.pass
      ? signResult.sMinus / signResult.nEff > 0.9
        ? `The Sign Test passes at α = 0.05 with S⁻ = ${signResult.sMinus} of ${signResult.nEff} effective measurements below DCGL_W (p = ${signResult.pValue.toFixed(4)}).
           The pass margin is comfortable. This constitutes the governing statistical evidence for Class 2/3 clearance under NUREG-1575 §9.3.4.
           Next steps: (1) confirm no individual measurement exceeds DCGL_EMC; (2) include this result in the Survey Unit Summary Report; (3) submit to the Consultant of Record for FSS package review.`
        : `The Sign Test passes at α = 0.05 with S⁻ = ${signResult.sMinus} of ${signResult.nEff} effective measurements below DCGL_W (p = ${signResult.pValue.toFixed(4)}).
           The result is statistically significant but the margin to the critical S⁻ value (${signResult.critSMinus}) is narrow — only ${signResult.sMinus - signResult.critSMinus} measurement(s) above the threshold.
           Consider augmented sampling to strengthen statistical confidence before final submission.
           Document the marginal margin in the Survey Unit Summary Report.`
      : `The Sign Test fails at α = 0.05 with S⁻ = ${signResult.sMinus} of ${signResult.nEff} effective measurements below DCGL_W (p = ${signResult.pValue.toFixed(4)}).
         The minimum S⁻ required to pass is ${signResult.critSMinus}. The survey unit cannot be released for unrestricted use under 10 CFR 20.1402 in its current condition.
         Required actions: (1) identify elevated sub-areas using the individual measurement data table in Section 3;
         (2) remediate and re-survey; (3) resubmit to the Sign Test. Document all remediation in a Corrective Action Report per NUREG-1757 §3.7.`;

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${esc(meta.reportTitle) || "MARSSIM Sign Test Report"}${meta.surveyUnit ? " — " + esc(meta.surveyUnit) : ""}${meta.reportNo ? " — " + esc(meta.reportNo) : ""}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "Times New Roman", Times, serif; font-size: 11pt; color: #111; background: #fff; }
  .page { max-width: 8.5in; margin: 0 auto; padding: 0.75in 0.85in 1in; }
  h1 { font-size: 14pt; font-weight: bold; text-align: center; margin-bottom: 4px; }
  h2 { font-size: 11pt; font-weight: bold; margin: 22px 0 8px; border-bottom: 1.5px solid #222; padding-bottom: 3px; text-transform: uppercase; letter-spacing: 0.04em; }
  h3 { font-size: 10.5pt; font-weight: bold; margin: 14px 0 6px; }
  p { margin: 6px 0; line-height: 1.55; }
  .header-box { border: 2px solid #111; margin-bottom: 20px; }
  .header-top { background: #1e3a5f; color: #fff; text-align: center; padding: 10px 14px 8px; }
  .header-top h1 { color: #fff; font-size: 15pt; margin-bottom: 2px; }
  .header-top .sub { color: #bfdbfe; font-size: 10pt; margin: 2px 0; }
  .header-meta { display: grid; grid-template-columns: 1fr 1fr; border-top: 1px solid #111; }
  .meta-cell { padding: 6px 12px; font-size: 9.5pt; border-right: 1px solid #ccc; }
  .meta-cell:nth-child(even) { border-right: none; }
  .meta-cell:nth-child(n+3) { border-top: 1px solid #ccc; }
  .meta-label { font-weight: bold; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.05em; color: #555; display: block; }
  .meta-value { font-size: 10pt; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; font-size: 9.5pt; }
  th { background: #1e3a5f; color: #fff; padding: 6px 9px; text-align: left; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.04em; }
  td { padding: 5px 9px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  tr:nth-child(even) td { background: #f8fafc; }
  .verdict-box { border: 3px solid ${verdictColor}; border-radius: 4px; padding: 14px 20px; margin: 16px 0; text-align: center; }
  .verdict-label { font-size: 8.5pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.08em; color: ${verdictColor}; }
  .verdict-text { font-size: 16pt; font-weight: bold; color: ${verdictColor}; margin: 4px 0; }
  .verdict-sub { font-size: 9pt; color: #555; }
  .stats-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 10px 0 16px; }
  .stats-box { border: 1px solid #cbd5e1; border-radius: 3px; padding: 10px 14px; }
  .stats-box h3 { font-size: 9pt; margin: 0 0 8px; }
  .stats-row { display: flex; justify-content: space-between; font-size: 9.5pt; padding: 2px 0; border-bottom: 1px dotted #e2e8f0; }
  .stats-row:last-child { border: none; }
  .pass { color: #16a34a; font-weight: bold; }
  .fail { color: #dc2626; font-weight: bold; }
  .warn { color: #d97706; font-weight: bold; }
  .reg-cite { font-size: 8.5pt; color: #475569; margin: 3px 0; padding-left: 14px; }
  section { margin-bottom: 4px; }
  .sig-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 8px; }
  .sig-block { border-top: 1.5px solid #111; padding-top: 6px; }
  .sig-label { font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.04em; color: #555; }
  .sig-name { font-size: 10pt; margin-top: 2px; }
  .sig-date { font-size: 9pt; color: #555; margin-top: 2px; }
  .footer { margin-top: 28px; padding-top: 10px; border-top: 1px solid #cbd5e1; font-size: 8pt; color: #64748b; text-align: center; }
  .caveat { background: #fefce8; border: 1px solid #fde68a; padding: 8px 12px; font-size: 8.5pt; color: #78350f; margin: 12px 0; border-radius: 3px; }
  .class-badge { display: inline-block; background: #1e3a5f; color: #fff; font-size: 9pt; font-weight: bold; padding: 2px 10px; border-radius: 3px; margin-bottom: 10px; }
  @media print {
    body { padding: 0; }
    .page { padding: 0.5in 0.65in 0.75in; }
  }
</style>
</head>
<body>
<div class="page">

  <div class="header-box">
    <div class="header-top">
      <h1>${esc(meta.reportTitle) || "MARSSIM Final Status Survey — Statistical Test Report"}</h1>
      <div class="sub">Sign Test</div>
      ${meta.organization ? `<div style="margin-top:8px;font-weight:bold;color:#fff">${esc(meta.organization)}</div>` : ""}
      <div class="sub" style="color:#93c5fd;font-size:9pt;margin-top:4px">Per NUREG-1575 Rev. 1 (MARSSIM) §9.3.4 · 10 CFR 20.1402 · NUREG-1757 Vol. 2</div>
    </div>
    <div class="header-meta">
      <div class="meta-cell"><span class="meta-label">Report Number</span><span class="meta-value">${safe(meta.reportNo)}</span></div>
      <div class="meta-cell"><span class="meta-label">Report Date</span><span class="meta-value">${safe(reportDate)}</span></div>
      <div class="meta-cell"><span class="meta-label">Facility / Site</span><span class="meta-value">${safe(meta.facility)}</span></div>
      <div class="meta-cell"><span class="meta-label">Project Number</span><span class="meta-value">${safe(meta.projectNo)}</span></div>
      <div class="meta-cell"><span class="meta-label">Survey Unit ID</span><span class="meta-value">${safe(meta.surveyUnit)}</span></div>
      <div class="meta-cell"><span class="meta-label">Survey Class</span><span class="meta-value">${meta.refArea ? "Class 2 / 3 — " + esc(meta.refArea) : "Class 2 or Class 3 (no reference area required)"}</span></div>
      <div class="meta-cell"><span class="meta-label">Radionuclide / Isotope</span><span class="meta-value">${safe(meta.isotope)}</span></div>
      <div class="meta-cell"><span class="meta-label">Measurement Units</span><span class="meta-value">${safe(meta.units, "dpm/100cm²")}</span></div>
      <div class="meta-cell"><span class="meta-label">Prepared By</span><span class="meta-value">${safe(meta.preparedBy)}</span></div>
      <div class="meta-cell"><span class="meta-label">Reviewed By</span><span class="meta-value">${safe(meta.reviewedBy)}</span></div>
    </div>
  </div>

  <div class="caveat">
    <strong>Notice:</strong> This report was generated by the Kojie / Guardian Posse MARSSIM Sign Test Calculator.
    The Sign Test uses a continuity-corrected normal approximation to the Binomial(n_eff, 0.5) distribution per NUREG-1575 Ch. 9.
    Results support — but do not replace — a licensed health physicist's review. Final determinations are subject to regulatory authority approval.
  </div>

  <section>
    <h2>1. Test Overview</h2>
    <p>The <strong>Sign Test</strong> is the governing statistical clearance test for <strong>Class 2 and Class 3 survey units</strong> under MARSSIM (NUREG-1575 Rev. 1, §9.3.4). Unlike the Wilcoxon Rank Sum test used for Class 1 areas, the Sign Test does not require a background reference area — it directly tests whether the survey unit measurements are statistically below the DCGL<sub>W</sub>.</p>
    <p><strong>Null hypothesis H₀:</strong> The survey unit median ≥ DCGL<sub>W</sub> (area fails clearance).<br>
    <strong>Alternative H_A:</strong> The survey unit median &lt; DCGL<sub>W</sub> (area passes clearance).<br>
    <strong>Test statistic:</strong> S⁻ = count of measurements strictly below DCGL<sub>W</sub>.<br>
    <strong>Decision rule:</strong> Reject H₀ (PASS) if p-value ≤ α = 0.05.</p>
  </section>

  <section>
    <h2>2. Input Data Summary</h2>
    <div class="stats-grid">
      <div class="stats-box">
        <h3>Survey Unit Measurements — n = ${signResult.n}</h3>
        ${signStats ? `
        <div class="stats-row"><span>Minimum</span><span>${signStats.min} ${safe(meta.units, "")}</span></div>
        <div class="stats-row"><span>Maximum</span><span>${signStats.max} ${safe(meta.units, "")}</span></div>
        <div class="stats-row"><span>Mean</span><span>${signStats.mean} ${safe(meta.units, "")}</span></div>
        <div class="stats-row"><span>Median</span><span>${signStats.median} ${safe(meta.units, "")}</span></div>` : ""}
      </div>
      <div class="stats-box">
        <h3>DCGL Parameters</h3>
        <div class="stats-row"><span>DCGL<sub>W</sub></span><span>${signDcglW.toLocaleString()} ${safe(meta.units, "dpm/100cm²")}</span></div>
        <div class="stats-row"><span>DCGL<sub>EMC</sub> (3 × DCGL<sub>W</sub>)</span><span>${dcglEmc.toLocaleString()} ${safe(meta.units, "dpm/100cm²")}</span></div>
        <div class="stats-row"><span>S⁻ needed to PASS (min)</span><span>${signResult.critSMinus} of ${signResult.nEff}</span></div>
        <div class="stats-row"><span>α (significance level)</span><span>0.05</span></div>
      </div>
    </div>

    <h3>Raw Data Listing</h3>
    <p style="font-family:monospace;font-size:9pt;background:#f0f9ff;padding:8px 12px;border:1px solid #bae6fd;border-radius:3px;word-break:break-all">${signMeas.map((v, i) => `M${i+1}: ${fmt(v)}`).join("  |  ")}</p>
  </section>

  <section>
    <h2>3. Sign Test Calculation</h2>
    <p>Each measurement is classified relative to DCGL<sub>W</sub>. Measurements exactly equal to DCGL<sub>W</sub> are ties and are excluded from the effective sample size n_eff.</p>

    <h3>Individual Measurement Classification</h3>
    <table>
      <thead>
        <tr>
          <th>ID</th>
          <th>Value (${safe(meta.units, "dpm/100cm²")})</th>
          <th>Classification</th>
        </tr>
      </thead>
      <tbody>${measRows}</tbody>
    </table>

    <h3>Test Statistics</h3>
    <table>
      <thead><tr><th>Parameter</th><th>Symbol</th><th>Value</th><th>Notes</th></tr></thead>
      <tbody>
        <tr><td>Total measurements</td><td>n</td><td>${signResult.n}</td><td></td></tr>
        <tr><td>Tied at DCGL<sub>W</sub></td><td>n_tied</td><td>${signResult.nTied}</td><td>Excluded from test</td></tr>
        <tr><td>Effective sample size</td><td>n_eff</td><td>${signResult.nEff}</td><td>n − n_tied</td></tr>
        <tr><td>S⁻ (below DCGL<sub>W</sub>)</td><td>S⁻</td><td>${signResult.sMinus}</td><td>Count of measurements strictly below DCGL<sub>W</sub></td></tr>
        <tr><td>S⁺ (above DCGL<sub>W</sub>)</td><td>S⁺</td><td>${signResult.sPlus}</td><td>${signResult.sPlus > 0 ? "Review: Above-DCGL readings — see individual table" : "None"}</td></tr>
        <tr><td>Expected value under H₀</td><td>μ</td><td>${(signResult.nEff * 0.5).toFixed(3)}</td><td>n_eff / 2</td></tr>
        <tr><td>Standard deviation under H₀</td><td>σ</td><td>${Math.sqrt(signResult.nEff * 0.25).toFixed(3)}</td><td>√(n_eff / 4)</td></tr>
        <tr><td>Z-score (continuity corrected)</td><td>Z</td><td>${signResult.Z.toFixed(4)}</td><td>(S⁻ − 0.5 − μ) / σ</td></tr>
        <tr><td>p-value (one-sided)</td><td>p</td><td>${signResult.pValue.toFixed(4)}</td><td>P(X ≥ S⁻ | Binomial(n_eff, 0.5))</td></tr>
        <tr><td>Minimum S⁻ to achieve significance</td><td>S⁻<sub>crit</sub></td><td>${signResult.critSMinus}</td><td>⌈μ + 1.645σ + 0.5⌉</td></tr>
        <tr><td>Margin (S⁻ − S⁻<sub>crit</sub>)</td><td>—</td><td class="${signResult.sMinus >= signResult.critSMinus ? (signResult.sMinus - signResult.critSMinus < 2 ? "warn" : "pass") : "fail"}">${signResult.sMinus - signResult.critSMinus >= 0 ? "+" : ""}${signResult.sMinus - signResult.critSMinus}</td><td>${signResult.sMinus - signResult.critSMinus < 2 && signResult.sMinus >= signResult.critSMinus ? "Marginal — consider augmented sampling" : signResult.sMinus < signResult.critSMinus ? "Insufficient — additional measurements or remediation required" : "Comfortable margin"}</td></tr>
      </tbody>
    </table>

    <div class="verdict-box">
      <div class="verdict-label">Sign Test Verdict (α = 0.05)</div>
      <div class="verdict-text">${verdict}</div>
      <div class="verdict-sub">
        S⁻ = ${signResult.sMinus} ${signResult.pass ? "≥" : "<"} S⁻<sub>crit</sub> = ${signResult.critSMinus} &nbsp;|&nbsp;
        Z = ${signResult.Z.toFixed(3)} &nbsp;|&nbsp; p = ${signResult.pValue.toFixed(4)} &nbsp;|&nbsp;
        n_eff = ${signResult.nEff}
        ${signResult.n < 4 ? "<br><strong>Notice: Minimum 4 measurements required per NUREG-1575 Table 5.3 for Class 3; Class 2 requires 5.</strong>" : ""}
      </div>
    </div>
  </section>

  ${emcSection}

  <section>
    <h2>5. Engineering Interpretation</h2>
    <p>${engText}</p>
  </section>

  <section>
    <h2>6. Regulatory Basis</h2>
    <p class="reg-cite">• NUREG-1575, Rev. 1 — MARSSIM, Chapter 9 §9.3.4: Sign Test for Class 2 and Class 3 Survey Units</p>
    <p class="reg-cite">• NUREG-1757, Vol. 2 — Consolidated Decommissioning Guidance §4.5: Elevated Measurement Comparison</p>
    <p class="reg-cite">• 10 CFR 20.1402 — Radiological criteria for unrestricted use</p>
    <p class="reg-cite">• 10 CFR 20.1403 — Criteria for license termination under restricted conditions</p>
    <p class="reg-cite">• NUREG-1700, Rev. 2 — Standard Review Plan for License Termination Plans, Appendix B</p>
    <p class="reg-cite">• ANSI/HPS N13.59 — Criteria for Performing Multiple Radionuclide Bioassay</p>
  </section>

  <section>
    <h2>7. Attestation and Signatures</h2>
    <p>The undersigned attest that the data, calculations, and conclusions presented in this report are accurate to the best of their knowledge
    and have been prepared in accordance with the applicable regulatory requirements cited above.</p>
    <div class="sig-grid">
      <div class="sig-block">
        <div class="sig-label">Prepared By (Health Physicist / RSO)</div>
        <div class="sig-name">${safe(meta.preparedBy, "&nbsp;")}</div>
        <div class="sig-date">Signature: ______________________________</div>
        <div class="sig-date">Date: ${safe(reportDate)}</div>
      </div>
      <div class="sig-block">
        <div class="sig-label">Reviewed By (Senior HP / Consultant of Record)</div>
        <div class="sig-name">${safe(meta.reviewedBy, "&nbsp;")}</div>
        <div class="sig-date">Signature: ______________________________</div>
        <div class="sig-date">Date: ____________________</div>
      </div>
    </div>
  </section>

  <div class="footer">
    Generated ${now.toISOString().replace("T", " ").slice(0, 19)} UTC by Kojie / Guardian Posse MARSSIM Sign Test Calculator &nbsp;·&nbsp;
    kojie.works/kojie-tools/wrs-calculator &nbsp;·&nbsp;
    For regulatory submissions, this report must be reviewed and countersigned by a licensed health physicist.
  </div>

</div>
<script>window.onload = function(){ window.print(); }</script>
</body>
</html>`;

    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(html);
    w.document.close();
  };

  // ── WRS Professional Report Generator ─────────────────────────────────────
  const generateWrsReport = () => {
    const esc = (s: string) => s ? String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;") : "";
    const safe = (s: string, fallback = "—") => esc(s) || fallback;
    if (wrsCalculations.length === 0) return;
    const importMatches = piImport && wrsRows.length === 1 &&
      JSON.stringify(parseValues(wrsRows[0].referenceRaw)) === JSON.stringify(piImport.reference) &&
      JSON.stringify(parseValues(wrsRows[0].surveyRaw)) === JSON.stringify(piImport.survey);
    const importEvidence = piImport ? `<section>
      <h2>Pi-supplied input provenance (review required)</h2>
      <p><strong>${importMatches ? "Current numerical input arrays match the imported packet." :
        "Calculator inputs have changed since import; this receipt does not bind the current result."}</strong>
        The enrolled Pi signature confirms packet origin and integrity only. Instrument calibration,
        background choice, conversion and survey suitability have not been independently verified.</p>
      <p>Node ${safe(piImport.nodeId)}; packet ${piImport.packetId}; receipt SHA-256 ${safe(piImport.receiptHash)};
        received ${safe(piImport.receivedAt)}; survey unit ${safe(piImport.surveyUnitId)}; nuclide ${safe(piImport.nuclide)}.</p>
      <p>Operator-imported JSON SHA-256 ${safe(piImport.sourceSha256)}. Neither this hash nor the Pi signature proves
        that an instrument produced the file.</p>
      <p>Pi-reported instrument: ${safe(piImport.instrument.manufacturer)} ${safe(piImport.instrument.model)};
        serial ${safe(piImport.instrument.serial)}; calibration reference ${safe(piImport.instrument.calibrationRecordId)};
        calibrated ${safe(piImport.instrument.calibratedAt)}; valid through ${safe(piImport.instrument.calibrationValidUntil)}.</p>
      <p>Reference reading times: ${piImport.referenceRecordedAt.map(esc).join(", ")}.
        Survey reading times: ${piImport.surveyRecordedAt.map(esc).join(", ")}.</p>
    </section>` : "";

    const fmt = (n: number) => {
      if (Number.isInteger(n)) return n.toString();
      const s = n.toString();
      return s.length > 8 ? n.toFixed(4) : s;
    };

    const multiNuclideRowsHtml = wrsCalculations.map((calc, i) => {
      const nuclideLabel = calc.nuclideLabel || "UNIDENTIFIED CUSTOM RADIONUCLIDE";
      const basisType = calc.row.useCustomDcgl || calc.row.nuclideId === "custom" ? "Site Override" : "NUREG-1757 Catalog";
      const basis = `${basisType} / ${calc.row.basisConfirmed ? "confirmed in approved site basis" : "approval not confirmed"}`;
      const dcglW = calc.dcglW > 0 ? calc.dcglW.toLocaleString() : "—";
      const mix = Number.isFinite(calc.mix) && calc.row.mixtureMeasured !== "" ? calc.mix.toLocaleString() : "—";
      const fraction = calc.fraction !== null ? calc.fraction.toFixed(4) : "—";
      const w_s = calc.result ? calc.result.W_s.toFixed(1) : "—";
      const w_crit = calc.result ? calc.result.W_critical.toFixed(1) : "—";
      const pval = calc.result ? calc.result.pValue.toFixed(4) : "—";
      const passText = calc.result ? (calc.result.pass ? "PASS" : "FAIL") : "INVALID";
      const passCls = calc.result ? (calc.result.pass ? "pass" : "fail") : "warn";

      return `<tr>
        <td>${esc(nuclideLabel)}</td>
        <td>${basis}</td>
        <td>${dcglW}</td>
        <td>${mix}</td>
        <td>${fraction}</td>
        <td>${w_s}</td>
        <td>${w_crit}</td>
        <td>${pval}</td>
        <td class="${passCls}">${passText}</td>
      </tr>`;
    }).join("");

    const now = new Date();
    const reportDate = meta.reportDate || now.toISOString().slice(0, 10);
    const verdict = !wrsComplete
      ? "REVIEW REQUIRED — INCOMPLETE RADIONUCLIDE DATA"
      : !wrsPass
        ? "WRS FAIL — REMEDIATION REQUIRED"
        : approvalReviewReady
          ? "WRS PASS — READY FOR QUALIFIED APPROVAL REVIEW"
          : "WRS PASS — ADDITIONAL MIXTURE / BASIS REVIEW REQUIRED";
    const verdictColor = !wrsComplete || (wrsPass && !approvalReviewReady) ? "#d97706" : wrsPass ? "#16a34a" : "#dc2626";

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${esc(meta.reportTitle) || "MARSSIM WRS Test Report"}${meta.surveyUnit ? " — " + esc(meta.surveyUnit) : ""}${meta.reportNo ? " — " + esc(meta.reportNo) : ""}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "Times New Roman", Times, serif; font-size: 11pt; color: #111; background: #fff; padding: 0; }
  .page { max-width: 8.5in; margin: 0 auto; padding: 0.75in 0.85in 1in; }
  h1 { font-size: 14pt; font-weight: bold; text-align: center; margin-bottom: 4px; }
  h2 { font-size: 11pt; font-weight: bold; margin: 22px 0 8px; border-bottom: 1.5px solid #222; padding-bottom: 3px; text-transform: uppercase; letter-spacing: 0.04em; }
  h3 { font-size: 10.5pt; font-weight: bold; margin: 14px 0 6px; }
  p { margin: 6px 0; line-height: 1.55; }
  .subtitle { text-align: center; font-size: 10pt; color: #333; margin-bottom: 2px; }
  .header-box { border: 2px solid #111; margin-bottom: 20px; }
  .header-top { background: #111; color: #fff; text-align: center; padding: 10px 14px 8px; }
  .header-top h1 { color: #fff; font-size: 15pt; margin-bottom: 2px; }
  .header-top .subtitle { color: #ccc; }
  .header-meta { display: grid; grid-template-columns: 1fr 1fr; border-top: 1px solid #111; }
  .meta-cell { padding: 6px 12px; font-size: 9.5pt; border-right: 1px solid #ccc; }
  .meta-cell:nth-child(even) { border-right: none; }
  .meta-cell:nth-child(n+3) { border-top: 1px solid #ccc; }
  .meta-label { font-weight: bold; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.05em; color: #555; display: block; }
  .meta-value { font-size: 10pt; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; font-size: 9.5pt; }
  th { background: #1e293b; color: #fff; padding: 6px 9px; text-align: left; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.04em; }
  td { padding: 5px 9px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  tr:nth-child(even) td { background: #f8fafc; }
  .verdict-box { border: 3px solid ${verdictColor}; border-radius: 4px; padding: 14px 20px; margin: 16px 0; text-align: center; }
  .verdict-label { font-size: 8.5pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.08em; color: ${verdictColor}; }
  .verdict-text { font-size: 16pt; font-weight: bold; color: ${verdictColor}; margin: 4px 0; }
  .verdict-sub { font-size: 9pt; color: #555; }
  .pass { color: #16a34a; font-weight: bold; }
  .fail { color: #dc2626; font-weight: bold; }
  .warn { color: #d97706; font-weight: bold; }
  .reg-cite { font-size: 8.5pt; color: #475569; margin: 3px 0; padding-left: 14px; }
  section { margin-bottom: 4px; }
  .sig-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 8px; }
  .sig-block { border-top: 1.5px solid #111; padding-top: 6px; }
  .sig-label { font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.04em; color: #555; }
  .sig-name { font-size: 10pt; margin-top: 2px; }
  .sig-date { font-size: 9pt; color: #555; margin-top: 2px; }
  .footer { margin-top: 28px; padding-top: 10px; border-top: 1px solid #cbd5e1; font-size: 8pt; color: #64748b; text-align: center; }
  .caveat { background: #fefce8; border: 1px solid #fde68a; padding: 8px 12px; font-size: 8.5pt; color: #78350f; margin: 12px 0; border-radius: 3px; }
  @media print {
    body { padding: 0; }
    .page { padding: 0.5in 0.65in 0.75in; }
    .no-print { display: none !important; }
  }
</style>
</head>
<body>
<div class="page">

  <div class="header-box">
    <div class="header-top">
      <h1>${esc(meta.reportTitle) || "MARSSIM Final Status Survey — Statistical Test Report"}</h1>
      <div class="subtitle">Multi-Nuclide Wilcoxon Rank Sum (WRS) Test · Class 1 Survey Unit Clearance</div>
      <div class="subtitle" style="color:#aaa;font-size:9pt;margin-top:4px">NUREG-1575 Rev. 1 (published MARSSIM) · 10 CFR 20.1402 · NUREG-1757 Vol. 2 Rev. 2</div>
      ${meta.organization ? `<div style="margin-top:8px;font-weight:bold;color:#fff">${esc(meta.organization)}</div>` : ""}
    </div>
    <div class="header-meta">
      <div class="meta-cell"><span class="meta-label">Report Number</span><span class="meta-value">${safe(meta.reportNo)}</span></div>
      <div class="meta-cell"><span class="meta-label">Report Date</span><span class="meta-value">${safe(reportDate)}</span></div>
      <div class="meta-cell"><span class="meta-label">Facility / Site</span><span class="meta-value">${safe(meta.facility)}</span></div>
      <div class="meta-cell"><span class="meta-label">Project Number</span><span class="meta-value">${safe(meta.projectNo)}</span></div>
      <div class="meta-cell"><span class="meta-label">Survey Unit ID</span><span class="meta-value">${safe(meta.surveyUnit)}</span></div>
      <div class="meta-cell"><span class="meta-label">Reference Area ID</span><span class="meta-value">${safe(meta.refArea)}</span></div>
      <div class="meta-cell"><span class="meta-label">Radionuclide / Isotope</span><span class="meta-value">Multi-Nuclide</span></div>
      <div class="meta-cell"><span class="meta-label">Measurement Units</span><span class="meta-value">${safe(meta.units, "dpm/100cm²")}</span></div>
      <div class="meta-cell"><span class="meta-label">Prepared By</span><span class="meta-value">${safe(meta.preparedBy)}</span></div>
      <div class="meta-cell"><span class="meta-label">Reviewed By</span><span class="meta-value">${safe(meta.reviewedBy)}</span></div>
    </div>
  </div>

  <div class="caveat">
    <strong>Notice:</strong> This report was generated by the Kojie / Guardian Posse MARSSIM WRS Calculator.
     Each raw reference-background result is adjusted as R_adj = R_raw + DCGL_W before ranking. Catalog DCGL_W values are generic NUREG-1757 screening defaults, not automatically approved site release criteria. Each value must be replaced by or accepted under the approved site FSS/LTP basis. Calculations use the Wilcoxon Rank Sum statistic with tied-rank correction and a normal
    approximation for the test statistic. Results are intended to support — not replace — a licensed health physicist's
    review. Final determinations must be made by the Consultant of Record and are subject to regulatory authority approval.
  </div>
  <div class="caveat"><strong>Decision boundary:</strong> A WRS PASS is a statistical result for the listed radionuclide dataset. It is not a release authorization. Approval review also requires a complete mixture sum not greater than 1.0, confirmed site-approved DCGL bases, no duplicate radionuclide rows, EMC resolution, and qualified human review.</div>

  <section>
    <h2>1. Test Overview</h2>
    <p>The Wilcoxon Rank Sum (WRS) test is the governing statistical clearance test for Class 1 survey units under the Multi-Agency
    Radiation Survey and Site Investigation Manual (MARSSIM), NUREG-1575 Rev. 1, Chapter 9. The test evaluates whether the
     distribution of survey-unit measurements is statistically evaluated against adjusted reference background at a significance level of
    α = 0.05 (one-sided).</p>
    <p><strong>Null hypothesis H₀:</strong> The survey unit median ≥ background median + DCGL<sub>W</sub> (area fails clearance).<br>
    <strong>Alternative H_A:</strong> The survey unit median &lt; background median + DCGL<sub>W</sub> (area passes clearance).<br>
    <strong>Decision rule:</strong> Reject H₀ (PASS) if W<sub>s</sub> ≤ W<sub>critical</sub> at α = 0.05.</p>
  </section>

  <section>
    <h2>2. Multi-Nuclide WRS Results & Mixture Sum</h2>
    ${importEvidence}
    <table>
      <thead>
        <tr>
          <th>Isotope</th>
          <th>Basis</th>
          <th>DCGL_W</th>
          <th>Measured</th>
          <th>Fraction</th>
          <th>W_s</th>
          <th>W_crit</th>
          <th>p-value</th>
          <th>Decision</th>
        </tr>
      </thead>
      <tbody>${multiNuclideRowsHtml}</tbody>
    </table>

    <div style="text-align:right; font-size:11pt; margin-top:10px;">
      <strong>Mixture Sum Σ(Measured/DCGL_W):</strong>
      <span class="${!mixtureComplete ? "warn" : mixtureSum > 1.0 ? "fail" : "pass"}" style="font-size:13pt; margin-left:8px;">${mixtureComplete ? mixtureSum.toFixed(4) : `INCOMPLETE (${mixtureSum.toFixed(4)} entered)`}</span>
    </div>
    <p class="caveat"><strong>Mixture-screen boundary:</strong> The sum is advisory and complete only when every listed radionuclide has a representative measurement and positive applicable DCGL_W. It is separate from each radionuclide's WRS result and does not authorize release.</p>
    <p><strong>DCGL basis confirmation:</strong> ${allDcglBasesConfirmed ? "Confirmed for all rows" : "INCOMPLETE — one or more rows are not confirmed against the approved site basis"}<br>
    <strong>Duplicate radionuclide check:</strong> ${hasDuplicateNuclides ? `REVIEW REQUIRED — duplicate rows: ${[...duplicateNuclides].map(esc).join(", ")}` : "No duplicate radionuclides"}<br>
    <strong>EMC check:</strong> ${anyEmcExceedance ? "REVIEW REQUIRED — at least one survey result exceeds 3 × its applicable DCGL_W" : "No listed survey result exceeds 3 × its applicable DCGL_W"}</p>
  </section>

  <section>
    <h2>3. Raw Data Summary (Per Radionuclide)</h2>
    ${wrsCalculations.map((calc, idx) => `
      <div style="margin-bottom: 12px; padding: 10px; border: 1px solid #e2e8f0; border-radius: 4px;">
        <h3 style="margin-top: 0; color: #0f172a;">${esc(calc.nuclideLabel) || "UNIDENTIFIED CUSTOM RADIONUCLIDE"} — DCGL_W = ${calc.dcglW}</h3>
        <p style="font-family:monospace;font-size:9pt;background:#f8fafc;padding:4px 8px;margin-bottom:4px;word-break:break-all">
          <strong>Raw Ref:</strong> ${calc.bg.map((v, i) => `R${i+1}:${fmt(v)}`).join(" ")}
        </p>
        <p style="font-family:monospace;font-size:9pt;background:#f0fdf4;padding:4px 8px;margin-bottom:4px;word-break:break-all">
          <strong>Adj Ref:</strong> ${calc.adjustedBg.map((v, i) => `A${i+1}:${fmt(v)}`).join(" ")}
        </p>
        <p style="font-family:monospace;font-size:9pt;background:#eff6ff;padding:4px 8px;margin-bottom:0;word-break:break-all">
          <strong>Survey:</strong> ${calc.sv.map((v, i) => `S${i+1}:${fmt(v)}`).join(" ")}
        </p>
        ${calc.result ? `<table style="margin-top:8px">
          <thead><tr><th>Combined value</th><th>Source</th><th>Midrank</th></tr></thead>
          <tbody>${calc.result.ranked.map(item => `<tr><td>${fmt(item.value)}</td><td>${item.type === "R" ? "Adjusted reference" : "Survey"}</td><td>${fmt(item.rank)}</td></tr>`).join("")}</tbody>
        </table>` : `<p class="warn">Rank table unavailable until this radionuclide row is complete.</p>`}
      </div>
    `).join("")}
  </section>

  <section>
    <h2>4. Engineering Interpretation</h2>
    <p>${wrsEngNote}</p>
  </section>

  <section>
    <h2>5. Regulatory Basis</h2>
    <p class="reg-cite">• NUREG-1575, Rev. 1 — Multi-Agency Radiation Survey and Site Investigation Manual (MARSSIM), Chapter 9: Statistical Testing</p>
    <p class="reg-cite">• NUREG-1757, Vol. 2, Rev. 2 (July 2022) — current consolidated decommissioning guidance</p>
    <p class="reg-cite">• 10 CFR 20.1402 — Radiological criteria for unrestricted use</p>
    <p class="reg-cite">• 10 CFR 20.1403 — Criteria for license termination under restricted conditions</p>
    <p class="reg-cite">• NUREG-1700, Rev. 2 — Standard Review Plan for Evaluating Nuclear Power Reactor License Termination Plans</p>
    <p class="reg-cite">• Approved site FSS/LTP and DCGL derivation — governing mixture and release-decision basis</p>
    <p class="reg-cite">• Ontology Revision: ${ISOTOPES_REVISION}</p>
  </section>

  <section>
    <h2>6. Attestation and Signatures</h2>
    <p>The undersigned attest that the data, calculations, and conclusions presented in this report are accurate to the best of their knowledge
    and have been prepared in accordance with the applicable regulatory requirements cited above.</p>
    <div class="sig-grid">
      <div class="sig-block">
        <div class="sig-label">Prepared By (Health Physicist / RSO)</div>
        <div class="sig-name">${safe(meta.preparedBy, "&nbsp;")}</div>
        <div class="sig-date">Signature: ______________________________</div>
        <div class="sig-date">Date: ${safe(reportDate)}</div>
      </div>
      <div class="sig-block">
        <div class="sig-label">Reviewed By (Senior HP / Consultant of Record)</div>
        <div class="sig-name">${safe(meta.reviewedBy, "&nbsp;")}</div>
        <div class="sig-date">Signature: ______________________________</div>
        <div class="sig-date">Date: ____________________</div>
      </div>
    </div>
  </section>

  <div class="footer">
    Generated ${now.toISOString().replace("T", " ").slice(0, 19)} UTC by Kojie / Guardian Posse MARSSIM WRS Calculator &nbsp;·&nbsp;
    kojie.works/kojie-tools/wrs-calculator &nbsp;·&nbsp;
    For regulatory submissions, this report must be reviewed and countersigned by a licensed health physicist.
  </div>

</div>
<script>window.onload = function(){ window.print(); }</script>
</body>
</html>`;

    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(html);
    w.document.close();
  };
  const tabCls = (t: string) => `px-5 py-2.5 rounded-lg text-sm font-bold transition-all border ${
    activeTest === t
      ? "bg-primary/10 border-primary/30 text-primary shadow-[0_0_12px_rgba(0,255,200,0.08)]"
      : "bg-card border-border text-muted-foreground hover:text-foreground hover:border-primary/20"
  }`;

  return (
    <div className="min-h-screen marssim-grid pb-20">
      <SiteMeta
        title="MARSSIM WRS Test & Sign Test Calculator | Nuclear Decommissioning FSS | Kojie"
        description="MARSSIM Revision 2 statistical calculators: multi-radionuclide Wilcoxon Rank Sum (WRS) for Class 1 survey units and the Sign Test for Class 2 and 3 areas."
        keywords="Wilcoxon rank sum test calculator, MARSSIM WRS test, MARSSIM sign test calculator, nuclear decommissioning statistics, Class 1 survey unit clearance, Class 2 Class 3 sign test, NRC NUREG-1575, final status survey calculator, radiation survey statistics, DCGL sign test"
        canonical="https://kojie.works/kojie-tools/wrs-calculator"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie MARSSIM WRS & Sign Test Calculator",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Wilcoxon Rank Sum (WRS) and Sign Test calculator for MARSSIM Revision 2 Final Status Survey statistical evaluation, including multi-radionuclide unity-rule T values.",
            "url": "https://kojie.works/kojie-tools/wrs-calculator",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "WRS & Sign Test Calculator", "item": "https://kojie.works/kojie-tools/wrs-calculator" }
            ]
          },
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
              {
                "@type": "Question",
                "name": "When do I use the Wilcoxon Rank Sum (WRS) test vs the Sign Test in MARSSIM?",
                "acceptedAnswer": { "@type": "Answer", "text": "The Wilcoxon Rank Sum (WRS) test is used for Class 1 survey units — areas with the highest probability of residual contamination above the DCGL_W (e.g., rooms where radioactive materials were routinely used or spilled). The Sign Test is used for Class 2 and Class 3 survey units, which have lower contamination probability. Both tests compare survey measurements to a background reference area at α = β = 0.05 significance levels per NUREG-1575 Rev.1." }
              },
              {
                "@type": "Question",
                "name": "What is tie correction in the Wilcoxon Rank Sum test?",
                "acceptedAnswer": { "@type": "Answer", "text": "Tie correction adjusts the WRS test statistic when two or more measurements from the combined survey unit and reference area dataset share the same value. Without tie correction, tied ranks are averaged but the variance of the test statistic must also be adjusted. The corrected variance formula is: σ²(T) = [n·m·(N+1)/12] × [1 - Σtⱼ(tⱼ²-1)/(N(N²-1))], where tⱼ is the number of ties in the jth group and N = n + m. Omitting tie correction is a common error in manual WRS calculations." }
              }
            ]
          }
        ]}
      />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        {params.piImport === "1" && <PiSurveyReceiver onImport={importPiSurvey}
          onUnavailable={() => setPiImportNote("Pi handoff expired, was already used, or belongs to another account. No readings were imported.")} />}
        {piImportNote && <div role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm break-words">{piImportNote}</div>}

        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <BarChart2 className="w-3.5 h-3.5" />
            Precision Tool · Free Access · Pro: Print &amp; Export
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">MARSSIM Statistical Test Calculators</h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl">
            Run the <strong className="text-foreground">multi-radionuclide Wilcoxon Rank Sum (WRS) test</strong> for Class 1 survey units, or the <strong className="text-foreground">Sign Test</strong> for Class 2 and Class 3 areas under NUREG-1575 (MARSSIM, Revision 2).
          </p>
        </div>

        <RegGuideCallout
          blogSlug="marssim-wilcoxon-rank-sum-test"
          title="MARSSIM Wilcoxon Rank-Sum Test: Class 1 Survey Unit Statistical Evaluation"
          citation="NUREG-1575 Rev. 2 §8.4.5"
        />

        {/* Test selector */}
        <div className="flex gap-2 flex-wrap">
          <button className={tabCls("wrs")} onClick={() => setActiveTest("wrs")}>
            <BarChart2 className="w-4 h-4 inline mr-2" />
            WRS Test — Class 1
          </button>
          <button className={tabCls("sign")} onClick={() => setActiveTest("sign")}>
            <FlaskConical className="w-4 h-4 inline mr-2" />
            Sign Test — Class 2 &amp; 3
          </button>
        </div>

        {/* MARSSIM test selection guide */}
        <div className="grid grid-cols-3 gap-3 text-xs">
          {[
            { cls: "Class 1", test: "WRS Test", desc: "Hot zones, confirmed use areas. Uses background reference measurements.", active: activeTest === "wrs", color: "red" },
            { cls: "Class 2", test: "Sign Test", desc: "Adjacent rooms, corridors, drain connections. No background reference required.", active: activeTest === "sign", color: "orange" },
            { cls: "Class 3", test: "Sign Test", desc: "General areas, restrooms, closets. Minimum 4 measurements.", active: activeTest === "sign", color: "blue" },
          ].map(c => (
            <div key={c.cls} className={`rounded-xl border p-3 transition-all ${
              c.color === "red"    ? (c.active ? "border-red-500/50 bg-red-500/10" : "border-border bg-card/30") :
              c.color === "orange" ? (c.active ? "border-orange-500/50 bg-orange-500/10" : "border-border bg-card/30") :
                                     (c.active ? "border-blue-500/50 bg-blue-500/10" : "border-border bg-card/30")
            }`}>
              <p className={`font-bold mb-1 ${
                c.color === "red" ? "text-red-400" : c.color === "orange" ? "text-orange-400" : "text-blue-400"
              }`}>{c.cls}</p>
              <p className="font-mono text-[13px] text-primary mb-1">{c.test}</p>
              <p className="text-muted-foreground leading-relaxed">{c.desc}</p>
            </div>
          ))}
        </div>

        {/* ── WRS TEST ────────────────────────────────────────────────────────── */}
        {activeTest === "wrs" && <MarssimMultiRocWrs />}
        {Boolean(0) && activeTest === "wrs" && (
          <div className="space-y-6">

            {wrsDcglBridge && (
              <CrossCalcBanner
                tool="DCGL Calculator"
                detail={`${wrsDcglBridge.isotope} · DCGL_W = ${wrsDcglBridge.dcglW.toLocaleString()} ${wrsDcglBridge.unit}`}
                storageKey="wrs-dcgl-bridge"
                onLoad={() => {
                  const catalogMatch = ISOTOPES.find(item => item.id === wrsDcglBridge.isotope);
                  setWrsRows(rows => rows.map((row, index) => index === 0 ? {
                    ...row,
                    nuclideId: catalogMatch?.id ?? row.nuclideId,
                    useCustomDcgl: true,
                    customDcgl: String(wrsDcglBridge.dcglW),
                    basisConfirmed: false,
                  } : row));
                  setWrsDcglBridge(null);
                }}
              />
            )}

            {/* Report metadata (collapsible) */}
            <div className="bg-card border border-border rounded-2xl overflow-hidden">
              <button
                onClick={() => setShowReportMeta(v => !v)}
                className="w-full flex items-center justify-between px-5 py-3.5 text-left hover:bg-muted/30 transition-colors"
              >
                <span className="text-sm font-bold text-foreground flex items-center gap-2">
                  <FileText className="w-4 h-4 text-primary" />
                  Report Header Info
                  <span className="text-xs font-normal text-muted-foreground">(facility, survey unit, isotope, preparer — for the printed report)</span>
                </span>
                <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${showReportMeta ? "rotate-90" : ""}`} />
              </button>
              {showReportMeta && (
                <div className="px-5 pb-5 pt-1 border-t border-border grid grid-cols-2 gap-3">
                  {([
                    { k: "organization", label: "Organization Name", placeholder: "e.g. Acme Corp" },
                    { k: "reportTitle", label: "Approval Report Title", placeholder: "Custom header title" },
                    { k: "facility",    label: "Facility / Site Name",   placeholder: "e.g. Elk Creek Site" },
                    { k: "surveyUnit",  label: "Survey Unit ID",          placeholder: "e.g. SU-2007-01" },
                    { k: "refArea",     label: "Reference Area ID",       placeholder: "e.g. RA-BLDG-A-01" },
                    { k: "isotope",     label: "Radionuclide / Isotope",  placeholder: "e.g. C-14, H-3" },
                    { k: "units",       label: "Measurement Units",       placeholder: "e.g. dpm/100cm²" },
                    { k: "projectNo",   label: "Project Number",          placeholder: "e.g. GP-2026-001" },
                    { k: "reportNo",    label: "Report Number",           placeholder: "e.g. FSS-WRS-001" },
                    { k: "reportDate",  label: "Report Date",             placeholder: "YYYY-MM-DD" },
                    { k: "preparedBy",  label: "Prepared By",             placeholder: "Name / title" },
                    { k: "reviewedBy",  label: "Reviewed By",             placeholder: "Consultant of record" },
                  ] as const).map(f => (
                    <div key={f.k} className="space-y-1">
                      <label className="text-xs text-muted-foreground font-medium">{f.label}</label>
                      <input
                        type="text"
                        value={meta[f.k]}
                        onChange={setMetaField(f.k)}
                        placeholder={f.placeholder}
                        className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground font-mono placeholder:text-muted-foreground/40"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Multi-Nuclide WRS Workspace */}
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-foreground">Multi-Nuclide WRS Workspace</h2>
                <button
                  onClick={() => setWrsRows(p => [...p, { id: Date.now(), nuclideId: "C-14", customNuclideName: "", useCustomDcgl: false, customDcgl: "", referenceRaw: "", surveyRaw: "", mixtureMeasured: "", basisConfirmed: false }])}
                  className="px-3 py-1.5 bg-primary/10 text-primary border border-primary/20 rounded-lg text-xs font-bold hover:bg-primary/20 transition-colors"
                >
                  + Add Isotope
                </button>
              </div>

              {wrsRows.map((row, idx) => {
                const calc = wrsCalculations[idx];
                return (
                  <div key={row.id} className="bg-card border border-border rounded-2xl p-5 space-y-4">
                    <div className="flex items-start justify-between">
                      <div className="flex-1 space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Isotope / Radionuclide</label>
                            <select
                              value={row.nuclideId}
                              onChange={e => setWrsRows(p => p.map(r => r.id === row.id ? { ...r, nuclideId: e.target.value, useCustomDcgl: e.target.value === "custom", basisConfirmed: false } : r))}
                              className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground"
                            >
                              {ISOTOPES.map(i => <option key={i.id} value={i.id}>{i.label} (DCGL: {i.dcglW || "Custom"})</option>)}
                            </select>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between h-5">
                              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">DCGL_W (dpm/100cm²)</label>
                              {row.nuclideId !== "custom" && (
                                <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                                  <input type="checkbox" checked={row.useCustomDcgl} onChange={e => setWrsRows(p => p.map(r => r.id === row.id ? { ...r, useCustomDcgl: e.target.checked, basisConfirmed: false } : r))} className="accent-primary" />
                                  Site Override
                                </label>
                              )}
                            </div>
                            <input
                              type="number"
                              disabled={!row.useCustomDcgl && row.nuclideId !== "custom"}
                              value={row.useCustomDcgl || row.nuclideId === "custom" ? row.customDcgl : calc.isotope?.dcglW || ""}
                              onChange={e => setWrsRows(p => p.map(r => r.id === row.id ? { ...r, customDcgl: e.target.value, basisConfirmed: false } : r))}
                              placeholder="Approved site-specific DCGL_W"
                              className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground disabled:opacity-50 font-mono"
                            />
                          </div>
                        </div>
                        {row.nuclideId === "custom" && (
                          <div className="space-y-1.5">
                            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Custom radionuclide identifier</label>
                            <input
                              type="text"
                              value={row.customNuclideName}
                              onChange={e => setWrsRows(p => p.map(r => r.id === row.id ? { ...r, customNuclideName: e.target.value, basisConfirmed: false } : r))}
                              placeholder="e.g. Se-79"
                              className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground font-mono"
                            />
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between h-5">
                              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider text-primary">Raw Reference (Background)</label>
                              {calc.bg.length > 0 && <span className="text-[10px] text-muted-foreground">n={calc.bg.length}</span>}
                            </div>
                            <textarea
                              value={row.referenceRaw}
                              onChange={e => setWrsRows(p => p.map(r => r.id === row.id ? { ...r, referenceRaw: e.target.value } : r))}
                              placeholder="Space-separated values"
                              rows={2}
                              className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground font-mono resize-y"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between h-5">
                              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider text-primary">Survey Unit</label>
                              {calc.sv.length > 0 && <span className="text-[10px] text-muted-foreground">m={calc.sv.length}</span>}
                            </div>
                            <textarea
                              value={row.surveyRaw}
                              onChange={e => setWrsRows(p => p.map(r => r.id === row.id ? { ...r, surveyRaw: e.target.value } : r))}
                              placeholder="Space-separated values"
                              rows={2}
                              className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground font-mono resize-y"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4 items-end">
                          <div className="space-y-1.5">
                            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Representative Mixture Measurement</label>
                            <input
                              type="number"
                              value={row.mixtureMeasured}
                              onChange={e => setWrsRows(p => p.map(r => r.id === row.id ? { ...r, mixtureMeasured: e.target.value } : r))}
                              placeholder="e.g. 150 (for mixture sum)"
                              className="w-full bg-background/60 border border-border rounded-lg px-3 py-2 text-sm text-foreground font-mono"
                            />
                          </div>
                          <div>
                            <div className="px-3 py-2 bg-background/40 border border-border rounded-lg flex items-center justify-between">
                              <span className="text-xs text-muted-foreground">Fraction:</span>
                              <span className="text-sm font-bold text-foreground">{calc.fraction !== null ? calc.fraction.toFixed(4) : "—"}</span>
                            </div>
                          </div>
                        </div>

                        <label className="flex items-start gap-2 rounded-lg border border-border bg-background/40 p-3 text-xs text-muted-foreground">
                          <input
                            type="checkbox"
                            checked={row.basisConfirmed}
                            onChange={e => setWrsRows(p => p.map(r => r.id === row.id ? { ...r, basisConfirmed: e.target.checked } : r))}
                            className="mt-0.5 accent-primary"
                          />
                          <span>
                            <strong className="text-foreground">Approved site basis confirmed.</strong>{" "}
                            The applicable DCGL_W for this radionuclide is documented in, or formally accepted under, the organization&apos;s approved FSS/LTP basis.
                          </span>
                        </label>

                        {calc.result && (
                           <div className="grid grid-cols-4 gap-2 pt-2 border-t border-border/40 text-xs">
                             <div className="bg-background/40 rounded p-2 text-center"><span className="text-muted-foreground block">W_s</span><span className="font-mono">{calc.result.W_s.toFixed(1)}</span></div>
                             <div className="bg-background/40 rounded p-2 text-center"><span className="text-muted-foreground block">W_crit</span><span className="font-mono">{calc.result.W_critical.toFixed(1)}</span></div>
                             <div className="bg-background/40 rounded p-2 text-center"><span className="text-muted-foreground block">p-value</span><span className="font-mono">{calc.result.pValue.toFixed(4)}</span></div>
                             <div className={`rounded p-2 text-center font-bold flex flex-col justify-center ${calc.result.pass ? "bg-primary/10 text-primary border border-primary/20" : "bg-red-500/10 text-red-400 border border-red-500/20"}`}>{calc.result.pass ? "PASS" : "FAIL"}</div>
                           </div>
                        )}
                        {(!calc.result && (calc.bg.length > 0 || calc.sv.length > 0)) && (
                           <div className="text-xs text-orange-400 py-1">Missing required data. Provide at least 3 reference and 3 survey measurements.</div>
                        )}
                      </div>

                      {wrsRows.length > 1 && (
                        <button onClick={() => setWrsRows(p => p.filter(r => r.id !== row.id))} className="ml-4 p-2 text-muted-foreground hover:text-red-400 transition-colors" aria-label="Remove isotope">
                          ×
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              <div className="grid md:grid-cols-2 gap-6">
                <div className={`rounded-2xl p-6 border ${
                  validWrs.length === 0 ? "bg-card border-border" :
                  !wrsComplete ? "bg-orange-500/5 border-orange-500/20" :
                  wrsPass ? "bg-primary/5 border-primary/30" : "bg-red-500/5 border-red-500/20"
                }`}>
                  {validWrs.length === 0 ? (
                    <div className="text-center text-muted-foreground py-6">
                      <p className="text-sm">Enter at least 3 background and 3 survey measurements for an isotope to run the WRS test</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-center gap-3">
                        <div className="flex-1">
                          <p className={`text-2xl font-display font-bold ${!wrsComplete ? "text-orange-400" : wrsPass ? "text-primary" : "text-red-400"}`}>
                            {!wrsComplete ? "WRS REVIEW REQUIRED" : wrsPass ? "WRS PASS" : "WRS FAIL"}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {!wrsComplete
                              ? "Complete or correct every listed radionuclide row before making an overall WRS decision."
                              : wrsPass
                              ? "All evaluated radionuclides passed the adjusted-reference WRS test."
                              : "One or more radionuclides failed the WRS test."}
                          </p>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-border/40">
                         <div className="flex items-center justify-between">
                            <span className="text-sm text-foreground font-bold">Mixture Sum (SOF)</span>
                            <span className={`text-xl font-bold font-mono ${!mixtureComplete || mixtureSum > 1.0 ? "text-orange-400" : "text-primary"}`}>
                               {mixtureComplete ? mixtureSum.toFixed(4) : `INCOMPLETE · ${mixtureSum.toFixed(4)} entered`}
                            </span>
                         </div>
                         <p className="text-xs text-muted-foreground mt-1">Advisory calculation. This sum is provided for planning and is separate from the WRS clearance decisions above.</p>
                      </div>
                      <div className={`rounded-lg border p-3 text-xs ${approvalReviewReady ? "border-primary/25 bg-primary/5 text-primary" : "border-orange-500/25 bg-orange-500/5 text-orange-300"}`}>
                        <strong>{approvalReviewReady ? "Ready for qualified approval review" : "Additional approval review controls remain open"}</strong>
                        <p className="mt-1 text-muted-foreground">
                          WRS statistics do not authorize release. Resolve mixture completeness and limit, site-basis confirmations, duplicate radionuclides, and all EMC exceedances before qualified approval review.
                        </p>
                        {hasDuplicateNuclides && <p className="mt-1">Duplicate catalog radionuclides: {[...duplicateNuclides].join(", ")}</p>}
                      </div>
                    </div>
                  )}
                </div>

                {validWrs.length > 0 && (
                  <div className="col-span-full space-y-4">
                    <SaveToProject
                      tool="wrs-calculator"
                      toolLabel="Multi-Isotope WRS Calculator"
                      inputs={{
                        ...(piImport ? { piImport: {
                          nodeId: piImport.nodeId, packetId: piImport.packetId,
                          receiptHash: piImport.receiptHash, receivedAt: piImport.receivedAt,
                          sourceSha256: piImport.sourceSha256, sourceMethod: "operator_imported_json",
                          instrument: piImport.instrument,
                          referenceRecordedAt: piImport.referenceRecordedAt,
                          surveyRecordedAt: piImport.surveyRecordedAt,
                          matchesCurrentInputs: wrsRows.length === 1 &&
                            JSON.stringify(parseValues(wrsRows[0].referenceRaw)) === JSON.stringify(piImport.reference) &&
                            JSON.stringify(parseValues(wrsRows[0].surveyRaw)) === JSON.stringify(piImport.survey),
                          verifiedMeasurementQuality: false,
                        } } : {}),
                        rows: wrsCalculations.map(calc => ({
                          nuclide: calc.nuclideLabel,
                          dcglW: calc.dcglW,
                          dcglBasis: calc.row.useCustomDcgl || calc.row.nuclideId === "custom" ? "site-override" : "catalog-default",
                          basisConfirmed: calc.row.basisConfirmed,
                          rawReference: calc.row.referenceRaw.trim(),
                          adjustedReference: calc.adjustedBg,
                          survey: calc.row.surveyRaw.trim(),
                          mixtureMeasured: calc.row.mixtureMeasured,
                        })),
                      }}
                      outputs={{
                        rows: wrsCalculations.map(calc => ({
                          nuclide: calc.nuclideLabel,
                          fraction: calc.fraction,
                          result: calc.result,
                          emcExceedances: calc.dcglW > 0 ? calc.sv.filter(value => value > calc.dcglW * 3) : [],
                        })),
                        wrsComplete,
                        wrsPass,
                        mixtureComplete,
                        mixtureSum,
                        allDcglBasesConfirmed,
                        duplicateNuclides: [...duplicateNuclides],
                        anyEmcExceedance,
                        approvalReviewReady,
                      }}
                      resultSummary={`Multi-isotope WRS ${!wrsComplete ? "REVIEW REQUIRED" : wrsPass ? "PASS" : "FAIL"} — approval review ${approvalReviewReady ? "ready" : "not ready"}`}
                    />
                    {validWrs.map(calc => (
                      <div key={`evidence-${calc.row.id}`} className="space-y-2">
                        <p className="text-xs font-mono uppercase tracking-wider text-primary">
                          {calc.nuclideLabel} — radionuclide-specific WRS evidence
                        </p>
                        <WrsEvidencePanel
                          result={calc.result!}
                          rawReference={calc.row.referenceRaw}
                          rawSurvey={calc.row.surveyRaw}
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Primary-row detailed interpretation; aggregate controls above govern review readiness. */}
                {wrsResult && (() => {
                  const firstWrs = validWrs[0];
                  const wrsDcglW = firstWrs.dcglW;
                  const sv = firstWrs.sv;
                  const wrsDcglEmc = wrsDcglW * 3;

                  const wrsEmcViolations = wrsDcglW > 0 ? sv.filter(v => v > wrsDcglEmc) : [];
                  const wrsDcglViolations = wrsDcglW > 0 ? sv.filter(v => v > wrsDcglW) : [];

                  // Engineering interpretation notes for report
                  const dcglClause = wrsDcglW > 0
                    ? ` EMC check: ${wrsEmcViolations.length === 0 ? `all ${sv.length} survey readings are below DCGL_EMC (${wrsDcglEmc} — 3× DCGL_W of ${wrsDcglW}).` : `${wrsEmcViolations.length} reading(s) exceed DCGL_EMC (${wrsDcglEmc}): ${wrsEmcViolations.join(", ")} — each requires a separate NCR.`}`
                    : " No DCGL_W entered — EMC check not performed.";

                  const wrsEngNote = wrsResult ? (
                    !wrsResult.pass
                      ? `WRS FAIL — W_s (${wrsResult.W_s.toFixed(1)}) exceeds W_critical (${wrsResult.W_critical.toFixed(1)}) at n=${wrsResult.n} background, m=${wrsResult.m} survey readings (α=0.05). The survey unit is statistically elevated above background and cannot be released for unrestricted use per MARSSIM NUREG-1575 Ch.9. Required: (1) identify and remediate elevated sub-areas using individual measurement data; (2) re-survey with same or augmented sample size after remediation; (3) resubmit to WRS test. Document in a Corrective Action Report per NUREG-1757 §3.7. Do not proceed to Final Status Survey submission until this test passes.${dcglClause}`
                    : wrsResult.W_s / wrsResult.W_critical > 0.9
                      ? `Marginal WRS PASS — W_s (${wrsResult.W_s.toFixed(1)}) ≤ W_critical (${wrsResult.W_critical.toFixed(1)}) but within 10% of the critical value. Statistically acceptable under NUREG-1575, but a marginal result increases the risk that additional measurements could reverse the outcome. Consider augmented sampling to strengthen statistical confidence before finalizing the Final Status Survey. Include the W_s/W_critical ratio in your Survey Unit Summary Report.${dcglClause}`
                      : `WRS PASS — W_s (${wrsResult.W_s.toFixed(1)}) ≤ W_critical (${wrsResult.W_critical.toFixed(1)}) at n=${wrsResult.n} background, m=${wrsResult.m} survey readings. This is a passing statistical result for the primary radionuclide; it does not independently authorize survey-unit release. Document it in the Survey Unit Summary Report and complete the mixture, site-basis, EMC, and qualified-review controls.${dcglClause}`
                  ) : undefined;

                  const margin = wrsResult.W_critical - wrsResult.W_s;
                  const marginPct = (margin / wrsResult.W_critical) * 100;
                  const lowN = wrsResult.n < 7 || wrsResult.m < 7;
                  const conventionalFail = !wrsResult.pass;
                  const marginalPass = wrsResult.pass && marginPct < 10;

                  const summary = conventionalFail
                    ? {
                        title: `${firstWrs.nuclideLabel}: WRS FAIL — remediation and re-survey required`,
                        color: "text-red-400 border-red-500/20 bg-red-500/5",
                        body: `For ${firstWrs.nuclideLabel}, W_s (${wrsResult.W_s.toFixed(1)}) exceeds W_critical (${wrsResult.W_critical.toFixed(1)}). This radionuclide-specific result fails at α = 0.05. Identify and remediate elevated areas, re-survey, and rerun the WRS test. The aggregate review status also depends on every other radionuclide, the mixture screen, confirmed DCGL bases, and EMC resolution.`,
                      }
                    : marginalPass
                    ? {
                        title: `${firstWrs.nuclideLabel}: marginal WRS PASS — aggregate review remains separate`,
                        color: "text-yellow-400 border-yellow-500/20 bg-yellow-500/5",
                        body: `The ${firstWrs.nuclideLabel} test passes at α = 0.05, but W_s is within ${marginPct.toFixed(1)}% of the critical value. Review sample size, reference-area suitability, and EMC results. This one-row result does not determine the aggregate approval-review status.`,
                      }
                    : {
                        title: `${firstWrs.nuclideLabel}: radionuclide-specific WRS PASS`,
                        color: "text-primary border-primary/20 bg-primary/5",
                        body: `For ${firstWrs.nuclideLabel}, W_s (${wrsResult.W_s.toFixed(1)}) is below W_critical (${wrsResult.W_critical.toFixed(1)}) at α = 0.05. Record this radionuclide-specific result, then apply the aggregate controls shown above. It is not a statement that the survey unit is indistinguishable from background or authorized for release.`,
                      };

                  return (
                    <div className="col-span-full space-y-6">
                      <div className={`p-5 border rounded-xl space-y-3 ${summary.color}`}>
                        <p className={`text-xs font-bold flex items-center gap-2 ${summary.color.split(" ")[0]}`}>
                          <Info className="w-4 h-4" />
                          {summary.title}
                        </p>
                        <p className="text-[13px] text-muted-foreground leading-relaxed">{summary.body}</p>

                        {lowN && (
                          <div className="flex items-start gap-2 p-2.5 rounded-lg bg-orange-500/10 border border-orange-500/25">
                            <AlertTriangle className="w-3.5 h-3.5 text-orange-400 shrink-0 mt-0.5" />
                            <p className="text-[13px] text-muted-foreground">
                              <span className="font-bold text-orange-400">Sample Size Warning: </span>
                              MARSSIM Table 5.3 requires n ≥ 7 measurements for Class 1 survey units at typical α = 0.05, β = 0.10 criteria. With {Math.min(wrsResult.n, wrsResult.m)} measurements in the smaller group, statistical power may be insufficient to detect contamination near DCGL_W. Consider augmenting your dataset before finalizing.
                            </p>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/40">
                          {[
                            { label: "Survey class", value: "Class 1 (WRS governs)" },
                            { label: "Governing method", value: "MARSSIM WRS with adjusted reference background" },
                            { label: "Required document", value: wrsResult.pass ? "Survey Unit Summary Report" : "Corrective Action Report" },
                            { label: "Approval needed", value: "Consultant of record + NRC/KDHE" },
                          ].map(r => (
                            <div key={r.label} className="space-y-0.5">
                              <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{r.label}</p>
                              <p className="text-[13px] text-foreground font-medium">{r.value}</p>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* EMC check panel — only shown when DCGL_W is entered */}
                      {wrsDcglW > 0 && sv.length > 0 && (
                        <div className={`p-5 border rounded-xl space-y-3 ${
                          wrsEmcViolations.length > 0
                            ? "border-red-500/30 bg-red-500/5"
                            : "border-primary/20 bg-primary/5"
                        }`}>
                          <p className={`text-xs font-bold flex items-center gap-2 ${wrsEmcViolations.length > 0 ? "text-red-400" : "text-primary"}`}>
                            <AlertTriangle className="w-4 h-4" />
                            Elevated Measurement Comparison (EMC) — Primary Row (NUREG-1575 §8.5)
                          </p>
                          <div className="space-y-1.5 text-[13px] font-mono">
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">DCGL_W</span>
                              <span className="text-orange-400">{wrsDcglW.toLocaleString()}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">DCGL_EMC (3 × DCGL_W)</span>
                              <span className="text-red-400">{wrsDcglEmc.toLocaleString()}</span>
                            </div>
                            <div className="flex justify-between border-t border-border/40 pt-1.5 mt-1.5">
                              <span className="text-muted-foreground">Readings &gt; DCGL_EMC</span>
                              <span className={wrsEmcViolations.length > 0 ? "text-red-400 font-bold" : "text-primary font-bold"}>
                                {wrsEmcViolations.length} / {sv.length}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Readings &gt; DCGL_W</span>
                              <span className={wrsDcglViolations.length > 0 ? "text-orange-400 font-bold" : "text-primary font-bold"}>
                                {wrsDcglViolations.length} / {sv.length}
                              </span>
                            </div>
                          </div>
                          {wrsEmcViolations.length > 0 ? (
                            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-500/10 border border-red-500/25">
                              <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                              <p className="text-[13px] text-muted-foreground">
                                <span className="font-bold text-red-400">NCR Required: </span>
                                {wrsEmcViolations.length} measurement{wrsEmcViolations.length > 1 ? "s" : ""} exceed DCGL_EMC ({wrsDcglEmc.toLocaleString()}): {wrsEmcViolations.map(v => v.toLocaleString()).join(", ")}. Each EMC exceedance requires a separate Non-Conformance Report regardless of WRS test outcome.
                              </p>
                            </div>
                          ) : (
                            <p className="text-[13px] text-muted-foreground">
                              All {sv.length} survey readings are below DCGL_EMC. No individual EMC exceedances detected.
                              {wrsDcglViolations.length > 0 && ` Note: ${wrsDcglViolations.length} reading(s) exceed DCGL_W — the WRS test governs clearance, not individual comparison.`}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="col-span-full md:col-span-1" />
                <div className="space-y-4">
                  {validWrs.length > 0 && (
                    <button
                      onClick={generateWrsReport}
                      className="w-full flex items-center justify-center gap-2 px-4 py-4 rounded-xl bg-primary text-black font-bold text-sm hover:bg-primary/90 transition-colors shadow-[0_0_16px_rgba(0,255,200,0.18)]"
                    >
                      Generate Professional Report
                    </button>
                  )}
                  <div className="p-4 bg-card border border-border/60 rounded-xl text-center space-y-2">
                    <p className="text-xs text-muted-foreground">Manage survey units, run WRS tests automatically, and generate NRC-ready reports</p>
                    <a href={PLATFORM_URL} className="inline-block px-4 py-2 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-bold hover:bg-primary/20 transition-colors">
                      Try Kojie Full Platform →
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {/* WRS Methodology */}
            <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
              <button onClick={() => setShowWrsDetails(!showWrsDetails)} className="w-full flex items-center justify-between text-left">
                <h2 className="font-bold text-foreground flex items-center gap-2"><Info className="w-4 h-4 text-primary" /> How the WRS Test Works (MARSSIM Methodology)</h2>
                <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${showWrsDetails ? "rotate-180" : ""}`} />
              </button>
              {showWrsDetails && (
                <div className="prose-custom space-y-4 pt-2 border-t border-border">
                  <p>The <strong>Wilcoxon Rank Sum (WRS) test</strong> compares survey-unit measurements against the <strong>adjusted reference background</strong>. This tool preserves both raw and adjusted values: each raw reference result receives the applicable DCGL_W before all values are ranked.</p>
                  <h3>Why WRS Instead of a t-Test?</h3>
                  <p>Radiological measurements are often log-normally distributed and contain outliers. The WRS is non-parametric and robust to these conditions. MARSSIM (NUREG-1575) specifies it as the standard clearance test for Class 1 survey units.</p>
                  <h3>Test Procedure</h3>
                  <ul>
                    <li>Calculate R<sub>adj</sub> = R<sub>raw</sub> + DCGL_W for every reference-background measurement</li>
                    <li>Combine adjusted reference (R<sub>adj</sub>) and survey (S) measurements into one dataset</li>
                    <li>Rank all measurements lowest to highest (midranks for ties)</li>
                    <li>W_s = sum of ranks assigned to survey unit measurements</li>
                    <li>Compare W_s to the critical value W_α at α = 0.05</li>
                    <li>PASS if W_s ≤ W_critical; FAIL if W_s {`>`} W_critical</li>
                  </ul>
                  <h3>References</h3>
                  <ul>
                    <li>NUREG-1575, Rev. 1 — MARSSIM statistical method; NUREG-1575 Rev. 2 remains a draft for public comment</li>
                    <li>NUREG-1757, Vol. 2, Rev. 2 (July 2022) — current NRC consolidated decommissioning guidance</li>
                    <li>10 CFR 20.1402 — Radiological criteria for unrestricted use</li>
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── SIGN TEST ────────────────────────────────────────────────────────── */}
        {activeTest === "sign" && (
          <div className="space-y-6">
            <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-blue-300 leading-relaxed">
              <span className="font-bold text-blue-400">MARSSIM Sign Test (NUREG-1575, Chapter 9): </span>
              Used for Class 2 and Class 3 survey units where no background reference area measurements are available. Tests whether the median of the survey unit measurements is statistically below the DCGL_W. Minimum 4 measurements required. Enter actual measurement values (not net or background-subtracted).
            </div>

            {dcglBridge && (
              <CrossCalcBanner
                tool="DCGL Calculator"
                detail={`${dcglBridge.isotope} · DCGL_W = ${dcglBridge.dcglW.toLocaleString()} ${dcglBridge.unit}`}
                storageKey="kojie_xc_wrs_sign_dcgl"
                onLoad={() => { setSignDcglRaw(String(dcglBridge.dcglW)); setDcglBridge(null); }}
              />
            )}

            <div className="grid md:grid-cols-2 gap-6">
              {/* Inputs */}
              <div className="space-y-5">
                <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">1</span>
                    DCGL_W (dpm/100 cm²)
                  </h2>
                  <div className="space-y-2">
                    <input
                      type="number"
                      value={signDcglRaw}
                      onChange={e => setSignDcglRaw(e.target.value)}
                      placeholder="e.g. 5000"
                      className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground font-mono"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { iso: "C-14", val: 5000 },
                        { iso: "H-3", val: 15000 },
                      ].map(p => (
                        <button
                          key={p.iso}
                          onClick={() => setSignDcglRaw(String(p.val))}
                          className="text-xs py-1.5 rounded-lg border border-border bg-background/40 text-muted-foreground hover:text-foreground hover:border-primary/30 transition-colors font-mono"
                        >
                          {p.iso}: {p.val.toLocaleString()}
                        </button>
                      ))}
                    </div>
                    {signDcglW > 0 && (
                      <div className="text-[13px] font-mono text-muted-foreground pt-1 space-y-0.5">
                        <div className="flex justify-between">
                          <span>DCGL_W</span>
                          <span className="text-orange-400">{signDcglW.toLocaleString()} dpm/100cm²</span>
                        </div>
                        <div className="flex justify-between">
                          <span>DCGL_EMC (= 3 × DCGL_W)</span>
                          <span className="text-red-400">{signDcglEmc.toLocaleString()} dpm/100cm²</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">2</span>
                      Survey Unit Measurements
                    </h2>
                    {signStats && <span className="text-xs font-mono text-muted-foreground">n = {signStats.n}</span>}
                  </div>
                  <textarea
                    value={signMeasRaw}
                    onChange={e => setSignMeasRaw(e.target.value)}
                    placeholder="Enter measurements in dpm/100cm²&#10;e.g.: 1820 2340 980 1540 3200 760&#10;&#10;Minimum 4 values required per MARSSIM Table 5.3"
                    rows={6}
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground font-mono resize-none placeholder:text-muted-foreground/50"
                  />
                  {signStats && (
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        { label: "Min", value: signStats.min },
                        { label: "Mean", value: signStats.mean },
                        { label: "Median", value: signStats.median },
                        { label: "Max", value: signStats.max },
                      ].map(s => (
                        <div key={s.label} className="text-center p-2 bg-background/40 rounded-lg">
                          <p className="text-[13px] text-muted-foreground">{s.label}</p>
                          <p className="text-sm font-mono text-foreground">{s.value}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {emcViolations.length > 0 && signDcglW > 0 && (
                    <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-400">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        <strong>EMC Alert:</strong> {emcViolations.length} measurement{emcViolations.length > 1 ? "s" : ""} exceed DCGL_EMC ({signDcglEmc.toLocaleString()} dpm/100cm²): {emcViolations.join(", ")}. Each EMC exceedance requires a separate investigation regardless of Sign Test result. Raise an NCR for each.
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Sign Test Result */}
              <div className="space-y-4">
                <div className={`rounded-2xl p-6 border ${
                  signInsufficient ? "bg-amber-500/5 border-amber-400/30" :
                  !signResult ? "bg-card border-border" :
                  signResult.pass ? "bg-primary/5 border-primary/30" : "bg-red-500/5 border-red-500/20"
                }`}>
                  {!signResult ? (
                    <div data-testid={signInsufficient ? "wrs-sign-test-insufficient" : undefined} className={`text-center py-6 ${signInsufficient ? "text-amber-200" : "text-muted-foreground"}`}>
                      {signInsufficient ? <AlertTriangle className="w-10 h-10 mx-auto mb-3" /> : <FlaskConical className="w-10 h-10 mx-auto mb-3 opacity-30" />}
                      <p className="text-sm font-semibold">{signInsufficient ? "INSUFFICIENT DATA — no Sign Test decision" : "Enter DCGL_W and at least 4 measurements to run the Sign Test"}</p>
                      {signInsufficient && (
                        <p className="text-xs text-muted-foreground mt-2 max-w-lg mx-auto">
                          {signEffectiveN} non-tied measurement{signEffectiveN === 1 ? "" : "s"} remain after excluding {signTiedCount} tie{signTiedCount === 1 ? "" : "s"} at DCGL_W. At least {MIN_EFFECTIVE_SIGN_SAMPLE_SIZE} effective measurements are required before a p-value, PASS/FAIL verdict, export, or remediation recommendation is shown.
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-center gap-3">
                        {signResult.pass
                          ? <CheckCircle2 className="w-10 h-10 text-primary shrink-0" />
                          : <AlertTriangle className="w-10 h-10 text-red-400 shrink-0" />}
                        <div>
                          <p className={`text-3xl font-display font-bold ${signResult.pass ? "text-primary" : "text-red-400"}`}>
                            {signResult.pass ? "PASS" : "FAIL"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {signResult.pass
                              ? "Statistically significant evidence that survey unit median < DCGL_W (α = 0.05)"
                              : "Insufficient evidence that survey unit median < DCGL_W — further decon or investigation required"}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-2.5 pt-3 border-t border-border/40">
                        {[
                          { label: "n (total measurements)", value: signResult.n },
                          { label: "Tied at DCGL_W (excluded)", value: signResult.nTied },
                          { label: "n_eff (effective n)", value: signResult.nEff },
                          { label: "S⁻ (below DCGL_W)", value: `${signResult.sMinus} of ${signResult.nEff}`, color: "text-primary" },
                          { label: "S⁺ (above DCGL_W)", value: `${signResult.sPlus} of ${signResult.nEff}`, color: signResult.sPlus > 0 ? "text-orange-400" : "text-foreground" },
                          { label: "Z-score (continuity corrected)", value: signResult.Z.toFixed(3) },
                          { label: "p-value", value: signResult.pValue.toFixed(4), color: signResult.pass ? "text-primary" : "text-red-400" },
                          { label: "α (significance level)", value: "0.05" },
                          { label: "Min S⁻ needed to PASS", value: signResult.critSMinus, color: "text-secondary" },
                          { label: "Decision", value: signResult.pass ? "Reject H₀ → CLEAR" : "Fail to reject H₀ → FAIL", color: signResult.pass ? "text-primary" : "text-red-400" },
                        ].map(r => (
                          <div key={r.label} className="flex justify-between items-center">
                            <span className="text-xs text-muted-foreground">{r.label}</span>
                            <span className={`text-xs font-mono font-bold ${r.color ?? "text-foreground"}`}>{r.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {signResult && (
                  <SaveToProject
                    tool="sign-test-calculator"
                    toolLabel="Sign Test Calculator"
                    inputs={{ measurements: signMeasRaw.trim(), dcglW: signDcglRaw }}
                    outputs={{ pass: signResult.pass, sMinus: signResult.sMinus, sPlus: signResult.sPlus, pValue: signResult.pValue, n: signResult.n, ...(signEngNote ? { engineeringNote: signEngNote } : {}) }}
                    resultSummary={`Sign Test ${signResult.pass ? "PASS" : "FAIL"} — p=${signResult.pValue.toFixed(4)}`}
                  />
                )}

                {signResult && (
                  <SignEvidencePanel
                    measurements={signMeas}
                    dcglW={signDcglW}
                    pValue={signResult.pValue}
                    pass={signResult.pass}
                    criticalValue={signResult.critSMinus}
                    method="Continuity-corrected normal approximation to Binomial(n_eff, 0.5)"
                    rawInput={signMeasRaw}
                  />
                )}

                {signInsufficient && (
                  <SignEvidencePanel
                    measurements={signMeas}
                    dcglW={signDcglW}
                    pValue={null}
                    pass={null}
                    criticalValue={null}
                    method={`Insufficient effective sample: n_eff must be at least ${MIN_EFFECTIVE_SIGN_SAMPLE_SIZE} after DCGL_W ties are excluded. No statistical decision.`}
                    rawInput={signMeasRaw}
                  />
                )}

                {/* Generate Sign Test Report button */}
                {signResult && (
                  <button
                    onClick={generateSignReport}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-blue-600 text-white font-bold text-sm hover:bg-blue-500 transition-colors shadow-[0_0_16px_rgba(59,130,246,0.22)]"
                  >
                    <FileText className="w-4 h-4" />
                    Generate Professional Report
                    <span className="text-xs font-normal opacity-70 ml-1">(opens print-ready PDF)</span>
                  </button>
                )}

                <div className="p-4 bg-card border border-border/60 rounded-xl text-center space-y-2">
                  <p className="text-xs text-muted-foreground">Automatically select and run the correct test for each survey unit class</p>
                  <a href={PLATFORM_URL} className="inline-block px-4 py-2 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-bold hover:bg-primary/20 transition-colors">
                    Try Kojie Full Platform →
                  </a>
                </div>
              </div>
            </div>

            {/* Sign Test Methodology */}
            <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
              <button onClick={() => setShowSignDetails(!showSignDetails)} className="w-full flex items-center justify-between text-left">
                <h2 className="font-bold text-foreground flex items-center gap-2"><Info className="w-4 h-4 text-primary" /> How the Sign Test Works (MARSSIM Chapter 9)</h2>
                <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${showSignDetails ? "rotate-180" : ""}`} />
              </button>
              {showSignDetails && (
                <div className="prose-custom space-y-4 pt-2 border-t border-border">
                  <p>The <strong>Sign Test</strong> is the primary statistical clearance test for Class 2 and Class 3 survey units in MARSSIM Final Status Surveys. Unlike the WRS test, it does not require background reference area measurements — it tests directly whether the survey unit's measurements are statistically below the DCGL_W.</p>
                  <h3>When to Use the Sign Test</h3>
                  <ul>
                    <li><strong>Class 2 survey units:</strong> Adjacent rooms, corridors, mechanical areas with possible contamination transport. Minimum 5 measurements.</li>
                    <li><strong>Class 3 survey units:</strong> General areas with no expected contamination. Minimum 4 measurements.</li>
                    <li>The WRS test is used for Class 1 (hot zone) areas where background reference measurements are available.</li>
                  </ul>
                  <h3>Statistical Hypothesis</h3>
                  <p>H₀: The median contamination level ≥ DCGL_W (area fails clearance)<br/>H_A: The median contamination level {"<"} DCGL_W (area passes clearance)</p>
                  <p>We want to <em>reject</em> H₀ to conclude the area passes. We count S⁻ = the number of measurements strictly below DCGL_W. Under H₀, S⁻ follows a Binomial(n, 0.5) distribution. The p-value is P(X ≥ S⁻ | Binomial(n_eff, 0.5)). PASS if p-value ≤ 0.05.</p>
                  <h3>Elevated Measurement Comparison (EMC)</h3>
                  <p>Regardless of the Sign Test result, any single measurement exceeding DCGL_EMC (= 3 × DCGL_W) requires a separate investigation — this is the Elevated Measurement Comparison criterion from MARSSIM. An NCR must be raised for each EMC exceedance.</p>
                  <h3>References</h3>
                  <ul>
                    <li>NUREG-1575, Rev. 1 — MARSSIM, Chapter 9 (Sign Test methodology)</li>
                    <li>NUREG-1757, Vol. 2 §4.5 — Elevated Measurement Comparison</li>
                    <li>10 CFR 20.1402 — Radiological criteria for unrestricted use</li>
                    <li>K.A.R. 28-35-282 — Kansas Agreement State survey requirements</li>
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}

        {(wrsResult || signResult) && (
          <NuclearAIPanel
            calculator="wrs"
            inputs={activeTest === "wrs" ? {
              testType: "wrs",
              radionuclides: wrsCalculations.map(calc => ({
                nuclide: calc.nuclideLabel,
                dcglW: calc.dcglW,
                referenceCount: calc.bg.length,
                surveyCount: calc.sv.length,
                mixtureMeasured: calc.row.mixtureMeasured,
                basisConfirmed: calc.row.basisConfirmed,
              })),
            } : {
              testType: "sign",
              measurements: signMeas.length,
              dcglW: signDcglW,
            }}
            outputs={activeTest === "wrs" && wrsResult ? {
              radionuclides: wrsCalculations.map(calc => ({
                nuclide: calc.nuclideLabel,
                fraction: calc.fraction,
                result: calc.result,
              })),
              wrsComplete,
              wrsPass,
              mixtureComplete,
              mixtureSum,
              allDcglBasesConfirmed,
              duplicateNuclides: [...duplicateNuclides],
              anyEmcExceedance,
              approvalReviewReady,
            } : signResult ? {
              sMinus_belowDcgl: signResult.sMinus, sPlus_aboveDcgl: signResult.sPlus, Z_score: signResult.Z, pValue: signResult.pValue, n_measurements: signResult.n, pass: signResult.pass,
            } : {}}
          />
        )}

        <FailCTA
          show={(activeTest === "wrs" && validWrs.some(calc => !calc.result?.pass)) || (activeTest === "sign" && signResult !== null && !signResult.pass)}
          context="This survey unit fails MARSSIM statistical clearance. A remediation plan and re-survey are required before NRC licence termination."
        />
        <CalcLeadCapture hasResult={wrsResult !== null || signResult !== null} source="wrs" />
      </div>
    </div>
  );
}
