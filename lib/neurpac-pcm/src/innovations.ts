/**
 * @workspace/neurpac-pcm — PCM Innovation modules
 *
 * Each export is a self-contained module for one PCM innovation.
 * Every module:
 *   1. Accepts a PCMGeometricCard (real hardware or surrogate — it doesn't care)
 *   2. Implements the innovation logic
 *   3. Returns typed result objects
 *
 * Modules are composable — the orchestrator wires them together, but they
 * can also be used standalone for testing or benchmarking.
 */

import { createHmac, createHash } from "node:crypto";
import { hammingWeight, hammingDistance, kwwDecay } from "./pcm-card.js";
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
} from "./types.js";

// ---------------------------------------------------------------------------
// PCM-I: Wear Oracle
// ---------------------------------------------------------------------------

/**
 * WearOracle — reads cell fatigue from the PCM card and decides which
 * codebook entries need retraining.
 *
 * Extends US11422978B2: retraining signal comes from physical wear state,
 * no software counters required.
 */
export class WearOracle {
  /** θ_low: entries below this fraction of mean wear are stale → retrain */
  static readonly THETA_LOW = 0.1;
  /** θ_high: entries above this fraction of mean wear are overused → clone */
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

  /** Run a full wear analysis cycle. */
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
 * PhaseCoherence — applies KWW temporal decay to the sourceblock before
 * codebook lookup, implementing the LSTM forget gate in physics.
 *
 * Extends US12199643B1: LSTM temporal modeling; the forget gate is now
 * physically implemented by PCM retention dynamics.
 */
export class PhaseCoherence {
  constructor(
    private card: PCMGeometricCard,
    private config: PhaseCoherenceConfig
  ) {}

  /**
   * Apply the physical forget gate to the sourceblock.
   * The hidden state stored in the PCM card decays by f_t = KWW(Δt) since
   * the last sourceblock was processed.
   */
  apply(block: NeurPacSourceBlock, nowMs?: number): TemporallyWeightedBlock {
    const t = nowMs ?? Date.now();
    const state = this.card.getPhaseCoherenceState(this.config, t);

    // Apply forget gate: weight the new block by f_t
    // (in real hardware, this modulates the FPGA distance weights)
    const weightedBytes = new Uint8Array(block.bytes.length);
    const gate = state.forgetGateValue;
    for (let i = 0; i < block.bytes.length; i++) {
      // Gate modulates certainty: high gate → full signal, low gate → bias toward 0
      weightedBytes[i] = Math.round((block.bytes[i] ?? 0) * gate);
    }

    const weightedBlock: NeurPacSourceBlock = { ...block, bytes: weightedBytes };

    // Update PCM hidden state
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

  /** Get current temporal context without modifying state. */
  peek(nowMs?: number): PhaseCoherenceState {
    return this.card.getPhaseCoherenceState(this.config, nowMs ?? Date.now());
  }

  /** Effective temporal horizon: time at which the forget gate falls below 0.1 */
  get effectiveHorizonMs(): number {
    const { tauDataMs, beta } = this.config;
    return tauDataMs * Math.pow(-Math.log(0.1), 1 / beta);
  }
}

// ---------------------------------------------------------------------------
// PCM-IV: PUF Key Manager
// ---------------------------------------------------------------------------

/**
 * PUFKeyManager — enrolls the PCM device on first boot and derives the
 * CRTA HMAC key from fabrication-variance measurements on subsequent boots.
 *
 * The key is never stored — it is re-derived from the physical chip on demand.
 * Extends CRTA #01 (VeriGate Invention #01).
 */
export class PUFKeyManager {
  private enrollment: PUFEnrollmentData | null = null;

  constructor(private card: PCMGeometricCard) {}

  /** First-time device enrollment. Store the returned helperData publicly. */
  enroll(): PUFEnrollmentData {
    this.enrollment = this.card.enroll();
    return this.enrollment;
  }

  /** Load previously stored helper data (called on boot after first enrollment). */
  loadEnrollment(data: PUFEnrollmentData): void {
    this.enrollment = data;
  }

  /** Derive the 256-bit key. Requires prior enrollment. */
  deriveKey(): PUFDerivedKey {
    if (!this.enrollment) {
      throw new Error("PUFKeyManager: device not enrolled. Call enroll() first.");
    }
    return this.card.derivePUFKey(this.enrollment);
  }

  /** Convenience: get CRTA-ready hex key string. */
  getCRTAKeyHex(): string {
    return this.deriveKey().keyBytes.toString("hex");
  }

  get isEnrolled(): boolean {
    return this.enrollment !== null;
  }
}

// ---------------------------------------------------------------------------
// PCM-V: In-PCM Evolution Engine
// ---------------------------------------------------------------------------

const EVOLUTION_RESIDUAL_THRESHOLD = 20; // d_H above which we trigger evolution
const EVOLUTION_LEARNING_RATE = 0.1;     // η — fraction of bits to flip

/**
 * EvolutionEngine — runs online VQ codebook updates on the FPGA/PCM card
 * without any CPU or network round-trip.
 *
 * Extends US11422978B2 + US12375101B1.
 */
export class EvolutionEngine {
  private pendingCandidates: EvolutionCandidate[] = [];

