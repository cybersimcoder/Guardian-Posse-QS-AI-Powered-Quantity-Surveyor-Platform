/**
 * VCG Position Tracker — Gate 4 backend
 * ─────────────────────────────────────────────────────────────────────────────
 * Solves the churn loop: BUY → SELL-at-loss → BUY-again same day.
 *
 * Three mechanisms:
 *   1. Loss cooldown      — after a SELL at a loss, blocks BUY of same symbol
 *                           for VCG_LOSS_COOLDOWN_MS (default 30 min)
 *   2. Underwater block   — optionally blocks adding to a position where current
 *                           market price < avg entry (VCG_BLOCK_UNDERWATER_ADDS=true)
 *   3. Nucleus signal hash — SHA-256 of compacted signal fields; proves signal
 *                            data integrity at receipt time; doubles as the
 *                            "freshness token" Nucleus PCM uses for wire compression
 *
 * Speed: in-memory Map<symbol, PositionState> is consulted first — zero DB
 * round-trip on the hot path. DB (`vcg_intraday_positions`) is the crash-
 * recovery source; state is loaded on first access per symbol per day.
 *
 * Daily reset: the trade_date is ET (America/New_York). When the local date
 * changes, position state for the prior day is treated as expired and a fresh
 * slate starts. (Server is UTC; we offset by -4/-5 h.)
 *
 * Config env vars:
 *   VCG_LOSS_COOLDOWN_MS       ms to block re-entry after a loss (default 1_800_000 = 30 min)
 *   VCG_HOT_SIGNAL_MS          max age (ms) for "hot" tier (default 500)
 *   VCG_WARM_SIGNAL_MS         max age (ms) for "warm" tier (default 2000)
 *   VCG_HOT_CONF_BONUS         confidence floor reduction for hot signals (default 0)
 *   VCG_WARM_CONF_PENALTY      confidence floor increase for warm signals (default 0.10)
 *   VCG_STALE_CONF_PENALTY     confidence floor increase for stale signals (default 0.20)
 *   VCG_BLOCK_UNDERWATER_ADDS  "true" to deny adding to underwater positions
 */

import { createHash, createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  vcgIntradayPositionsTable,
  type VcgIntradayPosition,
} from "@workspace/db/schema";
import { and, eq } from "drizzle-orm";

// ── Config ─────────────────────────────────────────────────────────────────────
export function getTrackerConfig() {
  return {
    lossCooldownMs:     Number(process.env.VCG_LOSS_COOLDOWN_MS   ?? 1_800_000),
    hotSignalMs:        Number(process.env.VCG_HOT_SIGNAL_MS      ?? 500),
    warmSignalMs:       Number(process.env.VCG_WARM_SIGNAL_MS     ?? 2_000),
    hotConfBonus:       Number(process.env.VCG_HOT_CONF_BONUS     ?? 0),
    warmConfPenalty:    Number(process.env.VCG_WARM_CONF_PENALTY  ?? 0.10),
    staleConfPenalty:   Number(process.env.VCG_STALE_CONF_PENALTY ?? 0.20),
    blockUnderwaterAdds: (process.env.VCG_BLOCK_UNDERWATER_ADDS ?? "false") === "true",
  };
}

// ── Signal tier ────────────────────────────────────────────────────────────────
export type SignalTier = "hot" | "warm" | "stale" | "unknown";

export function classifySignal(signalAgeMs: number | undefined): SignalTier {
  if (signalAgeMs === undefined || signalAgeMs === null) return "unknown";
  const cfg = getTrackerConfig();
  if (signalAgeMs <= cfg.hotSignalMs)  return "hot";
  if (signalAgeMs <= cfg.warmSignalMs) return "warm";
  return "stale";
}

/** Extra confidence penalty (positive) or reduction (negative) for this tier. */
export function tierConfidenceDelta(tier: SignalTier): number {
  const cfg = getTrackerConfig();
  switch (tier) {
    case "hot":     return -cfg.hotConfBonus;
    case "warm":    return  cfg.warmConfPenalty;
    case "stale":   return  cfg.staleConfPenalty;
    default:        return 0;
  }
}

// ── Nucleus signal hash ────────────────────────────────────────────────────────
// Lightweight PCM-style compaction: hash of the canonical signal fields proves
// data integrity at receipt time. Compacted representation mirrors the Nucleus
// codec wire format — symbol ∥ action ∥ confidence ∥ strategyId ∥ sourceId ∥ ageMs ∥ tier.
export function nucleusSignalHash(opts: {
  symbol: string;
  action: string;
  confidence: number;
  strategyId: string;
  sourceId: string;
  signalAgeMs?: number;
  tier: SignalTier;
}): string {
  const payload = [
    opts.symbol.toUpperCase(),
    opts.action,
    opts.confidence.toFixed(6),
    opts.strategyId,
    opts.sourceId,
    String(opts.signalAgeMs ?? ""),
    opts.tier,
  ].join("\x00");
  return createHash("sha256").update(payload).digest("hex");
}

