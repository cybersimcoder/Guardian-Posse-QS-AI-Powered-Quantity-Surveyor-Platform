/**
 * @workspace/nucleus-pcm — PCM Innovation modules
 *
 * Browser-safe: uses only @workspace/verigate-contract for crypto (no node:crypto).
 * Each module accepts a PCMGeometricCard and implements one PCM innovation.
 */

import {
  hmacSha256hex,
  bytesToHex,
  hexToBytes,
} from "@workspace/verigate-contract";
import { hammingWeight, hammingDistance, kwwDecay, strToHex } from "./pcm-card.js";
import type { PCMGeometricCard } from "./pcm-card.js";
import type {
  NeurPacSourceBlock,
  NeurPacCodeword,
  WearProfile,
  WearOracleDecision,
  PhaseCoherenceConfig,
  PhaseCoherenceState,
  TemporallyWeightedBlock,
  PUFDerivedKey,
  PUFEnrollmentData,
  EvolutionCandidate,
  EvolutionResult,
  NormBinding,
  AnalogCodeword,
  TileRouteResult,
  JointTile,
  GeometricLookupResult,
  DualPortIsolationResult,
  WearRejectedCandidate,
  WearGatedResult,
  TemporalNormGateResult,
} from "./types.js";

// ---------------------------------------------------------------------------
// PCM-I: Wear Oracle
// ---------------------------------------------------------------------------

/**
 * WearOracle — cell fatigue as codebook retraining signal.
 * Extends US11422978B2.
 */
export class WearOracle {
  static readonly THETA_LOW = 0.1;
  static readonly THETA_HIGH = 10;

  constructor(private card: PCMGeometricCard) {}

  readProfile(): WearProfile {
    return this.card.readWearProfile();
  }

  analyzeProfile(profile: WearProfile): WearOracleDecision[] {
    const decisions: WearOracleDecision[] = [];

    for (const entry of profile.entries) {
      if (entry.normalizedWear < WearOracle.THETA_LOW) {
        decisions.push({
          action: "retrain",
          patternIndex: entry.patternIndex,
          reason: `wear=${entry.normalizedWear.toFixed(3)} < θ_low=${WearOracle.THETA_LOW}`,
        });
      } else if (entry.normalizedWear > WearOracle.THETA_HIGH) {
        decisions.push({
          action: "clone",
          patternIndex: entry.patternIndex,
          reason: `wear=${entry.normalizedWear.toFixed(3)} > θ_high=${WearOracle.THETA_HIGH}`,
        });
      }
    }

    return decisions;
  }

  run(): { profile: WearProfile; decisions: WearOracleDecision[] } {
    const profile = this.readProfile();
    const decisions = this.analyzeProfile(profile);
    return { profile, decisions };
  }
}

// ---------------------------------------------------------------------------
// PCM-II: Phase Coherence (Physical LSTM Forget Gate)
// ---------------------------------------------------------------------------

/**
 * PhaseCoherence — KWW retention decay as physical LSTM forget gate.
 * Extends US12199643B1.
 */
export class PhaseCoherence {
  constructor(
    private card: PCMGeometricCard,
    private config: PhaseCoherenceConfig
  ) {}

  apply(block: NeurPacSourceBlock, nowMs?: number): TemporallyWeightedBlock {
    const t = nowMs ?? Date.now();
    const state = this.card.getPhaseCoherenceState(this.config, t);

    const weightedBytes = new Uint8Array(block.bytes.length);
    const gate = state.forgetGateValue;
    for (let i = 0; i < block.bytes.length; i++) {
      weightedBytes[i] = Math.round((block.bytes[i] ?? 0) * gate);
    }

    const weightedBlock: NeurPacSourceBlock = { ...block, bytes: weightedBytes };

    const newHidden = new Float64Array(state.hiddenState.length);
    for (let i = 0; i < newHidden.length; i++) {
      newHidden[i] =
        gate * (state.hiddenState[i] ?? 0) +
        (1 - gate) * (block.bytes[i % block.bytes.length] ?? 0) / 255;
    }
    this.card.updatePhaseCoherenceState({
      hiddenState: newHidden,
      lastUpdateMs: t,
      forgetGateValue: gate,
    });

    return {
      block: weightedBlock,
      appliedForgetGate: gate,
      coherenceState: state,
    };
  }

  peek(nowMs?: number): PhaseCoherenceState {
    return this.card.getPhaseCoherenceState(this.config, nowMs ?? Date.now());
  }

