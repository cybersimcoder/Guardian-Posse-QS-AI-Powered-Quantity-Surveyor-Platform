import { useState, useEffect } from "react";
import { FlaskConical, CheckCircle2, XCircle, AlertTriangle, Info, BookOpen } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import FailCTA from "@/components/FailCTA";
import { trackCalcUse } from "@/lib/calcTrack";
import { bridgeDcgl } from "@/lib/calcDataBridge";
import CrossCalcBanner from "@/components/CrossCalcBanner";
import { SignEvidencePanel } from "@/components/MarssimEvidence";
import { MIN_EFFECTIVE_SIGN_SAMPLE_SIZE } from "@/lib/marssimEvidence";

// Standard normal quantile
function normInvCDF(p: number): number {
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.383577518672690e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const p_low = 0.02425, p_high = 1 - p_low;
  if (p < p_low) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= p_high) {
    const q = p - 0.5, r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
}

// Exact binomial CDF: P(X ≥ k | n, 0.5)
function binomialUpperTail(n: number, k: number): number {
  // P(X >= k) = sum_{j=k}^{n} C(n,j) * 0.5^n
  let sum = 0;
  // Use log-gamma for numerical stability
  function logBinom(n: number, k: number): number {
    let result = 0;
    for (let i = 0; i < k; i++) result += Math.log(n - i) - Math.log(i + 1);
    return result;
  }
  const logHalf = -n * Math.LN2;
  for (let j = k; j <= n; j++) {
    sum += Math.exp(logBinom(n, j) + logHalf);
  }
  return sum;
}

// MARSSIM Table A-4: critical value k_c for Sign Test at alpha=0.05
// k_c is smallest k such that P(X >= k | n, 0.5) <= 0.05
function signTestCriticalValue(n: number, alpha = 0.05): number {
  if (n <= 0) return 0;
  // Search upward from ceil(n/2)
  for (let k = Math.ceil(n / 2); k <= n; k++) {
    if (binomialUpperTail(n, k) <= alpha) return k;
  }
  return n + 1; // can never reject
}

// p-value for observed k exceedances
function signTestPValue(n: number, k: number): number {
  return binomialUpperTail(n, k);
}

function parseValues(raw: string): number[] {
  return raw.split(/[\s,;\n]+/).map(s => s.trim()).filter(Boolean).map(Number).filter(n => !isNaN(n));
}

interface SignResult {
  n: number;
  n_eff: number;
  tied: number;
  k_obs: number;
  k_c: number | null;
  p_value: number | null;
  pass: boolean | null;
  exceedances: number[];
  below: number[];
  ties: number[];
}

const ISOTOPE_PRESETS = [
  { label: "C-14 @ KUMC — DCGL_W = 5,000 dpm/100cm²", dcgl: 5000, dcgl_emc: 15000 },
  { label: "H-3 @ KUMC — DCGL_W = 15,000 dpm/100cm²", dcgl: 15000, dcgl_emc: 45000 },
  { label: "Custom", dcgl: 0, dcgl_emc: 0 },
];

