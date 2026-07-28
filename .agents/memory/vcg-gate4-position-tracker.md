---
name: VCG Gate 4 — Position History & Loss Cooldown
description: How the churn-loop bug (buy→sell-at-loss→buy-again same day) was fixed; position tracker architecture; signal tier system; Nucleus hash.
---

## The bug
Strategy oscillated: BUY → price drops → SELL at loss → strategy sees "lower price = opportunity" → BUY again.
Gates 1–3 (Policy/Risk/Provenance) were stateless per trade — no awareness of position history.

## Fix

### Gate 4: Position History Gate (`vcgPositionTracker.ts`)
- **In-memory `Map<symbol::date, PositionState>`** checked first — zero DB round-trip on hot path.
- **`vcg_intraday_positions`** table (crash-recovery source; loaded on first access per symbol per day).
- After approved SELL where `exitPrice < avgEntryPrice`: marks `lossCooldownUntil = now + VCG_LOSS_COOLDOWN_MS`.
- BUY of symbol within cooldown → **DENY** with message: "NVDA on loss cooldown — N loss(es) today, expires in X min".
- Optional: `VCG_BLOCK_UNDERWATER_ADDS=true` blocks adding to a position where `entryPrice < avgEntryPrice`.

### Signal tiers (Gate 2 confidence floor adjustment)
- `hot` (≤ VCG_HOT_SIGNAL_MS, default 500ms): confidence floor unchanged
- `warm` (≤ VCG_WARM_SIGNAL_MS, default 2000ms): floor + 0.10
- `stale` (> 2000ms): floor + 0.20
- Tier is classified before gates run; affects Gate 2 only; included in receipt and verdict string.

### Nucleus signal hash
- `sha256(symbol ∥ action ∥ confidence ∥ strategyId ∥ sourceId ∥ signalAgeMs ∥ tier)` — proves signal data integrity at receipt time; mirrors PCM wire compaction format.
- Stored as `nucleus_signal_hash` on every receipt.

### TGR HMAC extended
- `positionTag` is now included in the TGR HMAC chain (after provenanceTag); `prevTgrTag` now covers all 4 gates.

## Schema additions

### `vcg_trade_receipts` (new nullable columns — added via migration)
`entry_price, exit_price, position_passed, position_reason, position_tag, signal_tier, nucleus_signal_hash`

### `vcg_intraday_positions` (new table)
`id, symbol, trade_date, open_qty, avg_entry_price, realized_pnl, loss_count, last_loss_at, loss_cooldown_until, updated_at` — UNIQUE(symbol, trade_date).

## New API endpoints
- `GET /api/vcg/positions` (auth) — today's intraday position state
- `POST /api/vcg/positions/reset` (admin) — clears in-memory cache; useful to manually lift a stuck cooldown

## Env vars
- `VCG_LOSS_COOLDOWN_MS` — ms to block re-entry after loss (default 1,800,000 = 30 min)
- `VCG_HOT_SIGNAL_MS` — max age for "hot" tier (default 500)
- `VCG_WARM_SIGNAL_MS` — max age for "warm" tier (default 2000)
- `VCG_WARM_CONF_PENALTY` — confidence delta for warm tier (default 0.10)
- `VCG_STALE_CONF_PENALTY` — confidence delta for stale tier (default 0.20)
- `VCG_BLOCK_UNDERWATER_ADDS` — "true" to deny adding to underwater positions (default false)

## Migration script
`artifacts/api-server/src/scripts/vcg-migrate-v2.ts` — run once: `pnpm --filter @workspace/api-server exec tsx src/scripts/vcg-migrate-v2.ts`

**Why:**
Position P&L computation requires knowing cost basis. The in-memory Map gives sub-millisecond gate evaluation; the DB gives crash recovery. `recordApprovedTrade` is called after DB commit (fire-and-forget) so it never blocks the receipt response.

**How to apply:**
Any new VCG route or gate must import from `vcgPositionTracker.ts` — never compute P&L inline in routes. `positionPassed` being null on old receipts is expected; treat as "gate not run" not "passed".
