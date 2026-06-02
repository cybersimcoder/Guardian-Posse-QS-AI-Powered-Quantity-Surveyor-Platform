// ─── Verified Legal AI — knowledgebase ingestion + retrieval ────────────────
//
// Turns uploaded legal authority into chunked, full-text-searchable passages,
// and retrieves the most relevant passages for a question so the verification
// engine can ground its agents against real text instead of model memory.
//
// Retrieval = Postgres full-text (to_tsvector / ts_rank / plainto_tsquery),
// the same proven pattern used by the rp_* corpus. No new infra; a pgvector
// semantic layer can slot in later behind the same retrieveCorpus() surface.

import { createHash } from "node:crypto";
import { db, pool } from "@workspace/db";
import {
  legalCorpusDocsTable,
  legalCorpusSectionsTable,
} from "@workspace/db/schema";
import { eq, sql, desc } from "drizzle-orm";
import { BAD_LAW } from "./legalVerifyContract.js";

export type GoodLawStatus = "good" | "questioned" | "bad";

export interface IngestInput {
  title: string;
  body: string;
  slug?: string;
  citation?: string;
  authorityType?: string;
  jurisdiction?: string;
  court?: string;
  effectiveDate?: string; // ISO date
  goodLawStatus?: GoodLawStatus;
  sourceUrl?: string;
  sourceFilename?: string;
  uploadedBy?: string;
}

export interface RetrievedPassage {
  docId: number;
  title: string;
  citation: string | null;
  authorityType: string | null;
  jurisdiction: string | null;
  goodLawStatus: string;
  sectionRef: string;
  heading: string | null;
  body: string;
  rank: number;
}

// ── Slug ────────────────────────────────────────────────────────────────────
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80) || `doc-${Date.now()}`;
}

// ── Chunking ──────────────────────────────────────────────────────────────────
// Splits raw text into reasonably-sized passages. Prefers existing structure:
// blank-line paragraph breaks and section markers (§, Section, Article, ¶, "at
// 514"). Falls back to size-based windows so a wall of text still chunks.
const MAX_CHARS = 1400;
const SECTION_MARKER =
  /^\s*(§+\s*[\w.()-]+|section\s+[\w.()-]+|article\s+[\w.()-]+|¶\s*\d+|\(\w+\)\s|\d+\.\s)/i;

export interface Chunk {
  sectionRef: string;
  heading: string | null;
  body: string;
  /** True when this chunk began on a detected §/Article/¶ section marker (vs a
   *  size- or paragraph-based fallback break). Feeds the structure-coverage
   *  ingestion-quality signal. */
  markerHit: boolean;
}

export function chunkText(raw: string): Chunk[] {
  const text = raw.replace(/\r\n/g, "\n").replace(/\u00a0/g, " ").trim();
  if (!text) return [];

  // Split on blank lines into paragraphs, then accumulate paragraphs into
  // chunks up to MAX_CHARS, breaking eagerly when a new section marker appears.
  const paras = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  const chunks: Chunk[] = [];
  let buf: string[] = [];
  let bufLen = 0;
  let currentRef: string | null = null;
  let bufMarkerHit = false;

  const flush = () => {
    if (buf.length === 0) return;
    const body = buf.join("\n\n").trim();
    if (body) {
      chunks.push({
        sectionRef: currentRef ?? String(chunks.length + 1),
        heading: deriveHeading(body),
        body,
        markerHit: bufMarkerHit,
      });
    }
    buf = [];
    bufLen = 0;
    bufMarkerHit = false;
  };

  for (const para of paras) {
    const markerMatch = para.match(SECTION_MARKER);
    const startsNewSection = !!markerMatch && buf.length > 0;

    if (startsNewSection || bufLen + para.length > MAX_CHARS) {
      flush();
    }
    if (markerMatch) {
      currentRef = markerMatch[1].trim().slice(0, 60);
      // Record the marker only when it opens a fresh chunk, so coverage counts
      // chunks that START on real structure (not ones that merely contain it).
      if (buf.length === 0) bufMarkerHit = true;
    }

    // A single paragraph longer than MAX_CHARS gets hard-split.
    if (para.length > MAX_CHARS) {
      for (let i = 0; i < para.length; i += MAX_CHARS) {
        buf.push(para.slice(i, i + MAX_CHARS));
        bufLen += MAX_CHARS;
        flush();
      }
    } else {
      buf.push(para);
      bufLen += para.length;
    }
  }
  flush();

  return chunks;
}

