/** In-memory CSV intake only. No uploaded files, outreach or record updates. */
export type ImportContact = {
  firstName: string; lastName: string; email: string | null; phone: string | null;
  company: string | null; title: string | null; stage: string; tags: string[]; notes: string | null;
};
export type ImportRow = {
  row: number; name: string; company: string; email: string;
  status: "ready" | "duplicate" | "invalid" | "imported"; reason?: string; contactId?: number;
};
export class ContactImportError extends Error {}
export const MAX_IMPORT_BYTES = 1024 * 1024;

/** RFC-style quoted commas/newlines, escaped quotes and UTF-8 BOM. Reject malformed input. */
export function csvRows(text: string): string[][] {
  if (Buffer.byteLength(text, "utf8") > MAX_IMPORT_BYTES) throw new ContactImportError("CSV exceeds 1 MiB.");
  if (text.includes("\0")) throw new ContactImportError("CSV contains a NUL character.");
  text = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [], value = "", quoted = false, closed = false;
  const cell = () => { row.push(value); value = ""; closed = false; };
  const line = () => {
    cell();
    if (row.some(v => v.trim())) rows.push(row);
    row = [];
    if (rows.length > 501) throw new ContactImportError("Import at most 500 contacts at a time.");
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { value += '"'; i++; }
        else { quoted = false; closed = true; }
      } else value += c;
    } else if (c === ",") cell();
    else if (c === "\r" || c === "\n") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      line();
    } else if (c === '"' && value === "" && !closed) quoted = true;
    else {
      if (closed || c === '"') throw new ContactImportError("Malformed CSV quoting.");
      value += c;
    }
  }
  if (quoted) throw new ContactImportError("CSV has an unclosed quoted field.");
  if (value || row.length || closed) line();
  return rows;
}

const normalize = (v: string) => v.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
const headerKey = (v: string) => normalize(v).replace(/[\s_-]/g, "");
const stages = new Set(["prospect", "qualified", "proposal", "negotiation", "closed_won", "closed_lost"]);
type Existing = { id: number; firstName: string; lastName: string; company: string | null; email: string | null };
const nameKey = (c: Pick<ImportContact, "firstName" | "lastName" | "company">) =>
  `${normalize(c.firstName + " " + c.lastName)}\0${normalize(c.company ?? "")}`;

export function parseContactCsv(csv: string): Array<{ contact?: ImportContact; report: ImportRow }> {
  const [headers, ...records] = csvRows(csv);
  if (!headers || !records.length) throw new ContactImportError("CSV needs a header and at least one contact.");
  const keys = headers.map(headerKey);
  if (keys.some(k => !k) || new Set(keys).size !== keys.length)
    throw new ContactImportError("CSV headers must be nonempty and unique.");
  if (!(keys.includes("name") || (keys.includes("firstname") && keys.includes("lastname"))))
    throw new ContactImportError("Include Name, or both firstName and lastName columns.");
  const known = new Set(["firstname", "lastname", "name", "email", "phone", "company", "title", "stage", "tags", "notes"]);
  return records.map((cells, index) => {
    const data = Object.fromEntries(keys.map((k, i) => [k, cells[i] ?? ""]));
    const full = (data.name ?? "").trim().split(/\s+/);
    const firstName = (data.firstname ?? full.shift() ?? "").trim();
    const lastName = (data.lastname ?? full.join(" ")).trim();
    const report: ImportRow = { row: index + 2, name: `${firstName} ${lastName}`.trim(),
      company: (data.company ?? "").trim(), email: (data.email ?? "").trim(), status: "ready" };
    const invalid = (reason: string) => ({ report: { ...report, status: "invalid" as const, reason } });
    if (cells.length !== headers.length) return invalid("Column count does not match the header.");
    if (!firstName || !lastName) return invalid("First and last name are required; review single-word names manually.");
    if (report.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(report.email)) return invalid("Email format is invalid.");
    if (Object.values(data).some(v => v.length > 100_000) ||
      [firstName, lastName, report.company, report.email, data.phone ?? "", data.title ?? ""].some(v => v.length > 1000))
      return invalid("A field exceeds the supported length.");
    let tags: string[] = [];
    if (data.tags?.trim()) {
      try {
        const parsed: unknown = JSON.parse(data.tags);
        if (!Array.isArray(parsed) || parsed.length > 50 ||
            parsed.some(t => typeof t !== "string" || !t.trim() || t.length > 200))
          return invalid("Tags must be a JSON array of up to 50 nonempty strings.");
        tags = parsed as string[];
      } catch { return invalid("Tags must be a JSON array of strings."); }
    }
    if (data.priority?.trim()) tags.push(`Priority: ${data.priority.trim()}`);
    if (data.verification?.trim().toUpperCase() === "REVIEW NOTES") tags.push("Needs review");
    if (data.status?.trim()) tags.push(data.status.trim());
    const extra = headers.flatMap((h, i) => !known.has(keys[i]) && cells[i] ? [`${h}: ${cells[i]}`] : []);
    if (data.name) extra.unshift(`Original name: ${data.name}`);
    const notes = [data.notes ?? "", ...extra].filter(Boolean).join("\n");
    if (notes.length > 100_000) return invalid("Combined notes exceed 100,000 characters.");
    const stage = data.stage?.trim() || "prospect";
    if (!stages.has(stage)) return invalid("Stage is not supported.");
    return { report, contact: { firstName, lastName, email: report.email || null,
      phone: data.phone?.trim() || null, company: report.company || null,
      title: data.title?.trim() || null, stage, tags: [...new Set(tags)], notes: notes || null } };
  });
}

export function planContactImport(parsed: ReturnType<typeof parseContactCsv>, existing: Existing[]) {
  const names = new Map(existing.map(c => [nameKey(c), c.id]));
  const emails = new Map(existing.filter(c => c.email).map(c => [normalize(c.email!), c.id]));
  return parsed.map(item => {
    if (!item.contact) return item;
    const c = item.contact, key = nameKey(c), email = c.email ? normalize(c.email) : "";
    const id = names.get(key);
    if (id !== undefined) return { ...item, report: { ...item.report, status: "duplicate" as const,
      ...(id > 0 ? { contactId: id } : {}), reason: "Same person and company already present; existing record unchanged." } };
    // Email reuse under a different identity needs human review, not an automatic merge.
    if (email && emails.has(email)) return { ...item, report: { ...item.report, status: "invalid" as const,
      reason: "Email is already associated with another name or company; review manually." } };
    names.set(key, 0);
    if (email) emails.set(email, 0);
    return item;
  });
}

export function summarizeImport(rows: ImportRow[]) {
  return { total: rows.length, ready: rows.filter(r => r.status === "ready").length,
    duplicates: rows.filter(r => r.status === "duplicate").length,
    invalid: rows.filter(r => r.status === "invalid").length,
    imported: rows.filter(r => r.status === "imported").length };
}
