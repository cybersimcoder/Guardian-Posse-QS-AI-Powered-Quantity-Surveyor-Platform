/**
 * One-time migration: create loot_artifacts table.
 * Run with: npx tsx lib/db/scripts/migrate-loot-artifacts.ts
 */
import pg from "pg";

const { Pool } = pg;

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

await pool.query(`
  CREATE TABLE IF NOT EXISTS loot_artifacts (
    id              SERIAL PRIMARY KEY,
    loot_id         TEXT NOT NULL UNIQUE,
    timestamp       TEXT NOT NULL,
    device          TEXT NOT NULL,
    file_count      INTEGER NOT NULL DEFAULT 0,
    node_id         TEXT NOT NULL DEFAULT 'pi2-unknown',
    summary         TEXT NOT NULL,
    compliance_flags TEXT NOT NULL DEFAULT '[]',
    cmmc            TEXT NOT NULL DEFAULT '[]',
    nist            TEXT NOT NULL DEFAULT '[]',
    crta_tag        TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`);

console.log("[migrate] loot_artifacts table ready");
await pool.end();
