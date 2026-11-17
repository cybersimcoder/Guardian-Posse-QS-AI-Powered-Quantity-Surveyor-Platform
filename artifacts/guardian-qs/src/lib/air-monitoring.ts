/**
 * Screening-only sandbox contract. Values are reported quantities, not inferred
 * dose or compliance. No silent raw iCAM conversion or negative-value clipping.
 */
export type AirReading = {
  sourceRow: number; monitorId: string; location: string; timestamp: string;
  durationMinutes: number; alpha: number | null; beta: number | null;
  unit: "DAC-h"; quality: "valid" | "excluded" | "unreviewed";
  /** Raw iCAM point sample: wall-clock date, no inferred interval or UTC offset. */
  sampleDate?: string; sourceSheet?: string; instrumentSerial?: string;
  invalidChannels?: ("alpha" | "beta")[];
};
export type AirConfig = {
  projectName: string; timeZone: string; method: "sample" | "duration";
  startDate: string; endDate: string; referenceLimit: number | null;
};
export type AirSummary = {
  date: string; location: string; alpha: number | null; beta: number | null;
  samples: number; monitors: string[]; minutes: number;
  sourceRows: number[]; excluded: number; flags: string[];
};
export const AIR_HEADERS = "monitor_id,location,timestamp,duration_minutes,alpha,beta,unit,quality";
export const AIR_MONITORS = Array.from({ length: 13 }, (_, i) => `ICAM-${String(i + 1).padStart(2, "0")}`);
export const AIR_DEFAULT_CONFIG: AirConfig = {
  projectName: "Nuclear air monitoring · sandbox", timeZone: "America/New_York",
  method: "duration", startDate: "2026-11-02", endDate: "2026-11-08", referenceLimit: null,
};

// RFC4180 fields, including escaped quotes and line breaks. Bounded by intake.
export function csvRows(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let value = ""; let quoted = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === '"') {
      if (quoted && input[i + 1] === '"') { value += '"'; i++; }
      else if (!quoted && value !== "") throw new Error("Unexpected quote in CSV field.");
      else quoted = !quoted;
    } else if (c === "," && !quoted) { row.push(value); value = ""; }
    else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && input[i + 1] === "\n") i++;
      row.push(value); if (row.some(v => v.trim())) rows.push(row);
      row = []; value = "";
    } else value += c;
  }
  if (quoted) throw new Error("Unclosed quoted CSV field.");
  row.push(value); if (row.some(v => v.trim())) rows.push(row);
  return rows;
}

