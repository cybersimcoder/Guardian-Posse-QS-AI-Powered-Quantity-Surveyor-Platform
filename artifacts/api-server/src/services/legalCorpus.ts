// ─── Verified Legal AI — knowledgebase ingestion + retrieval ────────────────
//
// Turns uploaded legal authority into chunked, full-text-searchable passages,
// and retrieves the most relevant passages for a question so the verification
// engine can ground its agents against real text instead of model memory.
//
// Retrieval = Postgres full-text (to_tsvector / ts_rank / plainto_tsquery),
// the same proven pattern used by the rp_* corpus. No new infra; a pgvector
// semantic layer can slot in later behind the same retrieveCorpus() surface.

import { db, pool } from "@workspace/db";
import {
  legalCorpusDocsTable,
  legalCorpusSectionsTable,
} from "@workspace/db/schema";
import { eq, sql, desc } from "drizzle-orm";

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

  const flush = () => {
    if (buf.length === 0) return;
    const body = buf.join("\n\n").trim();
    if (body) {
      chunks.push({
        sectionRef: currentRef ?? String(chunks.length + 1),
        heading: deriveHeading(body),
        body,
      });
    }
    buf = [];
    bufLen = 0;
  };

  for (const para of paras) {
    const markerMatch = para.match(SECTION_MARKER);
    const startsNewSection = !!markerMatch && buf.length > 0;

    if (startsNewSection || bufLen + para.length > MAX_CHARS) {
      flush();
    }
    if (markerMatch) currentRef = markerMatch[1].trim().slice(0, 60);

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

// ── Ingestion ─────────────────────────────────────────────────────────────────
// Upsert by slug: re-uploading the same authority replaces its sections so
// edits are idempotent. Runs in a transaction so a doc is never left
// half-chunked.
export async function ingestDocument(input: IngestInput): Promise<{ id: number; slug: string; sections: number }> {
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title) throw new Error("title_required");
  if (!body) throw new Error("body_required");

  const slug = (input.slug?.trim() || slugify(title)).slice(0, 80);
  const chunks = chunkText(body);
  if (chunks.length === 0) throw new Error("no_content_after_chunking");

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

    return { id: docId, slug, sections: chunks.length };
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
