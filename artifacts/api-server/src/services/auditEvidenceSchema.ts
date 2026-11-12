import { pool } from "@workspace/db";
import { API_AUDIT_RETENTION_INSTALL_SQL } from "./apiAuditRetention.js";
let ready: Promise<void> | undefined;
/** Additive/idempotent only. Does not replace stores, delete records or backfill invented events. */
export async function ensureAuditEvidenceSchema(): Promise<void> {
  if (!ready) ready = pool.query(`
    SELECT pg_advisory_xact_lock(hashtextextended('gp.audit-evidence-schema.v2',0));
    CREATE INDEX IF NOT EXISTS qs_audit_chain_stream_id_idx
      ON qs_audit_logs ((metadata->'chain'->>'stream'),id DESC);
    CREATE TABLE IF NOT EXISTS audit_trail_receipts (
      id SERIAL PRIMARY KEY, aur_serial INTEGER NOT NULL, event_type TEXT NOT NULL, actor TEXT NOT NULL,
      resource_id TEXT NOT NULL, action_summary_hash TEXT NOT NULL, outcome TEXT NOT NULL,
      aur_tag TEXT, prev_aur_tag TEXT NOT NULL, keyed BOOLEAN NOT NULL DEFAULT false,
      issued_at TEXT NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT now());
    CREATE INDEX IF NOT EXISTS aur_actor_id_idx ON audit_trail_receipts(lower(actor),id);
    ALTER TABLE audit_trail_receipts ADD COLUMN IF NOT EXISTS format_version INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE audit_trail_receipts ADD COLUMN IF NOT EXISTS key_id TEXT;
    ALTER TABLE audit_trail_receipts ADD COLUMN IF NOT EXISTS previous_commitment TEXT;
    ALTER TABLE audit_trail_receipts ADD COLUMN IF NOT EXISTS prefix_snapshot_digest TEXT;
    CREATE INDEX IF NOT EXISTS aur_serial_id_idx ON audit_trail_receipts(aur_serial,id);
    CREATE INDEX IF NOT EXISTS aur_key_id_serial_idx ON audit_trail_receipts(key_id,aur_serial DESC) WHERE keyed=true;
    CREATE TABLE IF NOT EXISTS gp_radiological_evidence_runs (
      id TEXT PRIMARY KEY, owner_email TEXT NOT NULL, run JSONB NOT NULL,digest TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now());
    CREATE INDEX IF NOT EXISTS gp_rad_evidence_owner_created_idx ON gp_radiological_evidence_runs(owner_email,created_at);
    CREATE TABLE IF NOT EXISTS gp_evidence_package_snapshots (
      snapshot_id UUID PRIMARY KEY,owner_email TEXT NOT NULL,package_domain TEXT NOT NULL,
      snapshot_digest TEXT NOT NULL,package_json JSONB NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      CHECK (package_json->'integrity'->>'fullDigest' = snapshot_digest));
    CREATE INDEX IF NOT EXISTS gp_evidence_package_owner_created_idx ON gp_evidence_package_snapshots(owner_email,created_at DESC);
    ${API_AUDIT_RETENTION_INSTALL_SQL}
  `).then(() => undefined).catch(error => { ready = undefined; throw error; });
  await ready;
}
