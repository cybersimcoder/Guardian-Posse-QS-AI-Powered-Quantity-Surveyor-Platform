/**
 * VCG (Velocity Capital Growth) Trade Governance Bridge — v2
 * ─────────────────────────────────────────────────────────────────────────────
 * POST /api/vcg/evaluate      — trade governance webhook (API-key gated)
 *   VCG calls this before executing each trade. Returns approved/denied +
 *   a CRTA receipt the trade must carry for audit.
 *   New in v2: entryPrice, exitPrice, Gate 4 (position history), signal tier.
 *
 * GET  /api/vcg/receipts      — audit trail (protected)
 * GET  /api/vcg/verify/:serial — public receipt verifier
 * GET  /api/vcg/policy        — current gate policy config (protected)
 * GET  /api/vcg/positions     — today's intraday position state (protected)
 * POST /api/vcg/positions/reset — clear position cache for symbol (admin)
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireApiKey, requireAuth, requireAdmin } from "../middleware/security";
import {
  evaluateTrade,
  getTgrChain,
  getTgrStats,
  getVcgPolicy,
  verifyTgrReceipt,
  getAllPositions,
  clearPositionCache,
} from "../services/vcgReceipt";

const router: IRouter = Router();

const tradeSchema = z.object({
  tradeId:      z.string().min(1).max(128),
  symbol:       z.string().min(1).max(16),
  action:       z.enum(["BUY", "SELL", "SHORT", "COVER"]),
  qty:          z.number().positive(),
  confidence:   z.number().min(0).max(1),
  strategyId:   z.string().min(1).max(128),
  sourceId:     z.string().min(1).max(256),
  notional:     z.number().positive().optional(),
  signalAgeMs:  z.number().int().nonnegative().optional(),
  entryPrice:   z.number().positive().optional(),  // execution price for BUY
  exitPrice:    z.number().positive().optional(),   // execution price for SELL/COVER
});

// ── POST /api/vcg/evaluate ────────────────────────────────────────────────────
router.post("/vcg/evaluate", requireApiKey, async (req, res) => {
  const parsed = tradeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid trade input", issues: parsed.error.issues });
    return;
  }

  const receipt = await evaluateTrade(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to evaluate trade" });
    return;
  }

  res.status(receipt.approved ? 200 : 403).json({
    approved:   receipt.approved,
    verdict:    receipt.verdict,
    receiptId:  receipt.id,
    tgrSerial:  receipt.tgrSerial,
    tgrTag:     receipt.tgrTag,
    keyed:      receipt.keyed,
    signalTier: receipt.signalTier,
    nucleusSignalHash: receipt.nucleusSignalHash,
    gates: {
      policy:    { passed: receipt.policyPassed,    reason: receipt.policyReason    },
      risk:      { passed: receipt.riskPassed,       reason: receipt.riskReason       },
      provenance:{ passed: receipt.provenancePassed, reason: receipt.provenanceReason },
      position:  { passed: receipt.positionPassed,   reason: receipt.positionReason   },
    },
    issuedAt: receipt.issuedAt,
  });
});

// ── GET /api/vcg/receipts ─────────────────────────────────────────────────────
router.get("/vcg/receipts", requireAuth, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const [chain, stats] = await Promise.all([getTgrChain(limit), getTgrStats()]);
  res.json({ chain, stats, count: chain.length });
});

// ── GET /api/vcg/verify/:serial ───────────────────────────────────────────────
router.get("/vcg/verify/:serial", async (req, res) => {
  const serial = Number(req.params.serial);
  if (!Number.isInteger(serial) || serial < 1) {
    res.status(400).json({ error: "serial must be a positive integer" });
    return;
  }
  const result = await verifyTgrReceipt(serial);
  if (!result.found) {
    res.status(404).json({ error: `TGR-${serial} not found` });
    return;
  }
  res.json(result);
});

// ── GET /api/vcg/policy ───────────────────────────────────────────────────────
router.get("/vcg/policy", requireAuth, async (_req, res) => {
  res.json(getVcgPolicy());
});

// ── GET /api/vcg/positions ───────────────────────────────────────────────────
// Today's intraday position state — useful for VCG dashboard and debugging.
router.get("/vcg/positions", requireAuth, async (_req, res) => {
  const positions = await getAllPositions();
  res.json({
    date: new Date().toISOString().slice(0, 10),
    positions,
    count: positions.length,
  });
});

// ── POST /api/vcg/positions/reset ────────────────────────────────────────────
// Admin: clear the in-memory position cache (and optionally a specific symbol).
// Useful for resetting a stuck loss-cooldown without waiting for market close.
router.post("/vcg/positions/reset", requireAdmin, async (req, res) => {
  const schema = z.object({ symbol: z.string().min(1).max(16).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }
  clearPositionCache(parsed.data.symbol);
  res.json({
    cleared: parsed.data.symbol ?? "all",
    note: "In-memory cache cleared. DB state unchanged — position will reload from DB on next trade.",
  });
});

export default router;
