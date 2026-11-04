/** Mutable CRM relationship metadata is separate from immutable event receipts. */
export const CONVENTION_CONTACT_LINK_DDL = `CREATE TABLE IF NOT EXISTS convention_contact_links (
  interaction_id TEXT PRIMARY KEY,
  contact_id INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`;
