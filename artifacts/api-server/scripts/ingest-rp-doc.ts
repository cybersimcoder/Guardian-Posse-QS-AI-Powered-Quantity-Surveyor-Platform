// ─── Radiation Protection knowledge corpus — ingestion script ───────────────
//
// Run once per source document. Idempotent: re-running with the same slug
// upserts sections + glossary entries against the existing doc row.
//
// Usage (from project root):
//   pnpm --filter @workspace/api-server exec tsx scripts/ingest-rp-doc.ts \
//     --pdf attached_assets/P121_1779901788889.pdf \
//     --slug lanl-p121-rev7 \
//     --title "Radiation Protection (P121)" \
//     --doc-number P121 \
//     --revision 7 \
//     --effective-date 2022-07-20 \
//     --source-org LANL \
//     --source-url "https://www.lanl.gov/about/_assets/docs/P121.pdf"
//
// Parser strategy (best-effort, defensive):
//   1. pdf-parse → full text
//   2. Strip TOC pages (dotted-leader lines followed by a page number)
//   3. Split into sections by detecting the document's hierarchy markers:
//        - "Chapter N. Title"
//        - "Part N Title"
//        - "NNN Title"          (3-digit subsection IDs used in P121)
//        - "N.N Title"          (decimal IDs used in the main procedure body)
//      Each section gets a stable composite id like "ch4-part2-421" or "9.1"
//      and a heading_path breadcrumb for the UI.
//   4. Locate the "Definitions" and "Acronyms" blocks (P121 §9.1 / §9.2)
//      and extract entries. For acronyms: "ACRO  Expansion" lines. For
//      definitions: bold-term-then-paragraph heuristic — terms tend to be
//      a short capitalized phrase ending in a period or em-dash, followed
//      by a longer descriptive paragraph.
//   5. Upsert everything in a single transaction.
//
// All heuristics are fail-soft: anything we can't classify still lands in
// the full_text safety net on rp_docs, so the /rp/search endpoint can find
// it even if the section split missed it.

import * as path from "node:path";
import * as fs from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

// Anchor the corpus archive to the script's own directory rather than
// process.cwd(). `pnpm --filter exec` changes cwd into the package root,
// which would have caused path.resolve("artifacts/api-server/...") to
// produce the embarrassing nested artifacts/api-server/artifacts/api-server/…
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const CORPUS_DIR = path.resolve(SCRIPT_DIR, "..", "data", "rp-corpus", "sources");
import { db } from "@workspace/db";
import { rpDocsTable, rpSectionsTable, rpGlossaryTable } from "@workspace/db/schema";
import { eq, sql } from "drizzle-orm";

const _require = createRequire(import.meta.url);
// pdf-parse v2 exposes a `PDFParse` class instead of the legacy v1 default
// function. Adapter shim so this script keeps the same `pdfParse(buf) -> { text, numpages }`
// surface regardless of which version is installed.
const _pdfMod: any = _require("pdf-parse");
async function pdfParse(buf: Buffer): Promise<{ text: string; numpages: number }> {
  if (typeof _pdfMod === "function") {
    // v1 legacy default export
    return _pdfMod(buf);
  }
  if (typeof _pdfMod?.default === "function") {
    return _pdfMod.default(buf);
  }
  const PDFParseClass = _pdfMod?.PDFParse;
  if (typeof PDFParseClass !== "function") {
    throw new Error("pdf-parse did not export PDFParse class or default function");
  }
  const p = new PDFParseClass({ data: buf });
  const textResult: any = await p.getText();
  // v2 getText() returns { text, pages: [...] } (text fields collected).
  // Fallback: concatenate pages if `.text` isn't a single string.
  const text: string = typeof textResult?.text === "string"
    ? textResult.text
    : Array.isArray(textResult?.pages)
      ? textResult.pages.map((pg: any) => pg?.text ?? "").join("\n")
      : "";
  let numpages = 0;
  try {
    const info: any = await p.getInfo();
    numpages = Number(info?.numPages ?? info?.numpages ?? info?.pageCount ?? 0) || 0;
  } catch { /* getInfo optional */ }
  if (!numpages && Array.isArray(textResult?.pages)) numpages = textResult.pages.length;
  try { await p.destroy(); } catch { /* best-effort cleanup */ }
  return { text, numpages };
}

