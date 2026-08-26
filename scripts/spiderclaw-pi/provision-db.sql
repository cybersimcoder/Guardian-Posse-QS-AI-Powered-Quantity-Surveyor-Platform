-- provision-db.sql — SpiderClaw PostgreSQL bootstrap
-- Guardian Posse · FAM-SW GP-#560–#563
--
-- Run as the spiderclaw_db PostgreSQL user after database creation:
--   psql -U spiderclaw_db -d spiderclaw -f provision-db.sql
--
-- This schema mirrors what drizzle-kit push would create on first API server
-- start. Running this ensures tables exist even before the Node.js service
-- starts for the first time (avoiding boot-time race conditions).

-- ── Extensions ───────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ── Users / Sessions (Clerk-compatible shadow table) ─────────────────────────
CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,
    email         TEXT UNIQUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Audit Log (AU-3.3 keyed integrity) ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_logs (
    id            BIGSERIAL PRIMARY KEY,
    run_id        TEXT NOT NULL,
    event_type    TEXT NOT NULL,
    actor_id      TEXT,
    payload       JSONB,
    hmac_tag      TEXT,            -- HMAC-SHA-256 of the log entry (AU.L2-3.3.1)
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_run_id   ON audit_logs(run_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created  ON audit_logs(created_at DESC);

-- ── Log aggregation readiness (FAM-LAG) ──────────────────────────────────────
-- The API expands this schema with indexes and auxiliary tables on first use.
-- Creating the event store here lets an offline installer verify that the
-- governance logging path is locally writable before declaring success.
CREATE TABLE IF NOT EXISTS log_agg_events (
    id             SERIAL PRIMARY KEY,
    node_id        TEXT NOT NULL,
    source         TEXT NOT NULL,
    event_type     TEXT NOT NULL,
    severity       TEXT NOT NULL DEFAULT 'info',
    effect         TEXT[] NOT NULL DEFAULT '{}',
    message        TEXT NOT NULL,
    metadata       JSONB DEFAULT '{}',
    batch_id       TEXT,
    crta_hash      TEXT,
    prev_crta_hash TEXT,
    ts             TEXT NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS log_agg_events_created_at_idx ON log_agg_events(created_at);

-- ── OTP / Admin Action Tokens (per-action email OTP gate) ────────────────────
CREATE TABLE IF NOT EXISTS admin_action_otps (
    key           TEXT PRIMARY KEY,   -- "_adm_:<email>:<action>"
    otp_hash      TEXT NOT NULL,
    expires_at    TIMESTAMPTZ NOT NULL,
    used          BOOLEAN NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Legal Verify Runs ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS legal_runs (
    id            TEXT PRIMARY KEY,   -- UUID
    input_hash    TEXT NOT NULL,
    config_hash   TEXT NOT NULL,
    verdict       TEXT NOT NULL,
    confidence    NUMERIC(5,4),
    prev_root     TEXT,               -- chain prev (tamper-evident)
    chain_root    TEXT NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_legal_runs_created ON legal_runs(created_at DESC);

-- ── CMMC Evidence Records ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cmmc_evidence (
    id            BIGSERIAL PRIMARY KEY,
    practice_id   TEXT NOT NULL,     -- e.g. "AC.L2-3.1.1"
    status        TEXT NOT NULL,     -- "implemented" | "partial" | "not_started"
    evidence_ref  TEXT,
    notes         TEXT,
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cmmc_evidence_practice ON cmmc_evidence(practice_id);

-- ── CRTA Receipt Chain (on-device governance receipts) ───────────────────────
CREATE TABLE IF NOT EXISTS crta_receipts (
    id            TEXT PRIMARY KEY,   -- receipt ID (e.g. "NLEN-0001")
    algo          TEXT NOT NULL,      -- "NC2-LZ77" | "C2SE-CR" etc.
    direction     TEXT NOT NULL,      -- "ENCODE" | "DECODE" | "EPOCH" | "SOVEREIGNTY"
    input_hash    TEXT NOT NULL,
    output_hash   TEXT NOT NULL,
    input_size    INTEGER,
    output_size   INTEGER,
    prev_tag      TEXT NOT NULL DEFAULT 'genesis',
    tag           TEXT NOT NULL,
    ts_ms         BIGINT NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crta_receipts_ts ON crta_receipts(ts_ms DESC);

-- ── SpiderClaw POAM Items ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS poam_items (
    id            TEXT PRIMARY KEY,
    practice_id   TEXT NOT NULL,
    title         TEXT NOT NULL,
    finding       TEXT,
    remediation   TEXT,
    status        TEXT NOT NULL DEFAULT 'open',  -- "open" | "in_progress" | "closed"
    due_date      DATE,
    owner         TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Grant permissions to service user ────────────────────────────────────────
-- (Executed as spiderclaw_db owner — tables are already owned correctly.)
-- Nothing extra needed; service user = table owner.

-- ── Schema version marker ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS schema_version (
    version       INTEGER PRIMARY KEY,
    applied_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    description   TEXT
);

INSERT INTO schema_version (version, description)
VALUES (1, 'Initial SpiderClaw schema — GP-RTOS governance + CMMC + POAM + legal chain')
ON CONFLICT (version) DO NOTHING;
