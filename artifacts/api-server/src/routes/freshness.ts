/**
 * Routes: PCM-XLVIII Evidence Freshness Receipt (EFR)
 * POST /api/freshness          — stamp a receipt as fresh with a validity window
 * GET  /api/freshness/chain    — fetch the EFR chain
 * GET  /api/freshness/expired  — fetch receipts past their valid-until date
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordEvidenceFreshness,
  getEfrChain,
  getExpiredReceipts,
} from "../services/evidenceFreshnessReceipt.js";

const router: IRouter = Router();

const EvidenceFreshnessSchema = z.object({
  targetReceiptType: z.enum(["hor", "mrr", "aar", "clc", "car", "ddr", "icr"]),
  targetReceiptId: z.number().int().positive(),
  targetReceiptTag: z.string().min(64).max(128),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD"),
  reevaluationTrigger: z.enum(["model_update", "regulatory_change", "drift_alert", "periodic"]),
});

// POST /api/freshness
router.post("/", requireAdmin, async (req, res) => {
  const parsed = EvidenceFreshnessSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const issuedBy = getUserEmail(req) ?? "unknown";

  const receipt = await recordEvidenceFreshness({ ...parsed.data, issuedBy });
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record evidence freshness" });
  }

  return res.status(201).json({
    receipt,
    message: `Evidence freshness stamped: ${parsed.data.targetReceiptType}#${parsed.data.targetReceiptId} valid until ${parsed.data.validUntil} (EFR-${receipt.efrSerial})`,
  });
});

// GET /api/freshness/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getEfrChain(100);
  return res.json({ chain, count: chain.length });
});

// GET /api/freshness/expired
router.get("/expired", requireAdmin, async (_req, res) => {
  const expired = await getExpiredReceipts();
  return res.json({ expired, count: expired.length });
});

export default router;
