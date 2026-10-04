-- Additive only. No existing projects, users or receipts are reassigned.
CREATE TABLE IF NOT EXISTS guardian_local_projects (
  id SERIAL PRIMARY KEY,
  owner_user_id UUID NOT NULL REFERENCES platform_users(id),
  name TEXT NOT NULL,
  request_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS guardian_local_project_request_unique
  ON guardian_local_projects(owner_user_id, request_id);
CREATE INDEX IF NOT EXISTS guardian_local_project_owner_idx
  ON guardian_local_projects(owner_user_id);
CREATE TABLE IF NOT EXISTS guardian_local_governor_receipts (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES guardian_local_projects(id),
  sequence INTEGER NOT NULL,
  receipt JSONB NOT NULL,
  preimage TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS guardian_local_receipt_sequence_unique
  ON guardian_local_governor_receipts(project_id, sequence);