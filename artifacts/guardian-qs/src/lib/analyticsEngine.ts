/**
 * Radiation Survey Analytics Engine
 * Implements: Rate of Change, Ulcer Index, Random Forest FSS Risk Classifier
 */

// ─── Rate of Change ──────────────────────────────────────────────────────────

export interface RoCResult {
  current: number;
  previous: number;
  roc: number;           // Percent change (can be negative)
  absRoc: number;        // Absolute value
  direction: "rising" | "falling" | "stable";
  windowReadings: number;
}

/**
 * Calculate Rate of Change over a sliding window.
 * windowSize = number of readings to compare against (the "previous" period).
 */
export function calcRateOfChange(values: number[], windowSize = 5): RoCResult {
  if (values.length < 2) {
    return { current: values[0] ?? 0, previous: 0, roc: 0, absRoc: 0, direction: "stable", windowReadings: 0 };
  }
  const window = Math.min(windowSize, Math.floor(values.length / 2));
  const recent  = values.slice(-window);
  const prior   = values.slice(-window * 2, -window);
  const current  = recent.reduce((a, b) => a + b, 0) / recent.length;
  const previous = prior.length ? prior.reduce((a, b) => a + b, 0) / prior.length : current;
  const roc = previous === 0 ? 0 : ((current - previous) / previous) * 100;
  const absRoc = Math.abs(roc);
  const direction: RoCResult["direction"] = absRoc < 2 ? "stable" : roc > 0 ? "rising" : "falling";
  return { current, previous, roc, absRoc, direction, windowReadings: window };
}

// ─── Ulcer Index ─────────────────────────────────────────────────────────────

export interface UIResult {
  ulcerIndex: number;     // Raw Ulcer Index score
  normalised: number;     // 0-1 relative to DCGL_W
  peakValue: number;
  avgDrawdown: number;    // Average drawdown from peak
  stressLevel: "low" | "moderate" | "high" | "severe";
  interpretation: string;
}

/**
 * Ulcer Index — quantifies cumulative contamination stress.
 * Adapted from Siev's financial Ulcer Index: measures how deep and long
 * readings stayed elevated above a rolling maximum.
 * High UI means readings have repeatedly spiked and stayed elevated.
 */
export function calcUlcerIndex(values: number[], dcglW: number): UIResult {
  if (values.length < 2) {
    return { ulcerIndex: 0, normalised: 0, peakValue: values[0] ?? 0, avgDrawdown: 0, stressLevel: "low", interpretation: "Insufficient data" };
  }

  // Compute drawdowns from rolling peak (like Siev's UI but for upside stress)
  let peak = values[0]!;
  const drawups: number[] = [];
  for (const v of values) {
    if (v > peak) peak = v;
    // Drawup = how elevated current reading is relative to the running peak trajectory
    // We adapt: measure how much above background each reading is, weighted by the peak seen
    drawups.push(((v / (peak || 1)) * 100) - 100);  // % below peak (inverted for upside)
  }

  // Ulcer Index = sqrt(mean(squared_drawups)) — higher means more persistent elevation
  const peakValue = Math.max(...values);
  // Simplified: measure distance of each reading from dcglW baseline
  const squaredExceedances = values.map(v => {
    const excess = Math.max(0, v - dcglW * 0.3); // stress begins at 30% of DCGL
    return (excess / dcglW) ** 2;
  });
  const ui = Math.sqrt(squaredExceedances.reduce((a, b) => a + b, 0) / squaredExceedances.length);
  const normalised = Math.min(ui, 1);
  const avgDrawdown = drawups.reduce((a, b) => a + Math.abs(b), 0) / drawups.length;

  let stressLevel: UIResult["stressLevel"] = "low";
  let interpretation = "Readings are consistently below contamination stress threshold.";
  if (normalised > 0.7) {
    stressLevel = "severe";
    interpretation = "Persistent high-level contamination. Immediate remediation review required.";
  } else if (normalised > 0.45) {
    stressLevel = "high";
    interpretation = "Readings have been persistently elevated. Remediation effectiveness is in question.";
  } else if (normalised > 0.2) {
    stressLevel = "moderate";
    interpretation = "Moderate cumulative stress — monitor closely for further elevation.";
  }

  return { ulcerIndex: ui, normalised, peakValue, avgDrawdown, stressLevel, interpretation };
}