  get effectiveHorizonMs(): number {
    const { tauDataMs, beta } = this.config;
    return tauDataMs * Math.pow(-Math.log(0.1), 1 / beta);
  }
}

// ---------------------------------------------------------------------------
// PCM-III: Dual-Port Isolation
// ---------------------------------------------------------------------------

/**
 * DualPortIsolation — hardware-enforced asymmetric codebook access gate.
 *
 * Physical PCM arrays carry separate read/write ports. PCM-III formalises
 * the invariant: encode operations address the upper half of the pattern
 * array (Port B, write port) and decode operations address the lower half
 * (Port A, read port). Any cross-port access is flagged as a violation.
 *
 * This is NOT a software lock — it models the physical silicon constraint.
 * The innovation is mapping the NeurPac encode/decode codebooks onto the
 * two port address spaces so that hardware isolation is a continuous
 * attestation property. Extends US12566548B2.
 */
export class DualPortIsolation {
  /** Fraction of codebook assigned to Port A (decode). Default 0.5 = 50/50 split. */
  static readonly PORT_SPLIT = 0.5;

  private portAAccesses = 0;
  private portBAccesses = 0;
  private _violationCount = 0;

  /**
   * @param card          PCM geometric card (for context binding only; port
   *                      split is logical, not a card method call).
   * @param codebookSize  Total number of pattern entries in the codebook.
   *                      Must match the NeurPac SDK configuration.
   */
  constructor(
    private readonly card: PCMGeometricCard,
    private readonly codebookSize = 32,
  ) {}

  /**
   * Verify that a geometric lookup result addresses the correct port space
   * for the given access mode.
   *
   * Port A: patternIndex ∈ [0, split)    → decode / read-port
   * Port B: patternIndex ∈ [split, N)    → encode / write-port
   */
  checkAccess(lookup: GeometricLookupResult, mode: "encode" | "decode"): DualPortIsolationResult {
    const split = Math.floor(this.codebookSize * DualPortIsolation.PORT_SPLIT);
    const inPortA = lookup.patternIndex < split;
    const portAssigned: "A" | "B" = inPortA ? "A" : "B";
    const portExpected: "A" | "B" = mode === "decode" ? "A" : "B";
    const violation = portAssigned !== portExpected;

    if (mode === "decode") this.portAAccesses++;
    else this.portBAccesses++;
    if (violation) this._violationCount++;

    const total = this.portAAccesses + this.portBAccesses;
    return {
      mode,
      patternIndex: lookup.patternIndex,
      portAAccesses: this.portAAccesses,
      portBAccesses: this.portBAccesses,
      violationCount: this._violationCount,
      isolationRatio: total > 0 ? 1 - this._violationCount / total : 1,
      violation,
      portAssigned,
      portExpected,
    };
  }

  /** Reset all counters (use at epoch boundary, not mid-session). */
  reset(): void {
    this.portAAccesses = 0;
    this.portBAccesses = 0;
    this._violationCount = 0;
  }

  /** Current isolation ratio across all accesses since last reset. */
  get isolationRatio(): number {
    const total = this.portAAccesses + this.portBAccesses;
    return total > 0 ? 1 - this._violationCount / total : 1;
  }

  get violationCount(): number { return this._violationCount; }
}

// ---------------------------------------------------------------------------
// PCM-IV: PUF Key Manager
// ---------------------------------------------------------------------------

/**
 * PUFKeyManager — fabrication-variance CRTA key seed.
 * The key is never stored; re-derived from the physical chip on demand.
 * Extends CRTA #01 (VeriGate Invention #01).
 */
export class PUFKeyManager {
  private enrollment: PUFEnrollmentData | null = null;

  constructor(private card: PCMGeometricCard) {}

  enroll(): PUFEnrollmentData {
    this.enrollment = this.card.enroll();
    return this.enrollment;
  }

  loadEnrollment(data: PUFEnrollmentData): void {
    this.enrollment = data;
  }

  deriveKey(): PUFDerivedKey {
    if (!this.enrollment) {
      throw new Error("PUFKeyManager: device not enrolled. Call enroll() first.");
    }
    return this.card.derivePUFKey(this.enrollment);
  }

  /** Get CRTA-ready hex key string. */
  getCRTAKeyHex(): string {
    return bytesToHex(this.deriveKey().keyBytes);
  }

  get isEnrolled(): boolean {
    return this.enrollment !== null;
  }
}

// ---------------------------------------------------------------------------
// PCM-V: In-PCM Evolution Engine
// ---------------------------------------------------------------------------

const EVOLUTION_RESIDUAL_THRESHOLD = 20;
const EVOLUTION_LEARNING_RATE = 0.1;