// ── ET date helper ─────────────────────────────────────────────────────────────
function etDateString(now = Date.now()): string {
  // ET offset: UTC-4 (EDT) or UTC-5 (EST); approximate by checking month
  const d = new Date(now);
  const month = d.getUTCMonth() + 1; // 1-based
  const etOffsetMs = (month >= 3 && month <= 11) ? -4 * 3600_000 : -5 * 3600_000;
  const et = new Date(now + etOffsetMs);
  return `${et.getUTCFullYear()}-${String(et.getUTCMonth() + 1).padStart(2, "0")}-${String(et.getUTCDate()).padStart(2, "0")}`;
}

// ── In-memory position state ──────────────────────────────────────────────────
interface PositionState {
  symbol: string;
  date: string;
  openQty: number;
  avgEntryPrice: number | null;
  realizedPnl: number;
  lossCount: number;
  lastLossAt: number | null;         // epoch ms
  lossCooldownUntil: number | null;  // epoch ms; null = no cooldown
  loadedFromDb: boolean;
}

const positionCache = new Map<string, PositionState>();

function cacheKey(symbol: string, date: string): string {
  return `${symbol.toUpperCase()}::${date}`;
}

function freshState(symbol: string, date: string): PositionState {
  return {
    symbol: symbol.toUpperCase(),
    date,
    openQty: 0,
    avgEntryPrice: null,
    realizedPnl: 0,
    lossCount: 0,
    lastLossAt: null,
    lossCooldownUntil: null,
    loadedFromDb: false,
  };
}

function rowToState(row: VcgIntradayPosition): PositionState {
  return {
    symbol: row.symbol,
    date: row.tradeDate,
    openQty: Number(row.openQty),
    avgEntryPrice: row.avgEntryPrice !== null ? Number(row.avgEntryPrice) : null,
    realizedPnl: Number(row.realizedPnl),
    lossCount: row.lossCount,
    lastLossAt: row.lastLossAt ? new Date(row.lastLossAt).getTime() : null,
    lossCooldownUntil: row.lossCooldownUntil ? new Date(row.lossCooldownUntil).getTime() : null,
    loadedFromDb: true,
  };
}

/** Load from DB if not already in cache for today. Evicts yesterday's entries. */
async function loadState(symbol: string): Promise<PositionState> {
  const today = etDateString();
  const key = cacheKey(symbol, today);

  // Evict stale cache entries (prior days)
  for (const [k, v] of positionCache) {
    if (v.date !== today) positionCache.delete(k);
  }

  if (positionCache.has(key)) return positionCache.get(key)!;

  // Try DB
  const rows = await db
    .select()
    .from(vcgIntradayPositionsTable)
    .where(
      and(
        eq(vcgIntradayPositionsTable.symbol, symbol.toUpperCase()),
        eq(vcgIntradayPositionsTable.tradeDate, today),
      ),
    )
    .limit(1);

  const state = rows.length ? rowToState(rows[0]!) : freshState(symbol, today);
  positionCache.set(key, state);
  return state;
}

async function persistState(state: PositionState): Promise<void> {
  const values = {
    symbol: state.symbol,
    tradeDate: state.date,
    openQty: String(state.openQty),
    avgEntryPrice: state.avgEntryPrice !== null ? String(state.avgEntryPrice) : null,
    realizedPnl: String(state.realizedPnl),
    lossCount: state.lossCount,
    lastLossAt: state.lastLossAt ? new Date(state.lastLossAt).toISOString() : null,
    lossCooldownUntil: state.lossCooldownUntil
      ? new Date(state.lossCooldownUntil).toISOString()
      : null,
  };

  await db
    .insert(vcgIntradayPositionsTable)
    .values(values)
    .onConflictDoUpdate({
      target: [vcgIntradayPositionsTable.symbol, vcgIntradayPositionsTable.tradeDate],
      set: {
        openQty:           values.openQty,
        avgEntryPrice:     values.avgEntryPrice,
        realizedPnl:       values.realizedPnl,
        lossCount:         values.lossCount,
        lastLossAt:        values.lastLossAt,
        lossCooldownUntil: values.lossCooldownUntil,
        updatedAt:         new Date(),
      },
    });
}

// ── Gate 4: position history check ────────────────────────────────────────────
export interface PositionGateResult {
  passed: boolean;
  reason: string;
  tag: string | null;
  state: PositionState;
}

