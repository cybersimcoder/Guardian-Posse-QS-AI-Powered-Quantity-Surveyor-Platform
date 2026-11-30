import { describe, expect, it } from "vitest";
import { calculateMarssimWrs, calculateMultiRocMarssim } from "../marssimWrs";
import oracle from "./fixtures/wrs-independent.json";

describe("independent Python permutation / erfc qualification", () => {
  for (const test of oracle.cases) {
    it(test.id, () => {
      const actual = calculateMarssimWrs(test);
      expect(actual).not.toBeNull();
      expect(actual!.W_r).toBe(test.expected.W_r);
      expect(actual!.W_s).toBe(test.expected.W_s);
      expect(actual!.W_critical).toBeCloseTo(test.expected.W_critical, 9);
      expect(actual!.pValue).toBeCloseTo(test.expected.pValue, 6);
      expect(actual!.rejectNull).toBe(test.expected.rejectNull);
      expect(actual!.criticalSource).toBe(test.expected.criticalSource);
      expect(actual!.rankSumCheck).toBe(actual!.N * (actual!.N + 1) / 2);
    });
  }
  it("refuses unsupported alpha rather than implying it was applied", () => {
    expect(calculateMultiRocMarssim({
      alpha: 0.1 as 0.05, radionuclides: [{ id: "a", label: "A", dcgl: 1 }],
      reference: [{ id: "R", values: { a: 1 } }], survey: [{ id: "S", values: { a: 1 } }],
    })).toBeNull();
  });
  it("refuses missing and nonfinite measurement inputs", () => {
    expect(calculateMarssimWrs({ reference: [NaN], survey: [1], dcglW: 1 })).toBeNull();
    expect(calculateMarssimWrs({ reference: [], survey: [1], dcglW: 1 })).toBeNull();
    expect(calculateMarssimWrs({ reference: [1], survey: [1], dcglW: -1 })).toBeNull();
  });
});
