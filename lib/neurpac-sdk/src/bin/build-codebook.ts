#!/usr/bin/env tsx
/**
 * Guardian Posse Nucleus Codec — Codebook Builder (S-05)
 *
 * Runs GCQ (Geometric Centroid Quantization) — Invention GP-#34 —
 * on synthetic training data and saves the optimised codebook to
 * .nucleus/codebook.json so field servers can load it on startup
 * instead of using uniform initial centroids.
 *
 * Algorithm: LBG with GCQ bitwise-majority-vote centroid update.
 *   - Training set: 4000 synthetic 2-byte vectors (random + edge coverage)
 *   - K = 16 centroids (4-bit codeword space, matching CODEBOOK_SIZE)
 *   - Max 300 iterations; stops when total distortion changes < 0.1
 *   - Centroid update: bitwise majority vote — minimises total Hamming
 *     distance (GCQ.1 property from formal/LeapB/GCQ_Properties.thy)
 *
 * Usage:
 *   pnpm --filter @guardian-posse/neurpac-sdk run build:codebook
 * Or via shell wrapper:
 *   bash scripts/offline/build-codebook.sh
 *
 * Output: $REPO_ROOT/.nucleus/codebook.json
 */
import { randomBytes } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { CODEBOOK_SIZE, BLOCK_BYTES, CODEBOOK_ID, type CodebookEntry } from "../codec.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

// ── Constants ─────────────────────────────────────────────────────────────────

const TRAINING_SIZE = 4_000;
const MAX_ITER      = 300;
const CONVERGE_EPS  = 0.1;   // stop when |ΔD| < this per iteration

// ── Helpers ───────────────────────────────────────────────────────────────────

function hammingDistance(a: number[], b: number[]): number {
  return a.reduce((sum, v, i) => {
    let xor = (v ^ b[i]) >>> 0;
    let d = 0;
    while (xor) { d += xor & 1; xor >>>= 1; }
    return sum + d;
  }, 0);
}

/**
 * GCQ centroid: bitwise majority vote over a cluster.
 * For each bit position, the centroid bit = 1 iff strictly more than half
 * the cluster members have that bit set (minimises total Hamming distance).
 */
function gcqCentroid(cluster: number[][]): number[] {
  return Array.from({ length: BLOCK_BYTES }, (_, byteIdx) => {
    let result = 0;
    for (let bit = 0; bit < 8; bit++) {
      const ones = cluster.filter(v => (v[byteIdx] >> bit) & 1).length;
      if (ones * 2 > cluster.length) result |= (1 << bit);
    }
    return result;
  });
}

// ── Training data ─────────────────────────────────────────────────────────────

/**
 * Generates TRAINING_SIZE synthetic 2-byte training vectors.
 * Mix of:
 *   - 3936 uniform-random bytes (covers the full 16-bit space)
 *   - 64 edge patterns (0x00, 0xFF, 0xAA, 0x55, 0x0F, 0xF0, 0x3C, 0xC3
 *     crossed with themselves) — ensures extremes are covered
 */
function generateTrainingData(): number[][] {
  const data: number[][] = [];

  // Uniform random
  const buf = randomBytes(TRAINING_SIZE * BLOCK_BYTES);
  for (let i = 0; i < TRAINING_SIZE; i++) {
    data.push([buf[i * BLOCK_BYTES], buf[i * BLOCK_BYTES + 1]]);
  }

  // Edge coverage
  const edges = [0x00, 0xFF, 0xAA, 0x55, 0x0F, 0xF0, 0x3C, 0xC3];
  for (const a of edges) {
    for (const b of edges) {
      data.push([a, b]);
    }
  }

  return data;
}

// ── LBG with GCQ centroid ─────────────────────────────────────────────────────

function runGCQ(training: number[][]): CodebookEntry[] {
  // Forgy initialisation: stride-spaced samples from training set
  const centroids: number[][] = Array.from({ length: CODEBOOK_SIZE }, (_, k) => {
    const idx = Math.floor((k / CODEBOOK_SIZE) * training.length);
    return [...training[idx]];
  });

  let prevDistortion = Infinity;

  for (let iter = 0; iter < MAX_ITER; iter++) {
    // Assignment: each training vector → nearest centroid (Hamming distance)
    const clusters: number[][][] = Array.from({ length: CODEBOOK_SIZE }, () => []);
    for (const vec of training) {
      let minDist = Infinity;
      let minIdx  = 0;
      for (let k = 0; k < CODEBOOK_SIZE; k++) {
        const d = hammingDistance(vec, centroids[k]);
        if (d < minDist) { minDist = d; minIdx = k; }
      }
      clusters[minIdx].push(vec);
    }

    // Update: GCQ bitwise-majority centroid
    let totalDistortion = 0;
    for (let k = 0; k < CODEBOOK_SIZE; k++) {
      if (clusters[k].length === 0) {
        // Empty cluster: reinitialise to a random training vector
        const ri = Math.floor(Math.random() * training.length);
        centroids[k] = [...training[ri]];
      } else {
        centroids[k] = gcqCentroid(clusters[k]);
        totalDistortion += clusters[k].reduce(
          (s, v) => s + hammingDistance(v, centroids[k]), 0
        );
      }
    }

    process.stdout.write(
      `\r[build-codebook] iter ${String(iter + 1).padStart(3)} · distortion=${totalDistortion.toFixed(1)}   `
    );

    if (Math.abs(prevDistortion - totalDistortion) < CONVERGE_EPS) {
      process.stdout.write(`\n[build-codebook] Converged after ${iter + 1} iterations.\n`);
      break;
    }
    prevDistortion = totalDistortion;
  }
  process.stdout.write("\n");

  return centroids.map((c, i): CodebookEntry => ({
    idx:      i,
    centroid: c,
    uses:     0,
    worn:     false,
  }));
}

// ── Main ──────────────────────────────────────────────────────────────────────

const repoRoot   = process.env.REPO_ROOT ?? path.resolve(__dirname, "../../../..");
const outputDir  = path.join(repoRoot, ".nucleus");
const outputPath = path.join(outputDir, "codebook.json");

fs.mkdirSync(outputDir, { recursive: true });

console.log(`[build-codebook] Guardian Posse Nucleus Codec — GCQ Codebook Builder`);
console.log(`[build-codebook] K=${CODEBOOK_SIZE} centroids · ${BLOCK_BYTES}-byte blocks · max ${MAX_ITER} iterations`);
console.log(`[build-codebook] Generating ${TRAINING_SIZE + 64} training vectors...`);

const training  = generateTrainingData();
console.log(`[build-codebook] Running GCQ LBG optimisation...`);
const codebook  = runGCQ(training);

const output = {
  version:       "1",
  codebookId:    CODEBOOK_ID,
  generatedAt:   new Date().toISOString(),
  algorithm:     "LBG-GCQ-bitwise-majority",
  trainingSize:  training.length,
  codebookSize:  CODEBOOK_SIZE,
  blockBytes:    BLOCK_BYTES,
  entries:       codebook,
};

fs.writeFileSync(outputPath, JSON.stringify(output, null, 2), "utf8");

console.log(`[build-codebook] ✓ Codebook saved: ${outputPath}`);
console.log(`[build-codebook] Centroids (hex):`);
for (const e of codebook) {
  const hex = e.centroid.map(v => v.toString(16).padStart(2, "0")).join(" ");
  console.log(`  [${String(e.idx).padStart(2)}]  ${hex}`);
}
console.log(`[build-codebook] Done. Field servers will load this codebook at startup via NUCLEUS_CODEBOOK_PATH.`);