function deriveHeading(body: string): string | null {
  const firstLine = body.split("\n")[0].trim();
  if (firstLine.length > 0 && firstLine.length <= 120) return firstLine;
  return null;
}

// ── Integrity + quality signals ───────────────────────────────────────────────
// Every ingested authority gets an auditable receipt: a content hash (so the
// exact text is fingerprinted and re-uploads are detectable), a count of
// detected legal citations, a structure-coverage measure, and a 0–100 quality
// score with named, defensible sub-scores. These are INGESTION-quality signals
// (did the text chunk cleanly and will it retrieve?), not judgments about the
// legal merit of the content.

// Normalize whitespace before hashing so trivial reformatting (CRLF, nbsp,
// runs of spaces/blank lines) does not change the fingerprint of identical text.
function normalizeForHash(body: string): string {
  return body
    .replace(/\r\n/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function contentHash(body: string): string {
  return createHash("sha256").update(normalizeForHash(body), "utf8").digest("hex");
}

// Common US legal citation shapes. Patterns run in priority order and matched
// spans are blanked out before the next pattern, so a bare "§ 1030" inside
// "18 U.S.C. § 1030" is not double-counted. This is a STRUCTURAL signal (did the
// parser find real authority references?), never a correctness claim.
const CITATION_PATTERNS: RegExp[] = [
  /\b\d{1,4}\s+U\.?\s?S\.?\s+\d{1,4}\b/g, // 514 U.S. 211
  /\b\d{1,4}\s+S\.?\s?Ct\.?\s+\d{1,4}\b/g, // 115 S. Ct. 1232
  /\b\d{1,4}\s+F\.\s?(?:2d|3d|4th|App'?x|Supp\.?(?:\s?(?:2d|3d))?)\s+\d{1,4}\b/g, // F.3d, F. Supp. 2d
  /\b\d{1,3}\s+U\.?\s?S\.?\s?C\.?\s+§*\s?\d+[\w().-]*\b/g, // 18 U.S.C. § 1030
  /\b\d{1,3}\s+C\.?\s?F\.?\s?R\.?\s+§*\s?\d+[\w().-]*\b/g, // 29 C.F.R. § 825
  /§+\s?\d+[\w().-]*/g, // § 16600(a)
];

export function detectCitations(text: string): string[] {
  let work = text;
  const found: string[] = [];
  for (const re of CITATION_PATTERNS) {
    work = work.replace(re, (m) => {
      found.push(m.replace(/\s+/g, " ").trim());
      return " ".repeat(m.length); // blank the span so later patterns can't re-match it
    });
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of found) {
    const key = c.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(c);
    }
  }
  return out;
}

const HEALTHY_MIN_CHARS = 200;

function indexableTermCount(body: string): number {
  const terms = body
    .toLowerCase()
    .replace(/[^\w\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  return new Set(terms).size;
}

export interface QualitySignals {
  /** 0–100 composite of the meaningful sub-scores for this document. */
  qualityScore: number;
  /** % of chunks that START on a detected section marker (informational for
   *  single-chunk docs; weighted into the composite only when ≥2 chunks). */
  structureCoverage: number;
  /** % of chunks within a healthy size band (last chunk may be a short remainder). */
  chunkSizeHealth: number;
  /** % of chunks with ≥3 distinct indexable terms (ties to full-text retrieval). */
  retrievability: number;
  /** Distinct legal citations detected in the body. */
  citationCount: number;
  /** True when bad-law treatment language is present — a FLAG for human review,
   *  never an automatic goodLawStatus change. */
  treatmentFlag: boolean;
  /** Distinct matched treatment terms, for the reviewer. */
  treatmentTerms: string[];
}

export function computeQualitySignals(body: string, chunks: Chunk[]): QualitySignals {
  const n = chunks.length;
  const clamp = (num: number) => Math.max(0, Math.min(100, Math.round(num)));

  const markerHits = chunks.filter((c) => c.markerHit).length;
  const structureCoverage = n === 0 ? 0 : clamp((markerHits / n) * 100);

  const healthy = chunks.filter((c, i) => {
    const len = c.body.length;
    if (len > MAX_CHARS) return false;
    if (i === n - 1) return true; // the final chunk may legitimately be a short remainder
    return len >= HEALTHY_MIN_CHARS;
  }).length;
  const chunkSizeHealth = n === 0 ? 0 : clamp((healthy / n) * 100);

  const retrievable = chunks.filter((c) => indexableTermCount(c.body) >= 3).length;
  const retrievability = n === 0 ? 0 : clamp((retrievable / n) * 100);

  // Composite: retrievability weighted highest (it directly predicts whether
  // this content can be found at query time). Structure coverage only counts
  // when the doc is long enough to HAVE internal structure (≥2 chunks).
  const components: { score: number; weight: number }[] = [
    { score: retrievability, weight: 2 },
    { score: chunkSizeHealth, weight: 1 },
  ];
  if (n >= 2) components.push({ score: structureCoverage, weight: 1 });
  const totalWeight = components.reduce((s, c) => s + c.weight, 0);
  const qualityScore = clamp(
    components.reduce((s, c) => s + c.score * c.weight, 0) / totalWeight,
  );

  const treatmentTerms = [
    ...new Set((body.match(new RegExp(BAD_LAW.source, "gi")) ?? []).map((t) => t.toLowerCase().trim())),
  ];

  return {
    qualityScore,
    structureCoverage,
    chunkSizeHealth,
    retrievability,
    citationCount: detectCitations(body).length,
    treatmentFlag: treatmentTerms.length > 0,
    treatmentTerms,
  };
}

export interface IngestionReceipt {
  id: number;
  slug: string;
  sections: number;
  charCount: number;
  /** sha256 of the normalized body. */
  contentHash: string;
  signals: QualitySignals;
}

// ── Ingestion ─────────────────────────────────────────────────────────────────
// Upsert by slug: re-uploading the same authority replaces its sections so
// edits are idempotent. Runs in a transaction so a doc is never left
// half-chunked.
export async function ingestDocument(input: IngestInput): Promise<IngestionReceipt> {
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title) throw new Error("title_required");
  if (!body) throw new Error("body_required");

  const slug = (input.slug?.trim() || slugify(title)).slice(0, 80);
  const chunks = chunkText(body);
  if (chunks.length === 0) throw new Error("no_content_after_chunking");

  const signals = computeQualitySignals(body, chunks);
  const hash = contentHash(body);

  const docValues = {
    slug,
    title,
    citation: input.citation?.trim() || null,
    authorityType: input.authorityType?.trim() || null,
    jurisdiction: input.jurisdiction?.trim() || null,
    court: input.court?.trim() || null,
    effectiveDate: input.effectiveDate?.trim() || null,
    goodLawStatus: (input.goodLawStatus || "good") as GoodLawStatus,
    sourceUrl: input.sourceUrl?.trim() || null,
    sourceFilename: input.sourceFilename?.trim() || null,
    charCount: body.length,
    contentHash: hash,
    citationCount: signals.citationCount,
    structureCoverage: signals.structureCoverage,
    qualityScore: signals.qualityScore,
    uploadedBy: input.uploadedBy || null,
  };

  return db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: legalCorpusDocsTable.id })
      .from(legalCorpusDocsTable)
      .where(eq(legalCorpusDocsTable.slug, slug))
      .limit(1);

    let docId: number;
    if (existing.length > 0) {
      docId = existing[0].id;
      await tx.update(legalCorpusDocsTable).set(docValues).where(eq(legalCorpusDocsTable.id, docId));
      await tx.delete(legalCorpusSectionsTable).where(eq(legalCorpusSectionsTable.docId, docId));
    } else {
      const [inserted] = await tx
        .insert(legalCorpusDocsTable)
        .values(docValues)
        .returning({ id: legalCorpusDocsTable.id });
      docId = inserted.id;
    }

    await tx.insert(legalCorpusSectionsTable).values(
      chunks.map((c, i) => ({
        docId,
        sectionRef: c.sectionRef,
        heading: c.heading,
        body: c.body,
        orderIdx: i,
      })),
    );

    return {
      id: docId,
      slug,
      sections: chunks.length,
      charCount: body.length,
      contentHash: hash,
      signals,
    };
  });
}

