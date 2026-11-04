/** Additive-only schema; no CRM records are replaced or copied between environments. */
export const CRM_SALES_AI_DDL = `CREATE TABLE IF NOT EXISTS crm_sales_ai_runs (
  id SERIAL PRIMARY KEY,
  owner_key TEXT NOT NULL,
  contact_id INTEGER NOT NULL,
  deal_id INTEGER,
  status TEXT NOT NULL DEFAULT 'preview',
  source JSONB NOT NULL,
  source_hash TEXT NOT NULL,
  request_json TEXT NOT NULL,
  input_hash TEXT NOT NULL,
  output_json TEXT,
  output_hash TEXT,
  model TEXT NOT NULL,
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`;