export async function positionHistoryGate(
  symbol: string,
  action: "BUY" | "SELL" | "SHORT" | "COVER",
  entryPrice: number | undefined,
  key: Buffer | null,
  provenanceTag: string | null,
  issuedAt: string,
): Promise<PositionGateResult> {
  const state = await loadState(symbol);
  const cfg = getTrackerConfig();
  const now = Date.now();

  if (action === "BUY" || action === "COVER") {
    // ── Loss cooldown check ────────────────────────────────────────────────────
    if (state.lossCooldownUntil && now < state.lossCooldownUntil) {
      const remainMs = state.lossCooldownUntil - now;
      const remainMin = (remainMs / 60_000).toFixed(1);
      return {
        passed: false,
        reason: `${symbol} on loss cooldown — ${state.lossCount} loss(es) today, ` +
                `cooldown expires in ${remainMin} min (${new Date(state.lossCooldownUntil).toISOString()})`,
        tag: null,
        state,
      };
    }

    // ── Underwater add check ──────────────────────────────────────────────────
    if (
      cfg.blockUnderwaterAdds &&
      state.openQty > 0 &&
      state.avgEntryPrice !== null &&
      entryPrice !== undefined &&
      entryPrice < state.avgEntryPrice
    ) {
      return {
        passed: false,
        reason: `Adding to underwater position blocked — current entry $${entryPrice.toFixed(4)} ` +
                `< avg cost $${state.avgEntryPrice.toFixed(4)} (open qty: ${state.openQty})`,
        tag: null,
        state,
      };
    }
  }

  const tag = key
    ? createHmac("sha256", key)
        .update([
          symbol,
          action,
          String(state.lossCount),
          state.lossCooldownUntil ? String(state.lossCooldownUntil) : "none",
          "position:passed",
          provenanceTag ?? "",
          issuedAt,
        ].join("\x00"))
        .digest("hex")
    : null;

  return {
    passed: true,
    reason: state.lossCount > 0
      ? `Position gate passed (${state.lossCount} loss(es) today; cooldown cleared)`
      : "Position gate passed (no losses today)",
    tag,
    state,
  };
}

// ── Position update (called after a trade is approved & inserted) ──────────────
export async function recordApprovedTrade(opts: {
  symbol: string;
  action: "BUY" | "SELL" | "SHORT" | "COVER";
  qty: number;
  entryPrice?: number;
  exitPrice?: number;
}): Promise<void> {
  const { symbol, action, qty } = opts;
  const state = await loadState(symbol);
  const cfg = getTrackerConfig();
  const now = Date.now();

  if (action === "BUY") {
    const price = opts.entryPrice;
    if (price !== undefined && price > 0) {
      const prevCost = (state.avgEntryPrice ?? 0) * state.openQty;
      state.openQty += qty;
      state.avgEntryPrice = (prevCost + price * qty) / state.openQty;
    } else {
      state.openQty += qty;
    }
  } else if (action === "SELL" || action === "COVER") {
    const exitPrice = opts.exitPrice ?? opts.entryPrice;
    const closeQty = Math.min(qty, state.openQty);

    if (exitPrice !== undefined && state.avgEntryPrice !== null && closeQty > 0) {
      const tradeGain = (exitPrice - state.avgEntryPrice) * closeQty;
      state.realizedPnl += tradeGain;

      if (tradeGain < 0) {
        // This was a losing trade — start or refresh the cooldown
        state.lossCount++;
        state.lastLossAt = now;
        state.lossCooldownUntil = now + cfg.lossCooldownMs;
      }
    }

    state.openQty = Math.max(0, state.openQty - closeQty);
    if (state.openQty === 0) state.avgEntryPrice = null;
  }

  positionCache.set(cacheKey(symbol, state.date), state);

  // Persist async — don't await on hot path
  persistState(state).catch(err => {
    console.error("[vcgPositionTracker] persistState failed:", err);
  });
}

// ── Read-only helpers ──────────────────────────────────────────────────────────
export async function getAllPositions(): Promise<PositionState[]> {
  const today = etDateString();
  const rows = await db
    .select()
    .from(vcgIntradayPositionsTable)
    .where(eq(vcgIntradayPositionsTable.tradeDate, today));

  // Merge with in-memory cache (cache is more up-to-date)
  const result: PositionState[] = rows.map(rowToState);
  for (const [, cached] of positionCache) {
    if (cached.date !== today) continue;
    const idx = result.findIndex(r => r.symbol === cached.symbol);
    if (idx >= 0) result[idx] = cached;
    else result.push(cached);
  }
  return result;
}

/** Clear the in-memory cache for a symbol (admin/test use). */
export function clearPositionCache(symbol?: string): void {
  if (symbol) {
    const today = etDateString();
    positionCache.delete(cacheKey(symbol, today));
  } else {
    positionCache.clear();
  }
}
