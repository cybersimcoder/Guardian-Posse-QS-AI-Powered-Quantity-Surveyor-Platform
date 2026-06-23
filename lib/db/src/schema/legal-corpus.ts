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

import { pgTable, serial, integer, doublePrecision, text, date, timestamp, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";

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
  // ── Ingestion receipt (auditable integrity + quality signals) ──────────────
  contentHash:       text("content_hash"),                  // sha256 of normalized body
  citationCount:     integer("citation_count").default(0),  // distinct legal citations detected
  structureCoverage: integer("structure_coverage").default(0), // % chunks starting on a marker
  qualityScore:      integer("quality_score").default(0),   // 0–100 composite ingestion quality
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

// ─── Verified Legal AI — verification run ledger ─────────────────────────────
//
// An immutable audit record written for every `/api/legal-verify` run (and
// every replay). The verification engine's Gemini passes are stochastic, so we
// do NOT promise bit-exact reproducibility; instead we capture everything
// needed to (a) reconstruct exactly what was asked and how it was configured,
// (b) re-run it under pinned config and diff the result for stability, and
// (c) hold the engine to an explicit eval bar. This is the proof-of-pattern
// for turning a stochastic system into a measurable, replayable one.
//
// Table DDL + indexes live in api-server/src/lib/createIndexes.ts (same
// boot-time idempotent pattern as the corpus tables); Drizzle here is typed
// access. Writes are best-effort and MUST never break the user response.
export const legalVerifyRunsTable = pgTable("legal_verify_runs", {
  id:                serial("id").primaryKey(),
  // Public, opaque run id (crypto.randomUUID) used for replay + frontend audit.
  runId:             text("run_id").notNull(),
  // "ai" (live two-pass model) | "curated" (fallback fixture).
  source:            text("source").notNull(),
  // When this run is a replay of an earlier run, its run_id; else null.
  replayOf:          text("replay_of"),

  // ── Inputs ────────────────────────────────────────────────────────────────
  question:          text("question").notNull(),
  jurisdiction:      text("jurisdiction"),
  // sha256 over the canonical {question, jurisdiction, config} — replay identity.
  inputHash:         text("input_hash").notNull(),

  // ── Pinned config (everything needed to reproduce the call) ────────────────
  engineVersion:     text("engine_version").notNull(),
  modelId:           text("model_id").notNull(),
  draftPromptVersion:  text("draft_prompt_version").notNull(),
  verifyPromptVersion: text("verify_prompt_version").notNull(),
  draftTemperature:  doublePrecision("draft_temperature"),
  verifyTemperature: doublePrecision("verify_temperature"),

  // ── Retrieved grounding snapshot ───────────────────────────────────────────
  // [{docId, sectionRef, rank}] — the exact passages injected into pass 2.
  retrievedPassages: jsonb("retrieved_passages"),
  // sha256 over the concatenated passage bodies — detects corpus drift on replay.
  groundingHash:     text("grounding_hash"),
  passageCount:      integer("passage_count").notNull().default(0),

  // ── Raw model output (un-reconciled) ───────────────────────────────────────
  rawDraft:          jsonb("raw_draft"),
  rawVerify:         jsonb("raw_verify"),

  // ── Reconciled / calibrated result ─────────────────────────────────────────
  verdict:           text("verdict").notNull(),
  // Model self-reported confidence after deterministic caps, before calibration.
  rawConfidence:     integer("raw_confidence"),
  // Final confidence surfaced to the user (calibrated when a trustworthy fit
  // exists, else pass-through — `calibrationApplied` records which).
  confidence:        integer("confidence").notNull(),
  calibrationApplied: text("calibration_applied"), // "true" | "false" | basis note
  citationCount:        integer("citation_count").notNull().default(0),
  groundedCitationCount: integer("grounded_citation_count").notNull().default(0),
  // Normalized identifiers of the citations actually grounded to the corpus —
  // the stable replay contract (set, not just count, must match).
  groundedCitations:    jsonb("grounded_citations"),

  // sha256 over the canonical result (verdict, confidence, citations, …).
  outputHash:        text("output_hash").notNull(),

  // ── Verifiable Compliance Bundle (Invention #11) ───────────────────────────
  // Merkle root over the six labeled compliance leaves. bundlePrevRoot is the
  // prior run's root (cross-run transparency chain); bundleChainedHead binds the
  // two. Nullable for rows written before #11 shipped.
  bundleRoot:        text("bundle_root"),
  bundlePrevRoot:    text("bundle_prev_root"),
  bundleChainedHead: text("bundle_chained_head"),
  // Full VerifiableBundle (leaves + disclosure proofs + chain link) as built at
  // run time, stored as the JSON.stringify'd string. Persisting it lets an admin
  // export a multi-run "audit pack" that an auditor can re-verify offline
  // leaf-by-leaf AND chain-walk for contiguity, not just trust the stored root.
  // Every value inside is a hash/tag (no plaintext), so this is safe to persist.
  // TEXT (not JSONB) because the bundle's domain-separation prefixes embed a NUL
  // byte (e.g. "VCB-LEAF-v1\u0000") which Postgres JSONB cannot store; the escaped
  // form round-trips losslessly through TEXT. Nullable for rows written before this.
  bundle:            text("bundle"),

  latencyMs:         integer("latency_ms"),
  createdBy:         text("created_by"), // Clerk user id
  createdAt:         timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  runIdUnique: uniqueIndex("legal_verify_runs_run_id_unique").on(t.runId),
  createdIdx:  index("legal_verify_runs_created_idx").on(t.createdAt),
}));
