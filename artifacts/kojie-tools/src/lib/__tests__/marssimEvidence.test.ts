import { describe, expect, it } from "vitest";
import { calculateMarssimWrs } from "../marssimWrs";
import {
  buildSignEvidence,
  buildWrsEvidence,
  createEvidenceDataset,
  evidenceQualityChecks,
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
});