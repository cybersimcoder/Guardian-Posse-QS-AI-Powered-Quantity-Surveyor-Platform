import { pool } from "@workspace/db";
let ready: Promise<void> | undefined;
/** Additive schema only; no source project/file mutation or global enum push. */
export function ensureProjectFileGovernance(): Promise<void> {
  if (!ready) ready = (async () => {
    await pool.query(`CREATE TABLE IF NOT EXISTS gp_pf_assets (
      id text PRIMARY KEY, owner_id text NOT NULL, kind text NOT NULL CHECK(kind IN ('project','file')),
      title text NOT NULL, purpose text NOT NULL DEFAULT '', project_id text REFERENCES gp_pf_assets(id),
      source_kind text NOT NULL, source_id integer, created_at timestamptz NOT NULL DEFAULT now());
      CREATE INDEX IF NOT EXISTS gp_pf_assets_owner_idx ON gp_pf_assets(owner_id);
      CREATE UNIQUE INDEX IF NOT EXISTS gp_pf_assets_source_idx ON gp_pf_assets(owner_id,source_kind,source_id);
      CREATE TABLE IF NOT EXISTS gp_pf_versions (
      id text PRIMARY KEY, asset_id text NOT NULL REFERENCES gp_pf_assets(id), number integer NOT NULL CHECK(number>0),
      sha256 text NOT NULL, byte_size bigint NOT NULL CHECK(byte_size>=0), basis text NOT NULL,
      captured_at timestamptz NOT NULL, project_snapshot jsonb);
      CREATE UNIQUE INDEX IF NOT EXISTS gp_pf_versions_sequence_idx ON gp_pf_versions(asset_id,number);
      CREATE TABLE IF NOT EXISTS gp_pf_events (
      id text PRIMARY KEY, asset_id text NOT NULL REFERENCES gp_pf_assets(id), sequence integer NOT NULL CHECK(sequence>0),
      version_id text NOT NULL REFERENCES gp_pf_versions(id), type text NOT NULL, captured_at timestamptz NOT NULL,
      previous_hash text NOT NULL, hash text NOT NULL, preimage jsonb NOT NULL);
      CREATE UNIQUE INDEX IF NOT EXISTS gp_pf_events_sequence_idx ON gp_pf_events(asset_id,sequence);`);
  })().catch(error => { ready = undefined; throw error; });
  return ready;
}
