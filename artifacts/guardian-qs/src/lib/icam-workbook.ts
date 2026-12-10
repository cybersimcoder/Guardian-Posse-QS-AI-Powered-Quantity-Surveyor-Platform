import { AIR_MONITORS, type AirReading } from "./air-monitoring";

export const ICAM_XLSX_LIMIT = 50_000_000;
export type IcamSample = {
  sourceRow: number; timestamp: string; date: string;
  ctAlpha: number | null; ltAlpha: number | null; ctBeta: number | null;
  ctAlphaStdDev: number | null; ltAlphaStdDev: number | null; ctBetaStdDev: number | null;
  invalidFields?: ("ctAlpha" | "ltAlpha" | "ctBeta")[];
};
export type IcamWorkbook = {
  sheet: string; serial: string; archiveIntervalSeconds: number | null;
  samples: IcamSample[];
  events: { sourceRow: number; timestamp: string; date: string; type: string }[];
  configurationRows: number; firstDate: string; lastDate: string;
  duplicateTimestamps: number; sha256: string; filename: string; bytes: number;
};
export type IcamAssignment = {
  monitorId: string; building?: string; location: string; startDate: string; endDate: string;
  alphaField: "ctAlpha" | "ltAlpha"; locationAttested: boolean;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Instrument wall-clock text, deliberately NOT converted to a guessed UTC instant. */
export function parseIcamTime(value: unknown) {
  if (typeof value !== "string") throw new Error("Instrument timestamp must be text.");
  const m = /^(\d{2}):(\d{2}):(\d{2})\s+([A-Z][a-z]{2})\s+(\d{1,2})\s+(\d{4})$/.exec(value.trim());
  if (!m) throw new Error("Unrecognized instrument timestamp.");
  const month = MONTHS.indexOf(m[4]);
  if (month < 0 || +m[1] > 23 || +m[2] > 59 || +m[3] > 59) throw new Error("Invalid instrument time.");
  const date = `${m[6]}-${String(month + 1).padStart(2, "0")}-${m[5].padStart(2, "0")}`;
  if (new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) throw new Error("Invalid instrument date.");
  return { date, timestamp: `${date}T${m[1]}:${m[2]}:${m[3]}` };
}

/** ZIP central-directory preflight before the spreadsheet library expands XML. */
export function preflightIcamXlsx(buffer: ArrayBuffer) {
  if (buffer.byteLength > ICAM_XLSX_LIMIT) throw new Error("iCAM XLSX limit is 50 MB per monitor download.");
  const v = new DataView(buffer); let end = -1;
  for (let p = buffer.byteLength - 22; p >= Math.max(0, buffer.byteLength - 65557); p--)
    if (v.getUint32(p, true) === 0x06054b50 && p + 22 + v.getUint16(p + 20, true) === buffer.byteLength) { end = p; break; }
  if (end < 0) throw new Error("Not a supported XLSX ZIP archive.");
  const count = v.getUint16(end + 10, true), offset = v.getUint32(end + 16, true);
  if (v.getUint16(end + 4, true) || v.getUint16(end + 6, true) || count === 65535 || count > 200 ||
    v.getUint16(end + 8, true) !== count || offset >= end) throw new Error("Multipart, ZIP64 or oversized workbooks are unsupported.");
  let p = offset, total = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > end || v.getUint32(p, true) !== 0x02014b50) throw new Error("Invalid workbook ZIP directory.");
    if (v.getUint16(p + 8, true) & 1) throw new Error("Encrypted workbooks are unsupported.");
    const size = v.getUint32(p + 24, true);
    total += size;
    if (size > 256_000_000 || total > 384_000_000) throw new Error("Workbook expanded-size safety limit exceeded; split the instrument export into shorter date ranges.");
    p += 46 + v.getUint16(p + 28, true) + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  if (p > end) throw new Error("Invalid workbook ZIP directory bounds.");
}

