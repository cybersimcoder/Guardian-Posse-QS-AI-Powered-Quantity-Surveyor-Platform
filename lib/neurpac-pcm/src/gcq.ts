/**
 * Geometric Centroid Quantization (GCQ) — Invention #34
 *
 * Lattice-constrained LBG codebook design for the G_k^(1) lattice.
 *
 * The G_k^(1) lattice for NeurPac is the Hamming hypercube {0,1}^n — binary
 * patterns of `patternBits` bits. The Euclidean centroid of a cluster of binary
 * vectors need not be binary; GCQ replaces it with the *lattice centroid*:
 * the bitwise majority vote (bit i = 1 iff strictly more than half the cluster
 * members have bit i set), which is the unique point in {0,1}^n that minimizes
 * the total Hamming distance to the cluster (GCQ.1).
 *
 * The LBG iteration with this centroid step has non-increasing total distortion
 * (GCQ.2) and every fixed point is a local minimum of D over ({0,1}^n)^M (GCQ.3).
 *
 * Formal proofs: formal/LeapB/GCQ_Properties.thy
 * Patent application filed 2026-07-07 (Invention #34).
 * Live production backing: gcq() and GcqCodebook used by PCMSurrogateCard init.
 *
 * SCOPE (honest):
 * GCQ finds a *locally* optimal codebook — the same guarantee as standard LBG.
 * Global optimality is NP-hard (k-means hardness reduction applies). Multiple
 * restarts with different seeds improve solution quality in practice.
 * The codebook lives on {0,1}^n, not on a continuous Euclidean lattice — the
 * G_k^(1) lattice here refers to the discrete binary hypercube used by the
 * NeurPac PCM codebook, not a continuous algebraic lattice.
 */

import { hammingDistance } from "./pcm-card.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface GcqConfig {
  codebookSize: number;
  patternBits: number;
  /** Maximum LBG iterations. Default 200. */
  maxIterations?: number;
  /** Stop when ΔD ≤ this value per iteration. Default 0 (run until no change). */
  minDistortionDelta?: number;
  /** Seed for deterministic Forgy initialisation. */
  seed?: string;
}

export interface GcqResult {
  codebook: Uint8Array[];
  finalDistortion: number;
  iterations: number;
  converged: boolean;
  distortionHistory: number[];
}

export interface GcqClusterStats {
  clusterIndex: number;
  size: number;
  totalDistortion: number;
  centroid: Uint8Array;
}

// ---------------------------------------------------------------------------
// Lattice centroid
// ---------------------------------------------------------------------------

/**
 * Bitwise majority centroid — the lattice centroid for {0,1}^n.
 *
 * bit_i(c*) = 1  iff  #{x ∈ cluster : bit_i(x) = 1} > |cluster| / 2
 *           = 0  on a tie (deterministic tiebreak toward 0)
 *
 * Theorem GCQ.1 (Bitwise-median optimality):
 *   c* = argmin_{c ∈ {0,1}^n} Σ_{x ∈ cluster} d_H(x, c)
 *
 * Proof sketch: d_H decomposes per bit: d_H(x, c) = Σ_i (x_i XOR c_i).
 * Each bit position is independent; choosing c_i = majority(cluster, i)
 * minimises the per-bit disagreement count. Summing over bits gives the result. □
 *
 * Time: O(|cluster| · patternBits).
 */
export function bitwiseMajorityCentroid(
  cluster: Uint8Array[],
  patternBits: number,
): Uint8Array {
  const byteLen = Math.ceil(patternBits / 8);
  if (cluster.length === 0) return new Uint8Array(byteLen);

  const bitCounts = new Float64Array(patternBits);
  for (const pattern of cluster) {
    for (let i = 0; i < patternBits; i++) {
      const byteIdx = i >>> 3;
      const bitIdx = 7 - (i & 7);
      if ((pattern[byteIdx]! >>> bitIdx) & 1) bitCounts[i]!++;
    }
  }

  const centroid = new Uint8Array(byteLen);
  const threshold = cluster.length / 2;
  for (let i = 0; i < patternBits; i++) {
    if (bitCounts[i]! > threshold) {
      centroid[i >>> 3]! |= (1 << (7 - (i & 7)));
    }
  }
  return centroid;
}

// ---------------------------------------------------------------------------
// Distortion
// ---------------------------------------------------------------------------

/**
 * Total distortion: sum of minimum Hamming distances from each training block
 * to its nearest codebook entry.
 */
export function totalDistortion(trainingData: Uint8Array[], codebook: Uint8Array[]): number {
  let D = 0;
  for (const block of trainingData) {
    let minDist = Infinity;
    for (const c of codebook) {
      const d = hammingDistance(block, c);
      if (d < minDist) minDist = d;
    }
    D += minDist;
  }
  return D;
}

// ---------------------------------------------------------------------------
// GCQ: Lattice-constrained LBG
// ---------------------------------------------------------------------------

