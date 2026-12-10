import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import readExcelFile from "read-excel-file/node";
import { describe, expect, it } from "vitest";
import { buildIcamExcel, type IcamExcelInput } from "./icam-excel";
import { parseIcamXlsx } from "./icam-xlsx-input";
import { assignIcamSamples } from "./icam-workbook";
import { calculateReviewedDays, reviewDays, shiftReportDay, type ProcedureSource } from "./icam-procedure";

const end = "2027-01-01", start = "2026-12-26";
const headers = ["Time/Date", "Entry Type", "Settings", "Units", "CT Alpha Reading", "CT Alpha Std. Dev.",
  "LT Alpha Reading", "LT Alpha Std. Dev.", "Background", "CT Beta Reading", "CT Beta Std. Dev."];
const stamp = (date: string, time: string) => {
  const d = new Date(`${date}T00:00:00Z`);
  return `${time} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]} ${d.getUTCDate()} ${d.getUTCFullYear()}`;
};
async function original(monitor = 1, options: { invalid?: boolean; extraSheet?: boolean } = {}) {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet("Instrument export");
  ws.addRow(headers);
  ws.addRow([120, "Serial Number", String(1000 + monitor)]);
  ws.addRow([158, "Configuration PIN", "CONFIDENTIAL_CONFIGURATION_CANARY"]);
  for (let offset = -7; offset <= 0; offset++) {
    if (monitor === 2 && offset === -3) continue; // A missing monitor-day is not zero.
    const date = shiftReportDay(end, offset), value = monitor + offset + 8;
    ws.addRow([stamp(date, "00:00:00"), "Measurement", null, "DACh", 999, null, value, null, null, -value, null]);
    ws.addRow([]);
    ws.addRow([stamp(date, "00:01:00"), "FAULT: High/Low Air Flow"]);
    ws.addRow([stamp(date, "23:59:59"), "Measurement", null, "DACh", 999, null, -2, null, null, 0, null]);
    ws.addRow([stamp(date, "12:00:00"), "Measurement", null, "DACh", 999, null, options.invalid ? "bad-channel" : null, null, null, 4, null]);
  }
  if (options.extraSheet) wb.addWorksheet("Unselected second monitor");
  return new Uint8Array(await wb.xlsx.writeBuffer()).buffer;
}
async function source(monitor = 1, bytes?: ArrayBuffer): Promise<ProcedureSource> {
  bytes ??= await original(monitor);
  const parsed = await parseIcamXlsx(bytes, true);
  const workbook = { ...parsed, filename: `icam-${monitor}.xlsx`, bytes: bytes.byteLength, sha256: createHash("sha256").update(new Uint8Array(bytes)).digest("hex") };
  const rows = assignIcamSamples(workbook, { monitorId: `ICAM-${String(monitor).padStart(2, "0")}`, building: `B-${Math.ceil(monitor / 2)}`,
    location: `Location ${monitor}`, startDate: shiftReportDay(end, -7), endDate: end, alphaField: "ltAlpha", locationAttested: true }, { reviewMissingChannels: true });
  return { name: workbook.filename, sha256: workbook.sha256, provenance: "imported", rows, alphaField: "LT Alpha Reading",
    betaField: "CT Beta Reading", units: "DACh (vendor)", clock: "Instrument wall clock; no UTC offset inferred", building: `B-${Math.ceil(monitor / 2)}` };
}
const spec = (sources: ProcedureSource[]): IcamExcelInput => ({ kind: "Calculations", start, end, sources, selections: {} });
const reload = async (bytes: ArrayBuffer) => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(bytes); return wb; };