// ── CLI arg parsing ─────────────────────────────────────────────────────────
function getArg(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : undefined;
}

const argPdf            = getArg("--pdf");
const argSlug           = getArg("--slug");
const argTitle          = getArg("--title");
const argDocNumber      = getArg("--doc-number");
const argRevision       = getArg("--revision");
const argEffectiveDate  = getArg("--effective-date");
const argSourceOrg      = getArg("--source-org");
const argSourceUrl      = getArg("--source-url");

if (!argPdf || !argSlug || !argTitle) {
  console.error("Usage: tsx scripts/ingest-rp-doc.ts --pdf <path> --slug <slug> --title <title> [--doc-number N] [--revision R] [--effective-date YYYY-MM-DD] [--source-org ORG] [--source-url URL]");
  process.exit(1);
}

// ── Parse PDF ───────────────────────────────────────────────────────────────
async function loadText(pdfPath: string): Promise<{ text: string; numpages: number }> {
  const abs = path.resolve(pdfPath);
  const buf = await fs.readFile(abs);
  const parsed = await pdfParse(buf);
  return { text: parsed.text, numpages: parsed.numpages };
}

// Drop TOC lines: page-numbered entries with dotted leaders or trailing
// page numbers (the "Purpose ...... 1" pattern). Also collapse repeated
// blank lines so section splitters don't trip on whitespace runs.
function stripBoilerplate(raw: string): string {
  const lines = raw.split(/\r?\n/);
  const out: string[] = [];
  for (const line of lines) {
    const t = line.trim();
    if (!t) { out.push(""); continue; }
    // Running header on every page: "LANL  P121, Rev. 7  i" — drop.
    if (/^LANL$/.test(t) || /^P\d+,?\s*Rev\.?\s*\d/i.test(t)) continue;
    // "Effective Date: 07/20/22" / "Radiation Protection ... Rev. 7" footers.
    if (/^Effective Date:/i.test(t)) continue;
    // TOC dotted-leader lines: "  Purpose ........................ 1"
    if (/\.{4,}\s*\d+\s*$/.test(t)) continue;
    // TOC entries where pdf-parse swallowed the leader dots: a heading
    // followed by trailing whitespace + a 1-3 digit page number on the
    // same line. Anchored on a leading section id so we don't strip real
    // body text that happens to end in a number.
    if (/^(?:Chapter\s+\d+\.|Part\s+\d+|\d{1,2}\.\d{1,2}|\d{3})\s.+\s+\d{1,3}$/.test(t)) continue;
    out.push(line);
  }
  // Collapse 3+ blank lines to 2.
  return out.join("\n").replace(/\n{3,}/g, "\n\n");
}

// ── Section splitter ────────────────────────────────────────────────────────
// Walks the cleaned text line by line, maintaining a stack of headings
// (Attachment / Chapter / Part). Whenever a recognized section heading is
// hit, the previous section's body is flushed.
interface RawSection {
  sectionId: string;
  title: string;
  headingPath: string[];
  body: string;
  orderIdx: number;
}

