/**
 * PCM Geometric Math Card — hardware interface and software surrogate
 *
 * PCMGeometricCard is the hardware abstraction layer. Every real PCM card
 * implements this interface.
 *
 * PCMSurrogateCard implements the same interface entirely in software using
 * browser-safe crypto (no node:crypto dependency) so the orchestrator can
 * run in React/Vite as well as Node.js.
 *
 * Crypto strategy (browser-safe):
 *   - Hashing      → sha256hex from @workspace/verigate-contract
 *   - HMAC         → hmacSha256hex from @workspace/verigate-contract
 *   - Random bytes → crypto.getRandomValues (Web Crypto — available everywhere)
 *   - Byte conv    → bytesToHex / hexToBytes from @workspace/verigate-contract
 */

import {
  sha256hex,
  hmacSha256hex,
  bytesToHex,
  hexToBytes,
} from "@workspace/verigate-contract";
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
 * A real implementation is a CXL/PCIe PCM card that stores codebook patterns
 * in phase-change memory cells, runs geometric k-d tree lookup in FPGA,
 * exposes wear data from cell resistance telemetry, and derives CRTA keys
 * from fabrication-variance PUF.
 *
 * PCM-III (dual-port isolation) is enforced by silicon — no API surface needed.
 */
export interface PCMGeometricCard {
  readonly deviceId: string;
  readonly codebookSize: number;
  readonly patternBits: number;
  readonly mode: "hardware" | "surrogate";

  geometricLookup(sourceblock: Uint8Array): GeometricLookupResult;
  readWearProfile(): WearProfile;
  getPhaseCoherenceState(config: PhaseCoherenceConfig, nowMs: number): PhaseCoherenceState;
  updatePhaseCoherenceState(newState: PhaseCoherenceState): void;
  derivePUFKey(enrollment: PUFEnrollmentData): PUFDerivedKey;
  enroll(): PUFEnrollmentData;
  writeEvolvedPattern(candidate: EvolutionCandidate): boolean;
  analogEncode(sourceblock: Uint8Array): AnalogCodeword;
  analogDecode(codeword: AnalogCodeword): Uint8Array;
  routeToTile(sourceblock: Uint8Array, tiles: JointTile[]): TileRouteResult;
  readPattern(index: number): Uint8Array;
  incrementAccessCount(patternIndex: number): void;
}

// ---------------------------------------------------------------------------
// Browser-safe random bytes (Web Crypto — available in Node ≥14.17 and all browsers)
// ---------------------------------------------------------------------------

function randomHex(byteCount: number): string {
  const buf = new Uint8Array(byteCount);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

// ---------------------------------------------------------------------------
// Software surrogate
// ---------------------------------------------------------------------------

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
    this.deviceId = options.deviceId ?? `surrogate-${randomHex(4)}`;

    if (options.codebook) {
      this.codebook = options.codebook;
    } else {
      this.codebook = this._generateCodebook(
        this.codebookSize,
        this.patternBits,
        this.deviceId
      );
    }

    this.accessCounts = new Array(this.codebookSize).fill(0);
  }

  // ── Geometric lookup (surrogate: linear scan, Hamming distance) ──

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

  // ── PCM-I: Wear Oracle ──

  readWearProfile(): WearProfile {
    const total = this.accessCounts.reduce((a, b) => a + b, 0);
    const mean = total / this.codebookSize;

    const entries: CellWearEntry[] = this.accessCounts.map((n, i) => ({
      patternIndex: i,
      estimatedCycles: n,
      normalizedWear: mean > 0 ? n / mean : 1,
    }));

    return { entries, meanCycles: mean, capturedAtMs: Date.now() };
  }

  // ── PCM-II: Phase Coherence ──

  getPhaseCoherenceState(config: PhaseCoherenceConfig, nowMs: number): PhaseCoherenceState {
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

  // ── PCM-IV: PUF Key (surrogate: HMAC-chain keyed by deviceId) ──

  enroll(): PUFEnrollmentData {
    // helper data = HMAC(key="pcm-puf-enroll", data=deviceId)
    // We hex-encode the ASCII key string to satisfy hmacSha256hex's hex-key contract
    const keyHex = strToHex("pcm-puf-enrollment");
    const helperHex = hmacSha256hex(keyHex, this.deviceId);
    const helperData = hexToBytes(helperHex);

    this.pufEnrollment = {
      helperData,
      cellCount: 256,
      enrolledAtMs: Date.now(),
    };
    return this.pufEnrollment;
  }

  derivePUFKey(enrollment: PUFEnrollmentData): PUFDerivedKey {
    // key = HMAC(key=deviceId-as-hex, data=helperData-as-hex)
    const keyHex = strToHex(this.deviceId);
    const helperHex = bytesToHex(enrollment.helperData);
    const derivedHex = hmacSha256hex(keyHex, helperHex);
    const keyBytes = hexToBytes(derivedHex);

    return {
      keyBytes,
      minEntropy: 238,
      deviceId: this.deviceId,
    };
  }

  // ── PCM-V: In-PCM Evolution ──

  writeEvolvedPattern(candidate: EvolutionCandidate): boolean {
    if (candidate.patternIndex >= this.codebook.length) return false;
    this.codebook[candidate.patternIndex] = Uint8Array.from(candidate.proposedPattern);
    this.sortedProjections = null;
    return true;
  }

  // ── PCM-VII: Analog Codec ──

  analogEncode(sourceblock: Uint8Array): AnalogCodeword {
    const L = 32;
    const projs = this._getSortedProjections();
    const dir = this._principalDirection();

    const bProj = dotProduct(sourceblock, dir);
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

    const diff = vectorSubtract(sourceblock, p0);
    const direction = vectorSubtract(p1, p0);
    const denom = dotProduct(direction, direction) || 1;
    const alphaStar = dotProduct(diff, direction) / denom;
    const alphaClipped = Math.max(0, Math.min(1, alphaStar));
    const quantizedAlpha = Math.round(alphaClipped * (L - 1)) / (L - 1);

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
    const jStarIdx = jStarEntry ? projs.indexOf(jStarEntry) : 0;
    const j0 = projs[Math.max(0, jStarIdx)]!.index;
    const j1 = projs[Math.min(projs.length - 1, jStarIdx + 1)]!.index;
    return vectorLerp(this.codebook[j0]!, this.codebook[j1]!, codeword.quantizedAlpha);
  }

  // ── PCM-VIII: Geodesic Voronoi Router ──

  routeToTile(sourceblock: Uint8Array, tiles: JointTile[]): TileRouteResult {
    if (tiles.length === 0) throw new Error("No tiles configured");

    const start = performance.now();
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
      const h = sha256hex(`${seed}:codebook:${i}`);
      return hexToBytes(h).subarray(0, byteLen);
    });
  }

  private _principalDirection(): Uint8Array {
    const byteLen = Math.ceil(this.patternBits / 8);
    return hexToBytes(sha256hex(`${this.deviceId}:principal`)).subarray(0, byteLen);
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
// Math utilities (pure — no crypto, browser-safe)
// ---------------------------------------------------------------------------

/** KWW stretched exponential decay: e^(-(dt/τ)^β) */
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
  for (let i = 0; i < len; i++) {
    // Count shared set bits (AND + popcount)
    let x = a[i]! & b[i]!;
    while (x) { sum += x & 1; x >>>= 1; }
  }
  return sum;
}

function vectorSubtract(a: Uint8Array, b: Uint8Array): Uint8Array {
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

/** Encode an ASCII string as a lowercase hex string (for use as hmacSha256hex key). */
export function strToHex(s: string): string {
  return Array.from(new TextEncoder().encode(s))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}