// ── Listing / detail / delete ─────────────────────────────────────────────────
export async function listDocuments() {
  const rows = await db
    .select({
      id: legalCorpusDocsTable.id,
      slug: legalCorpusDocsTable.slug,
      title: legalCorpusDocsTable.title,
      citation: legalCorpusDocsTable.citation,
      authorityType: legalCorpusDocsTable.authorityType,
      jurisdiction: legalCorpusDocsTable.jurisdiction,
      court: legalCorpusDocsTable.court,
      effectiveDate: legalCorpusDocsTable.effectiveDate,
      goodLawStatus: legalCorpusDocsTable.goodLawStatus,
      sourceUrl: legalCorpusDocsTable.sourceUrl,
      charCount: legalCorpusDocsTable.charCount,
      contentHash: legalCorpusDocsTable.contentHash,
      citationCount: legalCorpusDocsTable.citationCount,
      structureCoverage: legalCorpusDocsTable.structureCoverage,
      qualityScore: legalCorpusDocsTable.qualityScore,
      createdAt: legalCorpusDocsTable.createdAt,
    })
    .from(legalCorpusDocsTable)
    .orderBy(desc(legalCorpusDocsTable.createdAt));

  // Attach section counts in one round-trip.
  const counts = await db.execute<{ doc_id: number; count: number }>(
    sql`SELECT doc_id, COUNT(*)::int AS count FROM legal_corpus_sections GROUP BY doc_id`,
  );
  const countMap = new Map<number, number>();
  for (const r of counts.rows ?? (counts as any)) countMap.set(Number(r.doc_id), Number(r.count));

  return rows.map((r) => ({ ...r, sectionCount: countMap.get(r.id) ?? 0 }));
}

