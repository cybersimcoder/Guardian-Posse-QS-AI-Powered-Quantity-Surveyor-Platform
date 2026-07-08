import { describe, it, expect } from "vitest";
import {
  portSplitIndex,
  classifyTilePort,
  gateTileRoute,
} from "./geodesicPortBoundTileAttestation.js";
import type { JointTile } from "./types.js";

const CODEBOOK_SIZE = 32; // split = 16

function tile(id: string, indices: number[]): JointTile {
  return {
    tileId: id,
    centroidQuaternion: [1, 0, 0, 0],
    codebookSubsetIndices: indices,
  };
}

describe("portSplitIndex", () => {
  it("matches DualPortIsolation's own 50/50 split", () => {
    expect(portSplitIndex(32)).toBe(16);
    expect(portSplitIndex(33)).toBe(16);
  });
});

describe("classifyTilePort (GPBTA.1)", () => {
  it("classifies a tile whose indices are all below split as pure-A", () => {
    expect(classifyTilePort(tile("wrist-left", [0, 3, 15]), CODEBOOK_SIZE)).toBe("pure-A");
  });

  it("classifies a tile whose indices are all at/above split as pure-B", () => {
    expect(classifyTilePort(tile("wrist-right", [16, 20, 31]), CODEBOOK_SIZE)).toBe("pure-B");
  });

  it("classifies a tile spanning both ranges as mixed", () => {
    expect(classifyTilePort(tile("spine-mid", [10, 16]), CODEBOOK_SIZE)).toBe("mixed");
  });

  it("classifies an empty-subset tile as pure-A by convention", () => {
    expect(classifyTilePort(tile("unassigned", []), CODEBOOK_SIZE)).toBe("pure-A");
  });

  it("is exhaustive and mutually exclusive across many random subsets", () => {
    const classes: Record<string, number> = { "pure-A": 0, "pure-B": 0, mixed: 0 };
    for (let seed = 0; seed < 50; seed++) {
      const indices = [seed % 32, (seed * 7) % 32];
      const cls = classifyTilePort(tile(`t${seed}`, indices), CODEBOOK_SIZE);
      expect(["pure-A", "pure-B", "mixed"]).toContain(cls);
      classes[cls]!++;
    }
    expect(classes["pure-A"]! + classes["pure-B"]! + classes["mixed"]!).toBe(50);
  });
});

describe("gateTileRoute (GPBTA.2 — mixed-tile veto soundness)", () => {
  it("vetoes a route to a mixed tile under decode mode", () => {
    const result = gateTileRoute(
      { primaryTile: tile("spine-mid", [10, 16]) },
      "decode",
      CODEBOOK_SIZE,
    );
    expect(result.decision).toBe("veto");
    expect(result.tileClass).toBe("mixed");
  });

  it("vetoes a route to a mixed tile under encode mode", () => {
    const result = gateTileRoute(
      { primaryTile: tile("spine-mid", [10, 16]) },
      "encode",
      CODEBOOK_SIZE,
    );
    expect(result.decision).toBe("veto");
  });
});

describe("gateTileRoute (GPBTA.3 — non-interference on matching pure tiles)", () => {
  it("allows a pure-A tile routed under decode", () => {
    const result = gateTileRoute(
      { primaryTile: tile("wrist-left", [0, 3, 15]) },
      "decode",
      CODEBOOK_SIZE,
    );
    expect(result.decision).toBe("allow");
    expect(result.expectedPort).toBe("A");
  });

  it("allows a pure-B tile routed under encode", () => {
    const result = gateTileRoute(
      { primaryTile: tile("wrist-right", [16, 20, 31]) },
      "encode",
      CODEBOOK_SIZE,
    );
    expect(result.decision).toBe("allow");
    expect(result.expectedPort).toBe("B");
  });

  it("vetoes a pure-A tile routed under encode (port mismatch, not mixed)", () => {
    const result = gateTileRoute(
      { primaryTile: tile("wrist-left", [0, 3, 15]) },
      "encode",
      CODEBOOK_SIZE,
    );
    expect(result.decision).toBe("veto");
    expect(result.tileClass).toBe("pure-A");
  });

  it("vetoes a pure-B tile routed under decode (port mismatch, not mixed)", () => {
    const result = gateTileRoute(
      { primaryTile: tile("wrist-right", [16, 20, 31]) },
      "decode",
      CODEBOOK_SIZE,
    );
    expect(result.decision).toBe("veto");
    expect(result.tileClass).toBe("pure-B");
  });
});