  constructor(
    private card: PCMGeometricCard,
    private residualThreshold = EVOLUTION_RESIDUAL_THRESHOLD,
    private learningRate = EVOLUTION_LEARNING_RATE
  ) {}

  /**
   * Called after every encode. If the residual is too high, compute an
   * evolution candidate (does NOT write yet — use commit() for that).
   */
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

  /**
   * Commit all pending evolution candidates to the PCM card.
   * Returns a result report. Non-blocking on real hardware (FPGA writes
   * happen async; this returns immediately in surrogate mode).
   */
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

  /** Discard pending candidates without writing. */
  discard(): void {
    this.pendingCandidates = [];
  }

  get pendingCount(): number {
    return this.pendingCandidates.length;
  }

  /**
   * Online VQ update: p^{t+1} = p^t + η * sign(b - p^t)
   * Discretized: flip the top ceil(η * k) differing bits toward b.
   */
  private _onlineVQStep(current: Uint8Array, target: Uint8Array): Uint8Array {
    const result = Uint8Array.from(current);
    const bitsToFlip = Math.ceil(this.learningRate * current.length * 8);

    // Find differing bits
    const diffs: { byteIdx: number; bitIdx: number }[] = [];
    for (let i = 0; i < Math.min(current.length, target.length); i++) {
      const diff = (current[i]! ^ target[i]!);
      for (let b = 7; b >= 0; b--) {
        if (diff & (1 << b)) diffs.push({ byteIdx: i, bitIdx: b });
      }
    }

    // Flip the first bitsToFlip differing bits toward target
    for (let k = 0; k < Math.min(bitsToFlip, diffs.length); k++) {
      const { byteIdx, bitIdx } = diffs[k]!;
      const mask = 1 << bitIdx;
      if (target[byteIdx]! & mask) {
        result[byteIdx]! |= mask;   // set to 1
      } else {
        result[byteIdx]! &= ~mask;  // set to 0
      }
    }

    return result;
  }
}

// ---------------------------------------------------------------------------
// PCM-VI: Geometric-Norm Chain Binding
// ---------------------------------------------------------------------------

/**
 * NormBinder — computes the Hamming weight (= geometric norm in G_k^(1)) of
 * the sourceblock and binds it into the CRTA chain material.
 *
 * Closes the cross-sourceblock replay gap in CRTA Invention #01.
 */
export class NormBinder {
  /**
   * Compute norm binding for a sourceblock.
   */
  static compute(block: NeurPacSourceBlock): NormBinding {
    const hw = hammingWeight(block.bytes);
    return {
      hammingWeight: hw,
      geometricNorm: hw,       // ||B||^2 in G_k^(1) equals Hamming weight
      includedInCrta: true,
    };
  }

  /**
   * Build the CRTA HMAC input material including the norm.
   *
   * Extended CRTA input = canonical({codebookId, ver, bits, seq, ||B||_H, prevTag})
   */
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
   * Compute the norm-bound CRTA tag.
   *
   * @param key   - 32-byte HMAC key (from PUFKeyManager or provisioned key)
   * @param material - canonical string from buildCRTAMaterial
   */
  static computeTag(key: Buffer | Uint8Array, material: string): string {
    return createHmac("sha256", key).update(material).digest("hex");
  }

  /**
   * Verify a norm-bound CRTA tag.
   */
  static verifyTag(
    key: Buffer | Uint8Array,
    material: string,
    tag: string
  ): boolean {
    const expected = NormBinder.computeTag(key, material);
    // Constant-time comparison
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
 * AnalogCodec — encodes sourceblocks using continuous PCM resistance
 * interpolation between adjacent codebook patterns.
 *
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

  /**
   * Information content captured by the analog codeword.
   * I(α*) = log2(||p_{j*+1} - p_{j*}||_H * (L - 1))
   */
  static infoContent(bracketHammingSpread: number, mlcLevels: number): number {
    const arg = bracketHammingSpread * (mlcLevels - 1);
    return arg > 0 ? Math.log2(arg) : 0;
  }
}

// ---------------------------------------------------------------------------
// PCM-VIII: Geodesic Voronoi Tile Network
// ---------------------------------------------------------------------------

/**
 * GeodesicTileNetwork — routes sourceblocks to the appropriate PCM tile
 * in a distributed humanoid joint network.
 *
 * Extends US12375101B1 (distributed edge/cloud split) to intra-robot
 * kinematic-chain partitioning on S³.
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

  /** Add a joint tile to the network. */
  addTile(tile: JointTile): void {
    this.tiles.push(tile);
  }

  get tileCount(): number {
    return this.tiles.length;
  }

  /**
   * Build a standard humanoid tile set (24 joints).
   * Centroid quaternions are unit quaternions derived from typical
   * joint primary-axis orientations (simplified for scaffolding).
   */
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
      // Deterministic quaternion per joint from index
      const angle = (i / joints.length) * 2 * Math.PI;
      const axis = [Math.cos(angle / 2), Math.sin(angle / 2), 0] as const;
      const norm = Math.sqrt(axis[0] ** 2 + axis[1] ** 2 + axis[2] ** 2 + 1);
      return {
        tileId: id,
        centroidQuaternion: [
          1 / norm,
          axis[0] / norm,
          axis[1] / norm,
          axis[2] / norm,
        ] as [number, number, number, number],
        codebookSubsetIndices: [],  // populated when full codebook is available
      };
    });
  }
}
