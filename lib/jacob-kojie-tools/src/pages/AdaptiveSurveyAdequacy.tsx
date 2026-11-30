import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { CheckCircle2, Calculator, BookOpen, AlertTriangle, BarChart2, Printer } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { openNuclearReport, type NuclearReportConfig } from "@/lib/openNuclearReport";
import { emailCalcSheet } from "@/lib/emailCalcSheet";
import { toast } from "sonner";

// Adaptive sample-size calculator for MARSSIM WRS / Sign tests.
// Given current N samples (mean & sd), DCGL_W, σ background, and α/β risks,
// compute the posterior probability that the survey unit will pass and the
// additional N needed to reach a target confidence (default 95 %).

// Standard MARSSIM N_min formula (NUREG-1575 §5.5.2.5):
// N = ((z_α + z_β)² × (1.2)²) / (3 × (P_r − 0.5)²)
// where P_r is the probability that a random measurement from the survey unit
// is less than a random measurement from the reference area + DCGL_W.
// We use the relative shift Δ/σ to compute P_r via Φ(Δ/(σ√2)).

function erf(x: number): number {
  // Abramowitz & Stegun 7.1.26
  const a1 =  0.254829592, a2 = -0.284496736, a3 =  1.421413741;
  const a4 = -1.453152027, a5 =  1.061405429, p  =  0.3275911;
  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const t = 1 / (1 + p * x);
  const y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return sign * y;
}
const Phi = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));

function zFromAlpha(a: number): number {
  // inverse standard normal via Beasley–Springer–Moro short
  const p = 1 - a;
  const t = Math.sqrt(-2 * Math.log(p > 0.5 ? 1 - p : p));
  const c0 = 2.515517, c1 = 0.802853, c2 = 0.010328;
  const d1 = 1.432788, d2 = 0.189269, d3 = 0.001308;
  let z = t - (c0 + c1 * t + c2 * t * t) / (1 + d1 * t + d2 * t * t + d3 * t * t * t);
  if (p < 0.5) z = -z;
  return z;
}

function nMinMARSSIM(delta_over_sigma: number, alpha: number, beta: number): number {
  const z_a = zFromAlpha(1 - alpha);
  const z_b = zFromAlpha(1 - beta);
  const Pr = Phi(delta_over_sigma / Math.SQRT2);
  const denom = 3 * Math.pow(Pr - 0.5, 2);
  if (denom <= 0) return Infinity;
  const N = ((z_a + z_b) ** 2 * 1.2 ** 2) / denom;
  return Math.ceil(N * 1.2); // 20 % over-sample per MARSSIM rec.
}

// Posterior pass probability given current data:
// Use one-sample t-style: probability that true mean < DCGL_W given x̄, s, N.
// P_pass ≈ Φ( (DCGL − x̄) / (s/√N) ) but degraded for small N (use t).
function tCDFApprox(t: number, df: number): number {
  // Hill 1970 approximation, accurate enough for UI use
  if (df <= 0) return NaN;
  const x = df / (df + t * t);
  const a = 0.5 * df, b = 0.5;
  // incomplete beta via continued fraction (short)
  function betacf(x: number, a: number, b: number): number {
    const M = 100; let am = 1, bm = 1, az = 1;
    const qab = a + b, qap = a + 1, qam = a - 1;
    let bz = 1 - qab * x / qap;
    for (let m = 1; m <= M; m++) {
      const em = m, tm = 2 * m;
      const d1 = em * (b - em) * x / ((qam + tm) * (a + tm));
      const ap = az + d1 * am; const bp = bz + d1 * bm;
      const d2 = -(a + em) * (qab + em) * x / ((a + tm) * (qap + tm));
      const app = ap + d2 * az; const bpp = bp + d2 * bz;
      const aold = az; am = ap / bpp; bm = bp / bpp; az = app / bpp; bz = 1;
      if (Math.abs(az - aold) < 3e-7 * Math.abs(az)) break;
    }
    return az;
  }
  const lnBeta = (function lb(a: number, b: number) {
    function lg(x: number) {
      const cof = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
      let y = x, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp); let ser = 1.000000000190015;
      for (let j = 0; j < 6; j++) { y += 1; ser += cof[j] / y; }
      return -tmp + Math.log(2.5066282746310005 * ser / x);
    }
    return lg(a) + lg(b) - lg(a + b);
  })(a, b);
  const bt = Math.exp(a * Math.log(x) + b * Math.log(1 - x) - lnBeta);
  const Ix = x < (a + 1) / (a + b + 2) ? bt * betacf(x, a, b) / a : 1 - bt * betacf(1 - x, b, a) / b;
  return t < 0 ? 0.5 * Ix : 1 - 0.5 * Ix;
}

