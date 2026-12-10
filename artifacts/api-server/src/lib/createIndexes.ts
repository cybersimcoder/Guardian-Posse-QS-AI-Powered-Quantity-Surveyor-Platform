/**
 * Production DB index setup — runs once at startup, fully idempotent.
 *
 * Every pro-tool query does WHERE project_id = ? across 11 tables.
 * Postgres FK constraints do NOT auto-create indexes on the referencing column,
 * so without these every lookup is a full sequential scan.
 *
 * CREATE INDEX IF NOT EXISTS is additive-only — safe to run on every boot.
 */

import { pool } from "@workspace/db";
import { CRM_SALES_AI_DDL } from "../services/crmSalesAiSchema.js";
import { CONVENTION_CONTACT_LINK_DDL } from "../services/conventionContactLinkSchema.js";
import { PCM4_AUTHORITY_DDL } from "../services/pcm4CodebookAuthority.js";
import { setOTComplyProjectBindingSchemaReady } from "./otcomplyProjectBindingSchema.js";
import { GOVERNANCE_OBSERVER_TABLES } from "../services/governanceObserverSchema.js";

// Idempotent table DDL for new features that ship without a formal migration.
// CREATE TABLE IF NOT EXISTS is safe on every boot — additive only.
const TABLES: { name: string; ddl: string }[] = [
  ...GOVERNANCE_OBSERVER_TABLES,
  { name: "pcm4_codebook_authorities", ddl: PCM4_AUTHORITY_DDL },
  {
    name: "regulatory_calculation_runs",
    ddl: `CREATE TABLE IF NOT EXISTS regulatory_calculation_runs (
      run_id UUID PRIMARY KEY,
      actor_email TEXT NOT NULL,
      idempotency_key UUID NOT NULL,
      calculation_version TEXT NOT NULL,
      status TEXT NOT NULL,
      context_canonical TEXT NOT NULL,
      input_canonical TEXT NOT NULL,
      output_canonical TEXT NOT NULL,
      context_hash TEXT NOT NULL,
      input_hash TEXT NOT NULL,
      output_hash TEXT NOT NULL,
      request_hash TEXT NOT NULL,
      receipt_digest TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL,
      CONSTRAINT regulatory_calculation_runs_owner_idempotency_uq UNIQUE (actor_email, idempotency_key)
    )`,
  },
  {
    name: "bartrbarn_governance_receipts",
    ddl: `CREATE TABLE IF NOT EXISTS bartrbarn_governance_receipts (
      id SERIAL PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      trade_id TEXT NOT NULL,
      event_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      trade_state TEXT NOT NULL,
      item_fingerprint TEXT NOT NULL,
      valuation_snapshot_hash TEXT,
      receipt_id TEXT NOT NULL,
      payload_sha256 TEXT NOT NULL,
      body_sha256 TEXT NOT NULL,
      receipt_tag TEXT NOT NULL,
      prev_receipt_tag TEXT,
      signer_key_id TEXT NOT NULL,
      signer_service TEXT NOT NULL,
      issued_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
  },
  {
    // Auth OTP codes — DB-backed so a code minted on one autoscale instance is
    // verifiable on any other. Codes are stored hashed (sha256); TTL + resend
    // cooldown + attempt lock are enforced in routes/auth.ts. Schema
    // source-of-truth: lib/db/src/schema/projects.ts (otpCodesTable).
    name: "auth_otp",
    ddl: `CREATE TABLE IF NOT EXISTS auth_otp (
      email        TEXT PRIMARY KEY,
      code_hash    TEXT NOT NULL,
      expires_at   TIMESTAMP NOT NULL,
      attempts     INTEGER NOT NULL DEFAULT 0,
      last_sent_at TIMESTAMP NOT NULL DEFAULT NOW(),
      created_at   TIMESTAMP NOT NULL DEFAULT NOW()
    )`,
  },
  {
    // Per-owner bookmark on an aggregated job. Schema source-of-truth in
    // lib/db/src/schema/recruiting.ts (recruitingSavedJobsTable). Unique
    // (owner_key, agg_job_id) backs ON CONFLICT DO NOTHING for idempotent
    // POSTs. ON DELETE CASCADE so removing the underlying aggregated job
    // cleans up bookmarks automatically.
    name: "recruiting_saved_jobs",
    ddl: `CREATE TABLE IF NOT EXISTS recruiting_saved_jobs (
      id          SERIAL PRIMARY KEY,
      owner_key   TEXT NOT NULL,
      agg_job_id  INTEGER NOT NULL REFERENCES recruiting_aggregated_jobs(id) ON DELETE CASCADE,
      notes       TEXT,
      saved_at    TIMESTAMP NOT NULL DEFAULT NOW(),
      CONSTRAINT recruiting_saved_jobs_owner_job_unique UNIQUE (owner_key, agg_job_id)
    )`,
  },
  {
    name: "recruiter_calls",
    ddl: `CREATE TABLE IF NOT EXISTS recruiter_calls (
      id              SERIAL PRIMARY KEY,
      contact_id      INTEGER REFERENCES recruiting_contacts(id),
      sequence_id     INTEGER,
      twilio_call_sid TEXT,
      direction       TEXT NOT NULL DEFAULT 'outbound',
      status          TEXT NOT NULL DEFAULT 'queued',
      from_number     TEXT,
      to_number       TEXT NOT NULL,
      started_at      TIMESTAMP,
      answered_at     TIMESTAMP,
      ended_at        TIMESTAMP,
      duration_sec    INTEGER,
      recording_url   TEXT,
      recording_sid   TEXT,
      transcript      JSONB,
      ai_summary      TEXT,
      opener_script   TEXT NOT NULL,
      opener_audio    BYTEA,
      voice_id        TEXT,
      voice_provider  TEXT,
      created_by      TEXT,
      created_at      TIMESTAMP NOT NULL DEFAULT NOW()
    )`,
  },
  {
    // Job-board application audit log for /recruiting/me/resume/job-matches/:jobKey/submit.
    // Schema source-of-truth lives in lib/db/src/schema/recruiting.ts
    // (recruitingJobApplicationsTable). This bootstrap mirrors that
    // shape so a freshly-provisioned env doesn't fail at runtime if
    // drizzle push hasn't been run. The UNIQUE constraint backs the
    // ON CONFLICT DO NOTHING used by /submit for atomic idempotency.
    name: "recruiting_job_applications",
    ddl: `CREATE TABLE IF NOT EXISTS recruiting_job_applications (
      id                SERIAL PRIMARY KEY,
      owner_key         TEXT NOT NULL,
      source            TEXT NOT NULL,
      external_id       TEXT NOT NULL,
      job_title         TEXT NOT NULL,
      company_name      TEXT NOT NULL,
      location          TEXT,
      apply_url         TEXT NOT NULL,
      fit_score         INTEGER,
      resume_filename   TEXT,
      candidate_email   TEXT,
      candidate_name    TEXT,
      notes             TEXT,
      status            TEXT NOT NULL DEFAULT 'queued',
      email_message_id  TEXT,
      email_error       TEXT,
      created_at        TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at        TIMESTAMP NOT NULL DEFAULT NOW(),
      CONSTRAINT recruiting_job_applications_owner_source_ext_unique
        UNIQUE (owner_key, source, external_id)
    )`,
  },
  {
    name: "qs_project_calc_pins",
    ddl: `CREATE TABLE IF NOT EXISTS qs_project_calc_pins (
      id          SERIAL PRIMARY KEY,
      project_id  INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,
      calc_path   TEXT    NOT NULL,
      label       TEXT,
      sort_order  INTEGER NOT NULL DEFAULT 0,
      pinned_by   TEXT,
      pinned_at   TIMESTAMP NOT NULL DEFAULT NOW()
    )`,
  },
  // Leads table: enforce unique email at the DB level so `ON CONFLICT (email)`
  // in /leads and /kojie-gate/claim is valid. Existing duplicates (if any) are
  // collapsed to the lowest id before the unique index is built. Idempotent.
  {
    name: "leads_email_dedup",
    ddl: `DELETE FROM leads a USING leads b WHERE a.id > b.id AND lower(a.email) = lower(b.email)`,
  },
  {
    name: "leads_email_drop_old_nonunique",
    ddl: `DROP INDEX IF EXISTS leads_email_idx`,
  },
  {
    name: "leads_email_unique",
    ddl: `CREATE UNIQUE INDEX IF NOT EXISTS leads_email_unique ON leads (email)`,
  },
  {
    name: "kojie_gate_pairs",
    ddl: `CREATE TABLE IF NOT EXISTS kojie_gate_pairs (
      id                SERIAL PRIMARY KEY,
      username_lower    TEXT    NOT NULL,
      email_lower       TEXT    NOT NULL,
      username_display  TEXT    NOT NULL,
      email_display     TEXT    NOT NULL,
      welcome_sent_at   TIMESTAMP,
      welcome_error     TEXT,
      claimed_at        TIMESTAMP NOT NULL DEFAULT NOW(),
      last_seen_at      TIMESTAMP NOT NULL DEFAULT NOW(),
      ip_hash           TEXT,
      user_agent        TEXT,
      referrer          TEXT,
      utm_source        TEXT
    )`,
  },
  // Calculator workflow kits — curated bundles of calculators (v1: no
  // progression; v2 will layer per-project step state on top).
  {
    name: "qs_calc_workflows",
    ddl: `CREATE TABLE IF NOT EXISTS qs_calc_workflows (
      id           SERIAL PRIMARY KEY,
      slug         TEXT    NOT NULL,
      name         TEXT    NOT NULL,
      description  TEXT    NOT NULL DEFAULT '',
      discipline   TEXT    NOT NULL DEFAULT '',
      is_seed      BOOLEAN NOT NULL DEFAULT FALSE,
      created_by   TEXT,
      created_at   TIMESTAMP NOT NULL DEFAULT NOW()
    )`,
  },
  {
    name: "qs_calc_workflow_steps",
    ddl: `CREATE TABLE IF NOT EXISTS qs_calc_workflow_steps (
      id           SERIAL PRIMARY KEY,
      workflow_id  INTEGER NOT NULL REFERENCES qs_calc_workflows(id) ON DELETE CASCADE,
      calc_path    TEXT    NOT NULL,
      label        TEXT,
      notes        TEXT,
      sort_order   INTEGER NOT NULL DEFAULT 0
    )`,
  },
  {
    name: "qs_project_workflows",
    ddl: `CREATE TABLE IF NOT EXISTS qs_project_workflows (
      id           SERIAL PRIMARY KEY,
      project_id   INTEGER NOT NULL REFERENCES qs_projects(id)       ON DELETE CASCADE,
      workflow_id  INTEGER NOT NULL REFERENCES qs_calc_workflows(id) ON DELETE CASCADE,
      attached_by  TEXT,
      attached_at  TIMESTAMP NOT NULL DEFAULT NOW(),
      sort_order   INTEGER NOT NULL DEFAULT 0
    )`,
  },
  // Calculator phase tags — maps /calc/* paths to project phase_types used
  // in qs_project_phases. Untagged calcs are silently excluded from phase-
  // relevant recommendations (HONESTY rule — no faked relevance).
  {
    name: "qs_calc_phase_tags",
    ddl: `CREATE TABLE IF NOT EXISTS qs_calc_phase_tags (
      id          SERIAL PRIMARY KEY,
      calc_path   TEXT    NOT NULL,
      phase_type  TEXT    NOT NULL,
      weight      INTEGER NOT NULL DEFAULT 50,
      is_seed     BOOLEAN NOT NULL DEFAULT FALSE,
      created_by  TEXT,
      created_at  TIMESTAMP NOT NULL DEFAULT NOW()
    )`,
  },
  // ── Variation Agreement Request (VAR) ingestor — Phase A ──────────────────
  // See lib/db/src/schema/projects.ts for the drizzle definitions and the
  // design rationale. Rate card must be created before qs_variation_labor
  // because the labor table FKs into it (rate_card_id, ON DELETE SET NULL).
  {
    name: "qs_labor_rate_card",
    ddl: `CREATE TABLE IF NOT EXISTS qs_labor_rate_card (
      id                SERIAL PRIMARY KEY,
      project_id        INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,
      craft             TEXT    NOT NULL,
      rate_type         TEXT    NOT NULL DEFAULT 'merit',
      base_rate         DOUBLE PRECISION NOT NULL DEFAULT 0,
      burden_pct        DOUBLE PRECISION NOT NULL DEFAULT 0,
      fringe_pct        DOUBLE PRECISION NOT NULL DEFAULT 0,
      effective_date    DATE    NOT NULL,
      wage_decision_ref TEXT    NOT NULL DEFAULT '',
      county            TEXT    NOT NULL DEFAULT '',
      notes             TEXT    NOT NULL DEFAULT '',
      created_at        TIMESTAMP NOT NULL DEFAULT NOW(),
      CONSTRAINT qs_labor_rate_card_type_check
        CHECK (rate_type IN ('merit','davis_bacon'))
    )`,
  },
  {
    name: "qs_variations",
    ddl: `CREATE TABLE IF NOT EXISTS qs_variations (
      id                    SERIAL PRIMARY KEY,
      project_id            INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,
      var_ref               TEXT    NOT NULL,
      title                 TEXT    NOT NULL,
      description           TEXT    NOT NULL DEFAULT '',
      contractor_ref        TEXT    NOT NULL DEFAULT '',
      submitted_by          TEXT    NOT NULL DEFAULT '',
      basis_of_claim        TEXT    NOT NULL DEFAULT '',
      status                TEXT    NOT NULL DEFAULT 'draft',
      total_labor           DOUBLE PRECISION NOT NULL DEFAULT 0,
      total_materials       DOUBLE PRECISION NOT NULL DEFAULT 0,
      total_other           DOUBLE PRECISION NOT NULL DEFAULT 0,
      total_cost            DOUBLE PRECISION NOT NULL DEFAULT 0,
      schedule_impact_days  INTEGER NOT NULL DEFAULT 0,
      linked_change_log_id  INTEGER REFERENCES qs_change_log(id) ON DELETE SET NULL,
      date_submitted        DATE,
      date_decided          DATE,
      decided_by            TEXT,
      notes                 TEXT    NOT NULL DEFAULT '',
      created_at            TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at            TIMESTAMP NOT NULL DEFAULT NOW(),
      CONSTRAINT qs_variations_status_check
        CHECK (status IN ('draft','submitted','under-review','approved','rejected','withdrawn'))
    )`,
  },
  {
    name: "qs_variation_labor",
    ddl: `CREATE TABLE IF NOT EXISTS qs_variation_labor (
      id           SERIAL PRIMARY KEY,
      variation_id INTEGER NOT NULL REFERENCES qs_variations(id) ON DELETE CASCADE,
      craft        TEXT    NOT NULL,
      rate_type    TEXT    NOT NULL DEFAULT 'merit',
      rate_card_id INTEGER REFERENCES qs_labor_rate_card(id) ON DELETE SET NULL,
      hours        DOUBLE PRECISION NOT NULL DEFAULT 0,
      base_rate    DOUBLE PRECISION NOT NULL DEFAULT 0,
      burden_pct   DOUBLE PRECISION NOT NULL DEFAULT 0,
      ot_factor    DOUBLE PRECISION NOT NULL DEFAULT 1,
      line_total   DOUBLE PRECISION NOT NULL DEFAULT 0,
      notes        TEXT    NOT NULL DEFAULT '',
      CONSTRAINT qs_variation_labor_rate_type_check
        CHECK (rate_type IN ('merit','davis_bacon'))
    )`,
  },
  {
    name: "qs_variation_materials",
    ddl: `CREATE TABLE IF NOT EXISTS qs_variation_materials (
      id           SERIAL PRIMARY KEY,
      variation_id INTEGER NOT NULL REFERENCES qs_variations(id) ON DELETE CASCADE,
      description  TEXT    NOT NULL,
      qty          DOUBLE PRECISION NOT NULL DEFAULT 0,
      unit         TEXT    NOT NULL DEFAULT 'ea',
      unit_cost    DOUBLE PRECISION NOT NULL DEFAULT 0,
      markup_pct   DOUBLE PRECISION NOT NULL DEFAULT 0,
      line_total   DOUBLE PRECISION NOT NULL DEFAULT 0,
      notes        TEXT    NOT NULL DEFAULT ''
    )`,
  },
  {
    name: "qs_variation_other",
    ddl: `CREATE TABLE IF NOT EXISTS qs_variation_other (
      id           SERIAL PRIMARY KEY,
      variation_id INTEGER NOT NULL REFERENCES qs_variations(id) ON DELETE CASCADE,
      kind         TEXT    NOT NULL,
      description  TEXT    NOT NULL,
      qty          DOUBLE PRECISION NOT NULL DEFAULT 1,
      unit         TEXT    NOT NULL DEFAULT 'ls',
      unit_cost    DOUBLE PRECISION NOT NULL DEFAULT 0,
      markup_pct   DOUBLE PRECISION NOT NULL DEFAULT 0,
      line_total   DOUBLE PRECISION NOT NULL DEFAULT 0,
      notes        TEXT    NOT NULL DEFAULT '',
      CONSTRAINT qs_variation_other_kind_check
        CHECK (kind IN ('equipment','subcontract','overhead','profit','other'))
    )`,
  },
  // ── Radiation Protection knowledge corpus ────────────────────────────────
  // Source-of-truth drizzle schema lives in lib/db/src/schema/rp.ts; this
  // bootstrap mirrors it so the /rp/* endpoints work on a freshly
  // provisioned env without a separate migration step. Ingested via
  // artifacts/api-server/scripts/ingest-rp-doc.ts (one-shot, idempotent).
  {
    name: "rp_docs",
    ddl: `CREATE TABLE IF NOT EXISTS rp_docs (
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
    )`,
  },
  {
    name: "rp_sections",
    ddl: `CREATE TABLE IF NOT EXISTS rp_sections (
      id           SERIAL PRIMARY KEY,
      doc_id       INTEGER NOT NULL REFERENCES rp_docs(id) ON DELETE CASCADE,
      section_id   TEXT NOT NULL,
      heading_path JSONB NOT NULL,
      title        TEXT NOT NULL,
      body         TEXT NOT NULL,
      order_idx    INTEGER NOT NULL
    )`,
  },
  {
    name: "rp_glossary",
    ddl: `CREATE TABLE IF NOT EXISTS rp_glossary (
      id              SERIAL PRIMARY KEY,
      doc_id          INTEGER NOT NULL REFERENCES rp_docs(id) ON DELETE CASCADE,
      term            TEXT NOT NULL,
      term_normalized TEXT NOT NULL,
      definition      TEXT NOT NULL,
      kind            TEXT NOT NULL,
      source_section  TEXT,
      CONSTRAINT rp_glossary_kind_check CHECK (kind IN ('definition','acronym'))
    )`,
  },
  {
    // Verified Legal AI knowledgebase — uploaded authority. Schema source-of-
    // truth in lib/db/src/schema/legal-corpus.ts. Retrieval-grounding corpus
    // for the two-pass verification engine.
    name: "legal_corpus_docs",
    ddl: `CREATE TABLE IF NOT EXISTS legal_corpus_docs (
      id              SERIAL PRIMARY KEY,
      slug            TEXT NOT NULL,
      title           TEXT NOT NULL,
      citation        TEXT,
      authority_type  TEXT,
      jurisdiction    TEXT,
      court           TEXT,
      effective_date  DATE,
      good_law_status TEXT NOT NULL DEFAULT 'good',
      source_url      TEXT,
      source_filename TEXT,
      char_count      INTEGER,
      content_hash       TEXT,
      citation_count     INTEGER DEFAULT 0,
      structure_coverage INTEGER DEFAULT 0,
      quality_score      INTEGER DEFAULT 0,
      uploaded_by     TEXT,
      created_at      TIMESTAMP NOT NULL DEFAULT NOW()
    )`,
  },
  {
    name: "legal_corpus_sections",
    ddl: `CREATE TABLE IF NOT EXISTS legal_corpus_sections (
      id          SERIAL PRIMARY KEY,
      doc_id      INTEGER NOT NULL REFERENCES legal_corpus_docs(id) ON DELETE CASCADE,
      section_ref TEXT NOT NULL,
      heading     TEXT,
      body        TEXT NOT NULL,
      order_idx   INTEGER NOT NULL
    )`,
  },
  {
    // Verified Legal AI — verification run ledger. Schema source-of-truth in
    // lib/db/src/schema/legal-corpus.ts (legalVerifyRunsTable). Immutable audit
    // record per /api/legal-verify run (and replay). Best-effort writes; a
    // ledger failure must never break the user response.
    name: "legal_verify_runs",
    ddl: `CREATE TABLE IF NOT EXISTS legal_verify_runs (
      id                    SERIAL PRIMARY KEY,
      run_id                TEXT NOT NULL,
      source                TEXT NOT NULL,
      replay_of             TEXT,
      question              TEXT NOT NULL,
      jurisdiction          TEXT,
      input_hash            TEXT NOT NULL,
      engine_version        TEXT NOT NULL,
      model_id              TEXT NOT NULL,
      draft_prompt_version  TEXT NOT NULL,
      verify_prompt_version TEXT NOT NULL,
      draft_temperature     DOUBLE PRECISION,
      verify_temperature    DOUBLE PRECISION,
      retrieved_passages    JSONB,
      grounding_hash        TEXT,
      passage_count         INTEGER NOT NULL DEFAULT 0,
      raw_draft             JSONB,
      raw_verify            JSONB,
      verdict               TEXT NOT NULL,
      raw_confidence        INTEGER,
      confidence            INTEGER NOT NULL,
      calibration_applied   TEXT,
      citation_count          INTEGER NOT NULL DEFAULT 0,
      grounded_citation_count INTEGER NOT NULL DEFAULT 0,
      grounded_citations    JSONB,
      output_hash           TEXT NOT NULL,
      latency_ms            INTEGER,
      created_by            TEXT,
      created_at            TIMESTAMP NOT NULL DEFAULT NOW()
    )`,
  },
  {
    // VeriGate device keys — per-device API keys issued by the provisioner.
    // key_id is the public identifier ("vgk_<8hex>"); key_hash is SHA-256 of
    // the secret (which is shown ONCE and never stored). source_node is the
    // 32-hex device identity written into the generated C header. stream_seed
    // seeds the VERIGATE_STREAM_SEED #define. revoked_at IS NULL = active.
    name: "verigate_device_keys",
    ddl: `CREATE TABLE IF NOT EXISTS verigate_device_keys (
      id            SERIAL PRIMARY KEY,
      key_id        TEXT        NOT NULL,
      key_hash      TEXT        NOT NULL,
      source_node   TEXT        NOT NULL,
      stream_seed   BIGINT      NOT NULL,
      label         TEXT        NOT NULL,
      email         TEXT        NOT NULL,
      issued_by     TEXT,
      revoked_at    TIMESTAMP,
      last_seen_at  TIMESTAMP,
      receipt_count INTEGER     NOT NULL DEFAULT 0,
      created_at    TIMESTAMP   NOT NULL DEFAULT NOW(),
      CONSTRAINT verigate_device_keys_key_id_unique     UNIQUE (key_id),
      CONSTRAINT verigate_device_keys_source_node_unique UNIQUE (source_node)
    )`,
  },
  // ── FAM-KEV: CISA KEV catalog + control mapping + POA&M drafts ────────────
  {
    name: "kev_catalog",
    ddl: `CREATE TABLE IF NOT EXISTS kev_catalog (
      id                SERIAL      PRIMARY KEY,
      cve_id            TEXT        NOT NULL UNIQUE,
      vendor_project    TEXT,
      product           TEXT,
      vuln_name         TEXT,
      date_added        DATE,
      short_description TEXT,
      required_action   TEXT,
      due_date          DATE,
      known_ransomware  BOOLEAN     NOT NULL DEFAULT false,
      notes             TEXT,
      cvss_score        NUMERIC(4,1),
      fetched_at        TIMESTAMP   NOT NULL DEFAULT NOW()
    )`,
  },
  {
    name: "kev_control_map",
    ddl: `CREATE TABLE IF NOT EXISTS kev_control_map (
      id           SERIAL    PRIMARY KEY,
      cve_id       TEXT      NOT NULL REFERENCES kev_catalog(cve_id) ON DELETE CASCADE,
      framework    TEXT      NOT NULL,
      control_id   TEXT      NOT NULL,
      control_name TEXT,
      severity     TEXT      NOT NULL DEFAULT 'medium',
      created_at   TIMESTAMP NOT NULL DEFAULT NOW(),
      CONSTRAINT kev_control_map_unique UNIQUE (cve_id, framework, control_id)
    )`,
  },
  {
    name: "kev_poam_drafts",
    ddl: `CREATE TABLE IF NOT EXISTS kev_poam_drafts (
      id                SERIAL      PRIMARY KEY,
      project_id        INTEGER     NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,
      cve_id            TEXT        NOT NULL,
      title             TEXT        NOT NULL,
      description       TEXT,
      controls_affected JSONB       NOT NULL DEFAULT '[]',
      cvss_score        NUMERIC(4,1),
      required_action   TEXT,
      due_date          DATE,
      status            TEXT        NOT NULL DEFAULT 'open',
      receipt_hash      TEXT,
      created_at        TIMESTAMP   NOT NULL DEFAULT NOW(),
      updated_at        TIMESTAMP   NOT NULL DEFAULT NOW()
    )`,
  },
  // ── Scorecard permalinks (living compliance posture URLs) ─────────────────
  {
    name: "scorecard_tokens",
    ddl: `CREATE TABLE IF NOT EXISTS scorecard_tokens (
      id            SERIAL    PRIMARY KEY,
      token         TEXT      NOT NULL UNIQUE,
      user_id       TEXT      NOT NULL,
      project_id    INTEGER   REFERENCES qs_projects(id) ON DELETE SET NULL,
      label         TEXT,
      last_snapshot JSONB,
      receipt_hash  TEXT,
      created_at    TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at    TIMESTAMP NOT NULL DEFAULT NOW()
    )`,
  },
  // ── AI Governance Attestation badges (FAM-ATB) ────────────────────────────
  {
    name: "attestation_receipts",
    ddl: `CREATE TABLE IF NOT EXISTS attestation_receipts (
      id               SERIAL    PRIMARY KEY,
      receipt_id       TEXT      NOT NULL UNIQUE,
      user_id          TEXT      NOT NULL,
      project_id       INTEGER   REFERENCES qs_projects(id) ON DELETE SET NULL,
      gates_passed     JSONB     NOT NULL DEFAULT '[]',
      posture_snapshot JSONB,
      issued_at        TIMESTAMP NOT NULL DEFAULT NOW(),
      expires_at       TIMESTAMP,
      revoked_at       TIMESTAMP,
      revoke_reason    TEXT,
      receipt_hash     TEXT
    )`,
  },
  // ── CRM Work Orders & Change Orders ──────────────────────────────────────
  { name: "crm_sales_ai_runs", ddl: CRM_SALES_AI_DDL },
  { name: "convention_contact_links", ddl: CONVENTION_CONTACT_LINK_DDL },
  { name: "crm_sales_ai_runs_owner_contact_idx", ddl: "CREATE INDEX IF NOT EXISTS crm_sales_ai_runs_owner_contact_idx ON crm_sales_ai_runs(owner_key, contact_id, id DESC)" },
  {
    name: "crm_work_orders",
    ddl: `CREATE TABLE IF NOT EXISTS crm_work_orders (
      id                  SERIAL PRIMARY KEY,
      contact_id          INTEGER NOT NULL REFERENCES crm_contacts(id) ON DELETE CASCADE,
      deal_id             INTEGER REFERENCES crm_deals(id) ON DELETE SET NULL,
      title               TEXT NOT NULL,
      description         TEXT,
      type                TEXT NOT NULL DEFAULT 'implementation',
      priority            TEXT NOT NULL DEFAULT 'medium',
      status              TEXT NOT NULL DEFAULT 'draft',
      assignee            TEXT,
      estimated_hours     REAL,
      actual_hours        REAL,
      due_date            TEXT,
      baseline_hash       TEXT,
      current_hash        TEXT,
      change_order_count  INTEGER NOT NULL DEFAULT 0,
      crta_receipt_hash   TEXT,
      created_at          TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at          TIMESTAMP NOT NULL DEFAULT NOW()
    )`,
  },
  {
    name: "crm_change_orders",
    ddl: `CREATE TABLE IF NOT EXISTS crm_change_orders (
      id                  SERIAL PRIMARY KEY,
      work_order_id       INTEGER NOT NULL REFERENCES crm_work_orders(id) ON DELETE CASCADE,
      sequence_number     INTEGER NOT NULL DEFAULT 1,
      change_type         TEXT NOT NULL DEFAULT 'scope',
      title               TEXT NOT NULL,
      description         TEXT NOT NULL,
      justification       TEXT,
      impact_assessment   TEXT,
      previous_baseline   JSONB,
      new_baseline        JSONB,
      status              TEXT NOT NULL DEFAULT 'proposed',
      approved_by         TEXT,
      approved_at         TIMESTAMP,
      implemented_at      TIMESTAMP,
      prev_receipt_hash   TEXT,
      crta_receipt_hash   TEXT,
      gov_co_sig          TEXT,
      chain_position      INTEGER NOT NULL DEFAULT 0,
      created_at          TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at          TIMESTAMP NOT NULL DEFAULT NOW()
    )`,
  },
  // ── CRM Meetings ──────────────────────────────────────────────────────────
  {
    name: "crm_meetings",
    ddl: `CREATE TABLE IF NOT EXISTS crm_meetings (
      id                  SERIAL PRIMARY KEY,
      contact_id          INTEGER REFERENCES crm_contacts(id) ON DELETE SET NULL,
      deal_id             INTEGER REFERENCES crm_deals(id) ON DELETE SET NULL,
      work_order_id       INTEGER REFERENCES crm_work_orders(id) ON DELETE SET NULL,
      title               TEXT NOT NULL,
      meeting_type        TEXT NOT NULL DEFAULT 'meeting',
      held_at             TIMESTAMP NOT NULL,
      duration_minutes    INTEGER,
      attendees           TEXT,
      location            TEXT,
      notes               TEXT,
      transcript_text     TEXT,
      transcript_file_key TEXT,
      transcript_filename TEXT,
      outcome             TEXT,
      follow_up_required  BOOLEAN DEFAULT false,
      crta_receipt_hash   TEXT,
      created_at          TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at          TIMESTAMP NOT NULL DEFAULT NOW()
    )`,
  },

  // ── CRM Client Communications ─────────────────────────────────────────────
  {
    name: "crm_communications",
    ddl: `CREATE TABLE IF NOT EXISTS crm_communications (
      id               SERIAL PRIMARY KEY,
      work_order_id    INTEGER NOT NULL REFERENCES crm_work_orders(id) ON DELETE CASCADE,
      change_order_id  INTEGER REFERENCES crm_change_orders(id) ON DELETE SET NULL,
      contact_id       INTEGER REFERENCES crm_contacts(id) ON DELETE SET NULL,
      comm_type        TEXT NOT NULL DEFAULT 'notification',
      direction        TEXT NOT NULL DEFAULT 'outbound',
      subject          TEXT NOT NULL,
      body             TEXT NOT NULL,
      document_type    TEXT,
      generated_by     TEXT NOT NULL DEFAULT 'manual',
      sent_to          TEXT,
      sent_by          TEXT NOT NULL DEFAULT 'Guardian Posse',
      effective_date   TEXT,
      reference_number TEXT,
      acknowledged_at  TIMESTAMP,
      crta_receipt_hash TEXT,
      created_at       TIMESTAMP NOT NULL DEFAULT NOW()
    )`,
  },
  // ── CMMC Evidence Registry ─────────────────────────────────────────────────
  // Schema source-of-truth: lib/db/src/schema/projects.ts
  // (cmmcEvidenceArtifactsTable / cmmcEvidenceLinksTable)
  {
    // CMMC Evidence Artifacts — one row per uploaded or OTComply-sourced artifact.
    // object_path is nullable (absent for OTComply-only captures) and never returned
    // to API callers. TIMESTAMPTZ used throughout for unambiguous ordering.
    name: "cmmc_evidence_artifacts",
    ddl: `CREATE TABLE IF NOT EXISTS cmmc_evidence_artifacts (
      id                TEXT PRIMARY KEY,
      project_id        INTEGER REFERENCES qs_projects(id) ON DELETE SET NULL,
      owner_email       TEXT NOT NULL,
      source_type       TEXT NOT NULL DEFAULT 'manual',
      source_record_id  TEXT,
      original_filename TEXT NOT NULL,
      mime_type         TEXT NOT NULL,
      size_bytes        INTEGER NOT NULL DEFAULT 0,
      object_path       TEXT,
      object_generation TEXT,
      sha256            TEXT NOT NULL,
      description       TEXT NOT NULL DEFAULT '',
      receipt_id        TEXT,
      receipt_tag       TEXT,
      receipt_prev_tag  TEXT,
      receipt_ts        TEXT,
      otcomply_delivery JSONB,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
  },
  {
    // Project-scoped OTComply destination. This is ordered after the CMMC
    // evidence table, and relies on the shared qs_projects base table already
    // provisioned by the workspace DB schema.
    name: "otcomply_project_bindings",
    ddl: `CREATE TABLE IF NOT EXISTS otcomply_project_bindings (
      id         SERIAL PRIMARY KEY,
      project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,
      client_id  VARCHAR(128) NOT NULL,
      updated_by TEXT NOT NULL,
      locked_at  TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
  },
  {
    // Safe additive upgrade for an installation that created the table before
    // the send-lock column was introduced.
    name: "otcomply_project_bindings.locked_at",
    ddl: `ALTER TABLE otcomply_project_bindings ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ`,
  },
  {
    name: "cmmc_evidence_artifacts.object_generation",
    ddl: `ALTER TABLE cmmc_evidence_artifacts ADD COLUMN IF NOT EXISTS object_generation TEXT`,
  },
  {
    name: "cmmc_evidence_artifacts.otcomply_delivery",
    ddl: `ALTER TABLE cmmc_evidence_artifacts ADD COLUMN IF NOT EXISTS otcomply_delivery JSONB`,
  },
  {
    // CMMC Evidence Links — N:M between artifacts and CMMC L2 control IDs.
    // TIMESTAMPTZ on reviewed_at / created_at.
    name: "cmmc_evidence_links",
    ddl: `CREATE TABLE IF NOT EXISTS cmmc_evidence_links (
      id           SERIAL PRIMARY KEY,
      artifact_id  TEXT NOT NULL REFERENCES cmmc_evidence_artifacts(id) ON DELETE CASCADE,
      framework    TEXT NOT NULL DEFAULT 'cmmc-l2',
      control_id   TEXT NOT NULL,
      mapping_type TEXT NOT NULL DEFAULT 'manual',
      confidence   DOUBLE PRECISION NOT NULL DEFAULT 1.0,
      proposed_by  TEXT NOT NULL,
      state        TEXT NOT NULL DEFAULT 'suggested',
      rationale    TEXT NOT NULL DEFAULT '',
      reviewed_by  TEXT,
      reviewed_at  TIMESTAMPTZ,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT cmmc_el_artifact_control_unique UNIQUE (artifact_id, control_id)
    )`,
  },
  {
    name: "cmmc_ea_owner_idx",
    ddl: `CREATE INDEX IF NOT EXISTS cmmc_ea_owner_idx ON cmmc_evidence_artifacts (owner_email)`,
  },
  {
    name: "otcomply_project_bindings_project_unique",
    ddl: `CREATE UNIQUE INDEX IF NOT EXISTS otcomply_project_bindings_project_unique
          ON otcomply_project_bindings (project_id)`,
  },
  {
    name: "cmmc_ea_project_idx",
    ddl: `CREATE INDEX IF NOT EXISTS cmmc_ea_project_idx ON cmmc_evidence_artifacts (project_id)`,
  },
  {
    name: "cmmc_ea_source_idx",
    ddl: `CREATE INDEX IF NOT EXISTS cmmc_ea_source_idx ON cmmc_evidence_artifacts (source_type, source_record_id)`,
  },
  {
    // Replace the former global OTComply constraint with a tenant-scoped key.
    name: "cmmc_ea_otcomply_source_unique.legacy_drop",
    ddl: `DROP INDEX IF EXISTS cmmc_ea_otcomply_source_unique`,
  },
  {
    name: "cmmc_ea_collector_source_unique.legacy_drop",
    ddl: `DROP INDEX IF EXISTS cmmc_ea_collector_source_unique`,
  },
  {
    // Database-enforced tenant/source idempotency for concurrent projections.
    name: "cmmc_ea_otcomply_tenant_source_unique",
    ddl: `CREATE UNIQUE INDEX IF NOT EXISTS cmmc_ea_otcomply_tenant_source_unique
          ON cmmc_evidence_artifacts (owner_email, source_type, source_record_id)
          WHERE source_type = 'otcomply' AND source_record_id IS NOT NULL`,
  },
  {
    name: "cmmc_ea_collector_tenant_source_unique",
    ddl: `CREATE UNIQUE INDEX IF NOT EXISTS cmmc_ea_collector_tenant_source_unique
          ON cmmc_evidence_artifacts (owner_email, source_type, source_record_id)
          WHERE source_type = 'collector' AND source_record_id IS NOT NULL`,
  },
  {
    // VeriGate projections are idempotent within an evidence tenant while the
    // same authoritative run may be reviewed independently by another tenant.
    name: "cmmc_ea_verigate_source_unique",
    ddl: `CREATE UNIQUE INDEX IF NOT EXISTS cmmc_ea_verigate_source_unique
          ON cmmc_evidence_artifacts (owner_email, source_type, source_record_id)
          WHERE source_type = 'verigate' AND source_record_id IS NOT NULL`,
  },
  {
    name: "bartrbarn_receipts_tenant_event_unique",
    ddl: `CREATE UNIQUE INDEX IF NOT EXISTS bartrbarn_receipts_tenant_event_unique
          ON bartrbarn_governance_receipts (tenant_id, event_id)`,
  },
  {
    name: "bartrbarn_receipts_tenant_tag_unique",
    ddl: `CREATE UNIQUE INDEX IF NOT EXISTS bartrbarn_receipts_tenant_tag_unique
          ON bartrbarn_governance_receipts (tenant_id, receipt_tag)`,
  },
  {
    name: "bartrbarn_receipts_trade_chain_idx",
    ddl: `CREATE INDEX IF NOT EXISTS bartrbarn_receipts_trade_chain_idx
          ON bartrbarn_governance_receipts (tenant_id, trade_id, id DESC)`,
  },
  {
    name: "cmmc_el_control_idx",
    ddl: `CREATE INDEX IF NOT EXISTS cmmc_el_control_idx ON cmmc_evidence_links (control_id)`,
  },
  {
    name: "cmmc_el_state_idx",
    ddl: `CREATE INDEX IF NOT EXISTS cmmc_el_state_idx ON cmmc_evidence_links (state)`,
  },
  {
    name: "cmmc_policy_documents",
    ddl: `CREATE TABLE IF NOT EXISTS cmmc_policy_documents (
      id                TEXT PRIMARY KEY,
      owner_email       TEXT NOT NULL,
      project_id        INTEGER REFERENCES qs_projects(id) ON DELETE SET NULL,
      scope_key         TEXT NOT NULL,
      policy_key        TEXT NOT NULL,
      cm_plan_ref       TEXT NOT NULL,
      title             TEXT NOT NULL,
      version           TEXT NOT NULL DEFAULT '0.1',
      content           TEXT NOT NULL,
      control_ids       TEXT[] NOT NULL,
      content_sha256    TEXT NOT NULL,
      status            TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'pending_review', 'approved', 'rejected', 'superseded')),
      created_by        TEXT NOT NULL,
      submitted_by      TEXT,
      submitted_at      TIMESTAMPTZ,
      reviewed_by       TEXT,
      reviewed_at       TIMESTAMPTZ,
      review_rationale  TEXT,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT cmmc_policy_scope_policy_unique UNIQUE (owner_email, scope_key, policy_key)
    )`,
  },
  {
    name: "cmmc_policy_documents.cm_plan_ref",
    ddl: `ALTER TABLE cmmc_policy_documents ADD COLUMN IF NOT EXISTS cm_plan_ref TEXT`,
  },
  {
    name: "cmmc_policy_documents.cm_plan_ref.backfill",
    ddl: `UPDATE cmmc_policy_documents
          SET cm_plan_ref = 'CMMC-POLICY/' || policy_key
          WHERE cm_plan_ref IS NULL`,
  },
  {
    name: "cmmc_policy_documents.cm_plan_ref.not_null",
    ddl: `ALTER TABLE cmmc_policy_documents ALTER COLUMN cm_plan_ref SET NOT NULL`,
  },
  {
    name: "cmmc_policy_owner_idx",
    ddl: `CREATE INDEX IF NOT EXISTS cmmc_policy_owner_idx ON cmmc_policy_documents (owner_email)`,
  },
  {
    name: "cmmc_policy_project_idx",
    ddl: `CREATE INDEX IF NOT EXISTS cmmc_policy_project_idx ON cmmc_policy_documents (project_id)`,
  },
  {
    name: "cmmc_policy_status_idx",
    ddl: `CREATE INDEX IF NOT EXISTS cmmc_policy_status_idx ON cmmc_policy_documents (status)`,
  },
  {
    // Partial unique index on object_path WHERE NOT NULL — prevents token/object replay:
    // a finalized artifact claim locks the GCS object path so a second POST /evidence/artifacts
    // with a recycled uploadToken returns 409 rather than silently double-inserting.
    // CREATE UNIQUE INDEX … WHERE is idempotent via IF NOT EXISTS.
    name: "cmmc_ea_object_path_unique",
    ddl: `CREATE UNIQUE INDEX IF NOT EXISTS cmmc_ea_object_path_unique ON cmmc_evidence_artifacts (object_path) WHERE object_path IS NOT NULL`,
  },

  // ── CMMC Hardware & Software Inventory (CM.L2-3.4.1 / CM.L2-3.4.2) ─────────
  // Collected by the CMMC-Pi agent, LSOA scanner, or SpiderClaw offline model.
  // One row per collection event per Pi node; latest-per-node view via DISTINCT ON.
  {
    name: "cmmc_inventory_scans",
    ddl: `CREATE TABLE IF NOT EXISTS cmmc_inventory_scans (
      id               SERIAL PRIMARY KEY,
      pi_id            TEXT NOT NULL,
      pi_hostname      TEXT,
      pi_ip            TEXT,
      hardware_json    JSONB NOT NULL DEFAULT '{}',
      software_json    JSONB NOT NULL DEFAULT '{}',
      services_json    JSONB NOT NULL DEFAULT '[]',
      pending_updates  INTEGER NOT NULL DEFAULT 0,
      cmmc_flags       JSONB NOT NULL DEFAULT '{}',
      ai_narrative     TEXT,
      crta_tag         TEXT,
      crta_prev_tag    TEXT,
      scanned_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
  },
  {
    name: "cmmc_inventory_owner",
    ddl: `ALTER TABLE cmmc_inventory_scans ADD COLUMN IF NOT EXISTS owner_email TEXT`,
  },
  {
    name: "cmmc_inv_pi_idx",
    ddl: `CREATE INDEX IF NOT EXISTS cmmc_inv_pi_idx ON cmmc_inventory_scans (pi_id, scanned_at DESC)`,
  },
];

