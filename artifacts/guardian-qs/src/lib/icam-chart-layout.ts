import type { Workbook } from "exceljs";
import { shiftReportDay, type ReviewedMean } from "./icam-procedure";

export type ChartPage = { name: string; panels: ChartPanel[] };
export type ChartPanel = { title: string; channel: "alpha" | "beta"; start: string; end: string; rows: ReviewedMean[] };
export type IcamChartOptions = {
  renderPng: (svg: string) => Promise<ArrayBuffer>;
  isCancelled?: () => boolean;
};
const colors = ["#5B9BD5", "#ED7D31", "#70AD47", "#FFC000", "#4472C4", "#FFFF00", "#A678C7", "#67C7BD"];
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const key = (r: ReviewedMean) => JSON.stringify([r.monitor, r.location, r.source.sha256]);

/** Recreate the reference's page organization, never its historical chart pictures or identities. */
export function icamChartPages(rows: ReviewedMean[], start: string, end: string, title: string): ChartPage[] {
  const units = [...new Set(rows.map(r => r.source.units))];
  const panel = (channel: "alpha" | "beta", period: string, from: string, data: ReviewedMean[]) => (data.length ? [...new Set(data.map(r => r.source.units))] : units).map(unit => ({
    title: `${title} · ${period} · Daily ${channel.toUpperCase()} · ${unit}`,
    channel, start: from, end, rows: data.filter(r => r.source.units === unit),
  }));
  const quarter = Math.floor((Number(end.slice(5, 7)) - 1) / 3) + 1;
  const quarterStart = `${end.slice(0, 4)}-${String((quarter - 1) * 3 + 1).padStart(2, "0")}-01`;
  const groups = new Map<string, ReviewedMean[]>();
  rows.forEach(r => { const id = key(r); groups.set(id, [...(groups.get(id) ?? []), r]); });
  const individual = [...groups.values()].map((group, i) => {
    const r = group[0];
    const label = `${r.monitor} · ${r.location}`;
    return {
      name: `${r.monitor} Chart ${i + 1}`.slice(0, 31),
      panels: (["alpha", "beta"] as const).flatMap(c => panel(c, label, start, group)),
    };
  });
  return [
    { name: title === "Johnston Weekly Data" ? "Johnston Charts" : "Chart Updates", panels: (["alpha", "beta"] as const).flatMap(c => panel(c, "Reviewed period", start, rows)) },
    { name: "Alpha-Beta Charts", panels: (["alpha", "beta"] as const).flatMap(c => panel(c, `Q${quarter} ${end.slice(0, 4)} · partial history`, quarterStart, rows.filter(r => r.date >= quarterStart))) },
    { name: "Multiyear", panels: [...groups.values()].flatMap(group => panel("alpha", `${group[0].monitor} · multiyear history unavailable`, start, group)) },
    ...individual,
  ];
}