export async function getDocumentSections(docId: number) {
  const [doc] = await db
    .select()
    .from(legalCorpusDocsTable)
    .where(eq(legalCorpusDocsTable.id, docId))
    .limit(1);
  if (!doc) return null;

  const sections = await db
    .select({
      id: legalCorpusSectionsTable.id,
      sectionRef: legalCorpusSectionsTable.sectionRef,
      heading: legalCorpusSectionsTable.heading,
      body: legalCorpusSectionsTable.body,
      orderIdx: legalCorpusSectionsTable.orderIdx,
    })
    .from(legalCorpusSectionsTable)
    .where(eq(legalCorpusSectionsTable.docId, docId))
    .orderBy(legalCorpusSectionsTable.orderIdx);

  return { doc, sections };
}

export async function deleteDocument(docId: number): Promise<boolean> {
  const deleted = await db
    .delete(legalCorpusDocsTable)
    .where(eq(legalCorpusDocsTable.id, docId))
    .returning({ id: legalCorpusDocsTable.id });
  return deleted.length > 0;
}

export async function corpusSize(): Promise<number> {
  const res = await db.execute<{ count: number }>(
    sql`SELECT COUNT(*)::int AS count FROM legal_corpus_docs`,
  );
  const row = (res.rows ?? (res as any))[0];
  return Number(row?.count ?? 0);
}

