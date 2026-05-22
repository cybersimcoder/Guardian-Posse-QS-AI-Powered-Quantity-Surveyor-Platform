// ─────────────────────────────────────────────────────────────────────────────
//  Sovereign144 — Platt scaling for scout score → P(reply).
//
//  Why this exists: the raw scout score is a *ranking* signal (sum of learned
//  per-tag weights). It's monotonic with quality on average, but the absolute
//  number has no probabilistic meaning — score=120 doesn't mean "12% reply
//  rate" or "1.2 expected replies". When the inbox shows "score 87" the
//  recruiter has no calibrated read of what that means, and Little's-Law
//  forecasts in the Scorecard can only use historic conversion (one global
//  number) not per-candidate expected yield.
//
//  Platt scaling (Platt, "Probabilistic Outputs for SVMs and Comparisons to
//  Regularized Likelihood Methods", 1999) is the textbook fix: fit a logistic
//  P(y=1|x) = σ(A·x + B) to the historic (score, outcome) pairs. Two
//  parameters, deterministic Newton solve, no false precision. Output is a
//  well-defined probability the recruiter and the throughput math can
//  consume directly.
//
//  Why not isotonic regression: isotonic is more flexible (non-parametric
//  monotonic) but needs more data to be stable. Our typical scout has tens to
//  low-hundreds of sent messages — Platt's 2-parameter form is the right
//  complexity match. We surface `n` on the fit so the UI can warn when the
//  sample is too small to be informative.
//
//  Pure module: no DB, no I/O. Routes/services compose this into the
//  per-scout calibration endpoint.
// ─────────────────────────────────────────────────────────────────────────────

/** A single (score, outcome) training point. `score` is the raw scout score
 *  at the moment the draft was created (NOT post-feedback — we want the
 *  same number the recruiter would have seen). `replied` is the binary
 *  outcome: true iff the message reached status='replied'. */
export interface CalibrationSample {
  score: number;
  replied: boolean;
}

/** Fitted Platt parameters. `n` and `positives` are recorded so the UI can
 *  surface "trained on 47 sent, 6 replies" rather than implying false
 *  precision. `fittedAt` is set by the caller (route layer) so the math
 *  module stays clock-free and deterministic. */
export interface PlattFit {
  A: number;
  B: number;
  n: number;
  positives: number;
  /** Minimum & maximum score seen during fit — used by the predictor to
   *  flag out-of-distribution inputs in the UI. */
  scoreMin: number;
  scoreMax: number;
  /** True iff the fit is trustworthy enough to surface as a probability.
   *  Heuristic: n ≥ MIN_SAMPLES AND positives ≥ MIN_POSITIVES AND we have
   *  at least one of each class (otherwise the logistic is degenerate). */
  trustworthy: boolean;
  /** Mean log-loss on the training data — sanity readout. Lower is better
   *  but we don't have a holdout. Surfaced for the operator, not used in
   *  decisions. */
  trainLogLoss: number | null;
}

/** Inputs/outputs are scalar — the predictor is the obvious sigmoid. */
export function plattPredict(fit: Pick<PlattFit, "A" | "B">, score: number): number {
  const z = fit.A * score + fit.B;
  // Numerically stable sigmoid: avoid overflow at extreme z.
  if (z >= 0) {
    const ez = Math.exp(-z);
    return 1 / (1 + ez);
  } else {
    const ez = Math.exp(z);
    return ez / (1 + ez);
  }
}

const MIN_SAMPLES = 20;
const MIN_POSITIVES = 3;

/** Per Platt 1999 §2.2: smoothed targets prevent the logistic from being
 *  forced to ±∞ when the training set has no false positives / no
 *  false negatives in some region. t+ = (Np+1)/(Np+2), t− = 1/(Nn+2). */
function smoothedTargets(positives: number, negatives: number): { tPos: number; tNeg: number } {
  return {
    tPos: (positives + 1) / (positives + 2),
    tNeg: 1 / (negatives + 2),
  };
}

/** Fit Platt parameters via maximum likelihood, smoothed per Platt §2.2,
 *  optimized with Newton's method on the negative log-likelihood.
 *
 *  Returns a "degenerate" fit (A=0, B = logit(positive_rate)) if the
 *  sample is too small or single-class — predict() will still return
 *  the empirical positive rate, so callers don't crash and the UI can
 *  surface a "not yet calibrated" pill. */
