import { pool } from "@workspace/db";

let readiness: Promise<void> | undefined;

/** Idempotent compatibility bootstrap for installations where migrations run
 * after the API starts. It creates metadata-only tables and additive columns;
 * it never drops, rewrites, or migrates private material. */
export function ensureGuardianFabricReady(): Promise<void> {
  readiness ??= (async () => {
    await pool.query(`CREATE TABLE IF NOT EXISTS guardian_partner_keys (
      id SERIAL PRIMARY KEY, tenant_id TEXT NOT NULL, partner_id TEXT NOT NULL, key_id TEXT NOT NULL, public_key_pem TEXT NOT NULL, fingerprint TEXT NOT NULL,
      active BOOLEAN NOT NULL DEFAULT true, revoked_at TIMESTAMPTZ, expires_at TIMESTAMPTZ, enrolled_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(tenant_id,partner_id,key_id))`);
    await pool.query(`CREATE TABLE IF NOT EXISTS guardian_connections (
      id SERIAL PRIMARY KEY, tenant_id TEXT NOT NULL, project_id INTEGER NOT NULL, pilot_id TEXT NOT NULL, partner_id TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'DISCOVERED', mode TEXT NOT NULL DEFAULT 'POLL', pinned_manifest_digest TEXT, pinned_key_fingerprint TEXT, discovery_error TEXT,
       last_discovery_at TIMESTAMPTZ, last_signed_exchange_at TIMESTAMPTZ, last_ack_at TIMESTAMPTZ, backlog_count INTEGER NOT NULL DEFAULT 0, polling_delay_ms INTEGER, key_id TEXT, manifest_digest TEXT, manifest JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(tenant_id,project_id,pilot_id,partner_id))`);
    await pool.query(`CREATE TABLE IF NOT EXISTS guardian_envelopes (
      id SERIAL PRIMARY KEY, tenant_id TEXT NOT NULL, project_id INTEGER NOT NULL, pilot_id TEXT NOT NULL, direction TEXT NOT NULL, sender TEXT NOT NULL, recipient TEXT NOT NULL,
      key_id TEXT NOT NULL, message_id TEXT NOT NULL, sequence TEXT NOT NULL, purpose TEXT NOT NULL, classification TEXT NOT NULL, payload_sha256 TEXT NOT NULL, payload_byte_count INTEGER NOT NULL,
      payload_reference TEXT NOT NULL, manifest_digest TEXT NOT NULL, previous_receipt_hash TEXT, issued_at TIMESTAMPTZ NOT NULL, expires_at TIMESTAMPTZ NOT NULL, nonce TEXT NOT NULL,
      signature TEXT NOT NULL, canonical_sha256 TEXT NOT NULL, canonical_preimage TEXT NOT NULL DEFAULT '', state TEXT NOT NULL, original_message_id TEXT, lease_token TEXT, lease_until TIMESTAMPTZ,
      approved_by TEXT, approved_at TIMESTAMPTZ, signed_by TEXT, signed_at TIMESTAMPTZ, submitted_at TIMESTAMPTZ, submission_attempts INTEGER NOT NULL DEFAULT 0, submission_error TEXT,
       rejected_at TIMESTAMPTZ, rejection_reason TEXT, expired_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ, received_at TIMESTAMPTZ, evidence_projection_id TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(sender,key_id,message_id), UNIQUE(sender,key_id,sequence))`);
    await pool.query(`CREATE TABLE IF NOT EXISTS guardian_acks (
      id SERIAL PRIMARY KEY, envelope_message_id TEXT NOT NULL, sender TEXT NOT NULL, recipient TEXT NOT NULL, key_id TEXT NOT NULL, disposition TEXT NOT NULL,
      issued_at TIMESTAMPTZ NOT NULL, signature TEXT NOT NULL, canonical_sha256 TEXT NOT NULL, envelope_canonical_sha256 TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'DRAFT',
       preimage TEXT NOT NULL DEFAULT '', reason TEXT, drafted_by TEXT, signed_by TEXT, signed_at TIMESTAMPTZ, published_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(envelope_message_id,sender,key_id))`);
    await pool.query(`CREATE TABLE IF NOT EXISTS guardian_ack_query_nonces (
      id SERIAL PRIMARY KEY, tenant_id TEXT NOT NULL, sender TEXT NOT NULL, key_id TEXT NOT NULL, nonce TEXT NOT NULL, message_id TEXT NOT NULL,
      used_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(tenant_id,sender,key_id,nonce))`);
    await pool.query(`CREATE TABLE IF NOT EXISTS guardian_audit_events (
      id SERIAL PRIMARY KEY, tenant_id TEXT NOT NULL, event_type TEXT NOT NULL, actor_id TEXT NOT NULL, entity_id TEXT NOT NULL, payload_sha256 TEXT NOT NULL,
      previous_event_sha256 TEXT, event_sha256 TEXT NOT NULL UNIQUE, metadata JSONB NOT NULL, occurred_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    // Additive upgrades for deployments created by the first v1 foundation.
    for (const statement of [
      "ALTER TABLE guardian_envelopes ADD COLUMN IF NOT EXISTS canonical_preimage TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE guardian_envelopes ADD COLUMN IF NOT EXISTS approved_by TEXT",
      "ALTER TABLE guardian_envelopes ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ",
      "ALTER TABLE guardian_envelopes ADD COLUMN IF NOT EXISTS submission_attempts INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE guardian_acks ADD COLUMN IF NOT EXISTS envelope_canonical_sha256 TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE guardian_acks ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT 'DRAFT'",
       "ALTER TABLE guardian_connections ADD COLUMN IF NOT EXISTS manifest JSONB",
       "ALTER TABLE guardian_envelopes ADD COLUMN IF NOT EXISTS evidence_projection_id TEXT",
       "ALTER TABLE guardian_acks ADD COLUMN IF NOT EXISTS preimage TEXT NOT NULL DEFAULT ''",
       "ALTER TABLE guardian_acks ADD COLUMN IF NOT EXISTS reason TEXT",
    ]) await pool.query(statement);
  })();
  return readiness;
}