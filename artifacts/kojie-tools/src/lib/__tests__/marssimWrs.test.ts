import { describe, expect, it } from "vitest";
import { adjustedReferenceBackground, calculateMarssimWrs, calculateMultiNuclideWrs } from "../marssimWrs";

describe("MARSSIM adjusted-reference-background WRS", () => {
  it("adds DCGL_W to every reference value before calculating ranks", () => {
    expect(adjustedReferenceBackground([1, 3, 5], 10)).toEqual([11, 13, 15]);
    const result = calculateMarssimWrs({ reference: [1, 3, 5], survey: [10, 12, 14], dcglW: 10 });
    expect(result?.adjustedReference).toEqual([11, 13, 15]);
    expect(result?.W_s).toBe(9);
  });

  it("uses midranks and reports a zero-variance all-tie dataset", () => {
    const result = calculateMarssimWrs({ reference: [0, 0, 0], survey: [10, 10, 10], dcglW: 10 });
    expect(result?.adjustedReference).toEqual([10, 10, 10]);
    expect(result?.W_s).toBe(10.5);
    expect(result?.sigma_W).toBe(0);
  });

  it("keeps radionuclide datasets independent in a multi-nuclide run", () => {
    const results = calculateMultiNuclideWrs([
      { nuclide: "C-14", dcglW: 10, reference: [1, 2, 3], survey: [2, 3, 4] },
      { nuclide: "Co-60", dcglW: 2, reference: [10, 11, 12], survey: [30, 31, 32] },
    ]);
    expect(results).toHaveLength(2);
    expect(results[0].result?.adjustedReference).toEqual([11, 12, 13]);
    expect(results[1].result?.adjustedReference).toEqual([12, 13, 14]);
    expect(results.every((row) => row.result)).toBe(true);
  });
});