-- DORMANT SOURCE DEFINITION ONLY. Not imported by application startup.
-- Apply ONLY after separate migration/role/backup approval and disposable tests.
-- Uses a dedicated schema: no adoption/update of qs_projects or legacy users.
BEGIN;
CREATE SCHEMA gp_customer;
CREATE TABLE gp_customer.principals (
  id uuid PRIMARY KEY,
  issuer text NOT NULL,
  subject text NOT NULL CHECK (subject ~ '^user_[A-Za-z0-9_-]+$'),
  access_email text NOT NULL CHECK (
    access_email = lower(trim(access_email)) AND length(access_email) BETWEEN 3 AND 320
  ),
  enabled boolean NOT NULL DEFAULT false,
  UNIQUE (issuer, subject)
);
CREATE TABLE gp_customer.projects (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES gp_customer.principals(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  address text CHECK (length(address) <= 320),
  client_name text CHECK (length(client_name) <= 320),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX customer_projects_owner_created
  ON gp_customer.projects (owner_id, created_at DESC, id);
CREATE TABLE gp_customer.schema_version (
  profile text PRIMARY KEY,
  version integer NOT NULL CHECK (version = 1)
);
INSERT INTO gp_customer.schema_version VALUES ('customer-workspace', 1);
-- No principal, access grant, billing row, customer data or privilege is inserted.
-- Runtime role must not own these objects or have schema/principal DDL/DML grants.
-- Provisioning/principal changes remain operator-only, outside this application.
COMMIT;
