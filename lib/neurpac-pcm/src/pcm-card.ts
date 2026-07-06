/**
 * PCM Geometric Math Card — hardware interface and software surrogate
 *
 * PCMGeometricCard is the hardware abstraction layer. Every real PCM card
 * (when AtomBeam delivers the silicon) implements this interface.
 *
 * PCMSurrogateCard implements the same interface entirely in software so the
 * orchestrator can run and be tested today without any hardware.
 *
 * Surrogate fidelity policy:
 *   - Functional behavior is preserved (same outputs for same inputs)
 *   - Physical properties (resistance, latency, PUF entropy) are simulated
 *     using deterministic math or CSPRNG seeded from device metadata
 *   - All surrogate methods note their simulation approach in comments
 */

import { createHmac, createHash, randomBytes } from "node:crypto";
import type {
  GeometricLookupResult,
  WearProfile,
  CellWearEntry,
  PhaseCoherenceState,
  PhaseCoherenceConfig,
  PUFEnrollmentData,
  PUFDerivedKey,
  EvolutionCandidate,
  AnalogCodeword,
  TileRouteResult,
  JointTile,
} from "./types.js";

// ---------------------------------------------------------------------------
// Hardware interface
// ---------------------------------------------------------------------------

/**
 * PCMGeometricCard — the hardware boundary.
 *
 * A real implementation of this interface is a CXL/PCIe PCM card that:
 *   - Stores codebook patterns in phase-change memory cells
 *   - Runs geometric k-d tree lookup in an FPGA distance engine
 *   - Exposes wear data from cell resistance telemetry
 *   - Derives CRTA keys from fabrication-variance PUF
 *   - Supports dual-port isolation (PCM-III — enforced by silicon, no API needed)
 */
export interface PCMGeometricCard {
  readonly deviceId: string;
  readonly codebookSize: number;    // N — number of codebook patterns
  readonly patternBits: number;     // k — bits per pattern (64 | 128 | 200)
  readonly mode: "hardware" | "surrogate";

  /** PCM geometric k-d tree lookup. Returns nearest pattern in Hamming space. */
  geometricLookup(sourceblock: Uint8Array): GeometricLookupResult;

  /** PCM-I: Read cell resistance drift profile as wear histogram. */
  readWearProfile(): WearProfile;

  /** PCM-II: Read current KWW phase coherence state. */
  getPhaseCoherenceState(config: PhaseCoherenceConfig, nowMs: number): PhaseCoherenceState;

  /** PCM-II: Update hidden state after processing a sourceblock. */
  updatePhaseCoherenceState(newState: PhaseCoherenceState): void;

  /** PCM-IV: Derive the 256-bit PUF key from fabrication variance. */
  derivePUFKey(enrollment: PUFEnrollmentData): PUFDerivedKey;

  /** PCM-IV: Enroll this device (first boot). Returns helper data to store publicly. */
  enroll(): PUFEnrollmentData;

  /** PCM-V: Write an evolved codebook pattern back to the PCM array. */
  writeEvolvedPattern(candidate: EvolutionCandidate): boolean;

  /** PCM-VII: Compute continuous analog interpolation coordinate. */
  analogEncode(sourceblock: Uint8Array): AnalogCodeword;

  /** PCM-VII: Reconstruct sourceblock from analog codeword. */
  analogDecode(codeword: AnalogCodeword): Uint8Array;

  /** PCM-VIII: Route sourceblock to the appropriate geodesic Voronoi tile(s). */
  routeToTile(sourceblock: Uint8Array, tiles: JointTile[]): TileRouteResult;

  /** Read all codebook patterns (used by evolution engine). */
  readPattern(index: number): Uint8Array;

  /** Write access count increment for a pattern (used by wear oracle surrogate). */
  incrementAccessCount(patternIndex: number): void;
}

// ---------------------------------------------------------------------------
// Software surrogate
// ---------------------------------------------------------------------------