// Common English + legal-question stopwords stripped before building the OR
// query so retrieval keys off meaningful terms, not "is/the/against/whether".
const STOPWORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "being", "am",
  "do", "does", "did", "can", "could", "should", "would", "will", "shall",
  "may", "might", "must", "of", "in", "on", "at", "to", "for", "with", "by",
  "from", "as", "and", "or", "but", "if", "then", "than", "that", "this",
  "these", "those", "it", "its", "i", "you", "he", "she", "they", "we",
  "my", "your", "their", "our", "his", "her", "against", "about", "into",
  "whether", "what", "when", "where", "who", "whom", "which", "how", "why",
  "there", "here", "any", "some", "such", "not", "no", "yes", "have", "has",
  "had", "get", "got", "under", "over", "between", "within", "per",
]);

// Build a websearch_to_tsquery OR-string from a question. plainto_tsquery ANDs
// every term, which kills recall ("software engineer" excludes a statute that
// never says "engineer"); OR-ing significant terms keeps recall while ts_rank
// still surfaces the best matches first. websearch_to_tsquery is also tolerant
// of arbitrary input (never throws on punctuation), so it's safe with raw text.
function buildOrQuery(question: string): string {
  const terms = question
    .toLowerCase()
    .replace(/[^\w\s-]/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  const unique = Array.from(new Set(terms)).slice(0, 25);
  return unique.join(" or ");
}

// ── Retrieval ─────────────────────────────────────────────────────────────────
// Full-text rank over section bodies. Jurisdiction, when provided, softly
// boosts matching docs but does not exclude (a federal question may still want
// a state authority). Returns top-K passages with their source metadata.
export async function retrieveCorpus(
  question: string,
  jurisdiction: string,
  topK = 6,
): Promise<RetrievedPassage[]> {
  const q = question.trim();
  if (!q) return [];

  const k = Math.max(1, Math.min(topK, 12));
  const jur = jurisdiction?.trim() || "";
  const orQuery = buildOrQuery(q);
  if (!orQuery) return [];

  const res = await db.execute<any>(sql`
    SELECT
      d.id            AS doc_id,
      d.title         AS title,
      d.citation      AS citation,
      d.authority_type AS authority_type,
      d.jurisdiction  AS jurisdiction,
      d.good_law_status AS good_law_status,
      s.section_ref   AS section_ref,
      s.heading       AS heading,
      s.body          AS body,
      ts_rank(to_tsvector('english', s.body), websearch_to_tsquery('english', ${orQuery}))
        + CASE WHEN ${jur} <> '' AND d.jurisdiction ILIKE ${"%" + jur + "%"} THEN 0.15 ELSE 0 END
        AS rank
    FROM legal_corpus_sections s
    JOIN legal_corpus_docs d ON d.id = s.doc_id
    WHERE to_tsvector('english', s.body) @@ websearch_to_tsquery('english', ${orQuery})
    ORDER BY rank DESC
    LIMIT ${k}
  `);

  const rows = res.rows ?? (res as any);
  return (rows as any[]).map((r) => ({
    docId: Number(r.doc_id),
    title: String(r.title),
    citation: r.citation ?? null,
    authorityType: r.authority_type ?? null,
    jurisdiction: r.jurisdiction ?? null,
    goodLawStatus: String(r.good_law_status ?? "good"),
    sectionRef: String(r.section_ref),
    heading: r.heading ?? null,
    body: String(r.body),
    rank: Number(r.rank),
  }));
}

// Re-export pool only to keep a single import site if a raw query is ever needed.
export { pool };
