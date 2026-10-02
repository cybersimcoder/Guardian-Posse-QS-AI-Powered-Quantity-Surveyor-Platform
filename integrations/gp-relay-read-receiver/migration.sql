-- Apply this migration before importing/registering kojie_readonly_relay.
-- The row is intentionally metadata-only; nonce content itself is never stored.
CREATE TABLE IF NOT EXISTS kojie_gp_relay_nonce_ledger (
    key_id          VARCHAR(64)  NOT NULL,
    tenant_id       VARCHAR(128) NOT NULL,
    nonce_digest    CHAR(64)     NOT NULL,
    relay_id        VARCHAR(128) NOT NULL,
    consumed_at_utc VARCHAR(40)  NOT NULL,
    CONSTRAINT uq_kojie_gp_relay_nonce UNIQUE (key_id, tenant_id, nonce_digest)
);

CREATE INDEX IF NOT EXISTS ix_kojie_gp_relay_nonce_cleanup
    ON kojie_gp_relay_nonce_ledger (key_id, tenant_id, consumed_at_utc);