export function fitPlatt(samples: CalibrationSample[]): PlattFit {
  const n = samples.length;
  let positives = 0;
  let scoreMin = +Infinity;
  let scoreMax = -Infinity;
  for (const s of samples) {
    if (s.replied) positives++;
    if (s.score < scoreMin) scoreMin = s.score;
    if (s.score > scoreMax) scoreMax = s.score;
  }
  const negatives = n - positives;

  // Degenerate cases: empty / single-class / too few. Return the empirical
  // rate as a constant predictor (A=0, B = logit(p)). Caller's `trustworthy`
  // gate will surface "not enough data" in the UI.
  if (n === 0) {
    // Empty cohort: NaN serializes to null in JSON and confuses downstream
    // consumers (architect-flagged). Return explicit null instead.
    return { A: 0, B: 0, n: 0, positives: 0, scoreMin: 0, scoreMax: 0, trustworthy: false, trainLogLoss: null };
  }
  if (positives === 0 || negatives === 0 || n < MIN_SAMPLES || positives < MIN_POSITIVES) {
    const p = positives / n;
    // logit clamped to keep B finite when p is 0 or 1.
    const pClamped = Math.max(0.01, Math.min(0.99, p));
    const B = Math.log(pClamped / (1 - pClamped));
    return {
      A: 0, B, n, positives,
      scoreMin: Number.isFinite(scoreMin) ? scoreMin : 0,
      scoreMax: Number.isFinite(scoreMax) ? scoreMax : 0,
      trustworthy: false,
      trainLogLoss: meanLogLoss(samples, { A: 0, B }),
    };
  }

  // Newton's method on the smoothed log-likelihood. The objective is convex,
  // so a handful of iterations from a sensible initial guess converges.
  const { tPos, tNeg } = smoothedTargets(positives, negatives);
  // Initial guess: B = logit(empirical rate); A = 0. Matches Platt's recipe.
  const p0 = positives / n;
  let A = 0;
  let B = Math.log(p0 / (1 - p0));

  const MAX_ITERS = 100;
  const TOL = 1e-7;
  for (let iter = 0; iter < MAX_ITERS; iter++) {
    // Gradient + Hessian of negative log-likelihood.
    let gA = 0, gB = 0;
    let hAA = 0, hAB = 0, hBB = 0;
    for (const s of samples) {
      const x = s.score;
      const t = s.replied ? tPos : tNeg;
      const z = A * x + B;
      // Stable sigmoid + (1-sigmoid).
      let sig: number, oneMinusSig: number;
      if (z >= 0) {
        const ez = Math.exp(-z);
        sig = 1 / (1 + ez);
        oneMinusSig = ez * sig;
      } else {
        const ez = Math.exp(z);
        sig = ez / (1 + ez);
        oneMinusSig = 1 / (1 + ez);
      }
      const err = sig - t;
      gA += err * x;
      gB += err;
      const w = sig * oneMinusSig;
      hAA += w * x * x;
      hAB += w * x;
      hBB += w;
    }
    // L2 regularization (λ=1e-6) keeps the Hessian invertible even when
    // every sample shares one score value.
    const lambda = 1e-6;
    hAA += lambda;
    hBB += lambda;
    // Solve 2x2 system H · Δ = -g.
    const det = hAA * hBB - hAB * hAB;
    if (!Number.isFinite(det) || Math.abs(det) < 1e-18) break;
    const dA = (-gA * hBB - -gB * (-hAB)) / det; // (-gA*hBB + gB*hAB)/det
    const dB = (hAA * -gB - hAB * -gA) / det;    // (-hAA*gB + hAB*gA)/det
    // Backtracking line search — guarantee log-likelihood improves.
    let step = 1;
    const ll0 = -meanLogLoss(samples, { A, B }) * n;
    for (let bt = 0; bt < 20; bt++) {
      const Anew = A + step * dA;
      const Bnew = B + step * dB;
      const ll = -meanLogLoss(samples, { A: Anew, B: Bnew }) * n;
      if (ll > ll0 - 1e-12) { A = Anew; B = Bnew; break; }
      step *= 0.5;
    }
    if (Math.abs(dA) * step < TOL && Math.abs(dB) * step < TOL) break;
  }

  return {
    A, B, n, positives, scoreMin, scoreMax,
    trustworthy: true,
    trainLogLoss: meanLogLoss(samples, { A, B }),
  };
}

function meanLogLoss(samples: CalibrationSample[], params: { A: number; B: number }): number {
  if (samples.length === 0) return NaN;
  let sum = 0;
  for (const s of samples) {
    const p = plattPredict(params, s.score);
    const clipped = Math.max(1e-9, Math.min(1 - 1e-9, p));
    sum += s.replied ? -Math.log(clipped) : -Math.log(1 - clipped);
  }
  return sum / samples.length;
}

/** Sample N points across the observed score range for plotting the
 *  calibration curve in the UI. Returns [{score, p}, …]. */
export function plattCurve(fit: PlattFit, points = 25): Array<{ score: number; p: number }> {
  const lo = Number.isFinite(fit.scoreMin) ? fit.scoreMin : 0;
  const hi = Number.isFinite(fit.scoreMax) && fit.scoreMax > lo ? fit.scoreMax : lo + 1;
  const out: Array<{ score: number; p: number }> = [];
  for (let i = 0; i < points; i++) {
    const score = lo + ((hi - lo) * i) / (points - 1);
    out.push({ score, p: plattPredict(fit, score) });
  }
  return out;
}
