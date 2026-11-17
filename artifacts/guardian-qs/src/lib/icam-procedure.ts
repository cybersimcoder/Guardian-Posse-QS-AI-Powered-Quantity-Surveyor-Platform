import { airCsvCell, type AirReading } from "./air-monitoring";

export type ProcedureSource = {
  name: string;
  sha256: string;
  provenance: "synthetic" | "imported";
  rows: AirReading[];
  alphaField: string;
  betaField: string;
  units: string;
  clock: string;
  building?: string;
};

export type RowRange = { first: number; last: number };
export type ReviewDay = {
  id: string; date: string; monitor: string; source: ProcedureSource; rows: AirReading[];
  bounds: RowRange | null;
};

export function shiftReportDay(date: string, offset: number) {
  const instant = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(+instant) ||
      instant.toISOString().slice(0, 10) !== date) return "";
  instant.setUTCDate(instant.getUTCDate() + offset);
  return /^\d{4}-/.test(instant.toISOString()) ? instant.toISOString().slice(0, 10) : "";
}

export function reviewDays(sources: ProcedureSource[], end: string) {
  const result: ReviewDay[] = [];
  if (!shiftReportDay(end, -7)) return result;
  const days = Array.from({ length: 8 }, (_, i) => shiftReportDay(end, -i));
  for (const source of sources) {
    const monitors = new Set<string>();
    const groups = new Map<string, AirReading[]>();
    for (const row of source.rows) {
      monitors.add(row.monitorId);
      const date = row.sampleDate ?? row.timestamp.slice(0, 10);
      if (date < days[7] || date > end) continue;
      const key = `${date}|${row.monitorId}`;
      const group = groups.get(key) ?? [];
      group.push(row);
      groups.set(key, group);
    }
    for (const date of days) for (const monitor of monitors) {
      const rows = (groups.get(`${date}|${monitor}`) ?? []).sort((a, b) => a.sourceRow - b.sourceRow);
      result.push({
        id: `${source.sha256}|${monitor}|${date}`, date, monitor, source, rows,
        bounds: rows.length ? { first: rows[0].sourceRow, last: rows[rows.length - 1].sourceRow } : null,
      });
    }
  }
  return result.sort((a, b) => b.date.localeCompare(a.date) || a.monitor.localeCompare(b.monitor));
}

export function validRowRange(day: ReviewDay, range: RowRange | null) {
  if (!range) return !day.bounds;
  return range.first <= range.last &&
    day.rows.some(r => r.sourceRow === range.first) && day.rows.some(r => r.sourceRow === range.last);
}

export function overlappingMonitorDays(days: ReviewDay[]) {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const day of days) if (day.bounds) {
    const key = `${day.monitor} / ${day.date}`;
    if (seen.has(key)) duplicates.add(key);
    seen.add(key);
  }
  return [...duplicates];
}

export function calculateReviewedDays(days: ReviewDay[], selections: Record<string, RowRange>) {
  return days.flatMap(day => {
    const range = selections[day.id] ?? day.bounds;
    if (!range || !validRowRange(day, range)) return [];
    const locations = new Map<string, AirReading[]>();
    for (const row of day.rows) {
      const group = locations.get(row.location) ?? [];
      group.push(row);
      locations.set(row.location, group);
    }
    return [...locations].map(([location, rows]) => {
      const selected = rows.filter(r => r.sourceRow >= range.first && r.sourceRow <= range.last);
      const included = selected.filter(r => r.quality !== "excluded");
      const stats = (channel: "alpha" | "beta") => {
        const numeric = included.filter(r => typeof r[channel] === "number" && Number.isFinite(r[channel]));
        const blanks = included.filter(r => r[channel] === null && !r.invalidChannels?.includes(channel)).length;
        return {
          mean: numeric.length ? numeric.reduce((sum, r) => sum + r[channel]! / numeric.length, 0) : null,
          count: numeric.length, blanks, invalid: included.length - numeric.length - blanks,
          sourceRows: numeric.map(r => r.sourceRow),
        };
      };
      return {
        date: day.date, monitor: day.monitor, location, building: day.source.building,
        range, selectedRows: selected.map(r => r.sourceRow),
        excludedRows: selected.filter(r => r.quality === "excluded").map(r => r.sourceRow),
        outsideRange: rows.length - selected.length,
        alpha: stats("alpha"), beta: stats("beta"),
        source: {
          name: day.source.name, sha256: day.source.sha256, provenance: day.source.provenance,
          alphaField: day.source.alphaField, betaField: day.source.betaField,
          units: day.source.units, clock: day.source.clock,
          sheet: rows[0].sourceSheet, serial: rows[0].instrumentSerial,
        },
      };
    });
  });
}

export type ReviewedMean = ReturnType<typeof calculateReviewedDays>[number];
export const hasMean = (row: ReviewedMean) => row.alpha.mean !== null || row.beta.mean !== null;

export function coverage(rows: ReviewedMean[]) {
  const dates = [...new Set(rows.filter(hasMean).map(r => r.date))].sort();
  return dates.length
    ? `${dates[0]} to ${dates[dates.length - 1]} · ${dates.length} day(s) with a numeric mean`
    : "No numeric daily means";
}

export function outputName(kind: "Chart-Updates" | "Johnston-Weekly-Data" | "Attachment-Review", start: string, end: string, id: string, extension: "html" | "json") {
  return `${kind}_${start}_through_${end}_${id}.${extension}`;
}

export function worksheetCsv(days: ReviewDay[], selections: Record<string, RowRange>) {
  return [
    ["date", "monitor", "file", "sheet", "source_sha256", "provenance", "first_source_row_inclusive", "last_source_row_inclusive", "status"],
    ...days.map(day => {
      const bounds = selections[day.id] ?? day.bounds;
      return [day.date, day.monitor, day.source.name, day.rows[0]?.sourceSheet,
        day.source.sha256, day.source.provenance, bounds?.first, bounds?.last,
        bounds ? "Reviewed draft" : "No measurements in assigned source"];
    }),
  ].map(row => row.map(airCsvCell).join(",")).join("\r\n");
}
