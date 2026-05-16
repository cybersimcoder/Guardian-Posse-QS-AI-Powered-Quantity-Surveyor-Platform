import { describe, it, expect } from "vitest";
import {
  BEM_CELLS,
  DEFAULT_BEM_CELL_WEIGHTS,
  asBemCellWeights,
  asTagClassification,
  classifyTag,
  classifyTags,
  isClassificationFresh,
  scoreCandidateBEM,
} from "./bem.js";

describe("classifier honesty — I cell is never emitted from inference", () => {
  it("never produces I from any tag, no matter how 'information'-shaped", () => {
    const probes = [
      "information", "feedback", "expectations", "clear-goals", "okrs",
      "kpi", "performance-review", "1on1", "i", "info",
    ];
    for (const t of probes) {
      expect(classifyTag(t).cell).not.toBe("I");
    }
  });
});

describe("isClassificationFresh — staleness gate", () => {
  it("returns true for empty tag list", () => {
    expect(isClassificationFresh([], {})).toBe(true);
  });
  it("returns true when cached map covers every tag", () => {
    expect(isClassificationFresh(["a", "b"], { a: "C", b: "T" })).toBe(true);
  });
  it("returns false when any tag is missing from cache", () => {
    expect(isClassificationFresh(["a", "b", "c"], { a: "C", b: "T" })).toBe(false);
  });
});

describe("classifyTag — Gilbert BEM rule classifier", () => {
  it("classifies accomplishment verbs as Capacity (C)", () => {
    expect(classifyTag("shipped").cell).toBe("C");
    expect(classifyTag("launched").cell).toBe("C");
    expect(classifyTag("co-founded-fintech").cell).toBe("C");
    expect(classifyTag("principal").cell).toBe("C");
    expect(classifyTag("director").cell).toBe("C");
  });

  it("classifies intrinsic-signal tags as Motives (M)", () => {
    expect(classifyTag("open-source").cell).toBe("M");
    expect(classifyTag("oss-maintainer").cell).toBe("M");
    expect(classifyTag("portfolio").cell).toBe("M");
    expect(classifyTag("speaker").cell).toBe("M");
  });

  it("classifies tools/platforms as Instrumentation (T) including domain", () => {
    expect(classifyTag("kubernetes").cell).toBe("T");
    expect(classifyTag("typescript").cell).toBe("T");
    expect(classifyTag("marssim").cell).toBe("T");
    expect(classifyTag("dcgl").cell).toBe("T");
    expect(classifyTag("alara").cell).toBe("T");
    expect(classifyTag("hazop").cell).toBe("T");
  });

  it("classifies employer/program signals as Environment (E)", () => {
    expect(classifyTag("nrc").cell).toBe("E");
    expect(classifyTag("hanford").cell).toBe("E");
    expect(classifyTag("openai").cell).toBe("E");
    expect(classifyTag("bechtel").cell).toBe("E");
  });

  it("classifies credentials as Knowledge (K)", () => {
    expect(classifyTag("certified").cell).toBe("K");
    expect(classifyTag("phd").cell).toBe("K");
    expect(classifyTag("professional-engineer").cell).toBe("K");
  });

  it("falls back to Knowledge with reduced confidence for unknown tags", () => {
    const r = classifyTag("thermodynamics");
    expect(r.cell).toBe("K");
    expect(r.confidence).toBe(0.5);
  });

  it("prioritises Capacity over Knowledge on tied substring hits", () => {
    // "led-certified-program" — contains both "led" (C) and "certified" (K).
    // CLASSIFIER_ORDER puts C first.
    expect(classifyTag("led-certified-program").cell).toBe("C");
  });
});

describe("classifyTags — bulk classification + confidence aggregation", () => {
  it("counts tags per cell and averages confidence", () => {
    const { tagToCell, perCellTagCount, perCellConfidence } = classifyTags([
      "shipped", "launched",            // 2 × C @ 1.0
      "kubernetes",                     // 1 × T @ 1.0
      "thermodynamics",                 // 1 × K @ 0.5 (fallback)
    ]);
    expect(tagToCell["shipped"]).toBe("C");
    expect(perCellTagCount.C).toBe(2);
    expect(perCellTagCount.T).toBe(1);
    expect(perCellTagCount.K).toBe(1);
    expect(perCellConfidence.C).toBe(1.0);
    expect(perCellConfidence.K).toBe(0.5);
    expect(perCellConfidence.I).toBe(0); // no tags → 0
  });
});

