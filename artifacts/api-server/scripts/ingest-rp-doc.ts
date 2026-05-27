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
//
// Handles two source dialects:
//   • LANL P121 procedure docs — "Chapter / Part / N.N" hierarchy, "LANL"
//     running headers, dotted-leader TOC entries.
//   • GPO CFR PDFs (e.g. 10 CFR 835) — "VerDate ..." footer block,
//     "10 CFR Ch. III (1–1–24 Edition)" running header tabbed against a
//     "§ 835.X" anchor, "Department of Energy" / "Pt. 835" mirror header
//     on facing pages, bare 3–4 digit printed page numbers, govinfo
//     "-- N of N --" page markers, and hyphenated line-wraps where a
//     word breaks across the column edge ("ra-\ndioactive" → "radioactive").
function stripBoilerplate(raw: string): string {
  const lines = raw.split(/\r?\n/);
  const out: string[] = [];
  for (const line of lines) {
    const t = line.trim();
    if (!t) { out.push(""); continue; }
    // ── LANL P121 boilerplate ─────────────────────────────────────────────
    if (/^LANL$/.test(t) || /^P\d+,?\s*Rev\.?\s*\d/i.test(t)) continue;
    if (/^Effective Date:/i.test(t)) continue;
    // ── CFR / GPO boilerplate ─────────────────────────────────────────────
    // VerDate footer: "VerDate Sep<11>2014   15:45 Mar 25, 2024 Jkt 262033 ..."
    if (/^VerDate\b/.test(t)) continue;
    // Distiller user line: "sfrattini on LAPCK6H6L3 with DISTILLER"
    if (/\bwith DISTILLER\b/i.test(t)) continue;
    // pdf-parse v2 page break marker injected by the parser: "-- 12 of 37 --"
    if (/^--\s*\d+\s+of\s+\d+\s*--$/.test(t)) continue;
    // Running header: "10 CFR Ch. III (1–1–24 Edition)\t§ 835.X" or mirror
    // "Department of Energy \t§ 835.X" / "... Pt. 835"
    if (/^10 CFR\b.*\b(Ch\.|Edition)\b/.test(t)) continue;
    if (/^Department of (Energy|Commerce|Defense|Labor|Health)\b.*(§|Pt\.)\s*\d/.test(t)) continue;
    // Bare printed page numbers (1–4 digits, alone on a line)
    if (/^\d{1,4}$/.test(t)) continue;
    // ── Generic TOC noise ─────────────────────────────────────────────────
    if (/\.{4,}\s*\d+\s*$/.test(t)) continue;
    if (/^(?:Chapter\s+\d+\.|Part\s+\d+|\d{1,2}\.\d{1,2}|\d{3})\s.+\s+\d{1,3}$/.test(t)) continue;
    out.push(line);
  }
  let joined = out.join("\n");
  // Rejoin hyphenated line wraps from CFR's two-column layout:
  //   "ra-\ndioactive material"  →  "radioactive material"
  // Only when the break is between two lowercase letters across a real
  // newline, to avoid eating real hyphenated terms ("X-ray" stays intact).
  joined = joined.replace(/([a-z])-\n([a-z])/g, "$1$2");
  // Collapse 3+ blank lines to 2.
  return joined.replace(/\n{3,}/g, "\n\n");
}