const card = "#0f1316";
const border = "rgba(255,255,255,0.08)";
const teal = "#00c8a0";
const gold = "#d4a843";
const danger = "#ef6b6b";
const muted = "rgba(255,255,255,0.78)";

export default function AdaptiveSurveyAdequacy() {
  const [, nav] = useLocation();
  const [n, setN] = useState("18");
  const [mean, setMean] = useState("3200");
  const [sd, setSd] = useState("800");
  const [dcgl, setDcgl] = useState("5000");
  const [sigmaB, setSigmaB] = useState("600");
  const [alpha, setAlpha] = useState("0.05");
  const [beta, setBeta] = useState("0.05");
  const [confTarget, setConfTarget] = useState("0.95");

  const out = useMemo(() => {
    const N = Math.max(2, parseInt(n) || 0);
    const xbar = parseFloat(mean) || 0;
    const s = Math.max(1e-6, parseFloat(sd) || 0);
    const D = parseFloat(dcgl) || 0;
    const sB = Math.max(1e-6, parseFloat(sigmaB) || 0);
    const a = Math.min(0.499, Math.max(0.001, parseFloat(alpha) || 0.05));
    const b = Math.min(0.499, Math.max(0.001, parseFloat(beta) || 0.05));
    const target = Math.min(0.999, Math.max(0.5, parseFloat(confTarget) || 0.95));

    // Combined uncertainty (survey + reference background)
    const sCombined = Math.sqrt(s * s + sB * sB);
    const delta = D - xbar;                      // headroom to DCGL
    const tStat = delta / (sCombined / Math.sqrt(N));
    const pPass = tCDFApprox(tStat, N - 1);      // posterior pass prob (one-sided)

    const dOverSigma = delta / sCombined;
    // MARSSIM N_min only meaningful when there is positive headroom (delta > 0).
    const Nmarssim = delta > 0 ? nMinMARSSIM(dOverSigma, a, b) : Infinity;

    // Additional N to reach target confidence (binary search, capped at 10 000).
    const N_CAP = 10000;
    let nAdd = 0;
    let nAddInfeasible = false;
    if (delta <= 0) {
      // Cannot fix a failed mean by sampling more; flag infeasible.
      nAdd = 0;
      nAddInfeasible = true;
    } else if (pPass < target) {
      let lo = 0, hi = N_CAP;
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        const t = delta / (sCombined / Math.sqrt(N + mid));
        const pp = tCDFApprox(t, N + mid - 1);
        if (pp >= target) hi = mid; else lo = mid;
      }
      nAdd = hi;
      if (nAdd >= N_CAP) nAddInfeasible = true;
    }

    return { sCombined, delta, tStat, pPass, dOverSigma, Nmarssim, nAdd, nAddInfeasible, N, N_CAP };
  }, [n, mean, sd, dcgl, sigmaB, alpha, beta, confTarget]);

  const verdict = !isFinite(out.pPass) ? "—"
    : out.delta <= 0 ? "FAIL — sample mean already exceeds DCGL; sampling more cannot fix this. Investigate / remediate."
    : out.nAddInfeasible ? `INFEASIBLE — > ${out.N_CAP.toLocaleString()} additional samples required to reach target confidence. Reduce variance or revisit DCGL assumptions.`
    : out.pPass >= 0.95 ? "STOP — survey passes at ≥ 95 % confidence"
    : out.pPass >= 0.5 ? `CONTINUE — collect ${out.nAdd} more sample(s)`
    : "REVIEW — large mean shift required, contamination likely";

  async function handlePrint(action: "print" | "email" = "print") {
    if (!(Number(n) > 0) || !(parseFloat(dcgl) > 0)) { toast.error("Enter sample count and DCGL_W before printing."); return; }
    const cfg: NuclearReportConfig = {
      title:    "MARSSIM Adaptive Survey Adequacy Assessment",
      subtitle: "Bayesian Stop-or-Continue Decision — NUREG-1575 §5.5.2.5",
      standard: "NUREG-1575 Rev.1 (MARSSIM) §5.5.2.5 · §8.3 · §8.4 · 10 CFR 20.1402 · ANSI N13.30",
      date: new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      inputs: [
        { label: "Current N (samples)",      value: n.toString() },
        { label: "Sample Mean (x̄)",          value: mean, unit: "dpm/100cm²" },
        { label: "Sample Std Dev (s)",        value: sd, unit: "dpm/100cm²" },
        { label: "DCGL_W",                   value: dcgl, unit: "dpm/100cm²" },
        { label: "Background Sigma (σ_B)",   value: sigmaB, unit: "dpm/100cm²" },
        { label: "α (Type I error)",          value: alpha },
        { label: "β (Type II error)",         value: beta },
        { label: "Confidence Target",         value: confTarget, unit: "%" },
      ],
      calcChain: [
        {
          step:    "Combined Standard Deviation",
          formula: "σ_combined = √(s² + σ_B²)",
          result:  `σ_combined = ${out.sCombined.toFixed(2)} dpm/100cm²`,
        },
        {
          step:    "Effect Size (Δ = headroom to DCGL)",
          formula: `Δ = DCGL − x̄ = ${dcgl} − ${mean}`,
          result:  `Δ = ${out.delta.toFixed(2)} dpm/100cm² (${out.delta > 0 ? "positive = headroom available" : "NEGATIVE = already exceeds DCGL"})`,
        },
        {
          step:    "Posterior Probability of Passing",
          formula: "P(pass) from t-distribution with T = Δ / σ_combined",
          result:  `T = ${out.tStat.toFixed(3)} · P(pass) = ${isFinite(out.pPass) ? `${(out.pPass * 100).toFixed(1)}%` : "—"}`,
        },
        {
          step:    "MARSSIM N_min Recomputation",
          formula: "N_min = [(z_α + z_β) × σ_combined / Δ]² per NUREG-1575 §5.5.2.5",
          result:  isFinite(out.Nmarssim) ? `N_min = ${out.Nmarssim} · Additional needed: ${out.nAddInfeasible ? `> ${out.N_CAP.toLocaleString()} (infeasible)` : out.nAdd.toString()}` : "Not calculable (Δ ≤ 0)",
        },
        {
          step:    "Δ/σ Relative Shift",
          formula: "Δ/σ = (DCGL − x̄) / σ_combined",
          result:  `${out.dOverSigma.toFixed(2)} σ (${out.dOverSigma >= 1 ? "well separated" : out.dOverSigma >= 0.5 ? "marginal" : "poor"})`,
        },
      ],
      results: [
        { label: "Posterior P(pass)",        value: isFinite(out.pPass) ? `${(out.pPass * 100).toFixed(1)}%` : "—",           status: out.pPass >= 0.95 ? "PASS" : out.pPass >= 0.5 ? "INFO" : "WARN" as const },
        { label: "Headroom to DCGL (Δ)",     value: `${out.delta.toFixed(1)} dpm/100cm²`,                                     status: out.delta > 0 ? "PASS" : "FAIL" as const },
        { label: "Combined σ",               value: `${out.sCombined.toFixed(1)} dpm/100cm²`,                                 status: "INFO" as const },
        { label: "Δ/σ Relative Shift",       value: out.dOverSigma.toFixed(2),                                                status: out.dOverSigma >= 1 ? "PASS" : out.dOverSigma >= 0.5 ? "INFO" : "WARN" as const },
        { label: "MARSSIM N_min",            value: isFinite(out.Nmarssim) ? out.Nmarssim.toString() : "∞ (Δ ≤ 0)",           status: out.nAdd === 0 ? "PASS" : out.nAddInfeasible ? "FAIL" : "WARN" as const },
        { label: "Additional Samples Needed",value: out.nAddInfeasible ? `> ${out.N_CAP.toLocaleString()} (infeasible)` : out.nAdd.toString(), status: out.nAdd === 0 ? "PASS" : out.nAddInfeasible ? "FAIL" : "WARN" as const },
        { label: "Recommendation",           value: verdict.split(" — ")[0] || verdict,                                       status: out.pPass >= 0.95 ? "PASS" : out.delta <= 0 ? "FAIL" : "WARN" as const },
      ],
      findings: [
        verdict,
        ...(out.delta <= 0 ? ["CRITICAL: Sample mean ≥ DCGL. This survey unit CANNOT pass regardless of additional sampling. Remediation required before final status survey."] : []),
        ...(out.nAddInfeasible ? [`INFEASIBLE: > ${out.N_CAP.toLocaleString()} additional samples required to achieve target confidence. Reduce measurement variance or revisit DCGL assumptions.`] : []),
        ...(out.pPass >= 0.95 ? ["Survey unit meets target confidence. Proceed to final WRS/Sign Test per NUREG-1575 §8.3–8.4 for regulatory clearance."] : []),
      ],
      references: [
        "NUREG-1575 Rev.1 (MARSSIM) §5.5.2.5 — Adaptive sampling: when to stop collecting data",
        "NUREG-1575 Rev.1 §8.3 — Sign Test methodology for Class 2/3 survey units",
        "NUREG-1575 Rev.1 §8.4 — Wilcoxon Rank-Sum Test for Class 1 survey units",
        "10 CFR 20.1402 — Radiological criteria for license termination (unrestricted use)",
        "ANSI N13.30 — Performance Criteria for Radiobioassay (instrument MDC methodology)",
        "Currie L.A. (1968) — Limits for qualitative detection and quantitative determination",
      ],
    };
    if (action === "print") openNuclearReport(cfg);
    else await emailCalcSheet(cfg);
  }

  const verdictColor = !isFinite(out.pPass) ? muted
    : out.delta <= 0 ? danger
    : out.pPass >= 0.95 ? teal
    : out.pPass >= 0.5 ? gold
    : danger;

  return (
    <>
      <SiteMeta
        title="Adaptive Survey Adequacy — MARSSIM Stop-or-Continue | Kojie"
        description="Posterior pass probability and additional-N recommendation for MARSSIM Final Status Surveys. Stop sampling when you've already won; collect only the swipes that move the dial."
        canonical="https://kojie.works/kojie-tools/adaptive-survey-adequacy"
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[13px] font-mono uppercase tracking-widest"
               style={{ borderColor: `${teal}55`, color: teal, background: `${teal}11` }}>
            <BarChart2 className="w-3 h-3" /> Hot Cell Math · Innovation Series
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">Adaptive Survey Adequacy</h1>
          <p className="text-muted-foreground max-w-3xl leading-relaxed">
            MARSSIM tells you N_min before you start. This tells you when to stop. After each batch of measurements, we compute the
            posterior probability that the survey unit will pass FSS and the smallest additional N to reach your target confidence —
            so you don't burn budget collecting samples you don't need.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-2xl p-5 space-y-4" style={{ background: card, border: `1px solid ${border}` }}>
            <h2 className="font-bold text-foreground flex items-center gap-2"><Calculator className="w-4 h-4" /> Current survey state</h2>
            {[
              { lbl: "N collected", v: n, set: setN, hint: "Direct + smear measurements in this survey unit so far" },
              { lbl: "Sample mean (dpm/100cm²)", v: mean, set: setMean },
              { lbl: "Sample SD (dpm/100cm²)", v: sd, set: setSd },
              { lbl: "DCGL_W (dpm/100cm²)", v: dcgl, set: setDcgl, hint: "10 CFR 20.1402 25 mrem/yr-equivalent" },
              { lbl: "Background SD σ_b", v: sigmaB, set: setSigmaB, hint: "From your designated reference area" },
              { lbl: "α (Type-I error)", v: alpha, set: setAlpha },
              { lbl: "β (Type-II error)", v: beta, set: setBeta },
              { lbl: "Target stopping confidence", v: confTarget, set: setConfTarget, hint: "0.95 = stop when ≥ 95 % pass-probable" },
            ].map(f => (
              <label key={f.lbl} className="block">
                <span className="text-xs text-muted-foreground font-mono uppercase">{f.lbl}</span>
                <input type="number" step="any" value={f.v} onChange={e => f.set(e.target.value)}
                  className="mt-1 w-full bg-background/60 border rounded-lg px-3 py-2 text-sm text-foreground" style={{ borderColor: border }} />
                {f.hint && <span className="text-[13px] text-muted-foreground/70">{f.hint}</span>}
              </label>
            ))}
          </div>

          <div className="rounded-2xl p-5 space-y-4" style={{ background: card, border: `1px solid ${teal}33` }}>
            <h2 className="font-bold text-foreground flex items-center gap-2" style={{ color: teal }}>
              <CheckCircle2 className="w-4 h-4" /> Adequacy verdict
            </h2>
            <div className="p-4 rounded-xl border" style={{ borderColor: `${verdictColor}55`, background: `${verdictColor}11` }}>
              <div className="text-[13px] font-mono uppercase tracking-widest" style={{ color: muted }}>Recommendation</div>
              <div className="text-lg font-bold mt-1" style={{ color: verdictColor }}>{verdict}</div>
              <button onClick={() => handlePrint()} className="mt-3 flex items-center gap-1 text-xs bg-background/40 border px-3 py-1.5 rounded-lg hover:bg-background/60 w-fit" style={{ borderColor: border, color: muted }}>
                <Printer className="w-3 h-3" /> Print Calc Sheet
              </button>
              <button onClick={() => handlePrint("email")} className="mt-1 flex items-center gap-1 text-xs bg-blue-600/20 border border-blue-500/30 text-blue-300 px-3 py-1.5 rounded-lg hover:bg-blue-600/30 w-fit">
                ✉ Email Calc Sheet
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { l: "Posterior P(pass)", v: isFinite(out.pPass) ? `${(out.pPass * 100).toFixed(1)} %` : "—", c: teal },
                { l: "Headroom to DCGL", v: `${out.delta.toFixed(0)} dpm/100cm²`, c: out.delta > 0 ? gold : danger },
                { l: "Combined σ", v: `${out.sCombined.toFixed(0)} dpm/100cm²`, c: muted },
                { l: "Δ / σ relative shift", v: out.dOverSigma.toFixed(2), c: gold },
                { l: "MARSSIM N_min recompute", v: isFinite(out.Nmarssim) ? out.Nmarssim.toString() : "∞ (Δ ≤ 0)", c: out.delta > 0 ? muted : danger },
                { l: "Additional samples needed", v: out.nAddInfeasible ? `> ${out.N_CAP.toLocaleString()} (infeasible)` : out.nAdd.toString(), c: out.nAddInfeasible ? danger : out.nAdd === 0 ? teal : gold },
              ].map(s => (
                <div key={s.l} className="p-3 rounded-lg bg-background/40 border" style={{ borderColor: border }}>
                  <div className="text-[13px] font-mono uppercase" style={{ color: muted }}>{s.l}</div>
                  <div className="text-sm font-mono font-bold mt-0.5" style={{ color: s.c }}>{s.v}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${border}` }}>
          <h3 className="font-bold text-foreground flex items-center gap-2"><AlertTriangle className="w-4 h-4" style={{ color: gold }} /> Honesty & limits</h3>
          <ul className="text-xs text-muted-foreground space-y-1.5 list-disc list-inside leading-relaxed">
            <li>One-sided t-test against DCGL_W; assumes approximately normal residuals after background subtraction.</li>
            <li>For non-parametric / Wilcoxon Rank Sum surveys, use the WRS Test page for the actual pass/fail; this page provides the <em>stopping rule</em>, not the FSS test of record.</li>
            <li>Sequential testing inflates Type-I error if the stopping criterion is treated as a hypothesis test. Use the target confidence as a planning aid, then execute the formal MARSSIM test on the locked dataset.</li>
          </ul>
        </div>

        <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${border}` }}>
          <h3 className="font-bold text-foreground flex items-center gap-2"><BookOpen className="w-4 h-4" style={{ color: gold }} /> Citations</h3>
          <p className="text-xs text-muted-foreground font-mono leading-relaxed">
            NUREG-1575 (MARSSIM) §5.5.2.5 (sample size) · §8.3 (Sign Test) · §8.4 (WRS) ·
            10 CFR 20.1402 (unrestricted release) · ANSI N13.30 (instrument MDC)
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <button onClick={() => nav("/wrs-calculator")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>WRS Calculator →</button>
            <button onClick={() => nav("/sample-size-calculator")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>Sample Size →</button>
            <button onClick={() => nav("/hot-cell-decommissioning")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>Hot Cell Hub →</button>
          </div>
        </div>
      </div>
    </>
  );
}
