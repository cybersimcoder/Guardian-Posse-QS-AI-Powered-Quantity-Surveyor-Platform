/**
 * NeurPacPCMOrchestrator — main orchestration layer
 *
 * Wraps any NeurPacSdkMinimal-compatible encoder and layers all ten PCM
 * innovations on top. Each innovation is optional and independently
 * configurable. In surrogate mode, every enhancement runs in software
 * with no hardware required.
 *
 * Encode pipeline (with all innovations enabled):
 *
 *   SourceBlock
 *     │
 *     ├─[PCM-VIII] Geodesic tile router → selects primary tile
 *     │
 *     ├─[PCM-II]  Phase coherence → apply KWW forget gate to block bytes
 *     │
 *     ├─[NeurPac]  Geometric k-d tree lookup → patternIndex, residual
 *     │
 *     ├─[PCM-X]   Temporal norm gate → θ(Δt) = θ_max·KWW(Δt/τ;β)
 *     │
 *     ├─[PCM-VII]  Analog encode (lossy path only)
 *     │
 *     ├─[PCM-VI]  Norm binding → Hamming weight added to CRTA material
 *     │
 *     ├─[PCM-IV]  PUF key → CRTA HMAC keyed by chip fingerprint
 *     │
 *     └─ EnhancedCodeword emitted
 *
 *   Post-encode (async, non-blocking):
 *     ├─[PCM-I]   Wear oracle update
 *     └─[PCM-V]   Evolution engine: observe residual, commit if needed
 *
 *   Maintenance (runMaintenance):
 *     ├─[PCM-IX]  Wear-gated evolution → filter candidates by health score
 *     └─[PCM-V]   Ungated commit (when PCM-IX is disabled)
 */

import { bytesToHex } from "@workspace/verigate-contract";
import {
  WearOracle,
  PhaseCoherence,
  PUFKeyManager,
  EvolutionEngine,
  NormBinder,
  AnalogCodec,
  GeodesicTileNetwork,
  WearGatedEvolution,
  TemporalNormGate,
} from "./innovations.js";
import { PCMSurrogateCard } from "./pcm-card.js";
import type { PCMGeometricCard } from "./pcm-card.js";
import type {
  NeurPacSdkMinimal,
  NeurPacSourceBlock,
  NeurPacCodeword,
  PCMOrchestratorConfig,
  EnhancedEncodeResult,
  MaintenanceReport,
  PUFEnrollmentData,
  GeometricLookupResult,
  TemporalNormGateResult,
  WearGatedResult,
} from "./types.js";
import { DEFAULT_PCM_CONFIG } from "./types.js";

export class NeurPacPCMOrchestrator {
  private card: PCMGeometricCard;
  private wearOracle: WearOracle;
  private phaseCoherence: PhaseCoherence | null = null;
  private pufKeyManager: PUFKeyManager;
  private evolutionEngine: EvolutionEngine;
  private analogCodec: AnalogCodec;
  private tileNetwork: GeodesicTileNetwork | null = null;

  private crtaSequence = 0;
  private lastCrtaTag = "genesis";
  private lastEncodeMs: number;