/**
 * GCQ: Geometric Centroid Quantization — lattice-constrained LBG.
 *
 * Algorithm:
 *   0. Initialise codebook (Forgy: M distinct training blocks, deterministic).
 *   1. Assignment: assign each training block to its nearest centroid (Hamming).
 *   2. Update: replace each centroid c_j with bitwiseMajorityCentroid(cluster_j).
 *   3. Repeat until D does not decrease by more than minDistortionDelta.
 *
 * Theorem GCQ.2 (Distortion non-increase): D_{t+1} ≤ D_t at every iteration.
 * Proof sketch:
 *   (a) Assignment step: reassigning each block to the nearest centroid cannot
 *       increase D (by definition of nearest-centroid assignment).
 *   (b) Update step: bitwiseMajorityCentroid minimises Σ d_H(x, c) over c ∈ {0,1}^n
 *       for each fixed cluster (GCQ.1) → D decreases or stays.
 *   Combining: D_{t+1} ≤ D_t. □
 *
 * Theorem GCQ.3 (Fixed-point local optimality): At convergence, no single-entry
 * centroid replacement in {0,1}^n can decrease D **measured against the fixed
 * point's own partition** (assignment held fixed — the standard Lloyd/LBG
 * "coordinate-wise stationarity" statement).
 * Proof sketch: At a fixed point c_j = bitwiseMajority(V_j) for all j; GCQ.1
 * guarantees c_j minimises Sum_{x in V_j} d_H(x, c) over all c in {0,1}^n; so
 * replacing any single c_j while holding V_j fixed cannot decrease that term. □
 * (Scope note: this does not claim that a replacement combined with a FULL
 * re-optimised nearest-neighbour reassignment can never decrease the true,
 * re-assigned total distortion — that is a different, open question. See the
 * "HONEST SCOPE" note in formal/LeapB/GCQ_Properties.thy.)
 */
export function gcq(
  trainingData: Uint8Array[],
  config: GcqConfig,
  initialCodebook?: Uint8Array[],
): GcqResult {
  const {
    codebookSize: M,
    patternBits,
    maxIterations = 200,
    minDistortionDelta = 0,
  } = config;

  if (trainingData.length === 0) throw new Error("GCQ: training data must be non-empty");
  if (M <= 0 || M > trainingData.length) {
    throw new Error(`GCQ: codebookSize M=${M} must be in (0, |data|=${trainingData.length}]`);
  }

  let codebook: Uint8Array[] = initialCodebook
    ? initialCodebook.map(p => Uint8Array.from(p))
    : _forgyInit(trainingData, M, config.seed);

  const distortionHistory: number[] = [];
  let prevD = Infinity;
  let iterations = 0;
  let converged = false;

  for (let iter = 0; iter < maxIterations; iter++) {
    iterations++;

    // ── Assignment step ──────────────────────────────────────────────────────
    const clusters: Uint8Array[][] = Array.from({ length: M }, () => []);
    for (const block of trainingData) {
      let best = { index: 0, dist: Infinity };
      for (let j = 0; j < M; j++) {
        const d = hammingDistance(block, codebook[j]!);
        if (d < best.dist) best = { index: j, dist: d };
      }
      clusters[best.index]!.push(block);
    }

    // Empty cluster rescue: re-seat on the globally worst-covered block
    for (let j = 0; j < M; j++) {
      if (clusters[j]!.length === 0) {
        let worst: Uint8Array = trainingData[0]!;
        let worstDist = -1;
        for (const block of trainingData) {
          let minDist = Infinity;
          for (let k = 0; k < M; k++) {
            const d = hammingDistance(block, codebook[k]!);
            if (d < minDist) minDist = d;
          }
          if (minDist > worstDist) { worstDist = minDist; worst = block; }
        }
        clusters[j]!.push(worst);
      }
    }

    // ── Lattice-centroid update step ─────────────────────────────────────────
    for (let j = 0; j < M; j++) {
      codebook[j] = bitwiseMajorityCentroid(clusters[j]!, patternBits);
    }

    // ── Convergence check ────────────────────────────────────────────────────
    const D = totalDistortion(trainingData, codebook);
    distortionHistory.push(D);
    if (prevD - D <= minDistortionDelta) { converged = true; break; }
    prevD = D;
  }

  return {
    codebook,
    finalDistortion: distortionHistory[distortionHistory.length - 1] ?? 0,
    iterations,
    converged,
    distortionHistory,
  };
}

/**
 * Per-cluster statistics for a trained GCQ codebook.
 * Useful for diagnostics and the NeurPacHowItWorks demo display.
 */
export function gcqClusterStats(
  trainingData: Uint8Array[],
  codebook: Uint8Array[],
  patternBits: number,
): GcqClusterStats[] {
  const M = codebook.length;
  const clusters: Uint8Array[][] = Array.from({ length: M }, () => []);
  for (const block of trainingData) {
    let best = { index: 0, dist: Infinity };
    for (let j = 0; j < M; j++) {
      const d = hammingDistance(block, codebook[j]!);
      if (d < best.dist) best = { index: j, dist: d };
    }
    clusters[best.index]!.push(block);
  }
  return codebook.map((centroid, j) => ({
    clusterIndex: j,
    size: clusters[j]!.length,
    totalDistortion: clusters[j]!.reduce((acc, b) => acc + hammingDistance(b, centroid), 0),
    centroid: Uint8Array.from(centroid),
  }));
}

/**
 * Run GCQ with multiple random restarts and return the best result.
 * The number of restarts trades computation for solution quality.
 */
export function gcqBestOfN(
  trainingData: Uint8Array[],
  config: GcqConfig,
  restarts: number,
): GcqResult {
  let best: GcqResult | null = null;
  for (let r = 0; r < restarts; r++) {
    const seed = config.seed ? `${config.seed}-restart-${r}` : `restart-${r}`;
    const result = gcq(trainingData, { ...config, seed });
    if (!best || result.finalDistortion < best.finalDistortion) best = result;
  }
  return best!;
}

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

/** Forgy initialisation: select M distinct patterns at random (deterministic). */
function _forgyInit(data: Uint8Array[], M: number, seed?: string): Uint8Array[] {
  const shuffled = [...data];
  let rng = seed
    ? [...seed].reduce((a, c) => Math.imul(a, 31) + c.charCodeAt(0) >>> 0, 0)
    : Math.floor(Math.random() * 2 ** 32);
  const next = () => {
    rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5;
    return (rng >>> 0) / 0xFFFFFFFF;
  };
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  return shuffled.slice(0, M).map(p => Uint8Array.from(p));
}