function splitSections(cleanText: string): RawSection[] {
  const lines = cleanText.split(/\r?\n/);
  const sections: RawSection[] = [];

  let order = 0;
  let attachment: string | null = null;
  let chapter:    string | null = null;
  let part:       string | null = null;
  let current:    RawSection | null = null;

  const flush = () => {
    if (current && current.body.trim()) {
      current.body = current.body.trim();
      sections.push(current);
    }
    current = null;
  };

  const open = (sectionId: string, title: string) => {
    flush();
    const path = [attachment, chapter, part].filter(Boolean) as string[];
    current = {
      sectionId,
      title,
      headingPath: [...path, `${sectionId} ${title}`.trim()],
      body: "",
      orderIdx: order++,
    };
  };

  // Patterns ordered most-specific first.
  const reAttachment   = /^Attachment\s+([A-Z])\.\s+(.+)$/;
  const reChapter      = /^Chapter\s+(\d+)\.\s+(.+)$/;
  const rePart         = /^Part\s+(\d+)\s+(.+)$/;
  const reSubsection   = /^(\d{3})\s+(.+)$/;                   // P121 attachment: 111, 421, …
  const reDecimal      = /^(\d{1,2}\.\d{1,2}(?:\.\d{1,2})?)\s+(.+)$/; // 4.2.1 …
  const reTopLevel     = /^(\d{1,2}\.0)\s+(.+)$/;              // 1.0 Purpose, 2.0 Authority, …

  for (const raw of lines) {
    const line = raw.trimEnd();
    const t = line.trim();
    if (!t) { if (current) current.body += "\n"; continue; }

    let m: RegExpMatchArray | null;
    if ((m = t.match(reAttachment))) {
      flush();
      attachment = `Attachment ${m[1]}. ${m[2]}`;
      chapter = null; part = null;
      open(`att-${m[1].toLowerCase()}`, m[2]);
      continue;
    }
    if ((m = t.match(reChapter))) {
      flush();
      chapter = `Chapter ${m[1]}. ${m[2]}`;
      part = null;
      open(`ch${m[1]}`, m[2]);
      continue;
    }
    if ((m = t.match(rePart))) {
      flush();
      part = `Part ${m[1]} ${m[2]}`;
      const ch = chapter ? chapter.match(/^Chapter (\d+)/)?.[1] ?? "x" : "x";
      open(`ch${ch}-part${m[1]}`, m[2]);
      continue;
    }
    if ((m = t.match(reSubsection))) {
      open(m[1], m[2]);
      continue;
    }
    if ((m = t.match(reDecimal))) {
      open(m[1], m[2]);
      continue;
    }
    if ((m = t.match(reTopLevel))) {
      open(m[1], m[2]);
      continue;
    }
    // Plain body line for the current section.
    if (current) current.body += line + "\n";
  }
  flush();

  // De-dup by sectionId — keep the longest body (later occurrences in P121
  // are usually the body, earlier ones are the TOC echo we didn't strip).
  const bySection = new Map<string, RawSection>();
  for (const s of sections) {
    const existing = bySection.get(s.sectionId);
    if (!existing || s.body.length > existing.body.length) bySection.set(s.sectionId, s);
  }
  return [...bySection.values()].sort((a, b) => a.orderIdx - b.orderIdx);
}

// ── Glossary extractor ──────────────────────────────────────────────────────
// Walks each section once it's split out. If the section's title or id
// matches /definitions?/i or /acronyms?/i, fan out the body into entries.
interface RawGlossaryEntry {
  term: string;
  definition: string;
  kind: "definition" | "acronym";
  sourceSection: string;
}

