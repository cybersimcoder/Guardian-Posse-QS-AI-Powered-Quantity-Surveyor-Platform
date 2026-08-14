/**
 * @workspace/nucleus-pcm — shared types
 *
 * NeurPac types are defined here as compatible interfaces so this lib package
 * does not take a dependency on any artifact. Keep in sync with
 * artifacts/atombeam-grid/src/data/atombeamAdapter.ts.
 */

// ---------------------------------------------------------------------------
// Nucleus core types (mirror of atombeamAdapter.ts interfaces)
// ---------------------------------------------------------------------------

/** One atomically-compressed unit of raw telemetry. US11700013B2. */
export interface NucleusSourceBlock {
  bytes: Uint8Array;           // 64, 128, or 200 bits per patent claims
  sensorId: string;
  timestampMs: number;
  mismatchProbability?: number; // US11687241B2
}

/** Compressed codeword produced by the NeurPac encoder. US11232076B2. */
export interface NucleusCodeword {
  bits: string;                 // hex-encoded 3–10 bit codeword
  codebookId: string;
  version: number;
  sequence: number;
  crtaTag: string;              // CRTA chain tag (Invention #01)
}

/** Minimal NeurPac encoder/decoder interface needed by the orchestrator. */
export interface NucleusSdkMinimal {
  encode(block: NucleusSourceBlock): Promise<NucleusCodeword>;
  decode(codeword: NucleusCodeword): Promise<NucleusSourceBlock>;
  getCodebookId(): string;
  getCodebookVersion(): number;
}

// Backward-compat aliases — internal package files (orchestrator, innovations,
// toben-adapter, analogDigitalNormBridge) import the original NeurPac names.
// Keep these until those files are updated.
export type NeurPacSourceBlock = NucleusSourceBlock;
export type NeurPacCodeword    = NucleusCodeword;
export type NeurPacSdkMinimal  = NucleusSdkMinimal;

// ---------------------------------------------------------------------------
// PCM Geometric Math Card — hardware abstraction types
// ---------------------------------------------------------------------------

export type PCMMode = "surrogate" | "hardware";

/** Geometric lookup result from the PCM k-d tree. */
export interface GeometricLookupResult {
  patternIndex: number;          // j* — winning codebook entry index
  hammingDistance: number;       // d_H(b, p_{j*})
  residual: number;              // |b - p_{j*}|^2  (= hammingDistance for binary)
  lookupLatencyNs: number;       // measured or estimated
}

// ---------------------------------------------------------------------------
// PCM-I: Wear Oracle types
// ---------------------------------------------------------------------------

export interface CellWearEntry {
  patternIndex: number;
  estimatedCycles: number;        // n̂_j from resistance drift model
  normalizedWear: number;         // n̂_j / mean(n̂)
}

export interface WearProfile {
  entries: CellWearEntry[];
  meanCycles: number;
  capturedAtMs: number;
}

export interface WearOracleDecision {
  action: "keep" | "retrain" | "clone";
  patternIndex: number;
  reason: string;
}

// ---------------------------------------------------------------------------
// PCM-II: Phase Coherence (KWW temporal forget gate) types
// ---------------------------------------------------------------------------

export interface PhaseCoherenceConfig {
  /** Calibrated temporal correlation time of the data stream (milliseconds). */
  tauDataMs: number;
  /** KWW stretch exponent β ≈ 0.7 for GST material. */
  beta: number;
}

export interface PhaseCoherenceState {
  hiddenState: Float64Array;       // h_t — the LSTM-equivalent hidden vector
  lastUpdateMs: number;
  forgetGateValue: number;         // f_t ∈ (0, 1]
}

export interface TemporallyWeightedBlock {
  block: NucleusSourceBlock;
  appliedForgetGate: number;
  coherenceState: PhaseCoherenceState;
}

// ---------------------------------------------------------------------------
// PCM-III: Dual-Port Isolation types
// ---------------------------------------------------------------------------

/**
 * Result of a single DualPortIsolation.checkAccess() call.
 * Isolation is physical: Port A (address < N/2) is the decode/read port,
 * Port B (address ≥ N/2) is the encode/write port. Extends US12566548B2.
 */
export interface DualPortIsolationResult {
  mode: "encode" | "decode";
  patternIndex: number;
  portAAccesses: number;    // cumulative decode (read-port) accesses
  portBAccesses: number;    // cumulative encode (write-port) accesses
  violationCount: number;   // cross-port accesses detected so far
  isolationRatio: number;   // 1 − violations/total; 1.0 = perfect isolation
  violation: boolean;       // whether this specific access crossed ports
  portAssigned: "A" | "B"; // which port space the patternIndex falls in
  portExpected: "A" | "B"; // which port space this mode should address
}

// ---------------------------------------------------------------------------
// PCM-IV: PUF Key Seed types
// ---------------------------------------------------------------------------

export interface PUFEnrollmentData {
  helperData: Uint8Array;          // fuzzy extractor public helper data
  cellCount: number;
  enrolledAtMs: number;
}

export interface PUFDerivedKey {
  keyBytes: Uint8Array;            // 32 bytes (256-bit key)
  minEntropy: number;              // bits of min-entropy estimate
  deviceId: string;                // opaque chip identifier
}

// ---------------------------------------------------------------------------
// PCM-V: In-PCM Evolution types
// ---------------------------------------------------------------------------

export interface EvolutionCandidate {
  patternIndex: number;
  currentPattern: Uint8Array;
  proposedPattern: Uint8Array;     // p^{(t+1)} after online VQ step
  residualBefore: number;
  estimatedResidualAfter: number;
}

export interface EvolutionResult {
  triggered: boolean;
  candidates: EvolutionCandidate[];
  writtenToCard: boolean;          // false in surrogate mode
  completedAtMs: number;
}

