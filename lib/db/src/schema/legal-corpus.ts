// ─── Verified Legal AI — law knowledgebase corpus ───────────────────────────
//
// User-uploaded legal authority (statutes, cases, regulations, secondary
// sources) ingested into a structured, queryable form. This is the corpus the
// two-pass verification engine retrieves against so the four agents check a
// candidate answer's citations against REAL text — not the model's memory,
// which is where hallucinated citations come from.
//
// Two tables, mirroring the rp_docs / rp_sections split:
//   legal_corpus_docs      — one row per uploaded authority
//   legal_corpus_sections  — chunked passages with a stable order for pinpoint
//
// Retrieval is Postgres full-text (to_tsvector / ts_rank) to start — zero new
// infra. A pgvector semantic layer can be added later without changing this
// shape. Table DDL + indexes live in api-server/src/lib/createIndexes.ts
// (same boot-time idempotent pattern as rp_*); Drizzle here is typed access.

import { pgTable, serial, integer, text, date, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";

// ── Source authorities ──────────────────────────────────────────────────────
// `slug` is the stable id used for idempotent upsert and URLs (e.g.
// "ca-bus-prof-16600"). `goodLawStatus` lets the Good-Law Citator key off a
// maintained field instead of guessing; `jurisdiction` scopes retrieval.
export const legalCorpusDocsTable = pgTable("legal_corpus_docs", {
  id:            serial("id").primaryKey(),
  slug:          text("slug").notNull(),
  title:         text("title").notNull(),
  citation:      text("citation"),            // "Cal. Bus. & Prof. Code § 16600"
  authorityType: text("authority_type"),      // "statute" | "case" | "regulation" | "secondary"
  jurisdiction:  text("jurisdiction"),        // "California", "United States (federal)", "9th Cir."
  court:         text("court"),               // for cases
  effectiveDate: date("effective_date"),
  goodLawStatus: text("good_law_status").notNull().default("good"), // "good" | "questioned" | "bad"
  sourceUrl:     text("source_url"),
  sourceFilename:text("source_filename"),
  charCount:     integer("char_count"),
  uploadedBy:    text("uploaded_by"),         // Clerk user id
  createdAt:     timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  slugUnique: uniqueIndex("legal_corpus_docs_slug_unique").on(t.slug),
}));

// ── Sections (chunked passages) ─────────────────────────────────────────────
// `sectionRef` is the document's own pinpoint label (e.g. "§ 16600(a)", "¶ 12",
// "at 514"). Paired with `orderIdx` for stable rendering + pinpoint citation.
export const legalCorpusSectionsTable = pgTable("legal_corpus_sections", {
  id:         serial("id").primaryKey(),
  docId:      integer("doc_id").notNull().references(() => legalCorpusDocsTable.id, { onDelete: "cascade" }),
  sectionRef: text("section_ref").notNull(),
  heading:    text("heading"),
  body:       text("body").notNull(),
  orderIdx:   integer("order_idx").notNull(),
}, (t) => ({
  docOrder: index("legal_corpus_sections_doc_order_idx").on(t.docId, t.orderIdx),
}));