export function parseIcamRows(rows: unknown[][], sheet: string, { reviewInvalidChannels = false } = {}): Omit<IcamWorkbook, "sha256" | "filename" | "bytes"> {
  if (rows.length < 2 || rows.length > 300001) throw new Error("Expected 1–300,000 raw workbook records; split larger exports into shorter date ranges.");
  const header = rows[0].map(v => String(v ?? "").trim());
  const required = ["Time/Date", "Entry Type", "Units", "CT Alpha Reading", "LT Alpha Reading", "CT Beta Reading",
    "CT Alpha Std. Dev.", "LT Alpha Std. Dev.", "CT Beta Std. Dev."];
  for (const name of required) if (header.filter(h => h === name).length !== 1) throw new Error(`Missing or duplicate iCAM field: ${name}.`);
  const index = (name: string) => header.indexOf(name);
  const at = (r: unknown[], name: string) => r[index(name)];
  const numeric = (value: unknown, row: number): number | null => {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`Worksheet row ${row}: expected a finite numeric channel value.`);
    return value;
  };
  const samples: IcamSample[] = [], events: IcamWorkbook["events"] = [];
  const serials = new Set<string>(); let archiveIntervalSeconds: number | null = null, configurationRows = 0;
  const seen = new Set<string>(); let duplicateTimestamps = 0;
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i], sourceRow = i + 1, type = String(at(r, "Entry Type") ?? "").trim();
    if (!r.some(v => v !== null && v !== undefined && v !== "")) continue;
    // Parameter ID 120 identifies the instrument serial. Other "Serial Number"
    // rows describe calibration sources and must never become device identity.
    if (type === "Serial Number" && String(r[0]) === "120") {
      const serial = String(r[2] ?? "").trim();
      if (!/^\d{1,12}$/.test(serial)) throw new Error("Invalid instrument serial parameter.");
      serials.add(serial);
    }
    if (type === "Archive Interval s" && String(r[0]) === "157") archiveIntervalSeconds = numeric(r[2], sourceRow);
    if (type === "Measurement") {
      const time = parseIcamTime(at(r, "Time/Date"));
      if (at(r, "Units") !== "DACh") throw new Error(`Worksheet row ${sourceRow}: expected DACh; no unit conversion is assumed.`);
      if (seen.has(time.timestamp)) duplicateTimestamps++;
      seen.add(time.timestamp);
      const invalidFields: NonNullable<IcamSample["invalidFields"]> = [];
      const measurement = (field: typeof invalidFields[number], label: string) => {
        const value = at(r, label);
        if (reviewInvalidChannels && value !== null && value !== undefined && value !== "" &&
          (typeof value !== "number" || !Number.isFinite(value))) { invalidFields.push(field); return null; }
        return numeric(value, sourceRow);
      };
      samples.push({
        sourceRow, ...time,
        ctAlpha: measurement("ctAlpha", "CT Alpha Reading"), ltAlpha: measurement("ltAlpha", "LT Alpha Reading"),
        ctBeta: measurement("ctBeta", "CT Beta Reading"),
        ctAlphaStdDev: numeric(at(r, "CT Alpha Std. Dev."), sourceRow), ltAlphaStdDev: numeric(at(r, "LT Alpha Std. Dev."), sourceRow),
        ctBetaStdDev: numeric(at(r, "CT Beta Std. Dev."), sourceRow),
        ...(invalidFields.length ? { invalidFields } : {}),
      });
    } else {
      // Retain timestamped operational event names only. Never carry parameter
      // values, contact records, PINs, or other configuration payloads into reports.
      try {
        const time = parseIcamTime(at(r, "Time/Date"));
        events.push({ sourceRow, ...time, type: type.slice(0, 160) });
      } catch { configurationRows++; }
    }
  }
  if (!samples.length) throw new Error("No iCAM Measurement records found.");
  if (serials.size !== 1) throw new Error("Expected exactly one instrument serial at parameter ID 120.");
  samples.sort((a, b) => a.timestamp.localeCompare(b.timestamp) || a.sourceRow - b.sourceRow);
  return { sheet, serial: [...serials][0], archiveIntervalSeconds, samples, events, configurationRows,
    firstDate: samples[0].date, lastDate: samples[samples.length - 1].date, duplicateTimestamps };
}

export function assignIcamSamples(workbook: IcamWorkbook, assignment: IcamAssignment, { reviewMissingChannels = false } = {}): AirReading[] {
  if (!AIR_MONITORS.includes(assignment.monitorId)) throw new Error("Choose a sandbox monitor alias.");
  if (!assignment.location.trim() || assignment.location.trim().length > 120) throw new Error("Enter the actual location label (1–120 characters).");
  if (!assignment.locationAttested) throw new Error("Confirm the location applies throughout the selected dates; split the import at moves.");
  for (const d of [assignment.startDate, assignment.endDate])
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) !== d) throw new Error("Choose valid import dates.");
  if (assignment.startDate > assignment.endDate) throw new Error("Import dates are reversed.");
  if (!["ctAlpha", "ltAlpha"].includes(assignment.alphaField)) throw new Error("Select CT Alpha or LT Alpha explicitly.");
  if (workbook.duplicateTimestamps) throw new Error("Duplicate instrument wall-clock timestamps require reconciliation before averaging.");
  const selected = workbook.samples.filter(s => s.date >= assignment.startDate && s.date <= assignment.endDate);
  if (!selected.length) throw new Error("No measurements overlap the selected dates.");
  return selected.map(s => {
    if (!reviewMissingChannels && s[assignment.alphaField] === null && s.ctBeta === null) throw new Error(`Worksheet row ${s.sourceRow}: both selected channels are missing.`);
    const invalidChannels: NonNullable<AirReading["invalidChannels"]> = [];
    if (s.invalidFields?.includes(assignment.alphaField)) invalidChannels.push("alpha");
    if (s.invalidFields?.includes("ctBeta")) invalidChannels.push("beta");
    return {
      sourceRow: s.sourceRow, monitorId: assignment.monitorId, location: assignment.location.trim(),
      timestamp: s.timestamp, durationMinutes: 0, alpha: s[assignment.alphaField], beta: s.ctBeta,
      unit: "DAC-h", quality: "unreviewed", sampleDate: s.date,
      sourceSheet: workbook.sheet, instrumentSerial: workbook.serial,
      ...(invalidChannels.length ? { invalidChannels } : {}),
    };
  });
}
