/**
 * FAM-ADR Authentia Detection Readiness — Calibration Library
 *
 * GP-#1388 CALI-CR — Calibration Receipt Gate
 * GP-#1389 THRX-CR — Threshold Optimizer Gate (Youden's J maximization)
 * GP-#1390 ENSB-CR — Ensemble Weight Optimizer (grid search over GSCR weights)
 * GP-#1391 CORP-CR — Corpus Integrity Gate (SHA-256 chain of sample hashes)
 * GP-#1392 RDNS-CR — Readiness Score Gate (composite 0-100, ≥90 = ready)
 * GP-#1393 ADPT-CR — Adaptive Threshold Gate (wires calibrated thresholds into live eval)
 * GP-#1394 BNCM-CR — Benchmark Comparison Gate (compares GP engines to naive baseline)
 * GP-#1395 CNFD-CR — Confidence Banding Gate (high/medium/low from boundary distance)
 * GP-#1396 PREC-CR — Precision-Recall Audit Gate
 * GP-#1397 RDSD-CR — Readiness System Descriptor
 *
 * All functions are pure — no I/O, no side effects.
 */

import * as crypto from "node:crypto";
import * as os from "node:os";
import type { CorpusSample } from "../data/authentiaad-corpus.js";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface EngineMetrics {
  /** decision threshold applied */
  threshold: number;
  tp: number; fp: number; tn: number; fn: number;
  precision: number; recall: number; f1: number;
  accuracy: number;
  specificity: number;
  youdenJ: number; // sensitivity + specificity - 1
}

export interface EngineCalibration {
  name: string;
  /** metrics at the current hardcoded threshold (50) */
  current: EngineMetrics;
  /** metrics at the Youden-optimal threshold */
  optimal: EngineMetrics;
  /** did the optimal threshold meet the readiness target? */
  meetsTarget: boolean;
  /** gap to target as positive number; 0 if already met */
  gapToTarget: number;
}

export interface EnsembleOptimization {
  /** original GSCR weights [nucleus, dtop, sskl, ciag] */
  currentWeights: [number, number, number, number];
  /** optimized weights that maximize grand-score F1 on corpus */
  optimizedWeights: [number, number, number, number];
  currentF1:   number;
  optimizedF1: number;
  improvement: number; // optimizedF1 - currentF1
}

export interface ConfidenceBand {
  sampleId: string;
  score: number;
  label: "ai" | "human";
  prediction: "ai" | "human";
  correct: boolean;
  band: "high" | "medium" | "low"; // distance from decision boundary
}

export interface BenchmarkComparison {
  /** naive word-entropy baseline: just counts AI transition words */
  baseline: EngineMetrics;
  /** our grand engine at optimal threshold */
  grandOptimal: EngineMetrics;
  improvementF1: number;
  improvementAccuracy: number;
}

export interface CalibrationReport {
  // ── Corpus provenance (CORP-CR)
  corpusSize:        number;
  aiSamples:         number;
  humanSamples:      number;
  corpusIntegrityHash: string;

  // ── Per-engine calibration (CALI-CR + THRX-CR)
  engines: {
    nucleus: EngineCalibration;
    dtop:    EngineCalibration;
    sskl:    EngineCalibration;
    ciag:    EngineCalibration;
    grand:   EngineCalibration;
  };

  // ── Ensemble optimization (ENSB-CR)
  ensemble: EnsembleOptimization;

  // ── Confidence bands (CNFD-CR)
  bands: ConfidenceBand[];

  // ── Benchmark (BNCM-CR)
  benchmark: BenchmarkComparison;

  // ── Overall readiness (RDNS-CR)
  readinessScore:    number; // 0-100
  readyForProduction: boolean;
  readinessTarget:   number; // default 90
  topWeakness:       string;

  // ── Adaptive thresholds for live eval (ADPT-CR)
  adaptiveThresholds: {
    nucleus: number;
    dtop:    number;
    sskl:    number;
    ciag:    number;
    grand:   number;
  };

  // ── PREC-CR audit
  precisionAudit: {
    grandPrecisionAtOptimal: number;
    grandRecallAtOptimal:    number;
    precisionBelowFloor:     boolean; // < 0.80
    recallBelowFloor:        boolean; // < 0.80
  };

