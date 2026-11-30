import { describe, expect, it } from "vitest";
import { calculateMarssimWrs } from "../marssimWrs";
import {
  buildSignEvidence,
  buildWrsEvidence,
  createEvidenceDataset,
  evidenceQualityChecks,
  validateCoordinateCsv,
} from "../marssimEvidence";

describe("MARSSIM evidence model", () => {
  it("preserves a measured zero while flagging invalid tokens", () => {
    const dataset = createEvidenceDataset(
      "survey",
      "0, 12, not-a-number",
      "dpm/100cm²",
      "S",
      "Imported from a field measurement list.",
      "Co-60",
    );

    expect(dataset.measurements[0]).toMatchObject({ id: "S1", value: 0, state: "measured" });
    expect(dataset.measurements[2]).toMatchObject({ id: "S3", value: null, state: "invalid" });
    expect(evidenceQualityChecks(dataset).find((check) => check.id === "blank-invalid")).toMatchObject({ status: "fail" });
    expect(evidenceQualityChecks(dataset).find((check) => check.id === "coordinates")).toMatchObject({ status: "warning" });
  });

  it("returns pooled midranks and explicit tie groups for WRS review", () => {
    const result = calculateMarssimWrs({ reference: [1, 2, 3], survey: [2, 3, 6], dcglW: 1 });
    expect(result).not.toBeNull();
    const evidence = buildWrsEvidence(result!);

    expect(evidence.ties).toEqual(expect.arrayContaining([
      expect.objectContaining({ value: 2, size: 2, rank: 1.5 }),
      expect.objectContaining({ value: 3, size: 2, rank: 3.5 }),
    ]));
    expect(evidence.ranked.filter((row) => row.group === "Survey")).toHaveLength(3);
    expect(evidence.ranked.find((row) => row.id === "S1")).toMatchObject({ rankedValue: 2, tieSize: 2, rank: 1.5 });
  });

  it("keeps below, tied, and above Sign Test values distinct", () => {
    expect(buildSignEvidence([0, 5, 9], 5)).toEqual([
      { id: "S1", value: 0, relation: "below" },
      { id: "S2", value: 5, relation: "tie" },
      { id: "S3", value: 9, relation: "above" },
    ]);
  });

  it("accepts complete geographic coordinates only when every calculator ID is unique and valid", () => {
    const result = validateCoordinateCsv(
      "id,latitude,longitude\nR1,35.221,-92.428\nR2,35.222,-92.429\nS1,35.223,-92.430",
      ["R1", "R2", "S1"],
    );

    expect(result).toMatchObject({
      valid: true,
      coordinateSystem: "latitude-longitude",
      errors: [],
    });
    expect(result.rows).toHaveLength(3);
    expect(result.rows[0]).toMatchObject({ id: "R1", x: -92.428, y: 35.221 });
  });

  it("withholds spatial coverage for partial, duplicate, or out-of-range coordinate imports", () => {
    const result = validateCoordinateCsv(
      "id,latitude,longitude\nR1,95,-92.428\nR1,35.222,-92.429",
      ["R1", "S1"],
    );

    expect(result.valid).toBe(false);
    expect(result.errors.join(" ")).toContain("duplicate sample id 'R1'");
    expect(result.errors.join(" ")).toContain("latitude must be");
    expect(result.errors.join(" ")).toContain("Missing coordinates for 1 measurement(s): S1");
  });
});