/**
 * Routes: PCM-CVII Inference CRTA Bridge (ICB)
 * POST /api/inference-crta/record    — record a signed inference receipt
 * GET  /api/inference-crta/receipts  — fetch chain (admin/Clerk)
 * GET  /api/inference-crta/stats     — live stats (admin)
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireApiKey, requireAdmin } from "../middleware/security.js";
import {
  recordInference,
  getInferenceChain,
  getInferenceStats,
} from "../services/inferenceReceipt.js";

const router: IRouter = Router();

const RecordSchema = z.object({
  runId:        z.string().min(1),
  modelId:      z.string().min(1),
  modelVersion: z.string().min(1),
  inputHash:    z.string().length(64, "inputHash must be a sha256 hex digest (64 chars)"),
  outputHash:   z.string().length(64, "outputHash must be a sha256 hex digest (64 chars)"),
  latencyMs:    z.number().int().nonnegative(),
  purpose:      z.string().optional(),
  callerAgent:  z.string().optional(),
});

// POST /api/inference-crta/record — api-key gated (AI agents, pipeline hooks call this)
router.post("/record", requireApiKey, async (req, res) => {
  const parsed = RecordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }
  const receipt = await recordInference(parsed.data);
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record inference receipt" });
  }
  return res.status(201).json({
    receiptId: receipt.id,
    icrSerial: receipt.icrSerial,
    icrRoot:   receipt.icrRoot,
    icrTag:    receipt.icrTag,
    keyed:     receipt.keyed,
    issuedAt:  receipt.issuedAt,
    note: receipt.keyed
      ? "HMAC-SHA-256 inference chain active"
      : "Dormant-until-keyed: set ICB_RECEIPT_KEY (≥32 chars) to activate chain",
  });
});

// GET /api/inference-crta/receipts
router.get("/receipts", requireAdmin, async (req, res) => {
  const limit = Math.min(parseInt(String(req.query.limit ?? "50"), 10), 200);
  const chain = await getInferenceChain(limit);
  const stats = await getInferenceStats();
  return res.json({ chain, stats, count: chain.length });
});

// GET /api/inference-crta/stats
router.get("/stats", requireAdmin, async (_req, res) => {
  const stats = await getInferenceStats();
  return res.json(stats);
});

export default router;
