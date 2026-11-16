import { describe, expect, it } from "vitest";
import { assignIcamSamples, parseIcamRows, parseIcamTime, preflightIcamXlsx, type IcamWorkbook } from "./icam-workbook";
import { AIR_DEFAULT_CONFIG, exportAirCsv, summarizeAir } from "./air-monitoring";

const headers = ["Time/Date", "Entry Type", "Alarm Level Setting/Counting Time/Air Flow Rate/Source", "Units",
  "CT Alpha Reading", "CT Alpha Std. Dev.", "LT Alpha Reading", "LT Alpha Std. Dev.", "Alpha Background",
  "CT Beta Reading", "CT Beta Std. Dev."];
const row = (time: string, alpha: number | null = 1, lt = 3, beta = -0.1) =>
  [time, "Measurement", null, "DACh", alpha, 0.01, lt, 0.02, 5, beta, 0.003];
const fixture = () => [
  headers, row("23:59:00  Oct 28 2026", -1), row("00:00:00  Oct 29 2026", 0),
  ["00:01:00  Oct 29 2026", "FAULT: High/Low Air Flow"],
  [120, "Serial Number", 118], [125, "Serial Number", "synthetic calibration source"],
  [157, "Archive Interval s", 60], [158, "Configuration PIN", "SENSITIVE_CANARY"],
];
const workbook = (rows = fixture()): IcamWorkbook => ({
  ...parseIcamRows(rows, "instrument export"), sha256: "a".repeat(64), filename: "trial.xlsx", bytes: 200,
});
const assignment = {
  monitorId: "ICAM-01", location: "Operator trial location", startDate: "2026-10-28", endDate: "2026-10-29",
  alphaField: "ctAlpha" as const, locationAttested: true,
};
describe("raw iCAM workbook adapter", () => {
  it("separates measurements, operational events and confidential configuration payloads", () => {
    const w = workbook();
    expect(w.samples).toHaveLength(2); expect(w.events).toHaveLength(1);
    expect(w.serial).toBe("118"); expect(w.archiveIntervalSeconds).toBe(60);
    expect(w.configurationRows).toBe(4);
    expect(JSON.stringify(w)).not.toContain("SENSITIVE_CANARY");
    expect(w.samples[0]).toMatchObject({ sourceRow: 2, ctAlpha: -1, ltAlpha: 3, ctBeta: -0.1, ctAlphaStdDev: 0.01 });
  });
  it("uses original wall-clock dates without inventing UTC offsets or durations", () => {
    const readings = assignIcamSamples(workbook(), assignment);
    expect(readings[0]).toMatchObject({ sampleDate: "2026-10-28", timestamp: "2026-10-28T23:59:00",
      durationMinutes: 0, instrumentSerial: "118", quality: "unreviewed", sourceRow: 2 });
    const config = { ...AIR_DEFAULT_CONFIG, ...assignment, method: "sample" as const };
    const s = summarizeAir(readings, config);
    expect(s.map(r => [r.date, r.alpha])).toEqual([["2026-10-28", -1], ["2026-10-29", 0]]);
    expect(s[0].flags).toContain("Instrument-clock point samples; duration and coverage not inferred");
    expect(s[0].flags.join()).not.toContain("Partial monitor-day");
    expect(() => summarizeAir(readings, { ...config, method: "duration" })).toThrow(/point samples/);
  });
  it("requires the selected channel, alias and location attestation", () => {
    const w = workbook();
    expect(assignIcamSamples(w, { ...assignment, alphaField: "ltAlpha" })[0].alpha).toBe(3);
    expect(() => assignIcamSamples(w, { ...assignment, locationAttested: false })).toThrow(/Confirm/);
    expect(() => assignIcamSamples(w, { ...assignment, location: "" })).toThrow(/location/);
    expect(() => assignIcamSamples(w, { ...assignment, monitorId: "118" })).toThrow(/alias/);
    expect(() => assignIcamSamples(w, { ...assignment, startDate: "2027-01-01", endDate: "2027-01-02" })).toThrow(/No measurements/);
  });
  it("filters selected dates without accidentally treating a 37-day file as one week", () => {
    const r = assignIcamSamples(workbook(), { ...assignment, startDate: "2026-10-29", endDate: "2026-10-29" });
    expect(r).toHaveLength(1); expect(r[0].sourceRow).toBe(3);
  });
  it("rejects duplicates before reporting rather than deduplicating repeated clock times silently", () => {
    const rows = fixture(); rows.push(row("23:59:00  Oct 28 2026", 2));
    const w = workbook(rows);
    expect(w.duplicateTimestamps).toBe(1);
    expect(() => assignIcamSamples(w, assignment)).toThrow(/Duplicate/);
  });
  it("requires the device serial parameter instead of taking calibration-source serials", () => {
    const rows = fixture().filter(r => r[0] !== 120);
    expect(() => workbook(rows)).toThrow(/serial/);
    expect(() => workbook([...fixture(), [120, "Serial Number", 292]])).toThrow(/serial/);
  });
  it("rejects invalid timestamps, unsupported units, malformed numbers and missing headers", () => {
    for (const value of ["05:00:00 Feb 30 2026", "24:00:00 Oct 28 2026", "bad", "05:00:00 Xxx 28 2026"])
      expect(() => parseIcamTime(value)).toThrow();
    const units = fixture(); units[1][3] = "DAC";
    expect(() => workbook(units)).toThrow(/DACh/);
    const bad = fixture(); bad[1][4] = "broken";
    expect(() => workbook(bad)).toThrow(/finite/);
    expect(() => parseIcamRows([["bad"], [1]], "bad")).toThrow(/field/);
  });
  it("keeps zeros and blank channel denominators distinct", () => {
    const w = workbook([headers, row("00:00:00 Oct 28 2026", null), row("00:01:00 Oct 28 2026", 0), [120, "Serial Number", 118]]);
    const s = summarizeAir(assignIcamSamples(w, assignment), { ...AIR_DEFAULT_CONFIG, ...assignment, method: "sample" });
    expect(s[0].alpha).toBe(0); expect(s[0].flags).toContain("Missing channel values");
  });
  it("exports unknown duration and raw clock/channel identity rather than an invented timezone", () => {
    const s = summarizeAir(assignIcamSamples(workbook(), assignment), { ...AIR_DEFAULT_CONFIG, ...assignment, method: "sample" });
    const out = exportAirCsv(s, { config: { ...AIR_DEFAULT_CONFIG, ...assignment, method: "sample" }, sha256: "a".repeat(64),
      provenance: "imported", rawBasis: { serial: "118", alphaField: "CT Alpha Reading", betaField: "CT Beta Reading", sheet: "export",
        clockBasis: "Instrument wall-clock; timezone unconfirmed" } });
    expect(out).toContain("timezone unconfirmed"); expect(out).toContain("CT Alpha Reading");
    expect(out).not.toContain("America/New_York");
  });
  it("bounds compressed and declared expanded workbook sizes before parsing", () => {
    expect(() => preflightIcamXlsx(new ArrayBuffer(0))).toThrow();
    expect(() => preflightIcamXlsx(new ArrayBuffer(50_000_001))).toThrow(/50 MB/);
    const b = new ArrayBuffer(68), v = new DataView(b);
    v.setUint32(0, 0x02014b50, true); v.setUint32(24, 256_000_001, true);
    v.setUint32(46, 0x06054b50, true); v.setUint16(54, 1, true); v.setUint16(56, 1, true);
    expect(() => preflightIcamXlsx(b)).toThrow(/expanded/);
  });
});