  constructor(
    private neurpac: NeurPacSdkMinimal,
    private config: PCMOrchestratorConfig = DEFAULT_PCM_CONFIG,
    cardOverride?: PCMGeometricCard
  ) {
    // Use provided hardware card or fall back to surrogate
    this.card = cardOverride ?? new PCMSurrogateCard({
      patternBits: 128,
      codebookSize: 256,
    });

    // Instantiate innovation modules
    this.wearOracle = new WearOracle(this.card);

    if (config.enablePhaseCoherence && config.phaseCoherenceConfig) {
      this.phaseCoherence = new PhaseCoherence(this.card, config.phaseCoherenceConfig);
    }

    this.pufKeyManager = new PUFKeyManager(this.card);

    this.evolutionEngine = new EvolutionEngine(this.card);

    this.analogCodec = new AnalogCodec(this.card);

    if (config.enableGeodesicTiles) {
      const tiles = config.jointTiles ?? GeodesicTileNetwork.buildHumanoidTiles();
      this.tileNetwork = new GeodesicTileNetwork(this.card, tiles);
    }

    // Auto-enroll PUF if key manager not yet enrolled
    if (!this.pufKeyManager.isEnrolled) {
      this.pufKeyManager.enroll();
    }

    // PCM-X: epoch start — first encode delta is constructor-to-call time
    this.lastEncodeMs = Date.now();
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /**
   * Enhanced encode — runs the full PCM-augmented pipeline.
   *
   * Returns the standard NeurPacCodeword PLUS all PCM enhancement outputs.
   * The crtaTag on the returned codeword is the norm-bound, PUF-keyed CRTA tag
   * (if PCM-VI and PCM-IV are enabled), otherwise falls back to the standard
   * CRTA tag from the underlying NeurPac SDK.
   */
  async encode(block: NeurPacSourceBlock): Promise<EnhancedEncodeResult> {
    const enhancements: string[] = [];
    const nowMs = Date.now();

    // ── PCM-VIII: Geodesic tile routing ────────────────────────────────────
    let tileRoute = undefined;
    if (this.config.enableGeodesicTiles && this.tileNetwork) {
      tileRoute = this.tileNetwork.route(block);
      enhancements.push("PCM-VIII:geodesic-tile");
    }

    // ── PCM-II: Phase coherence ────────────────────────────────────────────
    let activeBlock = block;
    let phaseCoherenceState = undefined;
    if (this.config.enablePhaseCoherence && this.phaseCoherence) {
      const result = this.phaseCoherence.apply(block, nowMs);
      activeBlock = result.block;
      phaseCoherenceState = result.coherenceState;
      enhancements.push(`PCM-II:phase-coherence(f=${result.appliedForgetGate.toFixed(3)})`);
    }

    // ── NeurPac core encode (with phase-coherence-weighted block) ─────────
    const codeword = await this.neurpac.encode(activeBlock);
    this.crtaSequence++;

    // ── Geometric lookup for downstream modules ────────────────────────────
    const lookupResult: GeometricLookupResult = this.card.geometricLookup(activeBlock.bytes);

    // ── PCM-X: Temporal norm gate ──────────────────────────────────────────
    // θ(Δt) = θ_max · KWW(Δt/τ; β). Monotone decreasing in Δt.
    // Proved: PCM_Compositions.thy, theorem pcm_x_threshold_antitone.
    let temporalNormGate: TemporalNormGateResult | undefined;
    const pcmXEnabled =
      this.config.enableTemporalNormGate &&
      this.config.enablePhaseCoherence &&
      this.config.phaseCoherenceConfig != null;
    if (pcmXEnabled) {
      const { tauDataMs, beta } = this.config.phaseCoherenceConfig!;
      const deltaMs = nowMs - this.lastEncodeMs;
      temporalNormGate = TemporalNormGate.admit(
        block,  // original block — same as NormBinder (pre-phase-weighting)
        deltaMs,
        tauDataMs,
        beta,
      );
      const status = temporalNormGate.admitted ? "ADMITTED" : "REJECTED";
      enhancements.push(
        `PCM-X:temporal-norm-gate(θ=${temporalNormGate.threshold.toFixed(1)},${status})`
      );
    }

    // ── PCM-VII: Analog codec (lossy path) ─────────────────────────────────
    let analogCodeword = undefined;
    if (this.config.enableAnalogCodec) {
      analogCodeword = this.analogCodec.encode(activeBlock);
      enhancements.push(`PCM-VII:analog-codec(α=${analogCodeword.alpha.toFixed(3)})`);
    }

    // ── PCM-VI: Norm binding ───────────────────────────────────────────────
    let normBinding = undefined;
    let finalCrtaTag = codeword.crtaTag;

    if (this.config.enableNormBinding) {
      // Norm binding uses the ORIGINAL (unweighted) block so it is independently
      // verifiable — phase coherence weights the codec input but must not affect
      // the integrity anchor.
      normBinding = NormBinder.compute(block);
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { crtaTag: _tag, ...codewordBase } = codeword;
      const material = NormBinder.buildCRTAMaterial(
        codewordBase,
        normBinding,
        this.lastCrtaTag
      );

      // ── PCM-IV: PUF-keyed CRTA ──────────────────────────────────────────
      const pufKey = this.pufKeyManager.deriveKey();
      const pufKeyHex = bytesToHex(pufKey.keyBytes);
      finalCrtaTag = NormBinder.computeTag(pufKeyHex, material);
      this.lastCrtaTag = finalCrtaTag;

      enhancements.push(`PCM-VI:norm-binding(||B||=${normBinding.hammingWeight})`);
      enhancements.push(`PCM-IV:puf-key(device=${pufKey.deviceId.slice(0, 8)}…)`);
    }

    // Track epoch for next PCM-X delta
    this.lastEncodeMs = nowMs;

    // ── Build enhanced codeword with upgraded CRTA tag ─────────────────────
    const enhancedCodeword: NeurPacCodeword = {
      ...codeword,
      crtaTag: finalCrtaTag,
      sequence: this.crtaSequence,
    };

    // ── Post-encode: async updates (non-blocking) ──────────────────────────
    setImmediate(() => this._postEncode(activeBlock, lookupResult));

    return {
      codeword: enhancedCodeword,
      normBinding,
      analogCodeword,
      tileRoute,
      phaseCoherenceState,
      lookupResult,
      pufKeyId: this.pufKeyManager.isEnrolled
        ? this.card.deviceId
        : undefined,
      temporalNormGate,
      enhancements,
    };
  }

  /**
   * Verify a norm-bound CRTA tag.
   * Use to validate codewords received from the network.
   */
  verifyCRTA(
    codeword: NeurPacCodeword,
    sourceblock: NeurPacSourceBlock,
    prevTag: string
  ): boolean {
    const normBinding = NormBinder.compute(sourceblock);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { crtaTag: _verifyTag, ...codewordBase } = codeword;
    const material = NormBinder.buildCRTAMaterial(
      codewordBase,
      normBinding,
      prevTag
    );
    const pufKey = this.pufKeyManager.deriveKey();
    return NormBinder.verifyTag(bytesToHex(pufKey.keyBytes), material, codeword.crtaTag);
  }

  /**
   * Run maintenance cycle: wear oracle analysis + evolution commit.
   * Call this periodically (e.g. every 1000 encode operations).
   */
  runMaintenance(): MaintenanceReport {
    const report: MaintenanceReport = { ranAtMs: Date.now() };

    if (this.config.enableWearOracle) {
      const { profile, decisions } = this.wearOracle.run();
      report.wearProfile = profile;
      report.wearDecisions = decisions;

      // ── PCM-IX: Wear-gated evolution commit ──────────────────────────────
      // Safety invariant (pcm_ix_wear_gate): patterns with normalizedWear >
      // θ_high are unconditionally excluded from centroid election.
      if (this.config.enableWearGatedEvolution && this.config.enableInPCMEvolution) {
        const healthFor = WearGatedEvolution.healthFor(profile);
        const gatedCommit = this.evolutionEngine.commitGated(
          healthFor,
          WearGatedEvolution.H_MIN,
        );
        const { gatedCount, ...evolutionResult } = gatedCommit;
        report.evolutionResult = evolutionResult;
        report.wearGatedResult = {
          admitted: evolutionResult.candidates,
          rejected: [], // commitGated filters internally; use gate() separately for details
          gatedCount,
        };
        return report;
      }
    }

    if (this.config.enableInPCMEvolution) {
      report.evolutionResult = this.evolutionEngine.commit();
    }

    return report;
  }

  /**
   * Load a previously stored PUF enrollment.
   * Required if the device was enrolled in a previous session.
   */
  loadPUFEnrollment(enrollment: PUFEnrollmentData): void {
    this.pufKeyManager.loadEnrollment(enrollment);
  }

  /** Export PUF enrollment data for persistent storage. */
  exportPUFEnrollment(): PUFEnrollmentData {
    return this.pufKeyManager.enroll();
  }

  get cardMode(): string {
    return this.card.mode;
  }

  get activeEnhancements(): string[] {
    const active: string[] = [];
    if (this.config.enableWearOracle) active.push("PCM-I:wear-oracle");
    if (this.config.enablePhaseCoherence) active.push("PCM-II:phase-coherence");
    active.push("PCM-III:dual-port");         // always present (hardware-enforced)
    if (this.pufKeyManager.isEnrolled) active.push("PCM-IV:puf-key");
    if (this.config.enableInPCMEvolution) active.push("PCM-V:evolution");
    if (this.config.enableNormBinding) active.push("PCM-VI:norm-binding");
    if (this.config.enableAnalogCodec) active.push("PCM-VII:analog-codec");
    if (this.config.enableGeodesicTiles) active.push("PCM-VIII:geodesic-tiles");
    if (this.config.enableWearGatedEvolution && this.config.enableWearOracle && this.config.enableInPCMEvolution)
      active.push("PCM-IX:wear-gated-evolution");
    if (this.config.enableTemporalNormGate && this.config.enablePhaseCoherence && this.config.phaseCoherenceConfig != null)
      active.push("PCM-X:temporal-norm-gate");
    return active;
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  /** Post-encode async updates: wear oracle + evolution observation. */
  private _postEncode(
    block: NeurPacSourceBlock,
    lookup: GeometricLookupResult
  ): void {
    if (this.config.enableWearOracle) {
      this.card.incrementAccessCount(lookup.patternIndex);
    }
    if (this.config.enableInPCMEvolution) {
      this.evolutionEngine.observe(block, lookup);
    }
  }
}

// ---------------------------------------------------------------------------
// Factory helpers
// ---------------------------------------------------------------------------

/**
 * createSurrogateOrchestrator — convenience factory for testing and
 * development. Uses the software surrogate card with all innovations enabled.
 */
export function createSurrogateOrchestrator(
  neurpac: NeurPacSdkMinimal,
  overrides: Partial<PCMOrchestratorConfig> = {}
): NeurPacPCMOrchestrator {
  return new NeurPacPCMOrchestrator(neurpac, {
    ...DEFAULT_PCM_CONFIG,
    mode: "surrogate",
    ...overrides,
  });
}

/**
 * createHumanoidOrchestrator — factory for humanoid robots.
 * Enables geodesic tile routing and phase coherence tuned for
 * motor-command streams (τ = 50 ms, β = 0.7).
 */
export function createHumanoidOrchestrator(
  neurpac: NeurPacSdkMinimal,
  overrides: Partial<PCMOrchestratorConfig> = {}
): NeurPacPCMOrchestrator {
  return new NeurPacPCMOrchestrator(neurpac, {
    ...DEFAULT_PCM_CONFIG,
    mode: "surrogate",
    enableGeodesicTiles: true,
    enablePhaseCoherence: true,
    enableAnalogCodec: false,   // lossless for safety-critical motor commands
    jointTiles: GeodesicTileNetwork.buildHumanoidTiles(),
    phaseCoherenceConfig: { tauDataMs: 50, beta: 0.7 },
    ...overrides,
  });
}

/**
 * createDataCenterOrchestrator — factory for data center telemetry.
 * Enables analog codec (maximum lossy compression) and wear oracle.
 * Phase coherence tuned for server metrics (τ = 500 ms).
 */
export function createDataCenterOrchestrator(
  neurpac: NeurPacSdkMinimal,
  overrides: Partial<PCMOrchestratorConfig> = {}
): NeurPacPCMOrchestrator {
  return new NeurPacPCMOrchestrator(neurpac, {
    ...DEFAULT_PCM_CONFIG,
    mode: "surrogate",
    enableGeodesicTiles: false,
    enablePhaseCoherence: true,
    enableAnalogCodec: true,    // lossy OK for aggregated metrics
    enableWearOracle: true,
    phaseCoherenceConfig: { tauDataMs: 500, beta: 0.7 },
    ...overrides,
  });
}