/** Local SVG for spreadsheet pictures, following the supplied gray/pink chart style. */
export function icamReferenceChart(panel: ChartPanel) {
  const series = new Map<string, ReviewedMean[]>();
  for (const r of panel.rows) { const id = key(r); series.set(id, [...(series.get(id) ?? []), r]); }
  const width = 1200, top = 94, left = 88, right = 1176, bottom = 350;
  const height = 442 + Math.ceil(series.size / 3) * 25;
  const numbers = panel.rows.map(r => r[panel.channel].mean).filter((n): n is number => n !== null && Number.isFinite(n));
  let low = Math.min(0, ...numbers), high = Math.max(0, ...numbers);
  const pad = (high - low || Math.abs(high) || 0.000001) * 0.12;
  low -= pad; high += pad;
  const days: string[] = [];
  for (let d = panel.start; d && d <= panel.end && days.length <= 366; d = shiftReportDay(d, 1)) days.push(d);
  if (!days.length || days.length > 366) throw new Error("Chart display period must contain 1–366 calendar dates.");
  const x = (i: number) => left + (right - left) * i / Math.max(1, days.length - 1);
  const y = (n: number) => bottom - (n - low) / (high - low) * (bottom - top);
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<defs><linearGradient id="bg"><stop stop-color="#292929"/><stop offset=".5" stop-color="#595959"/><stop offset="1" stop-color="#303030"/></linearGradient></defs>`,
    `<rect width="${width}" height="${height}" fill="url(#bg)"/>`,
    `<rect x="55" y="13" width="1090" height="37" fill="#e7c9c9" stroke="#111"/>`,
    `<text x="600" y="37" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" font-weight="bold" fill="#111"><title>${escape(panel.title)}</title>${escape(panel.title.length > 120 ? `${panel.title.slice(0, 117)}…` : panel.title)}</text>`,
    `<text x="600" y="71" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" fill="#ffe776">SANDBOX DRAFT — UNAPPROVED · No site limit assumed · ${panel.start} through ${panel.end}</text>`,
  ];
  for (let i = 0; i <= 6; i++) {
    const value = low + (high - low) * i / 6, pos = y(value);
    parts.push(`<path d="M${left} ${pos}H${right}" stroke="#777" stroke-opacity=".55"/>`,
      `<text x="${left - 10}" y="${pos + 4}" text-anchor="end" font-family="Arial,sans-serif" font-size="12" fill="#eee">${value.toExponential(2)}</text>`);
  }
  const stride = Math.max(1, Math.ceil(days.length / 14));
  days.forEach((d, i) => {
    if (i % stride && i !== days.length - 1) return;
    parts.push(`<text x="${x(i)}" y="${bottom + 19}" transform="rotate(-55 ${x(i)} ${bottom + 19})" text-anchor="end" font-family="Arial,sans-serif" font-size="11" fill="#eee">${d}</text>`);
  });
  let index = 0;
  for (const rows of series.values()) {
    const data = new Map(rows.map(r => [r.date, r[panel.channel].mean]));
    const color = colors[index % colors.length];
    // Each missing date starts a new segment. Never draw a connection across a gap.
    let open = false, path = "";
    days.forEach((d, i) => {
      const value = data.get(d);
      if (value === null || value === undefined || !Number.isFinite(value)) { open = false; return; }
      path += `${open ? "L" : "M"}${x(i).toFixed(2)} ${y(value).toFixed(2)} `;
      open = true;
      parts.push(`<circle cx="${x(i)}" cy="${y(value)}" r="2.8" fill="${color}"/>`);
    });
    parts.push(`<path data-series="${index}" d="${path.trim()}" fill="none" stroke="${color}" stroke-width="2.4"/>`);
    const first = rows[0], legendX = 72 + (index % 3) * 378, legendY = 430 + Math.floor(index / 3) * 25;
    const label = `${first.monitor} · ${first.location} · ${first.source.sha256.slice(0, 8)}`;
    parts.push(`<path d="M${legendX} ${legendY - 4}h22" stroke="${color}" stroke-width="3"/>`,
      `<text x="${legendX + 29}" y="${legendY}" font-family="Arial,sans-serif" font-size="11" fill="#eee"><title>${escape(label)}</title>${escape(label.length > 47 ? `${label.slice(0, 44)}…` : label)}</text>`);
    index++;
  }
  if (!numbers.length) parts.push(`<text x="600" y="225" text-anchor="middle" font-family="Arial,sans-serif" font-size="19" fill="#fff">No reviewed numeric data in this view</text>`);
  parts.push(`<text x="600" y="${height - 12}" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" fill="#eee">Reviewed data only. Missing history is not zero. Static image — regenerate after input changes. Full source lineage is in the audit sheets.</text></svg>`);
  return parts.join("");
}

export async function addIcamChartSheets(wb: Workbook, pages: ChartPage[], options: IcamChartOptions) {
  let total = 0;
  for (const page of pages) {
    const ws = wb.addWorksheet(page.name, {
      views: [{ showGridLines: false, zoomScale: 75 }],
      pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    ws.columns = Array.from({ length: 22 }, () => ({ width: 8.5 }));
    ws.getCell("B1").value = `${page.name} — SANDBOX DRAFT — static chart snapshots`;
    ws.getCell("B1").font = { name: "Arial", bold: true, size: 13 };
    let row = 2;
    for (const panel of page.panels) {
      if (options.isCancelled?.()) throw new Error("Excel chart export cancelled after input changes.");
      if (++total > 80) throw new Error("Too many chart panels. Export fewer source assignments at a time.");
      const svg = icamReferenceChart(panel);
      const bytes = await options.renderPng(svg);
      if (options.isCancelled?.()) throw new Error("Excel chart export cancelled after input changes.");
      const height = Number(/height="(\d+)"/.exec(svg)![1]) * 0.9;
      const image = wb.addImage({ buffer: bytes, extension: "png" });
      if (row > 2) ws.getRow(row).addPageBreak();
      ws.addImage(image, { tl: { col: 1, row }, ext: { width: 1080, height }, editAs: "oneCell" });
      row += Math.ceil(height / 20) + 3;
    }
    ws.pageSetup.printArea = `A1:V${row + 1}`;
    ws.headerFooter.oddFooter = "&LSANDBOX DRAFT — UNAPPROVED&CPage &P of &N&RReviewed data only";
    for (let r = 1; r <= row + 1; r++) ws.getRow(r).height = 15;
  }
}
