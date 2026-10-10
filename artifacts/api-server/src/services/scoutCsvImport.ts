import { z } from "zod";

export const SCOUT_CSV_BYTES = 1024 * 1024;
export const SCOUT_CSV_ROWS = 200;
const columns = ["name", "roleTitle", "brief", "requirements", "vertical", "status"] as const;
const schema = z.object({
  name: z.string().trim().min(1).max(120),
  roleTitle: z.string().trim().min(1).max(160),
  brief: z.string().trim().min(10).max(8000),
  requirements: z.string().trim().max(8000),
  vertical: z.string().trim().regex(/^[a-z0-9-]{1,32}$/),
  status: z.enum(["active", "paused", "archived"]),
});
export type ScoutCsvRow = z.infer<typeof schema> & { row: number; duplicate: boolean; errors: string[] };

/** Strict RFC-style CSV, including escaped quotes and CRLF/multiline fields. */
export function parseScoutCsv(csv: string): ScoutCsvRow[] {
  if (Buffer.byteLength(csv, "utf8") > SCOUT_CSV_BYTES) throw new Error("CSV must be at most 1 MiB.");
  if (csv.includes("\0")) throw new Error("CSV cannot contain NUL bytes.");
  const text = csv.replace(/^\uFEFF/, "");
  const records: Array<{ line: number; values: string[] }> = [];
  let values: string[] = [], field = "", quoted = false, closed = false, line = 1, start = 1;
  const endField = () => { values.push(field); field = ""; closed = false; };
  const endRecord = () => {
    endField();
    if (values.some((value) => value.trim())) records.push({ line: start, values });
    values = [];
    if (records.length > SCOUT_CSV_ROWS + 1) throw new Error("CSV may contain at most 200 Scout rows.");
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else {
        field += char;
        if (char === "\n" || (char === "\r" && text[i + 1] !== "\n")) line++;
      }
    } else if (char === ",") endField();
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      endRecord(); line++; start = line;
    } else if (char === '"') {
      if (field || closed) throw new Error(`Malformed quote on CSV line ${line}.`);
      quoted = true;
    } else {
      if (closed) throw new Error(`Unexpected text after a quoted field on line ${line}.`);
      field += char;
    }
  }
  if (quoted) throw new Error("CSV contains an unterminated quoted field.");
  endRecord();
  if (records.length < 2) throw new Error("CSV needs a header and at least one Scout.");
  const headers = records[0].values.map((header) => header.trim());
  if (new Set(headers).size !== headers.length) throw new Error("CSV has duplicate column headers.");
  for (const required of ["name", "roleTitle", "brief"]) {
    if (!headers.includes(required)) throw new Error(`Missing required CSV column: ${required}.`);
  }
  const unknown = headers.filter((header) => !columns.includes(header as typeof columns[number]));
  if (unknown.length) throw new Error(`Unknown CSV columns: ${unknown.join(", ")}. Use the template headers.`);
  return records.slice(1).map((record) => {
    const input = Object.fromEntries(headers.map((header, index) => [header, (record.values[index] ?? "").trim()]));
    const data = {
      name: input.name ?? "", roleTitle: input.roleTitle ?? "", brief: input.brief ?? "",
      requirements: input.requirements ?? "", vertical: (input.vertical || "nuclear").toLowerCase(),
      status: input.status || "paused",
    };
    const parsed = schema.safeParse(data);
    const errors = parsed.success ? [] : parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
    if (record.values.length !== headers.length) errors.push(`Expected ${headers.length} columns; got ${record.values.length}.`);
    return { ...data, status: parsed.success ? parsed.data.status : "paused", row: record.line, duplicate: false, errors };
  });
}

export function scoutCsvIdentity(row: { name: string; roleTitle: string }): string {
  return JSON.stringify([row.name.trim().toLowerCase(), row.roleTitle.trim().toLowerCase()]);
}

export function markScoutDuplicates(rows: ScoutCsvRow[], existing: Array<{ name: string; roleTitle: string }>) {
  const seen = new Set(existing.map(scoutCsvIdentity));
  return rows.map((row) => {
    const key = scoutCsvIdentity(row);
    const duplicate = row.errors.length === 0 && seen.has(key);
    if (!row.errors.length) seen.add(key);
    return { ...row, duplicate };
  });
}
