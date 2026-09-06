import crypto from "node:crypto";

export const CMMC_L2_REV2_SOURCES = [
  { key: "nist-sp-800-171r2", uri: "https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-171r2.pdf", contentType: "application/pdf", maxBytes: 8 * 1024 * 1024, pdf: true },
  { key: "nist-sp-800-171r2-security-reqs", uri: "https://csrc.nist.gov/files/pubs/sp/800/171/r2/upd1/final/docs/sp800-171r2-security-reqs.csv", contentType: "text/csv", maxBytes: 2 * 1024 * 1024, pdf: false },
] as const;
/** Publisher-blocked assessment-method locator only. It is never fetched,
 * retained, served, counted as catalog authority, or represented as evidence. */
export const CMMC_L2_ASSESSMENT_GUIDE_LOCATOR = {
  uri: "https://dodcio.defense.gov/Portals/0/Documents/CMMC/AssessmentGuideL2v2.pdf",
  version: "CMMC Assessment Guide Level 2 v2.0",
  custodyStatus: "publisher_unavailable" as const,
};
export const CMMC_L2_REV2_CSV_HEADER = "Family,Basic/Derived Security Requirement,Identifier,Sort-As, Security Requirement,Discussion";
/** Canonical IDs projected from the existing 110-control CMMC L2 catalog.
 * This is identity-only: it intentionally does not reuse any status, mechanism,
 * implementation, or assessment assertion from that catalog. */
export const CMMC_L2_REV2_CANONICAL_IDENTIFIERS: ReadonlySet<string> = new Set([
  "3.1.1","3.1.2","3.1.3","3.1.4","3.1.5","3.1.6","3.1.7","3.1.8","3.1.9","3.1.10","3.1.11","3.1.12","3.1.13","3.1.14","3.1.15","3.1.16","3.1.17","3.1.18","3.1.19","3.1.20","3.1.21","3.1.22",
  "3.2.1","3.2.2","3.2.3",
  "3.3.1","3.3.2","3.3.3","3.3.4","3.3.5","3.3.6","3.3.7","3.3.8","3.3.9",
  "3.4.1","3.4.2","3.4.3","3.4.4","3.4.5","3.4.6","3.4.7","3.4.8","3.4.9",
  "3.5.1","3.5.2","3.5.3","3.5.4","3.5.5","3.5.6","3.5.7","3.5.8","3.5.9","3.5.10","3.5.11",
  "3.6.1","3.6.2","3.6.3",
  "3.7.1","3.7.2","3.7.3","3.7.4","3.7.5","3.7.6",
  "3.8.1","3.8.2","3.8.3","3.8.4","3.8.5","3.8.6","3.8.7","3.8.8","3.8.9",
  "3.9.1","3.9.2",
  "3.10.1","3.10.2","3.10.3","3.10.4","3.10.5","3.10.6",
  "3.11.1","3.11.2","3.11.3",
  "3.12.1","3.12.2","3.12.3","3.12.4",
  "3.13.1","3.13.2","3.13.3","3.13.4","3.13.5","3.13.6","3.13.7","3.13.8","3.13.9","3.13.10","3.13.11","3.13.12","3.13.13","3.13.14","3.13.15","3.13.16",
  "3.14.1","3.14.2","3.14.3","3.14.4","3.14.5","3.14.6","3.14.7",
]);

const allowed: Set<string> = new Set<string>(CMMC_L2_REV2_SOURCES.map(s => s.uri));
export type CustodySource = typeof CMMC_L2_REV2_SOURCES[number];
export type FetchedCustodySource = CustodySource & { bytes: Buffer; sha256: string };

export function assertAllowedCmmcSourceUrl(raw: string): URL {
  const url = new URL(raw);
  if (url.protocol !== "https:" || !allowed.has(url.toString())) throw new Error("cmmc_source_url_not_allowlisted");
  return url;
}

