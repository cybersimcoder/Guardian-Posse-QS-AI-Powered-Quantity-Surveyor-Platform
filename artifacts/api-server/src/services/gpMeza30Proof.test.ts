import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { runMeza2629Proof } from "./gpMeza2629Proof.js";
import { sha256, verifyEvidenceBundle } from "./gpMeza2629Shared.js";
import {
  MEZA30_FILING_INPUTS,
  type VerifiedMeza29Upstream,
} from "./gpMeza30Shared.js";
import {
  runMeza30Proof,
  type Meza30PathSpec,
} from "./gpMeza30Proof.js";

const now = () => 1_704_067_200_000;
const context = {
  level: 0.8,
  basis: "retained synthetic MEZA-29 evidence",
} as const;
const completePath: Meza30PathSpec = {
  pathId: "synthetic-result",
  scope: "synthetic-linac",
  nodeIds: [
    "concept:synthetic-linac-frame",
    "constraint:frame-window",
    "mechanism:keyframe-recovery",
    "mechanism:resource-decode",
    "outcome:technical-result",
  ],
  edgeIds: [
    "concept:synthetic-linac-frame→constraint:frame-window",
    "constraint:frame-window→mechanism:keyframe-recovery",
    "mechanism:keyframe-recovery→mechanism:resource-decode",
    "mechanism:resource-decode→outcome:technical-result",
  ],
};

function upstream(): VerifiedMeza29Upstream {
  const result = runMeza2629Proof({ seed: "meza-30-upstream", mode: "lossless" });
  const bundle = result.stages["GP-MEZA-29"].bundle;
  return {
    runId: "ecdf8b22-20d4-4f22-895f-c2217b0cf494",
    resultDigest: sha256(result),
    sourceScope: "synthetic-linac",
    result,
    bundle,
    anchor: { headHash: bundle.headHash, count: bundle.expectedCount },
  };
}

describe("GP-MEZA-30 causal outcome ledger", () => {
  it("binds the exact immutable application and drawing bytes", () => {
    expect(
      createHash("sha256")
        .update(readFileSync(resolve(process.cwd(), "../..", MEZA30_FILING_INPUTS.applicationSourcePath)))
        .digest("hex"),
    ).toBe(MEZA30_FILING_INPUTS.applicationSha256);
    expect(
      createHash("sha256")
        .update(readFileSync(resolve(process.cwd(), "../..", MEZA30_FILING_INPUTS.drawingSourcePath)))
        .digest("hex"),
    ).toBe(MEZA30_FILING_INPUTS.drawingSha256);
  });

  it("compiles a complete evidence-to-mechanism-to-outcome path deterministically", () => {
    const source = upstream();
    const first = runMeza30Proof({
      upstream: source,
      paths: [completePath],
      confidenceContext: context,
      clock: now,
    });
    const second = runMeza30Proof({
      upstream: source,
      paths: [completePath],
      confidenceContext: context,
      clock: now,
    });
    expect(first.decision).toBe("ACCEPTED");
    expect(first.detail.paths[0]?.state).toBe("PATH_COMPLETE");
    expect(first.detail.paths[0]?.pathDigest).toBe(second.detail.paths[0]?.pathDigest);
    expect(first.receipt?.eventHash).toBe(second.receipt?.eventHash);
    expect(verifyEvidenceBundle(first.bundle).valid).toBe(true);
  });

  it("distinguishes a broken edge from a missing intermediate node", () => {
    const source = upstream();
    const broken = runMeza30Proof({
      upstream: source,
      paths: [{
        ...completePath,
        pathId: "broken-edge",
        edgeIds: [
          completePath.edgeIds[0]!,
          "constraint:frame-window→mechanism:unknown",
          completePath.edgeIds[2]!,
          completePath.edgeIds[3]!,
        ],
      }],
      confidenceContext: context,
      clock: now,
    });
    expect(broken.decision).toBe("UNRESOLVED");
    expect(broken.detail.paths[0]?.state).toBe("PATH_BROKEN");
    expect(broken.detail.paths[0]?.missingEdgeIds).toEqual([
      "constraint:frame-window→mechanism:unknown",
    ]);

    const missing = runMeza30Proof({
      upstream: source,
      paths: [{
        pathId: "missing-intermediate",
        scope: "synthetic-linac",
        nodeIds: [
          "concept:synthetic-linac-frame",
          "mechanism:not-retained",
          "outcome:technical-result",
        ],
        edgeIds: [
          "concept:synthetic-linac-frame→mechanism:not-retained",
          "mechanism:not-retained→outcome:technical-result",
        ],
      }],
      confidenceContext: context,
      clock: now,
    });
    expect(missing.detail.paths[0]?.state).toBe("INTERMEDIATE_MISSING");
    expect(missing.detail.paths[0]?.missingNodeIds).toEqual(["mechanism:not-retained"]);
  });

  it("rejects a caller-forged upstream result digest and altered retained bundle", () => {
    const forgedDigest = upstream();
    forgedDigest.resultDigest = sha256("caller assertion");
    expect(() => runMeza30Proof({
      upstream: forgedDigest,
      paths: [completePath],
      confidenceContext: context,
      clock: now,
    })).toThrow(/verified accepted GP-MEZA-29/);

    const tampered = upstream();
    tampered.bundle.events[0]!.decision = "DENIED";
    expect(() => runMeza30Proof({
      upstream: tampered,
      paths: [completePath],
      confidenceContext: context,
      clock: now,
    })).toThrow(/verified accepted GP-MEZA-29/);
  });

  it("does not treat confidence as proof of causation or widen source scope", () => {
    const result = runMeza30Proof({
      upstream: upstream(),
      paths: [{ ...completePath, scope: "different-scope" }],
      confidenceContext: { ...context, level: 1 },
      clock: now,
    });
    expect(result.decision).toBe("UNRESOLVED");
    expect(result.detail.paths[0]?.state).toBe("PATH_BROKEN");
    expect(result.detail.paths[0]?.reasons).toContain("SOURCE_SCOPE_MISMATCH");
  });

  it("classifies missing origin and terminal nodes as broken, not intermediate", () => {
    const source = upstream();
    for (const [pathId, nodeIds, edgeIds] of [
      [
        "missing-origin",
        ["concept:not-retained", "mechanism:keyframe-recovery", "outcome:technical-result"],
        [
          "concept:not-retained→mechanism:keyframe-recovery",
          "mechanism:keyframe-recovery→outcome:technical-result",
        ],
      ],
      [
        "missing-outcome",
        ["concept:synthetic-linac-frame", "constraint:frame-window", "outcome:not-retained"],
        [
          "concept:synthetic-linac-frame→constraint:frame-window",
          "constraint:frame-window→outcome:not-retained",
        ],
      ],
    ] as const) {
      const result = runMeza30Proof({
        upstream: source,
        paths: [{ pathId, scope: "synthetic-linac", nodeIds, edgeIds }],
        confidenceContext: context,
        clock: now,
      });
      expect(result.detail.paths[0]?.state).toBe("PATH_BROKEN");
    }
  });
});