export default function SignTestCalculator() {
  const [measurements, setMeasurements] = useState("1820\n2340\n980\n1540\n3200\n760\n1100\n4100\n2800\n1650\n890\n2100\n1380\n960\n3700\n1240\n2650\n1480\n820\n1720");
  const [dcglW, setDcglW]     = useState("5000");
  const [dcglEmc, setDcglEmc] = useState("15000");
  const [result, setResult]   = useState<SignResult | null>(null);
  const [error, setError]     = useState("");
  const [dcglBridge, setDcglBridge] = useState(() => bridgeDcgl.load());

  useEffect(() => {
    if (!result || result.pass === null) return;
    trackCalcUse("sign-test", { pass: result.pass });
  }, [result]);

  function calculate() {
    setError("");
    const vals = parseValues(measurements);
    if (vals.length < 4) { setError("Enter at least 4 measurements."); return; }
    const dW = parseFloat(dcglW);
    const dE = parseFloat(dcglEmc);
    if (!dW || dW <= 0) { setError("DCGL_W must be positive."); return; }
    if (!dE || dE <= 0) { setError("DCGL_EMC must be positive."); return; }

    const n = vals.length;
    // Ties are visible but excluded from the effective binomial sample.
    const exceedances = vals.filter(v => v > dW);
    const below       = vals.filter(v => v < dW);
    const ties        = vals.filter(v => v === dW);
    const n_eff       = n - ties.length;
    const k_obs       = exceedances.length;
    const decisionAvailable = n_eff >= MIN_EFFECTIVE_SIGN_SAMPLE_SIZE;
    const k_c         = decisionAvailable ? signTestCriticalValue(n_eff) : null;
    const p_value     = decisionAvailable ? signTestPValue(n_eff, k_obs) : null;
    const pass        = decisionAvailable && k_c !== null ? k_obs < k_c : null;

    setResult({ n, n_eff, tied: ties.length, k_obs, k_c, p_value, pass, exceedances, below, ties });
  }

  return (
    <div className="min-h-screen marssim-grid pb-20">
      <SiteMeta
        title="MARSSIM Sign Test Calculator — NUREG-1575 §8.4 | Kojie"
        description="Licensed MARSSIM Sign Test calculator per NUREG-1575 §8.4 and Table A-4. Enter survey unit measurements and DCGL_W to get observed exceedances, critical value k_c, p-value, and PASS/FAIL for NRC license termination surveys."
        keywords="MARSSIM sign test calculator, MARSSIM sign test, NUREG-1575 sign test, nuclear decommissioning sign test, FSS sign test, k_c Table A-4, DCGL sign test"
        canonical="https://kojie.works/kojie-tools/sign-test-calculator"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie MARSSIM Sign Test Calculator",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering / Statistics",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Free MARSSIM Sign Test calculator implementing NUREG-1575 §8.4 and Table A-4. Calculates observed exceedances, critical value k_c, and PASS/FAIL determination for nuclear decommissioning FSS surveys.",
            "url": "https://kojie.works/kojie-tools/sign-test-calculator",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Sign Test Calculator", "item": "https://kojie.works/kojie-tools/sign-test-calculator" }
            ]
          },
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
              {
                "@type": "Question",
                "name": "What is the MARSSIM Sign Test?",
                "acceptedAnswer": { "@type": "Answer", "text": "The Sign Test is a non-parametric statistical test required by MARSSIM NUREG-1575 §8.4 alongside the Wilcoxon Rank Sum test for all Class 1 and Class 2 survey units. It tests whether the median of survey unit measurements exceeds DCGL_W by counting exceedances (k_obs) and comparing to critical value k_c from NUREG-1575 Table A-4. Both tests must pass for NRC license termination clearance." }
              },
              {
                "@type": "Question",
                "name": "Can a survey unit pass the WRS test but fail the Sign Test?",
                "acceptedAnswer": { "@type": "Answer", "text": "Yes — this is a common and critical distinction. The WRS test evaluates measurement distribution relative to background; the Sign Test directly tests whether the median exceeds DCGL_W. A survey unit with many measurements just below DCGL_W and several just above may pass the WRS test while failing the Sign Test. Both must pass for NRC clearance." }
              }
            ]
          }
        ]}
      />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 space-y-10">

        {/* Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-mono uppercase tracking-widest">
            <FlaskConical className="w-3 h-3" /> MARSSIM NUREG-1575 §8.4
          </div>
          <h1 className="text-3xl sm:text-5xl font-display font-bold text-foreground">
            Sign Test<br />
            <span className="text-primary">Calculator</span>
          </h1>
          <p className="text-muted-foreground max-w-xl mx-auto leading-relaxed text-sm">
            Run the MARSSIM Sign Test on your survey unit data. The Sign Test is required alongside the Wilcoxon Rank Sum test for MARSSIM Final Status Survey clearance per NUREG-1575.
          </p>
        </div>

        {/* WRS vs Sign Test explanation */}
        <div className="marssim-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-wider">
            <BookOpen className="w-3.5 h-3.5" /> Sign Test vs WRS Test
          </div>
          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5 p-3 bg-background/40 rounded-xl border border-border">
              <p className="font-bold text-foreground">Wilcoxon Rank Sum (WRS)</p>
              <p className="text-muted-foreground leading-relaxed">Tests whether the <strong className="text-foreground">average</strong> contamination of the survey unit exceeds background plus DCGL_W. Sensitive to the overall distribution. Required for all Class 1, 2, and 3 survey units.</p>
            </div>
            <div className="space-y-1.5 p-3 bg-background/40 rounded-xl border border-border">
              <p className="font-bold text-foreground">Sign Test</p>
              <p className="text-muted-foreground leading-relaxed">Tests whether the <strong className="text-foreground">median</strong> of the survey unit exceeds DCGL_W (i.e., more than half of measurements are above DCGL_W). A complementary non-parametric test. Required when WRS is used.</p>
            </div>
          </div>
          <div className="flex items-start gap-2 text-xs text-muted-foreground">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            NUREG-1575 §8.4: Both tests must pass. The Sign Test counts measurements <strong className="text-foreground">above DCGL_W</strong> (not DCGL_EMC). The EMC check is a separate individual-measurement threshold (DCGL_W × 3 by default).
          </div>
        </div>

        {/* Isotope preset */}
        <div className="space-y-2">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Quick-fill DCGL values</p>
          <div className="flex flex-wrap gap-2">
            {ISOTOPE_PRESETS.map(p => (
              <button
                key={p.label}
                onClick={() => { if (p.dcgl) { setDcglW(String(p.dcgl)); setDcglEmc(String(p.dcgl_emc)); } }}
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
            storageKey="kojie_xc_sign_dcgl"
            onLoad={() => { setDcglW(String(dcglBridge.dcglW)); setDcglBridge(null); }}
          />
        )}

        {/* Inputs */}
        <div className="marssim-card rounded-2xl p-6 space-y-5">
          <h2 className="font-bold text-foreground">Survey Unit Data</h2>

          <div className="space-y-1.5">
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Survey Unit Measurements (dpm/100cm²)</label>
            <textarea
              value={measurements}
              onChange={e => setMeasurements(e.target.value)}
              rows={4}
              placeholder="Enter measurements separated by commas, spaces, or new lines&#10;e.g. 210, 180, 4800, 320, 450, 2100, 88, 340, 290, 5100"
              className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary/50 placeholder:text-muted-foreground/50 font-mono resize-none"
            />
            <p className="text-[13px] text-muted-foreground">Include all measurements from the survey unit (including those near zero). Background measurements go in the WRS calculator.</p>
          </div>

          <div className="grid sm:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">DCGL<sub>W</sub> (comparison threshold)</label>
              <input
                type="number" value={dcglW} onChange={e => setDcglW(e.target.value)} min="1"
                className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary/50"
              />
              <p className="text-[13px] text-muted-foreground">Sign Test counts measurements above this value</p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">DCGL<sub>EMC</sub> (individual limit, typically 3×DCGL<sub>W</sub>)</label>
              <input
                type="number" value={dcglEmc} onChange={e => setDcglEmc(e.target.value)} min="1"
                className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary/50"
              />
              <p className="text-[13px] text-muted-foreground">Shown separately — any single measurement above this requires immediate HP notification</p>
            </div>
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
            Run Sign Test
          </button>
        </div>

        {/* Results */}
        {result && (
          <div className="space-y-5 animate-in slide-in-from-bottom-4 duration-500">

            {/* Pass / Fail verdict */}
            <div data-testid={result.pass === null ? "sign-test-insufficient" : "sign-test-decision"} className={`rounded-2xl p-6 border ${result.pass === null ? "border-amber-400/30 bg-amber-500/5" : result.pass ? "border-primary/30 bg-primary/5" : "border-destructive/30 bg-destructive/5"} flex items-center gap-5`}>
              {result.pass === null
                ? <AlertTriangle className="w-12 h-12 text-amber-300 shrink-0" />
                : result.pass
                ? <CheckCircle2 className="w-12 h-12 text-primary shrink-0" />
                : <XCircle className="w-12 h-12 text-destructive shrink-0" />
              }
              <div>
                <p className={`text-2xl font-display font-bold ${result.pass === null ? "text-amber-300" : result.pass ? "text-primary" : "text-destructive"}`}>
                  {result.pass === null ? "Sign Test — Insufficient data" : `Sign Test ${result.pass ? "PASS" : "FAIL"}`}
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  {result.pass === null
                    ? `${result.n_eff} non-tied measurement${result.n_eff === 1 ? "" : "s"} remain after excluding ${result.tied} tie${result.tied === 1 ? "" : "s"} at DCGL_W. At least ${MIN_EFFECTIVE_SIGN_SAMPLE_SIZE} are required; no statistical decision is made.`
                    : result.pass
                    ? `${result.k_obs} of ${result.n_eff} non-tied measurements exceed DCGL_W — fewer than the critical value of ${result.k_c}. The median is not significantly above DCGL_W.`
                    : `${result.k_obs} of ${result.n_eff} non-tied measurements exceed DCGL_W — equal to or above the critical value of ${result.k_c}. The median appears to exceed DCGL_W. Remediation or re-survey required before FSS clearance.`
                  }
                </p>
              </div>
            </div>

            {/* Stats grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "N (total measurements)", value: result.n },
                { label: "n_eff (excludes ties)", value: result.n_eff },
                { label: "Tied at DCGL_W", value: result.tied },
                { label: "k_obs (exceedances)", value: result.k_obs, highlight: result.pass === false },
                { label: `k_c (Table A-4, α=0.05)`, value: result.k_c },
                { label: "p-value", value: result.p_value === null ? "—" : result.p_value < 0.001 ? "<0.001" : result.p_value.toFixed(3), highlight: result.p_value !== null && result.p_value <= 0.05 },
              ].map(s => (
                <div key={s.label} className={`bg-card border rounded-xl p-4 text-center ${s.highlight ? "border-destructive/30" : "border-border"}`}>
                  <p className="text-2xl font-display font-bold text-foreground">{s.value}</p>
                  <p className="text-[13px] text-muted-foreground mt-1 leading-tight">{s.label}</p>
                </div>
              ))}
            </div>

            {/* Measurement detail */}
            <div className="marssim-card rounded-2xl p-5 space-y-4">
              <h3 className="font-bold text-foreground text-sm">Measurement Breakdown</h3>

              {result.exceedances.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-mono text-destructive uppercase tracking-wider">Above DCGL_W ({parseFloat(dcglW).toLocaleString()} dpm/100cm²)</p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.exceedances.map((v, i) => {
                      const aboveEmc = v > parseFloat(dcglEmc);
                      return (
                        <span
                          key={i}
                          title={aboveEmc ? "ABOVE DCGL_EMC — immediate HP notification required" : "Exceeds DCGL_W"}
                          className={`text-xs px-2 py-1 rounded-md font-mono border ${aboveEmc ? "bg-destructive/20 border-destructive text-destructive font-bold" : "bg-secondary/10 border-secondary/30 text-secondary"}`}
                        >
                          {v.toLocaleString()}{aboveEmc ? " — EMC REVIEW" : ""}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-mono text-primary uppercase tracking-wider">Below DCGL_W (included in n_eff)</p>
                <div className="flex flex-wrap gap-1.5">
                  {result.below.map((v, i) => (
                    <span key={i} className="text-xs px-2 py-1 rounded-md font-mono bg-primary/5 border border-primary/20 text-primary">{v.toLocaleString()}</span>
                  ))}
                </div>
              </div>
              {result.ties.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-mono text-amber-400 uppercase tracking-wider">Tied at DCGL_W (excluded from n_eff)</p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.ties.map((v, i) => (
                      <span key={i} className="text-xs px-2 py-1 rounded-md font-mono bg-amber-500/10 border border-amber-500/30 text-amber-300">{v.toLocaleString()}</span>
                    ))}
                  </div>
                </div>
              )}

              {/* EMC check */}
              {parseValues(measurements).some(v => v > parseFloat(dcglEmc)) && (
                <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-lg px-3 py-2.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <strong>DCGL_EMC exceedance detected.</strong>&nbsp;One or more measurements exceed {parseFloat(dcglEmc).toLocaleString()} dpm/100cm² (DCGL_EMC). Immediate HP supervisor notification required per NUREG-1575 §8.5.2. This is separate from the Sign Test and overrides clearance regardless of WRS/Sign Test results.
                </div>
              )}
            </div>

            <SignEvidencePanel
              measurements={parseValues(measurements)}
              dcglW={parseFloat(dcglW) || 0}
              pValue={result.p_value}
              pass={result.pass}
              criticalValue={result.k_c}
              method={result.pass === null
                ? `Insufficient effective sample: n_eff must be at least ${MIN_EFFECTIVE_SIGN_SAMPLE_SIZE} after DCGL_W ties are excluded. No statistical decision.`
                : "Exact binomial upper-tail p-value with MARSSIM Table A-4 critical-value comparison"}
              rawInput={measurements}
            />

            {/* Interpretation guide */}
            <div className="marssim-card rounded-2xl p-5 space-y-2">
              <h3 className="font-bold text-foreground text-sm flex items-center gap-2">
                <Info className="w-4 h-4 text-muted-foreground" /> MARSSIM Interpretation Guide
              </h3>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                {result.pass === null ? (
                  <li className="flex items-start gap-2"><span className="text-amber-300 shrink-0">▸</span> No p-value, critical value, or PASS/FAIL determination is displayed until at least {MIN_EFFECTIVE_SIGN_SAMPLE_SIZE} non-tied measurements are available.</li>
                ) : (
                  <>
                    <li className="flex items-start gap-2"><span className="text-primary shrink-0">▸</span> Critical value k_c = {result.k_c} from NUREG-1575 Table A-4 for n_eff = {result.n_eff} at α = 0.05; {result.tied} tied measurement(s) were excluded.</li>
                    <li className="flex items-start gap-2"><span className="text-primary shrink-0">▸</span> The p-value of {result.p_value?.toFixed(4)} represents the probability of observing {result.k_obs} or more exceedances by chance if the survey unit is truly clean.</li>
                    <li className="flex items-start gap-2"><span className="text-primary shrink-0">▸</span> A Sign Test PASS does not guarantee clearance — the WRS test must also pass.</li>
                  </>
                )}
                <li className="flex items-start gap-2"><span className="text-primary shrink-0">▸</span> For H-3: all measurements must be from LSC of wipes — no field scan data is valid for H-3 (NUREG-1757 Vol.2 §3.4).</li>
              </ul>
            </div>

            {/* CTA */}
            <div className="text-center space-y-3 py-4">
              <p className="text-sm text-muted-foreground">Run Sign Tests and WRS tests automatically across all survey units in the Kojie platform.</p>
              <a href={PLATFORM_URL} className="inline-block px-6 py-3 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity text-sm">
                Open Kojie Platform →
              </a>
            </div>
          </div>
        )}

        {/* Reference */}
        <div className="border-t border-border pt-6 text-xs text-muted-foreground space-y-1.5">
          <p className="font-mono text-foreground text-xs">References</p>
          <p>NUREG-1575, Rev. 1, "Multi-Agency Radiation Survey and Site Investigation Manual (MARSSIM)" — §8.4 Sign Test; Table A-4 Critical Values.</p>
          <p>NUREG-1757 Vol. 2, "Consolidated NMSS Decommissioning Guidance: Characterization, Survey, and Determination of Radiological Criteria" — §3.4 Measurement Methods.</p>
          <p>Prepared for use with the Kojie nuclear decommissioning platform (kojie.works). Not a substitute for site-specific radiological engineering review.</p>
        </div>

        <FailCTA show={result?.pass === false} context="This Sign Test result indicates the survey unit exceeds DCGL_W. A full re-survey and remediation plan is required before NRC licence termination." />
        <CalcLeadCapture hasResult={result !== null} source="sign-test" />
      </div>
    </div>
  );
}
