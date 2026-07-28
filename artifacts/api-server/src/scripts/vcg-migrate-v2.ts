/**
 * VCG schema migration v2 — Gate 4 columns + intraday positions table.
 * Usage: pnpm --filter @workspace/api-server exec tsx src/scripts/vcg-migrate-v2.ts
 */
import { pool } from "@workspace/db";

const sqls = [
  // New nullable columns on vcg_trade_receipts (idempotent)
  `ALTER TABLE vcg_trade_receipts ADD COLUMN IF NOT EXISTS entry_price TEXT`,
  `ALTER TABLE vcg_trade_receipts ADD COLUMN IF NOT EXISTS exit_price TEXT`,
  `ALTER TABLE vcg_trade_receipts ADD COLUMN IF NOT EXISTS position_passed BOOLEAN`,
  `ALTER TABLE vcg_trade_receipts ADD COLUMN IF NOT EXISTS position_reason TEXT`,
  `ALTER TABLE vcg_trade_receipts ADD COLUMN IF NOT EXISTS position_tag TEXT`,
  `ALTER TABLE vcg_trade_receipts ADD COLUMN IF NOT EXISTS signal_tier TEXT`,
  `ALTER TABLE vcg_trade_receipts ADD COLUMN IF NOT EXISTS nucleus_signal_hash TEXT`,
  // Intraday position state table
  `CREATE TABLE IF NOT EXISTS vcg_intraday_positions (
    id                  SERIAL PRIMARY KEY,
    symbol              TEXT NOT NULL,
    trade_date          TEXT NOT NULL,
    open_qty            TEXT NOT NULL DEFAULT '0',
    avg_entry_price     TEXT,
    realized_pnl        TEXT NOT NULL DEFAULT '0',
    loss_count          INTEGER NOT NULL DEFAULT 0,
    last_loss_at        TEXT,
    loss_cooldown_until TEXT,
    updated_at          TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (symbol, trade_date)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_vcg_intraday_symbol_date ON vcg_intraday_positions (symbol, trade_date)`,
];

async function main() {
  console.log("[vcg-migrate-v2] Starting...");
  for (const sql of sqls) {
    await pool.query(sql);
    console.log("[vcg-migrate-v2] OK:", sql.slice(0, 80).replace(/\s+/g, " "));
  }
  console.log("[vcg-migrate-v2] Done ✓");
  await pool.end();
}

main().catch(err => {
  console.error("[vcg-migrate-v2] FAILED:", err);
  process.exit(1);
});
