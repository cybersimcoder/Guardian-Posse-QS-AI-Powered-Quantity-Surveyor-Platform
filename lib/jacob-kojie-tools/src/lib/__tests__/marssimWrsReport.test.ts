import { describe, expect, it } from "vitest";
import { buildMarssimWrsReportHtml } from "../marssimWrsReport";
import { calculateMultiRocMarssim } from "../marssimWrs";

describe("MARSSIM multi-RoC report", () => {
  it("includes the complete decision audit and escapes user-entered metadata", () => {
    const radionuclides = [{ id: "x", label: "X", dcgl: 10 }];
    const reference = [{ id: "R1", values: { x: 1 } }, { id: "R2", values: { x: 2 } }];
    const survey = [{ id: "S1", values: { x: 0 } }, { id: "S2", values: { x: 0.1 } }];
    const result = calculateMultiRocMarssim({ radionuclides, reference, survey });
    expect(result).not.toBeNull();
    const html = buildMarssimWrsReportHtml({
      metadata: {
        facility: "<script>alert(1)</script>",
        surveyUnit: "SU-1",
        preparedBy: "A",
        reviewedBy: "B",
        reportDate: "2026-09-16",
      },
      datasetLabel: "Reference",
      datasetProvenance: "Reviewed source",
      dcglBasis: "Approved site DCGLs",
      dcglQualification: "Qualified review required.",
      units: "pCi/g",
      radionuclides,
      reference,
      survey,
      result: result!,
    });
    expect(html).toContain("Observed W<sub>r</sub>");
    expect(html).toContain("Rank-sum consistency");
    expect(html).toContain("Raw measurements and unity fractions");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
  });
});