/**
 * PCMSurrogateCard — runs entirely in Node.js without any PCM hardware.
 *
 * Instantiate with a codebook (array of Uint8Arrays) or let the surrogate
 * generate a random one of the requested size for testing.
 */
export class PCMSurrogateCard implements PCMGeometricCard {
  readonly mode = "surrogate" as const;
  readonly deviceId: string;
  readonly codebookSize: number;
  readonly patternBits: number;

  private codebook: Uint8Array[];
  private accessCounts: number[];
  private phaseState: PhaseCoherenceState | null = null;
  private pufEnrollment: PUFEnrollmentData | null = null;
  private sortedProjections: { index: number; projection: number }[] | null = null;

  constructor(options: {
    codebook?: Uint8Array[];
    codebookSize?: number;
    patternBits?: number;
    deviceId?: string;
  } = {}) {
    this.patternBits = options.patternBits ?? 128;
    this.codebookSize = options.codebook?.length ?? options.codebookSize ?? 256;
    this.deviceId = options.deviceId ?? `surrogate-${randomBytes(4).toString("hex")}`;

    if (options.codebook) {
      this.codebook = options.codebook;
    } else {
      // Generate deterministic pseudo-random codebook seeded from deviceId
      this.codebook = this._generateCodebook(
        this.codebookSize,
        this.patternBits,
        this.deviceId
      );
    }

    this.accessCounts = new Array(this.codebookSize).fill(0);
  }

  // ── PCM geometric lookup (surrogate: linear scan with Hamming distance) ──

  geometricLookup(sourceblock: Uint8Array): GeometricLookupResult {
    const start = performance.now();
    let best = { index: 0, dist: Infinity };

    for (let j = 0; j < this.codebook.length; j++) {
      const dist = hammingDistance(sourceblock, this.codebook[j]!);
      if (dist < best.dist) best = { index: j, dist };
    }

    this.accessCounts[best.index]!++;

    return {
      patternIndex: best.index,
      hammingDistance: best.dist,
      residual: best.dist,
      lookupLatencyNs: Math.round((performance.now() - start) * 1e6),
    };
  }

  readPattern(index: number): Uint8Array {
    const p = this.codebook[index];
    if (!p) throw new RangeError(`Pattern index ${index} out of range`);
    return Uint8Array.from(p);
  }

  incrementAccessCount(patternIndex: number): void {
    if (patternIndex < this.accessCounts.length) {
      this.accessCounts[patternIndex]!++;
    }
  }

  // ── PCM-I: Wear Oracle (surrogate: model access counts as cell cycles) ──

  readWearProfile(): WearProfile {
    const total = this.accessCounts.reduce((a, b) => a + b, 0);
    const mean = total / this.codebookSize;

    const entries: CellWearEntry[] = this.accessCounts.map((n, i) => ({
      patternIndex: i,
      estimatedCycles: n,                    // surrogate: 1 access = 1 cycle
      normalizedWear: mean > 0 ? n / mean : 1,
    }));

    return { entries, meanCycles: mean, capturedAtMs: Date.now() };
  }

  // ── PCM-II: Phase Coherence (surrogate: KWW decay in JavaScript) ──

  getPhaseCoherenceState(
    config: PhaseCoherenceConfig,
    nowMs: number
  ): PhaseCoherenceState {
    if (!this.phaseState) {
      const dim = this.patternBits;
      this.phaseState = {
        hiddenState: new Float64Array(dim).fill(0),
        lastUpdateMs: nowMs,
        forgetGateValue: 1.0,
      };
    }

    const dtMs = nowMs - this.phaseState.lastUpdateMs;
    const f = kwwDecay(dtMs, config.tauDataMs, config.beta);
    return { ...this.phaseState, forgetGateValue: f };
  }

  updatePhaseCoherenceState(newState: PhaseCoherenceState): void {
    this.phaseState = newState;
  }

  // ── PCM-IV: PUF Key (surrogate: HMAC over deviceId + helper data) ──

