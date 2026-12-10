import { describe, expect, it } from "vitest";
import { calculateReviewedDays, outputName, overlappingMonitorDays, reviewDays, shiftReportDay, validRowRange, worksheetCsv, type ProcedureSource } from "./icam-procedure";
import { assignIcamSamples, parseIcamRows } from "./icam-workbook";

export const procedureFixture = (): ProcedureSource => ({
  name: "monitor.csv", sha256: "a".repeat(64), provenance: "synthetic", units: "DAC-h",
  alphaField: "CSV alpha", betaField: "CSV beta", clock: "source offset",
  rows: [
    { sourceRow: 2, monitorId: "ICAM-01", location: "North", timestamp: "2026-12-31T23:59:59-05:00", durationMinutes: 0, alpha: -4, beta: 8, unit: "DAC-h", quality: "valid" },
    ...[0, 2, null, 99].map((alpha, i) => ({
      sourceRow: i + 3, monitorId: "ICAM-01", location: "North", timestamp: `2027-01-01T0${i}:00:00-05:00`,
      durationMinutes: 0, alpha, beta: i === 1 ? null : i * 2, unit: "DAC-h" as const,
      quality: i === 3 ? "excluded" as const : "valid" as const,
    })),
  ],
});

describe("iCAM procedure calculations", () => {
  it("reviews seven days newest first plus a separate prior day, keeping inclusive source bounds", () => {
    const days = reviewDays([procedureFixture()], "2027-01-01");
    expect(days.map(d => d.date)).toEqual(["2027-01-01", "2026-12-31", "2026-12-30", "2026-12-29", "2026-12-28", "2026-12-27", "2026-12-26", "2026-12-25"]);
    expect(days[0].bounds).toEqual({ first: 3, last: 6 });
    expect(days[2].bounds).toBeNull();
    expect(validRowRange(days[0], { first: 3, last: 6 })).toBe(true);
    expect(validRowRange(days[0], { first: 2, last: 6 })).toBe(false);
    expect(validRowRange(days[0], { first: 6, last: 3 })).toBe(false);
  });
  it("matches independent sums/counts including zeros, negatives and separate blank denominators", () => {
    const s = procedureFixture();
    const days = reviewDays([s], "2027-01-01");
    const means = calculateReviewedDays(days, {});
    expect(means[0].alpha).toMatchObject({ mean: (0 + 2) / 2, count: 2, blanks: 1, invalid: 0, sourceRows: [3, 4] });
    expect(means[0].beta).toMatchObject({ mean: (0 + 4) / 2, count: 2, blanks: 1 });
    expect(means[0].excludedRows).toEqual([6]);
    expect(means[1].alpha.mean).toBe(-4);
    const narrowed = calculateReviewedDays(days, { [days[0].id]: { first: 4, last: 5 } });
    expect(narrowed[0].alpha.mean).toBe(2);
    expect(narrowed[0].outsideRange).toBe(2);
  });
  it("never pools different monitor sources or relocations", () => {
    const s = procedureFixture();
    s.rows[1].location = "South";
    const other = { ...procedureFixture(), sha256: "b".repeat(64), rows: procedureFixture().rows.map(r => ({ ...r, monitorId: "ICAM-02" })) };
    const days = reviewDays([s, other], "2027-01-01");
    expect(overlappingMonitorDays(days)).toEqual([]);
    expect(calculateReviewedDays(days, {}).filter(r => r.date === "2027-01-01")).toHaveLength(3);
    expect(overlappingMonitorDays(reviewDays([s, { ...s, sha256: "c" }], "2027-01-01"))).toContain("ICAM-01 / 2027-01-01");
  });
  it("maps named raw channels, counts invalid separately from blank, retains worksheet row numbers", () => {
    const rows = [
      ["Time/Date", "Entry Type", "Units", "LT Alpha Reading", "CT Beta Reading", "CT Alpha Reading", "CT Alpha Std. Dev.", "LT Alpha Std. Dev.", "CT Beta Std. Dev."],
      ["00:00:00 Jan 01 2027", "Measurement", "DACh", 8, -2, 3, null, null, null],
      [],
      ["00:01:00 Jan 01 2027", "Measurement", "DACh", "invalid", 0, null, null, null, null],
      [120, "Serial Number", 118],
    ];
    expect(() => parseIcamRows(rows, "raw")).toThrow(/finite/);
    const w = { ...parseIcamRows(rows, "raw", { reviewInvalidChannels: true }), sha256: "c", filename: "raw.xlsx", bytes: 1 };
    const assigned = assignIcamSamples(w, {
      monitorId: "ICAM-01", location: "North", startDate: "2027-01-01", endDate: "2027-01-01",
      alphaField: "ltAlpha", locationAttested: true,
    }, { reviewMissingChannels: true });
    expect(assigned.map(r => r.sourceRow)).toEqual([2, 4]);
    const [mean] = calculateReviewedDays(reviewDays([{ ...procedureFixture(), rows: assigned }], "2027-01-01"), {});
    expect(mean.alpha).toMatchObject({ mean: 8, count: 1, blanks: 0, invalid: 1 });
    expect(mean.beta.mean).toBe(-1);
    expect(assigned.every(r => r.durationMinutes === 0)).toBe(true);
  });
  it("shifts calendar dates across year/month/leap boundaries without DST conversion", () => {
    expect(shiftReportDay("2027-01-01", -1)).toBe("2026-12-31");
    expect(shiftReportDay("2028-03-01", -1)).toBe("2028-02-29");
    expect(shiftReportDay("2026-11-01", -1)).toBe("2026-10-31");
    expect(shiftReportDay("2027-02-30", -1)).toBe("");
  });
  it("names copies using the selected period and independent unique IDs; exports missing rows honestly", () => {
    const a = outputName("Chart-Updates", "2026-12-26", "2027-01-01", "one", "html");
    const b = outputName("Chart-Updates", "2026-12-26", "2027-01-01", "two", "html");
    expect(a).not.toBe(b);
    expect(a).toContain("2026-12-26_through_2027-01-01");
    const csv = worksheetCsv(reviewDays([procedureFixture()], "2027-01-01"), {});
    expect(csv).toContain("No measurements in assigned source");
    expect(csv).toContain('"3","6","Reviewed draft"');
  });
});
