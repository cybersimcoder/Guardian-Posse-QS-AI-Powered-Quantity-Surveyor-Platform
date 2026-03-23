import { useState } from "react";
import { BarChart2, Plus, Trash2, CheckCircle2, AlertTriangle, Info, ChevronDown } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

function parseValues(raw: string): number[] {
  return raw.split(/[\s,\n]+/).map(s => s.trim()).filter(s => s !== "").map(Number).filter(n => !isNaN(n));
}

// WRS critical values (one-sided, alpha=0.05) from MARSSIM Table 5.3
// For n background, m survey: W_alpha at alpha=0.05 one-sided
// Approximate using normal approximation for large samples
function wrsStatAndCritical(background: number[], survey: number[]) {
  const n = background.length; // reference
  const m = survey.length;    // survey
  if (n < 1 || m < 1) return null;

  // Combined and rank
  const all = [
    ...background.map(v => ({ v, type: "B" })),
    ...survey.map(v => ({ v, type: "S" })),
  ].sort((a, b) => a.v - b.v || (a.type === "B" ? -1 : 1));

  // Assign ranks (handle ties with midrank)
  const ranked: { v: number; type: string; rank: number }[] = [];
  let i = 0;
  while (i < all.length) {
    let j = i;
    while (j < all.length && all[j].v === all[i].v) j++;
    const midRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) ranked.push({ ...all[k], rank: midRank });
    i = j;
  }

  // W_s = sum of ranks of survey units
  const W_s = ranked.filter(r => r.type === "S").reduce((s, r) => s + r.rank, 0);

  // Expected value and variance under H0
  const N = n + m;
  const mu_W = m * (N + 1) / 2;
  // Tie correction
  const ties: Record<number, number> = {};
  for (const r of all) ties[r.v] = (ties[r.v] || 0) + 1;
  const tieCorrection = Object.values(ties).reduce((s, t) => s + (t ** 3 - t), 0);
  const sigma2_W = n * m / 12 * (N + 1 - tieCorrection / (N * (N - 1)));
  const sigma_W = Math.sqrt(sigma2_W);

  // Z statistic
  const Z = (W_s - mu_W) / sigma_W;

  // Critical value at alpha=0.05 one-sided (MARSSIM Table 5.3)
  // Z_0.05 = 1.645
  const Z_critical = 1.645;
  const W_critical = mu_W + Z_critical * sigma_W;

  // Pass if W_s <= W_critical (survey not significantly above background)
  const pass = W_s <= W_critical;

  return { W_s, W_critical, Z, Z_critical, mu_W, sigma_W, pass, n, m, N };
}