  enroll(): PUFEnrollmentData {
    // Surrogate: generate deterministic helper data from deviceId
    const helperData = createHmac("sha256", "pcm-puf-enrollment")
      .update(this.deviceId)
      .digest();

    this.pufEnrollment = {
      helperData,
      cellCount: 256,
      enrolledAtMs: Date.now(),
    };
    return this.pufEnrollment;
  }

  derivePUFKey(enrollment: PUFEnrollmentData): PUFDerivedKey {
    // Surrogate: HMAC(deviceId, helperData) → 256-bit key
    const keyBytes = createHmac("sha256", this.deviceId)
      .update(enrollment.helperData)
      .digest();

    return {
      keyBytes,
      minEntropy: 238,     // theoretical estimate for 256 PUF cells
      deviceId: this.deviceId,
    };
  }

  // ── PCM-V: In-PCM Evolution (surrogate: online VQ step in JS) ──

  writeEvolvedPattern(candidate: EvolutionCandidate): boolean {
    if (candidate.patternIndex >= this.codebook.length) return false;
    this.codebook[candidate.patternIndex] = Uint8Array.from(candidate.proposedPattern);
    // Invalidate sorted projection cache after codebook change
    this.sortedProjections = null;
    return true;
  }

  // ── PCM-VII: Analog Codec (surrogate: JavaScript linear algebra) ──

  analogEncode(sourceblock: Uint8Array): AnalogCodeword {
    const L = 32;
    const projs = this._getSortedProjections();

    // Binary search for bracket [j*, j*+1]
    const bProj = dotProduct(sourceblock, this._principalDirection());
    let lo = 0, hi = projs.length - 2;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (projs[mid]!.projection <= bProj && bProj <= projs[mid + 1]!.projection) {
        lo = mid; break;
      }
      if (projs[mid]!.projection < bProj) lo = mid + 1;
      else hi = mid - 1;
    }

    const jStarIdx = Math.max(0, Math.min(lo, projs.length - 2));
    const j0 = projs[jStarIdx]!.index;
    const j1 = projs[jStarIdx + 1]!.index;
    const p0 = this.codebook[j0]!;
    const p1 = this.codebook[j1]!;

    // α* = (b - p0)·(p1 - p0) / ||p1 - p0||^2
    const diff = vectorSubtract(sourceblock, p0);
    const direction = vectorSubtract(p1, p0);
    const alphaStar = dotProduct(diff, direction) / (dotProduct(direction, direction) || 1);
    const alphaClipped = Math.max(0, Math.min(1, alphaStar));
    const quantizedAlpha = Math.round(alphaClipped * (L - 1)) / (L - 1);

    // Reconstruction error
    const bHat = vectorLerp(p0, p1, quantizedAlpha);
    const recErr = squaredError(sourceblock, bHat);

    return {
      bracketIndex: j0,
      alpha: alphaClipped,
      quantizedAlpha,
      mlcLevels: L,
      reconstructionError: recErr,
    };
  }

  analogDecode(codeword: AnalogCodeword): Uint8Array {
    const projs = this._getSortedProjections();
    const jStarEntry = projs.find(e => e.index === codeword.bracketIndex);
    const jStarIdx = projs.indexOf(jStarEntry ?? projs[0]!);
    const j0 = projs[Math.max(0, jStarIdx)]!.index;
    const j1 = projs[Math.min(projs.length - 1, jStarIdx + 1)]!.index;

    return vectorLerp(this.codebook[j0]!, this.codebook[j1]!, codeword.quantizedAlpha);
  }

  // ── PCM-VIII: Geodesic Voronoi Router ──

  routeToTile(sourceblock: Uint8Array, tiles: JointTile[]): TileRouteResult {
    if (tiles.length === 0) throw new Error("No tiles configured");

    const start = performance.now();
    // Embed sourceblock as a unit quaternion (first 4 bytes → normalize)
    const q = blockToQuaternion(sourceblock);

    const ranked = tiles
      .map(tile => ({
        tile,
        dist: quaternionGeodesicDistance(q, tile.centroidQuaternion),
      }))
      .sort((a, b) => a.dist - b.dist);

    return {
      primaryTile: ranked[0]!.tile,
      secondaryTiles: ranked.slice(1, 3).map(r => r.tile),
      geodesicDistanceToPrimary: ranked[0]!.dist,
      routingLatencyNs: Math.round((performance.now() - start) * 1e6),
    };
  }

  // ── Private helpers ──

  private _generateCodebook(size: number, bits: number, seed: string): Uint8Array[] {
    const byteLen = Math.ceil(bits / 8);
    return Array.from({ length: size }, (_, i) => {
      const h = createHash("sha256").update(`${seed}:${i}`).digest();
      return h.subarray(0, byteLen);
    });
  }

  private _principalDirection(): Uint8Array {
    // Surrogate: use hash-derived fixed direction
    return createHash("sha256").update(`${this.deviceId}:principal`).digest()
      .subarray(0, Math.ceil(this.patternBits / 8));
  }

  private _getSortedProjections(): { index: number; projection: number }[] {
    if (this.sortedProjections) return this.sortedProjections;
    const dir = this._principalDirection();
    this.sortedProjections = this.codebook
      .map((p, i) => ({ index: i, projection: dotProduct(p, dir) }))
      .sort((a, b) => a.projection - b.projection);
    return this.sortedProjections;
  }
}

