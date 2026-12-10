-- Run only on a dedicated staging database as its schema owner. The web role
-- receives SELECT on binding/evidence and INSERT on evidence/support audit.
BEGIN;
CREATE TABLE wl_pilot_binding (
  singleton boolean PRIMARY KEY DEFAULT TRUE CHECK (singleton),
  deployment_id uuid NOT NULL UNIQUE,
  workspace text NOT NULL CHECK (workspace ~ '^[A-Za-z0-9_-]{1,80}$'),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 160)
);
CREATE TABLE wl_pilot_evidence (
  ordinal bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  deployment_id uuid NOT NULL REFERENCES wl_pilot_binding(deployment_id),
  id text NOT NULL,
  hub_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('installation-observation','governance-observation')),
  outcome text NOT NULL CHECK (outcome IN ('reported','incomplete')),
  observed_at text NOT NULL,
  received_at text NOT NULL,
  digest text NOT NULL CHECK (digest ~ '^[a-f0-9]{64}$'),
  UNIQUE (deployment_id, id),
  UNIQUE (deployment_id, digest)
);
CREATE TABLE wl_pilot_support_audit (
  ordinal bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  deployment_id uuid NOT NULL REFERENCES wl_pilot_binding(deployment_id),
  ticket text NOT NULL,
  subject text NOT NULL,
  accessed_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
