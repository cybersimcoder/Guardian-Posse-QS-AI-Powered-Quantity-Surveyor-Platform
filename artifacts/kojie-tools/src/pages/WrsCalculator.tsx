import { useState, useEffect } from "react";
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
import { adjustedReferenceBackground, calculateMarssimWrs, calculateMultiNuclideWrs } from "@/lib/marssimWrs";
import { SignEvidencePanel, WrsEvidencePanel } from "@/components/MarssimEvidence";
import { MIN_EFFECTIVE_SIGN_SAMPLE_SIZE } from "@/lib/marssimEvidence";

function parseValues(raw: string): number[] {
  return raw.split(/[\s,\n]+/).map(s => s.trim()).filter(s => s !== "").map(Number).filter(n => !isNaN(n));
}

/**
 * One nuclide per line: Nuclide | DCGL_W | reference values | survey values
 *
 * Pipe-delimiting the list fields avoids silently guessing at ProUCL/VSP CSV
 * column conventions. This is an import-ready paste contract, not a vendor API.
 */
function parseMultiNuclideRows(raw: string) {
  return raw.split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [nuclide = "", dcgl = "", reference = "", survey = ""] = line.split("|").map((cell) => cell.trim());
      return { nuclide, dcglW: Number(dcgl), reference: parseValues(reference), survey: parseValues(survey) };
    })
    .filter((row) => row.nuclide || Number.isFinite(row.dcglW) || row.reference.length || row.survey.length);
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

  // WRS state
  const [bgRaw,      setBgRaw]      = useState(params.bg  ?? "0.12 0.18 0.09 0.15 0.21 0.11 0.17 0.14 0.20 0.08 0.16 0.13 0.19 0.10 0.22 0.07 0.14 0.11 0.18 0.13");
  const [svRaw,      setSvRaw]      = useState(params.sv  ?? "0.19 0.27 0.15 0.31 0.24 0.18 0.35 0.22 0.29 0.16 0.33 0.21 0.28 0.17 0.38 0.14 0.25 0.20 0.30 0.23");
  const [wrsDcglRaw, setWrsDcglRaw] = useState(params.dcglw ?? "0.50");
  const [multiNuclideRaw, setMultiNuclideRaw] = useState(
    "C-14 | 5000 | 120 105 95 140 115 108 130 | 4100 3800 4200 3950 4050 3900 4150\nCo-60 | 1000 | 18 22 20 25 19 21 23 | 410 460 430 450 420 440 470",
  );
  const [showWrsDetails, setShowWrsDetails] = useState(false);
  const [showReportMeta, setShowReportMeta] = useState(false);
  const [wrsDcglBridge, setWrsDcglBridge] = useState(() => bridgeDcgl.load());

  // Report metadata
  const [meta, setMeta] = useState({
    facility: "", surveyUnit: "", isotope: "", units: "dpm/100cm²",
    preparedBy: "", reviewedBy: "", reportDate: new Date().toISOString().slice(0, 10),
    reportNo: "", projectNo: "", refArea: "",
  });
  const setMetaField = (k: keyof typeof meta) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setMeta(p => ({ ...p, [k]: e.target.value }));

  // Sign Test state
  const [signMeasRaw,  setSignMeasRaw]  = useState(params.measurements ?? "1820 2340 980 1540 3200 760 1100 4100 2800 1650 890 2100 1380 960 3700 1240 2650 1480 820 1720");
  const [signDcglRaw,  setSignDcglRaw]  = useState(params.dcglw ?? "5000");
  const [showSignDetails, setShowSignDetails] = useState(false);
  const [dcglBridge, setDcglBridge] = useState(() => bridgeDcgl.load());

  // WRS calculation
  const bg     = parseValues(bgRaw);
  const sv     = parseValues(svRaw);
  const wrsDcglW   = Number(wrsDcglRaw);
  const adjustedBg = Number.isFinite(wrsDcglW) && wrsDcglW >= 0 ? adjustedReferenceBackground(bg, wrsDcglW) : [];
  const wrsResult = bg.length >= 3 && sv.length >= 3 && Number.isFinite(wrsDcglW) && wrsDcglW >= 0
    ? calculateMarssimWrs({ reference: bg, survey: sv, dcglW: wrsDcglW })
    : null;
  const bgStats   = stats(bg);
  const adjustedBgStats = stats(adjustedBg);
  const svStats   = stats(sv);

  // WRS DCGL / EMC
  const wrsDcglEmc = wrsDcglW * 3;
  const wrsEmcViolations = wrsDcglW > 0 ? sv.filter(v => v > wrsDcglEmc) : [];
  const wrsDcglViolations = wrsDcglW > 0 ? sv.filter(v => v > wrsDcglW) : [];
  const multiNuclideResults = calculateMultiNuclideWrs(parseMultiNuclideRows(multiNuclideRaw));
  const validMultiNuclideResults = multiNuclideResults.filter((row) => row.result);
  const multiNuclidePass = validMultiNuclideResults.length > 0 &&
    validMultiNuclideResults.length === multiNuclideResults.length &&
    validMultiNuclideResults.every((row) => row.result?.pass);

  // Sign Test calculation
  const signMeas  = parseValues(signMeasRaw);
  const signDcglW = Number(signDcglRaw) || 0;
  const signInputReady = signMeas.length >= 4 && signDcglW > 0;
  const signTiedCount = signMeas.filter((measurement) => measurement === signDcglW).length;
  const signEffectiveN = signMeas.length - signTiedCount;
  const signInsufficient = signInputReady && signEffectiveN < MIN_EFFECTIVE_SIGN_SAMPLE_SIZE;
  const signResult = signInputReady ? signTest(signMeas, signDcglW) : null;

  // Engineering interpretation notes for report
  const dcglClause = wrsDcglW > 0
    ? ` EMC check: ${wrsEmcViolations.length === 0 ? `all ${sv.length} survey readings are below DCGL_EMC (${wrsDcglEmc} — 3× DCGL_W of ${wrsDcglW}).` : `${wrsEmcViolations.length} reading(s) exceed DCGL_EMC (${wrsDcglEmc}): ${wrsEmcViolations.join(", ")} — each requires a separate NCR.`}`
    : " No DCGL_W entered — EMC check not performed.";

  const wrsEngNote = wrsResult ? (
    !wrsResult.pass
      ? `WRS FAIL — W_s (${wrsResult.W_s.toFixed(1)}) exceeds W_critical (${wrsResult.W_critical.toFixed(1)}) at n=${wrsResult.n} background, m=${wrsResult.m} survey readings (α=0.05). The survey unit is statistically elevated above background and cannot be released for unrestricted use per MARSSIM NUREG-1575 Ch.9. Required: (1) identify and remediate elevated sub-areas using individual measurement data; (2) re-survey with same or augmented sample size after remediation; (3) resubmit to WRS test. Document in a Corrective Action Report per NUREG-1757 §3.7. Do not proceed to Final Status Survey submission until this test passes.${dcglClause}`
    : wrsResult.W_s / wrsResult.W_critical > 0.9
      ? `Marginal WRS PASS — W_s (${wrsResult.W_s.toFixed(1)}) ≤ W_critical (${wrsResult.W_critical.toFixed(1)}) but within 10% of the critical value. Statistically acceptable under NUREG-1575, but a marginal result increases the risk that additional measurements could reverse the outcome. Consider augmented sampling to strengthen statistical confidence before finalizing the Final Status Survey. Include the W_s/W_critical ratio in your Survey Unit Summary Report.${dcglClause}`
      : `WRS PASS — W_s (${wrsResult.W_s.toFixed(1)}) ≤ W_critical (${wrsResult.W_critical.toFixed(1)}) at n=${wrsResult.n} background, m=${wrsResult.m} survey readings. Survey unit meets the MARSSIM clearance criterion for Class 1 areas. Document in your Survey Unit Summary Report as the governing statistical test per NUREG-1575 §9.3.3.${dcglClause}`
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
            <tr><td>DCGL<sub>W</sub></td><td>${signDcglW.toLocaleString()} ${meta.units || "dpm/100cm²"}</td></tr>
            <tr><td>DCGL<sub>EMC</sub> (= 3 × DCGL<sub>W</sub>)</td><td>${dcglEmc.toLocaleString()} ${meta.units || "dpm/100cm²"}</td></tr>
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
<title>MARSSIM Sign Test Report${meta.surveyUnit ? " — " + meta.surveyUnit : ""}${meta.reportNo ? " — " + meta.reportNo : ""}</title>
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
      <h1>MARSSIM Final Status Survey — Statistical Test Report</h1>
      <div class="sub">Sign Test · Class 2 / Class 3 Survey Unit Clearance</div>
      <div class="sub" style="color:#93c5fd;font-size:9pt;margin-top:4px">Per NUREG-1575 Rev. 1 (MARSSIM) §9.3.4 · 10 CFR 20.1402 · NUREG-1757 Vol. 2</div>
    </div>
    <div class="header-meta">
      <div class="meta-cell"><span class="meta-label">Report Number</span><span class="meta-value">${meta.reportNo || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Report Date</span><span class="meta-value">${reportDate}</span></div>
      <div class="meta-cell"><span class="meta-label">Facility / Site</span><span class="meta-value">${meta.facility || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Project Number</span><span class="meta-value">${meta.projectNo || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Survey Unit ID</span><span class="meta-value">${meta.surveyUnit || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Survey Class</span><span class="meta-value">${meta.refArea ? "Class 2 / 3 — " + meta.refArea : "Class 2 or Class 3 (no reference area required)"}</span></div>
      <div class="meta-cell"><span class="meta-label">Radionuclide / Isotope</span><span class="meta-value">${meta.isotope || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Measurement Units</span><span class="meta-value">${meta.units || "dpm/100cm²"}</span></div>
      <div class="meta-cell"><span class="meta-label">Prepared By</span><span class="meta-value">${meta.preparedBy || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Reviewed By</span><span class="meta-value">${meta.reviewedBy || "—"}</span></div>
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
        <div class="stats-row"><span>Minimum</span><span>${signStats.min} ${meta.units || ""}</span></div>
        <div class="stats-row"><span>Maximum</span><span>${signStats.max} ${meta.units || ""}</span></div>
        <div class="stats-row"><span>Mean</span><span>${signStats.mean} ${meta.units || ""}</span></div>
        <div class="stats-row"><span>Median</span><span>${signStats.median} ${meta.units || ""}</span></div>` : ""}
      </div>
      <div class="stats-box">
        <h3>DCGL Parameters</h3>
        <div class="stats-row"><span>DCGL<sub>W</sub></span><span>${signDcglW.toLocaleString()} ${meta.units || "dpm/100cm²"}</span></div>
        <div class="stats-row"><span>DCGL<sub>EMC</sub> (3 × DCGL<sub>W</sub>)</span><span>${dcglEmc.toLocaleString()} ${meta.units || "dpm/100cm²"}</span></div>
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
          <th>Value (${meta.units || "dpm/100cm²"})</th>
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
        <div class="sig-name">${meta.preparedBy || "&nbsp;"}</div>
        <div class="sig-date">Signature: ______________________________</div>
        <div class="sig-date">Date: ${reportDate}</div>
      </div>
      <div class="sig-block">
        <div class="sig-label">Reviewed By (Senior HP / Consultant of Record)</div>
        <div class="sig-name">${meta.reviewedBy || "&nbsp;"}</div>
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
    if (!wrsResult) return;

    // Build ranked dataset table
    const combined = [
      ...adjustedBg.map((v, i) => ({ v, type: "R", idx: i + 1 })),
      ...sv.map((v, i) => ({ v, type: "S", idx: i + 1 })),
    ].sort((a, b) => a.v - b.v || (a.type === "R" ? -1 : 1));

    let ri = 0;
    const rankedRows: { v: number; type: string; idx: number; rank: number }[] = [];
    while (ri < combined.length) {
      let rj = ri;
      while (rj < combined.length && combined[rj].v === combined[ri].v) rj++;
      const midRank = (ri + 1 + rj) / 2;
      for (let k = ri; k < rj; k++) rankedRows.push({ ...combined[k], rank: midRank });
      ri = rj;
    }

    const fmt = (n: number) => {
      if (Number.isInteger(n)) return n.toString();
      const s = n.toString();
      return s.length > 8 ? n.toFixed(4) : s;
    };

    const rankTableRows = rankedRows.map((r, i) =>
      `<tr class="${r.type === "S" ? "sv-row" : "bg-row"}">
        <td>${i + 1}</td>
        <td>${fmt(r.v)}</td>
        <td>${r.type === "R" ? "Reference" : "Survey Unit"}</td>
        <td>${r.type === "R" ? `R${r.idx}` : `S${r.idx}`}</td>
        <td>${r.rank % 1 === 0 ? r.rank : r.rank.toFixed(1)}</td>
        <td>${r.type === "S" ? fmt(r.rank) : "—"}</td>
      </tr>`
    ).join("");

    const wSumRows = rankedRows.filter(r => r.type === "S");
    const svRowsHtml = sv.map((v, i) => {
      const excEmc = wrsDcglW > 0 && v > wrsDcglEmc;
      const excDcgl = wrsDcglW > 0 && v > wrsDcglW;
      const flag = excEmc ? "EMC REVIEW" : excDcgl ? "ABOVE DCGL_W" : wrsDcglW > 0 ? "OK" : "—";
      return `<tr><td>S${i + 1}</td><td>${fmt(v)}</td><td class="${excEmc ? "fail" : excDcgl ? "warn" : "pass"}">${flag}</td></tr>`;
    }).join("");

    const now = new Date();
    const reportDate = meta.reportDate || now.toISOString().slice(0, 10);
    const verdict = wrsResult.pass ? "PASS — SURVEY UNIT CLEARS BACKGROUND" : "FAIL — REMEDIATION REQUIRED";
    const verdictColor = wrsResult.pass ? "#16a34a" : "#dc2626";
    const marginPct = ((wrsResult.W_critical - wrsResult.W_s) / wrsResult.W_critical * 100).toFixed(1);

    const emcSection = wrsDcglW > 0 ? `
      <section>
        <h2>4. Elevated Measurement Comparison (EMC)</h2>
        <p>Evaluate individual measurements against the elevated-measurement criterion approved in the site FSS/LTP.
           This display uses 3 × DCGL<sub>W</sub> only as a planning value; it is not a substitute for the site decision rule.</p>
        <table>
          <thead><tr><th>Parameter</th><th>Value</th></tr></thead>
          <tbody>
            <tr><td>DCGL<sub>W</sub></td><td>${wrsDcglW.toLocaleString()} ${meta.units || "dpm/100cm²"}</td></tr>
            <tr><td>DCGL<sub>EMC</sub> (= 3 × DCGL<sub>W</sub>)</td><td>${wrsDcglEmc.toLocaleString()} ${meta.units || "dpm/100cm²"}</td></tr>
            <tr><td>Measurements > planning value</td><td class="${wrsEmcViolations.length > 0 ? "fail" : "pass"}">${wrsEmcViolations.length} of ${sv.length}${wrsEmcViolations.length > 0 ? " — review site procedure" : " — none at planning value"}</td></tr>
            <tr><td>Measurements > DCGL<sub>W</sub> (note only)</td><td class="${wrsDcglViolations.length > 0 ? "warn" : "pass"}">${wrsDcglViolations.length} of ${sv.length}</td></tr>
          </tbody>
        </table>
        ${wrsEmcViolations.length > 0 ? `
        <h3>EMC Exceedances Requiring NCR</h3>
        <table>
          <thead><tr><th>#</th><th>Measurement</th><th>DCGL_EMC</th><th>Action</th></tr></thead>
          <tbody>${wrsEmcViolations.map((v, i) =>
            `<tr><td>${i+1}</td><td class="fail">${fmt(v)}</td><td>${wrsDcglEmc.toLocaleString()}</td><td>Issue NCR — Investigate elevated area</td></tr>`
          ).join("")}</tbody>
        </table>` : `<p class="pass-note">No EMC exceedances detected. All survey measurements are below DCGL<sub>EMC</sub>.</p>`}

        <h3>Individual Survey Measurement Comparison</h3>
        <table>
          <thead><tr><th>ID</th><th>Value (${meta.units || "dpm/100cm²"})</th><th>DCGL Status</th></tr></thead>
          <tbody>${svRowsHtml}</tbody>
        </table>
      </section>` : `
      <section>
        <h2>4. Elevated Measurement Comparison (EMC)</h2>
        <p><em>DCGL<sub>W</sub> not entered — EMC check not performed. Enter DCGL<sub>W</sub> to enable individual measurement comparison per NUREG-1575 §8.5.</em></p>
      </section>`;

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>MARSSIM WRS Test Report${meta.surveyUnit ? " — " + meta.surveyUnit : ""}${meta.reportNo ? " — " + meta.reportNo : ""}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "Times New Roman", Times, serif; font-size: 11pt; color: #111; background: #fff; padding: 0; }
  .page { max-width: 8.5in; margin: 0 auto; padding: 0.75in 0.85in 1in; }
  h1 { font-size: 14pt; font-weight: bold; text-align: center; margin-bottom: 4px; }
  h2 { font-size: 11pt; font-weight: bold; margin: 22px 0 8px; border-bottom: 1.5px solid #222; padding-bottom: 3px; text-transform: uppercase; letter-spacing: 0.04em; }
  h3 { font-size: 10.5pt; font-weight: bold; margin: 14px 0 6px; }
  p { margin: 6px 0; line-height: 1.55; }
  .subtitle { text-align: center; font-size: 10pt; color: #333; margin-bottom: 2px; }
  .doc-id { text-align: center; font-size: 9.5pt; color: #555; font-style: italic; margin-bottom: 16px; }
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
  .sv-row td { background: #eff6ff !important; }
  .bg-row td { background: #f0fdf4 !important; }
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
  .pass-note { color: #16a34a; padding: 8px 12px; border: 1px solid #bbf7d0; background: #f0fdf4; border-radius: 3px; margin: 8px 0; font-size: 9.5pt; }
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
      <h1>MARSSIM Final Status Survey — Statistical Test Report</h1>
      <div class="subtitle">Wilcoxon Rank Sum (WRS) Test · Class 1 Survey Unit Clearance</div>
      <div class="subtitle" style="color:#aaa;font-size:9pt;margin-top:4px">NUREG-1575 Rev. 1 (published MARSSIM) · 10 CFR 20.1402 · NUREG-1757 Vol. 2 Rev. 2</div>
    </div>
    <div class="header-meta">
      <div class="meta-cell"><span class="meta-label">Report Number</span><span class="meta-value">${meta.reportNo || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Report Date</span><span class="meta-value">${reportDate}</span></div>
      <div class="meta-cell"><span class="meta-label">Facility / Site</span><span class="meta-value">${meta.facility || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Project Number</span><span class="meta-value">${meta.projectNo || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Survey Unit ID</span><span class="meta-value">${meta.surveyUnit || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Reference Area ID</span><span class="meta-value">${meta.refArea || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Radionuclide / Isotope</span><span class="meta-value">${meta.isotope || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Measurement Units</span><span class="meta-value">${meta.units || "dpm/100cm²"}</span></div>
      <div class="meta-cell"><span class="meta-label">Prepared By</span><span class="meta-value">${meta.preparedBy || "—"}</span></div>
      <div class="meta-cell"><span class="meta-label">Reviewed By</span><span class="meta-value">${meta.reviewedBy || "—"}</span></div>
    </div>
  </div>

  <div class="caveat">
    <strong>Notice:</strong> This report was generated by the Kojie / Guardian Posse MARSSIM WRS Calculator. 
     Each raw reference-background result is adjusted as R_adj = R_raw + DCGL_W before ranking. Calculations use the Wilcoxon Rank Sum statistic with tied-rank correction and a normal
    approximation for the test statistic. Results are intended to support — not replace — a licensed health physicist's 
    review. Final determinations must be made by the Consultant of Record and are subject to regulatory authority approval.
  </div>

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
    <h2>2. Input Data Summary</h2>
    <div class="stats-grid">
      <div class="stats-box">
        <h3>Raw Reference (Background) Area — n = ${wrsResult.n}</h3>
        ${bgStats ? `
        <div class="stats-row"><span>Minimum</span><span>${bgStats.min} ${meta.units || ""}</span></div>
        <div class="stats-row"><span>Maximum</span><span>${bgStats.max} ${meta.units || ""}</span></div>
        <div class="stats-row"><span>Mean</span><span>${bgStats.mean} ${meta.units || ""}</span></div>
        <div class="stats-row"><span>Median</span><span>${bgStats.median} ${meta.units || ""}</span></div>
        <div class="stats-row"><span>Sample count (n)</span><span>${bgStats.n}</span></div>` : ""}
      </div>
      <div class="stats-box">
        <h3>Survey Unit — m = ${wrsResult.m}</h3>
        ${svStats ? `
        <div class="stats-row"><span>Minimum</span><span>${svStats.min} ${meta.units || ""}</span></div>
        <div class="stats-row"><span>Maximum</span><span>${svStats.max} ${meta.units || ""}</span></div>
        <div class="stats-row"><span>Mean</span><span>${svStats.mean} ${meta.units || ""}</span></div>
        <div class="stats-row"><span>Median</span><span>${svStats.median} ${meta.units || ""}</span></div>
        <div class="stats-row"><span>Sample count (m)</span><span>${svStats.n}</span></div>` : ""}
      </div>
    </div>

    <h3>Reference Area Raw Data</h3>
    <p style="font-family:monospace;font-size:9pt;background:#f8fafc;padding:8px 12px;border:1px solid #e2e8f0;border-radius:3px;word-break:break-all">${bg.map((v, i) => `R${i+1}: ${fmt(v)}`).join("  |  ")}</p>
    <h3>Adjusted Reference Background Used for Ranks (R<sub>adj</sub> = R<sub>raw</sub> + DCGL<sub>W</sub> = +${fmt(wrsDcglW)})</h3>
    <p style="font-family:monospace;font-size:9pt;background:#f0fdf4;padding:8px 12px;border:1px solid #bbf7d0;border-radius:3px;word-break:break-all">${adjustedBg.map((v, i) => `R_adj${i+1}: ${fmt(v)}`).join("  |  ")}</p>

    <h3>Survey Unit Raw Data</h3>
    <p style="font-family:monospace;font-size:9pt;background:#eff6ff;padding:8px 12px;border:1px solid #bfdbfe;border-radius:3px;word-break:break-all">${sv.map((v, i) => `S${i+1}: ${fmt(v)}`).join("  |  ")}</p>
  </section>

  <section>
    <h2>3. WRS Test Calculation</h2>
    <p>All N = ${wrsResult.N} measurements are combined and ranked from lowest to highest after applying DCGL<sub>W</sub> to every reference result. Tied values receive midranks.
       W<sub>s</sub> is the sum of ranks assigned to survey unit measurements. The variance uses the tied-rank correction formula 
       per NUREG-1575 Appendix I.</p>

    <h3>Combined Ranked Dataset</h3>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Value (${meta.units || "dpm/100cm²"})</th>
          <th>Source</th>
          <th>ID</th>
          <th>Rank</th>
          <th>Survey Rank (W<sub>s</sub>)</th>
        </tr>
      </thead>
      <tbody>${rankTableRows}</tbody>
    </table>
    <p style="font-size:8.5pt;color:#475569">
      <span style="display:inline-block;width:12px;height:12px;background:#eff6ff;border:1px solid #bfdbfe;vertical-align:middle;margin-right:4px"></span>Survey Unit (S) &nbsp;&nbsp;
       <span style="display:inline-block;width:12px;height:12px;background:#f0fdf4;border:1px solid #bbf7d0;vertical-align:middle;margin-right:4px"></span>Adjusted Reference Area (R<sub>adj</sub>)
    </p>

    <h3>Test Statistics</h3>
    <table>
      <thead><tr><th>Parameter</th><th>Symbol</th><th>Value</th><th>Notes</th></tr></thead>
      <tbody>
        <tr><td>Combined sample size</td><td>N = n + m</td><td>${wrsResult.N}</td><td>n = ${wrsResult.n} reference, m = ${wrsResult.m} survey</td></tr>
        <tr><td>WRS test statistic</td><td>W<sub>s</sub></td><td>${wrsResult.W_s.toFixed(3)}</td><td>Sum of ranks for survey unit measurements</td></tr>
        <tr><td>Expected value under H₀</td><td>μ(W<sub>s</sub>)</td><td>${wrsResult.mu_W.toFixed(3)}</td><td>m(N+1)/2</td></tr>
        <tr><td>Standard deviation (tie-corrected)</td><td>σ(W<sub>s</sub>)</td><td>${wrsResult.sigma_W.toFixed(3)}</td><td>NUREG-1575 Appendix I formula</td></tr>
        <tr><td>Z-score (standardized statistic)</td><td>Z</td><td>${wrsResult.Z.toFixed(4)}</td><td>(W<sub>s</sub> − μ) / σ</td></tr>
        <tr><td>Critical Z (α = 0.05, one-sided)</td><td>Z<sub>α</sub></td><td>1.6449</td><td>Upper-tail critical value</td></tr>
        <tr><td>Critical W value</td><td>W<sub>critical</sub></td><td>${wrsResult.W_critical.toFixed(3)}</td><td>μ + Z<sub>α</sub> × σ</td></tr>
        <tr><td>p-value (one-sided)</td><td>p</td><td>${wrsResult.pValue.toFixed(4)}</td><td>P(W ≥ W<sub>s</sub> | H₀) via normal approx.</td></tr>
        <tr><td>Margin to critical value</td><td>—</td><td>${(wrsResult.W_critical - wrsResult.W_s).toFixed(3)} (${marginPct}%)</td><td>${Number(marginPct) < 10 ? "Marginal — consider augmented sampling" : "Adequate margin"}</td></tr>
      </tbody>
    </table>

    <div class="verdict-box">
      <div class="verdict-label">WRS Test Verdict</div>
      <div class="verdict-text">${verdict}</div>
      <div class="verdict-sub">
        W<sub>s</sub> = ${wrsResult.W_s.toFixed(2)} ${wrsResult.pass ? "≤" : ">"} W<sub>critical</sub> = ${wrsResult.W_critical.toFixed(2)} &nbsp;|&nbsp; 
        Z = ${wrsResult.Z.toFixed(3)} &nbsp;|&nbsp; p = ${wrsResult.pValue.toFixed(4)} &nbsp;|&nbsp; α = 0.05
        ${wrsResult.n < 7 || wrsResult.m < 7 ? "<br><strong>Notice: MARSSIM Table 5.3 requires n ≥ 7 for Class 1. Current dataset may have insufficient statistical power.</strong>" : ""}
      </div>
    </div>
  </section>

  ${emcSection}

  <section>
    <h2>5. Engineering Interpretation</h2>
    <p>${wrsResult.pass
      ? wrsResult.W_s / wrsResult.W_critical > 0.9
        ? `The adjusted-reference WRS passes at α = 0.05 with a marginal margin of ${marginPct}%. Verify the approved DCGL, reference-area representativeness, DQO/sample-size basis, scan coverage, and elevated-measurement procedure before using this result in an FSS package.`
        : `The adjusted-reference WRS passes at α = 0.05. W_s (${wrsResult.W_s.toFixed(2)}) is ${marginPct}% below the critical value. Preserve the raw reference values, DCGL adjustment, ranked data, and approved site decision basis with the FSS package; the result does not independently establish release.`
      : `The adjusted-reference WRS does not pass at α = 0.05. W_s (${wrsResult.W_s.toFixed(2)}) exceeds W_critical (${wrsResult.W_critical.toFixed(2)}). Validate data mapping and the approved DCGL, then evaluate the result under the site FSS/LTP and corrective-action procedure.`
    }</p>
  </section>

  <section>
    <h2>6. Regulatory Basis</h2>
    <p class="reg-cite">• NUREG-1575, Rev. 1 — Multi-Agency Radiation Survey and Site Investigation Manual (MARSSIM), Chapter 9: Statistical Testing</p>
    <p class="reg-cite">• NUREG-1757, Vol. 2, Rev. 2 (July 2022) — current consolidated decommissioning guidance</p>
    <p class="reg-cite">• 10 CFR 20.1402 — Radiological criteria for unrestricted use</p>
    <p class="reg-cite">• 10 CFR 20.1403 — Criteria for license termination under restricted conditions</p>
    <p class="reg-cite">• NUREG-1700, Rev. 2 — Standard Review Plan for Evaluating Nuclear Power Reactor License Termination Plans</p>
    <p class="reg-cite">• ANSI/HPS N13.59 — Criteria for Performing Multiple Radionuclide Bioassay</p>
  </section>

  <section>
    <h2>7. Attestation and Signatures</h2>
    <p>The undersigned attest that the data, calculations, and conclusions presented in this report are accurate to the best of their knowledge 
    and have been prepared in accordance with the applicable regulatory requirements cited above.</p>
    <div class="sig-grid">
      <div class="sig-block">
        <div class="sig-label">Prepared By (Health Physicist / RSO)</div>
        <div class="sig-name">${meta.preparedBy || "&nbsp;"}</div>
        <div class="sig-date">Signature: ______________________________</div>
        <div class="sig-date">Date: ${reportDate}</div>
      </div>
      <div class="sig-block">
        <div class="sig-label">Reviewed By (Senior HP / Consultant of Record)</div>
        <div class="sig-name">${meta.reviewedBy || "&nbsp;"}</div>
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
        description="Free MARSSIM statistical test calculators: Wilcoxon Rank Sum (WRS) test for Class 1 survey units and Sign Test for Class 2 & 3 areas. Instant pass/fail per NUREG-1575 Rev.1 with proper tie correction. No account required."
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
            "description": "Free Wilcoxon Rank Sum (WRS) and Sign Test calculator for MARSSIM Final Status Survey clearance. Class 1 (WRS) and Class 2/3 (Sign Test) per NUREG-1575 Rev.1, with tie correction.",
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

        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <BarChart2 className="w-3.5 h-3.5" />
            Precision Tool · Free Access · Pro: Print &amp; Export
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">MARSSIM Statistical Test Calculators</h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl">
            Run the <strong className="text-foreground">Wilcoxon Rank Sum (WRS) test</strong> for Class 1 survey units, or the <strong className="text-foreground">Sign Test</strong> for Class 2 and Class 3 areas — per NUREG-1575 (MARSSIM, Rev. 1) requirements.
          </p>
        </div>

        <RegGuideCallout
          blogSlug="marssim-wilcoxon-rank-sum-test"
          title="MARSSIM Wilcoxon Rank-Sum Test: Class 1 Survey Unit Clearance Under NUREG-1575"
          citation="NUREG-1575 §9.3.3"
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
        {activeTest === "wrs" && (
          <div className="space-y-6">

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

            {/* DCGL cross-calc bridge banner */}
            {wrsDcglBridge && (
              <CrossCalcBanner
                tool="DCGL Calculator"
                detail={`${wrsDcglBridge.isotope} · DCGL_W = ${wrsDcglBridge.dcglW.toLocaleString()} ${wrsDcglBridge.unit}`}
                storageKey="kojie_xc_wrs_dcgl"
                onLoad={() => { setWrsDcglRaw(String(wrsDcglBridge.dcglW)); setWrsDcglBridge(null); }}
              />
            )}

            <div className="grid md:grid-cols-2 gap-6">
              {/* Inputs */}
              <div className="space-y-5">

                {/* DCGL_W input */}
                <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-orange-500/20 text-orange-400 text-xs flex items-center justify-center font-mono">D</span>
                    DCGL_W <span className="text-muted-foreground font-normal">(required — added to every reference-background result)</span>
                  </h2>
                  <input
                    type="number"
                    value={wrsDcglRaw}
                    onChange={e => setWrsDcglRaw(e.target.value)}
                    placeholder="e.g. 5000 — approved site-specific DCGL_W"
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground font-mono"
                  />
                  {wrsDcglW > 0 && (
                    <div className="space-y-1 pt-1 text-[13px] font-mono">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">DCGL_W</span>
                        <span className="text-orange-400">{wrsDcglW.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">DCGL_EMC (= 3 × DCGL_W)</span>
                        <span className="text-red-400">{wrsDcglEmc.toLocaleString()}</span>
                      </div>
                      {wrsDcglViolations.length > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Survey readings &gt; DCGL_W</span>
                          <span className="text-orange-400 font-bold">{wrsDcglViolations.length} of {sv.length}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-muted text-muted-foreground text-xs flex items-center justify-center font-mono">R</span>
                      Reference (Background) Measurements — Raw
                    </h2>
                    {bgStats && <span className="text-xs font-mono text-muted-foreground">n = {bgStats.n}</span>}
                  </div>
                  <textarea
                    value={bgRaw}
                    onChange={e => setBgRaw(e.target.value)}
                    placeholder="Paste any number of values — space, comma, or newline separated&#10;e.g.: 0.12 0.18 0.09 0.15 ..."
                    rows={5}
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground font-mono resize-none placeholder:text-muted-foreground/50"
                  />
                  {bgStats && (
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        { label: "Min", value: bgStats.min },
                        { label: "Mean", value: bgStats.mean },
                        { label: "Median", value: bgStats.median },
                        { label: "Max", value: bgStats.max },
                      ].map(s => (
                        <div key={s.label} className="text-center p-2 bg-background/40 rounded-lg">
                          <p className="text-[13px] text-muted-foreground">{s.label}</p>
                          <p className="text-sm font-mono text-foreground">{s.value}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {wrsDcglW >= 0 && adjustedBgStats && (
                    <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 space-y-2">
                      <p className="text-xs font-bold text-primary">Adjusted Reference Background used for WRS ranks</p>
                      <p className="text-[13px] text-muted-foreground leading-relaxed">
                        Each raw reference result is adjusted at the end: <span className="font-mono text-foreground">R<sub>adj</sub> = R<sub>raw</sub> + DCGL_W</span>.
                        This calculator ranks the adjusted values against the unadjusted survey-unit values.
                      </p>
                      <p className="text-xs font-mono text-foreground break-all">
                        {adjustedBg.slice(0, 12).map((value) => value.toLocaleString()).join(", ")}
                        {adjustedBg.length > 12 ? ` … (${adjustedBg.length} total)` : ""}
                      </p>
                      <div className="grid grid-cols-4 gap-2">
                        {[
                          { label: "Min", value: adjustedBgStats.min },
                          { label: "Mean", value: adjustedBgStats.mean },
                          { label: "Median", value: adjustedBgStats.median },
                          { label: "Max", value: adjustedBgStats.max },
                        ].map(s => (
                          <div key={s.label} className="text-center p-2 bg-background/40 rounded-lg">
                            <p className="text-[13px] text-muted-foreground">{s.label}</p>
                            <p className="text-sm font-mono text-foreground">{s.value}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-mono">S</span>
                      Survey Unit Measurements
                    </h2>
                    {svStats && <span className="text-xs font-mono text-muted-foreground">m = {svStats.n}</span>}
                  </div>
                  <textarea
                    value={svRaw}
                    onChange={e => setSvRaw(e.target.value)}
                    placeholder="Paste any number of values — space, comma, or newline separated&#10;e.g.: 0.19 0.27 0.15 0.31 ..."
                    rows={5}
                    className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground font-mono resize-none placeholder:text-muted-foreground/50"
                  />
                  {svStats && (
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        { label: "Min", value: svStats.min },
                        { label: "Mean", value: svStats.mean },
                        { label: "Median", value: svStats.median },
                        { label: "Max", value: svStats.max },
                      ].map(s => (
                        <div key={s.label} className="text-center p-2 bg-background/40 rounded-lg">
                          <p className="text-[13px] text-muted-foreground">{s.label}</p>
                          <p className="text-sm font-mono text-foreground">{s.value}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* WRS Result */}
              <div className="space-y-4">
                {(bg.length > 0 && bg.length < 3) || (sv.length > 0 && sv.length < 3) ? (
                  <div className="flex items-start gap-2 p-3 rounded-xl bg-orange-500/5 border border-orange-500/20 text-xs text-orange-400">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>MARSSIM requires a minimum of 3 measurements in each group. Class 1 survey units typically require n ≥ 7 measurements per MARSSIM Table 5.3.</span>
                  </div>
                ) : null}

                <div className={`rounded-2xl p-6 border ${
                  !wrsResult ? "bg-card border-border" :
                  wrsResult.pass ? "bg-primary/5 border-primary/30" : "bg-red-500/5 border-red-500/20"
                }`}>
                  {!wrsResult ? (
                    <div className="text-center text-muted-foreground py-6">
                      <BarChart2 className="w-10 h-10 mx-auto mb-3 opacity-30" />
                      <p className="text-sm">Enter at least 3 background and 3 survey measurements to run the WRS test</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-center gap-3">
                        {wrsResult.pass
                          ? <CheckCircle2 className="w-10 h-10 text-primary shrink-0" />
                          : <AlertTriangle className="w-10 h-10 text-red-400 shrink-0" />}
                        <div>
                          <p className={`text-3xl font-display font-bold ${wrsResult.pass ? "text-primary" : "text-red-400"}`}>
                            {wrsResult.pass ? "PASS" : "FAIL"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {wrsResult.pass
                              ? "Survey unit is not elevated relative to adjusted reference background (α = 0.05)"
                              : "Survey unit is elevated relative to adjusted reference background — investigate under the approved FSS procedure"}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-2.5 pt-3 border-t border-border/40">
                        {[
                          { label: "n (Background)", value: `${wrsResult.n} measurements` },
                          { label: "m (Survey Unit)", value: `${wrsResult.m} measurements` },
                          { label: "N (Combined)", value: wrsResult.N },
                          { label: "W_s (Test Statistic)", value: wrsResult.W_s.toFixed(2) },
                          { label: "W_critical (α = 0.05)", value: wrsResult.W_critical.toFixed(2), color: "text-secondary" },
                          { label: "Z-score", value: wrsResult.Z.toFixed(3) },
                          { label: "p-value (one-sided)", value: wrsResult.pValue.toFixed(4), color: wrsResult.pass ? "text-primary" : "text-red-400" },
                          { label: "Decision", value: wrsResult.pass ? `W_s ≤ W_crit → CLEAR` : `W_s > W_crit → FAIL`, color: wrsResult.pass ? "text-primary" : "text-red-400" },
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

                {wrsResult && (
                  <SaveToProject
                    tool="wrs-calculator"
                    toolLabel="WRS Test Calculator"
                    inputs={{ rawReferenceBackground: bgRaw.trim(), adjustedReferenceBackground: adjustedBg, survey: svRaw.trim(), dcglW: wrsDcglW }}
                    outputs={{ pass: wrsResult.pass, Ws: wrsResult.W_s, Wcrit: wrsResult.W_critical, pValue: wrsResult.pValue, n: wrsResult.n, m: wrsResult.m, ...(wrsEngNote ? { engineeringNote: wrsEngNote } : {}) }}
                    resultSummary={`WRS ${wrsResult.pass ? "PASS" : "FAIL"} — p=${wrsResult.pValue.toFixed(4)}`}
                  />
                )}

                {wrsResult && (
                  <WrsEvidencePanel
                    result={wrsResult}
                    rawReference={bgRaw}
                    rawSurvey={svRaw}
                  />
                )}

                {/* ── WRS Professional Action Chain ──────────────────────────── */}
                {wrsResult && (() => {
                  // Classify the result quality — not just pass/fail but HOW the test passed
                  const margin = wrsResult.W_critical - wrsResult.W_s;
                  const marginPct = (margin / wrsResult.W_critical) * 100;
                  const lowN = wrsResult.n < 7 || wrsResult.m < 7;
                  const conventionalFail = !wrsResult.pass;
                  const marginalPass = wrsResult.pass && marginPct < 10;

                  const summary = conventionalFail
                    ? {
                        title: "Survey Unit Does Not Clear — Remediation + Re-Survey Required",
                        color: "text-red-400 border-red-500/20 bg-red-500/5",
                        body: `W_s (${wrsResult.W_s.toFixed(1)}) exceeds W_critical (${wrsResult.W_critical.toFixed(1)}), meaning the survey unit's measurements are statistically elevated above background at α = 0.05. This is the governing MARSSIM clearance criterion under NUREG-1575 Chapter 9 — the area cannot be released for unrestricted use in its current state. Required actions: (1) Identify and remediate elevated areas using the individual measurement data to target hot zones; (2) Re-survey after remediation with the same or augmented sample size; (3) Resubmit to the WRS test. Document all remediation actions in your Corrective Action Report per NUREG-1757 §3.7.`,
                      }
                    : marginalPass
                    ? {
                        title: "Marginal PASS — Verify EMC and Review Sample Size Before Finalizing",
                        color: "text-yellow-400 border-yellow-500/20 bg-yellow-500/5",
                        body: `The test passes at α = 0.05, but W_s is within ${marginPct.toFixed(1)}% of the critical value — a narrow margin. Before closing this survey unit: (1) Verify that no individual measurement exceeds the DCGL_EMC (= 3 × DCGL_W) — an EMC exceedance triggers a separate NCR independent of this result; (2) Confirm your sample size meets the MARSSIM DQO minimum for your background ratio; (3) Cross-check that the background reference area is from a truly unaffected portion of the facility and is representative of the survey unit's surface materials. A marginal pass should prompt additional documentation of surveyor rationale in the Survey Unit Summary Report.`,
                      }
                    : {
                        title: "PASS — Survey Unit Statistically Clears Background",
                        color: "text-primary border-primary/20 bg-primary/5",
                        body: `W_s (${wrsResult.W_s.toFixed(1)}) is comfortably below W_critical (${wrsResult.W_critical.toFixed(1)}) — the survey unit's activity distribution is statistically indistinguishable from background at α = 0.05. This is the primary statistical evidence needed for FSS Final Status Report sign-off under NUREG-1575. Next steps: (1) Check all individual measurements against DCGL_EMC (= 3 × DCGL_W) — if any single result exceeds this, an NCR is required regardless of this test result; (2) Confirm scan coverage met the SMDC (Scanning Minimum Detectable Concentration) for this isotope and survey class; (3) Include this WRS result, the W_s and W_critical values, and your background reference area ID in the Survey Unit Summary Report submitted to your Consultant of record.`,
                      };

                  return (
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
                  );
                })()}

                {/* EMC check panel — only shown when DCGL_W is entered */}
                {wrsDcglW > 0 && sv.length > 0 && (
                  <div className={`p-5 border rounded-xl space-y-3 ${
                    wrsEmcViolations.length > 0
                      ? "border-red-500/30 bg-red-500/5"
                      : "border-primary/20 bg-primary/5"
                  }`}>
                    <p className={`text-xs font-bold flex items-center gap-2 ${wrsEmcViolations.length > 0 ? "text-red-400" : "text-primary"}`}>
                      <AlertTriangle className="w-4 h-4" />
                      Elevated Measurement Comparison (EMC) — NUREG-1575 §8.5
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

                {/* Generate Report button */}
                {wrsResult && (
                  <button
                    onClick={generateWrsReport}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-primary text-black font-bold text-sm hover:bg-primary/90 transition-colors shadow-[0_0_16px_rgba(0,255,200,0.18)]"
                  >
                    <FileText className="w-4 h-4" />
                    Generate Professional Report
                    <span className="text-xs font-normal opacity-70 ml-1">(opens print-ready PDF)</span>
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

            <section className="rounded-2xl border border-primary/25 bg-primary/[0.03] p-6 space-y-4">
              <div className="space-y-1">
                <p className="text-xs font-mono uppercase tracking-widest text-primary">Rad engineer workspace</p>
                <h2 className="text-lg font-bold text-foreground">Multi-nuclide adjusted-reference WRS</h2>
                <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
                  Run the same adjusted-reference-background WRS independently for every radionuclide. This avoids
                  pooling rank distributions with different DCGLs or measurement behavior. Paste a mapped ProUCL/VSP
                  export using the explicit format below; the mapping remains visible for reviewer verification.
                </p>
              </div>
              <div className="rounded-lg border border-border bg-background/60 p-3 text-xs font-mono text-muted-foreground">
                <span className="text-foreground">Nuclide | DCGL_W | reference values | survey values</span>
                <br />One nuclide per line; list values may be space- or comma-separated.
              </div>
              <textarea
                value={multiNuclideRaw}
                onChange={(event) => setMultiNuclideRaw(event.target.value)}
                rows={5}
                aria-label="Multi-nuclide WRS mapped data"
                className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground font-mono resize-y placeholder:text-muted-foreground/50"
              />
              {multiNuclideResults.length === 0 ? (
                <p className="text-sm text-muted-foreground">Add at least one mapped radionuclide line to evaluate it.</p>
              ) : (
                <>
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2.5">Nuclide</th>
                          <th className="px-3 py-2.5">DCGL_W</th>
                          <th className="px-3 py-2.5">n / m</th>
                          <th className="px-3 py-2.5">W_s / W_crit</th>
                          <th className="px-3 py-2.5">Decision</th>
                        </tr>
                      </thead>
                      <tbody>
                        {multiNuclideResults.map((row, index) => (
                          <tr key={`${row.nuclide}-${index}`} className="border-t border-border/60">
                            <td className="px-3 py-2.5 font-mono text-foreground">{row.nuclide || "Unnamed"}</td>
                            <td className="px-3 py-2.5 font-mono text-muted-foreground">{Number.isFinite(row.dcglW) ? row.dcglW.toLocaleString() : "—"}</td>
                            <td className="px-3 py-2.5 font-mono text-muted-foreground">{row.result ? `${row.result.n} / ${row.result.m}` : "—"}</td>
                            <td className="px-3 py-2.5 font-mono text-muted-foreground">{row.result ? `${row.result.W_s.toFixed(2)} / ${row.result.W_critical.toFixed(2)}` : "—"}</td>
                            <td className={`px-3 py-2.5 text-xs font-bold ${row.result?.pass ? "text-primary" : row.result ? "text-red-400" : "text-orange-400"}`}>
                              {row.result ? (row.result.pass ? "PASS" : "FAIL") : row.error}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className={`rounded-xl border p-4 text-sm ${
                    multiNuclidePass ? "border-primary/25 bg-primary/5 text-primary" : "border-orange-500/25 bg-orange-500/5 text-orange-300"
                  }`}>
                    <strong>Multi-nuclide WRS status: {multiNuclidePass ? "all valid radionuclide WRS runs pass" : "review required"}</strong>
                    <p className="mt-1 text-muted-foreground leading-relaxed">
                      {multiNuclidePass
                        ? "Each radionuclide passed its own adjusted-reference WRS. This is not a mixed-nuclide sum-of-fractions or release determination; apply the approved site mixture model and FSS/LTP decision rules before clearance."
                        : "Every radionuclide requires a valid dataset and an individual acceptable WRS result. Correct mapping or investigate the identified nuclide before using this workspace in an FSS package."}
                    </p>
                  </div>
                </>
              )}
            </section>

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
            inputs={{ testType: activeTest, backgroundMeasurements: bgRaw.trim().split(/\s+/).length, surveyUnitMeasurements: svRaw.trim().split(/\s+/).length, dcglW: dcglBridge?.dcglW }}
            outputs={activeTest === "wrs" && wrsResult ? {
              Ws_statistic: wrsResult.W_s, Wcritical: wrsResult.W_critical, Z_score: wrsResult.Z, pValue: wrsResult.pValue, n_background: wrsResult.m, n_surveyUnit: wrsResult.n, pass: wrsResult.pass,
            } : signResult ? {
              sMinus_belowDcgl: signResult.sMinus, sPlus_aboveDcgl: signResult.sPlus, Z_score: signResult.Z, pValue: signResult.pValue, n_measurements: signResult.n, pass: signResult.pass,
            } : {}}
          />
        )}

        <FailCTA
          show={(activeTest === "wrs" && wrsResult !== null && !wrsResult.pass) || (activeTest === "sign" && signResult !== null && !signResult.pass)}
          context="This survey unit fails MARSSIM statistical clearance. A remediation plan and re-survey are required before NRC licence termination."
        />
        <CalcLeadCapture hasResult={wrsResult !== null || signResult !== null} source="wrs" />
      </div>
    </div>
  );
}
