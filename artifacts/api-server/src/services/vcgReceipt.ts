/**
 * VCG Trade Governance Receipt (TGR)
 * ─────────────────────────────────────────────────────────────────────────────
 * Three inspector gates seal every Velocity Capital Growth trade signal into a
 * HMAC-chained CRTA receipt before the trade can be executed.
 *
 * Gate 1 — Policy Gate:  symbol allowlist · action type · max position size
 * Gate 2 — Risk Gate:    confidence floor · notional cap · signal staleness
 * Gate 3 — Provenance Gate: strategy registration · source ID presence
 *
 * tgrTag = HMAC(key,
 *   tradeId ∥ symbol ∥ action ∥ qty ∥ confidence
 *   ∥ policyTag ∥ riskTag ∥ provenanceTag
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
 *   VCG_MAX_SIGNAL_AGE_MS    max signal age in ms (default: unlimited)
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import { vcgTradeReceiptsTable, type VcgTradeReceipt } from "@workspace/db/schema";
import { desc, sql, count, eq, gte } from "drizzle-orm";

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

function riskGate(input: TradeInput, key: Buffer | null, policyTag: string | null, issuedAt: string): GateResult {
  const minConf = process.env.VCG_MIN_CONFIDENCE ? Number(process.env.VCG_MIN_CONFIDENCE) : 0;
  const maxNotional = process.env.VCG_MAX_NOTIONAL ? Number(process.env.VCG_MAX_NOTIONAL) : null;
  const maxAgeMs = process.env.VCG_MAX_SIGNAL_AGE_MS ? Number(process.env.VCG_MAX_SIGNAL_AGE_MS) : null;

  if (input.confidence < minConf) {
    return { passed: false, reason: `Confidence ${input.confidence.toFixed(3)} below minimum ${minConf}`, tag: null };
  }
  if (maxNotional !== null && input.notional !== undefined && input.notional > maxNotional) {
    return { passed: false, reason: `Notional $${input.notional} exceeds risk cap $${maxNotional}`, tag: null };
  }
  if (maxAgeMs !== null && input.signalAgeMs !== undefined && input.signalAgeMs > maxAgeMs) {
    return { passed: false, reason: `Signal age ${input.signalAgeMs}ms exceeds max ${maxAgeMs}ms`, tag: null };
  }

  const tag = key
    ? hmacGate(key, [
        String(input.confidence),
        String(input.notional ?? ""),
        String(input.signalAgeMs ?? ""),
        "risk:passed",
        policyTag ?? "",
        issuedAt,
      ])
    : null;
  return { passed: true, reason: "Risk gate passed", tag };
}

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

function tgrHmac(
  key: Buffer,
  input: TradeInput,
  policyTag: string | null,
  riskTag: string | null,
  provenanceTag: string | null,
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
        approved ? "approved" : "denied",
        issuedAt,
        prevTgrTag,
      ].join("\x00"),
    )
    .digest("hex");
}

export async function evaluateTrade(input: TradeInput): Promise<VcgTradeReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  const policy = policyGate(input, key, issuedAt);
  const risk = riskGate(input, key, policy.tag, issuedAt);
  const provenance = provenanceGate(input, key, risk.tag, issuedAt);

  const approved = policy.passed && risk.passed && provenance.passed;
  const failedGates = [
    !policy.passed && `Policy: ${policy.reason}`,
    !risk.passed && `Risk: ${risk.reason}`,
    !provenance.passed && `Provenance: ${provenance.reason}`,
  ].filter(Boolean);
  const verdict = approved ? "Approved — all gates passed" : `Denied — ${failedGates.join("; ")}`;

  return db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${TGR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(vcgTradeReceiptsTable)
      .orderBy(desc(vcgTradeReceiptsTable.tgrSerial))
      .limit(1);

    const prevTgrTag = prev[0]?.tgrTag ?? GENESIS_TGR_TAG;
    const nextSerial = (prev[0]?.tgrSerial ?? 0) + 1;

    const tgrTag =
      key
        ? tgrHmac(key, input, policy.tag, risk.tag, provenance.tag, approved, issuedAt, prevTgrTag)
        : null;

    const [row] = await tx
      .insert(vcgTradeReceiptsTable)
      .values({
        tgrSerial: nextSerial,
        tradeId: input.tradeId,
        symbol: input.symbol.toUpperCase(),
        action: input.action,
        qty: String(input.qty),
        confidence: String(input.confidence),
        strategyId: input.strategyId,
        sourceId: input.sourceId,
        notional: input.notional !== undefined ? String(input.notional) : null,
        signalAgeMs: input.signalAgeMs ?? null,
        policyPassed: policy.passed,
        policyReason: policy.reason,
        policyTag: policy.tag,
        riskPassed: risk.passed,
        riskReason: risk.reason,
        riskTag: risk.tag,
        provenancePassed: provenance.passed,
        provenanceReason: provenance.reason,
        provenanceTag: provenance.tag,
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
}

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
}> {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const [totals] = await db
    .select({
      total: count(),
    })
    .from(vcgTradeReceiptsTable);
  const [approvedCount] = await db
    .select({ approved: count() })
    .from(vcgTradeReceiptsTable)
    .where(eq(vcgTradeReceiptsTable.approved, true));
  const [recentCount] = await db
    .select({ recent: count() })
    .from(vcgTradeReceiptsTable)
    .where(gte(vcgTradeReceiptsTable.issuedAt, since));

  const total = Number(totals?.total ?? 0);
  const approved = Number(approvedCount?.approved ?? 0);

  return {
    total,
    approved,
    denied: total - approved,
    last24h: Number(recentCount?.recent ?? 0),
    keyed: !!getKey(),
  };
}

// ── Receipt verification ───────────────────────────────────────────────────────
// Public: looks up a TGR receipt by serial and re-derives its HMAC tag.
// Returns the full field set used to construct the tag so the caller can
// confirm independently — without needing the key — that our output is
// consistent with what we stored.  The `verified` flag tells them whether
// the stored tgrTag matches our re-derivation.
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
  approved: boolean | null;
  verdict: string | null;
  keyed: boolean;
  tgrTag: string | null;
  prevTgrTag: string | null;
  policyPassed: boolean | null;
  riskPassed: boolean | null;
  provenancePassed: boolean | null;
  verified: boolean | null;   // null when keyed=false (cannot verify without key)
  issuedAt: string | null;
  // HMAC input fields shown in canonical order so a buyer can reconstruct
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
      notional: null, signalAgeMs: null, approved: null, verdict: null,
      keyed: false, tgrTag: null, prevTgrTag: null, policyPassed: null,
      riskPassed: null, provenancePassed: null, verified: null,
      issuedAt: null, hmacInputs: null,
    };
  }

  const r = rows[0]!;
  const key = getKey();

  // Re-derive HMAC using the exact same inputs that were stored at issue time.
  // This allows an independent auditor to confirm the stored tag is authentic.
  const hmacInputs = [
    r.tradeId,
    r.symbol,
    r.action,
    r.qty,
    r.confidence,
    r.policyTag ?? "",
    r.riskTag ?? "",
    r.provenanceTag ?? "",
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
    approved: r.approved,
    verdict: r.verdict,
    keyed: r.keyed,
    tgrTag: r.tgrTag,
    prevTgrTag: r.prevTgrTag,
    policyPassed: r.policyPassed,
    riskPassed: r.riskPassed,
    provenancePassed: r.provenancePassed,
    verified,
    issuedAt: r.issuedAt,
    hmacInputs: r.keyed ? hmacInputs : null,
  };
}

export function getVcgPolicy() {
  return {
    allowedSymbols: process.env.VCG_ALLOWED_SYMBOLS || null,
    allowedStrategies: process.env.VCG_ALLOWED_STRATEGIES || null,
    maxQty: process.env.VCG_MAX_QTY ? Number(process.env.VCG_MAX_QTY) : null,
    minConfidence: process.env.VCG_MIN_CONFIDENCE ? Number(process.env.VCG_MIN_CONFIDENCE) : 0,
    maxNotional: process.env.VCG_MAX_NOTIONAL ? Number(process.env.VCG_MAX_NOTIONAL) : null,
    maxSignalAgeMs: process.env.VCG_MAX_SIGNAL_AGE_MS ? Number(process.env.VCG_MAX_SIGNAL_AGE_MS) : null,
    receiptKeyConfigured: !!(process.env.VCG_RECEIPT_KEY && process.env.VCG_RECEIPT_KEY.length >= 32),
  };
}