const INDEXES: { name: string; ddl: string }[] = [
  {
    name: "regulatory_calculation_runs_owner_created_idx",
    ddl: "CREATE INDEX IF NOT EXISTS regulatory_calculation_runs_owner_created_idx ON regulatory_calculation_runs (actor_email, created_at DESC)",
  },
  // Project calc pins: unique (project_id, calc_path); lookup by project
  { name: "qs_project_calc_pins_unique",       ddl: "CREATE UNIQUE INDEX IF NOT EXISTS qs_project_calc_pins_unique       ON qs_project_calc_pins (project_id, calc_path)" },
  { name: "qs_project_calc_pins_project_idx",  ddl: "CREATE INDEX IF NOT EXISTS qs_project_calc_pins_project_idx        ON qs_project_calc_pins (project_id, sort_order)" },
  // Kojie gate pairs: combo uniqueness + email-based lookup for admin view
  { name: "kojie_gate_pairs_unique",           ddl: "CREATE UNIQUE INDEX IF NOT EXISTS kojie_gate_pairs_unique           ON kojie_gate_pairs (username_lower, email_lower)" },
  { name: "kojie_gate_pairs_email_idx",        ddl: "CREATE INDEX IF NOT EXISTS kojie_gate_pairs_email_idx              ON kojie_gate_pairs (email_lower)" },
  { name: "kojie_gate_pairs_claimed_idx",      ddl: "CREATE INDEX IF NOT EXISTS kojie_gate_pairs_claimed_idx            ON kojie_gate_pairs (claimed_at DESC)" },
  // Calc workflow kits
  { name: "qs_calc_workflows_slug_unique",       ddl: "CREATE UNIQUE INDEX IF NOT EXISTS qs_calc_workflows_slug_unique       ON qs_calc_workflows       (slug)" },
  { name: "qs_calc_workflow_steps_order_unique", ddl: "CREATE UNIQUE INDEX IF NOT EXISTS qs_calc_workflow_steps_order_unique ON qs_calc_workflow_steps (workflow_id, sort_order)" },
  { name: "qs_calc_workflow_steps_wf_idx",       ddl: "CREATE INDEX IF NOT EXISTS qs_calc_workflow_steps_wf_idx              ON qs_calc_workflow_steps (workflow_id, sort_order)" },
  { name: "qs_project_workflows_unique",         ddl: "CREATE UNIQUE INDEX IF NOT EXISTS qs_project_workflows_unique         ON qs_project_workflows   (project_id, workflow_id)" },
  { name: "qs_project_workflows_project_idx",    ddl: "CREATE INDEX IF NOT EXISTS qs_project_workflows_project_idx           ON qs_project_workflows   (project_id, sort_order)" },
  // Calc phase tags
  { name: "qs_calc_phase_tags_unique",           ddl: "CREATE UNIQUE INDEX IF NOT EXISTS qs_calc_phase_tags_unique           ON qs_calc_phase_tags    (calc_path, phase_type)" },
  { name: "qs_calc_phase_tags_phase_idx",        ddl: "CREATE INDEX IF NOT EXISTS qs_calc_phase_tags_phase_idx               ON qs_calc_phase_tags    (phase_type, weight DESC)" },
  // Defense-in-depth: enforce 0..100 weight at the DB layer in addition to
  // the API-layer validator. Idempotent via DO block + duplicate_object catch
  // since Postgres has no ADD CONSTRAINT IF NOT EXISTS.
  { name: "qs_calc_phase_tags_weight_check",     ddl: "DO $$ BEGIN ALTER TABLE qs_calc_phase_tags ADD CONSTRAINT qs_calc_phase_tags_weight_check CHECK (weight BETWEEN 0 AND 100); EXCEPTION WHEN duplicate_object THEN NULL; END $$" },
  // ── Pro tool tables ───────────────────────────────────────────────────────
  { name: "qs_boq_items_project_id_idx",        ddl: "CREATE INDEX IF NOT EXISTS qs_boq_items_project_id_idx        ON qs_boq_items       (project_id)" },
  { name: "qs_risk_register_project_id_idx",     ddl: "CREATE INDEX IF NOT EXISTS qs_risk_register_project_id_idx     ON qs_risk_register    (project_id)" },
  { name: "qs_loop_datasheets_project_id_idx",   ddl: "CREATE INDEX IF NOT EXISTS qs_loop_datasheets_project_id_idx   ON qs_loop_datasheets  (project_id)" },
  { name: "qs_tag_register_project_id_idx",      ddl: "CREATE INDEX IF NOT EXISTS qs_tag_register_project_id_idx      ON qs_tag_register     (project_id)" },
  { name: "qs_loop_performance_project_id_idx",  ddl: "CREATE INDEX IF NOT EXISTS qs_loop_performance_project_id_idx  ON qs_loop_performance (project_id)" },
  { name: "qs_motor_assets_project_id_idx",      ddl: "CREATE INDEX IF NOT EXISTS qs_motor_assets_project_id_idx      ON qs_motor_assets     (project_id)" },
  { name: "qs_oee_records_project_id_idx",       ddl: "CREATE INDEX IF NOT EXISTS qs_oee_records_project_id_idx       ON qs_oee_records      (project_id)" },
  // EVM: also index period_date for S-curve ordering
  { name: "qs_evm_snapshots_project_id_idx",     ddl: "CREATE INDEX IF NOT EXISTS qs_evm_snapshots_project_id_idx     ON qs_evm_snapshots    (project_id)" },
  { name: "qs_evm_snapshots_period_date_idx",    ddl: "CREATE INDEX IF NOT EXISTS qs_evm_snapshots_period_date_idx    ON qs_evm_snapshots    (project_id, period_date)" },
  { name: "qs_change_log_project_id_idx",        ddl: "CREATE INDEX IF NOT EXISTS qs_change_log_project_id_idx        ON qs_change_log       (project_id)" },
  { name: "qs_cyber_findings_project_id_idx",    ddl: "CREATE INDEX IF NOT EXISTS qs_cyber_findings_project_id_idx    ON qs_cyber_findings   (project_id)" },
  { name: "qs_compliance_checks_project_id_idx", ddl: "CREATE INDEX IF NOT EXISTS qs_compliance_checks_project_id_idx ON qs_compliance_checks(project_id)" },
  // Photos: project_id + analysis_status (used in photo intelligence filter)
  { name: "qs_photos_project_id_idx",            ddl: "CREATE INDEX IF NOT EXISTS qs_photos_project_id_idx            ON qs_photos           (project_id)" },
  { name: "qs_photos_analysis_status_idx",       ddl: "CREATE INDEX IF NOT EXISTS qs_photos_analysis_status_idx       ON qs_photos           (project_id, analysis_status)" },
  // Calendar events
  { name: "qs_calendar_events_project_id_idx",   ddl: "CREATE INDEX IF NOT EXISTS qs_calendar_events_project_id_idx   ON qs_calendar_events  (project_id, date)" },
  // Audit logs: time-range queries by user
  { name: "qs_audit_logs_created_at_idx",        ddl: "CREATE INDEX IF NOT EXISTS qs_audit_logs_created_at_idx        ON qs_audit_logs       (created_at DESC)" },
  { name: "qs_audit_logs_user_email_idx",        ddl: "CREATE INDEX IF NOT EXISTS qs_audit_logs_user_email_idx        ON qs_audit_logs       (user_email, created_at DESC)" },
  // Compliance trail filters: per-project event lookup keyed by metadata.projectId,
  // ordered by createdAt DESC, restricted to compliance:* event types. Partial
  // index keeps it small since compliance events are a fraction of audit volume.
  { name: "qs_audit_logs_compliance_project_idx",
    ddl: "CREATE INDEX IF NOT EXISTS qs_audit_logs_compliance_project_idx ON qs_audit_logs ((metadata->>'projectId'), created_at DESC) WHERE event_type LIKE 'compliance:%'" },
  // Event-type prefix scan for /compliance-events?type=compliance:wo etc.
  { name: "qs_audit_logs_event_type_created_idx",
    ddl: "CREATE INDEX IF NOT EXISTS qs_audit_logs_event_type_created_idx ON qs_audit_logs (event_type, created_at DESC)" },
  // GIN over metadata.regulations array so the ?reg=<id> filter
  // (metadata->'regulations' ? '<id>') uses an index instead of a full scan.
  { name: "qs_audit_logs_metadata_regulations_gin_idx",
    ddl: "CREATE INDEX IF NOT EXISTS qs_audit_logs_metadata_regulations_gin_idx ON qs_audit_logs USING GIN ((metadata->'regulations'))" },
  // Leads: unique index on email is created in TABLES above (replaces old non-unique idx).
  { name: "user_sessions_email_idx",             ddl: "CREATE INDEX IF NOT EXISTS user_sessions_email_idx              ON user_sessions        (email, created_at DESC)" },
  // Projects: lookup by owner
  { name: "qs_projects_owner_email_idx",         ddl: "CREATE INDEX IF NOT EXISTS qs_projects_owner_email_idx          ON qs_projects          (owner_email)" },
  { name: "qs_projects_client_name_idx",         ddl: "CREATE INDEX IF NOT EXISTS qs_projects_client_name_idx          ON qs_projects          (client_name)" },
  // Calc sessions: lookup by project (cross-platform Kojie Tools → Guardian QS bridge)
  { name: "calc_sessions_project_id_idx",        ddl: "CREATE INDEX IF NOT EXISTS calc_sessions_project_id_idx         ON calc_sessions        (project_id, created_at DESC)" },
  { name: "marssim_rwp_permits_project_id_idx",  ddl: "CREATE INDEX IF NOT EXISTS marssim_rwp_permits_project_id_idx   ON marssim_rwp_permits  (project_id, created_at DESC)" },
  // RP corpus indexes — slug uniqueness, TOC ordering, glossary lookup,
  // and the two GIN indexes that back /rp/search (full-text on section
  // body) and the glossary ILIKE-fallback. Functional GIN on
  // to_tsvector('english', body) so the search is sub-millisecond at
  // scale (will matter once DOE-O 458.1 + MARSSIM land alongside P121).
  { name: "rp_docs_slug_unique",                ddl: "CREATE UNIQUE INDEX IF NOT EXISTS rp_docs_slug_unique                ON rp_docs     (slug)" },
  { name: "rp_sections_doc_section_unique",     ddl: "CREATE UNIQUE INDEX IF NOT EXISTS rp_sections_doc_section_unique     ON rp_sections (doc_id, section_id)" },
  { name: "rp_sections_doc_order_idx",          ddl: "CREATE INDEX IF NOT EXISTS rp_sections_doc_order_idx                 ON rp_sections (doc_id, order_idx)" },
  { name: "rp_sections_body_tsv_gin",           ddl: "CREATE INDEX IF NOT EXISTS rp_sections_body_tsv_gin                  ON rp_sections USING GIN (to_tsvector('english', body))" },
  // Legal corpus — slug uniqueness, section ordering, and the functional GIN
  // that backs retrieval-grounded verification (full-text over section body).
  { name: "legal_corpus_docs_slug_unique",      ddl: "CREATE UNIQUE INDEX IF NOT EXISTS legal_corpus_docs_slug_unique      ON legal_corpus_docs (slug)" },
  { name: "legal_corpus_sections_doc_order_idx",ddl: "CREATE INDEX IF NOT EXISTS legal_corpus_sections_doc_order_idx       ON legal_corpus_sections (doc_id, order_idx)" },
  { name: "legal_corpus_sections_body_tsv_gin", ddl: "CREATE INDEX IF NOT EXISTS legal_corpus_sections_body_tsv_gin        ON legal_corpus_sections USING GIN (to_tsvector('english', body))" },
  // Ingestion-receipt columns (added without a formal migration; idempotent).
  { name: "legal_corpus_docs_content_hash_col",       ddl: "ALTER TABLE legal_corpus_docs ADD COLUMN IF NOT EXISTS content_hash TEXT" },
  { name: "legal_corpus_docs_citation_count_col",     ddl: "ALTER TABLE legal_corpus_docs ADD COLUMN IF NOT EXISTS citation_count INTEGER DEFAULT 0" },
  { name: "legal_corpus_docs_structure_coverage_col", ddl: "ALTER TABLE legal_corpus_docs ADD COLUMN IF NOT EXISTS structure_coverage INTEGER DEFAULT 0" },
  { name: "legal_corpus_docs_quality_score_col",      ddl: "ALTER TABLE legal_corpus_docs ADD COLUMN IF NOT EXISTS quality_score INTEGER DEFAULT 0" },
  // Verify run ledger: opaque run_id is the replay + audit key (unique), and
  // created_at DESC backs the admin run-list view.
  { name: "legal_verify_runs_grounded_citations_col", ddl: "ALTER TABLE legal_verify_runs ADD COLUMN IF NOT EXISTS grounded_citations JSONB" },
  // Compliance-bundle columns: bundle_root is this run's Merkle root, bundle_prev_root
  // chains it to the prior run (cross-run transparency), bundle_chained_head binds the
  // ledger head, and bundle is the full disclosable bundle that re-verifies offline.
  { name: "legal_verify_runs_bundle_root_col",         ddl: "ALTER TABLE legal_verify_runs ADD COLUMN IF NOT EXISTS bundle_root TEXT" },
  { name: "legal_verify_runs_bundle_prev_root_col",    ddl: "ALTER TABLE legal_verify_runs ADD COLUMN IF NOT EXISTS bundle_prev_root TEXT" },
  { name: "legal_verify_runs_bundle_chained_head_col", ddl: "ALTER TABLE legal_verify_runs ADD COLUMN IF NOT EXISTS bundle_chained_head TEXT" },
  // bundle is TEXT, not JSONB: the bundle's domain-separation prefixes embed a NUL
  // byte ("VCB-LEAF-v1\u0000") that Postgres JSONB rejects; the JSON.stringify'd
  // string round-trips losslessly through TEXT (parsed back on read).
  { name: "legal_verify_runs_bundle_col",              ddl: "ALTER TABLE legal_verify_runs ADD COLUMN IF NOT EXISTS bundle TEXT" },
  { name: "legal_verify_runs_run_id_unique", ddl: "CREATE UNIQUE INDEX IF NOT EXISTS legal_verify_runs_run_id_unique ON legal_verify_runs (run_id)" },
  { name: "legal_verify_runs_created_idx",   ddl: "CREATE INDEX IF NOT EXISTS legal_verify_runs_created_idx        ON legal_verify_runs (created_at DESC)" },
  { name: "legal_verify_runs_replay_of_idx", ddl: "CREATE INDEX IF NOT EXISTS legal_verify_runs_replay_of_idx      ON legal_verify_runs (replay_of) WHERE replay_of IS NOT NULL" },
  { name: "rp_glossary_doc_term_kind_unique",   ddl: "CREATE UNIQUE INDEX IF NOT EXISTS rp_glossary_doc_term_kind_unique   ON rp_glossary (doc_id, term_normalized, kind)" },
  { name: "rp_glossary_term_norm_idx",          ddl: "CREATE INDEX IF NOT EXISTS rp_glossary_term_norm_idx                 ON rp_glossary (term_normalized)" },
  // pg_trgm-backed GIN indexes are intentionally NOT created here right now.
  // Reason: Replit's publish-time schema diff introspects these indexes and
  // re-emits them WITHOUT the `gin_trgm_ops` operator class, producing
  // `CREATE INDEX … USING gin ("definition")` which Postgres rejects with
  // "data type text has no default operator class for access method gin".
  // To re-enable, add the extension + indexes manually on prod via a single-
  // statement SQL panel run (each as its own statement) AFTER a successful
  // publish establishes the rp_glossary table on prod:
  //   CREATE EXTENSION IF NOT EXISTS pg_trgm;
  //   CREATE INDEX IF NOT EXISTS rp_glossary_term_trgm_gin       ON rp_glossary USING GIN (term_normalized gin_trgm_ops);
  //   CREATE INDEX IF NOT EXISTS rp_glossary_definition_trgm_gin ON rp_glossary USING GIN (definition      gin_trgm_ops);
  // Until then, /rp/glossary?q=... uses the b-tree on term_normalized + a
  // seq scan fallback — fine for the current P121-only corpus (137 rows).
  // Schedule snapshots: per-project filter on the in-project Schedule Intelligence
  // card. Existing snapshots (project_id IS NULL) remain "global" and continue to
  // show on the standalone /schedule-snapshot page.
  { name: "qs_schedule_snapshots_project_id_col", ddl: "ALTER TABLE qs_schedule_snapshots ADD COLUMN IF NOT EXISTS project_id INTEGER" },
  { name: "qs_schedule_snapshots_project_id_idx", ddl: "CREATE INDEX IF NOT EXISTS qs_schedule_snapshots_project_id_idx ON qs_schedule_snapshots (project_id, uploaded_at DESC)" },
  // Recruiter messages: reply-tracking + Gmail inbox dedup columns (T003/T004).
  // in_reply_to_id stores RFC 2822 In-Reply-To from inbound rows so we can
  // match replies to the outbound draft whose Message-ID equals it.
  // gmail_uid is the IMAP UID of an inbound message — unique-indexed so the
  // poller never imports the same inbox message twice.
  { name: "recruiter_messages_in_reply_to_id_col", ddl: "ALTER TABLE recruiter_messages ADD COLUMN IF NOT EXISTS in_reply_to_id TEXT" },
  { name: "recruiter_messages_gmail_uid_col",      ddl: "ALTER TABLE recruiter_messages ADD COLUMN IF NOT EXISTS gmail_uid TEXT" },
  { name: "recruiter_messages_gmail_uid_unique",   ddl: "CREATE UNIQUE INDEX IF NOT EXISTS recruiter_messages_gmail_uid_unique ON recruiter_messages (gmail_uid) WHERE gmail_uid IS NOT NULL" },
  { name: "recruiter_messages_in_reply_to_id_idx", ddl: "CREATE INDEX IF NOT EXISTS recruiter_messages_in_reply_to_id_idx ON recruiter_messages (in_reply_to_id) WHERE in_reply_to_id IS NOT NULL" },
  // Follow-up sequencer (T-followup): followup_of_id links an auto-generated
  // follow-up draft back to its parent sent message. The partial unique index
  // is the hard idempotency guarantee — even if the scheduler runs twice
  // concurrently or a manual trigger races a scheduled tick, only one
  // follow-up per parent can ever exist.
  { name: "recruiter_messages_followup_of_id_col",    ddl: "ALTER TABLE recruiter_messages ADD COLUMN IF NOT EXISTS followup_of_id INTEGER" },
  { name: "recruiter_messages_followup_of_id_unique", ddl: "CREATE UNIQUE INDEX IF NOT EXISTS recruiter_messages_followup_of_id_unique ON recruiter_messages (followup_of_id) WHERE followup_of_id IS NOT NULL" },
  // Architect fix #1: enforce one pipeline row per contact so the
  // approve-and-send path can use a single atomic ON CONFLICT upsert with a
  // monotonic stage guard (see recruiter-agent.ts). Without this, two
  // concurrent sends for the same contact could both insert duplicate rows,
  // or a slower send could overwrite a more-advanced stage written by a
  // faster one (read-then-write race).
  { name: "recruiting_pipeline_contact_unique", ddl: "CREATE UNIQUE INDEX IF NOT EXISTS recruiting_pipeline_contact_unique ON recruiting_pipeline (contact_id)" },
  // Candidate self-application invariant (architect fix #2, round 3):
  // Use an explicit boolean discriminator column `is_self_apply` instead of
  // `contact_id IS NULL`. Why the switch: a previous attempt relied on NULL
  // contact_id as the discriminator, which forced a recurring backfill that
  // would clobber live self-apply rows on every restart (architect's round-3
  // blocker). With an explicit column, the unique index has a stable
  // predicate and no recurring data mutation is required.
  //
  // Migration order (all IF NOT EXISTS / idempotent):
  //   1. Add `is_self_apply BOOLEAN NOT NULL DEFAULT FALSE` column.
  //      Legacy rows default to FALSE so they are recruiter-side records.
  //   2. One-shot repair: any row whose contact was created by the prior
  //      (now-removed) NULL-contact backfill — source='resume_upload_backfill'
  //      — is in fact a candidate self-application that got mis-attributed.
  //      Re-mark it is_self_apply=TRUE and null its contact_id so it is
  //      restored to its original self-apply shape. Idempotent: only flips
  //      rows that still satisfy the legacy-source predicate.
  //   3. Drop the old WHERE-contact_id-IS-NULL unique index if present.
  //   4. Create the new partial unique index on (owner_key, scout_id)
  //      WHERE is_self_apply. This is the DB-enforced one-self-apply-per-
  //      (owner, scout) invariant that pairs with the transaction-scoped
  //      pg_advisory_xact_lock in /me/resume/apply for defense-in-depth.
  { name: "recruiting_resumes_is_self_apply_col", ddl: "ALTER TABLE recruiting_resumes ADD COLUMN IF NOT EXISTS is_self_apply BOOLEAN NOT NULL DEFAULT FALSE" },
  { name: "recruiting_applications_resume_snapshot_col", ddl: "ALTER TABLE recruiting_job_applications ADD COLUMN IF NOT EXISTS resume_snapshot JSONB" },
  { name: "recruiting_resumes_object_path_col", ddl: "ALTER TABLE recruiting_resumes ADD COLUMN IF NOT EXISTS object_path TEXT" },
  { name: "recruiting_resumes_object_sha256_col", ddl: "ALTER TABLE recruiting_resumes ADD COLUMN IF NOT EXISTS object_sha256 TEXT" },
  { name: "recruiting_resumes_repair_misattributed_selfapply", ddl: `
    UPDATE recruiting_resumes r
    SET is_self_apply = TRUE,
        contact_id = NULL,
        updated_at = NOW()
    FROM recruiting_contacts c
    WHERE r.contact_id = c.id
      AND c.source = 'resume_upload_backfill'
      AND r.is_self_apply = FALSE
  ` },
  // Second repair: a lone legacy row carrying contact_id IS NULL can be
  // classified as a self-application. Ambiguous groups are intentionally
  // preserved for human review: automatically choosing among multiple rows,
  // or overwriting an existing self-application, would corrupt customer data
  // and can violate the protected one-per-(owner, scout) invariant.
  { name: "recruiting_resumes_repair_null_contact_selfapply", ddl: `
    UPDATE recruiting_resumes r
    SET is_self_apply = TRUE, updated_at = NOW()
    WHERE r.contact_id IS NULL
      AND r.is_self_apply = FALSE
      AND (
        SELECT COUNT(*)
        FROM recruiting_resumes peer
        WHERE peer.owner_key = r.owner_key
          AND peer.scout_id = r.scout_id
          AND (peer.is_self_apply OR peer.contact_id IS NULL)
      ) = 1
  ` },
  { name: "recruiting_resumes_self_apply_unique_drop_old", ddl: "DROP INDEX IF EXISTS recruiting_resumes_self_apply_unique" },
  { name: "recruiting_resumes_is_self_apply_unique", ddl: "CREATE UNIQUE INDEX IF NOT EXISTS recruiting_resumes_is_self_apply_unique ON recruiting_resumes (owner_key, scout_id) WHERE is_self_apply" },
  // Verticals — multi-profession Talent Scout. `vertical` lets the Scouts
  // page group nuclear/medical/legal/engineering scouts separately and lets
  // recruiters spin up new professional domains without a schema change.
  // Legacy rows are backfilled to "nuclear" (the original sole domain) so
  // existing scouts don't disappear from the default-nuclear filter.
  { name: "recruiter_sequences_vertical_col", ddl: "ALTER TABLE recruiter_sequences ADD COLUMN IF NOT EXISTS vertical TEXT NOT NULL DEFAULT 'nuclear'" },
  { name: "recruiter_sequences_vertical_backfill_nuclear", ddl: "UPDATE recruiter_sequences SET vertical = 'nuclear' WHERE vertical IS NULL OR vertical = ''" },
  { name: "recruiter_sequences_vertical_idx", ddl: "CREATE INDEX IF NOT EXISTS recruiter_sequences_vertical_idx ON recruiter_sequences (vertical)" },
  // ── Multi-channel compliance gate (Phase 1) ───────────────────────────
  // Adds channel-status + consent columns to recruiting_contacts and
  // creates the append-only recruiting_suppressions table. All additive
  // so legacy rows keep working: email_status='unknown' is treated by the
  // ingestion gate as "must validate before promoting to 'valid'".
  //
  // The qualification rule the recruiter explicitly asked for ("must have
  // a valid email; remove all candidates without email or phone, always
  // find qualified leads") is enforced at three levels: ingestion (drop),
  // list-time SQL (defense in depth), and BEM scoring (hard floor). See
  // services/emailValidation.ts and services/suppressions.ts.
  { name: "recruiting_contacts_email_status_col",     ddl: "ALTER TABLE recruiting_contacts ADD COLUMN IF NOT EXISTS email_status TEXT NOT NULL DEFAULT 'unknown'" },
  { name: "recruiting_contacts_email_validated_at_col", ddl: "ALTER TABLE recruiting_contacts ADD COLUMN IF NOT EXISTS email_validated_at TIMESTAMP" },
  { name: "recruiting_contacts_phone_e164_col",       ddl: "ALTER TABLE recruiting_contacts ADD COLUMN IF NOT EXISTS phone_e164 TEXT" },
  { name: "recruiting_contacts_phone_status_col",     ddl: "ALTER TABLE recruiting_contacts ADD COLUMN IF NOT EXISTS phone_status TEXT NOT NULL DEFAULT 'unknown'" },
  { name: "recruiting_contacts_sms_consent_at_col",   ddl: "ALTER TABLE recruiting_contacts ADD COLUMN IF NOT EXISTS sms_consent_at TIMESTAMP" },
  { name: "recruiting_contacts_voice_consent_at_col", ddl: "ALTER TABLE recruiting_contacts ADD COLUMN IF NOT EXISTS voice_consent_at TIMESTAMP" },
  { name: "recruiting_contacts_dnc_listed_col",       ddl: "ALTER TABLE recruiting_contacts ADD COLUMN IF NOT EXISTS dnc_listed BOOLEAN NOT NULL DEFAULT FALSE" },
  { name: "recruiting_contacts_data_country_col",     ddl: "ALTER TABLE recruiting_contacts ADD COLUMN IF NOT EXISTS data_country TEXT NOT NULL DEFAULT 'US'" },
  // Functional index lets the ingestion/list-time gates scan only the
  // "qualified" subset (status valid or unknown, has non-empty email).
  // Excludes the suppressed/invalid states we filter out at read time.
  { name: "recruiting_contacts_qualified_idx", ddl: "CREATE INDEX IF NOT EXISTS recruiting_contacts_qualified_idx ON recruiting_contacts (email_status) WHERE email IS NOT NULL AND email <> ''" },
  // Append-only suppression ledger. Channel-scoped so a STOP-to-SMS does
  // not nuke the email path and vice versa. Partial unique indexes
  // (lower(address), channel) prevent duplicate suppressions per channel
  // while still allowing independent (email, sms) suppressions for the
  // same person. Created here (not as table-level uniqueIndex in drizzle)
  // because drizzle's pg-core uniqueIndex doesn't yet support partial
  // WHERE clauses cleanly across versions.
  { name: "recruiting_suppressions", ddl: `CREATE TABLE IF NOT EXISTS recruiting_suppressions (
    id          SERIAL PRIMARY KEY,
    email       TEXT,
    phone       TEXT,
    channel     TEXT NOT NULL,
    reason      TEXT NOT NULL,
    source      TEXT NOT NULL DEFAULT 'manual',
    notes       TEXT,
    created_by  TEXT,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT recruiting_suppressions_addr_present
      CHECK ((email IS NOT NULL) OR (phone IS NOT NULL))
  )` },
  { name: "recruiting_suppressions_email_channel_unique",
    ddl: "CREATE UNIQUE INDEX IF NOT EXISTS recruiting_suppressions_email_channel_unique ON recruiting_suppressions (lower(email), channel) WHERE email IS NOT NULL" },
  { name: "recruiting_suppressions_phone_channel_unique",
    ddl: "CREATE UNIQUE INDEX IF NOT EXISTS recruiting_suppressions_phone_channel_unique ON recruiting_suppressions (phone, channel) WHERE phone IS NOT NULL" },
  { name: "recruiting_suppressions_created_idx",
    ddl: "CREATE INDEX IF NOT EXISTS recruiting_suppressions_created_idx ON recruiting_suppressions (created_at DESC)" },
  // ExPerT Selection Layer (Tasks C, D, F.9-10, H).
  // Performance Description blob on sequence + four new normalized tables
  // (accomplishments, qualifications, interview questions, interview sessions
  // + responses) + their lookup indexes. All additive — legacy scouts keep
  // working with {} performance_description_json and no qualifications.
  { name: "recruiter_sequences_perf_desc_col", ddl: "ALTER TABLE recruiter_sequences ADD COLUMN IF NOT EXISTS performance_description_json JSONB NOT NULL DEFAULT '{}'::jsonb" },
  { name: "recruiter_accomplishments", ddl: `CREATE TABLE IF NOT EXISTS recruiter_accomplishments (
    id SERIAL PRIMARY KEY,
    sequence_id INTEGER NOT NULL REFERENCES recruiter_sequences(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    time_pct INTEGER,
    criteria_categories_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    criteria_text TEXT,
    order_idx INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )` },
  { name: "recruiter_accomplishments_seq_idx", ddl: "CREATE INDEX IF NOT EXISTS recruiter_accomplishments_seq_idx ON recruiter_accomplishments (sequence_id, order_idx)" },
  { name: "recruiter_qualifications", ddl: `CREATE TABLE IF NOT EXISTS recruiter_qualifications (
    id SERIAL PRIMARY KEY,
    sequence_id INTEGER NOT NULL REFERENCES recruiter_sequences(id) ON DELETE CASCADE,
    accomplishment_id INTEGER REFERENCES recruiter_accomplishments(id) ON DELETE SET NULL,
    kind TEXT NOT NULL,
    output_noun TEXT NOT NULL,
    proficiency TEXT,
    bem_cell TEXT,
    signal_pattern TEXT,
    weight INTEGER NOT NULL DEFAULT 1,
    order_idx INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )` },
  { name: "recruiter_qualifications_seq_idx", ddl: "CREATE INDEX IF NOT EXISTS recruiter_qualifications_seq_idx ON recruiter_qualifications (sequence_id, kind, order_idx)" },
  { name: "recruiter_qualifications_acc_idx", ddl: "CREATE INDEX IF NOT EXISTS recruiter_qualifications_acc_idx ON recruiter_qualifications (accomplishment_id)" },
  { name: "recruiter_interview_questions", ddl: `CREATE TABLE IF NOT EXISTS recruiter_interview_questions (
    id SERIAL PRIMARY KEY,
    qualification_id INTEGER NOT NULL REFERENCES recruiter_qualifications(id) ON DELETE CASCADE,
    prompt TEXT NOT NULL,
    rating_anchors_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    order_idx INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )` },
  { name: "recruiter_interview_questions_qual_idx", ddl: "CREATE INDEX IF NOT EXISTS recruiter_interview_questions_qual_idx ON recruiter_interview_questions (qualification_id, order_idx)" },
  { name: "recruiter_interview_sessions", ddl: `CREATE TABLE IF NOT EXISTS recruiter_interview_sessions (
    id SERIAL PRIMARY KEY,
    sequence_id INTEGER NOT NULL REFERENCES recruiter_sequences(id) ON DELETE CASCADE,
    contact_id INTEGER NOT NULL REFERENCES recruiting_contacts(id) ON DELETE CASCADE,
    message_id INTEGER REFERENCES recruiter_messages(id) ON DELETE SET NULL,
    interviewer_email TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'in_progress',
    recommendation TEXT,
    final_score INTEGER,
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMP
  )` },
  { name: "recruiter_interview_sessions_seq_idx", ddl: "CREATE INDEX IF NOT EXISTS recruiter_interview_sessions_seq_idx ON recruiter_interview_sessions (sequence_id, created_at DESC)" },
  { name: "recruiter_interview_sessions_contact_idx", ddl: "CREATE INDEX IF NOT EXISTS recruiter_interview_sessions_contact_idx ON recruiter_interview_sessions (contact_id, created_at DESC)" },
  { name: "recruiter_interview_sessions_msg_idx", ddl: "CREATE INDEX IF NOT EXISTS recruiter_interview_sessions_msg_idx ON recruiter_interview_sessions (message_id) WHERE message_id IS NOT NULL" },
  // Partial unique index — at most one in-progress session per (sequence, contact).
  // Lets POST /recruiter/interviews use INSERT ... ON CONFLICT DO NOTHING to be race-safe.
  { name: "recruiter_interview_sessions_inprog_unique", ddl: "CREATE UNIQUE INDEX IF NOT EXISTS recruiter_interview_sessions_inprog_unique ON recruiter_interview_sessions (sequence_id, contact_id) WHERE status = 'in_progress'" },
  { name: "recruiter_interview_responses", ddl: `CREATE TABLE IF NOT EXISTS recruiter_interview_responses (
    id SERIAL PRIMARY KEY,
    session_id INTEGER NOT NULL REFERENCES recruiter_interview_sessions(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES recruiter_interview_questions(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL,
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )` },
  { name: "recruiter_interview_responses_sq_unique", ddl: "CREATE UNIQUE INDEX IF NOT EXISTS recruiter_interview_responses_sq_unique ON recruiter_interview_responses (session_id, question_id)" },
  { name: "recruiter_interview_responses_session_idx", ddl: "CREATE INDEX IF NOT EXISTS recruiter_interview_responses_session_idx ON recruiter_interview_responses (session_id)" },
  // Must-gate audit columns on recruiter_messages: rejected drafts that fail
  // a 'must' qualification land with status='rejected' and a structured
  // failureReason. We surface the missing-must list on the prospect detail
  // dialog so the operator can see WHY the gate fired.
  { name: "recruiter_messages_missing_musts_col", ddl: "ALTER TABLE recruiter_messages ADD COLUMN IF NOT EXISTS missing_musts_json JSONB" },
  // Sovereign144 / LL144 self-reported demographics. Optional, nullable.
  // Shape: { sex?: string, race?: string, ethnicity?: string, prefer_not_to_say?: boolean, ... }.
  // We keep it as jsonb (not a typed column) because LL144 §5-301 and EEO-1
  // categories evolve faster than schema migrations should — and because
  // the deploying employer, not us, owns the category vocabulary. Reading
  // routes treat missing/empty as "prefer_not_to_say" for audit math.
  { name: "recruiting_contacts_demographics_col", ddl: "ALTER TABLE recruiting_contacts ADD COLUMN IF NOT EXISTS self_reported_demographics_json JSONB" },
  // Sovereign144 / Platt calibration coefficients per scout. Shape:
  // { A: number, B: number, n: number, positives: number, scoreMin: number,
  //   scoreMax: number, trustworthy: boolean, trainLogLoss: number,
  //   fittedAt: ISO8601 }. Computed by services/plattCalibration.ts and
  // refit on demand via POST /api/recruiter/sequences/:id/calibrate.
  { name: "recruiter_sequences_calibration_col", ddl: "ALTER TABLE recruiter_sequences ADD COLUMN IF NOT EXISTS calibration_json JSONB" },
  // Phase-2 dialog gate: opt-in per sequence so legacy/static sequences
  // can't be accidentally dispatched through the AI dialog pipeline.
  { name: "recruiter_sequences_use_voice_dialog_col",
    ddl: "ALTER TABLE recruiter_sequences ADD COLUMN IF NOT EXISTS use_voice_dialog BOOLEAN NOT NULL DEFAULT false" },
  // Optional per-sequence override for the EL ConvAI agent. NULL → fall
  // back to process.env.ELEVENLABS_AGENT_ID. Stored as TEXT (EL agent
  // IDs are short opaque strings).
  { name: "recruiter_sequences_voice_agent_id_col",
    ddl: "ALTER TABLE recruiter_sequences ADD COLUMN IF NOT EXISTS voice_agent_id TEXT" },
  // Audit snapshot of which EL agent the dialog call actually used.
  // Mirror of sequence.voice_agent_id at dispatch time so post-hoc
  // analysis isn't broken by edits to the sequence after the call.
  { name: "recruiter_calls_voice_agent_id_col",
    ddl: "ALTER TABLE recruiter_calls ADD COLUMN IF NOT EXISTS voice_agent_id TEXT" },
  // Architect-flagged: enforce one contact row per (source, external_id) so
  // the scout's Apollo/SerpAPI upsert is a single atomic ON CONFLICT instead
  // of a select-then-insert race. Partial index — `external_id IS NOT NULL`
  // — because manually-created contacts (source='manual', external_id=null)
  // are legitimately allowed to share null externals. Verified zero existing
  // duplicates on 2026-05-22 before introducing the constraint.
  { name: "recruiting_contacts_source_extid_unique",
    ddl: "CREATE UNIQUE INDEX IF NOT EXISTS recruiting_contacts_source_extid_unique ON recruiting_contacts (source, external_id) WHERE external_id IS NOT NULL" },
  // ── VAR ingestor ──────────────────────────────────────────────────────────
  { name: "qs_labor_rate_card_project_idx",
    ddl: "CREATE INDEX IF NOT EXISTS qs_labor_rate_card_project_idx ON qs_labor_rate_card (project_id)" },
  { name: "qs_labor_rate_card_key_uniq",
    ddl: "CREATE UNIQUE INDEX IF NOT EXISTS qs_labor_rate_card_key_uniq ON qs_labor_rate_card (project_id, craft, rate_type, effective_date)" },
  { name: "qs_variations_project_idx",
    ddl: "CREATE INDEX IF NOT EXISTS qs_variations_project_idx ON qs_variations (project_id)" },
  { name: "qs_variations_project_var_ref_uniq",
    ddl: "CREATE UNIQUE INDEX IF NOT EXISTS qs_variations_project_var_ref_uniq ON qs_variations (project_id, var_ref)" },
  { name: "qs_variation_labor_variation_idx",
    ddl: "CREATE INDEX IF NOT EXISTS qs_variation_labor_variation_idx ON qs_variation_labor (variation_id)" },
  { name: "qs_variation_materials_variation_idx",
    ddl: "CREATE INDEX IF NOT EXISTS qs_variation_materials_variation_idx ON qs_variation_materials (variation_id)" },
  { name: "qs_variation_other_variation_idx",
    ddl: "CREATE INDEX IF NOT EXISTS qs_variation_other_variation_idx ON qs_variation_other (variation_id)" },
  // Architect-flagged: PCO-{varRef} collision risk. Enforce uniqueness so
  // both manual change-log entries and VAR-derived PCOs share one namespace
  // and our /approve upsert can deterministically resolve duplicates.
  { name: "qs_change_log_project_change_ref_uniq",
    ddl: "CREATE UNIQUE INDEX IF NOT EXISTS qs_change_log_project_change_ref_uniq ON qs_change_log (project_id, change_ref)" },
  // Optional employer label on first-party job postings (partner hosting, e.g.
  // VirtuoCFO). NULL falls back to the platform brand at render time.
  { name: "recruiting_jobs_company_name_col",
    ddl: "ALTER TABLE recruiting_jobs ADD COLUMN IF NOT EXISTS company_name TEXT" },
  // VeriGate device keys: primary lookup by key_id; email for admin view
  { name: "verigate_device_keys_key_id_idx",
    ddl: "CREATE UNIQUE INDEX IF NOT EXISTS verigate_device_keys_key_id_idx ON verigate_device_keys (key_id)" },
  { name: "verigate_device_keys_email_idx",
    ddl: "CREATE INDEX IF NOT EXISTS verigate_device_keys_email_idx ON verigate_device_keys (email)" },
  { name: "verigate_device_keys_created_idx",
    ddl: "CREATE INDEX IF NOT EXISTS verigate_device_keys_created_idx ON verigate_device_keys (created_at DESC)" },
  {
    name: "ai_risk_register",
    ddl: `CREATE TABLE IF NOT EXISTS ai_risk_register (
      id                   SERIAL PRIMARY KEY,
      risk_id              TEXT NOT NULL,
      category             TEXT NOT NULL,
      description          TEXT NOT NULL,
      business_impact      TEXT,
      likelihood           INTEGER NOT NULL DEFAULT 3,
      impact               INTEGER NOT NULL DEFAULT 3,
      existing_controls    TEXT,
      control_effectiveness TEXT NOT NULL DEFAULT 'Medium',
      residual_likelihood  INTEGER NOT NULL DEFAULT 2,
      residual_impact      INTEGER NOT NULL DEFAULT 2,
      risk_owner           TEXT,
      risk_treatment       TEXT NOT NULL DEFAULT 'Mitigate',
      review_frequency     TEXT NOT NULL DEFAULT 'Quarterly',
      supporting_evidence  TEXT,
      deployment_context   TEXT,
      status               TEXT NOT NULL DEFAULT 'Open',
      last_reviewed_at     TIMESTAMP,
      owner_email          TEXT NOT NULL,
      created_at           TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at           TIMESTAMP NOT NULL DEFAULT NOW()
    )`,
  },
  { name: "ai_risk_register_owner_idx",
    ddl: "CREATE INDEX IF NOT EXISTS ai_risk_register_owner_idx ON ai_risk_register (owner_email, created_at DESC)" },
  // Column migration: safe to run on every boot — ALTER TABLE … ADD COLUMN IF NOT EXISTS is a no-op when the column already exists.
  { name: "ai_risk_register_deployment_context_col",
    ddl: "ALTER TABLE ai_risk_register ADD COLUMN IF NOT EXISTS deployment_context TEXT" },
  // ── Contract Reviews — must be created before legal_image_forensics references it ──
  {
    name: "contract_reviews",
    ddl: `CREATE TABLE IF NOT EXISTS contract_reviews (
      id               SERIAL PRIMARY KEY,
      clerk_user_id    TEXT NOT NULL,
      filename         TEXT,
      mime_type        TEXT,
      char_count       INTEGER,
      contract_type    TEXT,
      overall_risk     TEXT,
      risk_score       INTEGER,
      good_count       INTEGER NOT NULL DEFAULT 0,
      risk_count       INTEGER NOT NULL DEFAULT 0,
      missing_count    INTEGER NOT NULL DEFAULT 0,
      brief            JSONB NOT NULL,
      analysis_model   TEXT,
      contract_text    TEXT,
      created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
  },
  // Column migration: no-op if contract_reviews already has this column (added above).
  { name: "contract_reviews_contract_text_col",
    ddl: "ALTER TABLE contract_reviews ADD COLUMN IF NOT EXISTS contract_text TEXT" },
  // ── Legal Image Forensics ─────────────────────────────────────────────────
  // GP-#2003 LIGF-CR  AI-generation detection for legal evidence images.
  {
    name: "legal_image_forensics",
    ddl: `CREATE TABLE IF NOT EXISTS legal_image_forensics (
      id               SERIAL PRIMARY KEY,
      clerk_user_id    TEXT NOT NULL,
      review_id        INTEGER REFERENCES contract_reviews(id) ON DELETE SET NULL,
      filename         TEXT,
      mime_type        TEXT,
      image_hash       TEXT NOT NULL,
      verdict          TEXT NOT NULL,
      final_score      INTEGER NOT NULL,
      confidence       INTEGER NOT NULL,
      agents           JSONB NOT NULL DEFAULT '[]',
      witness          JSONB NOT NULL DEFAULT '{}',
      governance_hash  TEXT NOT NULL,
      analyzed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
  },
  {
    name: "idx_legal_image_forensics_user",
    ddl: "CREATE INDEX IF NOT EXISTS idx_legal_image_forensics_user ON legal_image_forensics (clerk_user_id, analyzed_at DESC)",
  },
  {
    name: "idx_legal_image_forensics_review",
    ddl: "CREATE INDEX IF NOT EXISTS idx_legal_image_forensics_review ON legal_image_forensics (review_id)",
  },
  // ── GP Writing Platform Bridge — FAM-GPWB · GP-NP-112 ────────────────────
  // CPRV-CR Content Provenance Receipts — durable CRTA seals for creative works
  {
    name: "gpwriting_content_receipts",
    ddl: `CREATE TABLE IF NOT EXISTS gpwriting_content_receipts (
      id              SERIAL PRIMARY KEY,
      receipt_id      TEXT NOT NULL UNIQUE,
      work_id         TEXT NOT NULL,
      author_id       TEXT NOT NULL,
      studio_kind     TEXT NOT NULL DEFAULT 'other',
      content_hash    TEXT NOT NULL,
      word_count      INTEGER,
      crta_tag        TEXT NOT NULL,
      prev_root       TEXT NOT NULL,
      new_root        TEXT NOT NULL,
      issued_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
  },
  {
    name: "idx_gpwriting_receipts_author",
    ddl: "CREATE INDEX IF NOT EXISTS idx_gpwriting_receipts_author ON gpwriting_content_receipts (author_id, issued_at DESC)",
  },
  {
    name: "idx_gpwriting_receipts_work",
    ddl: "CREATE INDEX IF NOT EXISTS idx_gpwriting_receipts_work ON gpwriting_content_receipts (work_id)",
  },
];

export interface CreateIndexesOptions {
  /**
   * When true, any failing DDL is collected and re-thrown as an aggregated
   * error after both loops finish (the loops still run to completion so the
   * error lists every failure, not just the first). Used by the disposable-DB
   * CI bootstrap (scripts/bootstrap-test-db.ts) so a genuinely broken
   * table/index DDL fails CI loudly instead of being swallowed as a warning.
   *
   * Defaults to false — production boot keeps its tolerant warn-and-continue
   * behavior, where one bad DDL must never abort startup.
   */
  strict?: boolean;

  /**
   * Additional DDL statements to run after the built-in TABLES/INDEXES, using
   * the exact same per-statement try/catch + strict-mode aggregation. Lets
   * callers (notably the disposable-DB integration test) drive a *real*
   * Postgres-rejected DDL through createIndexes so the strict-mode contract is
   * proven end-to-end against a live database, not just a mocked pool.
   *
   * Defaults to empty — production boot and the CI bootstrap pass nothing.
   */
  extraDdl?: { name: string; ddl: string }[];
}

export async function createIndexes(
  options: CreateIndexesOptions = {},
): Promise<void> {
  const { strict = false, extraDdl = [] } = options;
  const failures: string[] = [];
  const successfulDdl = new Set<string>();
  setOTComplyProjectBindingSchemaReady(false);
  const client = await pool.connect();
  try {
    // Per-item try/catch (architect-flagged): a single failing DDL must not
    // abort the rest of the loop. Without this, a regression in one early
    // index could silently skip later schema/index additions (e.g. the
    // followup_of_id unique index that the follow-up sequencer relies on
    // for storage-level idempotency).
    for (const { name, ddl } of TABLES) {
      try {
        await client.query(ddl);
        successfulDdl.add(name);
        console.log(`[DB] table ready: ${name}`);
      } catch (err: any) {
        console.warn(`[DB] table failed: ${name}:`, err?.message);
        failures.push(`table ${name}: ${err?.message ?? err}`);
      }
    }
    for (const { name, ddl } of INDEXES) {
      try {
        await client.query(ddl);
        successfulDdl.add(name);
        console.log(`[DB] index ready: ${name}`);
      } catch (err: any) {
        console.warn(`[DB] index failed: ${name}:`, err?.message);
        failures.push(`index ${name}: ${err?.message ?? err}`);
      }
    }
    for (const { name, ddl } of extraDdl) {
      try {
        await client.query(ddl);
        console.log(`[DB] extra ddl ready: ${name}`);
      } catch (err: any) {
        console.warn(`[DB] extra ddl failed: ${name}:`, err?.message);
        failures.push(`extra ${name}: ${err?.message ?? err}`);
      }
    }
  // ── Regulation Update Tracker tables ───────────────────────────────────────
  for (const { name, ddl } of [
    {
      name: "reg_tracker_state",
      ddl: `CREATE TABLE IF NOT EXISTS reg_tracker_state (
        framework_id      TEXT PRIMARY KEY,
        framework_name    TEXT NOT NULL,
        last_fingerprint  TEXT NOT NULL,
        last_version      TEXT NOT NULL,
        last_checked_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        url               TEXT NOT NULL DEFAULT ''
      )`,
    },
    {
      name: "reg_update_events",
      ddl: `CREATE TABLE IF NOT EXISTS reg_update_events (
        id              SERIAL PRIMARY KEY,
        framework_id    TEXT NOT NULL,
        framework_name  TEXT NOT NULL,
        change_type     TEXT NOT NULL,
        previous_value  TEXT,
        current_value   TEXT NOT NULL,
        summary         TEXT NOT NULL,
        url             TEXT NOT NULL DEFAULT '',
        detected_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        notified_at     TIMESTAMPTZ
      )`,
    },
    {
      name: "reg_tracker_runs",
      ddl: `CREATE TABLE IF NOT EXISTS reg_tracker_runs (
        id                  SERIAL PRIMARY KEY,
        ran_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        frameworks_checked  INTEGER NOT NULL DEFAULT 0,
        changes_found       INTEGER NOT NULL DEFAULT 0,
        email_sent          BOOLEAN NOT NULL DEFAULT FALSE,
        notify_email        TEXT
      )`,
    },
    {
      // GP-#1997: CIB-HR — Contract Intelligence Brief History Receipt chain.
      // Per-user tamper-evident audit log of every brief produced.
      // Linked to GP-NP-109 (FAM-CIB patent application).
      name: "contract_reviews",
      ddl: `CREATE TABLE IF NOT EXISTS contract_reviews (
        id               SERIAL PRIMARY KEY,
        clerk_user_id    TEXT NOT NULL,
        filename         TEXT,
        mime_type        TEXT,
        char_count       INTEGER,
        contract_type    TEXT,
        overall_risk     TEXT,
        risk_score       INTEGER,
        good_count       INTEGER NOT NULL DEFAULT 0,
        risk_count       INTEGER NOT NULL DEFAULT 0,
        missing_count    INTEGER NOT NULL DEFAULT 0,
        brief            JSONB NOT NULL,
        analysis_model   TEXT,
        contract_text    TEXT,
        created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`,
    },
    {
      name: "idx_contract_reviews_user",
      ddl: `CREATE INDEX IF NOT EXISTS idx_contract_reviews_user
            ON contract_reviews (clerk_user_id, created_at DESC)`,
    },
    {
      name: "idx_reg_update_events_framework",
      ddl: `CREATE INDEX IF NOT EXISTS idx_reg_update_events_framework
            ON reg_update_events (framework_id, detected_at DESC)`,
    },
    {
      name: "idx_reg_update_events_unnotified",
      ddl: `CREATE INDEX IF NOT EXISTS idx_reg_update_events_unnotified
            ON reg_update_events (notified_at)
            WHERE notified_at IS NULL`,
    },
  ]) {
    try {
      await client.query(ddl);
      console.log(`[DB] reg-tracker: ${name} ready`);
    } catch (err: any) {
      console.warn(`[DB] reg-tracker DDL failed (${name}):`, err?.message);
    }
  }

  } finally {
    client.release();
  }

  setOTComplyProjectBindingSchemaReady(
    successfulDdl.has("otcomply_project_bindings") &&
    successfulDdl.has("otcomply_project_bindings.locked_at") &&
    successfulDdl.has("otcomply_project_bindings_project_unique"),
  );

  // In strict (CI bootstrap) mode, surface every swallowed failure as a
  // hard error so the throwaway-DB schema setup — and therefore test:ci —
  // fails loudly. Production boot leaves strict=false and continues.
  if (strict && failures.length > 0) {
    throw new Error(
      `createIndexes: ${failures.length} DDL statement(s) failed:\n` +
        failures.map((f) => `  - ${f}`).join("\n"),
    );
  }
}