export function parseAirCsv(text: string): AirReading[] {
  if (text.length > 5_000_000) throw new Error("Sandbox intake limit is 5 MB.");
  const [header, ...rows] = csvRows(text);
  if (!header || header.map(v => v.trim().toLowerCase()).join(",") !== AIR_HEADERS)
    throw new Error(`Use the normalized CSV header: ${AIR_HEADERS}. Vendor raw-file mapping is pending.`);
  if (!rows.length || rows.length > 50000) throw new Error("Provide between 1 and 50,000 data rows.");
  const seen = new Set<string>();
  const readings = rows.map((r, i): AirReading => {
    const fail = (message: string): never => { throw new Error(`Data row ${i + 1}: ${message}`); };
    if (r.length !== 8) fail("expected eight fields.");
    const [monitorId, location, timestamp, duration, a, b, unit, quality] = r.map(v => v.trim());
    if (!AIR_MONITORS.includes(monitorId)) fail("monitor_id must be ICAM-01 through ICAM-13.");
    if (!location || location.length > 120) fail("a location of 1–120 characters is required.");
    // Explicit timezone is mandatory; Date.parse alone normalizes impossible dates.
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(timestamp) ||
      !Number.isFinite(Date.parse(timestamp))) fail("timestamp must be ISO 8601 with seconds and an explicit timezone.");
    if (Number(timestamp.slice(11, 13)) > 23 || Number(timestamp.slice(14, 16)) > 59 || Number(timestamp.slice(17, 19)) > 59)
      fail("timestamp contains an invalid time.");
    const parts = timestamp.slice(0, 10).split("-").map(Number);
    const calendar = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).toISOString().slice(0, 10);
    if (calendar !== timestamp.slice(0, 10)) fail("timestamp contains an impossible date.");
    const durationMinutes = Number(duration);
    if (!duration || !Number.isFinite(durationMinutes) || durationMinutes <= 0 || durationMinutes > 1440)
      fail("duration_minutes must be greater than zero and no more than 1440.");
    const numeric = (s: string): number | null => {
      if (!s) return null;
      if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s) || !Number.isFinite(Number(s)))
        fail("alpha and beta must be finite numbers or blank.");
      return Number(s);
    };
    const alpha = numeric(a), beta = numeric(b);
    if (alpha === null && beta === null) fail("at least one channel value is required.");
    if (unit !== "DAC-h") fail("only reported DAC-h values are supported; no unit conversion is inferred.");
    if (quality !== "valid" && quality !== "excluded") fail("quality must be valid or excluded.");
    const key = `${monitorId}|${Date.parse(timestamp)}`;
    if (seen.has(key)) fail("duplicate monitor/timestamp; reconcile the source rather than averaging duplicates.");
    seen.add(key);
    return { sourceRow: i + 2, monitorId, location, timestamp, durationMinutes, alpha, beta, unit: "DAC-h", quality: quality as AirReading["quality"] };
  });
  const byMonitor = new Map<string, AirReading[]>();
  for (const row of readings) {
    if (!byMonitor.has(row.monitorId)) byMonitor.set(row.monitorId, []);
    byMonitor.get(row.monitorId)!.push(row);
  }
  for (const [monitor, records] of byMonitor) {
    records.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
    for (let i = 1; i < records.length; i++)
      if (Date.parse(records[i].timestamp) < Date.parse(records[i - 1].timestamp) + records[i - 1].durationMinutes * 60000)
        throw new Error(`${monitor}: overlapping intervals at source rows ${records[i - 1].sourceRow} and ${records[i].sourceRow}.`);
  }
  return readings;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
export function siteDay(time: number, zone: string): string {
  if (!formatters.has(zone)) formatters.set(zone, new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }));
  const p = formatters.get(zone)!.formatToParts(time);
  return `${p.find(v => v.type === "year")!.value}-${p.find(v => v.type === "month")!.value}-${p.find(v => v.type === "day")!.value}`;
}

function dayStart(date: string, zone: string): number {
  const epoch = Date.parse(`${date}T00:00:00Z`);
  let lo = epoch - 36 * 3600000, hi = epoch + 36 * 3600000;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (siteDay(mid, zone) < date) lo = mid; else hi = mid;
  }
  return hi;
}

export function validateAirConfig(config: AirConfig) {
  new Intl.DateTimeFormat("en-US", { timeZone: config.timeZone }).format();
  for (const d of [config.startDate, config.endDate]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !Number.isFinite(Date.parse(`${d}T00:00:00Z`)) ||
      new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) !== d) throw new Error("Choose valid report dates.");
  }
  if (config.startDate > config.endDate) throw new Error("Report end must follow report start.");
  if (Date.parse(config.endDate) - Date.parse(config.startDate) > 365 * 86400000)
    throw new Error("Sandbox reports are limited to 366 calendar days. Choose a shorter period.");
  if (!config.projectName.trim()) throw new Error("A sandbox project name is required.");
  if (!["sample", "duration"].includes(config.method)) throw new Error("Unknown averaging method.");
  if (config.referenceLimit !== null && (!Number.isFinite(config.referenceLimit) || config.referenceLimit < 0))
    throw new Error("Reference must be a nonnegative finite number or blank.");
}

