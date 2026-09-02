/**
 * @workspace/nucleus-pcm — Integration tests
 *
 * Wires the Nucleus PCM orchestrator → verigate-edge verifier in a full round-trip.
 * Tests that norm-bound CRTA tags produced by the PCM pipeline are verifiable
 * by the same orchestrator, and that the existing verigate-edge gate still
 * passes for the outer PayloadEnvelope (two layers operating in parallel).
 */

import { describe, it, expect } from "vitest";
import {
  verifyPayload,
  makeTrack,
} from "@workspace/verigate-edge";
import {
  bytesToHex,
} from "@workspace/verigate-contract";
import {
  createSurrogateOrchestrator,
  createDataCenterOrchestrator,
  createHumanoidOrchestrator,
  NucleusPCMOrchestrator,
  NormBinder,
  PCMSurrogateCard,
} from "./index.js";
import type { NucleusSourceBlock, NucleusCodeword, NucleusSdkMinimal } from "./types.js";

// ---------------------------------------------------------------------------
// Mock Nucleus SDK (implements NucleusSdkMinimal)
// ---------------------------------------------------------------------------

function makeMockNucleus(codebookId = "nucleus-test"): NucleusSdkMinimal {
  let seq = 0;
  return {
    getCodebookId: () => codebookId,
    getCodebookVersion: () => 1,
    async encode(block: NucleusSourceBlock): Promise<NucleusCodeword> {
      return {
        bits: bytesToHex(block.bytes.subarray(0, 4)),
        codebookId,
        version: 1,
        sequence: ++seq,
        crtaTag: "mock-base-tag",
      };
    },
    async decode(cw: NucleusCodeword): Promise<NucleusSourceBlock> {
      return {
        bytes: new Uint8Array(16).fill(parseInt(cw.bits.slice(0, 2), 16)),
        sensorId: "mock",
        timestampMs: Date.now(),
      };
    },
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeBlock(fill: number, len = 16): NucleusSourceBlock {
  return {
    bytes: new Uint8Array(len).fill(fill),
    sensorId: "integration-sensor",
    timestampMs: Date.now(),
  };
}

// ---------------------------------------------------------------------------
// PCM-VI Norm Binding — standalone integration
// ---------------------------------------------------------------------------

describe("PCM-VI: NormBinder round-trip (standalone)", () => {
  it("material produced by build is verified by verifyTag", () => {
    const block = makeBlock(0xAB, 16);
    const mockCodeword = {
      bits: "aabbcc",
      codebookId: "nrp-link16",
      version: 1,
      sequence: 42,
      crtaTag: "",
    };
    const keyHex = "cc".repeat(32);

    const norm = NormBinder.compute(block);
    const material = NormBinder.buildCRTAMaterial(mockCodeword, norm, "genesis");
    const tag = NormBinder.computeTag(keyHex, material);

    expect(NormBinder.verifyTag(keyHex, material, tag)).toBe(true);
  });

  it("tampered sourceblock weight breaks verification", () => {
    const block = makeBlock(0xFF, 16);
    const mockCodeword = {
      bits: "ffff",
      codebookId: "nrp-test",
      version: 1,
      sequence: 1,
      crtaTag: "",
    };
    const keyHex = "ab".repeat(32);

    const norm = NormBinder.compute(block);
    const material = NormBinder.buildCRTAMaterial(mockCodeword, norm, "genesis");
    const tag = NormBinder.computeTag(keyHex, material);

    const tamperedNorm = {
      ...norm,
      hammingWeight: norm.hammingWeight - 1,
      geometricNorm: norm.geometricNorm - 1,
    };
    const tamperedMaterial = NormBinder.buildCRTAMaterial(mockCodeword, tamperedNorm, "genesis");

    expect(NormBinder.verifyTag(keyHex, tamperedMaterial, tag)).toBe(false);
  });

  it("prevTag chaining: different prevTag → different final tag", () => {
    const block = makeBlock(0x55, 16);
    const cw = { bits: "5555", codebookId: "nrp-test", version: 1, sequence: 5, crtaTag: "" };
    const keyHex = "01".repeat(32);
    const norm = NormBinder.compute(block);

    const m1 = NormBinder.buildCRTAMaterial(cw, norm, "chain-tag-100");
    const m2 = NormBinder.buildCRTAMaterial(cw, norm, "chain-tag-101");

    expect(NormBinder.computeTag(keyHex, m1)).not.toBe(NormBinder.computeTag(keyHex, m2));
  });
});

// ---------------------------------------------------------------------------
// Orchestrator encode → self-verify round-trip
// ---------------------------------------------------------------------------

describe("NucleusPCMOrchestrator — encode→verify round-trip", () => {
  it("PCM-enhanced CRTA tag verifies against same orchestrator", async () => {
    const orch = createSurrogateOrchestrator(makeMockNucleus("nucleus-link16"));

    const block1 = makeBlock(0x77, 16);
    const result1 = await orch.encode(block1);

    const block2 = makeBlock(0x88, 16);
    const result2 = await orch.encode(block2);

    // Verify result2's tag using result1's tag as prevTag
    const valid = orch.verifyCRTA(
      result2.codeword,
      block2,
      result1.codeword.crtaTag,
    );
    expect(valid).toBe(true);
  });

  it("verifyCRTA rejects a codeword from a sourceblock with different norm", async () => {
    const orch = createSurrogateOrchestrator(makeMockNucleus("nucleus-test"));

    const block = makeBlock(0xFF, 16);
    const result = await orch.encode(block);

    // Try to verify with a different sourceblock (wrong Hamming weight)
    const wrongBlock = makeBlock(0x00, 16);  // weight 0 vs 128
    const valid = orch.verifyCRTA(result.codeword, wrongBlock, "genesis");
    expect(valid).toBe(false);
  });

  it("CRTA tag chain is strictly sequential — each tag depends on previous", async () => {
    const orch = createSurrogateOrchestrator(makeMockNucleus("nucleus-fusion"));

    const tags: string[] = [];
    for (let i = 0; i < 5; i++) {
      const r = await orch.encode(makeBlock(i * 0x11, 16));
      tags.push(r.codeword.crtaTag);
    }

    const uniqueTags = new Set(tags);
    expect(uniqueTags.size).toBe(5);
  });
});

// ---------------------------------------------------------------------------
// PCM pipeline → verigate-edge outer gate (two independent layers)
// ---------------------------------------------------------------------------

describe("PCM pipeline → verigate-edge outer gate", () => {
  it("outer envelope verifies while PCM CRTA norms are live", async () => {
    const orch = createSurrogateOrchestrator(makeMockNucleus("nucleus-link16"));

    // PCM inner layer: encode a sourceblock
    const block = makeBlock(0xAA, 16);
    const pcmResult = await orch.encode(block);

    // Outer layer: independent standard envelope via makeTrack("clean")
    const envelope = makeTrack("clean");
    const { receipt } = verifyPayload(envelope);
    expect(receipt.verdict).toBe("verified");

    // Inner PCM norms are valid in parallel
    expect(pcmResult.normBinding).toBeDefined();
    expect(pcmResult.normBinding!.hammingWeight).toBeGreaterThan(0);
    expect(pcmResult.enhancements.some(e => e.startsWith("PCM-VI"))).toBe(true);
    expect(pcmResult.enhancements.some(e => e.startsWith("PCM-IV"))).toBe(true);
  });

  it("5-frame chain: outer envelopes all verify, PCM inner norms all differ", async () => {
    const orch = createSurrogateOrchestrator(makeMockNucleus("nucleus-uas-isr"));
    const normWeights: number[] = [];

    for (let i = 0; i < 5; i++) {
      // Different fill per frame → different Hamming weights
      const block = makeBlock((i + 1) * 0x19, 16);
      const pcmResult = await orch.encode(block);
      normWeights.push(pcmResult.normBinding!.hammingWeight);

      // Outer layer: independent standard envelopes via makeTrack
      const envelope = makeTrack("clean");
      const { receipt } = verifyPayload(envelope);
      expect(receipt.verdict).toBe("verified");
    }

    // Norm weights must vary across frames (different fills → different H-weights)
    const uniqueNorms = new Set(normWeights);
    expect(uniqueNorms.size).toBeGreaterThan(1);
  });
});

// ---------------------------------------------------------------------------
// Data center + humanoid factory integration
// ---------------------------------------------------------------------------

describe("Factory orchestrators — integration", () => {
  it("data center orchestrator produces analog codeword alongside norm binding", async () => {
    const orch = createDataCenterOrchestrator(makeMockNucleus("nucleus-datacenter"));
    const result = await orch.encode(makeBlock(0x66, 16));

    expect(result.analogCodeword).toBeDefined();
    expect(result.normBinding).toBeDefined();
    expect(result.analogCodeword!.alpha).toBeGreaterThanOrEqual(0);
    expect(result.analogCodeword!.alpha).toBeLessThanOrEqual(1);
    expect(result.analogCodeword!.reconstructionError).toBeGreaterThanOrEqual(0);
  });

  it("humanoid orchestrator routes to a named joint tile", async () => {
    const orch = createHumanoidOrchestrator(makeMockNucleus("nucleus-humanoid"));
    const result = await orch.encode(makeBlock(0x33, 16));

    expect(result.tileRoute).toBeDefined();
    expect(result.tileRoute!.primaryTile.tileId).toMatch(
      /spine|shoulder|elbow|wrist|hip|knee|ankle|head|neck|thumb|index|foot|hand/,
    );
    expect(result.tileRoute!.geodesicDistanceToPrimary).toBeGreaterThanOrEqual(0);
  });

  it("maintenance report after 20 encodes produces non-trivial wear profile", async () => {
    const orch = createSurrogateOrchestrator(makeMockNucleus("nucleus-maint"), {
      enableWearOracle: true,
    });
    for (let i = 0; i < 20; i++) {
      await orch.encode(makeBlock((i * 37) % 256, 16));
    }

    const report = orch.runMaintenance();
    expect(report.wearProfile!.entries.length).toBeGreaterThan(0);
    const totalCycles = report.wearProfile!.entries.reduce(
      (s, e) => s + e.estimatedCycles, 0,
    );
    expect(totalCycles).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// PUF key stability
// ---------------------------------------------------------------------------

describe("PCM-IV PUF: key stability across re-derivation", () => {
  const CARD_CFG = {
    mode: "surrogate" as const,
    enableWearOracle: false,
    enablePhaseCoherence: true,
    enableNormBinding: true,
    enableAnalogCodec: false,
    enableGeodesicTiles: false,
    enableInPCMEvolution: false,
    enableWearGatedEvolution: false,
    enableTemporalNormGate: true,
    analogMlcLevels: 32,
    phaseCoherenceConfig: { tauDataMs: 200, beta: 0.7 },
  };

  it("same card exports/loads enrollment and both orchestrators produce PCM-IV enhancements", async () => {
    const card = new PCMSurrogateCard({ deviceId: "int-test-device-A" });

    // First orchestrator: enrolls and exports enrollment data
    const orch1 = new NucleusPCMOrchestrator(makeMockNucleus(), CARD_CFG, card);
    const enrollment = orch1.exportPUFEnrollment();
    expect(enrollment.helperData.length).toBeGreaterThan(0);

    // Second orchestrator: same physical card, load previously exported enrollment
    const orch2 = new NucleusPCMOrchestrator(makeMockNucleus(), CARD_CFG, card);
    orch2.loadPUFEnrollment(enrollment);

    const r1 = await orch1.encode(makeBlock(0xBB, 16));
    const r2 = await orch2.encode(makeBlock(0xBB, 16));

    expect(r1.enhancements.some(e => e.startsWith("PCM-IV"))).toBe(true);
    expect(r2.enhancements.some(e => e.startsWith("PCM-IV"))).toBe(true);
  });

  it("enrollment helper data is deterministically derived from deviceId", () => {
    const card1 = new PCMSurrogateCard({ deviceId: "device-same" });
    const card2 = new PCMSurrogateCard({ deviceId: "device-same" });

    const e1 = new NucleusPCMOrchestrator(makeMockNucleus(), CARD_CFG, card1).exportPUFEnrollment();
    const e2 = new NucleusPCMOrchestrator(makeMockNucleus(), CARD_CFG, card2).exportPUFEnrollment();

    // Same device ID → same enrollment helper data
    expect(Array.from(e1.helperData)).toEqual(Array.from(e2.helperData));
  });
});
