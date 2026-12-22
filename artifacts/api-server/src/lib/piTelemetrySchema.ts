import { pool } from "@workspace/db";

/** Shared by explicit native repair, startup and authenticated telemetry routes. */
export const PI_TELEMETRY_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS pi_telemetry_nodes (
 id SERIAL PRIMARY KEY, node_id TEXT NOT NULL UNIQUE,
 role TEXT NOT NULL DEFAULT 'field', label TEXT NOT NULL DEFAULT 'Pi Node',
 last_seen TIMESTAMPTZ, status TEXT NOT NULL DEFAULT 'unknown',
 ip_address TEXT, registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS pi_telemetry_packets (
 id SERIAL PRIMARY KEY, node_id TEXT NOT NULL, epoch_seq BIGINT NOT NULL,
 payload JSONB NOT NULL DEFAULT '{}', crta_hash TEXT,
 verified BOOLEAN NOT NULL DEFAULT FALSE, received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS pi_telemetry_node_keys (
 key_id TEXT PRIMARY KEY, node_id TEXT NOT NULL, public_key_pem TEXT NOT NULL,
 algorithm TEXT NOT NULL DEFAULT 'Ed25519', status TEXT NOT NULL DEFAULT 'active',
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), revoked_at TIMESTAMPTZ,
 public_node_id TEXT, public_key_id TEXT, owner_id TEXT, deployment_id TEXT
);
CREATE TABLE IF NOT EXISTS pi_telemetry_bootstrap_tokens (
 token_id TEXT PRIMARY KEY, node_id TEXT NOT NULL, token_hash TEXT NOT NULL,
 expires_at TIMESTAMPTZ NOT NULL, consumed_at TIMESTAMPTZ, enrolled_key_id TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE pi_telemetry_bootstrap_tokens
 ADD COLUMN IF NOT EXISTS enrolled_key_id TEXT,
 ADD COLUMN IF NOT EXISTS owner_id TEXT, ADD COLUMN IF NOT EXISTS deployment_id TEXT;
ALTER TABLE pi_telemetry_node_keys
 ADD COLUMN IF NOT EXISTS public_node_id TEXT, ADD COLUMN IF NOT EXISTS public_key_id TEXT,
 ADD COLUMN IF NOT EXISTS owner_id TEXT, ADD COLUMN IF NOT EXISTS deployment_id TEXT;
ALTER TABLE pi_telemetry_nodes
 ADD COLUMN IF NOT EXISTS owner_id TEXT, ADD COLUMN IF NOT EXISTS deployment_id TEXT,
 ADD COLUMN IF NOT EXISTS last_verified_seq BIGINT,
 ADD COLUMN IF NOT EXISTS last_verified_receipt_hash TEXT,
 ADD COLUMN IF NOT EXISTS last_verified_at TIMESTAMPTZ;
ALTER TABLE pi_telemetry_packets
 ADD COLUMN IF NOT EXISTS owner_id TEXT, ADD COLUMN IF NOT EXISTS deployment_id TEXT,
 ADD COLUMN IF NOT EXISTS accepted BOOLEAN NOT NULL DEFAULT TRUE,
 ADD COLUMN IF NOT EXISTS receipt_version SMALLINT, ADD COLUMN IF NOT EXISTS key_id TEXT,
 ADD COLUMN IF NOT EXISTS issued_at TIMESTAMPTZ, ADD COLUMN IF NOT EXISTS prev_receipt_hash TEXT,
 ADD COLUMN IF NOT EXISTS signature TEXT, ADD COLUMN IF NOT EXISTS receipt_hash TEXT,
 ADD COLUMN IF NOT EXISTS crypto_status TEXT NOT NULL DEFAULT 'legacy',
 ADD COLUMN IF NOT EXISTS crypto_error TEXT, ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS edge_pairing_tickets (
 id BIGSERIAL PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, owner_id TEXT NOT NULL,
 node_id TEXT NOT NULL, expires_at TIMESTAMPTZ NOT NULL,
 consumed_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_edge_pairing_tickets_expiry
 ON edge_pairing_tickets(expires_at) WHERE consumed_at IS NULL;
CREATE TABLE IF NOT EXISTS edge_node_identities (
 node_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, public_key_pem TEXT NOT NULL,
 key_fingerprint TEXT NOT NULL, last_sequence BIGINT NOT NULL DEFAULT 0,
 enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_seen_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_edge_identity_owner_node ON edge_node_identities(owner_id,node_id);
UPDATE pi_telemetry_packets SET accepted=TRUE, verified=FALSE, crypto_status='legacy'
 WHERE receipt_version IS NULL
   AND (accepted IS DISTINCT FROM TRUE OR verified IS DISTINCT FROM FALSE OR crypto_status IS DISTINCT FROM 'legacy');
CREATE INDEX IF NOT EXISTS idx_ptp_node_id ON pi_telemetry_packets(node_id);
CREATE INDEX IF NOT EXISTS idx_ptp_received ON pi_telemetry_packets(received_at DESC);
CREATE INDEX IF NOT EXISTS idx_ptp_receipt_hash ON pi_telemetry_packets(receipt_hash);
CREATE INDEX IF NOT EXISTS idx_ptp_verified_chain ON pi_telemetry_packets(node_id,epoch_seq)
 WHERE crypto_status='verified';
CREATE UNIQUE INDEX IF NOT EXISTS uq_ptp_verified_node_sequence
 ON pi_telemetry_packets(node_id,epoch_seq) WHERE crypto_status='verified';
DROP INDEX IF EXISTS uq_ptp_verified_receipt_hash;
CREATE UNIQUE INDEX IF NOT EXISTS uq_ptp_verified_unscoped_receipt_hash
 ON pi_telemetry_packets(receipt_hash)
 WHERE receipt_hash IS NOT NULL AND crypto_status='verified' AND owner_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_ptp_verified_scoped_receipt_hash
 ON pi_telemetry_packets(owner_id,receipt_hash)
 WHERE receipt_hash IS NOT NULL AND crypto_status='verified' AND owner_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_ptp_verified_key_received ON pi_telemetry_packets(node_id,key_id,received_at DESC)
 WHERE accepted=TRUE AND crypto_status='verified';
CREATE UNIQUE INDEX IF NOT EXISTS uq_ptnk_scoped_wire_identity
 ON pi_telemetry_node_keys(owner_id,public_node_id,public_key_id) WHERE owner_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_ptnk_owner_active ON pi_telemetry_node_keys(owner_id,status,created_at DESC)
 WHERE owner_id IS NOT NULL;
`;

export const PI_TELEMETRY_SCHEMA_CHECK_SQL = `
SELECT
 to_regclass('pi_telemetry_nodes') IS NOT NULL AS nodes,
 to_regclass('pi_telemetry_packets') IS NOT NULL AS packets,
 to_regclass('pi_telemetry_node_keys') IS NOT NULL AS node_keys,
 to_regclass('pi_telemetry_bootstrap_tokens') IS NOT NULL AS bootstrap_tokens,
 to_regclass('edge_pairing_tickets') IS NOT NULL AS edge_tickets,
 to_regclass('edge_node_identities') IS NOT NULL AS edge_identities,
 EXISTS(SELECT 1 FROM pg_attribute
   WHERE attrelid=to_regclass('pi_telemetry_nodes') AND attname='owner_id'
   AND NOT attisdropped) AS owner_binding,
 EXISTS(SELECT 1 FROM pg_attribute
   WHERE attrelid=to_regclass('pi_telemetry_packets') AND attname='signature'
   AND NOT attisdropped) AS signed_receipts,
 NOT EXISTS (
   SELECT 1 FROM (VALUES
     ('pi_telemetry_nodes','deployment_id'),('pi_telemetry_nodes','last_verified_seq'),
     ('pi_telemetry_nodes','last_verified_receipt_hash'),('pi_telemetry_nodes','last_verified_at'),
     ('pi_telemetry_node_keys','owner_id'),('pi_telemetry_node_keys','public_node_id'),
     ('pi_telemetry_node_keys','public_key_id'),('pi_telemetry_node_keys','public_key_pem'),
     ('pi_telemetry_bootstrap_tokens','owner_id'),('pi_telemetry_bootstrap_tokens','enrolled_key_id'),
     ('pi_telemetry_packets','owner_id'),('pi_telemetry_packets','receipt_version'),
     ('pi_telemetry_packets','crypto_status'),('pi_telemetry_packets','receipt_hash'),
     ('pi_telemetry_packets','prev_receipt_hash'),('pi_telemetry_packets','key_id'),
     ('pi_telemetry_packets','accepted'),('pi_telemetry_packets','issued_at')
   ) AS expected(relation_name,column_name)
   WHERE NOT EXISTS (
     SELECT 1 FROM pg_attribute
     WHERE attrelid=to_regclass(expected.relation_name)
       AND attname=expected.column_name AND NOT attisdropped
   )
 ) AS receipt_contract_columns,
 to_regclass('uq_ptp_verified_node_sequence') IS NOT NULL
   AND to_regclass('uq_ptp_verified_scoped_receipt_hash') IS NOT NULL
   AND to_regclass('uq_ptnk_scoped_wire_identity') IS NOT NULL AS replay_indexes
`;

const verifiedSchemaByPool = new WeakMap<object, Promise<void>>();

function isSchemaReadyRow(row: Record<string, unknown> | undefined): boolean {
  if (!row) return false;
  const values = Object.values(row);
  return values.length > 0 && values.every((value) => value === true);
}

/**
 * Ensures the Pi telemetry schema exists without taking table locks on already-migrated databases.
 *
 * 1. Memoizes verified readiness per database pool so hot telemetry routes do zero extra queries.
 * 2. Checks lock-free `pg_catalog` metadata (`PI_TELEMETRY_SCHEMA_CHECK_SQL`) first; if every
 *    required table, column, and index already exists, skips DDL and legacy row updates completely.
 * 3. Only acquires the advisory lock and runs `PI_TELEMETRY_SCHEMA_SQL` when objects are missing.
 */
export async function ensurePiTelemetrySchema(database = pool): Promise<void> {
  const existing = verifiedSchemaByPool.get(database);
  if (existing) {
    return existing;
  }

  const pending = (async () => {
    const check = await database.query(PI_TELEMETRY_SCHEMA_CHECK_SQL);
    if (isSchemaReadyRow(check.rows[0] as Record<string, unknown> | undefined)) {
      return;
    }

    const client = await database.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL lock_timeout = '10s'");
      await client.query("SET LOCAL statement_timeout = '30s'");
      await client.query("SELECT pg_advisory_xact_lock(942102, 1)");
      const recheck = await client.query(PI_TELEMETRY_SCHEMA_CHECK_SQL);
      if (!isSchemaReadyRow(recheck.rows[0] as Record<string, unknown> | undefined)) {
        await client.query(PI_TELEMETRY_SCHEMA_SQL);
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  })();

  verifiedSchemaByPool.set(database, pending);
  try {
    await pending;
  } catch (error) {
    if (verifiedSchemaByPool.get(database) === pending) {
      verifiedSchemaByPool.delete(database);
    }
    throw error;
  }
}
