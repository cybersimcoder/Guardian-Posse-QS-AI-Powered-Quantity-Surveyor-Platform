import { useState, useEffect } from "react";
import { BarChart2, CheckCircle2, AlertTriangle, Info, ChevronDown, FlaskConical } from "lucide-react";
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

function parseValues(raw: string): number[] {
  return raw.split(/[\s,\n]+/).map(s => s.trim()).filter(s => s !== "").map(Number).filter(n => !isNaN(n));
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

// ── WRS Test ─────────────────────────────────────────────────────────────────
function wrsStatAndCritical(background: number[], survey: number[]) {
  const n = background.length;
  const m = survey.length;
  if (n < 1 || m < 1) return null;

  const all = [
    ...background.map(v => ({ v, type: "B" })),
    ...survey.map(v => ({ v, type: "S" })),
  ].sort((a, b) => a.v - b.v || (a.type === "B" ? -1 : 1));

  const ranked: { v: number; type: string; rank: number }[] = [];
  let i = 0;
  while (i < all.length) {
    let j = i;
    while (j < all.length && all[j].v === all[i].v) j++;
    const midRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) ranked.push({ ...all[k], rank: midRank });
    i = j;
  }

  const W_s = ranked.filter(r => r.type === "S").reduce((s, r) => s + r.rank, 0);
  const N = n + m;
  const mu_W = m * (N + 1) / 2;
  const ties: Record<number, number> = {};
  for (const r of all) ties[r.v] = (ties[r.v] || 0) + 1;
  const tieCorrection = Object.values(ties).reduce((s, t) => s + (t ** 3 - t), 0);
  const sigma2_W = n * m / 12 * (N + 1 - tieCorrection / (N * (N - 1)));
  const sigma_W = Math.sqrt(sigma2_W);
  const Z = (W_s - mu_W) / sigma_W;
  const Z_critical = 1.645;
  const W_critical = mu_W + Z_critical * sigma_W;
  const pValue = 1 - normCDF(Z);
  const pass = W_s <= W_critical;

  return { W_s, W_critical, Z, Z_critical, mu_W, sigma_W, pass, pValue, n, m, N };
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
  if (nEff === 0) return null;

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
  const [wrsDcglRaw, setWrsDcglRaw] = useState(params.dcglw ?? "");
  const [showWrsDetails, setShowWrsDetails] = useState(false);
  const [wrsDcglBridge, setWrsDcglBridge] = useState(() => bridgeDcgl.load());

  // Sign Test state
  const [signMeasRaw,  setSignMeasRaw]  = useState(params.measurements ?? "1820 2340 980 1540 3200 760 1100 4100 2800 1650 890 2100 1380 960 3700 1240 2650 1480 820 1720");
  const [signDcglRaw,  setSignDcglRaw]  = useState(params.dcglw ?? "5000");
  const [showSignDetails, setShowSignDetails] = useState(false);
  const [dcglBridge, setDcglBridge] = useState(() => bridgeDcgl.load());

  // WRS calculation
  const bg     = parseValues(bgRaw);
  const sv     = parseValues(svRaw);
  const wrsResult = bg.length >= 3 && sv.length >= 3 ? wrsStatAndCritical(bg, sv) : null;
  const bgStats   = stats(bg);
  const svStats   = stats(sv);

  // WRS DCGL / EMC
  const wrsDcglW   = Number(wrsDcglRaw) || 0;
  const wrsDcglEmc = wrsDcglW * 3;
  const wrsEmcViolations = wrsDcglW > 0 ? sv.filter(v => v > wrsDcglEmc) : [];
  const wrsDcglViolations = wrsDcglW > 0 ? sv.filter(v => v > wrsDcglW) : [];

  // Sign Test calculation
  const signMeas  = parseValues(signMeasRaw);
  const signDcglW = Number(signDcglRaw) || 0;
  const signResult = signMeas.length >= 4 && signDcglW > 0 ? signTest(signMeas, signDcglW) : null;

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

  const tabCls = (t: string) => `px-5 py-2.5 rounded-lg text-sm font-bold transition-all border ${
    activeTest === t
      ? "bg-primary/10 border-primary/30 text-primary shadow-[0_0_12px_rgba(0,255,200,0.08)]"
      : "bg-card border-border text-muted-foreground hover:text-foreground hover:border-primary/20"
  }`;

  return (
    <>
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
                    DCGL_W <span className="text-muted-foreground font-normal">(optional — enables EMC check)</span>
                  </h2>
                  <input
                    type="number"
                    value={wrsDcglRaw}
                    onChange={e => setWrsDcglRaw(e.target.value)}
                    placeholder="e.g. 5000 — leave blank to skip EMC"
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
                      Reference (Background) Measurements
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
                              ? "Survey unit statistically indistinguishable from background (α = 0.05)"
                              : "Survey unit significantly elevated above background — remediation required"}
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
                    inputs={{ bg: bgRaw.trim(), sv: svRaw.trim() }}
                    outputs={{ pass: wrsResult.pass, Ws: wrsResult.W_s, Wcrit: wrsResult.W_critical, pValue: wrsResult.pValue, n: wrsResult.n, m: wrsResult.m, ...(wrsEngNote ? { engineeringNote: wrsEngNote } : {}) }}
                    resultSummary={`WRS ${wrsResult.pass ? "PASS" : "FAIL"} — p=${wrsResult.pValue.toFixed(4)}`}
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
                          { label: "Governing standard", value: "NUREG-1575 Chapter 9" },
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
                        ✓ All {sv.length} survey readings are below DCGL_EMC. No individual EMC exceedances detected.
                        {wrsDcglViolations.length > 0 && ` Note: ${wrsDcglViolations.length} reading(s) exceed DCGL_W — the WRS test governs clearance, not individual comparison.`}
                      </p>
                    )}
                  </div>
                )}

                <div className="p-4 bg-card border border-border/60 rounded-xl text-center space-y-2">
                  <p className="text-xs text-muted-foreground">Manage survey units, run WRS tests automatically, and generate NRC-ready reports</p>
                  <a href={PLATFORM_URL} className="inline-block px-4 py-2 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-bold hover:bg-primary/20 transition-colors">
                    Try Kojie Full Platform →
                  </a>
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
                  <p>The <strong>Wilcoxon Rank Sum (WRS) test</strong> is the primary statistical test for Class 1 MARSSIM Final Status Surveys. It determines whether a survey unit's measurements are statistically indistinguishable from background — the key requirement for FSS clearance under NUREG-1575.</p>
                  <h3>Why WRS Instead of a t-Test?</h3>
                  <p>Radiological measurements are often log-normally distributed and contain outliers. The WRS is non-parametric and robust to these conditions. MARSSIM (NUREG-1575) specifies it as the standard clearance test for Class 1 survey units.</p>
                  <h3>Test Procedure</h3>
                  <ul>
                    <li>Combine background (R) and survey (S) measurements into one dataset</li>
                    <li>Rank all measurements lowest to highest (midranks for ties)</li>
                    <li>W_s = sum of ranks assigned to survey unit measurements</li>
                    <li>Compare W_s to the critical value W_α at α = 0.05</li>
                    <li>PASS if W_s ≤ W_critical; FAIL if W_s {`>`} W_critical</li>
                  </ul>
                  <h3>References</h3>
                  <ul>
                    <li>NUREG-1575, Rev. 1 — MARSSIM, Chapter 9 (Statistical Testing)</li>
                    <li>NUREG-1757, Vol. 2 — Consolidated Decommissioning Guidance</li>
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
                  !signResult ? "bg-card border-border" :
                  signResult.pass ? "bg-primary/5 border-primary/30" : "bg-red-500/5 border-red-500/20"
                }`}>
                  {!signResult ? (
                    <div className="text-center text-muted-foreground py-6">
                      <FlaskConical className="w-10 h-10 mx-auto mb-3 opacity-30" />
                      <p className="text-sm">Enter DCGL_W and at least 4 measurements to run the Sign Test</p>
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
    </>
  );
}
