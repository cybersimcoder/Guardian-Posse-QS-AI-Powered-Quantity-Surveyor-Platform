/**
 * VCG (Velocity Capital Growth) Trade Governance Bridge
 * ─────────────────────────────────────────────────────────────────────────────
 * POST /api/vcg/evaluate   — trade governance webhook (API-key gated)
 *   VCG calls this before executing each trade. Returns approved/denied +
 *   a CRTA receipt the trade must carry for audit.
 *
 * GET  /api/vcg/receipts   — audit trail (protected)
 * GET  /api/vcg/policy     — current gate policy config (protected)
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireApiKey, requireAuth } from "../middleware/security";
import { evaluateTrade, getTgrChain, getTgrStats, getVcgPolicy, verifyTgrReceipt } from "../services/vcgReceipt";

const router: IRouter = Router();

const tradeSchema = z.object({
  tradeId: z.string().min(1).max(128),
  symbol: z.string().min(1).max(16),
  action: z.enum(["BUY", "SELL", "SHORT", "COVER"]),
  qty: z.number().positive(),
  confidence: z.number().min(0).max(1),
  strategyId: z.string().min(1).max(128),
  sourceId: z.string().min(1).max(256),
  notional: z.number().positive().optional(),
  signalAgeMs: z.number().int().nonnegative().optional(),
});

// ── POST /api/vcg/evaluate ────────────────────────────────────────────────────
// VCG calls this webhook before executing any trade. API-key gated (x-api-key
// header matching KOJIE_API_KEY). Returns { approved, verdict, receipt }.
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
    approved: receipt.approved,
    verdict: receipt.verdict,
    receiptId: receipt.id,
    tgrSerial: receipt.tgrSerial,
    tgrTag: receipt.tgrTag,
    keyed: receipt.keyed,
    gates: {
      policy: { passed: receipt.policyPassed, reason: receipt.policyReason },
      risk:   { passed: receipt.riskPassed,   reason: receipt.riskReason   },
      provenance: { passed: receipt.provenancePassed, reason: receipt.provenanceReason },
    },
    issuedAt: receipt.issuedAt,
  });
});

// ── GET /api/vcg/receipts ─────────────────────────────────────────────────────
// Audit trail — last N receipts in reverse chronological order.
router.get("/vcg/receipts", requireAuth, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const [chain, stats] = await Promise.all([getTgrChain(limit), getTgrStats()]);
  res.json({ chain, stats, count: chain.length });
});

// ── GET /api/vcg/verify/:serial ───────────────────────────────────────────────
// Public receipt verifier — no auth required. Returns the full field set used
// to construct the TGR HMAC tag, plus server-side re-derivation result.
// Any party can confirm the receipt is unmodified without holding the key.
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
// Current gate policy derived from env vars. Read-only.
router.get("/vcg/policy", requireAuth, async (_req, res) => {
  res.json(getVcgPolicy());
});

export default router;