export function summarizeAir(readings: AirReading[], config: AirConfig): AirSummary[] {
  validateAirConfig(config);
  if (readings.some(r => r.sampleDate) && config.method !== "sample")
    throw new Error("Raw iCAM records are point samples: select equal-per-sample means. Logging cadence is not exposure duration.");
  const dayMinutes = new Map<string, number>();
  const groups = new Map<string, { date: string; location: string; rows: { r: AirReading; minutes: number }[] }>();
  for (const r of readings) {
    if (r.sampleDate) {
      if (r.sampleDate >= config.startDate && r.sampleDate <= config.endDate) {
        const key = JSON.stringify([r.sampleDate, r.location]);
        const group = groups.get(key) ?? { date: r.sampleDate, location: r.location, rows: [] };
        group.rows.push({ r, minutes: 0 }); groups.set(key, group);
      }
      continue;
    }
    let t = Date.parse(r.timestamp); const end = t + r.durationMinutes * 60000;
    // Split intervals on site-calendar boundaries, including DST transitions.
    while (t < end) {
      const date = siteDay(t, config.timeZone);
      let stop = end;
      if (siteDay(end - 1, config.timeZone) !== date) {
        let lo = t, hi = end;
        while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (siteDay(mid, config.timeZone) === date) lo = mid; else hi = mid; }
        stop = hi;
      }
      if (date >= config.startDate && date <= config.endDate) {
        const key = JSON.stringify([date, r.location]);
        const group = groups.get(key) ?? { date, location: r.location, rows: [] };
        group.rows.push({ r, minutes: (stop - t) / 60000 }); groups.set(key, group);
      }
      t = stop;
    }
  }
  return [...groups.values()].map(g => {
    const valid = g.rows.filter(v => v.r.quality !== "excluded");
    const average = (channel: "alpha" | "beta") => {
      const present = valid.filter(v => v.r[channel] !== null);
      if (!present.length) return null;
      const weight = (v: typeof present[number]) => config.method === "duration" ? v.minutes : 1;
      const totalWeight = present.reduce((s, v) => s + weight(v), 0);
      return present.reduce((s, v) => s + v.r[channel]! * (weight(v) / totalWeight), 0);
    };
    const flags: string[] = [];
    const pointSamples = valid.some(v => v.r.sampleDate);
    if (pointSamples) flags.push("Instrument-clock point samples; duration and coverage not inferred");
    if (valid.some(v => (v.r.alpha ?? 0) < 0 || (v.r.beta ?? 0) < 0)) flags.push("Negative reported values retained");
    if (valid.some(v => v.r.alpha === null || v.r.beta === null)) flags.push("Missing channel values");
    if (valid.length < g.rows.length) flags.push("Excluded intervals omitted from means");
    const monitors = [...new Set(valid.map(v => v.r.monitorId))].sort();
    if (monitors.length > 1) flags.push("Multiple monitors pooled at this location");
    const minutes = valid.reduce((s, v) => s + v.minutes, 0);
    if (!dayMinutes.has(g.date)) {
      const next = new Date(Date.parse(`${g.date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
      dayMinutes.set(g.date, (dayStart(next, config.timeZone) - dayStart(g.date, config.timeZone)) / 60000);
    }
    const expected = dayMinutes.get(g.date)!;
    if (!pointSamples && monitors.some(m => valid.filter(v => v.r.monitorId === m).reduce((s, v) => s + v.minutes, 0) < expected - 0.001))
      flags.push("Partial monitor-day at this location; inspect gaps or relocation");
    // Display monitor-minutes, not a misleading percentage of unique location coverage.
    const alpha = average("alpha"), beta = average("beta");
    if (config.referenceLimit !== null && [alpha, beta].some(v => v !== null && v > config.referenceLimit!))
      flags.push("Above unapproved reference — review required");
    return { date: g.date, location: g.location, alpha, beta, samples: valid.length, monitors, minutes,
      sourceRows: g.rows.map(v => v.r.sourceRow), excluded: g.rows.length - valid.length, flags };
  }).sort((a, b) => a.date.localeCompare(b.date) || a.location.localeCompare(b.location));
}

export function periodAirSummary(daily: AirSummary[]) {
  return [...new Set(daily.map(r => r.location))].map(location => {
    const rows = daily.filter(r => r.location === location);
    const mean = (key: "alpha" | "beta") => {
      const values = rows.map(r => r[key]).filter((v): v is number => v !== null);
      return values.length ? values.reduce((s, v) => s + v / values.length, 0) : null;
    };
    return { location, days: rows.filter(r => r.alpha !== null || r.beta !== null).length,
      alphaDays: rows.filter(r => r.alpha !== null).length, betaDays: rows.filter(r => r.beta !== null).length,
      alpha: mean("alpha"), beta: mean("beta") };
  });
}

export const airCsvCell = (v: unknown) => {
  let s = String(v ?? "");
  // Spreadsheet formula injection protection; numeric negative values stay numeric.
  if (typeof v === "string" && /^[\s]*[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
export function exportAirCsv(daily: AirSummary[], context?: { config: AirConfig; sha256: string; provenance: string; rawBasis?: { serial: string; alphaField: string; betaField: string; sheet: string; clockBasis: string }; draftScope?: "project" | "sandbox" }): string {
  const project = context?.draftScope === "project";
  return [["date", "location", "alpha_mean_DAC-h", "beta_mean_DAC-h", "valid_intervals", "monitor_minutes", "source_rows", "flags", "status",
    "source_sha256", "provenance", "project_label", "timezone", "daily_method", "period_start", "period_end", "unapproved_reference_DAC-h", "pending",
    "instrument_serial", "alpha_field", "beta_field", "source_sheet"],
    ...daily.map(r => [r.date, r.location, r.alpha, r.beta, r.samples, context?.rawBasis ? null : r.minutes, r.sourceRows.join(";"), r.flags.join("; "), project ? "PROJECT DRAFT — UNAPPROVED — not independent approval" : "SANDBOX DRAFT — UNAPPROVED",
      context?.sha256, context?.provenance, context?.config.projectName, context?.rawBasis?.clockBasis ?? context?.config.timeZone, context?.config.method,
      context?.config.startDate, context?.config.endDate, context?.config.referenceLimit,
      project ? "Original chart equivalence; approved calculation basis; instrument clock DST/UTC convention; calibration; site limits; independent review"
        : "Original chart equivalence; approved calculation basis; clock timezone; calibration; site limits; independent review; durable project storage",
      context?.rawBasis?.serial, context?.rawBasis?.alphaField, context?.rawBasis?.betaField, context?.rawBasis?.sheet])]
    .map(row => row.map(airCsvCell).join(",")).join("\r\n");
}

export function syntheticAirCsv(): string {
  const rows = [AIR_HEADERS];
  for (let m = 0; m < 13; m++) for (let d = 2; d <= 8; d++) for (let h = 0; h < 24; h++) {
    // One deliberately incomplete day and one relocation illustrate real review needs.
    if (m === 3 && d === 5 && h > 12) continue;
    const location = m === 0 && d >= 6 ? "Training south perimeter" : `Training location ${String(m + 1).padStart(2, "0")}`;
    const alpha = (0.012 + Math.sin(d + h / 4 + m) * 0.018).toFixed(5);
    const beta = (0.04 + Math.cos(d + h / 6 + m) * 0.025).toFixed(5);
    rows.push(`${AIR_MONITORS[m]},${location},2026-11-${String(d).padStart(2, "0")}T${String(h).padStart(2, "0")}:00:00-05:00,60,${alpha},${beta},DAC-h,${m === 6 && h === 12 ? "excluded" : "valid"}`);
  }
  return rows.join("\n");
}