/**
 * EvolutionEngine — online VQ codebook updates on the FPGA/PCM card,
 * no CPU or network round-trip required.
 * Extends US11422978B2 + US12375101B1.
 */
export class EvolutionEngine {
  private pendingCandidates: EvolutionCandidate[] = [];

  constructor(
    private card: PCMGeometricCard,
    private residualThreshold = EVOLUTION_RESIDUAL_THRESHOLD,
    private learningRate = EVOLUTION_LEARNING_RATE
  ) {}

  observe(block: NeurPacSourceBlock, lookup: GeometricLookupResult): void {
    if (lookup.residual <= this.residualThreshold) return;

    const current = this.card.readPattern(lookup.patternIndex);
    const proposed = this._onlineVQStep(current, block.bytes);
    const estimatedResidualAfter = hammingDistance(block.bytes, proposed);

    this.pendingCandidates.push({
      patternIndex: lookup.patternIndex,
      currentPattern: current,
      proposedPattern: proposed,
      residualBefore: lookup.residual,
      estimatedResidualAfter,
    });
  }

  commit(): EvolutionResult {
    if (this.pendingCandidates.length === 0) {
      return {
        triggered: false,
        candidates: [],
        writtenToCard: false,
        completedAtMs: Date.now(),
      };
    }

    const written = this.pendingCandidates.every(c =>
      this.card.writeEvolvedPattern(c)
    );

    const result: EvolutionResult = {
      triggered: true,
      candidates: [...this.pendingCandidates],
      writtenToCard: written,
      completedAtMs: Date.now(),
    };

    this.pendingCandidates = [];
    return result;
  }

  /**
   * Commit only those pending candidates whose health score meets h_min.
   * Called by PCM-IX (WearGatedEvolution) during maintenance.
   *
   * @param healthFor  Maps patternIndex → health score h_j ∈ [0,1]
   * @param hMin       Minimum health to qualify; default = WearGatedEvolution.H_MIN
   */
  commitGated(
    healthFor: (patternIndex: number) => number,
    hMin = 0.1,
  ): EvolutionResult & { gatedCount: number } {
    const before = this.pendingCandidates.length;
    this.pendingCandidates = this.pendingCandidates.filter(
      c => healthFor(c.patternIndex) >= hMin
    );
    const gatedCount = before - this.pendingCandidates.length;
    const result = this.commit();
    return { ...result, gatedCount };
  }

  discard(): void {
    this.pendingCandidates = [];
  }

  get pendingCount(): number {
    return this.pendingCandidates.length;
  }

  private _onlineVQStep(current: Uint8Array, target: Uint8Array): Uint8Array {
    const result = Uint8Array.from(current);
    const bitsToFlip = Math.ceil(this.learningRate * current.length * 8);

    const diffs: { byteIdx: number; bitIdx: number }[] = [];
    for (let i = 0; i < Math.min(current.length, target.length); i++) {
      const diff = (current[i]! ^ target[i]!);
      for (let b = 7; b >= 0; b--) {
        if (diff & (1 << b)) diffs.push({ byteIdx: i, bitIdx: b });
      }
    }

    for (let k = 0; k < Math.min(bitsToFlip, diffs.length); k++) {
      const { byteIdx, bitIdx } = diffs[k]!;
      const mask = 1 << bitIdx;
      if (target[byteIdx]! & mask) {
        result[byteIdx]! |= mask;
      } else {
        result[byteIdx]! &= ~mask;
      }
    }

    return result;
  }
}

// ---------------------------------------------------------------------------
// PCM-VI: Geometric-Norm Chain Binding
// ---------------------------------------------------------------------------

/**
 * NormBinder — Hamming weight (geometric norm) anchored CRTA chain.
 * Closes the cross-sourceblock replay gap in CRTA Invention #01.
 */
export class NormBinder {
  static compute(block: NeurPacSourceBlock): NormBinding {
    const hw = hammingWeight(block.bytes);
    return {
      hammingWeight: hw,
      geometricNorm: hw,
      includedInCrta: true,
    };
  }

  static buildCRTAMaterial(
    codeword: Omit<NeurPacCodeword, "crtaTag">,
    normBinding: NormBinding,
    prevTag: string
  ): string {
    return JSON.stringify({
      codebookId: codeword.codebookId,
      ver: codeword.version,
      bits: codeword.bits,
      seq: codeword.sequence,
      normH: normBinding.hammingWeight,
      prev: prevTag,
    });
  }