// Detect the front-matter TOC block in a CFR-style PDF and drop it. The
// TOC lives between the "PART 835—OCCUPATIONAL" banner and the first
// real "§ 835.1 Scope." section opener. Inside that window every "835.X"
// line is a TOC echo of the real headings further down. Returning the
// document with the TOC region elided lets the section splitter avoid
// emitting hundreds of empty/duplicate sections.
function stripCfrToc(text: string): string {
  const lines = text.split(/\r?\n/);
  // Banner is something like "PART 835—OCCUPATIONAL" optionally followed
  // on the next line by "RADIATION PROTECTION".
  const bannerIdx = lines.findIndex((l) => /^PART\s+\d+[—–-]/.test(l.trim()));
  if (bannerIdx < 0) return text;
  // First real body section opener — distinguished by the § prefix that
  // TOC entries don't have.
  const firstSection = lines.findIndex(
    (l, i) => i > bannerIdx && /^§\s*\d+\.\d+/.test(l.trim()),
  );
  if (firstSection < 0 || firstSection - bannerIdx < 3) return text;
  // Walk back from the first § to find the body Subpart A banner. CFR
  // bodies always begin with a Subpart banner immediately preceding the
  // first section; preserving it gives §§ 835.1–4 their proper breadcrumb.
  // The TOC contains its own Subpart A line, so we cannot simply preserve
  // the LAST Subpart A occurrence — we must stop the TOC cut at the body
  // Subpart A line, which is the one closest to the first §.
  let keepFrom = firstSection;
  for (let k = firstSection - 1; k > bannerIdx; k--) {
    if (/^Subpart\s+A\b/.test(lines[k].trim())) {
      keepFrom = k;
      break;
    }
    // Don't walk too far back — if the gap between Subpart A candidate
    // and the first § is more than ~12 lines it's likely a stray match
    // (e.g. residue from the SOURCE / AUTHORITY block), so bail.
    if (firstSection - k > 12) break;
  }
  // Keep everything before the banner and from the body Subpart A (or
  // first § if Subpart A wasn't found) onward.
  return [...lines.slice(0, bannerIdx), ...lines.slice(keepFrom)].join("\n");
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

/**
 * Split the cleaned text into sections.
 *
 * @param cleanText       Boilerplate-stripped PDF text.
 * @param expectedPart    Optional CFR Part number ("835"). When provided,
 *                        any `§ N.N` opener whose N differs is rejected as
 *                        a leak from a neighboring Part in the same volume
 *                        (e.g. Part 840 trailing Part 835 in the bound PDF).
 */
function splitSections(cleanText: string, expectedPart?: string): RawSection[] {
  const lines = cleanText.split(/\r?\n/);
  const sections: RawSection[] = [];

  let order = 0;
  let attachment: string | null = null;
  let chapter:    string | null = null;
  let part:       string | null = null;
  let subpart:    string | null = null;   // CFR Subpart context (e.g. "Subpart C—Standards…")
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
    const path = [attachment, chapter, part, subpart].filter(Boolean) as string[];
    current = {
      sectionId,
      title,
      headingPath: [...path, `${sectionId} ${title}`.trim()],
      body: "",
      orderIdx: order++,
    };
  };

  // Patterns ordered most-specific first.
  // ── LANL P121 dialect ────────────────────────────────────────────────────
  const reAttachment   = /^Attachment\s+([A-Z])\.\s+(.+)$/;
  const reChapter      = /^Chapter\s+(\d+)\.\s+(.+)$/;
  const rePart         = /^Part\s+(\d+)\s+(.+)$/;
  const reSubsection   = /^(\d{3})\s+(.+)$/;                          // P121: 111, 421, …
  const reDecimal      = /^(\d{1,2}\.\d{1,2}(?:\.\d{1,2})?)\s+(.+)$/; // 4.2.1 …
  const reTopLevel     = /^(\d{1,2}\.0)\s+(.+)$/;                     // 1.0 Purpose …
  // ── CFR dialect ──────────────────────────────────────────────────────────
  // Subpart wraps onto two lines in GPO PDFs ("Subpart B—Management and" /
  // "Administrative Requirements"). We peek the next non-blank line and
  // concatenate when the first line ends with a conjunction/preposition
  // typical of a wrapped header. Section openers carry the §/Pt prefix.
  // GPO PDFs render the em-dash without a trailing space, so accept zero
  // whitespace between the dash and the title ("Subpart E—Monitoring of").
  const reSubpart      = /^Subpart\s+([A-Z])\s*[—–-]\s*(.+)$/;
  const reSubpartReserved = /^Subpart\s+([A-Z])\s+\[Reserved\]$/i;
  const reCfrSection   = /^§\s*(\d+)\.(\d+)\s+(.+)$/;                 // "§ 835.101 Foo."
  // Appendix banners in GPO small-caps rendering have inter-letter spaces:
  //   "APPENDIX A TO P ART 835—D ERIVED A IR C ON-"
  //   "A PPENDIX D TO P ART 835—S URFACE C ONTAMI-"
  // Allow optional whitespace inside "APPENDIX" and "PART", then capture
  // the title (which may also be spaced and wrap onto continuation lines).
  const reAppendix         = /^A\s*PPENDIX\s+([A-Z])\s+TO\s+P\s*ART\s+(\d+)(?:\s*[—–-]\s*(.+))?$/i;
  const reAppendixReserved = /^A\s*PPENDIX\s+([A-Z])\s+TO\s+P\s*ART\s+\d+\s*\[\s*R\s*ESERVED\s*\]$/i;

  // Normalize small-caps inter-letter spaces in captured appendix titles.
  // pdf-parse emits "D ERIVED A IR C ON-/CENTRATIONS" — collapse single
  // spaces inside ALL-CAPS clusters and rejoin hyphen breaks.
  const normalizeSmallCaps = (s: string) =>
    s
      // Rejoin hyphen-broken words across the glue boundary: when we glue
      // wrapped lines we insert a space, producing "CON- TROLLING" from
      // "CON-\nTROLLING". Strip the hyphen + space so it becomes
      // "CONTROLLING". Applies to uppercase tokens (small-caps style).
      .replace(/([A-Z])-\s+([A-Z])/g, "$1$2")
      // "D ERIVED" → "DERIVED": single capital + space + capitalized word
      .replace(/\b([A-Z])\s+([A-Z][A-Za-z]+)/g, "$1$2")
      // Collapse double spaces left behind by the substitutions above.
      .replace(/\s{2,}/g, " ")
      .trim();

  // A line is a "wrapped header continuation candidate" when it ends with
  // a short word that almost certainly isn't a sentence terminator and
  // doesn't have closing punctuation. CFR Subpart banners frequently wrap
  // after a noun ("Standards for Internal", "Radiation Safety",
  // "Radioactive") not just after a conjunction, so we rely on the
  // structural "no terminal punctuation" signal in addition to the
  // function-word list. The next line will only be glued if it is itself
  // short (<60 chars), capitalized, and doesn't look like another opener
  // — checked at the call site.
  const isHeaderContinuation = (s: string) => {
    const trimmed = s.trim();
    if (/[.!?:;]\s*$/.test(trimmed)) return false;       // sentence ended
    if (/[—–-]\s*$/.test(trimmed))   return true;        // dangling dash
    if (/\b(and|or|of|for|to|in|on|the|from|with)\s*$/i.test(trimmed)) return true;
    // Capitalized word with no closing punct → probably wrapped header.
    return /\b[A-Za-z]+\s*$/.test(trimmed);
  };

  for (let i = 0; i < lines.length; i++) {
    const raw  = lines[i].trimEnd();
    const t    = raw.trim();
    if (!t) { if (current) current.body += "\n"; continue; }

    let m: RegExpMatchArray | null;
    // ── CFR Subpart (with line-wrap rejoin) ────────────────────────────────
    if ((m = t.match(reSubpartReserved))) {
      flush();
      subpart = `Subpart ${m[1]} [Reserved]`;
      // No section opened — Reserved subparts have no body. The label stays
      // in scope so any stray text gets that breadcrumb until the next
      // real Subpart/section appears.
      continue;
    }
    if ((m = t.match(reSubpart))) {
      flush();
      let title = m[2].trim();
      // Look ahead: if this line is a wrapped header, glue the next line(s).
      let j = i + 1;
      while (j < lines.length && isHeaderContinuation(title)) {
        const next = lines[j].trim();
        if (!next) { j++; continue; }
        // Stop if the next line is itself a recognized opener.
        if (reCfrSection.test(next) || reSubpart.test(next) ||
            reAppendix.test(next) || reChapter.test(next) ||
            reAttachment.test(next)) break;
        title = `${title.replace(/\s+$/, "")} ${next}`.trim();
        j++;
        break;  // one continuation line is enough for the observed corpus
      }
      i = j - 1;
      subpart = `Subpart ${m[1]}—${title}`;
      // Subpart is a context label, not a section itself. Skip opening.
      continue;
    }
    // ── CFR section opener "§ 835.101 Foo." ────────────────────────────────
    if ((m = t.match(reCfrSection))) {
      const partNum = m[1], secNum = m[2];
      let title = m[3].trim();
      // Reject sections from a different CFR Part that happen to be bound
      // into the same volume PDF (e.g. Part 840 trailing Part 835).
      if (expectedPart && partNum !== expectedPart) {
        if (current) current.body += raw + "\n";
        continue;
      }
      // Reject cross-references buried in prose: real CFR section titles
      // always begin with a capital letter ("Scope", "Definitions",
      // "Receipt of packages..."), whereas inline refs like
      //   "...exceeding the limit at § 835.208 in a year from external..."
      // capture the trailing prose ("in a year from external") which
      // starts with a lowercase word. One-line guard skips them.
      if (!/^[A-Z(\[]/.test(title)) {
        if (current) current.body += raw + "\n";
        continue;
      }
      // Title sometimes wraps: glue next line if it looks like a continuation.
      if (i + 1 < lines.length) {
        const next = lines[i + 1].trim();
        if (next && !reCfrSection.test(next) && !reSubpart.test(next) &&
            !reAppendix.test(next) && isHeaderContinuation(title) &&
            next.length < 80 && !/^[A-Z]{2,}/.test(next)) {
          title = `${title} ${next}`.trim();
          i++;
        }
      }
      open(`${partNum}.${secNum}`, title.replace(/\.$/, ""));
      continue;
    }
    // ── CFR Appendix ───────────────────────────────────────────────────────
    if ((m = t.match(reAppendixReserved))) {
      // reAppendixReserved doesn't capture the part number, so re-match
      // a permissive variant just to extract it for the cross-part gate.
      const partMatch = t.match(/P\s*ART\s+(\d+)/i);
      if (expectedPart && partMatch && partMatch[1] !== expectedPart) {
        if (current) current.body += raw + "\n";
        continue;
      }
      flush();
      subpart = null;
      open(`app-${m[1].toLowerCase()}`, `Appendix ${m[1]} [Reserved]`);
      continue;
    }
    if ((m = t.match(reAppendix))) {
      // Same cross-part gate as reCfrSection — appendices from neighboring
      // CFR Parts bound into the same volume PDF must not pollute the
      // target document.
      if (expectedPart && m[2] !== expectedPart) {
        if (current) current.body += raw + "\n";
        continue;
      }
      flush();
      subpart = null;
      let title = (m[3] ?? "").trim();
      // Appendix titles wrap freely in small-caps mode. Glue continuation
      // lines until we hit a blank, a closing punctuation, or another
      // recognized opener. The continuation lines are also small-caps with
      // hyphen breaks ("D ERIVED A IR C ON-/CENTRATIONS"), so we accept
      // up to ~3 wrapped lines per appendix banner.
      let j = i + 1;
      let glued = 0;
      while (j < lines.length && glued < 3) {
        const next = lines[j].trim();
        if (!next) break;
        if (reAppendix.test(next) || reAppendixReserved.test(next) ||
            reCfrSection.test(next) || reSubpart.test(next)) break;
        // Continuation candidates are all-caps clusters or hyphen-broken
        // small-caps words. They should NOT look like prose ("(a) The...")
        // or like the start of body content.
        if (!/^[A-Z\s]+[—–-]?$/.test(next) && !/^[A-Z]/.test(next)) break;
        if (/^\([a-z0-9]+\)/.test(next)) break;       // body subparagraph
        title = `${title} ${next}`;
        j++; glued++;
        // Stop after a line that did NOT end with a hyphen — that's the
        // natural end of the wrapped banner.
        if (!/-\s*$/.test(next)) break;
      }
      i = j - 1;
      title = normalizeSmallCaps(title || `Appendix ${m[1]}`);
      open(`app-${m[1].toLowerCase()}`, title);
      continue;
    }
    // ── LANL P121 hierarchy ────────────────────────────────────────────────
    if ((m = t.match(reAttachment))) {
      flush();
      attachment = `Attachment ${m[1]}. ${m[2]}`;
      chapter = null; part = null; subpart = null;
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
      // Same capital-letter guard as the CFR section opener: real P121
      // subsection titles are nouns/headings ("Purpose", "Scope") whereas
      // body text matching "100 mrem..." would falsely open a section.
      if (!/^[A-Z(\[]/.test(m[2].trim())) {
        if (current) current.body += raw + "\n";
        continue;
      }
      open(m[1], m[2]);
      continue;
    }
    if ((m = t.match(reDecimal))) {
      // Same guard as CFR sections: skip decimal numbers buried in body
      // text (e.g. "2.5 working level (WL)") whose "title" is lowercase.
      if (!/^[A-Z(\[]/.test(m[2].trim())) {
        if (current) current.body += raw + "\n";
        continue;
      }
      open(m[1], m[2]);
      continue;
    }
    if ((m = t.match(reTopLevel))) {
      if (!/^[A-Z(\[]/.test(m[2].trim())) {
        if (current) current.body += raw + "\n";
        continue;
      }
      open(m[1], m[2]);
      continue;
    }
    // Plain body line for the current section.
    if (current) current.body += raw + "\n";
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

    // ── CFR-style "Term means …" definitions ─────────────────────────────
    // GPO PDFs collapse all definitions into a handful of mega-paragraphs
    // with no blank lines between entries, so a block splitter only sees
    // the first def per block. Instead, flatten the body to one stream
    // and locate each "Term means …" anchor: a capitalized phrase at the
    // start of the body OR immediately after a sentence terminator,
    // followed by the literal " means " and prose that runs until the
    // next such anchor. CFR convention italicizes the term (lost by
    // pdf-parse) but the " means " literal is the durable signal.
    //
    // We use a global regex with lookbehind for the "sentence boundary"
    // start condition. The definition body for entry i runs from the end
    // of i's anchor to the start of entry (i+1)'s anchor.
    //
    // Detection: heading id like "835.2" or title "Definitions" — the
    // CFR convention. We try this path first; if it produces results we
    // skip the legacy block patterns below for this section.
    const isCfrDefs = isDef && /^\d+\.\d+$/.test(s.sectionId);
    if (isCfrDefs) {
      // Collapse all whitespace to single spaces to neutralize column wraps.
      const flat = s.body.replace(/\s+/g, " ").trim();
      // Anchor: optional sentence terminator + capitalized term phrase
      //         (≤ 90 chars, no terminal punctuation) + " means ".
      // The leading group either matches "" at offset 0 OR ". " / "; "
      // somewhere mid-stream. We capture the term in group 1.
      // Anchor: optional sentence terminator + term phrase + " means".
      // The trailing context after "means" can be whitespace ("means the
      // dose...") OR a comma ("means, for the radionuclides listed in
      // appendix A..."). We accept either by allowing an optional comma
      // before the next whitespace token.
      const anchorRe =
        /(?:^|[.;]\s)([A-Z][A-Za-z0-9 ,()'\u2018\u2019/\-]{1,90}?)\s+means(?:,)?\s+/g;
      const anchors: Array<{ term: string; defStart: number; matchStart: number }> = [];
      let m: RegExpExecArray | null;
      while ((m = anchorRe.exec(flat)) !== null) {
        const term = m[1].trim();
        // Filter: real CFR terms are ≤8 words and contain no terminal
        // punctuation. Skip prose sentences that happen to embed " means ".
        if (term.split(/\s+/).length > 8) continue;
        if (/[.!?]/.test(term)) continue;
        anchors.push({
          term,
          matchStart: m.index,
          defStart: m.index + m[0].length,
        });
      }
      const cfrEntries: RawGlossaryEntry[] = [];
      for (let i = 0; i < anchors.length; i++) {
        const a   = anchors[i];
        const end = i + 1 < anchors.length ? anchors[i + 1].matchStart : flat.length;
        // Trim trailing "; " or similar leading into the next anchor.
        const def = flat.slice(a.defStart, end).trim().replace(/[;,]\s*$/, "");
        if (def.length < 5) continue;
        cfrEntries.push({
          term:          a.term,
          definition:    def,
          kind:          "definition",
          sourceSection: s.sectionId,
        });
      }
      if (cfrEntries.length >= 5) {
        // Trust the flat-scan when it produced a reasonable haul; skip
        // legacy block patterns to avoid duplicate/fragment entries.
        entries.push(...cfrEntries);
        continue;
      }
    }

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
      // Pattern C: CFR convention — "Term means rest of sentence."
      // In § 835.2 each defined term is italicized then followed by
      // " means " and the prose definition. pdf-parse strips italics so
      // we only have the prose pattern to anchor on. The term phrase is
      // 1–6 capitalized words (allowing internal lowercase joiners like
      // "of"/"and") up to the " means " literal.
      //   "Air monitoring means the periodic or continuous measurement…"
      //   "As low as is reasonably achievable (ALARA) means the approach…"
      m = block.match(
        /^([A-Z][A-Za-z][A-Za-z0-9 ,()'/\-]{1,90}?)\s+means\s+(.+)$/s,
      );
      if (m) {
        const termRaw = m[1].trim().replace(/[.,;:]+$/, "");
        const def     = m[2].trim();
        // Reject obvious false positives: full-sentence prose that happens
        // to start with a capital letter and contain " means " mid-stream.
        // A real CFR term phrase has at most ~6 words and no terminal
        // punctuation embedded.
        const wordCount = termRaw.split(/\s+/).length;
        if (wordCount <= 8 && def.length > 5 && !/[.!?]/.test(termRaw)) {
          entries.push({
            term:          termRaw,
            definition:    def,
            kind:          "definition",
            sourceSection: s.sectionId,
          });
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

  // Order matters: strip per-line boilerplate (running headers, footers,
  // page numbers) BEFORE the CFR TOC scrubber, because the TOC detector
  // relies on the "PART 835—…" banner being visible on its own line —
  // which it is post-strip but might not be in the raw stream if a
  // running header sat above it on the same page.
  const cleaned  = stripBoilerplate(raw);
  const clean    = stripCfrToc(cleaned);
  // Derive the CFR Part number from --doc-number (e.g. "10 CFR 835" → "835")
  // so the splitter can reject `§ N.N` openers from neighboring Parts that
  // happened to be bound into the same volume PDF.
  const partMatch = (argDocNumber ?? "").match(/\b(\d+)\s*(?:CFR\b)?\s*$/i)
                ?? (argDocNumber ?? "").match(/CFR\s+(\d+)/i)
                ?? null;
  const expectedPart = partMatch ? partMatch[1] : undefined;
  if (expectedPart) console.log(`[ingest] CFR Part filter active: ${expectedPart}`);
  const sections = splitSections(clean, expectedPart);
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