function extractGlossary(sections: RawSection[]): RawGlossaryEntry[] {
  const entries: RawGlossaryEntry[] = [];

  for (const s of sections) {
    const isDef = /definitions?/i.test(s.title) || /definitions?/i.test(s.sectionId);
    const isAcr = /acronyms?|abbreviations?/i.test(s.title) || /acronyms?/i.test(s.sectionId);
    if (!isDef && !isAcr) continue;

    if (isAcr) {
      // Acronym lines look like:  "ALARA  As Low As Reasonably Achievable"
      // i.e. ALL-CAPS token (possibly with digits/hyphens) + whitespace +
      // expansion. The token is 2–10 chars.
      const lines = s.body.split(/\r?\n/);
      for (const raw of lines) {
        const m = raw.trim().match(/^([A-Z][A-Z0-9/&\-]{1,15})\s{2,}(.+)$/);
        if (!m) continue;
        const term = m[1].trim();
        const def  = m[2].trim();
        if (!term || !def || def.length < 2) continue;
        entries.push({ term, definition: def, kind: "acronym", sourceSection: s.sectionId });
      }
      continue;
    }

    // Definition extractor — looks for a capitalized-phrase header followed
    // by a paragraph. Heuristic: split on blank lines into blocks, then
    // for each block split on the first sentence boundary that ends with a
    // period or em-dash to separate the term from its body.
    const blocks = s.body.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
    for (const block of blocks) {
      // Pattern A: "Term — definition body."  (em-dash, en-dash, or hyphen)
      let m = block.match(/^([A-Z][A-Za-z0-9 ,()/\-]{2,80})\s*[\u2014\u2013\-]\s+(.+)$/s);
      if (m) {
        const term = m[1].trim().replace(/[.,;:]+$/, "");
        const def  = m[2].trim();
        if (term && def && term.length <= 80 && def.length > 5) {
          entries.push({ term, definition: def, kind: "definition", sourceSection: s.sectionId });
          continue;
        }
      }
      // Pattern B: first line is the term (short, no sentence punctuation
      // until the end), rest of the block is the body.
      const lines = block.split(/\n/);
      const first = lines[0]?.trim() ?? "";
      const rest  = lines.slice(1).join("\n").trim();
      if (first && rest && first.length <= 80 && /^[A-Z]/.test(first) && !/[.!?]/.test(first.slice(0, -1))) {
        const term = first.replace(/[.,;:]+$/, "");
        entries.push({ term, definition: rest, kind: "definition", sourceSection: s.sectionId });
      }
    }
  }

  // De-dup by (term, kind) — first occurrence wins.
  const seen = new Map<string, RawGlossaryEntry>();
  for (const e of entries) {
    const key = `${e.kind}|${e.term.toLowerCase()}`;
    if (!seen.has(key)) seen.set(key, e);
  }
  return [...seen.values()];
}

// ── Upsert helpers ──────────────────────────────────────────────────────────
// Doc upsert is now called from inside a transaction (see main()) so
// re-ingestion is all-or-nothing — a mid-run crash can't leave sections
// deleted while glossary stays stale. `tx` is the drizzle transaction
// handle and behaves identically to the top-level `db`.
async function upsertDoc(tx: typeof db, meta: {
  slug: string; title: string; docNumber?: string; revision?: string;
  effectiveDate?: string; sourceOrg?: string; sourceUrl?: string;
  sourceFilename: string; pageCount: number; charCount: number; fullText: string;
}): Promise<number> {
  const existing = await tx.select({ id: rpDocsTable.id }).from(rpDocsTable).where(eq(rpDocsTable.slug, meta.slug)).limit(1);
  if (existing.length) {
    await tx.update(rpDocsTable).set({
      title:          meta.title,
      docNumber:      meta.docNumber ?? null,
      revision:       meta.revision ?? null,
      effectiveDate:  meta.effectiveDate ?? null,
      sourceOrg:      meta.sourceOrg ?? null,
      sourceUrl:      meta.sourceUrl ?? null,
      sourceFilename: meta.sourceFilename,
      pageCount:      meta.pageCount,
      charCount:      meta.charCount,
      fullText:       meta.fullText,
    }).where(eq(rpDocsTable.id, existing[0].id));
    return existing[0].id;
  }
  const [inserted] = await tx.insert(rpDocsTable).values({
    slug:           meta.slug,
    title:          meta.title,
    docNumber:      meta.docNumber ?? null,
    revision:       meta.revision ?? null,
    effectiveDate:  meta.effectiveDate ?? null,
    sourceOrg:      meta.sourceOrg ?? null,
    sourceUrl:      meta.sourceUrl ?? null,
    sourceFilename: meta.sourceFilename,
    pageCount:      meta.pageCount,
    charCount:      meta.charCount,
    fullText:       meta.fullText,
  }).returning({ id: rpDocsTable.id });
  return inserted.id;
}

