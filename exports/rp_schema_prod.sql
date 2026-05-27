-- Pre-seed rp_* schema on production so the publish diff has nothing to do
-- and the broken auto-generated GIN index statement becomes a no-op.
-- Run this FIRST in the prod SQL panel (Manage → Production database).
BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS rp_docs (
  id              SERIAL PRIMARY KEY,
  slug            TEXT NOT NULL,
  title           TEXT NOT NULL,
  doc_number      TEXT,
  revision        TEXT,
  effective_date  DATE,
  source_org      TEXT,
  source_url      TEXT,
  source_filename TEXT,
  page_count      INTEGER,
  char_count      INTEGER,
  ingested_at     TIMESTAMP NOT NULL DEFAULT NOW(),
  full_text       TEXT
);

CREATE TABLE IF NOT EXISTS rp_sections (
  id           SERIAL PRIMARY KEY,
  doc_id       INTEGER NOT NULL REFERENCES rp_docs(id) ON DELETE CASCADE,
  section_id   TEXT NOT NULL,
  heading_path JSONB NOT NULL,
  title        TEXT NOT NULL,
  body         TEXT NOT NULL,
  order_idx    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rp_glossary (
  id              SERIAL PRIMARY KEY,
  doc_id          INTEGER NOT NULL REFERENCES rp_docs(id) ON DELETE CASCADE,
  term            TEXT NOT NULL,
  term_normalized TEXT NOT NULL,
  definition      TEXT NOT NULL,
  kind            TEXT NOT NULL,
  source_section  TEXT,
  CONSTRAINT rp_glossary_kind_check CHECK (kind IN ('definition','acronym'))
);

CREATE UNIQUE INDEX IF NOT EXISTS rp_docs_slug_unique              ON rp_docs     (slug);
CREATE UNIQUE INDEX IF NOT EXISTS rp_sections_doc_section_unique   ON rp_sections (doc_id, section_id);
CREATE INDEX        IF NOT EXISTS rp_sections_doc_order_idx        ON rp_sections (doc_id, order_idx);
CREATE INDEX        IF NOT EXISTS rp_sections_body_tsv_gin         ON rp_sections USING GIN (to_tsvector('english', body));
CREATE UNIQUE INDEX IF NOT EXISTS rp_glossary_doc_term_kind_unique ON rp_glossary (doc_id, term_normalized, kind);
CREATE INDEX        IF NOT EXISTS rp_glossary_term_norm_idx        ON rp_glossary (term_normalized);
CREATE INDEX        IF NOT EXISTS rp_glossary_term_trgm_gin        ON rp_glossary USING GIN (term_normalized gin_trgm_ops);
CREATE INDEX        IF NOT EXISTS rp_glossary_definition_trgm_gin  ON rp_glossary USING GIN (definition      gin_trgm_ops);

COMMIT;
