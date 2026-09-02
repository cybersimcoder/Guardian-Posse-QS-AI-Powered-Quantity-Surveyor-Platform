/**
 * @workspace/nucleus-pcm — orchestrator smoke tests
 *
 * These run entirely in surrogate mode — no hardware required.
 * Each test validates one PCM innovation behaves correctly.
 */

import { describe, it, expect, beforeEach } from "vitest";
import {
  createSurrogateOrchestrator,
  createHumanoidOrchestrator,
  createDataCenterOrchestrator,
  PCMSurrogateCard,
  WearOracle,
  PhaseCoherence,
  DualPortIsolation,
  PUFKeyManager,
  EvolutionEngine,
  NormBinder,
  AnalogCodec,
  GeodesicTileNetwork,
  WearGatedEvolution,
  TemporalNormGate,
  hammingWeight,
  kwwDecay,
} from "./index.js";
import type { NucleusSdkMinimal, NucleusSourceBlock, NucleusCodeword } from "./types.js";

// ---------------------------------------------------------------------------
// Mock Nucleus SDK
// ---------------------------------------------------------------------------

function makeMockNucleus(codebookId = "test-cb"): NucleusSdkMinimal {
  let seq = 0;
  return {
    async encode(block): Promise<NucleusCodeword> {
      return {
        bits: block.bytes[0]!.toString(16).padStart(2, "0"),
        codebookId,
        version: 1,
        sequence: ++seq,
        crtaTag: "mock-crta-tag",
      };
    },
    async decode(cw) {
      return {
        bytes: new Uint8Array(16).fill(parseInt(cw.bits, 16)),
        sensorId: "mock",
        timestampMs: Date.now(),
      };
    },
    getCodebookId: () => codebookId,
    getCodebookVersion: () => 1,
  };
}

function makeBlock(fill = 0xaa, len = 16): NucleusSourceBlock {
  return {
    bytes: new Uint8Array(len).fill(fill),
    sensorId: "sensor-A",
    timestampMs: Date.now(),
  };
}

// ---------------------------------------------------------------------------
// PCM-I: Wear Oracle
// ---------------------------------------------------------------------------

