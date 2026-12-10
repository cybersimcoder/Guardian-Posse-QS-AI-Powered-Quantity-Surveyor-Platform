import ExcelJS from "exceljs";
import { describe, expect, it, vi } from "vitest";
import { calculateReviewedDays, reviewDays, type ProcedureSource } from "./icam-procedure";
import { addIcamChartSheets, icamChartPages, icamReferenceChart } from "./icam-chart-layout";
import { buildIcamExcel } from "./icam-excel";

const source: ProcedureSource = {
  name: "example.xlsx", sha256: "a".repeat(64), provenance: "imported", units: "DACh",
  clock: "Source wall clock", alphaField: "CT Alpha Reading", betaField: "CT Beta Reading",
  rows: [1, 3].map(day => ({ sourceRow: day + 1, monitorId: "ICAM-01", location: "Assigned location",
    timestamp: `2026-11-0${day}T00:00:00`, sampleDate: `2026-11-0${day}`, durationMinutes: 0,
    alpha: day === 1 ? -0.001 : 0, beta: 0.00001, quality: "unreviewed", unit: "DAC-h" })),
};
const means = () => calculateReviewedDays(reviewDays([source], "2026-11-03").filter(d => d.date >= "2026-10-28"), {});
const png = () => Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aObcAAAAASUVORK5CYII="), c => c.charCodeAt(0)).buffer;
describe("Chart Update reference layout", () => {
  it("uses overview, quarter, multiyear and individual pages without adopting NF identities or reference history", () => {
    const pages = icamChartPages(means(), "2026-10-28", "2026-11-03", "Chart Updates");
    expect(pages.map(p => p.name)).toEqual(["Chart Updates", "Alpha-Beta Charts", "Multiyear", "ICAM-01 Chart 1"]);
    expect(pages[0].panels.map(p => p.channel)).toEqual(["alpha", "beta"]);
    expect(pages[1].panels[0].start).toBe("2026-10-01");
    expect(pages[0].panels[0].title).not.toMatch(/Horizon|X-333|NF-01/);
    expect(pages[2].panels[0].title).toContain("history unavailable");
  });
  it("renders the reference style with scientific axes, dates, visible draft labels and gaps, not a copied limit", () => {
    const p = icamChartPages(means(), "2026-10-28", "2026-11-03", "Chart Updates")[0].panels[0];
    const svg = icamReferenceChart(p);
    expect(svg).toContain('fill="url(#bg)"'); expect(svg).toContain("#e7c9c9");
    expect(svg).toContain("2026-11-03"); expect(svg).toContain("UNAPPROVED");
    expect(svg).toContain("No site limit assumed");
    expect(svg).not.toContain("DAILY LIMIT 0.8");
    const line = /data-series="0" d="([^"]*)"/.exec(svg)![1];
    expect(line.match(/M/g)).toHaveLength(2); expect(line).not.toContain("L"); // Nov 2 is missing.
    const escaped = icamReferenceChart({ ...p, title: "<script>alert(1)</script>" });
    expect(escaped).not.toContain("<script>"); expect(escaped).toContain("&lt;script&gt;");
  });
  it("round-trips fresh pictures, anchors and print layout ahead of retained formula/audit sheets", async () => {
    const renderPng = vi.fn(async () => png());
    const bytes = await buildIcamExcel({ kind: "Chart Updates", start: "2026-10-28", end: "2026-11-03", sources: [source], selections: {} }, { renderPng });
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(bytes);
    expect(wb.worksheets[0].name).toBe("Chart Updates");
    expect(wb.getWorksheet("Chart Updates")!.getImages()).toHaveLength(2);
    expect(wb.getWorksheet("ICAM-01 Chart 1")!.getImages()).toHaveLength(2);
    expect(wb.getWorksheet("Multiyear")!.getImages()).toHaveLength(1);
    expect(renderPng).toHaveBeenCalledTimes(7);
    const first = wb.getWorksheet("Chart Updates")!.getImages()[0];
    expect(first.range.tl.nativeCol).toBe(1); expect(first.range.tl.nativeRow).toBe(2);
    expect(wb.getWorksheet("Chart Updates")!.pageSetup.orientation).toBe("landscape");
    expect(wb.getWorksheet("Daily calculations")!.getCell("E2").formula).toContain("AVERAGE(");
    expect(wb.getWorksheet("Daily calculations")!.getCell("E2").result).toBe(0);
    expect(JSON.stringify(wb.getWorksheet("Read me")!.model)).toContain("images do not recalculate");
  });
  it("keeps incompatible units in separate panels and preserves separate source/location series", () => {
    const rows = means(), other = rows.map(r => ({ ...r, source: { ...r.source, sha256: "b", units: "Other unit" } }));
    const pages = icamChartPages([...rows, ...other], "2026-10-28", "2026-11-03", "Chart Updates");
    expect(pages[0].panels).toHaveLength(4);
    expect(pages[0].panels.every(p => new Set(p.rows.map(r => r.source.units)).size === 1)).toBe(true);
  });
  it("includes all 13 assigned monitors instead of imposing the reference's six-monitor fleet", async () => {
    const rows = Array.from({ length: 13 }, (_, i) => means().map(r => ({
      ...r, monitor: `ICAM-${String(i + 1).padStart(2, "0")}`,
      source: { ...r.source, sha256: String(i + 1).padStart(64, "0") },
    }))).flat();
    const pages = icamChartPages(rows, "2026-10-28", "2026-11-03", "Chart Updates");
    expect(pages).toHaveLength(16);
    expect(new Set(pages.map(p => p.name)).size).toBe(16);
    expect(pages[0].panels[0].rows).toHaveLength(26);
    const renderPng = vi.fn(async () => png());
    const wb = new ExcelJS.Workbook();
    await addIcamChartSheets(wb, pages, { renderPng });
    expect(renderPng).toHaveBeenCalledTimes(43);
    expect(wb.worksheets.reduce((n, ws) => n + ws.getImages().length, 0)).toBe(43);
  });
  it("fails if image creation fails, and stops rendering after input invalidation", async () => {
    const pages = icamChartPages(means(), "2026-10-28", "2026-11-03", "Chart Updates");
    await expect(addIcamChartSheets(new ExcelJS.Workbook(), pages, { renderPng: async () => { throw Error("Renderer unavailable"); } })).rejects.toThrow("Renderer unavailable");
    let cancelled = false;
    const renderPng = vi.fn(async () => { cancelled = true; return png(); });
    await expect(addIcamChartSheets(new ExcelJS.Workbook(), pages, { renderPng, isCancelled: () => cancelled })).rejects.toThrow(/cancelled/);
    expect(renderPng).toHaveBeenCalledTimes(1);
  });
});
