import { useState, useEffect } from "react";
import { Calculator, CheckCircle2, AlertTriangle, Info, BookOpen, FileText, ChevronRight } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import RegGuideCallout from "@/components/RegGuideCallout";
import { PLATFORM_URL } from "@/lib/platform";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { trackCalcUse } from "@/lib/calcTrack";
import { bridgeDcgl, bridgeSampleSize, bridgeScanMdc } from "@/lib/calcDataBridge";
import CrossCalcBanner from "@/components/CrossCalcBanner";
import GuardianContextBanner from "@/components/GuardianContextBanner";

// Standard normal quantile (inverse CDF) — rational approximation
function normInvCDF(p: number): number {
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.383577518672690e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];
  const p_low = 0.02425;
  const p_high = 1 - p_low;
  let q: number;
  if (p < p_low) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= p_high) {
    q = p - 0.5;
    const r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
}

// Compute N_min per MARSSIM NUREG-1575 Appendix B
// N ≥ ((z_α + z_β)² × (1 + σ_r²)) / (Δ/σ_B)²
function computeNmin(alpha: number, beta: number, dcglW: number, sigmaB: number, sigmaR: number) {
  const z_alpha = normInvCDF(1 - alpha);
  const z_beta  = normInvCDF(1 - beta);
  const delta_over_sigma = dcglW / sigmaB;
  const nmin = Math.ceil(((z_alpha + z_beta) ** 2 * (1 + sigmaR ** 2)) / delta_over_sigma ** 2);
  return { nmin, z_alpha, z_beta, delta_over_sigma };
}

const BETA_PRESETS = [
  { label: "β = 0.05 (95% power)", value: 0.05 },
  { label: "β = 0.10 (90% power — MARSSIM default)", value: 0.10 },
  { label: "β = 0.20 (80% power)", value: 0.20 },
];

const ISOTOPE_PRESETS = [
  { label: "C-14 @ KUMC — DCGL_W = 5,000 dpm/100cm²", dcgl: 5000, sigma: 350 },
  { label: "H-3 @ KUMC — DCGL_W = 15,000 dpm/100cm²", dcgl: 15000, sigma: 800 },
  { label: "Custom", dcgl: 0, sigma: 0 },
];

const TABLE_A4: Record<number, number> = {
  7: 7, 8: 8, 9: 8, 10: 9, 11: 9, 12: 10, 13: 10, 14: 11, 15: 12,
  16: 12, 17: 13, 18: 13, 19: 14, 20: 15, 21: 15, 22: 15, 23: 16,
  24: 16, 25: 17, 26: 17, 27: 18, 28: 18, 29: 19, 30: 20,
};

function criticalValueApprox(n: number, alpha = 0.05): number {
  if (n <= 6) return n;
  if (TABLE_A4[n]) return TABLE_A4[n];
  return Math.ceil(0.5 * n + normInvCDF(1 - alpha) * Math.sqrt(n * 0.25));
}

interface Result {
  nmin: number;
  z_alpha: number;
  z_beta: number;
  delta_over_sigma: number;
  kc: number;
}

