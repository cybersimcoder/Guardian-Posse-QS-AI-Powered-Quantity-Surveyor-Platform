import { describe, expect, it } from "vitest";
import {
  AIR_DEFAULT_CONFIG, AIR_HEADERS, parseAirCsv, summarizeAir, periodAirSummary,
  syntheticAirCsv, exportAirCsv, csvRows,
} from "./air-monitoring";

const config = { ...AIR_DEFAULT_CONFIG, startDate: "2026-11-02", endDate: "2026-11-08" };
const csv = (...rows: string[]) => [AIR_HEADERS, ...rows].join("\n");
const record = (timestamp: string, a: string, duration = 60, location = "North", monitor = "ICAM-01", quality = "valid", beta = "0.1") =>
  `${monitor},${location},${timestamp},${duration},${a},${beta},DAC-h,${quality}`;

describe("normalized air-monitoring sandbox intake", () => {
  it("preserves zero, negative and missing channel values", () => {
    const r = parseAirCsv(csv(record("2026-11-02T00:00:00-05:00", "0"), record("2026-11-02T01:00:00-05:00", "-0.02", 60, "North", "ICAM-01", "valid", "")));
    expect(r[0].alpha).toBe(0); expect(r[1].alpha).toBe(-0.02); expect(r[1].beta).toBeNull();
    const [s] = summarizeAir(r, config);
    expect(s.alpha).toBe(-0.01); expect(s.beta).toBe(0.1);
    expect(s.flags).toContain("Negative reported values retained");
    expect(s.flags).toContain("Missing channel values");
  });
  it("parses quoted locations and BOM without corrupting records", () => {
    const r = parseAirCsv("\uFEFF" + csv(record("2026-11-02T00:00:00Z", "0", 60, '"North, ""gate"""')));
    expect(r[0].location).toBe('North, "gate"');
    expect(csvRows('a,"multi\nline"\r\nb,c')).toEqual([["a", "multi\nline"], ["b", "c"]]);
  });
  it.each([
    ["ambiguous timezone", record("2026-11-02T00:00:00", "0")],
    ["impossible date", record("2026-02-30T00:00:00Z", "0")],
    ["NaN", record("2026-11-02T00:00:00Z", "NaN")],
    ["Infinity", record("2026-11-02T00:00:00Z", "Infinity")],
    ["blank duration", record("2026-11-02T00:00:00Z", "0").replace(",60,", ",,")],
    ["zero duration", record("2026-11-02T00:00:00Z", "0", 0)],
    ["unsupported monitor", record("2026-11-02T00:00:00Z", "0", 60, "North", "ICAM-14")],
    ["unsupported unit", record("2026-11-02T00:00:00Z", "0").replace("DAC-h", "DAC")],
    ["missing location", record("2026-11-02T00:00:00Z", "0", 60, "")],
    ["unknown quality", record("2026-11-02T00:00:00Z", "0", 60, "North", "ICAM-01", "good")],
    ["empty channels", record("2026-11-02T00:00:00Z", "", 60, "North", "ICAM-01", "valid", "")],
  ])("rejects %s without substituted values", (_, row) => expect(() => parseAirCsv(csv(row))).toThrow());
  it("rejects duplicate equivalent instants and overlapping monitor intervals", () => {
    expect(() => parseAirCsv(csv(record("2026-11-02T00:00:00-05:00", "0"), record("2026-11-02T05:00:00Z", "1")))).toThrow(/duplicate/);
    expect(() => parseAirCsv(csv(record("2026-11-02T00:00:00Z", "0", 120), record("2026-11-02T01:00:00Z", "1")))).toThrow(/overlapping/);
  });
  it("rejects empty, malformed, oversized and wrong-header inputs", () => {
    for (const text of ["", AIR_HEADERS, 'bad,header\n1,2', AIR_HEADERS + '\n"unclosed', "x".repeat(5_000_001)])
      expect(() => parseAirCsv(text)).toThrow();
  });
});