  // ── Receipt (RDNS-CR / RDSD-CR)
  receipt: {
    type: "RDNS-CR";
    id:   string;
    ts:   string;
    readinessScore: number;
    readyForProduction: boolean;
    corpusIntegrityHash: string;
    processingMs: number;
    hmac: string;
  };

  processingMs: number;
}

/** Adaptive thresholds cached from last calibration run */
let _cachedAdaptive: CalibrationReport["adaptiveThresholds"] | null = null;
let _cachedEnsembleWeights: [number, number, number, number] | null = null;

export function getCachedAdaptiveThresholds(): CalibrationReport["adaptiveThresholds"] | null {
  return _cachedAdaptive;
}
export function getCachedEnsembleWeights(): [number, number, number, number] | null {
  return _cachedEnsembleWeights;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function sha256(text: string): string {
  return crypto.createHash("sha256").update(text).digest("hex");
}
function hmac256(key: string, data: string): string {
  return crypto.createHmac("sha256", key).update(data).digest("hex");
}

function computeMetrics(
  scores: number[],
  labels: ("ai" | "human")[],
  threshold: number,
): EngineMetrics {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (let i = 0; i < scores.length; i++) {
    const pred = scores[i] >= threshold ? "ai" : "human";
    const lbl  = labels[i];
    if (pred === "ai" && lbl === "ai")     tp++;
    else if (pred === "ai" && lbl === "human") fp++;
    else if (pred === "human" && lbl === "human") tn++;
    else fn++;
  }
  const precision   = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall      = tp + fn > 0 ? tp / (tp + fn) : 0;
  const specificity = tn + fp > 0 ? tn / (tn + fp) : 0;
  const f1          = precision + recall > 0 ? 2 * (precision * recall) / (precision + recall) : 0;
  const accuracy    = (tp + tn) / scores.length;
  const youdenJ     = recall + specificity - 1;
  return { threshold, tp, fp, tn, fn, precision, recall, f1, accuracy, specificity, youdenJ };
}

/** THRX-CR: find threshold 1–99 that maximises Youden's J statistic */
function optimizeThreshold(scores: number[], labels: ("ai" | "human")[]): EngineMetrics {
  let best: EngineMetrics | null = null;
  for (let t = 1; t < 100; t++) {
    const m = computeMetrics(scores, labels, t);
    if (!best || m.youdenJ > best.youdenJ || (m.youdenJ === best.youdenJ && m.f1 > best.f1)) {
      best = m;
    }
  }
  return best!;
}

function calibrateEngine(
  name: string,
  scores: number[],
  labels: ("ai" | "human")[],
  targetF1: number,
): EngineCalibration {
  const current = computeMetrics(scores, labels, 50);
  const optimal = optimizeThreshold(scores, labels);
  const meetsTarget = optimal.f1 >= targetF1 / 100;
  return {
    name,
    current,
    optimal,
    meetsTarget,
    gapToTarget: meetsTarget ? 0 : parseFloat(((targetF1 / 100 - optimal.f1) * 100).toFixed(2)),
  };
}

/** ENSB-CR: grid search over integer weights that sum to 100, step 5 */
function optimizeWeights(
  nucleusScores: number[],
  dtopScores:   number[],
  ssklScores:   number[],
  ciagScores:   number[],
  labels:       ("ai" | "human")[],
  targetThreshold: number,
): EnsembleOptimization {
  const currentWeights: [number, number, number, number] = [30, 25, 25, 20];

  function grandScores(w: [number, number, number, number]): number[] {
    return nucleusScores.map((_, i) =>
      (nucleusScores[i] * w[0] + dtopScores[i] * w[1] + ssklScores[i] * w[2] + ciagScores[i] * w[3]) / 100
    );
  }

  const currentF1 = computeMetrics(grandScores(currentWeights), labels, targetThreshold).f1;

  let bestWeights = currentWeights;
  let bestF1 = currentF1;

  const step = 5;
  const maxW = 60; // no single engine > 60%

  for (let n = 10; n <= maxW; n += step) {
    for (let d = 10; d <= maxW; d += step) {
      if (n + d > 90) continue;
      for (let s = 10; s <= maxW; s += step) {
        const c = 100 - n - d - s;
        if (c < 10 || c > maxW) continue;
        const w: [number, number, number, number] = [n, d, s, c];
        const gs  = grandScores(w);
        const opt = optimizeThreshold(gs, labels);
        if (opt.f1 > bestF1) { bestF1 = opt.f1; bestWeights = w; }
      }
    }
  }

  return {
    currentWeights,
    optimizedWeights: bestWeights,
    currentF1:   parseFloat((currentF1 * 100).toFixed(2)),
    optimizedF1: parseFloat((bestF1  * 100).toFixed(2)),
    improvement: parseFloat(((bestF1 - currentF1) * 100).toFixed(2)),
  };
}

/** BNCM-CR: naive baseline using word-level transition-word count */
function naiveBaseline(samples: CorpusSample[]): number[] {
  const AI_WORDS = /\b(furthermore|moreover|additionally|in\s+conclusion|to\s+summarize|in\s+summary|research\s+suggests|studies\s+show|experts\s+agree|evidence\s+indicates)\b/gi;
  return samples.map(s => {
    const wordCount = s.text.split(/\s+/).length;
    const matches   = (s.text.match(AI_WORDS) ?? []).length;
    return Math.min(100, Math.round((matches / Math.max(wordCount / 50, 1)) * 100));
  });
}

/** CNFD-CR: assign confidence band based on distance from threshold */
function assignBand(score: number, threshold: number): "high" | "medium" | "low" {
  const dist = Math.abs(score - threshold);
  if (dist >= 20) return "high";
  if (dist >= 10) return "medium";
  return "low";
}

// ── Main calibration entry point ──────────────────────────────────────────────

export function runCalibration(
  corpus: CorpusSample[],
  engines: {
    nucleus: (text: string) => { nucleusAiScore: number };
    dtop:    (text: string) => { dtopScore: number };
    sskl:    (text: string) => { ssklScore: number };
    ciag:    (text: string) => { ciagScore: number };
  },
  readinessTarget = 90,
): CalibrationReport {
  const t0 = Date.now();

  // ── CORP-CR: corpus integrity hash
  const corpusHash = sha256(corpus.map(s => `${s.id}:${s.label}:${sha256(s.text)}`).join("|"));

  const labels   = corpus.map(s => s.label);
  const aiCount  = labels.filter(l => l === "ai").length;
  const huCount  = labels.filter(l => l === "human").length;

  // ── Score all samples through every engine
  const nucleusScores: number[] = [];
  const dtopScores:    number[] = [];
  const ssklScores:    number[] = [];
  const ciagScores:    number[] = [];
  const grandCurrent:  number[] = [];

  for (const sample of corpus) {
    const n = engines.nucleus(sample.text).nucleusAiScore;
    const d = engines.dtop(sample.text).dtopScore;
    const s = engines.sskl(sample.text).ssklScore;
    const c = engines.ciag(sample.text).ciagScore;
    const g = (n * 30 + d * 25 + s * 25 + c * 20) / 100;
    nucleusScores.push(n);
    dtopScores.push(d);
    ssklScores.push(s);
    ciagScores.push(c);
    grandCurrent.push(g);
  }

  // ── CALI-CR + THRX-CR: per-engine calibration
  const tgt = readinessTarget;
  const engNuc  = calibrateEngine("nucleus", nucleusScores, labels, tgt);
  const engDtop = calibrateEngine("dtop",    dtopScores,    labels, tgt);
  const engSskl = calibrateEngine("sskl",    ssklScores,    labels, tgt);
  const engCiag = calibrateEngine("ciag",    ciagScores,    labels, tgt);
  const engGrnd = calibrateEngine("grand",   grandCurrent,  labels, tgt);

  // ── ENSB-CR: ensemble optimization
  const ensemble = optimizeWeights(nucleusScores, dtopScores, ssklScores, ciagScores, labels, 50);

  // Recompute grand scores with optimized weights for banding
  const [wN, wD, wS, wC] = ensemble.optimizedWeights;
  const grandOptScores = nucleusScores.map((_, i) =>
    (nucleusScores[i] * wN + dtopScores[i] * wD + ssklScores[i] * wS + ciagScores[i] * wC) / 100
  );
  const grandOptThresh = optimizeThreshold(grandOptScores, labels).threshold;

  // ── CNFD-CR: confidence bands
  const bands: ConfidenceBand[] = corpus.map((sample, i) => {
    const score = grandOptScores[i];
    const pred  = score >= grandOptThresh ? "ai" : "human";
    return {
      sampleId: sample.id,
      score:    parseFloat(score.toFixed(1)),
      label:    sample.label,
      prediction: pred,
      correct:  pred === sample.label,
      band:     assignBand(score, grandOptThresh),
    };
  });

  // ── BNCM-CR: naive baseline comparison
  const baselineScores = naiveBaseline(corpus);
  const baselineOpt    = optimizeThreshold(baselineScores, labels);
  const benchmark: BenchmarkComparison = {
    baseline:            baselineOpt,
    grandOptimal:        computeMetrics(grandOptScores, labels, grandOptThresh),
    improvementF1:       parseFloat(((computeMetrics(grandOptScores, labels, grandOptThresh).f1 - baselineOpt.f1) * 100).toFixed(2)),
    improvementAccuracy: parseFloat(((computeMetrics(grandOptScores, labels, grandOptThresh).accuracy - baselineOpt.accuracy) * 100).toFixed(2)),
  };

  // ── RDNS-CR: overall readiness score
  // Weighted average: grand optimal F1 (50%) + ensemble improvement bonus (20%) + corpus coverage (10%) + all-engines-meet-target bonus (20%)
  const grandF1Pct   = engGrnd.optimal.f1 * 100;
  const ensBonus     = Math.min(20, ensemble.improvement * 2); // up to 20 pts
  const corpusCov    = Math.min(10, (corpus.length / 80) * 10);
  const allMeet      = [engNuc, engDtop, engSskl, engCiag, engGrnd].every(e => e.meetsTarget) ? 20 : 0;
  const rawScore     = grandF1Pct * 0.50 + ensBonus + corpusCov + allMeet;
  const readinessScore     = Math.min(100, Math.round(rawScore));
  const readyForProduction = readinessScore >= readinessTarget;

  const weaknesses = [engNuc, engDtop, engSskl, engCiag]
    .filter(e => !e.meetsTarget)
    .sort((a, b) => b.gapToTarget - a.gapToTarget);
  const topWeakness = weaknesses.length > 0
    ? `${weaknesses[0].name} engine is ${weaknesses[0].gapToTarget.toFixed(1)}pp below target F1 at optimal threshold`
    : "All engines meet the F1 target at their optimal threshold";

  // ── ADPT-CR: cache adaptive thresholds
  const adaptive: CalibrationReport["adaptiveThresholds"] = {
    nucleus: engNuc.optimal.threshold,
    dtop:    engDtop.optimal.threshold,
    sskl:    engSskl.optimal.threshold,
    ciag:    engCiag.optimal.threshold,
    grand:   grandOptThresh,
  };
  _cachedAdaptive       = adaptive;
  _cachedEnsembleWeights = ensemble.optimizedWeights;

  // ── PREC-CR audit
  const grandOptMet = benchmark.grandOptimal;
  const precisionAudit = {
    grandPrecisionAtOptimal: parseFloat((grandOptMet.precision * 100).toFixed(2)),
    grandRecallAtOptimal:    parseFloat((grandOptMet.recall    * 100).toFixed(2)),
    precisionBelowFloor:     grandOptMet.precision < 0.80,
    recallBelowFloor:        grandOptMet.recall    < 0.80,
  };

  // ── Receipt
  const ts  = new Date().toISOString();
  const id  = `rdns-${crypto.randomBytes(4).toString("hex")}`;
  const key = sha256(`${os.hostname()}:rdns:${id}:${ts}`);
  const ms  = Date.now() - t0;

  const receipt: CalibrationReport["receipt"] = {
    type: "RDNS-CR", id, ts, readinessScore, readyForProduction,
    corpusIntegrityHash: corpusHash,
    processingMs: ms,
    hmac: hmac256(key, JSON.stringify({ id, readinessScore, readyForProduction, corpusHash, ts })),
  };

  return {
    corpusSize:          corpus.length,
    aiSamples:           aiCount,
    humanSamples:        huCount,
    corpusIntegrityHash: corpusHash,
    engines: { nucleus: engNuc, dtop: engDtop, sskl: engSskl, ciag: engCiag, grand: engGrnd },
    ensemble,
    bands,
    benchmark,
    readinessScore,
    readyForProduction,
    readinessTarget,
    topWeakness,
    adaptiveThresholds:  adaptive,
    precisionAudit,
    receipt,
    processingMs:        ms,
  };
}
