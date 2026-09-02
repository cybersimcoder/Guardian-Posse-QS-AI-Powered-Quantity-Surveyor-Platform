import { describe, it, expect } from "vitest";
import {
  classifyPatternOwnership,
  gateEvolutionCandidate,
  gateEvolutionCandidates,
} from "./geodesicGatedEvolutionVeto.js";
import type { EvolutionCandidate, JointTile } from "./types.js";

function tile(tileId: string, indices: number[]): JointTile {
  return {
    tileId,
    centroidQuaternion: [1, 0, 0, 0],
    codebookSubsetIndices: indices,
  };
}

function candidate(patternIndex: number): EvolutionCandidate {
  return {
    patternIndex,
    currentPattern: new Uint8Array([1]),
    proposedPattern: new Uint8Array([2]),
    residualBefore: 30,
    estimatedResidualAfter: 5,
  };
}

const TILES: JointTile[] = [
  tile("shoulder-left", [0, 1, 2]),
  tile("elbow-left", [3, 4]),
  tile("wrist-left", [2, 5]), // index 2 overlaps with shoulder-left
];

describe("classifyPatternOwnership (GGEV.1 — classification exhaustiveness)", () => {
  it("classifies an index owned by zero tiles as orphan", () => {
    expect(classifyPatternOwnership(99, TILES)).toEqual({ ownership: "orphan", owningTileIds: [] });
  });

  it("classifies an index owned by exactly one tile as owned-single", () => {
    expect(classifyPatternOwnership(1, TILES)).toEqual({ ownership: "owned-single", owningTileIds: ["shoulder-left"] });
    expect(classifyPatternOwnership(4, TILES)).toEqual({ ownership: "owned-single", owningTileIds: ["elbow-left"] });
  });

  it("classifies an index owned by two or more tiles as owned-multi", () => {
    const result = classifyPatternOwnership(2, TILES);
    expect(result.ownership).toBe("owned-multi");
    expect(result.owningTileIds.sort()).toEqual(["shoulder-left", "wrist-left"]);
  });

  it("is exhaustive and mutually exclusive across a full index sweep", () => {
    for (let idx = 0; idx <= 6; idx++) {
      const { ownership, owningTileIds } = classifyPatternOwnership(idx, TILES);
      if (ownership === "orphan") expect(owningTileIds.length).toBe(0);
      if (ownership === "owned-single") expect(owningTileIds.length).toBe(1);
      if (ownership === "owned-multi") expect(owningTileIds.length).toBeGreaterThanOrEqual(2);
      expect(["orphan", "owned-single", "owned-multi"]).toContain(ownership);
    }
  });

  it("classifies against an empty tile set as orphan for any index", () => {
    expect(classifyPatternOwnership(0, [])).toEqual({ ownership: "orphan", owningTileIds: [] });
  });
});

describe("gateEvolutionCandidate (GGEV.2 — unsafe-ownership veto soundness)", () => {
  it("vetoes an orphan candidate", () => {
    const gate = gateEvolutionCandidate(candidate(99), TILES);
    expect(gate.decision).toBe("veto");
    expect(gate.ownership).toBe("orphan");
  });

  it("vetoes an owned-multi candidate", () => {
    const gate = gateEvolutionCandidate(candidate(2), TILES);
    expect(gate.decision).toBe("veto");
    expect(gate.ownership).toBe("owned-multi");
    expect(gate.owningTileIds.length).toBeGreaterThanOrEqual(2);
  });

  it("never admits any candidate classified orphan or owned-multi across a sweep", () => {
    for (let idx = 0; idx <= 10; idx++) {
      const gate = gateEvolutionCandidate(candidate(idx), TILES);
      if (gate.ownership === "orphan" || gate.ownership === "owned-multi") {
        expect(gate.decision).toBe("veto");
      }
    }
  });
});

describe("gateEvolutionCandidate (GGEV.3 — non-interference on unambiguous ownership)", () => {
  it("admits an owned-single candidate", () => {
    const gate = gateEvolutionCandidate(candidate(1), TILES);
    expect(gate.decision).toBe("admit");
    expect(gate.owningTileIds).toEqual(["shoulder-left"]);
  });

  it("always admits every owned-single candidate across a sweep", () => {
    for (let idx = 0; idx <= 10; idx++) {
      const gate = gateEvolutionCandidate(candidate(idx), TILES);
      if (gate.ownership === "owned-single") {
        expect(gate.decision).toBe("admit");
      }
    }
  });
});

describe("gateEvolutionCandidates (batch form)", () => {
  it("partitions a mixed batch into admitted and rejected with matching gatedCount", () => {
    const candidates = [candidate(1), candidate(2), candidate(4), candidate(99)];
    const result = gateEvolutionCandidates(candidates, TILES);
    expect(result.admitted.map(c => c.patternIndex).sort()).toEqual([1, 4]);
    expect(result.rejected.map(r => r.candidate.patternIndex).sort()).toEqual([2, 99]);
    expect(result.gatedCount).toBe(2);
  });

  it("admits everything when all candidates are owned-single", () => {
    const result = gateEvolutionCandidates([candidate(1), candidate(4)], TILES);
    expect(result.admitted.length).toBe(2);
    expect(result.gatedCount).toBe(0);
  });

  it("returns an empty result for an empty candidate list", () => {
    const result = gateEvolutionCandidates([], TILES);
    expect(result.admitted).toEqual([]);
    expect(result.rejected).toEqual([]);
    expect(result.gatedCount).toBe(0);
  });
});
