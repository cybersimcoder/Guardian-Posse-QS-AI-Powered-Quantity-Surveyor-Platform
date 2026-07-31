import { pool } from "../lib/db/src/index.js";

async function main() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS cn_cases (
      id SERIAL PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cn_outputs (
      id SERIAL PRIMARY KEY,
      case_id INTEGER NOT NULL REFERENCES cn_cases(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      content TEXT NOT NULL,
      ai_model TEXT,
      approved_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cn_audit_log (
      id SERIAL PRIMARY KEY,
      user_id TEXT NOT NULL,
      case_id INTEGER,
      output_id INTEGER,
      action TEXT NOT NULL,
      metadata TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cn_usage (
      id SERIAL PRIMARY KEY,
      user_id TEXT NOT NULL,
      period_month TEXT NOT NULL,
      ai_requests_used INTEGER NOT NULL DEFAULT 0,
      tier TEXT NOT NULL DEFAULT 'free',
      created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
      UNIQUE(user_id, period_month)
    );
  `);
  console.log("✓ cn_cases, cn_outputs, cn_audit_log, cn_usage created");
  await pool.end();
}

main().catch((e) => { console.error(e); process.exit(1); });