export async function fetchCmmcL2Source(source: CustodySource, fetcher: typeof fetch = fetch): Promise<FetchedCustodySource> {
  const url = assertAllowedCmmcSourceUrl(source.uri);
  {
    // The two retained NIST URLs are fixed final publication URLs. Reject redirects rather
    // than permitting an allowlisted host to redirect us to an arbitrary path.
    const response = await fetcher(url, { redirect: "error", signal: AbortSignal.timeout(30_000), headers: { accept: source.contentType } });
    if (response.status !== 200) throw new Error(`cmmc_source_http_${response.status}`);
    const responseType = (response.headers.get("content-type") ?? "").toLowerCase().split(";")[0].trim();
    const csvContentType = responseType === "text/csv" || responseType === "text/plain" || responseType === "application/octet-stream";
    if (responseType === "text/html" || (source.pdf ? responseType !== "application/pdf" : !csvContentType)) throw new Error("cmmc_source_invalid_content_type");
    const declared = Number(response.headers.get("content-length") ?? 0);
    if (declared > source.maxBytes) throw new Error("cmmc_source_oversize");
    const reader = response.body?.getReader();
    if (!reader) throw new Error("cmmc_source_empty_body");
    const chunks: Uint8Array[] = []; let size = 0;
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > source.maxBytes) { await reader.cancel(); throw new Error("cmmc_source_oversize"); }
      chunks.push(part.value);
    }
    const bytes = Buffer.concat(chunks.map(chunk => Buffer.from(chunk)));
    if (!bytes.length || bytes.length > source.maxBytes || bytes.subarray(0, 512).toString("utf8").toLowerCase().includes("<html")) throw new Error("cmmc_source_invalid_body");
    if (source.pdf && !bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw new Error("cmmc_source_pdf_magic_invalid");
    if (!source.pdf) {
      if (bytes.includes(0) || bytes.subarray(0, 8).equals(Buffer.from("\x89PNG\r\n\x1a\n")) || bytes.subarray(0, 4).equals(Buffer.from("PK\x03\x04"))) throw new Error("cmmc_source_csv_binary_invalid");
      let text: string;
      try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { throw new Error("cmmc_source_csv_utf8_invalid"); }
      text = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
      if (text.split("\n", 1)[0] !== CMMC_L2_REV2_CSV_HEADER) throw new Error("cmmc_source_csv_magic_invalid");
    }
    return { ...source, bytes, sha256: crypto.createHash("sha256").update(bytes).digest("hex") };
  }
}

function csvRows(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let value = ""; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { value += '"'; i++; } else if (c === '"') quoted = false; else value += c; }
    else if (c === '"') quoted = true;
    else if (c === ",") { row.push(value); value = ""; }
    else if (c === "\n") { row.push(value.replace(/\r$/, "")); rows.push(row); row = []; value = ""; }
    else value += c;
  }
  if (quoted) throw new Error("cmmc_csv_unterminated_quote");
  if (value || row.length) { row.push(value); rows.push(row); }
  return rows;
}

export type CmmcRequirement = { controlKey: string; title: string; requirementText: string; sourceLocator: string; sourceExcerpt: string };
export function parseOfficialCmmcRev2Csv(bytes: Buffer): CmmcRequirement[] {
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { throw new Error("cmmc_source_csv_utf8_invalid"); }
  const rows = csvRows(text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n"));
  const header = rows.shift() ?? [];
  if (header.join(",") !== CMMC_L2_REV2_CSV_HEADER) throw new Error("cmmc_csv_header_invalid");
  const index = (name: string) => header.indexOf(name);
  const id = index("Identifier"), requirement = index(" Security Requirement"), family = index("Family"), discussion = index("Discussion");
  if ([id, requirement, family, discussion].some(i => i < 0)) throw new Error("cmmc_csv_header_invalid");
  const requirements = rows.filter(r => r.length > id && r[id].trim()).map(r => ({
    controlKey: r[id].trim(), title: r[family].trim(), requirementText: r[requirement].trim(),
    sourceLocator: `NIST SP 800-171 Rev. 2 §${r[id].trim()}`, sourceExcerpt: r[discussion].trim(),
  }));
  const identifiers = new Set(requirements.map(r => r.controlKey));
  if (requirements.length !== 110 || identifiers.size !== CMMC_L2_REV2_CANONICAL_IDENTIFIERS.size ||
    requirements.some(r => !CMMC_L2_REV2_CANONICAL_IDENTIFIERS.has(r.controlKey) || !r.requirementText || !r.title) ||
    [...CMMC_L2_REV2_CANONICAL_IDENTIFIERS].some(identifier => !identifiers.has(identifier))) {
    throw new Error("cmmc_csv_requires_exactly_110_unique_rev2_identifiers");
  }
  return requirements;
}

export function hasRecentCmmcReverification(lastReverifiedAt: Date | null | undefined, now = Date.now(), maxAgeMs = 30 * 24 * 60 * 60 * 1000): boolean {
  return !!lastReverifiedAt && lastReverifiedAt.getTime() <= now && now - lastReverifiedAt.getTime() <= maxAgeMs;
}