export default function WrsCalculator() {
  const [bgRaw, setBgRaw] = useState("118 124 131 138 122 135 127 142 119 133");
  const [svRaw, setSvRaw] = useState("129 141 136 152 127 144 138 148 131 140");
  const [showDetails, setShowDetails] = useState(false);

  const bg = parseValues(bgRaw);
  const sv = parseValues(svRaw);
  const result = bg.length >= 3 && sv.length >= 3 ? wrsStatAndCritical(bg, sv) : null;

  const bgStats = bg.length > 0 ? {
    n: bg.length,
    min: Math.min(...bg).toFixed(1),
    max: Math.max(...bg).toFixed(1),
    mean: (bg.reduce((s, v) => s + v, 0) / bg.length).toFixed(1),
  } : null;

  const svStats = sv.length > 0 ? {
    n: sv.length,
    min: Math.min(...sv).toFixed(1),
    max: Math.max(...sv).toFixed(1),
    mean: (sv.reduce((s, v) => s + v, 0) / sv.length).toFixed(1),
  } : null;

  return (
    <>
      <SiteMeta
        title="MARSSIM Wilcoxon Rank Sum Test Calculator | WRS Calculator | Kojie AI"
        description="Free MARSSIM Wilcoxon Rank Sum (WRS) test calculator for nuclear decommissioning. Enter background and survey unit measurements to get instant pass/fail determination per NRC MARSSIM NUREG-1575 methodology."
        keywords="Wilcoxon rank sum test calculator, MARSSIM WRS test, nuclear decommissioning statistics, MARSSIM survey unit clearance, NRC NUREG-1575, final status survey calculator, radiation survey statistics"
      />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">

        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <BarChart2 className="w-3.5 h-3.5" />
            Free Tool · No Login Required
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">MARSSIM WRS Test Calculator</h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl">
            Run the <strong className="text-foreground">Wilcoxon Rank Sum (WRS) test</strong> as specified in NUREG-1575 (MARSSIM, Rev. 1). Determine if your survey unit measurements are statistically indistinguishable from background — the key test for FSS clearance.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="space-y-5">
            {/* Background */}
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
                placeholder="Enter background measurements separated by spaces, commas, or new lines&#10;e.g.: 120 135 142 118 155 129 140&#10;&#10;Minimum 3 values required"
                rows={5}
                className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground font-mono resize-none placeholder:text-muted-foreground/50"
              />
              {bgStats && (
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "Min", value: bgStats.min },
                    { label: "Mean", value: bgStats.mean },
                    { label: "Max", value: bgStats.max },
                  ].map(s => (
                    <div key={s.label} className="text-center p-2 bg-background/40 rounded-lg">
                      <p className="text-[10px] text-muted-foreground">{s.label}</p>
                      <p className="text-sm font-mono text-foreground">{s.value}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Survey Unit */}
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
                placeholder="Enter survey unit measurements&#10;e.g.: 138 151 127 144 160 133 148&#10;&#10;Minimum 3 values required"
                rows={5}
                className="w-full bg-background/60 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground font-mono resize-none placeholder:text-muted-foreground/50"
              />
              {svStats && (
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "Min", value: svStats.min },
                    { label: "Mean", value: svStats.mean },
                    { label: "Max", value: svStats.max },
                  ].map(s => (
                    <div key={s.label} className="text-center p-2 bg-background/40 rounded-lg">
                      <p className="text-[10px] text-muted-foreground">{s.label}</p>
                      <p className="text-sm font-mono text-foreground">{s.value}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Results */}
          <div className="space-y-4">
            {/* Sample size warning */}
            {(bg.length > 0 && bg.length < 3) || (sv.length > 0 && sv.length < 3) ? (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-orange-500/5 border border-orange-500/20 text-xs text-orange-400">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>MARSSIM requires a minimum of 3 measurements in each group. Add more values to run the WRS test. Per NUREG-1575, sample sizes are typically determined during survey design based on desired α and β errors.</span>
              </div>
            ) : null}

            {/* Result card */}
            <div className={`rounded-2xl p-6 border ${
              !result ? "bg-card border-border" :
              result.pass ? "bg-primary/5 border-primary/30" : "bg-red-500/5 border-red-500/20"
            }`}>
              {!result ? (
                <div className="text-center text-muted-foreground py-6">
                  <BarChart2 className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  <p className="text-sm">Enter at least 3 background and 3 survey measurements to run the WRS test</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    {result.pass ? (
                      <CheckCircle2 className="w-10 h-10 text-primary shrink-0" />
                    ) : (
                      <AlertTriangle className="w-10 h-10 text-red-400 shrink-0" />
                    )}
                    <div>
                      <p className={`text-3xl font-display font-bold ${result.pass ? "text-primary" : "text-red-400"}`}>
                        {result.pass ? "PASS" : "FAIL"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {result.pass
                          ? "Survey unit statistically indistinguishable from background (α = 0.05)"
                          : "Survey unit significantly elevated above background — remediation required"}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-border/40">
                    {[
                      { label: "n (Background)", value: `${result.n} measurements` },
                      { label: "m (Survey Unit)", value: `${result.m} measurements` },
                      { label: "N (Combined)", value: result.N },
                      { label: "W_s (Test Statistic)", value: result.W_s.toFixed(2) },
                      { label: "W_critical (α = 0.05)", value: result.W_critical.toFixed(2), color: "text-secondary" },
                      { label: "Z-score", value: result.Z.toFixed(3) },
                      { label: "Z_critical", value: "1.645 (one-sided, α = 0.05)" },
                      { label: "Test Result", value: result.pass ? `W_s (${result.W_s.toFixed(1)}) ≤ W_crit (${result.W_critical.toFixed(1)})` : `W_s (${result.W_s.toFixed(1)}) > W_crit (${result.W_critical.toFixed(1)})`, color: result.pass ? "text-primary" : "text-red-400" },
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

            {/* CTA */}
            <div className="p-4 bg-card border border-border/60 rounded-xl text-center space-y-2">
              <p className="text-xs text-muted-foreground">Manage survey units, run WRS tests automatically, and generate NRC-ready reports</p>
              <a
                href="https://guardian-posse.replit.app"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block px-4 py-2 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-bold hover:bg-primary/20 transition-colors"
              >
                Try Kojie AI Full Platform →
              </a>
            </div>
          </div>
        </div>

        {/* Methodology */}
        <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="w-full flex items-center justify-between text-left"
          >
            <h2 className="font-bold text-foreground flex items-center gap-2"><Info className="w-4 h-4 text-primary" /> How the WRS Test Works (MARSSIM Methodology)</h2>
            <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${showDetails ? "rotate-180" : ""}`} />
          </button>
          {showDetails && (
            <div className="prose-custom space-y-4 pt-2 border-t border-border">
              <p>The <strong>Wilcoxon Rank Sum (WRS) test</strong> is the primary statistical test used in MARSSIM Final Status Surveys to determine whether a survey unit's radiological measurements are statistically indistinguishable from background levels.</p>
              <h3>Why WRS and Not a t-Test?</h3>
              <p>The WRS test is a non-parametric test — it doesn't assume a normal distribution. Radiological measurements in decommissioning surveys are often log-normally distributed and may include outliers. The WRS test is robust to these conditions, which is why MARSSIM (NUREG-1575) specifies it as the standard clearance test.</p>
              <h3>Test Procedure</h3>
              <ul>
                <li>Combine all background (R) and survey (S) measurements into one dataset</li>
                <li>Rank all measurements from lowest to highest (midranks for ties)</li>
                <li>Compute W_s = sum of ranks assigned to survey unit measurements</li>
                <li>Compare W_s to the critical value W_α at the specified Type I error rate (α = 0.05)</li>
                <li>If W_s ≤ W_critical → PASS (survey unit cleared for unrestricted release)</li>
                <li>If W_s {">"} W_critical → FAIL (survey unit not cleared; requires further investigation or remediation)</li>
              </ul>
              <h3>Sample Size Requirements</h3>
              <p>MARSSIM specifies minimum sample sizes based on the desired Type I (α) and Type II (β) error rates, and the minimum detectable concentration (MDC). The survey design must be completed before data collection to ensure adequate statistical power. This calculator uses α = 0.05 (5% false positive rate) per MARSSIM Table 5.3.</p>
              <h3>Sign Test vs. WRS Test</h3>
              <p>MARSSIM also specifies the Sign test as an alternative when only a few measurements exceed the DCGL. For Class 1 survey units, the WRS test is typically required. For Class 2 and Class 3 areas, the Sign test may be sufficient. Kojie AI automatically selects the appropriate test based on survey unit classification.</p>
              <h3>References</h3>
              <ul>
                <li>NUREG-1575, Rev. 1 — MARSSIM, Chapter 5 (Data Analysis and Reporting)</li>
                <li>NUREG-1757, Vol. 2 — Consolidated Decommissioning Guidance</li>
                <li>EPA 402-R-20-001 — MARSAME Manual</li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