export default function SampleSizeCalculator() {
  const [dcglW, setDcglW]     = useState("5000");
  const [sigmaB, setSigmaB]   = useState("350");
  const [sigmaR, setSigmaR]   = useState("1.0");
  const [beta, setBeta]       = useState(0.10);
  const [alpha]               = useState(0.05);
  const [result, setResult]   = useState<Result | null>(null);
  const [error, setError]     = useState("");
  const [dcglBridge, setDcglBridge] = useState(() => bridgeDcgl.load());
  const [scanMdcBridge] = useState(() => bridgeScanMdc.load());
  const [showMeta, setShowMeta] = useState(false);
  const [meta, setMeta] = useState({
    organization: "", reportTitle: "",
    facility: "", surveyUnit: "", isotope: "", units: "dpm/100cm²",
    preparedBy: "", reviewedBy: "", reportDate: new Date().toISOString().slice(0, 10),
    reportNo: "", projectNo: "",
  });
  const setMetaField = (k: keyof typeof meta) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setMeta(p => ({ ...p, [k]: e.target.value }));

  useEffect(() => {
    if (!result) return;
    trackCalcUse("sample-size", { result: `nmin=${result.nmin}` });
    bridgeSampleSize.save({ nmin: result.nmin, isotope: "measured", dcglW: parseFloat(dcglW) || 5000 });
  }, [result, dcglW]);

  function calculate() {
    setError("");
    const dW = parseFloat(dcglW);
    const sB = parseFloat(sigmaB);
    const sR = parseFloat(sigmaR);
    if (!dW || dW <= 0) { setError("DCGL_W must be a positive number."); return; }
    if (!sB || sB <= 0) { setError("Background σ must be a positive number."); return; }
    if (isNaN(sR) || sR <= 0) { setError("σ_r must be a positive number (typically 1.0)."); return; }
    if (sB >= dW) { setError("Background σ should be less than DCGL_W. Check your values — a very large σ relative to DCGL_W would require an impractically large survey."); return; }

    const { nmin, z_alpha, z_beta, delta_over_sigma } = computeNmin(alpha, beta, dW, sB, sR);
    const kc = criticalValueApprox(nmin);
    setResult({ nmin, z_alpha, z_beta, delta_over_sigma, kc });
  }

  function generateSampleReport() {
    const esc = (s: string) => s ? String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;") : "";
    const safe = (s: string, fallback = "—") => esc(s) || fallback;
    if (!result) return;
    const now = new Date();
    const dW = parseFloat(dcglW);
    const sB = parseFloat(sigmaB);
    const sR = parseFloat(sigmaR);
    const betaPct = (beta * 100).toFixed(0);
    const power = ((1 - beta) * 100).toFixed(0);
    const formulaNumerator = ((result.z_alpha + result.z_beta) ** 2 * (1 + parseFloat(sigmaR) ** 2)).toFixed(3);
    const formulaDenom = (result.delta_over_sigma ** 2).toFixed(4);

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${esc(meta.reportTitle) || "MARSSIM Survey Design Report"}${meta.surveyUnit ? " — " + esc(meta.surveyUnit) : ""}${meta.reportNo ? " — " + esc(meta.reportNo) : ""}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "Times New Roman", Times, serif; font-size: 11pt; color: #111; background: #fff; }
  .page { max-width: 8.5in; margin: 0 auto; padding: 0.75in 0.85in 1in; }
  h1 { font-size: 14pt; font-weight: bold; text-align: center; }
  h2 { font-size: 11pt; font-weight: bold; margin: 22px 0 8px; border-bottom: 1.5px solid #222; padding-bottom: 3px; text-transform: uppercase; letter-spacing: 0.04em; }
  h3 { font-size: 10.5pt; font-weight: bold; margin: 14px 0 6px; }
  p { margin: 6px 0; line-height: 1.55; }
  .header-box { border: 2px solid #111; margin-bottom: 20px; }
  .header-top { background: #166534; color: #fff; text-align: center; padding: 10px 14px 8px; }
  .header-top h1 { color: #fff; font-size: 15pt; margin-bottom: 2px; }
  .header-top .sub { color: #bbf7d0; font-size: 10pt; margin: 2px 0; }
  .header-meta { display: grid; grid-template-columns: 1fr 1fr; border-top: 1px solid #111; }
  .meta-cell { padding: 6px 12px; font-size: 9.5pt; border-right: 1px solid #ccc; }
  .meta-cell:nth-child(even) { border-right: none; }
  .meta-cell:nth-child(n+3) { border-top: 1px solid #ccc; }
  .meta-label { font-weight: bold; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.05em; color: #555; display: block; }
  .meta-value { font-size: 10pt; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; font-size: 9.5pt; }
  th { background: #166534; color: #fff; padding: 6px 9px; text-align: left; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.04em; }
  td { padding: 5px 9px; border-bottom: 1px solid #e2e8f0; }
  tr:nth-child(even) td { background: #f8fafc; }
  .result-box { border: 3px solid #166534; border-radius: 4px; padding: 14px 20px; margin: 16px 0; text-align: center; }
  .result-label { font-size: 8.5pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.08em; color: #166534; }
  .result-value { font-size: 36pt; font-weight: bold; color: #166534; margin: 4px 0; line-height: 1; }
  .result-sub { font-size: 9.5pt; color: #444; }
  .formula-box { background: #f0fdf4; border: 1px solid #86efac; padding: 10px 14px; font-family: monospace; font-size: 10pt; margin: 10px 0; border-radius: 3px; }
  .caveat { background: #fefce8; border: 1px solid #fde68a; padding: 8px 12px; font-size: 8.5pt; color: #78350f; margin: 12px 0; border-radius: 3px; }
  .reg-cite { font-size: 8.5pt; color: #475569; margin: 3px 0; padding-left: 14px; }
  section { margin-bottom: 4px; }
  .sig-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 8px; }
  .sig-block { border-top: 1.5px solid #111; padding-top: 6px; }
  .sig-label { font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.04em; color: #555; }
  .sig-name { font-size: 10pt; margin-top: 2px; }
  .sig-date { font-size: 9pt; color: #555; margin-top: 2px; }
  .footer { margin-top: 28px; padding-top: 10px; border-top: 1px solid #cbd5e1; font-size: 8pt; color: #64748b; text-align: center; }
  @media print { body { padding: 0; } .page { padding: 0.5in 0.65in 0.75in; } }
</style>
</head>
<body>
<div class="page">

  <div class="header-box">
    <div class="header-top">
      <h1>${esc(meta.reportTitle) || "MARSSIM Final Status Survey — Survey Design / DQO Planning Record"}</h1>
      ${meta.organization ? `<div style="margin-top:8px;font-weight:bold;color:#fff">${esc(meta.organization)}</div>` : ""}
      <div class="sub">Minimum Sample Size (N<sub>min</sub>) — NUREG-1575 Rev. 1, Appendix B</div>
      <div class="sub" style="color:#86efac;font-size:9pt;margin-top:4px">10 CFR 20.1402 · NUREG-1757 Vol. 2 · MARSSIM Wilcoxon Rank Sum Statistical Design</div>
    </div>
    <div class="header-meta">
      <div class="meta-cell"><span class="meta-label">Report Number</span><span class="meta-value">${safe(meta.reportNo)}</span></div>
      <div class="meta-cell"><span class="meta-label">Report Date</span><span class="meta-value">${safe(meta.reportDate)}</span></div>
      <div class="meta-cell"><span class="meta-label">Facility / Site</span><span class="meta-value">${safe(meta.facility)}</span></div>
      <div class="meta-cell"><span class="meta-label">Project Number</span><span class="meta-value">${safe(meta.projectNo)}</span></div>
      <div class="meta-cell"><span class="meta-label">Survey Unit</span><span class="meta-value">${safe(meta.surveyUnit)}</span></div>
      <div class="meta-cell"><span class="meta-label">Radionuclide</span><span class="meta-value">${safe(meta.isotope)}</span></div>
      <div class="meta-cell"><span class="meta-label">Prepared By</span><span class="meta-value">${safe(meta.preparedBy)}</span></div>
      <div class="meta-cell"><span class="meta-label">Reviewed By</span><span class="meta-value">${safe(meta.reviewedBy)}</span></div>
    </div>
  </div>

  <div class="caveat">
    <strong>Notice:</strong> This document was generated by the Kojie MARSSIM Sample Size Calculator.
    The N<sub>min</sub> calculation uses the Wilcoxon Rank Sum formula from NUREG-1575 Rev. 1, Appendix B.
    This is a planning document — actual survey design must be reviewed and approved by a licensed health physicist before field deployment.
  </div>

  <section>
    <h2>1. Purpose</h2>
    <p>This document records the minimum number of measurements (N<sub>min</sub>) required for the survey unit
    to achieve the specified statistical power for the Wilcoxon Rank Sum (WRS) test under the MARSSIM framework.
    The N<sub>min</sub> calculation is based on the Data Quality Objectives (DQO) process per NUREG-1575 Chapter 5.</p>
  </section>

  <section>
    <h2>2. Statistical Design Parameters</h2>
    <table>
      <thead><tr><th>Parameter</th><th>Symbol</th><th>Value</th><th>Source / Basis</th></tr></thead>
      <tbody>
        <tr><td>Derived Concentration Guideline Level</td><td>DCGL<sub>W</sub></td><td>${dW.toLocaleString()} ${safe(meta.units, "dpm/100cm²")}</td><td>Site-specific DCGL — NUREG-1757 Vol. 2</td></tr>
        <tr><td>Background measurement std deviation</td><td>σ<sub>B</sub></td><td>${sB.toLocaleString()} ${safe(meta.units, "dpm/100cm²")}</td><td>Reference area characterization data</td></tr>
        <tr><td>Relative shift ratio</td><td>σ<sub>r</sub></td><td>${sR}</td><td>Assumed ≈ 1.0 unless prior data shows otherwise</td></tr>
        <tr><td>Significance level (Type I error)</td><td>α</td><td>0.05 (5%)</td><td>MARSSIM default — NUREG-1575 §9.3</td></tr>
        <tr><td>Power level complement (Type II error)</td><td>β</td><td>${beta} (${betaPct}%)</td><td>Statistical power = ${power}%</td></tr>
        <tr><td>Signal-to-noise ratio</td><td>Δ/σ<sub>B</sub></td><td>${result.delta_over_sigma.toFixed(4)}</td><td>DCGL<sub>W</sub> / σ<sub>B</sub></td></tr>
      </tbody>
    </table>
  </section>

  <section>
    <h2>3. Sample Size Calculation</h2>
    <p>The MARSSIM Appendix B formula for the minimum number of measurements is:</p>
    <div class="formula-box">
N<sub>min</sub> = ⌈ (z<sub>α</sub> + z<sub>β</sub>)² × (1 + σ<sub>r</sub>²) / (Δ/σ<sub>B</sub>)² ⌉

where:
  z<sub>α</sub> = ${result.z_alpha.toFixed(4)}  (upper α = 0.05 quantile of standard normal)
  z<sub>β</sub> = ${result.z_beta.toFixed(4)}   (upper β = ${beta} quantile of standard normal)
  (z<sub>α</sub> + z<sub>β</sub>)² = ${((result.z_alpha + result.z_beta) ** 2).toFixed(4)}
  1 + σ<sub>r</sub>² = ${(1 + parseFloat(sigmaR) ** 2).toFixed(4)}
  (Δ/σ<sub>B</sub>)² = ${formulaDenom}

N<sub>min</sub> = ⌈ ${formulaNumerator} / ${formulaDenom} ⌉ = ⌈ ${(parseFloat(formulaNumerator) / parseFloat(formulaDenom)).toFixed(4)} ⌉ = <strong>${result.nmin}</strong>
    </div>

    <div class="result-box">
      <div class="result-label">Minimum Measurements Required (N<sub>min</sub>)</div>
      <div class="result-value">${result.nmin}</div>
      <div class="result-sub">per survey unit · α = 0.05 · β = ${beta} · ${power}% statistical power</div>
    </div>

    <h3>Sign Test Critical Value (Companion Check)</h3>
    <p>For a survey unit with N = ${result.nmin} measurements, the Sign Test critical value k<sub>c</sub> per NUREG-1575 Table A-4 is:</p>
    <table>
      <thead><tr><th>N<sub>min</sub></th><th>k<sub>c</sub> (Table A-4, α = 0.05)</th><th>Interpretation</th></tr></thead>
      <tbody>
        <tr><td>${result.nmin}</td><td><strong>${result.kc}</strong></td><td>Sign Test FAILS if measurements exceeding DCGL<sub>W</sub> ≥ ${result.kc}</td></tr>
      </tbody>
    </table>
  </section>

  <section>
    <h2>4. Survey Planning Guidance</h2>
    <p>• A minimum of <strong>${result.nmin} measurements</strong> must be collected from the survey unit.</p>
    <p>• The background reference area must be measured with at least n ≥ ${result.nmin} samples for the WRS test to be valid per NUREG-1575 §9.3.3.</p>
    <p>• Measurements must be randomly placed and representative of the survey unit area per NUREG-1575 §9.2.</p>
    <p>• For H-3: all measurements must use Liquid Scintillation Counting (LSC) — direct scan is not valid (18.6 keV β).</p>
    ${parseFloat(sigmaR) > 1.5 ? `<p><strong>Notice — σ<sub>r</sub> = ${sR} &gt; 1.5:</strong> High variability ratio detected. Consider additional characterization data to verify σ<sub>B</sub> before finalizing survey design.</p>` : ""}
    ${result.nmin < 7 ? `<p><strong>Notice:</strong> N<sub>min</sub> = ${result.nmin} is below the MARSSIM minimum of 7 for Class 1 WRS test (NUREG-1575 Table 5.3). Use N = 7 as the floor for Class 1 areas.</p>` : ""}
  </section>

  <section>
    <h2>5. Regulatory Basis</h2>
    <p class="reg-cite">• NUREG-1575, Rev. 1 — MARSSIM, Appendix B: Statistical Sample Size Determination</p>
    <p class="reg-cite">• NUREG-1575, Table A-3: Critical values for WRS Test at α = 0.05, β = 0.10</p>
    <p class="reg-cite">• NUREG-1575, Table A-4: Sign Test critical values k<sub>c</sub> at α = 0.05</p>
    <p class="reg-cite">• NUREG-1757, Vol. 2 — Consolidated Decommissioning Guidance §4.3: Data Quality Objectives</p>
    <p class="reg-cite">• 10 CFR 20.1402 — Radiological criteria for unrestricted use</p>
  </section>

  <section>
    <h2>6. Attestation</h2>
    <p>The undersigned attest that the survey design parameters recorded herein are accurate and appropriate for the stated site conditions and radiological objectives.</p>
    <div class="sig-grid">
      <div class="sig-block">
        <div class="sig-label">Prepared By (Health Physicist / RSO)</div>
        <div class="sig-name">${safe(meta.preparedBy, "&nbsp;")}</div>
        <div class="sig-date">Signature: ______________________________</div>
        <div class="sig-date">Date: ${safe(meta.reportDate)}</div>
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
    Generated ${now.toISOString().replace("T"," ").slice(0,19)} UTC by Kojie MARSSIM Sample Size Calculator · kojie.works/kojie-tools/sample-size-calculator ·
    For regulatory submissions, this planning record must be reviewed by a licensed health physicist and included in the Final Status Survey Plan.
  </div>
</div>
<script>window.onload=function(){window.print();}</script>
</body></html>`;

    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(html);
    w.document.close();
  }

  return (
    <div className="min-h-screen marssim-grid pb-20">
      <SiteMeta
        title="MARSSIM Sample Size Calculator — N_min NUREG-1575 Appendix B | Kojie"
        description="Licensed MARSSIM minimum sample size calculator (N_min). Compute the minimum number of measurements required per survey unit using the NUREG-1575 Appendix B Wilcoxon Rank Sum formula. Inputs: DCGL_W, background σ, α, β."
        keywords="MARSSIM sample size calculator, MARSSIM N_min, NUREG-1575 Appendix B, minimum number of measurements survey unit, WRS test sample size, nuclear decommissioning survey design"
        canonical="https://kojie.works/kojie-tools/sample-size-calculator"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie MARSSIM Sample Size Calculator (N_min)",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering / Statistics",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Free MARSSIM minimum sample size calculator (N_min) per NUREG-1575 Appendix B. Computes the minimum measurements required per survey unit for the Wilcoxon Rank Sum test given DCGL_W, background standard deviation, α, and β.",
            "url": "https://kojie.works/kojie-tools/sample-size-calculator",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "N_min Calculator", "item": "https://kojie.works/kojie-tools/sample-size-calculator" }
            ]
          },
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
              {
                "@type": "Question",
                "name": "What is N_min in MARSSIM?",
                "acceptedAnswer": { "@type": "Answer", "text": "N_min is the minimum number of measurements required per survey unit to achieve the specified statistical power for the Wilcoxon Rank Sum test. Calculated per NUREG-1575 Appendix B using DCGL_W, background standard deviation σ_B, Type I error α (typically 0.05), and Type II error β (typically 0.20). Survey units with fewer than N_min measurements lack sufficient statistical power to detect contamination at DCGL_W with the required confidence." }
              },
              {
                "@type": "Question",
                "name": "How does background standard deviation affect N_min?",
                "acceptedAnswer": { "@type": "Answer", "text": "Higher background variability (larger σ_B) increases N_min substantially. The shift parameter Δ = DCGL_W / σ_B drives the calculation — a smaller Δ requires more measurements to detect contamination at the required power. For H-3 LSC surveys, background variability is relatively low (σ_B ≈ 200–500 dpm/100cm²), producing smaller N_min. For C-14 with variable natural background, σ_B may be 800–1,500 dpm/100cm², requiring substantially more measurements." }
              }
            ]
          }
        ]}
      />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 space-y-10">

        {/* Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-mono uppercase tracking-widest">
            <Calculator className="w-3 h-3" /> MARSSIM NUREG-1575 Appendix B
          </div>
          <h1 className="text-3xl sm:text-5xl font-display font-bold text-foreground">
            Sample Size Calculator<br />
            <span className="text-primary">N<sub>min</sub></span>
          </h1>
          <p className="text-muted-foreground max-w-xl mx-auto leading-relaxed text-sm">
            Calculate the minimum number of measurements required for a MARSSIM survey unit. Based on the Wilcoxon Rank Sum (WRS) formula from NUREG-1575, Rev. 1, Appendix B.
          </p>
        </div>

        <RegGuideCallout
          blogSlug="marssim-sample-size-nmin-calculator"
          title="MARSSIM N_min Sample Size: How NUREG-1575 Appendix B Sets Statistical Power Requirements"
          citation="NUREG-1575 Appendix B"
        />

        {/* Formula box */}
        <div className="marssim-card !border-primary/20 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-wider">
            <BookOpen className="w-3.5 h-3.5" /> NUREG-1575 Appendix B Formula
          </div>
          <div className="font-mono text-sm text-foreground text-center py-3 bg-background/50 rounded-xl border border-border">
            N<sub>min</sub> = ⌈ (z<sub>α</sub> + z<sub>β</sub>)² × (1 + σ<sub>r</sub>²) / (DCGL<sub>W</sub>/σ<sub>B</sub>)² ⌉
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-muted-foreground">
            <div><span className="text-foreground font-mono">z<sub>α</sub></span> = critical value for significance level α (1.645 for α=0.05)</div>
            <div><span className="text-foreground font-mono">z<sub>β</sub></span> = critical value for false negative rate β</div>
            <div><span className="text-foreground font-mono">σ<sub>r</sub></span> = σ<sub>S</sub>/σ<sub>B</sub> (survey-to-background σ ratio, assume 1.0 if unknown)</div>
            <div><span className="text-foreground font-mono">σ<sub>B</sub></span> = background area standard deviation (from characterisation data)</div>
          </div>
        </div>

        {/* Presets */}
        <div className="space-y-2">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Quick-fill from isotope preset</p>
          <div className="flex flex-wrap gap-2">
            {ISOTOPE_PRESETS.map(p => (
              <button
                key={p.label}
                onClick={() => { if (p.dcgl) { setDcglW(String(p.dcgl)); setSigmaB(String(p.sigma)); } }}
                className="text-xs px-3 py-1.5 rounded-lg bg-card border border-border hover:border-primary/40 hover:text-foreground text-muted-foreground transition-all"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Cross-calc banner — load DCGL_W from DCGL Calculator */}
        {dcglBridge && (
          <CrossCalcBanner
            tool="DCGL Calculator"
            detail={`${dcglBridge.isotope} · DCGL_W = ${dcglBridge.dcglW.toLocaleString()} ${dcglBridge.unit}`}
            storageKey="kojie_xc_ss_dcgl"
            onLoad={() => { setDcglW(String(dcglBridge.dcglW)); setDcglBridge(null); }}
          />
        )}

        {/* B15 — Guardian QS project context (reverse-direction bridge) */}
        <GuardianContextBanner
          canApply={(c) => {
            const v = c.primaryIsotope ? (c.dcglValues ?? {})[c.primaryIsotope] : undefined;
            return typeof v === "number" && Number.isFinite(v) && v > 0;
          }}
          onApply={(c) => { setDcglW(String((c.dcglValues ?? {})[c.primaryIsotope ?? ""])); }}
          applyLabel="Use this DCGL_W"
          describe={(c, enabled) => enabled
            ? <>Project Data Hub has DCGL_W for <span className="font-mono text-emerald-300">{c.primaryIsotope}</span> = <span className="font-mono text-emerald-300">{((c.dcglValues ?? {})[c.primaryIsotope ?? ""] ?? 0).toLocaleString()}</span> {c.dcglUnits}. Apply to size your sample plan to detect that release threshold (sigma_b should still reflect your detector's measured background; do not auto-prefill).</>
            : <>This project has no DCGL_W set for its primary isotope yet — open the Project Data Hub in Guardian QS to add one, then return here to size the survey.</>}
        />

        {/* Scan MDC adequacy confirmation — closes the MARSSIM §6.6 ↔ §9.3 loop */}
        {scanMdcBridge && (
          <div className={`rounded-xl border px-4 py-3.5 flex items-start gap-3 text-sm ${
            scanMdcBridge.surveyAdequate
              ? "border-primary/30 bg-primary/8"
              : "border-red-500/30 bg-red-500/8"
          }`}>
            {scanMdcBridge.surveyAdequate
              ? <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              : <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />}
            <div>
              <p className={`font-bold text-xs uppercase tracking-widest mb-0.5 ${scanMdcBridge.surveyAdequate ? "text-primary" : "text-red-400"}`}>
                Scan MDC Adequacy — {scanMdcBridge.surveyAdequate ? "SURVEY ADEQUATE" : "SENSITIVITY INSUFFICIENT"}
              </p>
              <p className="text-muted-foreground text-xs leading-relaxed">
                {scanMdcBridge.probeLabel.split("(")[0].trim()}: MDC = <strong className="text-foreground">{scanMdcBridge.mdc_dpm100.toFixed(1)} dpm/100cm²</strong>
                {" "}vs. DCGL_W/3 = <strong className="text-foreground">{(scanMdcBridge.dcglW / 3).toFixed(1)} dpm/100cm²</strong>.
                {scanMdcBridge.surveyAdequate
                  ? " Instrument sensitivity meets NUREG-1575 §6.6 — the N_min calculated below is statistically valid."
                  : " Instrument cannot detect contamination at DCGL_W/3. Increase count time or choose a higher-efficiency probe before using N_min from this calculator."}
              </p>
            </div>
          </div>
        )}

        {/* Inputs */}
        <div className="marssim-card rounded-2xl p-6 space-y-5">
          <h2 className="font-bold text-foreground">Survey Unit Parameters</h2>

          <div className="grid sm:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">DCGL<sub>W</sub> (dpm/100cm² or site units)</label>
              <input
                type="number" value={dcglW} onChange={e => setDcglW(e.target.value)} min="1"
                className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary/50"
              />
              <p className="text-[13px] text-muted-foreground">C-14: 5,000 · H-3: 15,000 (KUMC site-specific)</p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Background σ<sub>B</sub> (same units)</label>
              <input
                type="number" value={sigmaB} onChange={e => setSigmaB(e.target.value)} min="1"
                className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary/50"
              />
              <p className="text-[13px] text-muted-foreground">From background reference area characterisation data</p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">σ<sub>r</sub> = σ<sub>S</sub>/σ<sub>B</sub> (ratio)</label>
              <input
                type="number" value={sigmaR} onChange={e => setSigmaR(e.target.value)} step="0.1" min="0.1"
                className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary/50"
              />
              <p className="text-[13px] text-muted-foreground">Assume 1.0 if survey and background variability are similar</p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Acceptable False Negative Rate (β)</label>
              <select
                value={beta} onChange={e => setBeta(Number(e.target.value))}
                className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary/50"
              >
                {BETA_PRESETS.map(p => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
              <p className="text-[13px] text-muted-foreground">β = 0.10 is the MARSSIM default (NUREG-1575 §5.5.2)</p>
            </div>
          </div>

          <div className="pt-1 flex items-center gap-2 text-xs text-muted-foreground border-t border-border/50">
            <Info className="w-3.5 h-3.5 shrink-0" />
            Significance level α is fixed at 0.05 per MARSSIM (NUREG-1575 §8.3.1).
          </div>

          {error && (
            <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-3 py-2.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {error}
            </div>
          )}

          <button
            onClick={calculate}
            className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity"
          >
            Calculate N<sub>min</sub>
          </button>
        </div>

        {/* Result */}
        {result && (
          <div className="space-y-5 animate-in slide-in-from-bottom-4 duration-500">
            {/* Main result */}
            <div className="bg-card border border-primary/30 rounded-2xl p-6 text-center space-y-2">
              <p className="text-xs font-mono text-primary uppercase tracking-wider">Minimum Measurements Required</p>
              <p className="text-7xl font-display font-bold text-primary">{result.nmin}</p>
              <p className="text-sm text-muted-foreground">measurements per survey unit (NUREG-1575, Appendix B, α = {alpha}, β = {beta})</p>
            </div>

            {/* Sign Test critical value */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
              <h3 className="font-bold text-foreground text-sm">Sign Test Critical Value (Table A-4)</h3>
              <p className="text-xs text-muted-foreground">
                For N = {result.nmin} measurements at α = 0.05, the Sign Test critical value k<sub>c</sub> is:
              </p>
              <div className="flex items-center justify-between bg-background/50 rounded-xl p-4 border border-border">
                <div>
                  <p className="text-xs text-muted-foreground font-mono">k<sub>c</sub> (NUREG-1575 Table A-4)</p>
                  <p className="text-3xl font-display font-bold text-foreground">{result.kc}</p>
                </div>
                <div className="text-right text-xs text-muted-foreground leading-relaxed">
                  If the number of measurements exceeding<br />
                  DCGL<sub>W</sub> is ≥ {result.kc}, the Sign Test <span className="text-destructive font-bold">FAILS</span>.<br />
                  If &lt; {result.kc}, the Sign Test <span className="text-primary font-bold">PASSES</span>.
                </div>
              </div>
            </div>

            {/* Calculation breakdown */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
              <h3 className="font-bold text-foreground text-sm flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-primary" /> Calculation Breakdown
              </h3>
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                {[
                  { label: "z_α (α = 0.05, one-sided)", value: result.z_alpha.toFixed(3) },
                  { label: `z_β (β = ${beta})`, value: result.z_beta.toFixed(3) },
                  { label: "(z_α + z_β)²", value: ((result.z_alpha + result.z_beta) ** 2).toFixed(3) },
                  { label: `1 + σ_r² (σ_r = ${sigmaR})`, value: (1 + parseFloat(sigmaR) ** 2).toFixed(3) },
                  { label: "Δ/σ_B (DCGL_W / σ_B)", value: result.delta_over_sigma.toFixed(4) },
                  { label: "(Δ/σ_B)²", value: (result.delta_over_sigma ** 2).toFixed(4) },
                ].map(row => (
                  <div key={row.label} className="flex justify-between gap-2 p-2.5 bg-background/50 rounded-lg border border-border">
                    <span className="text-muted-foreground">{row.label}</span>
                    <span className="font-mono font-bold text-foreground">{row.value}</span>
                  </div>
                ))}
              </div>
              <div className="text-xs text-muted-foreground font-mono bg-background/30 rounded-lg p-2.5 border border-border">
                N_min = ⌈ {((result.z_alpha + result.z_beta) ** 2).toFixed(3)} × {(1 + parseFloat(sigmaR) ** 2).toFixed(3)} / {(result.delta_over_sigma ** 2).toFixed(4)} ⌉ = <strong className="text-primary">{result.nmin}</strong>
              </div>
            </div>

            {/* MARSSIM guidance */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-2">
              <h3 className="font-bold text-foreground text-sm flex items-center gap-2">
                <Info className="w-4 h-4 text-muted-foreground" /> MARSSIM Guidance
              </h3>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                <li className="flex items-start gap-2"><span className="text-primary shrink-0">▸</span> The minimum is <strong className="text-foreground">{result.nmin} measurements</strong>. Class 1 areas commonly require 7–20 measurements per survey unit (NUREG-1575 Table A-3).</li>
                <li className="flex items-start gap-2"><span className="text-primary shrink-0">▸</span> Background reference area must have at least as many measurements as the survey unit (n ≥ {result.nmin}) for the WRS test to be valid.</li>
                <li className="flex items-start gap-2"><span className="text-primary shrink-0">▸</span> H-3 measurements must be by LSC only — no field scanning is valid for H-3 (18.6 keV β fully absorbed).</li>
                <li className="flex items-start gap-2"><span className="text-primary shrink-0">▸</span> This formula assumes the survey unit σ ≈ background σ. If your σ_r &gt; 1.5, obtain more characterisation data before finalising your survey design.</li>
              </ul>
            </div>

            {/* Report header info */}
            <div className="bg-card border border-border rounded-2xl overflow-hidden">
              <button
                onClick={() => setShowMeta(p => !p)}
                className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-muted/30 transition-colors"
              >
                <span className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <FileText className="w-4 h-4 text-primary" /> Report Header Info
                  <span className="text-xs font-normal text-muted-foreground">(optional — fills the professional report)</span>
                </span>
                <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${showMeta ? "rotate-90" : ""}`} />
              </button>
              {showMeta && (
                <div className="px-5 pb-5 border-t border-border grid grid-cols-2 gap-3 pt-4">
                  {([
                    ["organization", "Organization Name"],
                    ["reportTitle", "Approval Report Title"],
                    ["facility",   "Facility / Site Name"],
                    ["surveyUnit", "Survey Unit ID"],
                    ["isotope",    "Radionuclide"],
                    ["units",      "Activity Units"],
                    ["projectNo",  "Project Number"],
                    ["reportNo",   "Report Number"],
                    ["reportDate", "Report Date"],
                    ["preparedBy", "Prepared By"],
                    ["reviewedBy", "Reviewed By"],
                  ] as [keyof typeof meta, string][]).map(([k, label]) => (
                    <div key={k} className="space-y-1">
                      <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{label}</label>
                      <input
                        type={k === "reportDate" ? "date" : "text"}
                        value={meta[k]}
                        onChange={setMetaField(k)}
                        className="w-full bg-background border border-border rounded-lg px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary"
                        placeholder={label}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Generate Report */}
            <button
              onClick={generateSampleReport}
              className="w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-sm transition-colors"
            >
              <FileText className="w-4 h-4" />
              Generate Professional Report (DQO Planning Record)
            </button>

            {/* CTA */}
            <div className="text-center space-y-3 py-4">
              <p className="text-sm text-muted-foreground">Manage all your MARSSIM survey units with automated N_min tracking in the Kojie platform.</p>
              <a href={PLATFORM_URL} className="inline-block px-6 py-3 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity text-sm">
                Open Kojie Platform →
              </a>
            </div>
          </div>
        )}

        {/* Reference */}
        <div className="border-t border-border pt-6 text-xs text-muted-foreground space-y-1.5">
          <p className="font-mono text-foreground text-xs">References</p>
          <p>NUREG-1575, Rev. 1, "Multi-Agency Radiation Survey and Site Investigation Manual (MARSSIM)" — Appendix B: Statistical Sample Size Determination.</p>
          <p>NUREG-1575 Table A-3: Critical values for the Wilcoxon Rank Sum Test at α = 0.05, β = 0.10.</p>
          <p>NUREG-1575 Table A-4: Critical values k_c for the Sign Test at α = 0.05.</p>
          <p>Prepared for use with the Kojie nuclear decommissioning platform (kojie.works). Not a substitute for site-specific radiological engineering review.</p>
        </div>

        <CalcLeadCapture hasResult={result !== null} source="sample-size" />
      </div>
    </div>
  );
}