// ---------------------------------------------------------------------------
// PCM-IX: WearGatedEvolution types  (PCM-I × PCM-V composition)
// ---------------------------------------------------------------------------

export interface WearRejectedCandidate {
  candidate: EvolutionCandidate;
  normalizedWear: number;          // n̂_j at rejection time
  health: number;                  // h_j = max(0, 1 − n̂_j / θ_high) < H_MIN
}

/**
 * Result of WearGatedEvolution.gate().
 * Safety invariant (Isabelle-proved, pcm_ix_wear_gate):
 *   ∀j ∈ rejected, normalizedWear(j) > θ_high → health(j) = 0
 */
export interface WearGatedResult {
  admitted: EvolutionCandidate[];    // patterns eligible for centroid election
  rejected: WearRejectedCandidate[]; // patterns excluded by wear gate
  gatedCount: number;                // = rejected.length; 0 = gate was a no-op
}

// ---------------------------------------------------------------------------
// PCM-VI: Geometric-Norm Chain Binding types
// ---------------------------------------------------------------------------

export interface NormBinding {
  hammingWeight: number;           // ||B||_H — Hamming weight of sourceblock
  geometricNorm: number;           // ||B||^2 in G_k^(1) — equals hammingWeight
  includedInCrta: boolean;
}

// ---------------------------------------------------------------------------
// PCM-X: TemporalNormGate types  (PCM-II × PCM-VI composition)
// ---------------------------------------------------------------------------

/**
 * Result of TemporalNormGate.admit().
 * Threshold monotonicity (Isabelle-proved, pcm_x_threshold_antitone):
 *   Δt₁ ≤ Δt₂ → θ(Δt₁) ≥ θ(Δt₂)
 * A block arriving after a longer idle interval faces a stricter threshold.
 */
export interface TemporalNormGateResult {
  hammingWeight: number;           // ||B||_H — Hamming weight of sourceblock
  threshold: number;               // θ(Δt) = θ_max · KWW(Δt/τ; β)
  admitted: boolean;               // ||B||_H ≤ threshold
  deltaMs: number;                 // elapsed time since last encode (Δt)
  kwwForgetGate: number;           // θ / θ_max = KWW(Δt/τ; β) — mirrors PhaseCoherence f_t
}

// ---------------------------------------------------------------------------
// PCM-VII: Analog Codec types
// ---------------------------------------------------------------------------

export interface AnalogCodeword {
  bracketIndex: number;            // j* — lower bracket pattern index
  alpha: number;                   // α* ∈ [0, 1] — interpolation coordinate
  quantizedAlpha: number;          // α* quantized to MLC resolution (L levels)
  mlcLevels: number;               // L — number of resistance levels
  reconstructionError: number;     // ||b - b̂||^2
}

// ---------------------------------------------------------------------------
// PCM-VIII: Geodesic Voronoi Tile Network types
// ---------------------------------------------------------------------------

export interface JointTile {
  tileId: string;                  // e.g. "shoulder-left"
  centroidQuaternion: [number, number, number, number]; // [w, x, y, z]
  codebookSubsetIndices: number[]; // pattern indices assigned to this tile
  pcmTileAddress?: string;         // hardware address (undefined in surrogate)
}

export interface TileRouteResult {
  primaryTile: JointTile;
  secondaryTiles: JointTile[];     // multi-joint motion: >0 secondary tiles
  geodesicDistanceToPrimary: number;
  routingLatencyNs: number;
}

// ---------------------------------------------------------------------------
// Orchestrator types
// ---------------------------------------------------------------------------

export interface PCMOrchestratorConfig {
  mode: PCMMode;
  enableWearOracle: boolean;           // PCM-I
  enablePhaseCoherence: boolean;       // PCM-II
  enableNormBinding: boolean;          // PCM-VI
  enableAnalogCodec: boolean;          // PCM-VII (lossy path only)
  enableGeodesicTiles: boolean;        // PCM-VIII (humanoid path)
  enableInPCMEvolution: boolean;       // PCM-V
  enableWearGatedEvolution: boolean;   // PCM-IX (requires I + V)
  enableTemporalNormGate: boolean;     // PCM-X (requires II + VI)
  analogMlcLevels: number;             // L for PCM-VII, default 32
  phaseCoherenceConfig?: PhaseCoherenceConfig;
  jointTiles?: JointTile[];            // required if enableGeodesicTiles=true
}

export const DEFAULT_PCM_CONFIG: PCMOrchestratorConfig = {
  mode: "surrogate",
  enableWearOracle: true,
  enablePhaseCoherence: true,
  enableNormBinding: true,
  enableAnalogCodec: false,
  enableGeodesicTiles: false,
  enableInPCMEvolution: true,
  enableWearGatedEvolution: true,
  enableTemporalNormGate: true,
  analogMlcLevels: 32,
  phaseCoherenceConfig: {
    tauDataMs: 100,
    beta: 0.7,
  },
};

export interface EnhancedEncodeResult {
  codeword: NucleusCodeword;
  normBinding?: NormBinding;
  analogCodeword?: AnalogCodeword;
  tileRoute?: TileRouteResult;
  phaseCoherenceState?: PhaseCoherenceState;
  lookupResult?: GeometricLookupResult;
  pufKeyId?: string;
  temporalNormGate?: TemporalNormGateResult; // PCM-X gate result
  enhancements: string[];          // which PCM innovations were applied
}

export interface MaintenanceReport {
  wearProfile?: WearProfile;
  wearDecisions?: WearOracleDecision[];
  evolutionResult?: EvolutionResult;
  wearGatedResult?: WearGatedResult;  // PCM-IX gated commit (when IX runs, evolutionResult is absent)
  ranAtMs: number;
}