describe("location/day calculation and reporting", () => {
  it("computes duration weighted means separately from sample means", () => {
    const r = parseAirCsv(csv(record("2026-11-02T00:00:00-05:00", "1", 60), record("2026-11-02T01:00:00-05:00", "3", 180)));
    expect(summarizeAir(r, config)[0].alpha).toBe(2.5);
    expect(summarizeAir(r, { ...config, method: "sample" })[0].alpha).toBe(2);
  });
  it("splits cross-midnight intervals by site timezone and preserves source identity", () => {
    const r = parseAirCsv(csv(record("2026-11-02T23:30:00-05:00", "0.2", 120)));
    const s = summarizeAir(r, config);
    expect(s.map(v => [v.date, v.minutes, v.alpha, v.sourceRows])).toEqual([
      ["2026-11-02", 30, 0.2, [2]], ["2026-11-03", 90, 0.2, [2]],
    ]);
  });
  it("handles DST fall-back and spring-forward days without false full-day gaps", () => {
    const fall = parseAirCsv(csv(record("2026-11-01T00:00:00-04:00", "1", 1440), record("2026-11-01T23:00:00-05:00", "1", 60)));
    const [f] = summarizeAir(fall, { ...config, startDate: "2026-11-01", endDate: "2026-11-01" });
    expect(f.minutes).toBe(1500); expect(f.flags).toEqual([]);
    const spring = parseAirCsv(csv(record("2026-03-08T00:00:00-05:00", "1", 1380)));
    const [s] = summarizeAir(spring, { ...config, startDate: "2026-03-08", endDate: "2026-03-08" });
    expect(s.minutes).toBe(1380); expect(s.flags).toEqual([]);
  });
  it("retains relocation history and never assigns old data to the latest location", () => {
    const r = parseAirCsv(csv(record("2026-11-02T00:00:00-05:00", "1", 60, "North"), record("2026-11-02T01:00:00-05:00", "3", 60, "South")));
    expect(summarizeAir(r, config).map(v => [v.location, v.alpha])).toEqual([["North", 1], ["South", 3]]);
  });
  it("excludes flagged intervals; all-excluded channels are null, not zero", () => {
    const r = parseAirCsv(csv(record("2026-11-02T00:00:00-05:00", "99", 60, "North", "ICAM-01", "excluded")));
    const [s] = summarizeAir(r, config);
    expect(s.alpha).toBeNull(); expect(s.beta).toBeNull(); expect(s.samples).toBe(0);
    expect(s.excluded).toBe(1); expect(s.sourceRows).toEqual([2]);
  });
  it("averages available daily means equally rather than weighting days by sample count", () => {
    const r = parseAirCsv(csv(record("2026-11-02T00:00:00-05:00", "1"), record("2026-11-03T00:00:00-05:00", "3"), record("2026-11-03T01:00:00-05:00", "3")));
    expect(periodAirSummary(summarizeAir(r, config))[0].alpha).toBe(2);
  });
  it("uses optional reference as an unapproved screen, not a compliance verdict", () => {
    const r = parseAirCsv(csv(record("2026-11-02T00:00:00-05:00", "1")));
    expect(summarizeAir(r, config)[0].flags.join()).not.toMatch(/Above/);
    expect(summarizeAir(r, { ...config, referenceLimit: 0.8 })[0].flags).toContain("Above unapproved reference — review required");
    expect(() => summarizeAir(r, { ...config, startDate: "2026-11-10" })).toThrow();
    expect(() => summarizeAir(r, { ...config, referenceLimit: -1 })).toThrow();
    expect(() => summarizeAir(r, { ...config, timeZone: "Not/AZone" })).toThrow();
  });
  it("filters dates, preserves nulls, and escapes spreadsheet formulas in draft CSV", () => {
    const r = parseAirCsv(csv(record("2026-11-02T00:00:00-05:00", "-1", 60, "=cmd"), record("2026-11-09T00:00:00-05:00", "4")));
    const s = summarizeAir(r, config);
    expect(s).toHaveLength(1);
    const output = exportAirCsv(s);
    expect(output).toContain("\"'=cmd\""); expect(output).toContain('"-1"'); expect(output).toContain("SANDBOX DRAFT");
  });
  it("provides reproducible explicit synthetic data for all 13 monitors", () => {
    expect(syntheticAirCsv()).toBe(syntheticAirCsv());
    const r = parseAirCsv(syntheticAirCsv());
    expect(new Set(r.map(v => v.monitorId)).size).toBe(13);
    const s = summarizeAir(r, config);
    expect(s.some(v => v.flags.some(f => f.includes("Partial")))).toBe(true);
    expect(s.some(v => v.excluded > 0)).toBe(true);
  });
});