  /**
   * Compute the norm-bound CRTA tag (browser-safe).
   * @param keyHex  32-byte HMAC key as lowercase hex string
   * @param material canonical string from buildCRTAMaterial
   */
  static computeTag(keyHex: string, material: string): string {
    return hmacSha256hex(keyHex, material);
  }

  static verifyTag(keyHex: string, material: string, tag: string): boolean {
    const expected = NormBinder.computeTag(keyHex, material);
    if (expected.length !== tag.length) return false;
    let diff = 0;
    for (let i = 0; i < expected.length; i++) {
      diff |= expected.charCodeAt(i) ^ tag.charCodeAt(i);
    }
    return diff === 0;
  }
}

// ---------------------------------------------------------------------------
// PCM-VII: Analog Codec
// ---------------------------------------------------------------------------

/**
 * AnalogCodec — continuous PCM resistance interpolation codec.
 * Extends US11232076B2 (discrete codewords) into the analog domain.
 */
export class AnalogCodec {
  constructor(private card: PCMGeometricCard) {}

  encode(block: NeurPacSourceBlock): AnalogCodeword {
    return this.card.analogEncode(block.bytes);
  }

  decode(codeword: AnalogCodeword): Uint8Array {
    return this.card.analogDecode(codeword);
  }

  static infoContent(bracketHammingSpread: number, mlcLevels: number): number {
    const arg = bracketHammingSpread * (mlcLevels - 1);
    return arg > 0 ? Math.log2(arg) : 0;
  }
}

// ---------------------------------------------------------------------------
// PCM-VIII: Geodesic Voronoi Tile Network
// ---------------------------------------------------------------------------

/**
 * GeodesicTileNetwork — distributes NeurPac codebook across humanoid joints.
 * Extends US12375101B1 to intra-robot kinematic-chain partitioning on S³.
 */
export class GeodesicTileNetwork {
  constructor(
    private card: PCMGeometricCard,
    private tiles: JointTile[]
  ) {
    if (tiles.length === 0) throw new Error("GeodesicTileNetwork: no tiles configured");
  }

  route(block: NeurPacSourceBlock): TileRouteResult {
    return this.card.routeToTile(block.bytes, this.tiles);
  }

  addTile(tile: JointTile): void {
    this.tiles.push(tile);
  }

  get tileCount(): number {
    return this.tiles.length;
  }

  static buildHumanoidTiles(): JointTile[] {
    const joints = [
      "spine-base", "spine-mid", "neck", "head",
      "shoulder-left", "elbow-left", "wrist-left", "hand-left",
      "shoulder-right", "elbow-right", "wrist-right", "hand-right",
      "hip-left", "knee-left", "ankle-left", "foot-left",
      "hip-right", "knee-right", "ankle-right", "foot-right",
      "thumb-left", "thumb-right", "index-left", "index-right",
    ];

    return joints.map((id, i) => {
      const angle = (i / joints.length) * 2 * Math.PI;
      const s = Math.sin(angle / 2), c = Math.cos(angle / 2);
      const norm = Math.sqrt(1 + s * s + 0);
      return {
        tileId: id,
        centroidQuaternion: [c / norm, s / norm, 0, 0] as [number, number, number, number],
        codebookSubsetIndices: [],
      };
    });
  }
}

// ---------------------------------------------------------------------------
// PCM-IX: Wear-Gated Evolution  (PCM-I × PCM-V composition)
// ---------------------------------------------------------------------------

/**
 * WearGatedEvolution — safety gate for centroid election.
 *
 * Composes PCM-I (WearOracle) and PCM-V (EvolutionEngine): the evolution
 * engine's online VQ update is gated by cell health, so exhausted patterns
 * (normalizedWear > θ_high) are never elected as new centroids regardless
 * of their residual score.
 *
 * Health score: h_j = max(0, 1 − n̂_j / θ_high)
 *
 * Formal safety property (PCM-IX.2, Isabelle-proved in PCM_Compositions.thy,
 * theorem pcm_ix_wear_gate):
 *   ∀j, n̂_j > θ_high → h_j = 0 → pattern excluded from centroid election.
 *
 * Health is bounded: h_j ∈ [0, 1] for all non-negative wear (PCM-IX.1,
 * theorem pcm_ix_health_bounded).
 */
export class WearGatedEvolution {
  /** Minimum health score for a pattern to qualify as a centroid candidate. */
  static readonly H_MIN = 0.1;

  /**
   * Health score for a pattern given its normalised wear.
   *   h_j = max(0, 1 − normalizedWear / θ_high)
   * h_j = 0 iff normalizedWear ≥ θ_high (Isabelle: pcm_ix_wear_gate).
   */
  static health(normalizedWear: number, θHigh = WearOracle.THETA_HIGH): number {
    return Math.max(0, 1 - normalizedWear / θHigh);
  }