// ─── Random Forest — FSS Risk Classifier ─────────────────────────────────────

export interface SurveyFeatureVector {
  avgRatio: number;       // avg(reading) / dcglW
  maxRatio: number;       // max(reading) / dcglW
  roc: number;            // abs rate of change (0-1 clamped)
  ulcerNorm: number;      // normalised Ulcer Index
  exceedancePct: number;  // % readings > dcglW
  stdCv: number;          // std / mean (coefficient of variation)
  trendSlope: number;     // abs normalised slope
  classRank: number;      // class_1=1.0, class_2=0.67, class_3=0.33
  readingCount: number;   // min(n/20, 1.0)
}

export interface RFRiskResult {
  riskScore: number;      // 0-1
  riskLabel: "Low" | "Moderate" | "High";
  probability: [number, number, number]; // [low, moderate, high]
  topFactors: { name: string; value: number; weight: number }[];
}

// ── Deterministic seeded PRNG ────────────────────────────────────────────────

function seededRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = Math.imul(s ^ (s >>> 16), 0x45d9f3b);
    s = Math.imul(s ^ (s >>> 16), 0x45d9f3b);
    s ^= s >>> 16;
    return (s >>> 0) / 0xffffffff;
  };
}

// ── CART Decision Tree ───────────────────────────────────────────────────────

interface TreeNode {
  feature?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
  value?: number[];  // class probabilities (leaf)
}

function giniImpurity(labels: number[], nClasses: number): number {
  const n = labels.length;
  if (!n) return 0;
  const counts = new Array(nClasses).fill(0);
  for (const l of labels) counts[l]++;
  return 1 - counts.reduce((acc, c) => acc + (c / n) ** 2, 0);
}

function bestSplit(X: number[][], y: number[], featureIdx: number[], nClasses: number, rng: () => number) {
  const n = y.length;
  let bestGain = -Infinity;
  let bestFeat = featureIdx[0]!;
  let bestThresh = 0;
  const parentGini = giniImpurity(y, nClasses);

  for (const f of featureIdx) {
    const vals = X.map(x => x[f]!);
    const sorted = [...new Set(vals)].sort((a, b) => a - b);
    const candidates = sorted.length > 8
      ? Array.from({ length: 8 }, (_, i) => sorted[Math.floor(i * sorted.length / 8)]!)
      : sorted;

    for (let i = 0; i < candidates.length - 1; i++) {
      const thresh = (candidates[i]! + candidates[i + 1]!) / 2;
      const leftY: number[] = [];
      const rightY: number[] = [];
      for (let j = 0; j < n; j++) {
        if (X[j]![f]! <= thresh) leftY.push(y[j]!);
        else rightY.push(y[j]!);
      }
      if (!leftY.length || !rightY.length) continue;
      const gain = parentGini
        - (leftY.length / n) * giniImpurity(leftY, nClasses)
        - (rightY.length / n) * giniImpurity(rightY, nClasses);
      if (gain > bestGain) { bestGain = gain; bestFeat = f; bestThresh = thresh; }
    }
  }
  return { feature: bestFeat, threshold: bestThresh, gain: bestGain };
}

function buildTree(X: number[][], y: number[], depth: number, maxDepth: number, minSamples: number, nFeatures: number, nClasses: number, rng: () => number): TreeNode {
  const n = y.length;
  // Leaf conditions
  if (depth >= maxDepth || n < minSamples || giniImpurity(y, nClasses) < 0.01) {
    const counts = new Array(nClasses).fill(0);
    for (const l of y) counts[l]++;
    const value = counts.map(c => c / n);
    return { value };
  }

  // Random feature subset
  const nF = X[0]!.length;
  const allFeat = Array.from({ length: nF }, (_, i) => i);
  const featureIdx: number[] = [];
  const shuffled = [...allFeat];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  featureIdx.push(...shuffled.slice(0, Math.max(1, nFeatures)));

  const { feature, threshold, gain } = bestSplit(X, y, featureIdx, nClasses, rng);
  if (gain <= 0) {
    const counts = new Array(nClasses).fill(0);
    for (const l of y) counts[l]++;
    return { value: counts.map(c => c / n) };
  }

  const leftX: number[][] = [], leftY: number[] = [];
  const rightX: number[][] = [], rightY: number[] = [];
  for (let i = 0; i < n; i++) {
    if (X[i]![feature]! <= threshold) { leftX.push(X[i]!); leftY.push(y[i]!); }
    else { rightX.push(X[i]!); rightY.push(y[i]!); }
  }

  return {
    feature, threshold,
    left: buildTree(leftX, leftY, depth + 1, maxDepth, minSamples, nFeatures, nClasses, rng),
    right: buildTree(rightX, rightY, depth + 1, maxDepth, minSamples, nFeatures, nClasses, rng),
  };
}

