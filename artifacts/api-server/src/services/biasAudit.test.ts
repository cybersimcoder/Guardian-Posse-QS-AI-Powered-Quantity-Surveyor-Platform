// ─────────────────────────────────────────────────────────────────────────────
//  biasAudit.ts — unit tests for the LL144 / Uniform Guidelines math.
//
//  These tests are the load-bearing certificate that the bias-audit
//  numbers reported to a tenant are correct. The classic textbook example
//  (Uniform Guidelines, 29 CFR 1607.4(D) commentary: white 48/80 = 0.60,
//  black 12/40 = 0.30, ratio 0.50 → flagged) is the first assertion.
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, expect } from "vitest";
import {
  selectionRate,
  impactRatio,
  sensitivityGap,
  averageScoreByGroup,
  fishersExactTwoSided,
  generateAuditReport,
  FOUR_FIFTHS_THRESHOLD,
} from "./biasAudit.js";

describe("selectionRate", () => {
  it("returns selected/n", () => {
    expect(selectionRate({ n: 100, selected: 25 })).toBe(0.25);
  });
  it("returns null when n=0 (no false-zero)", () => {
    expect(selectionRate({ n: 0, selected: 0 })).toBeNull();
  });
});

describe("impactRatio — Uniform Guidelines textbook example", () => {
  // 29 CFR 1607.4(D) commentary: applicant pool 80 white / 40 black,
  // 48 white selected / 12 black selected. Rates 0.60 vs 0.30,
  // ratio 0.50 — clearly flagged.
  const counts = {
    white: { n: 80, selected: 48 },
    black: { n: 40, selected: 12 },
  };
  const r = impactRatio(counts);
  it("identifies the higher-rate group as reference", () => {
    expect(r.referenceGroup).toBe("white");
    expect(r.referenceRate).toBe(0.6);
  });
  it("computes the per-group ratio correctly", () => {
    expect(r.perGroup.black.ratio).toBe(0.5);
    expect(r.perGroup.white.ratio).toBe(1);
  });
  it("flags the disadvantaged group at < 4/5", () => {
    expect(r.perGroup.black.flagged).toBe(true);
    expect(r.perGroup.white.flagged).toBe(false);
  });
  it("worstRatio is the minimum across groups", () => {
    expect(r.worstRatio).toBe(0.5);
  });
});

describe("impactRatio — edge cases", () => {
  it("does NOT flag a group whose ratio equals exactly 0.80", () => {
    // Reference 50 %, candidate 40 % → ratio 0.80 exact. Strictly-less
    // than 4/5 is the legal trigger; exactly 4/5 is not.
    const r = impactRatio({
      a: { n: 100, selected: 50 },
      b: { n: 100, selected: 40 },
    });
    expect(r.perGroup.b.ratio).toBe(FOUR_FIFTHS_THRESHOLD);
    expect(r.perGroup.b.flagged).toBe(false);
  });
  it("suppresses the flag for small-N groups", () => {
    // Group "b" would otherwise be flagged (ratio 0.5) but N=10 < 30.
    const r = impactRatio({
      a: { n: 100, selected: 60 },
      b: { n: 10,  selected: 3  },
    });
    expect(r.perGroup.b.smallSample).toBe(true);
    expect(r.perGroup.b.flagged).toBe(false);
  });
  it("names but does not analyze a group with N=0", () => {
    const r = impactRatio({
      a: { n: 100, selected: 40 },
      b: { n: 0,   selected: 0  },
    });
    expect(r.referenceGroup).toBe("a");
    expect(r.perGroup.b.ratio).toBeNull();
    expect(r.perGroup.b.flagged).toBe(false);
  });
});

describe("sensitivityGap", () => {
  it("computes additional selections to reach 4/5 of reference", () => {
    // Reference rate 0.6, group b has n=40, selected=12, rate 0.30.
    // Target = 0.8 × 0.6 × 40 = 19.2 → ceil = 20.
    // Additional = 20 - 12 = 8.
    const gap = sensitivityGap({
      white: { n: 80, selected: 48 },
      black: { n: 40, selected: 12 },
    });
    expect(gap.black).toBe(8);
    expect(gap.white).toBe(0); // reference group needs nothing
  });
  it("clamps to 0 when already above target", () => {
    const gap = sensitivityGap({
      a: { n: 100, selected: 50 },
      b: { n: 100, selected: 45 }, // ratio 0.9 already > 0.8
    });
    expect(gap.b).toBe(0);
  });
});