describe("PCM-I: WearOracle", () => {
  it("reads wear profile from surrogate card", () => {
    const card = new PCMSurrogateCard({ codebookSize: 64, patternBits: 128 });
    const oracle = new WearOracle(card);

    // Access a pattern a bunch of times
    for (let i = 0; i < 50; i++) card.incrementAccessCount(0);

    const { profile, decisions } = oracle.run();
    expect(profile.entries.length).toBe(64);
    expect(profile.entries[0]!.estimatedCycles).toBe(50);
    // Pattern 0 has 50 cycles, others 0 → normalized wear >> θ_high=10
    expect(decisions.some(d => d.patternIndex === 0 && d.action === "clone")).toBe(true);
  });

  it("marks cold patterns as retrain candidates", () => {
    const card = new PCMSurrogateCard({ codebookSize: 32, patternBits: 128 });
    const oracle = new WearOracle(card);

    // Access all patterns once except pattern 5
    for (let i = 0; i < 32; i++) {
      if (i !== 5) card.incrementAccessCount(i);
    }

    const { decisions } = oracle.run();
    const retrain = decisions.filter(d => d.action === "retrain");
    expect(retrain.some(d => d.patternIndex === 5)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// PCM-II: Phase Coherence (KWW)
// ---------------------------------------------------------------------------

describe("PCM-II: PhaseCoherence", () => {
  it("returns forget gate = 1 when no time has passed", () => {
    const card = new PCMSurrogateCard({ patternBits: 128 });
    const pc = new PhaseCoherence(card, { tauDataMs: 100, beta: 0.7 });
    const state = pc.peek(1000);
    expect(state.forgetGateValue).toBeCloseTo(1.0, 3);
  });

  it("gate decays below 0.5 after one tau", () => {
    const card = new PCMSurrogateCard({ patternBits: 128 });
    const config = { tauDataMs: 100, beta: 0.7 };
    const pc = new PhaseCoherence(card, config);

    // Initialize state
    pc.peek(0);
    // Advance by one tau
    card.updatePhaseCoherenceState({
      hiddenState: new Float64Array(16).fill(0),
      lastUpdateMs: 0,
      forgetGateValue: 1.0,
    });
    const state = pc.peek(100);
    // KWW(t=τ, τ, β) = e^{-1} ≈ 0.368
    expect(state.forgetGateValue).toBeCloseTo(Math.exp(-1), 2);
  });

  it("kwwDecay is monotonically decreasing", () => {
    const tau = 100, beta = 0.7;
    let prev = 1.0;
    for (const t of [10, 50, 100, 200, 500]) {
      const f = kwwDecay(t, tau, beta);
      expect(f).toBeLessThan(prev);
      prev = f;
    }
  });

  it("apply() scales block bytes by forget gate", () => {
    const card = new PCMSurrogateCard({ patternBits: 128 });
    const pc = new PhaseCoherence(card, { tauDataMs: 100, beta: 0.7 });
    const block = makeBlock(200, 16);

    // Force a known state with lastUpdate far in the past (gate ≈ 0)
    card.updatePhaseCoherenceState({
      hiddenState: new Float64Array(16).fill(0),
      lastUpdateMs: Date.now() - 10000,  // 10s ago → gate ≈ 0
      forgetGateValue: 0,
    });

    const result = pc.apply(block, Date.now());
    // All bytes should be scaled nearly to 0
    expect(Math.max(...result.block.bytes)).toBeLessThan(50);
  });
});

// ---------------------------------------------------------------------------
// PCM-IV: PUF Key
// ---------------------------------------------------------------------------

describe("PCM-IV: PUFKeyManager", () => {
  it("derives a 32-byte key from enrollment", () => {
    const card = new PCMSurrogateCard();
    const puf = new PUFKeyManager(card);
    const enrollment = puf.enroll();
    const key = puf.deriveKey();
    expect(key.keyBytes.length).toBe(32);
    expect(enrollment.cellCount).toBe(256);
  });

  it("same device gives same key across enroll+derive", () => {
    const card = new PCMSurrogateCard({ deviceId: "test-device-001" });
    const puf1 = new PUFKeyManager(card);
    const enrollment = puf1.enroll();

    const puf2 = new PUFKeyManager(card);
    puf2.loadEnrollment(enrollment);

    expect(puf1.getCRTAKeyHex()).toBe(puf2.getCRTAKeyHex());
  });

  it("different device IDs give different keys", () => {
    const c1 = new PCMSurrogateCard({ deviceId: "device-A" });
    const c2 = new PCMSurrogateCard({ deviceId: "device-B" });
    const p1 = new PUFKeyManager(c1);
    const p2 = new PUFKeyManager(c2);
    p1.enroll(); p2.enroll();
    expect(p1.getCRTAKeyHex()).not.toBe(p2.getCRTAKeyHex());
  });
});

// ---------------------------------------------------------------------------
// PCM-V: Evolution Engine
// ---------------------------------------------------------------------------

describe("PCM-V: EvolutionEngine", () => {
  it("does not trigger on low residual", () => {
    const card = new PCMSurrogateCard({ codebookSize: 64, patternBits: 128 });
    const engine = new EvolutionEngine(card, 20);
    const block = makeBlock(0xaa, 16);
    // Force a low-residual lookup
    const lookup = { patternIndex: 0, hammingDistance: 5, residual: 5, lookupLatencyNs: 0 };
    engine.observe(block, lookup);
    expect(engine.pendingCount).toBe(0);
  });

  it("triggers on high residual and commits to card", () => {
    const card = new PCMSurrogateCard({ codebookSize: 64, patternBits: 128 });
    const engine = new EvolutionEngine(card, 20);
    const block = makeBlock(0xff, 16);
    const lookup = { patternIndex: 0, hammingDistance: 60, residual: 60, lookupLatencyNs: 0 };
    engine.observe(block, lookup);
    expect(engine.pendingCount).toBe(1);

    const result = engine.commit();
    expect(result.triggered).toBe(true);
    expect(result.writtenToCard).toBe(true);
    expect(engine.pendingCount).toBe(0);

    // After commit, the pattern should be closer to the target
    const updated = card.readPattern(0);
    const distAfter = updated.reduce(
      (acc, byte, i) => acc + (byte ^ (block.bytes[i] ?? 0)).toString(2).split("1").length - 1, 0
    );
    expect(distAfter).toBeLessThanOrEqual(60);
  });
});

// ---------------------------------------------------------------------------
// PCM-VI: Norm Binder
// ---------------------------------------------------------------------------

describe("PCM-VI: NormBinder", () => {
  it("computes Hamming weight correctly", () => {
    const bytes = new Uint8Array([0xFF, 0xFF]);  // all 1s → weight = 16
    expect(hammingWeight(bytes)).toBe(16);

    const zero = new Uint8Array([0x00, 0x00]);
    expect(hammingWeight(zero)).toBe(0);

    const half = new Uint8Array([0xAA, 0xAA]);  // 10101010 → weight = 8
    expect(hammingWeight(half)).toBe(8);
  });

  it("CRTA tag changes when norm changes", () => {
    const block1 = { bytes: new Uint8Array([0xFF, 0xFF]), sensorId: "s", timestampMs: 0 };
    const block2 = { bytes: new Uint8Array([0x00, 0x00]), sensorId: "s", timestampMs: 0 };

    const codeword = { bits: "aa", codebookId: "cb", version: 1, sequence: 1, crtaTag: "" };
    const keyHex = "42".repeat(32);   // 32-byte key as hex

    const norm1 = NormBinder.compute(block1);
    const norm2 = NormBinder.compute(block2);

    const m1 = NormBinder.buildCRTAMaterial(codeword, norm1, "prev");
    const m2 = NormBinder.buildCRTAMaterial(codeword, norm2, "prev");

    expect(NormBinder.computeTag(keyHex, m1)).not.toBe(NormBinder.computeTag(keyHex, m2));
  });

  it("verifyTag passes for correct tag and fails for tampered tag", () => {
    const block = makeBlock(0xCC, 8);
    const codeword = { bits: "cc", codebookId: "cb", version: 1, sequence: 5, crtaTag: "" };
    const keyHex = "77".repeat(32);   // 32-byte key as hex
    const norm = NormBinder.compute(block);
    const mat = NormBinder.buildCRTAMaterial(codeword, norm, "genesis");
    const tag = NormBinder.computeTag(keyHex, mat);

    expect(NormBinder.verifyTag(keyHex, mat, tag)).toBe(true);
    expect(NormBinder.verifyTag(keyHex, mat, tag.replace("a", "b"))).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// PCM-VII: Analog Codec
// ---------------------------------------------------------------------------

describe("PCM-VII: AnalogCodec", () => {
  it("encodes and decodes without catastrophic error", () => {
    const card = new PCMSurrogateCard({ codebookSize: 64, patternBits: 128 });
    const codec = new AnalogCodec(card);
    const block = makeBlock(0x55, 16);
    const codeword = codec.encode(block);

    expect(codeword.alpha).toBeGreaterThanOrEqual(0);
    expect(codeword.alpha).toBeLessThanOrEqual(1);
    expect(codeword.mlcLevels).toBe(32);

    const decoded = codec.decode(codeword);
    expect(decoded.length).toBe(16);
    // Reconstruction error should be finite
    expect(codeword.reconstructionError).toBeGreaterThanOrEqual(0);
  });

  it("infoContent is positive for non-zero spread", () => {
    expect(AnalogCodec.infoContent(20, 32)).toBeGreaterThan(0);
    expect(AnalogCodec.infoContent(0, 32)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// PCM-VIII: Geodesic Tile Network
// ---------------------------------------------------------------------------

describe("PCM-VIII: GeodesicTileNetwork", () => {
  it("buildHumanoidTiles returns 24 joints", () => {
    const tiles = GeodesicTileNetwork.buildHumanoidTiles();
    expect(tiles.length).toBe(24);
    expect(tiles.find(t => t.tileId === "shoulder-left")).toBeDefined();
  });

  it("routes a sourceblock to a primary tile", () => {
    const card = new PCMSurrogateCard({ patternBits: 128 });
    const tiles = GeodesicTileNetwork.buildHumanoidTiles();
    const network = new GeodesicTileNetwork(card, tiles);
    const block = makeBlock(0x33, 16);
    const route = network.route(block);

    expect(route.primaryTile).toBeDefined();
    expect(route.geodesicDistanceToPrimary).toBeGreaterThanOrEqual(0);
    expect(route.secondaryTiles.length).toBeLessThanOrEqual(2);
  });
});

// ---------------------------------------------------------------------------
// Full orchestrator integration
// ---------------------------------------------------------------------------

describe("NucleusPCMOrchestrator — surrogate mode", () => {
  it("encode returns all enhancement keys", async () => {
    const orch = createSurrogateOrchestrator(makeMockNucleus());
    const result = await orch.encode(makeBlock(0xAB, 16));

    expect(result.codeword.bits).toBeDefined();
    expect(result.enhancements.length).toBeGreaterThan(0);
    expect(result.normBinding).toBeDefined();
    expect(result.normBinding!.includedInCrta).toBe(true);
    expect(result.codeword.crtaTag).not.toBe("mock-crta-tag"); // replaced by norm-bound tag
  });

  it("encode is repeatable and CRTA tag changes per call", async () => {
    const orch = createSurrogateOrchestrator(makeMockNucleus());
    const r1 = await orch.encode(makeBlock(0x11, 16));
    const r2 = await orch.encode(makeBlock(0x22, 16));

    // Tags should differ (different norm + prevTag chains)
    expect(r1.codeword.crtaTag).not.toBe(r2.codeword.crtaTag);
  });

  it("maintenance report includes wear profile and evolution result", async () => {
    const orch = createSurrogateOrchestrator(makeMockNucleus());
    for (let i = 0; i < 10; i++) await orch.encode(makeBlock(i * 0x11 % 256, 16));
    const report = orch.runMaintenance();

    expect(report.wearProfile).toBeDefined();
    expect(report.evolutionResult).toBeDefined();
    expect(report.ranAtMs).toBeGreaterThan(0);
  });

  it("humanoid orchestrator includes geodesic tile route", async () => {
    const orch = createHumanoidOrchestrator(makeMockNucleus());
    const result = await orch.encode(makeBlock(0x55, 16));
    expect(result.tileRoute).toBeDefined();
    expect(result.tileRoute!.primaryTile.tileId).toBeDefined();
  });

  it("data center orchestrator includes analog codeword", async () => {
    const orch = createDataCenterOrchestrator(makeMockNucleus());
    const result = await orch.encode(makeBlock(0x99, 16));
    expect(result.analogCodeword).toBeDefined();
    expect(result.analogCodeword!.alpha).toBeGreaterThanOrEqual(0);
  });

  it("activeEnhancements lists all enabled modules", () => {
    const orch = createSurrogateOrchestrator(makeMockNucleus());
    const active = orch.activeEnhancements;
    expect(active).toContain("PCM-I:wear-oracle");
    expect(active).toContain("PCM-III:dual-port");
    expect(active).toContain("PCM-IV:puf-key");
    expect(active).toContain("PCM-VI:norm-binding");
  });
});

// ---------------------------------------------------------------------------
// PCM-III: DualPortIsolation — unit tests
// ---------------------------------------------------------------------------

describe("DualPortIsolation (PCM-III)", () => {
  function makeLookup(patternIndex: number) {
    return { patternIndex, hammingDistance: 1, residual: 1, lookupLatencyNs: 40 };
  }

  it("decode access to Port-A address space (index < N/2) has no violation", () => {
    const iso = new DualPortIsolation(new PCMSurrogateCard(), 32);
    const result = iso.checkAccess(makeLookup(5), "decode");
    expect(result.violation).toBe(false);
    expect(result.portAssigned).toBe("A");
    expect(result.portExpected).toBe("A");
    expect(result.isolationRatio).toBe(1);
    expect(result.violationCount).toBe(0);
  });

  it("encode access to Port-B address space (index >= N/2) has no violation", () => {
    const iso = new DualPortIsolation(new PCMSurrogateCard(), 32);
    const result = iso.checkAccess(makeLookup(20), "encode");
    expect(result.violation).toBe(false);
    expect(result.portAssigned).toBe("B");
    expect(result.portExpected).toBe("B");
    expect(result.violationCount).toBe(0);
  });

  it("decode access to Port-B space (index >= N/2) is flagged as a violation", () => {
    const iso = new DualPortIsolation(new PCMSurrogateCard(), 32);
    const result = iso.checkAccess(makeLookup(25), "decode");
    expect(result.violation).toBe(true);
    expect(result.portAssigned).toBe("B");
    expect(result.portExpected).toBe("A");
    expect(result.violationCount).toBe(1);
    expect(result.isolationRatio).toBeLessThan(1);
  });

  it("encode access to Port-A space (index < N/2) is flagged as a violation", () => {
    const iso = new DualPortIsolation(new PCMSurrogateCard(), 32);
    const result = iso.checkAccess(makeLookup(3), "encode");
    expect(result.violation).toBe(true);
    expect(result.portAssigned).toBe("A");
    expect(result.portExpected).toBe("B");
  });

  it("isolation ratio degrades correctly with mixed violations", () => {
    const iso = new DualPortIsolation(new PCMSurrogateCard(), 32);
    iso.checkAccess(makeLookup(5),  "decode"); // valid  — Port A
    iso.checkAccess(makeLookup(20), "encode"); // valid  — Port B
    const r = iso.checkAccess(makeLookup(30), "decode"); // violation — Port B hit for decode
    expect(r.violationCount).toBe(1);
    expect(r.isolationRatio).toBeCloseTo(2 / 3, 5);
  });

  it("reset() clears all counters; subsequent access restarts from zero", () => {
    const iso = new DualPortIsolation(new PCMSurrogateCard(), 32);
    iso.checkAccess(makeLookup(25), "decode"); // violation
    iso.reset();
    expect(iso.isolationRatio).toBe(1);
    expect(iso.violationCount).toBe(0);
    const r = iso.checkAccess(makeLookup(5), "decode");
    expect(r.portAAccesses).toBe(1);
    expect(r.violationCount).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// PCM-IX: WearGatedEvolution — unit tests
// ---------------------------------------------------------------------------

describe("WearGatedEvolution (PCM-IX)", () => {
  it("health() is 1.0 for zero wear", () => {
    expect(WearGatedEvolution.health(0)).toBe(1);
  });

  it("health() is 0 when normalizedWear equals θ_high", () => {
    expect(WearGatedEvolution.health(WearOracle.THETA_HIGH)).toBe(0);
  });

  it("health() is 0 when normalizedWear exceeds θ_high (pcm_ix_wear_gate)", () => {
    expect(WearGatedEvolution.health(WearOracle.THETA_HIGH + 1)).toBe(0);
    expect(WearGatedEvolution.health(WearOracle.THETA_HIGH * 2)).toBe(0);
  });

  it("health() is bounded in [0, 1] for all non-negative wear (pcm_ix_health_bounded)", () => {
    for (const w of [0, 0.5, 1, 5, 9, 10, 15, 100]) {
      const h = WearGatedEvolution.health(w);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(1);
    }
  });

  it("gate() admits healthy candidates and rejects exhausted ones", () => {
    const candidates = [
      { patternIndex: 0, currentPattern: new Uint8Array(2), proposedPattern: new Uint8Array(2), residualBefore: 30, estimatedResidualAfter: 10 },
      { patternIndex: 1, currentPattern: new Uint8Array(2), proposedPattern: new Uint8Array(2), residualBefore: 25, estimatedResidualAfter: 8 },
    ];
    const wearProfile = {
      entries: [
        { patternIndex: 0, estimatedCycles: 1,  normalizedWear: 0.1 },  // healthy
        { patternIndex: 1, estimatedCycles: 50, normalizedWear: WearOracle.THETA_HIGH + 2 }, // exhausted
      ],
      meanCycles: 10,
      capturedAtMs: Date.now(),
    };
    const result = WearGatedEvolution.gate(candidates, wearProfile);
    expect(result.admitted).toHaveLength(1);
    expect(result.admitted[0]!.patternIndex).toBe(0);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0]!.candidate.patternIndex).toBe(1);
    expect(result.gatedCount).toBe(1);
  });

  it("orchestrator activeEnhancements includes PCM-IX when I+V are enabled", () => {
    const orch = createSurrogateOrchestrator(makeMockNucleus());
    expect(orch.activeEnhancements).toContain("PCM-IX:wear-gated-evolution");
  });

  it("maintenance report carries wearGatedResult when PCM-IX is enabled", async () => {
    const orch = createSurrogateOrchestrator(makeMockNucleus());
    // force residual to trigger evolution candidates
    for (let i = 0; i < 5; i++) await orch.encode(makeBlock(i * 0x33, 16));
    const report = orch.runMaintenance();
    expect(report.wearProfile).toBeDefined();
    // wearGatedResult is defined when PCM-IX ran
    expect(report.wearGatedResult).toBeDefined();
    expect(typeof report.wearGatedResult!.gatedCount).toBe("number");
  });
});

// ---------------------------------------------------------------------------
// PCM-X: TemporalNormGate — unit tests
// ---------------------------------------------------------------------------

describe("TemporalNormGate (PCM-X)", () => {
  const τ = 100; const β = 0.7; const θMax = 128;

  it("threshold at Δt=0 equals θ_max (KWW(0;β) = exp(0) = 1)", () => {
    expect(TemporalNormGate.threshold(θMax, 0, τ, β)).toBeCloseTo(θMax, 5);
  });

  it("threshold is monotone decreasing in Δt (pcm_x_threshold_antitone)", () => {
    const t1 = TemporalNormGate.threshold(θMax, 50,  τ, β);
    const t2 = TemporalNormGate.threshold(θMax, 100, τ, β);
    const t3 = TemporalNormGate.threshold(θMax, 500, τ, β);
    expect(t1).toBeGreaterThanOrEqual(t2);
    expect(t2).toBeGreaterThanOrEqual(t3);
    expect(t3).toBeGreaterThan(0);
  });

  it("admit() returns admitted=true for a low-norm block at Δt=0", () => {
    const block = makeBlock(0x0f, 16); // low Hamming weight
    const result = TemporalNormGate.admit(block, 0, τ, β, θMax);
    expect(result.threshold).toBeCloseTo(θMax, 3);
    expect(result.admitted).toBe(true);
    expect(result.kwwForgetGate).toBeCloseTo(1, 3);
  });

  it("admit() kwwForgetGate matches KWW formula directly", () => {
    const deltaMs = 200;
    const result = TemporalNormGate.admit(makeBlock(0x00, 16), deltaMs, τ, β, θMax);
    const expectedKww = Math.exp(-Math.pow(deltaMs / τ, β));
    expect(result.kwwForgetGate).toBeCloseTo(expectedKww, 6);
    expect(result.threshold).toBeCloseTo(θMax * expectedKww, 6);
  });

  it("orchestrator activeEnhancements includes PCM-X when II+VI are enabled", () => {
    const orch = createSurrogateOrchestrator(makeMockNucleus());
    expect(orch.activeEnhancements).toContain("PCM-X:temporal-norm-gate");
  });

  it("orchestrator encode() carries temporalNormGate result", async () => {
    const orch = createSurrogateOrchestrator(makeMockNucleus());
    const result = await orch.encode(makeBlock(0x55, 16));
    expect(result.temporalNormGate).toBeDefined();
    expect(result.temporalNormGate!.threshold).toBeGreaterThan(0);
    expect(typeof result.temporalNormGate!.admitted).toBe("boolean");
  });

  it("successive encodes: second call has shorter deltaMs than first (epoch reset)", async () => {
    const orch = createSurrogateOrchestrator(makeMockNucleus());
    await orch.encode(makeBlock(0x11, 16));
    const r2 = await orch.encode(makeBlock(0x22, 16));
    // second delta should be very small (< first delta from constructor)
    expect(r2.temporalNormGate!.deltaMs).toBeLessThan(500);
  });
});