describe("asBemCellWeights — defensive coercion", () => {
  it("fills missing cells from defaults", () => {
    const w = asBemCellWeights({ K: 2.0, C: 1.0 });
    expect(w.K).toBe(2.0);
    expect(w.C).toBe(1.0);
    expect(w.M).toBe(DEFAULT_BEM_CELL_WEIGHTS.M);
    expect(w.I).toBe(DEFAULT_BEM_CELL_WEIGHTS.I);
  });
  it("clamps absurd values to [0, 3]", () => {
    const w = asBemCellWeights({ K: 999, C: -5 });
    expect(w.K).toBe(3);
    expect(w.C).toBe(0);
  });
  it("returns full defaults for null/garbage input", () => {
    expect(asBemCellWeights(null)).toEqual(DEFAULT_BEM_CELL_WEIGHTS);
    expect(asBemCellWeights("nope")).toEqual(DEFAULT_BEM_CELL_WEIGHTS);
    expect(asBemCellWeights(42)).toEqual(DEFAULT_BEM_CELL_WEIGHTS);
  });
});

describe("asTagClassification — defensive coercion", () => {
  it("keeps only valid cell codes", () => {
    const r = asTagClassification({ alpha: "C", beta: "X", gamma: "T", delta: 7 });
    expect(r).toEqual({ alpha: "C", gamma: "T" });
  });
  it("returns empty for non-object input", () => {
    expect(asTagClassification(null)).toEqual({});
    expect(asTagClassification([1, 2])).toEqual({});
  });
});

describe("scoreCandidateBEM — Gilbert-weighted scoring", () => {
  it("breaks the score out by cell and applies cell weights", () => {
    const seqTags = ["shipped", "kubernetes", "phd"];
    const candTags = ["shipped", "kubernetes"]; // matches C + T, not K
    const breakdown = scoreCandidateBEM(candTags, seqTags, {});
    expect(breakdown.perCellMatches.C).toBe(1);
    expect(breakdown.perCellMatches.T).toBe(1);
    expect(breakdown.perCellMatches.K).toBe(0);
    // C weight is 1.5, T weight is 1.0, default tag weight 1.0 each
    expect(breakdown.perCellRaw.C).toBe(1.0);
    expect(breakdown.perCellWeighted.C).toBe(1.5);
    expect(breakdown.perCellWeighted.T).toBe(1.0);
    expect(breakdown.total).toBe(2.5);
  });

  it("respects per-tag learned weights and per-cell weights together", () => {
    const seqTags = ["shipped"];
    const candTags = ["shipped"];
    const breakdown = scoreCandidateBEM(
      candTags,
      seqTags,
      { shipped: 2.0 },                                 // tag weight 2×
      { ...DEFAULT_BEM_CELL_WEIGHTS, C: 2.0 },          // cell weight 2×
    );
    // C raw = 2.0, weighted = 2.0 × 2.0 = 4.0
    expect(breakdown.perCellRaw.C).toBe(2.0);
    expect(breakdown.perCellWeighted.C).toBe(4.0);
    expect(breakdown.total).toBe(4.0);
  });

  it("zeroes out cells with zero weight (e.g. I by default)", () => {
    const seqTags = ["expectations-clear"]; // falls back to K at 0.5 conf
    const candTags = ["expectations-clear"];
    // Force the tag into I via precomputed classification.
    const breakdown = scoreCandidateBEM(
      candTags, seqTags, {}, DEFAULT_BEM_CELL_WEIGHTS,
      { "expectations-clear": "I" },
    );
    expect(breakdown.perCellRaw.I).toBe(1.0);
    expect(breakdown.perCellWeighted.I).toBe(0); // I weight = 0 by default
    expect(breakdown.total).toBe(0);
  });

  it("includes every cell in the breakdown, even empty ones", () => {
    const breakdown = scoreCandidateBEM([], [], {});
    for (const cell of BEM_CELLS) {
      expect(breakdown.perCellRaw[cell]).toBe(0);
      expect(breakdown.perCellWeighted[cell]).toBe(0);
      expect(breakdown.perCellMatches[cell]).toBe(0);
    }
    expect(breakdown.total).toBe(0);
  });
});