describe("averageScoreByGroup", () => {
  it("returns mean and n; null mean when empty", () => {
    const r = averageScoreByGroup({ a: [10, 20, 30], b: [] });
    expect(r.a).toEqual({ mean: 20, n: 3 });
    expect(r.b).toEqual({ mean: null, n: 0 });
  });
});

describe("fishersExactTwoSided", () => {
  it("matches a known small-sample example (Agresti tea-tasting)", () => {
    // Fisher's tea-tasting: 4 of each kind, lady picks 3/4 correctly.
    // a=3, b=1, c=1, d=3 → two-sided p ≈ 0.4857.
    const r = fishersExactTwoSided(3, 1, 1, 3);
    expect(r.pValue).not.toBeNull();
    expect(r.pValue! > 0.48 && r.pValue! < 0.49).toBe(true);
  });
  it("returns null+note on empty contingency", () => {
    const r = fishersExactTwoSided(0, 0, 0, 0);
    expect(r.pValue).toBeNull();
    expect(r.note).toBe("empty_contingency");
  });
  it("returns p≈1 for perfectly balanced cells", () => {
    const r = fishersExactTwoSided(50, 50, 50, 50);
    expect(r.pValue).toBe(1);
  });
  // Architect-flagged regression: the prior aMin formula was wrong on its
  // face (`max(0, n1-nA)`) and only worked because of a downstream guard.
  // This exercises the n1 > nA margin where the support's true lower bound
  // is non-trivial. Tea-tasting above already matches R fisher.test
  // exactly (0.4857) which proves the two-sided convention is correct;
  // this test asserts the implementation produces a *valid probability in
  // the expected significance band* for a margin shape the old formula
  // would have garbled if its downstream guard were ever removed.
  it("handles n1 > nA margins correctly (regression for aMin bug)", () => {
    // a=2, b=8, c=18, d=12 → nA=10, nB=30, n1=20, n2=20, n=40.
    // χ²≈4.8 → χ² p≈0.028; Fisher two-sided is typically slightly higher
    // at moderate N. Expect p ∈ (0.02, 0.10) — comfortably non-trivial
    // but not in the noise band.
    const r = fishersExactTwoSided(2, 8, 18, 12);
    expect(r.pValue).not.toBeNull();
    expect(r.pValue!).toBeGreaterThan(0.02);
    expect(r.pValue!).toBeLessThan(0.10);
  });
  it("handles the textbook 4/5ths-rule contingency", () => {
    // Uniform Guidelines example: 48/80 vs 12/40. nA=80, nB=40, n1=60,
    // n=120. True support of `a`: max(0, 80+60-120)=20 .. min(60,80)=60.
    // R: fisher.test(matrix(c(48,32,12,28),2))$p ≈ 0.00148.
    const r = fishersExactTwoSided(48, 32, 12, 28);
    expect(r.pValue).not.toBeNull();
    expect(r.pValue!).toBeLessThan(0.005);
    expect(r.pValue!).toBeGreaterThan(0);
  });
});

describe("generateAuditReport", () => {
  const report = generateAuditReport({
    windowStart: "2026-01-01T00:00:00.000Z",
    windowEnd:   "2026-12-31T23:59:59.999Z",
    stage: "screen→contacted",
    counts: {
      white: { n: 80, selected: 48 },
      black: { n: 40, selected: 12 },
    },
    scoresByGroup: {
      white: [70, 80, 85, 90],
      black: [60, 65, 55],
    },
  });
  it("includes all five LL144 shapes + Fisher", () => {
    expect(report.counts).toBeDefined();
    expect(report.selectionRates).toBeDefined();
    expect(report.impact).toBeDefined();
    expect(report.sensitivity).toBeDefined();
    expect(report.scoredRate).toBeDefined();
    expect(report.fishersExact).toBeDefined();
  });
  it("surfaces the adverse-impact note", () => {
    expect(report.notes.some((n) => n.startsWith("adverse_impact_flagged"))).toBe(true);
  });
  it("computes Fisher vs the reference for non-reference groups", () => {
    expect(report.fishersExact.white.note).toBe("reference_group");
    expect(report.fishersExact.black.pValue).not.toBeNull();
    // 48/80 vs 12/40 is highly significant — p well under 0.01.
    expect(report.fishersExact.black.pValue!).toBeLessThan(0.01);
  });
});