// ── Main ────────────────────────────────────────────────────────────────────
async function main() {
  console.log(`[ingest] reading ${argPdf}…`);
  const { text: raw, numpages } = await loadText(argPdf!);
  console.log(`[ingest] parsed ${numpages} pages, ${raw.length.toLocaleString()} chars`);

  const clean    = stripBoilerplate(raw);
  const sections = splitSections(clean);
  const glossary = extractGlossary(sections);
  console.log(`[ingest] split into ${sections.length} sections, extracted ${glossary.length} glossary entries`);

  // Copy the PDF into the permanent corpus store so re-ingestion doesn't
  // depend on attached_assets persistence.
  await fs.mkdir(CORPUS_DIR, { recursive: true });
  const permPath = path.join(CORPUS_DIR, `${argSlug}.pdf`);
  await fs.copyFile(path.resolve(argPdf!), permPath);
  console.log(`[ingest] archived source to ${permPath}`);

  // All mutations run inside a single transaction so a mid-run failure
  // never leaves the corpus half-replaced (e.g. sections wiped + glossary
  // stale). ANALYZE runs *after* commit because it can't participate in
  // a tx and only matters for planner stats anyway.
  const docId = await db.transaction(async (tx) => {
    const id = await upsertDoc(tx, {
      slug:           argSlug!,
      title:          argTitle!,
      docNumber:      argDocNumber,
      revision:       argRevision,
      effectiveDate:  argEffectiveDate,
      sourceOrg:      argSourceOrg,
      sourceUrl:      argSourceUrl,
      sourceFilename: path.basename(argPdf!),
      pageCount:      numpages,
      charCount:      raw.length,
      fullText:       clean,
    });
    console.log(`[ingest] upserted rp_docs.id=${id}`);

    // Wipe + replace sections (safer than per-section upsert for a re-parse
    // because section IDs can shift if heuristics change).
    await tx.delete(rpSectionsTable).where(eq(rpSectionsTable.docId, id));
    if (sections.length) {
      // Drizzle chunked insert — Postgres parameter limit is ~65k, sections
      // have 6 columns, so 500/batch keeps us well under.
      const BATCH = 500;
      for (let i = 0; i < sections.length; i += BATCH) {
        const slice = sections.slice(i, i + BATCH);
        await tx.insert(rpSectionsTable).values(slice.map((s) => ({
          docId:       id,
          sectionId:   s.sectionId,
          headingPath: s.headingPath as any,
          title:       s.title,
          body:        s.body,
          orderIdx:    s.orderIdx,
        })));
      }
    }
    console.log(`[ingest] inserted ${sections.length} sections`);

    await tx.delete(rpGlossaryTable).where(eq(rpGlossaryTable.docId, id));
    if (glossary.length) {
      const BATCH = 500;
      for (let i = 0; i < glossary.length; i += BATCH) {
        const slice = glossary.slice(i, i + BATCH);
        await tx.insert(rpGlossaryTable).values(slice.map((g) => ({
          docId:          id,
          term:           g.term,
          termNormalized: g.term.toLowerCase(),
          definition:     g.definition,
          kind:           g.kind,
          sourceSection:  g.sourceSection,
        })));
      }
    }
    console.log(`[ingest] inserted ${glossary.length} glossary entries`);
    return id;
  });

  // Refresh planner stats so tsvector queries pick up the new rows.
  // (Outside the tx — ANALYZE cannot run inside a transaction block.)
  await db.execute(sql`ANALYZE rp_sections`);
  await db.execute(sql`ANALYZE rp_glossary`);

  console.log(`[ingest] done. doc_id=${docId} slug=${argSlug}`);
  process.exit(0);
}

main().catch((err) => {
  console.error("[ingest] FAILED:", err);
  process.exit(1);
});
