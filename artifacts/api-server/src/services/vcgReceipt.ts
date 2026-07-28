/**
 * VCG Trade Governance Receipt (TGR) — v2
 * ─────────────────────────────────────────────────────────────────────────────
 * Four inspector gates seal every Velocity Capital Growth trade signal into a
 * HMAC-chained CRTA receipt before the trade can be executed.
 *
 * Gate 1 — Policy Gate:          symbol allowlist · action type · max position size
 * Gate 2 — Risk Gate:            confidence floor (tier-adjusted) · notional cap · staleness
 * Gate 3 — Provenance Gate:      strategy registration · source ID presence
 * Gate 4 — Position History Gate: loss cooldown · underwater-add block
 *
 * Signal tiers (set by signalAgeMs):
 *   hot   (≤ VCG_HOT_SIGNAL_MS,  default 500ms)  → confidence floor unchanged
 *   warm  (≤ VCG_WARM_SIGNAL_MS, default 2000ms) → confidence floor + 0.10
 *   stale (> VCG_WARM_SIGNAL_MS)                  → confidence floor + 0.20
 *
 * Nucleus signal hash:
 *   sha256(symbol ∥ action ∥ confidence ∥ strategyId ∥ sourceId ∥ ageMs ∥ tier)
 *   Proves signal data integrity at receipt time; mirrors PCM wire compaction format.
 *
 * tgrTag = HMAC(key,
 *   tradeId ∥ symbol ∥ action ∥ qty ∥ confidence
 *   ∥ policyTag ∥ riskTag ∥ provenanceTag ∥ positionTag
 *   ∥ approved ∥ issuedAt ∥ prevTgrTag)
 *
 * Dormant-until-keyed: if VCG_RECEIPT_KEY is unset, receipts are stored with
 * tgrTag=null and keyed=false. Gate logic runs regardless.
 *
 * Config env vars (all optional — fail-open defaults preserve backward compat):
 *   VCG_RECEIPT_KEY          HMAC key for the receipt chain (≥32 chars)
 *   VCG_ALLOWED_SYMBOLS      comma-separated allowlist (empty = all symbols OK)
 *   VCG_ALLOWED_STRATEGIES   comma-separated allowlist (empty = all strategies OK)
 *   VCG_MAX_QTY              max position size in shares/units (default: unlimited)
 *   VCG_MIN_CONFIDENCE       min signal confidence 0–1 (default: 0.0)
 *   VCG_MAX_NOTIONAL         max USD notional per trade (default: unlimited)
 *   VCG_MAX_SIGNAL_AGE_MS    max signal age in ms before hard reject (default: unlimited)
 *   VCG_LOSS_COOLDOWN_MS     ms to block re-entry after a loss (default: 1,800,000 = 30 min)
 *   VCG_HOT_SIGNAL_MS        age threshold for "hot" tier (default: 500)
 *   VCG_WARM_SIGNAL_MS       age threshold for "warm" tier (default: 2000)
 *   VCG_BLOCK_UNDERWATER_ADDS "true" to deny adding to underwater positions
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import { vcgTradeReceiptsTable, type VcgTradeReceipt } from "@workspace/db/schema";
import { desc, sql, count, eq, gte } from "drizzle-orm";
import {
  classifySignal,
  tierConfidenceDelta,
  nucleusSignalHash as computeNucleusHash,
  positionHistoryGate,
  recordApprovedTrade,
  getAllPositions,
  clearPositionCache,
  getTrackerConfig,
  type SignalTier,
} from "./vcgPositionTracker.js";

export const GENESIS_TGR_TAG = "0".repeat(64);
const TGR_LOCK_KEY = 0x54475200n; // "TGR\0"

export interface TradeInput {
  tradeId: string;
  symbol: string;
  action: "BUY" | "SELL" | "SHORT" | "COVER";
  qty: number;
  confidence: number;
  strategyId: string;
  sourceId: string;
  notional?: number;
  signalAgeMs?: number;
  entryPrice?: number;  // execution price for BUY / avg cost basis
  exitPrice?: number;   // execution price for SELL / COVER (for P&L)
}

interface GateResult {
  passed: boolean;
  reason: string;
  tag: string | null;
}

function getKey(): Buffer | null {
  const k = process.env.VCG_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function getAllowedSet(envVar: string): Set<string> | null {
  const raw = process.env[envVar]?.trim() ?? "";
  if (!raw) return null;
  return new Set(raw.split(",").map(s => s.trim().toUpperCase()).filter(Boolean));
}

function hmacGate(key: Buffer, parts: string[]): string {
  return createHmac("sha256", key).update(parts.join("\x00")).digest("hex");
}

// ── Gate 1: Policy ────────────────────────────────────────────────────────────
function policyGate(input: TradeInput, key: Buffer | null, issuedAt: string): GateResult {
  const allowedSymbols = getAllowedSet("VCG_ALLOWED_SYMBOLS");
  const maxQty = process.env.VCG_MAX_QTY ? Number(process.env.VCG_MAX_QTY) : null;
  const validActions = new Set(["BUY", "SELL", "SHORT", "COVER"]);

  if (!validActions.has(input.action)) {
    return { passed: false, reason: `Action '${input.action}' not in policy allowlist`, tag: null };
  }
  if (allowedSymbols && !allowedSymbols.has(input.symbol.toUpperCase())) {
    return { passed: false, reason: `Symbol '${input.symbol}' not in policy allowlist`, tag: null };
  }
  if (maxQty !== null && input.qty > maxQty) {
    return { passed: false, reason: `Qty ${input.qty} exceeds policy max ${maxQty}`, tag: null };
  }

  const tag = key
    ? hmacGate(key, [input.symbol, input.action, String(input.qty), "policy:passed", issuedAt])
    : null;
  return { passed: true, reason: "Policy gate passed", tag };
}

// ── Gate 2: Risk (tier-adjusted confidence floor) ─────────────────────────────
function riskGate(
  input: TradeInput,
  key: Buffer | null,
  policyTag: string | null,
  issuedAt: string,
  tier: SignalTier,
): GateResult {
  const baseMinConf = process.env.VCG_MIN_CONFIDENCE ? Number(process.env.VCG_MIN_CONFIDENCE) : 0;
  const maxNotional = process.env.VCG_MAX_NOTIONAL ? Number(process.env.VCG_MAX_NOTIONAL) : null;
  const maxAgeMs    = process.env.VCG_MAX_SIGNAL_AGE_MS ? Number(process.env.VCG_MAX_SIGNAL_AGE_MS) : null;

  // Tier-adjusted confidence floor — stale signals need higher conviction
  const confDelta   = tierConfidenceDelta(tier);
  const effectiveMinConf = Math.min(1.0, Math.max(0, baseMinConf + confDelta));
  const tierNote    = tier !== "unknown" ? ` [${tier} signal, floor adjusted to ${effectiveMinConf.toFixed(2)}]` : "";

  if (input.confidence < effectiveMinConf) {
    return {
      passed: false,
      reason: `Confidence ${input.confidence.toFixed(3)} below ${tier} threshold ${effectiveMinConf.toFixed(3)}${tierNote}`,
      tag: null,
    };
  }
  if (maxNotional !== null && input.notional !== undefined && input.notional > maxNotional) {
    return { passed: false, reason: `Notional $${input.notional} exceeds risk cap $${maxNotional}`, tag: null };
  }
  if (maxAgeMs !== null && input.signalAgeMs !== undefined && input.signalAgeMs > maxAgeMs) {
    return { passed: false, reason: `Signal age ${input.signalAgeMs}ms exceeds hard max ${maxAgeMs}ms`, tag: null };
  }

  const tag = key
    ? hmacGate(key, [
        String(input.confidence),
        String(input.notional ?? ""),
        String(input.signalAgeMs ?? ""),
        tier,
        "risk:passed",
        policyTag ?? "",
        issuedAt,
      ])
    : null;
  return { passed: true, reason: `Risk gate passed${tierNote}`, tag };
}

// ── Gate 3: Provenance ────────────────────────────────────────────────────────
function provenanceGate(input: TradeInput, key: Buffer | null, riskTag: string | null, issuedAt: string): GateResult {
  const allowedStrategies = getAllowedSet("VCG_ALLOWED_STRATEGIES");

  if (!input.sourceId || input.sourceId.trim() === "") {
    return { passed: false, reason: "sourceId is required for provenance gate", tag: null };
  }
  if (!input.strategyId || input.strategyId.trim() === "") {
    return { passed: false, reason: "strategyId is required for provenance gate", tag: null };
  }
  if (allowedStrategies && !allowedStrategies.has(input.strategyId.toUpperCase())) {
    return { passed: false, reason: `Strategy '${input.strategyId}' not in registered allowlist`, tag: null };
  }

  const tag = key
    ? hmacGate(key, [input.strategyId, input.sourceId, "provenance:passed", riskTag ?? "", issuedAt])
    : null;
  return { passed: true, reason: "Provenance gate passed", tag };
}

// ── TGR HMAC (now includes positionTag) ──────────────────────────────────────
function tgrHmac(
  key: Buffer,
  input: TradeInput,
  policyTag: string | null,
  riskTag: string | null,
  provenanceTag: string | null,
  positionTag: string | null,
  approved: boolean,
  issuedAt: string,
  prevTgrTag: string,
): string {
  return createHmac("sha256", key)
    .update(
      [
        input.tradeId,
        input.symbol,
        input.action,
        String(input.qty),
        String(input.confidence),
        policyTag ?? "",
        riskTag ?? "",
        provenanceTag ?? "",
        positionTag ?? "",
        approved ? "approved" : "denied",
        issuedAt,
        prevTgrTag,
      ].join("\x00"),
    )
    .digest("hex");
}

// ── Main evaluation ───────────────────────────────────────────────────────────
export async function evaluateTrade(input: TradeInput): Promise<VcgTradeReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  // Classify signal freshness BEFORE gates — affects Gate 2 confidence floor
  const tier = classifySignal(input.signalAgeMs);
  const sigHash = computeNucleusHash({
    symbol: input.symbol,
    action: input.action,
    confidence: input.confidence,
    strategyId: input.strategyId,
    sourceId: input.sourceId,
    signalAgeMs: input.signalAgeMs,
    tier,
  });

  // Run gates 1–3 synchronously (fast)
  const policy     = policyGate(input, key, issuedAt);
  const risk       = riskGate(input, key, policy.tag, issuedAt, tier);
  const provenance = provenanceGate(input, key, risk.tag, issuedAt);

  // Gate 4 — async position check (in-memory first, DB fallback)
  const posGate = await positionHistoryGate(
    input.symbol,
    input.action,
    input.entryPrice,
    key,
    provenance.tag,
    issuedAt,
  );

  const approved =
    policy.passed && risk.passed && provenance.passed && posGate.passed;

  const failedGates = [
    !policy.passed     && `Policy: ${policy.reason}`,
    !risk.passed       && `Risk: ${risk.reason}`,
    !provenance.passed && `Provenance: ${provenance.reason}`,
    !posGate.passed    && `Position: ${posGate.reason}`,
  ].filter(Boolean);
  const verdict = approved
    ? `Approved — all gates passed [${tier} signal]`
    : `Denied — ${failedGates.join("; ")}`;

  const receipt = await db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${TGR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(vcgTradeReceiptsTable)
      .orderBy(desc(vcgTradeReceiptsTable.tgrSerial))
      .limit(1);

    const prevTgrTag = prev[0]?.tgrTag ?? GENESIS_TGR_TAG;
    const nextSerial = (prev[0]?.tgrSerial ?? 0) + 1;

    const tgrTag = key
      ? tgrHmac(
          key, input,
          policy.tag, risk.tag, provenance.tag, posGate.tag,
          approved, issuedAt, prevTgrTag,
        )
      : null;

    const [row] = await tx
      .insert(vcgTradeReceiptsTable)
      .values({
        tgrSerial:          nextSerial,
        tradeId:            input.tradeId,
        symbol:             input.symbol.toUpperCase(),
        action:             input.action,
        qty:                String(input.qty),
        confidence:         String(input.confidence),
        strategyId:         input.strategyId,
        sourceId:           input.sourceId,
        notional:           input.notional !== undefined ? String(input.notional) : null,
        signalAgeMs:        input.signalAgeMs ?? null,
        entryPrice:         input.entryPrice !== undefined ? String(input.entryPrice) : null,
        exitPrice:          input.exitPrice  !== undefined ? String(input.exitPrice)  : null,
        policyPassed:       policy.passed,
        policyReason:       policy.reason,
        policyTag:          policy.tag,
        riskPassed:         risk.passed,
        riskReason:         risk.reason,
        riskTag:            risk.tag,
        provenancePassed:   provenance.passed,
        provenanceReason:   provenance.reason,
        provenanceTag:      provenance.tag,
        positionPassed:     posGate.passed,
        positionReason:     posGate.reason,
        positionTag:        posGate.tag,
        signalTier:         tier,
        nucleusSignalHash:  sigHash,
        approved,
        verdict,
        tgrTag,
        prevTgrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });

  // Update position state AFTER the receipt is committed (non-blocking)
  if (approved && receipt) {
    recordApprovedTrade({
      symbol:     input.symbol,
      action:     input.action,
      qty:        input.qty,
      entryPrice: input.entryPrice,
      exitPrice:  input.exitPrice,
    }).catch(err => console.error("[vcgReceipt] position update failed:", err));
  }

  return receipt;
}

// ── Read helpers ──────────────────────────────────────────────────────────────
export async function getTgrChain(limit = 50): Promise<VcgTradeReceipt[]> {
  return db
    .select()
    .from(vcgTradeReceiptsTable)
    .orderBy(desc(vcgTradeReceiptsTable.tgrSerial))
    .limit(limit);
}

export async function getTgrStats(): Promise<{
  total: number;
  approved: number;
  denied: number;
  last24h: number;
  keyed: boolean;
  signalTierBreakdown: Record<string, number>;
  positionDenials: number;
}> {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const [totals] = await db.select({ total: count() }).from(vcgTradeReceiptsTable);
  const [approvedCount] = await db
    .select({ approved: count() })
    .from(vcgTradeReceiptsTable)
    .where(eq(vcgTradeReceiptsTable.approved, true));
  const [recentCount] = await db
    .select({ recent: count() })
    .from(vcgTradeReceiptsTable)
    .where(gte(vcgTradeReceiptsTable.issuedAt, since));
  const [positionDenialCount] = await db
    .select({ cnt: count() })
    .from(vcgTradeReceiptsTable)
    .where(eq(vcgTradeReceiptsTable.positionPassed, false));

  // Signal tier breakdown from recent receipts
  const recentReceipts = await db
    .select({ tier: vcgTradeReceiptsTable.signalTier })
    .from(vcgTradeReceiptsTable)
    .where(gte(vcgTradeReceiptsTable.issuedAt, since))
    .limit(1000);

  const tierBreakdown: Record<string, number> = { hot: 0, warm: 0, stale: 0, unknown: 0 };
  for (const r of recentReceipts) {
    const t = r.tier ?? "unknown";
    tierBreakdown[t] = (tierBreakdown[t] ?? 0) + 1;
  }

  const total = Number(totals?.total ?? 0);
  const approved = Number(approvedCount?.approved ?? 0);

  return {
    total,
    approved,
    denied: total - approved,
    last24h: Number(recentCount?.recent ?? 0),
    keyed: !!getKey(),
    signalTierBreakdown: tierBreakdown,
    positionDenials: Number(positionDenialCount?.cnt ?? 0),
  };
}

// ── Receipt verification ───────────────────────────────────────────────────────
export interface TgrVerification {
  found: boolean;
  serial: number | null;
  tradeId: string | null;
  symbol: string | null;
  action: string | null;
  qty: string | null;
  confidence: string | null;
  strategyId: string | null;
  sourceId: string | null;
  notional: string | null;
  signalAgeMs: number | null;
  entryPrice: string | null;
  exitPrice: string | null;
  approved: boolean | null;
  verdict: string | null;
  keyed: boolean;
  tgrTag: string | null;
  prevTgrTag: string | null;
  policyPassed: boolean | null;
  riskPassed: boolean | null;
  provenancePassed: boolean | null;
  positionPassed: boolean | null;
  positionReason: string | null;
  signalTier: string | null;
  nucleusSignalHash: string | null;
  verified: boolean | null;
  issuedAt: string | null;
  hmacInputs: string[] | null;
}

export async function verifyTgrReceipt(serial: number): Promise<TgrVerification> {
  const rows = await db
    .select()
    .from(vcgTradeReceiptsTable)
    .where(eq(vcgTradeReceiptsTable.tgrSerial, serial))
    .limit(1);

  if (!rows.length) {
    return {
      found: false, serial: null, tradeId: null, symbol: null, action: null,
      qty: null, confidence: null, strategyId: null, sourceId: null,
      notional: null, signalAgeMs: null, entryPrice: null, exitPrice: null,
      approved: null, verdict: null, keyed: false, tgrTag: null, prevTgrTag: null,
      policyPassed: null, riskPassed: null, provenancePassed: null,
      positionPassed: null, positionReason: null,
      signalTier: null, nucleusSignalHash: null,
      verified: null, issuedAt: null, hmacInputs: null,
    };
  }

  const r = rows[0]!;
  const key = getKey();

  const hmacInputs = [
    r.tradeId,
    r.symbol,
    r.action,
    r.qty,
    r.confidence,
    r.policyTag ?? "",
    r.riskTag ?? "",
    r.provenanceTag ?? "",
    r.positionTag ?? "",
    r.approved ? "approved" : "denied",
    r.issuedAt,
    r.prevTgrTag,
  ];

  let verified: boolean | null = null;
  if (r.keyed && key && r.tgrTag) {
    const recomputed = createHmac("sha256", key)
      .update(hmacInputs.join("\x00"))
      .digest("hex");
    verified = recomputed === r.tgrTag;
  }

  return {
    found: true,
    serial: r.tgrSerial,
    tradeId: r.tradeId,
    symbol: r.symbol,
    action: r.action,
    qty: r.qty,
    confidence: r.confidence,
    strategyId: r.strategyId,
    sourceId: r.sourceId,
    notional: r.notional ?? null,
    signalAgeMs: r.signalAgeMs ?? null,
    entryPrice: r.entryPrice ?? null,
    exitPrice: r.exitPrice ?? null,
    approved: r.approved,
    verdict: r.verdict,
    keyed: r.keyed,
    tgrTag: r.tgrTag,
    prevTgrTag: r.prevTgrTag,
    policyPassed: r.policyPassed,
    riskPassed: r.riskPassed,
    provenancePassed: r.provenancePassed,
    positionPassed: r.positionPassed ?? null,
    positionReason: r.positionReason ?? null,
    signalTier: r.signalTier ?? null,
    nucleusSignalHash: r.nucleusSignalHash ?? null,
    verified,
    issuedAt: r.issuedAt,
    hmacInputs: r.keyed ? hmacInputs : null,
  };
}

export function getVcgPolicy() {
  const cfg = getTrackerConfig();
  return {
    allowedSymbols:      process.env.VCG_ALLOWED_SYMBOLS  || null,
    allowedStrategies:   process.env.VCG_ALLOWED_STRATEGIES || null,
    maxQty:              process.env.VCG_MAX_QTY ? Number(process.env.VCG_MAX_QTY) : null,
    minConfidence:       process.env.VCG_MIN_CONFIDENCE ? Number(process.env.VCG_MIN_CONFIDENCE) : 0,
    maxNotional:         process.env.VCG_MAX_NOTIONAL ? Number(process.env.VCG_MAX_NOTIONAL) : null,
    maxSignalAgeMs:      process.env.VCG_MAX_SIGNAL_AGE_MS ? Number(process.env.VCG_MAX_SIGNAL_AGE_MS) : null,
    receiptKeyConfigured: !!(process.env.VCG_RECEIPT_KEY && process.env.VCG_RECEIPT_KEY.length >= 32),
    // Gate 4 — Position History
    lossCooldownMs:      cfg.lossCooldownMs,
    hotSignalMs:         cfg.hotSignalMs,
    warmSignalMs:        cfg.warmSignalMs,
    warmConfPenalty:     cfg.warmConfPenalty,
    staleConfPenalty:    cfg.staleConfPenalty,
    blockUnderwaterAdds: cfg.blockUnderwaterAdds,
  };
}

// Re-export position helpers for the route layer
export { getAllPositions, clearPositionCache };
