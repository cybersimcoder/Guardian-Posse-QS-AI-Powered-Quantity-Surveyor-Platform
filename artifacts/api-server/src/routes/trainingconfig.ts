/**
 * Routes: PCM-LVIII Training Configuration Receipt (TCR)
 * POST /api/trainingconfig        — certify a training run configuration
 * GET  /api/trainingconfig/chain  — fetch the training config receipt chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordTrainingCertification,
  getTcrChain,
} from "../services/trainingConfigReceipt.js";

const router: IRouter = Router();

const TrainingConfigSchema = z.object({
  modelId: z.string().min(1),
  datasetHash: z.string().length(64, "Must be a 64-char sha256 hex string"),
  hyperparamsHash: z.string().length(64, "Must be a 64-char sha256 hex string"),
  frameworkId: z.string().min(1),
  computeBudget: z.string().min(1),
});

// POST /api/trainingconfig
router.post("/", requireAdmin, async (req, res) => {
  const parsed = TrainingConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const certifiedBy = getUserEmail(req) ?? "unknown";

  const receipt = await recordTrainingCertification({ ...parsed.data, certifiedBy });
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record training config receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `Training config certified: '${parsed.data.modelId}' on ${parsed.data.frameworkId} (compute: ${parsed.data.computeBudget}) by ${certifiedBy} (TCR-${receipt.tcrSerial})`,
  });
});

// GET /api/trainingconfig/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getTcrChain(100);
  return res.json({ chain, count: chain.length });
});

export default router;