describe("actual XLSX input → named channels → reviewed rows → Excel readback", () => {
  it("covers all 13 separate monitor downloads, preserves blank row offsets and independently checks each result", async () => {
    const sources = await Promise.all(Array.from({ length: 13 }, (_, i) => source(i + 1)));
    expect(sources[0].rows.slice(0, 3).map(r => r.sourceRow)).toEqual([4, 8, 7]); // Sorted time, original rows unchanged.
    expect(sources[0].rows[0].instrumentSerial).toBe("1001");
    const days = reviewDays(sources, end).filter(d => d.date >= start);
    const means = calculateReviewedDays(days, {});
    expect(days).toHaveLength(13 * 7);
    expect(means).toHaveLength(13 * 7 - 1);
    const bytes = await buildIcamExcel(spec(sources));
    const wb = await reload(bytes);
    const values = await readExcelFile(Buffer.from(bytes), { sheet: "Daily calculations" });
    expect(values.length).toBe(91); // Header + 90 actual monitor-days.
    for (const r of values.slice(1)) {
      const monitor = Number(String(r[1]).slice(-2));
      const offset = Math.round((Date.parse(String(r[0])) - Date.parse(end)) / 86400000);
      const value = monitor + offset + 8;
      expect(r[4]).toBeCloseTo((value - 2) / 2, 12);
      expect(r[5]).toBe(2); expect(r[6]).toBe(1);
      expect(r[8]).toBeCloseTo((4 - value) / 3, 12);
      expect(r[9]).toBe(3);
    }
    expect(wb.getWorksheet("Row worksheet")!.rowCount).toBe(92);
    expect(wb.getWorksheet("Sources")!.rowCount).toBe(14);
    const calculation = wb.getWorksheet("Daily calculations")!;
    expect(calculation.getCell("E2").formula).toMatch(/^AVERAGE\('Calculation inputs'!\$E\$\d+:\$E\$\d+\)$/);
    expect(calculation.getCell("I2").formula).toContain("'Calculation inputs'!$J$");
    expect(wb.getWorksheet("Weekly chart values")!.getCell("D2").type).toBe(ExcelJS.ValueType.Number);
    const encoded = JSON.stringify(wb.model);
    expect(encoded).not.toContain("CONFIDENTIAL_CONFIGURATION_CANARY");
    wb.getWorksheet("Calculation inputs")!.getColumn(6).eachCell((cell, row) => {
      if (row > 1 && typeof cell.value === "number") expect(cell.value).not.toBe(999); // CT is not the selected LT channel.
    });
    expect(encoded).toContain("No measurements in assigned source");
    expect(encoded).toContain(sources[0].sha256);
    expect(encoded).toContain("UNAPPROVED");
  });
  it("honors inclusive row edits, exclusions, channel invalids and empty means instead of inventing zeros", async () => {
    const s = await source(1, await original(1, { invalid: true }));
    const days = reviewDays([s], end).filter(d => d.date >= start), first = days[0];
    const chosen = first.rows.find(r => r.alpha === -2)!;
    const narrow = { [first.id]: { first: chosen.sourceRow, last: chosen.sourceRow } };
    let wb = await reload(await buildIcamExcel({ ...spec([s]), selections: narrow }));
    expect(wb.getWorksheet("Daily calculations")!.getCell("E2").result).toBe(-2);
    expect(wb.getWorksheet("Daily calculations")!.getCell("I2").result).toBe(0);
    first.rows.forEach(r => { r.quality = "excluded"; });
    wb = await reload(await buildIcamExcel(spec([s])));
    expect(wb.getWorksheet("Daily calculations")!.getCell("E2").value).toBeNull();
    expect(wb.getWorksheet("Daily calculations")!.getCell("I2").value).toBeNull();
    expect(wb.getWorksheet("Daily calculations")!.getCell("F2").value).toBe(0);
    expect(wb.getWorksheet("Daily calculations")!.getCell("P2").value).toBe(3);
    expect(wb.getWorksheet("Daily calculations")!.getCell("H3").value).toBe(1);
  });
  it("exports the real extra prior day for Johnston across the year boundary without shifting samples", async () => {
    const s = await source();
    const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aObcAAAAASUVORK5CYII="), c => c.charCodeAt(0)).buffer;
    const wb = await reload(await buildIcamExcel({ ...spec([s]), kind: "Johnston Weekly Data", start: "2026-12-25", end: "2026-12-31" }, { renderPng: async () => png }));
    const dates: string[] = [];
    wb.getWorksheet("Daily calculations")!.eachRow((r, i) => { if (i > 1) dates.push(String(r.getCell(1).value)); });
    expect(dates).toContain("2026-12-25"); expect(dates).not.toContain("2027-01-01");
    expect(wb.getWorksheet("Calculation inputs")!.getCell("H2").value).toContain("2026-12-31T");
  });
  it("treats operator text as inert strings and rejects bad periods, ranges, overlaps and multi-sheet input", async () => {
    const s = await source();
    s.name = '=HYPERLINK("https://example.invalid")';
    const wb = await reload(await buildIcamExcel(spec([s])));
    expect(wb.getWorksheet("Sources")!.getCell("A2").value).toBe(s.name);
    expect(wb.getWorksheet("Sources")!.getCell("A2").type).toBe(ExcelJS.ValueType.String);
    await expect(buildIcamExcel({ ...spec([s]), end: "2027-02-30" })).rejects.toThrow(/seven-day/);
    const day = reviewDays([s], end)[0];
    await expect(buildIcamExcel({ ...spec([s]), selections: { [day.id]: { first: 1, last: 500 } } })).rejects.toThrow(/row ranges/);
    await expect(buildIcamExcel(spec([s, { ...s, sha256: "b".repeat(64) }]))).rejects.toThrow(/overlaps/);
    await expect(parseIcamXlsx(await original(1, { extraSheet: true }))).rejects.toThrow(/one iCAM/);
    await expect(parseIcamXlsx(new ArrayBuffer(22))).rejects.toThrow(/ZIP/);
  });
  it("rejects oversized Excel assembly explicitly instead of exporting a silently truncated subset", async () => {
    const s = await source();
    const row = s.rows.find(r => r.sampleDate === end)!;
    s.rows = Array(250_001).fill(row);
    await expect(buildIcamExcel(spec([s]))).rejects.toThrow(/no data was truncated/);
  });
});
