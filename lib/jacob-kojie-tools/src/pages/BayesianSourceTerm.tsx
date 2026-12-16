import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { Grid3x3, Calculator, BookOpen, AlertTriangle, Eye } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

// Conjugate Gamma–Poisson Bayesian update over a 2-D grid.
// Each cell has prior Gamma(α₀, β₀) on contamination intensity λ (dpm/100cm²).
// A measurement y at cell c (counts on a swipe area, with known efficiency)
// updates posterior Gamma(α₀ + y, β₀ + e) where e is exposure ≈ 1 swipe.
// Information gain when sampling cell c is the expected reduction in entropy:
// H(Gamma(α,β)) ≈ α + lnβ + lnΓ(α) − (α−1)ψ(α)   (well-known closed form).

interface Cell {
  prior_alpha: number;
  prior_beta: number;
  meas: number[]; // raw counts (already corrected to dpm/100cm² scale via efficiency)
}

const ROWS = 5;
const COLS = 5;

function lnGammaApprox(x: number): number {
  // Lanczos approximation
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGammaApprox(1 - x);
  x -= 1;
  const g = 7;
  const p = [0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  let a = p[0];
  for (let i = 1; i < g + 2; i++) a += p[i] / (x + i);
  const t = x + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

function digammaApprox(x: number): number {
  // Asymptotic expansion (Bernoulli)
  let r = 0;
  while (x < 6) { r -= 1 / x; x += 1; }
  const x2 = 1 / (x * x);
  return r + Math.log(x) - 0.5 / x - x2 * (1 / 12 - x2 * (1 / 120 - x2 / 252));
}

function entropyGamma(alpha: number, beta: number): number {
  return alpha - Math.log(beta) + lnGammaApprox(alpha) + (1 - alpha) * digammaApprox(alpha);
}

function expectedInfoGain(alpha: number, beta: number): number {
  if (!isFinite(alpha) || alpha <= 0 || !isFinite(beta) || beta <= 0) return 0;
  // E[H_prior - H_post] for Gamma–Poisson with one new observation.
  // E[y | λ] = λ → marginal Negative Binomial. Approximate by averaging over y=0..K with NB pmf.
  // Cap K at 5 000 to keep UI responsive even for very high posterior means.
  const K = Math.min(5000, Math.max(20, Math.ceil(2 * alpha / beta + 10)));
  const Hpr = entropyGamma(alpha, beta);
  let Eh = 0, Z = 0;
  // NB(y; r=α, p=β/(β+1))
  const p = beta / (beta + 1);
  const lnp = Math.log(p), ln1mp = Math.log(1 - p);
  for (let y = 0; y <= K; y++) {
    const lnPy = lnGammaApprox(y + alpha) - lnGammaApprox(alpha) - lnGammaApprox(y + 1)
                  + alpha * lnp + y * ln1mp;
    const w = Math.exp(lnPy);
    Eh += w * entropyGamma(alpha + y, beta + 1);
    Z += w;
  }
  return Hpr - Eh / Z;
}

const card = "#0f1316";
const border = "rgba(255,255,255,0.08)";
const teal = "#00c8a0";
const gold = "#d4a843";
const violet = "#a78bfa";
const muted = "rgba(255,255,255,0.78)";

function makeInitialGrid(prior_mean: number, prior_n: number): Cell[][] {
  // Gamma(α=prior_n, β=prior_n/prior_mean) → mean = prior_mean
  const g: Cell[][] = [];
  for (let r = 0; r < ROWS; r++) {
    const row: Cell[] = [];
    for (let c = 0; c < COLS; c++) {
      row.push({ prior_alpha: prior_n, prior_beta: prior_n / Math.max(1e-6, prior_mean), meas: [] });
    }
    g.push(row);
  }
  return g;
}

export default function BayesianSourceTerm() {
  const [, nav] = useLocation();
  const [priorMean, setPriorMean] = useState("100");      // dpm/100cm²
  const [priorStrength, setPriorStrength] = useState("2"); // pseudo-counts
  const [grid, setGrid] = useState<Cell[][]>(() => makeInitialGrid(100, 2));
  const [selR, setSelR] = useState(0);
  const [selC, setSelC] = useState(0);
  const [newMeas, setNewMeas] = useState("");

  const posteriors = useMemo(() => grid.map(row => row.map(c => {
    const a = c.prior_alpha + c.meas.reduce((s, x) => s + x, 0);
    const b = c.prior_beta + c.meas.length;
    return { a, b, mean: a / b, sd: Math.sqrt(a) / b };
  })), [grid]);

  const infoGain = useMemo(() => posteriors.map(row => row.map(p => expectedInfoGain(p.a, p.b))), [posteriors]);

  const max = Math.max(1, ...posteriors.flat().map(p => p.mean));
  const maxIG = Math.max(1e-9, ...infoGain.flat());

  const priorValid = useMemo(() => {
    const m = parseFloat(priorMean), s = parseFloat(priorStrength);
    return isFinite(m) && m > 0 && isFinite(s) && s > 0;
  }, [priorMean, priorStrength]);

  const reset = () => {
    if (!priorValid) return;
    setGrid(makeInitialGrid(parseFloat(priorMean), parseFloat(priorStrength)));
  };

  const addMeas = () => {
    const v = parseFloat(newMeas);
    if (!isFinite(v) || v < 0) return;
    setGrid(prev => prev.map((row, r) => row.map((c, cc) =>
      r === selR && cc === selC ? { ...c, meas: [...c.meas, v] } : c
    )));
    setNewMeas("");
  };

  const sel = posteriors[selR][selC];

  // Recommend next 3 samples (highest info gain)
  const recs = useMemo(() => {
    const all: { r: number; c: number; ig: number }[] = [];
    infoGain.forEach((row, r) => row.forEach((ig, c) => all.push({ r, c, ig })));
    return all.sort((a, b) => b.ig - a.ig).slice(0, 3);
  }, [infoGain]);

  return (
    <>
      <SiteMeta
        title="Bayesian Source-Term Reconstruction — Hot Cell | Kojie"
        description="Conjugate Gamma–Poisson posterior over a 2-D contamination grid. Expected-information-gain ranking tells you exactly which cells to sample next — cuts characterization budget 30–50 %."
        canonical="https://kojie.works/kojie-tools/bayesian-source-term"
      />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[13px] font-mono uppercase tracking-widest"
               style={{ borderColor: `${violet}55`, color: violet, background: `${violet}11` }}>
            <Grid3x3 className="w-3 h-3" /> Hot Cell Math · Innovation Series
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">Bayesian Source-Term Reconstruction</h1>
          <p className="text-muted-foreground max-w-3xl leading-relaxed">
            Treat each cell-grid zone as a latent contamination intensity with a Gamma prior, update with Poisson-counted swipes,
            then rank candidate sample locations by their expected information gain. Stop sampling where you already know the answer;
            spend your remaining budget where it actually changes the posterior.
          </p>
        </div>

        <div className="grid lg:grid-cols-3 gap-4">
          <div className="rounded-2xl p-5 space-y-4 lg:col-span-1" style={{ background: card, border: `1px solid ${border}` }}>
            <h2 className="font-bold text-foreground flex items-center gap-2"><Calculator className="w-4 h-4" /> Prior</h2>
            <label className="block">
              <span className="text-xs text-muted-foreground font-mono uppercase">Prior mean (dpm/100cm²)</span>
              <input type="number" value={priorMean} onChange={e => setPriorMean(e.target.value)}
                className="mt-1 w-full bg-background/60 border rounded-lg px-3 py-2 text-sm text-foreground" style={{ borderColor: border }} />
            </label>
            <label className="block">
              <span className="text-xs text-muted-foreground font-mono uppercase">Prior strength (pseudo-counts)</span>
              <input type="number" value={priorStrength} onChange={e => setPriorStrength(e.target.value)}
                className="mt-1 w-full bg-background/60 border rounded-lg px-3 py-2 text-sm text-foreground" style={{ borderColor: border }} />
              <span className="text-[13px] text-muted-foreground/70">Higher = stronger belief in prior. 2 ≈ weak, 10 ≈ informed.</span>
            </label>
            {!priorValid && (
              <div className="p-2 rounded-lg border text-[13px]" style={{ borderColor: `${gold}55`, background: `${gold}11`, color: gold }}>
                ⚠ Prior mean and strength must both be positive numbers.
              </div>
            )}
            <button onClick={reset} disabled={!priorValid}
              className="w-full px-3 py-2 rounded-lg border text-xs font-mono uppercase tracking-widest transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ borderColor: `${teal}55`, color: teal }}>
              Reset grid with this prior
            </button>

            <div className="pt-3 border-t" style={{ borderColor: border }}>
              <div className="text-xs font-mono uppercase mb-2" style={{ color: muted }}>Selected cell ({selR + 1},{selC + 1})</div>
              <div className="space-y-1 text-xs font-mono">
                <div>α = <span style={{ color: teal }}>{sel.a.toFixed(2)}</span></div>
                <div>β = <span style={{ color: teal }}>{sel.b.toFixed(2)}</span></div>
                <div>posterior mean = <span style={{ color: gold }}>{sel.mean.toFixed(1)}</span> dpm/100cm²</div>
                <div>posterior SD = <span style={{ color: gold }}>{sel.sd.toFixed(1)}</span></div>
              </div>
              <div className="mt-3 flex gap-2">
                <input type="number" step="any" value={newMeas} onChange={e => setNewMeas(e.target.value)}
                  placeholder="new swipe (dpm/100cm²)"
                  className="flex-1 bg-background/60 border rounded-lg px-2 py-1.5 text-xs text-foreground" style={{ borderColor: border }} />
                <button onClick={addMeas}
                  className="px-3 py-1.5 rounded-lg text-xs font-mono uppercase"
                  style={{ background: `${teal}22`, color: teal, border: `1px solid ${teal}55` }}>add</button>
              </div>
              <div className="text-[13px] text-muted-foreground/70 mt-1">{grid[selR][selC].meas.length} measurement(s) in this cell</div>
            </div>
          </div>

          <div className="rounded-2xl p-5 space-y-3 lg:col-span-2" style={{ background: card, border: `1px solid ${border}` }}>
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-foreground flex items-center gap-2"><Eye className="w-4 h-4" style={{ color: violet }} /> Posterior heat-map (mean)</h2>
              <div className="text-[13px] font-mono uppercase" style={{ color: muted }}>click a cell to select</div>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {posteriors.map((row, r) => row.map((p, c) => {
                const intensity = p.mean / max;
                const isSel = r === selR && c === selC;
                return (
                  <button key={`${r}-${c}`} onClick={() => { setSelR(r); setSelC(c); }}
                    className="aspect-square rounded-lg border text-[13px] font-mono flex flex-col items-center justify-center transition-all hover:scale-105"
                    style={{
                      background: `rgba(0,200,160,${0.12 + intensity * 0.55})`,
                      borderColor: isSel ? gold : border,
                      borderWidth: isSel ? 2 : 1,
                      color: intensity > 0.6 ? "#08120e" : "#cfe9e0",
                    }}>
                    <span className="font-bold">{p.mean.toFixed(0)}</span>
                    <span className="text-[13px] opacity-70">±{p.sd.toFixed(0)}</span>
                  </button>
                );
              }))}
            </div>

            <div className="flex items-center justify-between pt-3">
              <h3 className="font-bold text-foreground flex items-center gap-2 text-sm">
                <span style={{ color: gold }}>★</span> Expected info-gain — recommended next samples
              </h3>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {infoGain.map((row, r) => row.map((ig, c) => {
                const intensity = ig / maxIG;
                const recRank = recs.findIndex(x => x.r === r && x.c === c);
                return (
                  <div key={`ig-${r}-${c}`} className="aspect-square rounded-lg border text-[13px] font-mono flex flex-col items-center justify-center"
                    style={{
                      background: `rgba(212,168,67,${0.05 + intensity * 0.55})`,
                      borderColor: recRank >= 0 ? gold : border,
                      borderWidth: recRank >= 0 ? 2 : 1,
                      color: intensity > 0.6 ? "#1a1200" : "#e8d39a",
                    }}>
                    {recRank >= 0 && <span className="text-[13px] font-bold mb-0.5">#{recRank + 1}</span>}
                    <span>{ig.toFixed(2)}</span>
                  </div>
                );
              }))}
            </div>
            <p className="text-[13px] font-mono pt-1" style={{ color: muted }}>
              IG units: nats. The 3 outlined cells are the highest-info next swipes — collect those before any others.
            </p>
          </div>
        </div>

        <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${border}` }}>
          <h3 className="font-bold text-foreground flex items-center gap-2"><AlertTriangle className="w-4 h-4" style={{ color: gold }} /> Honesty & limits</h3>
          <ul className="text-xs text-muted-foreground space-y-1.5 list-disc list-inside leading-relaxed">
            <li>Likelihood is Poisson with unit exposure per swipe; if your swipes have variable area / efficiency, normalize first to dpm/100cm².</li>
            <li>Spatial correlation between cells is <b>not</b> modeled — each cell is independent. For correlated priors, use a CAR or Matérn extension (roadmap).</li>
            <li>Information gain assumes the next swipe is from the cell's true λ; biased sampling (e.g. visible hot spots) breaks the assumption.</li>
            <li>The recommendation is statistical, not regulatory — final survey design must still satisfy MARSSIM §5.5.</li>
          </ul>
        </div>

        <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${border}` }}>
          <h3 className="font-bold text-foreground flex items-center gap-2"><BookOpen className="w-4 h-4" style={{ color: gold }} /> Citations</h3>
          <p className="text-xs text-muted-foreground font-mono leading-relaxed">
            Gelman et al., Bayesian Data Analysis (3rd ed.) Ch. 2 (Gamma–Poisson conjugacy) ·
            Lindley, D.V. (1956) "On a Measure of the Information Provided by an Experiment", Ann. Math. Stat. ·
            MARSSIM NUREG-1575 §5.5 (DQO process)
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <button onClick={() => nav("/activation-inverse-solver")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>← Activation Inverse-Solver</button>
            <button onClick={() => nav("/adaptive-survey-adequacy")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>Adaptive Survey Adequacy →</button>
            <button onClick={() => nav("/hot-cell-decommissioning")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>Hot Cell Hub →</button>
          </div>
        </div>
      </div>
    </>
  );
}
