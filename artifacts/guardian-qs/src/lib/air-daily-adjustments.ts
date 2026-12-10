import type { AirSummary } from "./air-monitoring";

export type AirDailyAdjustment = {
  date: string; location: string; channel: "alpha" | "beta";
  previousValue: number | null; value: number | null;
  reason: string; recordedAt: string; sourceSha256: string;
};
export function parseDailyNumber(text: string): number {
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text.trim()))
    throw Error("Enter a decimal or scientific-notation number. Blank is not zero.");
  const value = Number(text);
  if (!Number.isFinite(value)) throw Error("The daily value must be finite.");
  return value;
}
/** Replay corrections without mutating source readings or calculated daily rows. */
export function applyAirAdjustments<T extends Pick<AirSummary, "date" | "location" | "alpha" | "beta" | "flags">>(
  calculated: T[], adjustments: AirDailyAdjustment[], sourceSha256: string,
): T[] {
  if (adjustments.length > 1000) throw Error("Maximum 1,000 corrections per draft; start a new reporting revision.");
  const rows = calculated.map(row => ({ ...row, flags: [...row.flags] }));
  for (const edit of adjustments) {
    const row = rows.find(r => r.date === edit.date && r.location === edit.location);
    if (!row || edit.sourceSha256 !== sourceSha256 || !["alpha", "beta"].includes(edit.channel) ||
        row[edit.channel] !== edit.previousValue ||
        (edit.value !== null && (typeof edit.value !== "number" || !Number.isFinite(edit.value))) ||
        typeof edit.reason !== "string" || edit.reason.trim().length < 3 || edit.reason.length > 500 ||
        typeof edit.recordedAt !== "string" || !Number.isFinite(Date.parse(edit.recordedAt)))
      throw Error("Daily correction does not match this source and calculated revision.");
    row[edit.channel] = edit.value;
    row.flags = [...new Set([...row.flags, `Operator-adjusted ${edit.channel}; original calculation retained`])];
  }
  return rows;
}

export type AirMonitorGroups = { six: string[]; seven: string[] };
export function validateAirGroups(groups: AirMonitorGroups, monitors: string[]) {
  if (!groups || !Array.isArray(groups.six) || !Array.isArray(groups.seven) ||
      groups.six.length !== 6 || groups.seven.length !== 7 ||
      new Set([...groups.six, ...groups.seven]).size !== 13 ||
      [...groups.six, ...groups.seven].some(id => !monitors.includes(id)))
    throw Error("Assign exactly six and seven distinct monitor aliases, covering all 13 monitors.");
}
