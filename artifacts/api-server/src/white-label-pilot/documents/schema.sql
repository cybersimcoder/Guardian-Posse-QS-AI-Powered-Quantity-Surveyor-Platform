-- Explicit preparation on a NEW dedicated document database only.
-- Not a migration of wl_pilot_* or of any existing application.
CREATE TABLE wl_document_workspace (
  deployment_id uuid PRIMARY KEY,
  workspace text NOT NULL UNIQUE,
  metadata jsonb NOT NULL CHECK (jsonb_typeof(metadata) = 'object'),
  -- Old writers strip unknown JSON fields. Refuse downgrades that would erase
  -- the durable outbox; never silently lose delivery history on rollback.
  CONSTRAINT wl_document_exchange_writer CHECK (
    metadata ? 'notifications' AND jsonb_typeof(metadata->'notifications') = 'array'
  ),
  singleton boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton)
);
-- The runtime role gets SELECT, UPDATE only on this table; no DDL/INSERT/DELETE.
-- Seed once via prepare.ts as the schema owner. No runtime owner auto-creation.
