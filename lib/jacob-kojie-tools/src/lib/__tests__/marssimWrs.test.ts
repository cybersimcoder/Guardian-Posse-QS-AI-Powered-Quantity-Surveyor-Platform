import { describe, expect, it } from "vitest";
import {
  adjustedReferenceBackground,
  calculateLocationT,
  calculateMarssimWrs,
  calculateMultiRocMarssim,
} from "../marssimWrs";

describe("MARSSIM WRS", () => {
  it("adds the applicable DCGL to every single-nuclide reference value", () => {
    expect(adjustedReferenceBackground([1, 3, 5], 10)).toEqual([11, 13, 15]);
  });

  it("uses the adjusted-reference rank sum and upper critical boundary", () => {
    const clean = calculateMarssimWrs({
      reference: [0, 0, 0, 0, 0],
      survey: [0, 0, 0, 0, 0],
      dcglW: 10,
    });
    const elevated = calculateMarssimWrs({
      reference: [0, 0, 0, 0, 0],
      survey: [20, 20, 20, 20, 20],
      dcglW: 10,
    });
    expect(clean?.W_r).toBeGreaterThan(clean!.W_critical);
    expect(clean?.rejectNull).toBe(true);
    expect(elevated?.W_r).toBeLessThanOrEqual(elevated!.W_critical);
    expect(elevated?.rejectNull).toBe(false);
  });

  it("reproduces the Appendix alpha 0.05 critical value for m=2, n=5", () => {
    const result = calculateMarssimWrs({
      reference: [0, 1],
      survey: [20, 21, 22, 23, 24],
      dcglW: 10,
    });
    expect(result?.criticalSource).toBe("appendix-table-exact");
    expect(result?.W_critical).toBe(12);
  });

  it("preserves negative results in location T values", () => {
    const value = calculateLocationT(
      { id: "S-1", values: { a: -2, b: 3 } },
      [{ id: "a", label: "A", dcgl: 4 }, { id: "b", label: "B", dcgl: 6 }],
    );
    expect(value?.fractions).toEqual({ a: -0.5, b: 0.5 });
    expect(value?.value).toBe(0);
  });

  it("calculates one multi-RoC T value per location before ranking", () => {
    const result = calculateMultiRocMarssim({
      radionuclides: [
        { id: "a", label: "A", dcgl: 10 },
        { id: "b", label: "B", dcgl: 5 },
      ],
      reference: [
        { id: "R1", values: { a: 1, b: 1 } },
        { id: "R2", values: { a: 2, b: 2 } },
      ],
      survey: [
        { id: "S1", values: { a: 1, b: -1 } },
        { id: "S2", values: { a: 3, b: 1 } },
      ],
    });
    expect(result?.referenceT[0].value).toBeCloseTo(0.3, 12);
    expect(result?.referenceT[1].value).toBeCloseTo(0.6, 12);
    expect(result?.adjustedReferenceT[0].value).toBeCloseTo(1.3, 12);
    expect(result?.adjustedReferenceT[1].value).toBeCloseTo(1.6, 12);
    expect(result?.surveyT[0].value).toBeCloseTo(-0.1, 12);
    expect(result?.surveyT[1].value).toBeCloseTo(0.5, 12);
    expect(result?.wrs.W_r + result!.wrs.W_s).toBe(result?.wrs.expectedRankSum);
  });

  it("uses the no-tie large-sample equation beyond the Appendix table", () => {
    const result = calculateMarssimWrs({
      reference: Array.from({ length: 21 }, (_, index) => index),
      survey: Array.from({ length: 11 }, (_, index) => index + 0.25),
      dcglW: 100,
    });
    expect(result?.criticalSource).toBe("equation-i-2-no-ties");
    expect(result?.W_critical).toBeCloseTo(
      result!.mu_W + 1.645 * result!.sigma_W,
      10,
    );
  });

  it("uses the tie-corrected large-sample equation when tied groups exist", () => {
    const result = calculateMarssimWrs({
      reference: Array(21).fill(0),
      survey: Array(11).fill(0),
      dcglW: 1,
    });
    expect(result?.criticalSource).toBe("equation-i-3-tie-corrected");
    expect(result?.tieGroupSizes).toEqual(expect.arrayContaining([21, 11]));
  });
});