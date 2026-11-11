import { describe, expect, it } from "vitest";
import { runIntegratedNucleusPipeline } from "./integratedNucleusPipeline";

describe("integrated Nucleus 34-40 pipeline", () => {
  it("is deterministic and preserves the governed field chain", () => {
    const first = runIntegratedNucleusPipeline("deterministic telemetry fixture");
    const second = runIntegratedNucleusPipeline("deterministic telemetry fixture");

    expect(second).toEqual(first);
    expect(first.chainContinuity).toBe(true);
    expect(first.stages.map(stage => stage.id)).toEqual([
      "QVQ", "GCQ", "APWR", "ROTOR_CRTA", "TRP", "PQA", "RQA", "PCM_TARGET",
    ]);
    expect(first.stages.find(stage => stage.id === "APWR")?.status).toBe("ADVISORY");
    expect(first.stages.find(stage => stage.id === "PCM_TARGET")?.status).toBe("UNAVAILABLE");
    expect(first.stages.filter(stage => stage.status === "LIVE")).toHaveLength(6);
    const gcqStage = first.stages.find(stage => stage.id === "GCQ");
    expect(gcqStage?.committedFields.updateTiePolicy).toBe("bitwise-majority-tie-to-zero");
    expect(gcqStage?.committedFields.emptyClusterPolicy).toBe(
      "reseed-with-globally-worst-covered-training-block",
    );
    first.stages.forEach((stage, index) => {
      expect(stage.previousStageTag).toBe(index === 0 ? "genesis" : first.stages[index - 1]!.stageTag);
      expect(stage.stageTag).toHaveLength(64);
    });
  });

  it("changes the receipt identity and tag when the fixture changes", () => {
    const first = runIntegratedNucleusPipeline("fixture alpha");
    const second = runIntegratedNucleusPipeline("fixture beta");

    expect(second.fixtureHash).not.toBe(first.fixtureHash);
    expect(second.runId).not.toBe(first.runId);
    expect(second.finalTag).not.toBe(first.finalTag);
  });

  it("does not collapse distinct short inputs that share repeated padded bytes", () => {
    const one = runIntegratedNucleusPipeline("a");
    const two = runIntegratedNucleusPipeline("aa");
    expect(one.fixtureHash).not.toBe(two.fixtureHash);
    expect(one.runId).not.toBe(two.runId);
    expect(one.finalTag).not.toBe(two.finalTag);
    expect(one.originalBytes).toBe(1);
    expect(two.originalBytes).toBe(2);
  });

  it("rejects empty fixtures", () => {
    expect(() => runIntegratedNucleusPipeline("")).toThrow(/non-empty fixture/i);
  });

  it("measures a complete 8 by N plane for a non-aligned source length", () => {
    const receipt = runIntegratedNucleusPipeline("x".repeat(137));
    expect(receipt.reconstruction.rawBytes % 64).toBe(0);
    expect(receipt.stages.find(stage => stage.id === "PQA")?.committedFields.ssimInt).toBeTypeOf("number");
  });
});