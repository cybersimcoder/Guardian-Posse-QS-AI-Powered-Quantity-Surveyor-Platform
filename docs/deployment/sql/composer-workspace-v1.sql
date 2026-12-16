-- DORMANT SOURCE ONLY. Apply only after separately approved database/TLS,
-- non-owning role, backup/restore and deployment qualification. No startup DDL.
-- This is a fresh isolated profile, not an adoption/migration of legacy tenants.
BEGIN;
CREATE SCHEMA gp_composer;
REVOKE ALL ON SCHEMA gp_composer FROM PUBLIC;
CREATE TABLE gp_composer.workspaces (
  slug text PRIMARY KEY CHECK (length(slug) BETWEEN 1 AND 63 AND
    slug ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?$' AND
    slug NOT IN ('me','ready','self-service','api','default','guardian','guardian-posse','launch','workspace')),
  owner_issuer text NOT NULL,
  owner_subject text NOT NULL CHECK (owner_subject ~ '^user_[A-Za-z0-9_-]{1,200}$'),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  tagline text NOT NULL CHECK (length(tagline) <= 240),
  primary_color text NOT NULL CHECK (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  secondary_color text NOT NULL CHECK (secondary_color ~ '^#[0-9a-fA-F]{6}$'),
  background_color text NOT NULL CHECK (background_color ~ '^#[0-9a-fA-F]{6}$'),
  status text NOT NULL DEFAULT 'onboarding' CHECK (status IN ('onboarding','active')),
  revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX composer_owner_created
  ON gp_composer.workspaces (owner_issuer, owner_subject, created_at DESC, slug);
CREATE TABLE gp_composer.audit (
  id uuid PRIMARY KEY,
  workspace_slug text NOT NULL REFERENCES gp_composer.workspaces(slug) ON DELETE RESTRICT,
  actor_issuer text NOT NULL,
  actor_subject text NOT NULL,
  revision bigint NOT NULL CHECK (revision > 0),
  action text NOT NULL CHECK (action IN
    ('workspace_self_created','workspace_brand_updated','workspace_launch_approved')),
  details jsonb NOT NULL CHECK (jsonb_typeof(details) = 'object'),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (workspace_slug, revision)
);
CREATE INDEX composer_audit_workspace_created
  ON gp_composer.audit (workspace_slug, revision DESC);
CREATE TABLE gp_composer.schema_version (
  profile text PRIMARY KEY CHECK (profile = 'composer-workspace'),
  version integer NOT NULL CHECK (version = 1)
);
INSERT INTO gp_composer.schema_version VALUES ('composer-workspace', 1);
REVOKE ALL ON ALL TABLES IN SCHEMA gp_composer FROM PUBLIC;
-- No role, owner identity, email binding, workspace or license is provisioned.
-- Runtime: USAGE on schema; SELECT on schema_version; SELECT/INSERT on audit;
-- SELECT/INSERT on workspaces; column UPDATE only on name,tagline,primary_color,
-- secondary_color,background_color,status,revision,updated_at. No owner-column UPDATE,
-- DELETE, TRUNCATE, DDL, superuser, schema/table ownership or legacy privileges.
COMMIT;
