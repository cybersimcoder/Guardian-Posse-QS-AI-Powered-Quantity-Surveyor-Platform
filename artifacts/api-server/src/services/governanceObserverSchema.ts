// Additive observer-only schema; no changes to source receipts or identities.
export const GOVERNANCE_OBSERVER_TABLES = [
  { name: "observer_delegations", ddl: `CREATE TABLE IF NOT EXISTS observer_delegations (
    id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, node_id TEXT NOT NULL,
    public_node_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
    scope TEXT NOT NULL, expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )` },
  { name: "observer_stream_heads", ddl: `CREATE TABLE IF NOT EXISTS observer_stream_heads (
    owner_id TEXT NOT NULL, node_id TEXT NOT NULL, sequence BIGINT NOT NULL DEFAULT 0,
    hash TEXT NOT NULL, PRIMARY KEY(owner_id,node_id)
  )` },
  { name: "observer_receipt_exports", ddl: `CREATE TABLE IF NOT EXISTS observer_receipt_exports (
    owner_id TEXT NOT NULL, node_id TEXT NOT NULL, sequence BIGINT NOT NULL,
    source_row_id INTEGER NOT NULL, canonical_entry TEXT NOT NULL, hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY(owner_id,node_id,sequence),
    CONSTRAINT observer_receipt_exports_source_unique UNIQUE(owner_id,node_id,source_row_id)
  )` },
];