  /**
   * Filter an EvolutionEngine candidate list by wear health.
   *
   * Returns admitted candidates (h_j ≥ H_MIN) and rejected candidates
   * (h_j < H_MIN) with their computed health scores.
   *
   * Call EvolutionEngine.commitGated() with the healthFor closure produced
   * here to atomically filter and commit in one step.
   */
  static gate(
    candidates: ReturnType<EvolutionEngine["commit"]>["candidates"],
    wearProfile: WearProfile,
    hMin = WearGatedEvolution.H_MIN,
  ): WearGatedResult {
    const wearMap = new Map<number, number>(
      wearProfile.entries.map(e => [e.patternIndex, e.normalizedWear])
    );

    const admitted: EvolutionCandidate[] = [];
    const rejected: WearRejectedCandidate[] = [];

    for (const c of candidates) {
      const nw = wearMap.get(c.patternIndex) ?? 0;
      const h = WearGatedEvolution.health(nw);
      if (h >= hMin) {
        admitted.push(c);
      } else {
        rejected.push({ candidate: c, normalizedWear: nw, health: h });
      }
    }

    return { admitted, rejected, gatedCount: rejected.length };
  }

  /**
   * Build the healthFor closure expected by EvolutionEngine.commitGated().
   * Unknown patterns (no wear data) are treated as fully healthy (h = 1).
   */
  static healthFor(wearProfile: WearProfile): (patternIndex: number) => number {
    const wearMap = new Map<number, number>(
      wearProfile.entries.map(e => [e.patternIndex, e.normalizedWear])
    );
    return (patternIndex: number) => {
      const nw = wearMap.get(patternIndex) ?? 0;
      return WearGatedEvolution.health(nw);
    };
  }
}

// ---------------------------------------------------------------------------
// PCM-X: Temporal Norm Gate  (PCM-II × PCM-VI composition)
// ---------------------------------------------------------------------------

/**
 * TemporalNormGate — time-contracted Hamming-weight admission gate.
 *
 * Composes PCM-II (PhaseCoherence) and PCM-VI (NormBinder): the norm
 * threshold θ used as codebook anchor material contracts proportionally to
 * the KWW forget gate, so blocks arriving after a long idle interval must
 * have a LOWER Hamming weight to be admitted.
 *
 *   θ(Δt) = θ_max · KWW(Δt/τ; β) = θ_max · exp(−(Δt/τ)^β)
 *
 * Formal monotonicity property (PCM-X.2, Isabelle-proved in
 * PCM_Compositions.thy, theorem pcm_x_threshold_antitone):
 *   Δt₁ ≤ Δt₂ → θ(Δt₁) ≥ θ(Δt₂)
 *
 * The KWW gate value kwwForgetGate = θ/θ_max is numerically identical to
 * the PhaseCoherence forget gate f_t when τ and β are shared — making
 * PCM-X the norm-space analogue of the PCM-II codec-space gate.
 */
export class TemporalNormGate {
  /** Maximum norm threshold (a 128-bit fully-set block has ‖B‖_H = 128). */
  static readonly THETA_MAX = 128;

  /**
   * Contracted threshold θ(Δt) = θ_max · KWW(Δt/τ; β).
   * Monotone decreasing in Δt (Isabelle: pcm_x_threshold_antitone).
   */
  static threshold(
    θMax: number,
    deltaMs: number,
    tauMs: number,
    beta: number,
  ): number {
    const t = Math.max(0, deltaMs) / tauMs;
    const kww = Math.exp(-Math.pow(t, beta));
    return θMax * kww;
  }

  /**
   * Admit a sourceblock iff its Hamming weight is within the time-contracted
   * threshold. The returned kwwForgetGate is comparable to PhaseCoherence f_t
   * when τ and β are shared (same KWW parameterisation).
   */
  static admit(
    block: NeurPacSourceBlock,
    deltaMs: number,
    tauMs: number,
    beta: number,
    θMax = TemporalNormGate.THETA_MAX,
  ): TemporalNormGateResult {
    const hw = hammingWeight(block.bytes);
    const θ = TemporalNormGate.threshold(θMax, deltaMs, tauMs, beta);
    return {
      hammingWeight: hw,
      threshold: θ,
      admitted: hw <= θ,
      deltaMs,
      kwwForgetGate: θMax > 0 ? θ / θMax : 1,
    };
  }
}
