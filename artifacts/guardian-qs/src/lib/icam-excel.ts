import {
  calculateReviewedDays, coverage, overlappingMonitorDays, reviewDays, shiftReportDay, validRowRange,
  type ProcedureSource, type RowRange, type ReviewedMean,
} from "./icam-procedure";
import { addIcamChartSheets, icamChartPages, type IcamChartOptions } from "./icam-chart-layout";

export const ICAM_EXCEL_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
// Bound browser-side assembly memory. Never silently omit input measurements.
export const ICAM_EXCEL_ROW_LIMIT = 250_000;
export type IcamExcelInput = {
  kind: "Calculations" | "Chart Updates" | "Johnston Weekly Data";
  start: string; end: string; sources: ProcedureSource[]; selections: Record<string, RowRange>;
  views?: { label: string; start: string; gap: string }[];
};
type Cell = string | number | null | undefined;

/** Formula inputs are copied selected-channel values, never the confidential vendor configuration. */
export async function buildIcamExcel(input: IcamExcelInput, charts?: IcamChartOptions): Promise<ArrayBuffer> {
  const { start, end, sources, selections } = input;
  if (!start || shiftReportDay(end, -6) !== start) throw new Error("Excel export requires a valid seven-day reviewed period.");
  const days = reviewDays(sources, end).filter(d => d.date >= start);
  if (!days.some(d => d.bounds) || days.some(d => !validRowRange(d, selections[d.id] ?? d.bounds)) ||
      overlappingMonitorDays(days).length) throw new Error("Resolve the source-day overlaps and row ranges before exporting Excel.");
  if (days.reduce((n, d) => n + d.rows.length, 0) > ICAM_EXCEL_ROW_LIMIT)
    throw new Error("Excel export exceeds 250,000 measurement rows. Export fewer assigned sources at a time; no data was truncated.");
  const means = calculateReviewedDays(days, selections);
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Guardian Posse — iCAM sandbox";
  wb.calcProperties.fullCalcOnLoad = true;
  if (input.kind !== "Calculations") {
    if (!charts) throw new Error("A local chart renderer is required for the Chart Update-style workbook.");
    await addIcamChartSheets(wb, icamChartPages(means, start, end, input.kind), charts);
  }
  const sheet = (name: string, headers: string[]) => {
    const ws = wb.addWorksheet(name);
    ws.addRow(headers);
    ws.views = [{ state: "frozen", ySplit: 1 }];
    ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF16324A" } };
    ws.columns.forEach(c => { c.width = 23; });
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
    return ws;
  };
  const info = sheet("Read me", ["Item", "Value"]);
  const notes: Cell[][] = [
    ["Status", "SANDBOX DRAFT — UNAPPROVED. Human review required; not a compliance or release authorization."],
    ["Report", input.kind], ["Requested start", start], ["Requested end", end],
    ["Numeric coverage", coverage(means)],
    ["Method", "Independent alpha/beta equal-per-sample arithmetic means. Zeros and negatives count. Missing values are not zeros."],
    ["Input scope", "Assigned measurement samples only. Original files are not modified or embedded. Configuration, calibration-source data and credentials are omitted."],
    ["Worksheet references", "Calculation inputs E/J contain eligible alpha/beta values. Vendor channel positions may differ; see Sources."],
    ["Formula audit", "Internal absolute AVERAGE references and cached numeric results. Empty channel counts remain blank. Recalculate in Excel after editing."],
    ["Chart scope", input.kind === "Calculations" ? "Values-only chart data sheets. HTML chart copies remain separate."
      : "Chart Update-style pages contain fresh embedded PNG snapshots, like the supplied picture-based reference. Not editable native charts. Regenerate the export after changing any data; images do not recalculate."],
    ["Missing history", "Only the reviewed week is available. Quarterly, multiyear and project histories and facility templates were not supplied."],
    ["Johnston", input.kind === "Johnston Weekly Data" ? "One calendar day behind Chart Updates. Original sample dates are unchanged." : "Johnston uses a separate period one calendar day earlier."],
    ["Facility instruction", "Referenced iCAM Analysis Instruction Worksheet, steps 1–6. No facility drive writes, overwrites or email dispatch."],
    ["Provenance", "SHA-256 identifies source bytes; it is not a signature, calibration or independent approval."],
  ];
  notes.forEach(r => info.addRow(r));
  info.getColumn(2).width = 100;
  info.getColumn(2).alignment = { wrapText: true, vertical: "top" };
  const provenance = sheet("Sources", ["File", "SHA-256", "Provenance", "Building", "Monitor", "Location", "Serial", "Source sheet", "Alpha mapping", "Beta mapping", "Units", "Clock"]);
  const identities = new Set<string>();
  for (const day of days) for (const row of day.rows) {
    const key = JSON.stringify([day.source.sha256, row.monitorId, row.location]);
    if (identities.has(key)) continue;
    identities.add(key);
    provenance.addRow([day.source.name, day.source.sha256, day.source.provenance, day.source.building ?? "",
      row.monitorId, row.location, row.instrumentSerial ?? "", row.sourceSheet ?? "",
      day.source.alphaField, day.source.betaField, day.source.units, day.source.clock]);
  }
  const review = sheet("Row worksheet", ["Date newest first", "Monitor", "File", "Source SHA-256", "First source row inclusive", "Last source row inclusive", "Measurement rows", "Status"]);
  for (const day of days) {
    const range = selections[day.id] ?? day.bounds;
    review.addRow([day.date, day.monitor, day.source.name, day.source.sha256, range?.first ?? null, range?.last ?? null,
      day.rows.length, range ? "Reviewed draft" : "No measurements in assigned source"]);
  }
  const samples = sheet("Calculation inputs", ["Date", "Monitor", "Location", "Source row", "Alpha eligible (E)",
    "Alpha original selected channel", "Alpha status", "Timestamp as recorded", "Source SHA-256", "Beta eligible (J)",
    "Beta original selected channel", "Beta status", "File", "Source sheet", "Instrument serial", "Building", "Quality"]);
  const calculations = sheet("Daily calculations", ["Date", "Monitor", "Location", "Building", "Alpha mean",
    "Alpha count", "Alpha blank", "Alpha invalid", "Beta mean", "Beta count", "Beta blank", "Beta invalid",
    "First source row", "Last source row", "Selected rows", "Excluded rows", "Outside range", "File", "SHA-256", "Units"]);
  const index = new Map(days.map(d => [d.id, d]));
  for (const mean of means) {
    const day = index.get(`${mean.source.sha256}|${mean.monitor}|${mean.date}`)!;
    const alpha = new Set(mean.alpha.sourceRows), beta = new Set(mean.beta.sourceRows);
    const first = samples.rowCount + 1;
    for (const row of day.rows.filter(r => r.location === mean.location)) {
      const status = (channel: "alpha" | "beta", included: Set<number>) => {
        if (row.sourceRow < mean.range.first || row.sourceRow > mean.range.last) return "Outside reviewed range";
        if (row.quality === "excluded") return "Excluded";
        if (included.has(row.sourceRow)) return "Included";
        return row.invalidChannels?.includes(channel) || row[channel] !== null ? "Invalid" : "Blank";
      };
      const numeric = (n: number | null) => typeof n === "number" && Number.isFinite(n) ? n : null;
      samples.addRow([mean.date, mean.monitor, mean.location, row.sourceRow,
        alpha.has(row.sourceRow) ? numeric(row.alpha) : null, numeric(row.alpha), status("alpha", alpha),
        row.timestamp, mean.source.sha256, beta.has(row.sourceRow) ? numeric(row.beta) : null, numeric(row.beta),
        status("beta", beta), mean.source.name, row.sourceSheet ?? "", row.instrumentSerial ?? "", mean.building ?? "", row.quality]);
    }
    const formula = (channel: "alpha" | "beta", column: "E" | "J") => mean[channel].count
      ? { formula: `AVERAGE('Calculation inputs'!$${column}$${first}:$${column}$${samples.rowCount})`, result: mean[channel].mean! }
      : null;
    calculations.addRow([mean.date, mean.monitor, mean.location, mean.building ?? "", formula("alpha", "E"),
      mean.alpha.count, mean.alpha.blanks, mean.alpha.invalid, formula("beta", "J"), mean.beta.count, mean.beta.blanks,
      mean.beta.invalid, mean.range.first, mean.range.last, mean.selectedRows.length, mean.excludedRows.length,
      mean.outsideRange, mean.source.name, mean.source.sha256, mean.source.units]);
  }
  const chartData = (name: string, rows: ReviewedMean[], description: string) => {
    const ws = sheet(name, ["Date", "Monitor", "Location", "Alpha daily mean", "Beta daily mean", "Units", "Source SHA-256", "Coverage note"]);
    rows.forEach(r => ws.addRow([r.date, r.monitor, r.location, r.alpha.mean, r.beta.mean, r.source.units, r.source.sha256, description]));
    if (!rows.length) ws.addRow([null, null, null, null, null, null, null, "No reviewed data in this view"]);
  };
  chartData("Weekly chart values", means, "Values only. Missing monitor-days are listed in Row worksheet, not plotted as zero.");
  for (const [i, view] of (input.views ?? []).entries()) {
    chartData(`View ${i + 1} ${view.label}`.slice(0, 31), means.filter(r => r.date >= view.start), view.gap);
  }
  for (const ws of wb.worksheets) {
    // Operator strings are plain string cells, never formula objects or hyperlinks.
    ws.eachRow(r => r.eachCell(c => { if (typeof c.value === "number" || c.type === ExcelJS.ValueType.Formula) c.numFmt = "0.###############"; }));
  }
  const buffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(buffer).buffer;
}
