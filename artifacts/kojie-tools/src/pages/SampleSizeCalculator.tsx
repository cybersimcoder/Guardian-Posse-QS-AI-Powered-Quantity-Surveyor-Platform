import { useState, useEffect } from "react";
import { Calculator, CheckCircle2, AlertTriangle, Info, BookOpen } from "lucide-react";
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

  return (
    <>
      <SiteMeta
        title="MARSSIM Sample Size Calculator — N_min NUREG-1575 Appendix B | Kojie"
        description="Free MARSSIM minimum sample size calculator (N_min). Compute the minimum number of measurements required per survey unit using the NUREG-1575 Appendix B Wilcoxon Rank Sum formula. Inputs: DCGL_W, background σ, α, β."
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
        <div className="bg-card border border-primary/20 rounded-2xl p-5 space-y-3">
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
        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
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
    </>
  );
}
