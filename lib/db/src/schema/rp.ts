// ─── Radiation Protection knowledge corpus ──────────────────────────────────
//
// Authoritative reference docs (LANL P121, DOE orders, 10 CFR 835, MARSSIM,
// site procedures) ingested into a structured, queryable form. Powers the
// /rp page in kojie-tools and can be cross-linked from existing tools like
// the ALARA calculator, RWP builder, and Dose Rate / Stay Time calc.
//
// Three tables on purpose:
//   rp_docs      — one row per source document (P121, future DOE-O 458.1, …)
//   rp_sections  — chunked sections (chapter/part/subsection) with TOC path
//   rp_glossary  — extracted definitions + acronyms (RCT-grade lookup table)
//
// Why split instead of one big "knowledge_bank" row: an RCT needs to look
// up "DAC" or "ALARA" or "Radiological Buffer Area" in <50 ms, browse the
// surrounding section, and trust the source citation. A flat blob can't
// do that without an LLM call per lookup.
//
// Table DDL lives in api-server/src/lib/createIndexes.ts (same boot-time
// pattern used for recruiter_calls) so we don't need a separate migration
// runner. Drizzle here just provides typed access for the route handlers.

import { pgTable, serial, integer, text, date, timestamp, jsonb, uniqueIndex, index } from "drizzle-orm/pg-core";

// ── Source documents ────────────────────────────────────────────────────────
// `slug` is the stable, human-readable id used in URLs and ingestion args
// (e.g. "lanl-p121-rev7"). Bumping a revision creates a new row so older
// procedure versions stay queryable for historical compliance reviews.
export const rpDocsTable = pgTable("rp_docs", {
  id:              serial("id").primaryKey(),
  slug:            text("slug").notNull(),
  title:           text("title").notNull(),
  docNumber:       text("doc_number"),       // "P121"
  revision:        text("revision"),         // "7"
  effectiveDate:   date("effective_date"),
  sourceOrg:       text("source_org"),       // "LANL", "DOE", "NRC", "EPA"
  sourceUrl:       text("source_url"),
  sourceFilename:  text("source_filename"),
  pageCount:       integer("page_count"),
  charCount:       integer("char_count"),
  ingestedAt:      timestamp("ingested_at").defaultNow().notNull(),
  // Full extracted text kept as a fallback for cross-section search and as
  // a recovery path if section splitting misses something. Sections are
  // the primary query surface; this is the safety net.
  fullText:        text("full_text"),
}, (t) => ({
  slugUnique: uniqueIndex("rp_docs_slug_unique").on(t.slug),
}));

// ── Sections (chapter / part / subsection) ──────────────────────────────────
// `sectionId` is the document's own reference id (e.g. "421" for Ch 4 / Part
// 2 / Subsec 1, or "9.1" for the Definitions block). It's intentionally
// loose-typed text because regulations use mixed schemes (numeric, decimal,
// Roman, lettered). Pair it with `orderIdx` for stable rendering order.
//
// `headingPath` is the breadcrumb (Attachment → Chapter → Part → Section)
// so the UI can render the TOC and the section header without re-parsing.
export const rpSectionsTable = pgTable("rp_sections", {
  id:           serial("id").primaryKey(),
  docId:        integer("doc_id").notNull().references(() => rpDocsTable.id, { onDelete: "cascade" }),
  sectionId:    text("section_id").notNull(),
  headingPath:  jsonb("heading_path").notNull(),  // string[]
  title:        text("title").notNull(),
  body:         text("body").notNull(),
  orderIdx:     integer("order_idx").notNull(),
}, (t) => ({
  docSection: uniqueIndex("rp_sections_doc_section_unique").on(t.docId, t.sectionId),
  docOrder:   index("rp_sections_doc_order_idx").on(t.docId, t.orderIdx),
}));

// ── Glossary (definitions + acronyms) ───────────────────────────────────────
// `kind` distinguishes a full definition ("Radiological Buffer Area means …")
// from a simple acronym expansion ("DAC = Derived Air Concentration"). Both
// flow into the same lookup endpoint; the UI groups them in the result list.
//
// `termNormalized` is lower(term) for case-insensitive lookup without
// pulling in the citext extension (which isn't enabled on managed PG).
export const rpGlossaryTable = pgTable("rp_glossary", {
  id:             serial("id").primaryKey(),
  docId:          integer("doc_id").notNull().references(() => rpDocsTable.id, { onDelete: "cascade" }),
  term:           text("term").notNull(),
  termNormalized: text("term_normalized").notNull(),
  definition:     text("definition").notNull(),
  kind:           text("kind").notNull(),  // "definition" | "acronym"
  sourceSection:  text("source_section"),  // "9.1", "9.2", etc.
}, (t) => ({
  docTermUnique:    uniqueIndex("rp_glossary_doc_term_kind_unique").on(t.docId, t.termNormalized, t.kind),
  termNormIdx:      index("rp_glossary_term_norm_idx").on(t.termNormalized),
  // pg_trgm-backed GIN indexes. Declared here (not just in createIndexes.ts)
  // so the publish-time diff emits CREATE INDEX … gin_trgm_ops correctly
  // instead of stripping the operator class during introspection.
  // Requires the pg_trgm extension; createIndexes.ts ensures it on boot,
  // and prod was pre-seeded with `CREATE EXTENSION pg_trgm` once.
  termTrgmGin:      index("rp_glossary_term_trgm_gin")
                      .using("gin", sql`${t.termNormalized} gin_trgm_ops`),
  definitionTrgmGin: index("rp_glossary_definition_trgm_gin")
                      .using("gin", sql`${t.definition} gin_trgm_ops`),
}));
