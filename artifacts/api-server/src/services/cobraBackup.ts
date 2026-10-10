import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { CobraCompoundFile } from "./cobraCompoundFile.js";

const TABLE_LIMIT = 32 * 1024 * 1024;
const ROW_LIMIT = 10_000;
const retainedFields = new Set(["PROGRAM", "STATUSDATE", "SSD", "SFD", "CAWPID", "DESCRIP", "CA1", "CA2", "CA3", "WP", "PSD", "PFD", "ASD", "AFD", "BAC", "BCWS", "BCWP", "ACWP", "EAC", "PC_COMP"]);
class BinaryReader {
  offset = 0;
  constructor(readonly data: Buffer) {}
  take(size: number): Buffer {
    if (size < 0 || this.offset + size > this.data.length) throw new Error("Truncated Cobra binary value.");
    const result = this.data.subarray(this.offset, this.offset + size);
    this.offset += size;
    return result;
  }
  integer(): number { return this.take(4).readInt32LE(); }
  string(): string {
    let length = 0;
    for (let shift = 0; shift < 35; shift += 7) {
      const byte = this.take(1)[0];
      length += (byte & 127) * 2 ** shift;
      if (!(byte & 128)) {
        if (length > 1024 * 1024) throw new Error("Cobra string exceeds inspection limit.");
        return new TextDecoder("utf-8", { fatal: true }).decode(this.take(length));
      }
    }
    throw new Error("Invalid Cobra string length.");
  }
}
function schema(data: Buffer): Set<string> {
  const reader = new BinaryReader(data);
  const count = reader.integer();
  if (count < 1 || count > 512) throw new Error("Invalid Cobra schema field count.");
  const names = new Set<string>();
  for (let i = 0; i < count; i++) {
    const name = reader.string();
    if (names.has(name)) throw new Error("Duplicate Cobra schema field.");
    names.add(name);
    reader.string(); reader.string();
    reader.integer(); reader.integer(); reader.integer();
    reader.string(); // aliases/expressions are metadata, never evaluated
  }
  if (reader.offset !== data.length) throw new Error("Unconsumed Cobra schema bytes.");
  return names;
}
function table(data: Buffer, fields: Set<string>): Record<string, string>[] {
  if (data[0] !== 0x1f || data[1] !== 0x8b) throw new Error("Expected gzip Cobra table stream.");
  const reader = new BinaryReader(gunzipSync(data, { maxOutputLength: TABLE_LIMIT }));
  const count = reader.integer();
  if (count < 1 || count > 512) throw new Error("Invalid Cobra table column count.");
  const columns = Array.from({ length: count }, () => reader.string());
  if (new Set(columns).size !== count || columns.some((name) => !fields.has(name))) throw new Error("Duplicate or undescribed Cobra columns.");
  const rows: Record<string, string>[] = [];
  while (reader.offset < reader.data.length) {
    if (rows.length >= ROW_LIMIT) throw new Error("Cobra table exceeds the 10,000 row inspection limit.");
    const row: Record<string, string> = Object.create(null);
    for (const column of columns) {
      const value = reader.string();
      if (retainedFields.has(column)) row[column] = value;
    }
    rows.push(row);
  }
  return rows;
}
function date(value?: string): string | undefined {
  if (!value?.trim()) return undefined;
  const match = /^(\d{4})(\d{2})(\d{2})/.exec(value.trim());
  if (!match) throw new Error("Invalid Cobra date.");
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  const instant = new Date(`${iso}T00:00:00Z`);
  if (!Number.isFinite(instant.valueOf()) || instant.toISOString().slice(0, 10) !== iso) throw new Error("Invalid Cobra calendar date.");
  return iso;
}
function money(value?: string): string | undefined {
  if (!value?.trim()) return undefined;
  const number = value.trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(number) || !Number.isFinite(Number(number))) throw new Error("Invalid Cobra monetary value.");
  return number; // retain exact decimal source text; never coerce the retained evidence
}
const span = (start?: string, finish?: string): number | undefined => {
  if (!start || !finish) return undefined;
  const days = (Date.parse(finish) - Date.parse(start)) / 86_400_000;
  if (days < 0) throw new Error("Cobra finish precedes start.");
  return days;
};
export function isCobraFilename(name: string): boolean { return /\.(bkcp|bak)$/i.test(name); }