// ---------------------------------------------------------------------------
// Math utilities
// ---------------------------------------------------------------------------

/** KWW stretched exponential decay: e^(-(t/τ)^β) */
export function kwwDecay(dtMs: number, tauMs: number, beta: number): number {
  if (tauMs <= 0) return 0;
  return Math.exp(-Math.pow(dtMs / tauMs, beta));
}

export function hammingDistance(a: Uint8Array, b: Uint8Array): number {
  const len = Math.min(a.length, b.length);
  let dist = 0;
  for (let i = 0; i < len; i++) {
    let x = a[i]! ^ b[i]!;
    while (x) { dist += x & 1; x >>>= 1; }
  }
  return dist;
}

export function hammingWeight(b: Uint8Array): number {
  let w = 0;
  for (const byte of b) {
    let x = byte;
    while (x) { w += x & 1; x >>>= 1; }
  }
  return w;
}

function dotProduct(a: Uint8Array, b: Uint8Array): number {
  let sum = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) sum += (a[i]! & b[i]!).toString(2).split("1").length - 1;
  return sum;
}

function vectorSubtract(a: Uint8Array, b: Uint8Array): Uint8Array {
  // Treat each byte as a signed difference; clamp to [0,255]
  const result = new Uint8Array(Math.min(a.length, b.length));
  for (let i = 0; i < result.length; i++) {
    result[i] = Math.max(0, (a[i] ?? 0) - (b[i] ?? 0));
  }
  return result;
}

function vectorLerp(a: Uint8Array, b: Uint8Array, alpha: number): Uint8Array {
  const result = new Uint8Array(Math.min(a.length, b.length));
  for (let i = 0; i < result.length; i++) {
    result[i] = Math.round((1 - alpha) * (a[i] ?? 0) + alpha * (b[i] ?? 0));
  }
  return result;
}

function squaredError(a: Uint8Array, b: Uint8Array): number {
  let err = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    err += d * d;
  }
  return err;
}

function blockToQuaternion(b: Uint8Array): [number, number, number, number] {
  const w = (b[0] ?? 128) / 255;
  const x = (b[1] ?? 128) / 255;
  const y = (b[2] ?? 128) / 255;
  const z = (b[3] ?? 128) / 255;
  const norm = Math.sqrt(w * w + x * x + y * y + z * z) || 1;
  return [w / norm, x / norm, y / norm, z / norm];
}

function quaternionGeodesicDistance(
  q: [number, number, number, number],
  r: [number, number, number, number]
): number {
  const dot = Math.abs(q[0] * r[0] + q[1] * r[1] + q[2] * r[2] + q[3] * r[3]);
  return 2 * Math.acos(Math.min(1, dot));
}