function predictTree(node: TreeNode, x: number[]): number[] {
  if (node.value) return node.value;
  if (x[node.feature!]! <= node.threshold!) return predictTree(node.left!, x);
  return predictTree(node.right!, x);
}

// ── Synthetic training data — knowledge-seeded from MARSSIM/NRC rules ────────

function generateTrainingData(nPerClass = 400): { X: number[][]; y: number[] } {
  const rng = seededRng(0xDEC04201);  // Deterministic
  const X: number[][] = [];
  const y: number[] = [];

  function rand(lo: number, hi: number) { return lo + rng() * (hi - lo); }
  function clamp(v: number, lo = 0, hi = 1) { return Math.max(lo, Math.min(hi, v)); }

  // Class 0 — Low risk (likely FSS pass)
  for (let i = 0; i < nPerClass; i++) {
    X.push([
      clamp(rand(0, 0.5)),         // avgRatio: well below DCGL
      clamp(rand(0, 0.7)),         // maxRatio: no exceedances
      clamp(rand(0, 0.08)),        // roc: minimal change
      clamp(rand(0, 0.25)),        // ulcerNorm: low stress
      0,                           // exceedancePct: no exceedances
      clamp(rand(0.05, 0.4)),      // stdCv
      clamp(rand(0, 0.05)),        // trendSlope: flat
      rand(0.33, 1.0),             // classRank
      clamp(rand(0.3, 1.0)),       // readingCount
    ]);
    y.push(0);
  }

  // Class 1 — Moderate risk (borderline)
  for (let i = 0; i < nPerClass; i++) {
    X.push([
      clamp(rand(0.4, 0.8)),       // avgRatio: approaching DCGL
      clamp(rand(0.6, 1.1)),       // maxRatio: near or at DCGL
      clamp(rand(0.05, 0.2)),      // roc: noticeable change
      clamp(rand(0.2, 0.6)),       // ulcerNorm: moderate stress
      clamp(rand(0, 0.15)),        // exceedancePct: rare exceedances
      clamp(rand(0.3, 0.8)),       // stdCv: more variable
      clamp(rand(0.03, 0.15)),     // trendSlope: some trend
      rand(0.33, 1.0),
      clamp(rand(0.2, 0.9)),
    ]);
    y.push(1);
  }

  // Class 2 — High risk (likely FSS failure)
  for (let i = 0; i < nPerClass; i++) {
    X.push([
      clamp(rand(0.7, 2.0)),       // avgRatio: at or above DCGL
      clamp(rand(0.9, 3.0)),       // maxRatio: significant exceedances
      clamp(rand(0.1, 0.5)),       // roc: rapid change
      clamp(rand(0.4, 1.0)),       // ulcerNorm: high stress
      clamp(rand(0.1, 0.8)),       // exceedancePct: frequent exceedances
      clamp(rand(0.4, 1.5)),       // stdCv: highly variable
      clamp(rand(0.05, 0.5)),      // trendSlope: strong trend
      rand(0.33, 1.0),
      clamp(rand(0.1, 1.0)),
    ]);
    y.push(2);
  }

  // Shuffle
  const idx = Array.from({ length: X.length }, (_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [idx[i], idx[j]] = [idx[j]!, idx[i]!];
  }
  return { X: idx.map(i => X[i]!), y: idx.map(i => y[i]!) };
}

// ── Random Forest Classifier ─────────────────────────────────────────────────

const FEATURE_NAMES = [
  "Avg/DCGL Ratio", "Max/DCGL Ratio", "Rate of Change",
  "Ulcer Index", "Exceedance %", "Variability (CV)",
  "Trend Slope", "Survey Class", "Data Confidence",
];

export class RandomForestClassifier {
  private trees: TreeNode[] = [];
  private trained = false;
  private nTrees: number;

  constructor(nTrees = 50) {
    this.nTrees = nTrees;
  }

  train(): void {
    if (this.trained) return;
    const { X, y } = generateTrainingData(400);
    const rng = seededRng(0xF04E5791);
    const n = X.length;
    const nFeatures = Math.ceil(Math.sqrt(X[0]!.length));

    for (let t = 0; t < this.nTrees; t++) {
      // Bootstrap sample
      const bootX: number[][] = [];
      const bootY: number[] = [];
      for (let i = 0; i < n; i++) {
        const idx = Math.floor(rng() * n);
        bootX.push(X[idx]!);
        bootY.push(y[idx]!);
      }
      const tree = buildTree(bootX, bootY, 0, 6, 4, nFeatures, 3, seededRng(t * 997));
      this.trees.push(tree);
    }
    this.trained = true;
  }

  predict(features: SurveyFeatureVector): RFRiskResult {
    if (!this.trained) this.train();

    const x = [
      features.avgRatio, features.maxRatio, features.roc,
      features.ulcerNorm, features.exceedancePct, features.stdCv,
      features.trendSlope, features.classRank, features.readingCount,
    ];

    // Aggregate tree probabilities
    const probs = [0, 0, 0];
    for (const tree of this.trees) {
      const p = predictTree(tree, x);
      for (let c = 0; c < 3; c++) probs[c] += (p[c] ?? 0) / this.nTrees;
    }

    const riskScore = probs[1]! * 0.5 + probs[2]! * 1.0;
    const riskLabel: RFRiskResult["riskLabel"] = riskScore > 0.55 ? "High" : riskScore > 0.25 ? "Moderate" : "Low";

    // Feature importances (simplified: contribution by deviation from "safe" values)
    const safeBaseline = [0.2, 0.3, 0.02, 0.1, 0, 0.2, 0.02, 0.5, 0.8];
    const topFactors = FEATURE_NAMES.map((name, i) => ({
      name,
      value: x[i]!,
      weight: Math.abs(x[i]! - safeBaseline[i]!),
    })).sort((a, b) => b.weight - a.weight).slice(0, 4);

    return {
      riskScore: Math.min(riskScore, 1),
      riskLabel,
      probability: [probs[0]!, probs[1]!, probs[2]!],
      topFactors,
    };
  }
}

// ── Feature extraction from reading sequence ─────────────────────────────────

export function buildFeatureVector(
  values: number[],
  dcglW: number,
  classification: string,
): SurveyFeatureVector {
  if (!values.length) {
    return { avgRatio: 0, maxRatio: 0, roc: 0, ulcerNorm: 0, exceedancePct: 0, stdCv: 0, trendSlope: 0, classRank: 0.5, readingCount: 0 };
  }
  const safe = values.filter(v => isFinite(v) && v >= 0);
  const n = safe.length;
  const avg = safe.reduce((a, b) => a + b, 0) / n;
  const max = Math.max(...safe);
  const mean = avg || 1;
  const variance = safe.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
  const std = Math.sqrt(variance);

  const rocResult = calcRateOfChange(safe);
  const uiResult = calcUlcerIndex(safe, dcglW);

  // Linear trend slope
  const xMean = (n - 1) / 2;
  const yMean = avg;
  const slope = safe.reduce((acc, y, i) => acc + (i - xMean) * (y - yMean), 0) /
    (safe.reduce((acc, _, i) => acc + (i - xMean) ** 2, 1) || 1);
  const normSlope = Math.min(Math.abs(slope / (dcglW || 1)), 1);

  const classRankMap: Record<string, number> = { class_1: 1.0, class_2: 0.67, class_3: 0.33 };

  return {
    avgRatio: Math.min(avg / (dcglW || 1), 2),
    maxRatio: Math.min(max / (dcglW || 1), 3),
    roc: Math.min(rocResult.absRoc / 100, 1),
    ulcerNorm: uiResult.normalised,
    exceedancePct: safe.filter(v => v > dcglW).length / n,
    stdCv: Math.min(std / (mean || 1), 2),
    trendSlope: normSlope,
    classRank: classRankMap[classification] ?? 0.5,
    readingCount: Math.min(n / 20, 1),
  };
}