export function parseCobraBackup(bytes: Buffer) {
  const compound = new CobraCompoundFile(bytes);
  const accounts = [...compound.streams.keys()].filter((name) => /^PROGRAM_[^/]+\/CAWP$/.test(name));
  if (accounts.length !== 1) throw new Error("Upload a Cobra backup containing exactly one project with a CAWP table.");
  const prefix = accounts[0].slice(0, -4);
  const programRows = table(compound.read(`${prefix}PROGRAM`), schema(compound.read("Schema/PROGRAM")));
  const records = table(compound.read(accounts[0]), schema(compound.read("Schema/CAWP")));
  if (programRows.length !== 1 || !programRows[0].PROGRAM?.trim()) throw new Error("Missing or ambiguous Cobra project metadata.");
  const program = programRows[0];
  if (records.some((row) => !Object.hasOwn(row, "WP"))) throw new Error("Cobra CAWP table is missing its parent/work-package discriminator.");
  const controls = records.filter((row) => !row.WP?.trim());
  const workPackages = records.length - controls.length;
  if (!controls.length) throw new Error("Cobra backup has no parent control accounts; export a supported single-project backup.");
  const ids = new Set<string>();
  const activities = controls.map((row) => {
    const activityId = row.CAWPID?.trim();
    if (!activityId || ids.has(activityId)) throw new Error("Missing or duplicate Cobra control-account ID.");
    ids.add(activityId);
    const plannedStart = date(row.PSD), plannedFinish = date(row.PFD);
    const actualStart = date(row.ASD), actualFinish = date(row.AFD);
    const sourceMoney = { BAC: money(row.BAC), BCWS: money(row.BCWS), BCWP: money(row.BCWP), ACWP: money(row.ACWP), EAC: money(row.EAC) };
    if (sourceMoney.BAC === undefined || sourceMoney.ACWP === undefined) throw new Error("Cobra control account is missing BAC or ACWP.");
    const completion = row.PC_COMP?.trim() ? Number(row.PC_COMP) : undefined;
    if (completion !== undefined && (!Number.isFinite(completion) || completion < 0 || completion > 100)) throw new Error("Invalid Cobra percent complete.");
    return {
      activityId, activityName: row.DESCRIP?.trim() || activityId,
      wbsCode: row.CA1?.trim() || undefined, subproject: row.CA2?.trim() || undefined,
      plannedStart, plannedFinish, actualStart, actualFinish,
      originalDuration: span(plannedStart, plannedFinish), percentComplete: completion,
      budgetedCost: Number(sourceMoney.BAC), earnedValue: sourceMoney.BCWP === undefined ? undefined : Number(sourceMoney.BCWP),
      actualCost: Number(sourceMoney.ACWP), predecessors: [] as string[], successors: [] as string[], isCritical: false,
      sourceMoney,
    };
  });
  const warnings = [
    `Cobra cost/EVM snapshot: ${controls.length} parent control accounts; ${workPackages} work packages excluded from activity totals to prevent double counting.`,
    "No CPM dependencies, float, critical path, working calendar or PERT estimates are inferred from this backup. Date spans are calendar days only.",
    "Source monetary units are not proof of a currency code. The activity register uses its existing numeric fields; retain the original backup for decimal-exact reconciliation.",
    "Historical source data is not an approved forward schedule. Review the imported scope and provide schedule basis before simulation or operational use.",
    `Cobra source SHA-256: ${createHash("sha256").update(bytes).digest("hex")}`,
  ];
  const plannedStart = date(program.SSD), plannedFinish = date(program.SFD);
  const programMoney = { BAC: money(program.BAC), BCWS: money(program.BCWS), BCWP: money(program.BCWP), ACWP: money(program.ACWP), EAC: money(program.EAC) };
  const value = (name: keyof typeof programMoney): number | null => programMoney[name] === undefined ? null : Number(programMoney[name]);
  const ratio = (numerator: number | null, denominator: number | null) => numerator !== null && denominator !== null && denominator > 0 ? numerator / denominator : null;
  return {
    projectName: program.PROGRAM.trim(), activities, warnings,
    source: {
      format: "cobra_backup", sha256: createHash("sha256").update(bytes).digest("hex"),
      statusDate: date(program.STATUSDATE), controlAccounts: controls.length, workPackages,
      monetaryValues: programMoney, controlAccountMonetaryValues: activities.map((a) => ({ id: a.activityId, ...a.sourceMoney })),
    },
    pattern: {
      project_name: program.PROGRAM.trim(), total_activities: activities.length,
      total_planned_duration_days: span(plannedStart, plannedFinish) ?? 0, total_actual_duration_days: null,
      total_planned_cost: value("BAC") ?? activities.reduce((sum, a) => sum + a.budgetedCost, 0),
      total_actual_cost: value("ACWP"),
      avg_duration_variance_pct: null, avg_cost_variance_pct: null,
      spi: ratio(value("BCWP"), value("BCWS")), cpi: ratio(value("BCWP"), value("ACWP")),
      activities: activities.map((a) => ({
        id: a.activityId, name: a.activityName, wbs: a.wbsCode ?? null,
        planned_duration_days: a.originalDuration ?? 0, actual_duration_days: span(a.actualStart, a.actualFinish) ?? null,
        planned_start: a.plannedStart ?? null, planned_finish: a.plannedFinish ?? null,
        actual_start: a.actualStart ?? null, actual_finish: a.actualFinish ?? null,
        planned_cost: a.budgetedCost, actual_cost: a.actualCost,
        complete_pct: a.percentComplete ?? 0, float_days: null,
      })),
      source_warnings: warnings,
      source_format: "cobra_backup",
      source_sha256: createHash("sha256").update(bytes).digest("hex"),
      source_monetary_values: programMoney,
      source_control_accounts: activities.map((a) => ({ id: a.activityId, ...a.sourceMoney })),
    },
  };
}
