/**
 * Routes: PCM-LIX Bias Assessment Receipt (BAR)
 * POST /api/biasassessment        — record bias evaluation results
 * GET  /api/biasassessment/chain  — fetch the bias assessment receipt chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { createHash } from "node:crypto";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordBiasAssessment,
  getBarChain,
} from "../services/biasAssessmentReceipt.js";

const router: IRouter = Router();

const BiasAssessmentSchema = z.object({
  modelId: z.string().min(1),
  evalDatasetHash: z.string().length(64, "Must be a 64-char sha256 hex string"),
  demographicParityDelta: z.string().regex(/^-?\d+(\.\d+)?$/, "Must be a numeric string"),
  equalizedOddsDelta: z.string().regex(/^-?\d+(\.\d+)?$/, "Must be a numeric string"),
  fullMetrics: z.record(z.string(), z.unknown()).optional(),
  metricsHash: z.string().optional(), // or pre-hash
});

// POST /api/biasassessment
router.post("/", requireAdmin, async (req, res) => {
  const parsed = BiasAssessmentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const assessedBy = getUserEmail(req) ?? "unknown";

  const metricsHash =
    parsed.data.metricsHash ??
    (parsed.data.fullMetrics
      ? createHash("sha256").update(JSON.stringify(parsed.data.fullMetrics)).digest("hex")
      : createHash("sha256").update("no-full-metrics").digest("hex"));

  const receipt = await recordBiasAssessment({
    modelId: parsed.data.modelId,
    evalDatasetHash: parsed.data.evalDatasetHash,
    demographicParityDelta: parsed.data.demographicParityDelta,
    equalizedOddsDelta: parsed.data.equalizedOddsDelta,
    metricsHash,
    assessedBy,
  });

  if (!receipt) {
    return res.status(500).json({ error: "Failed to record bias assessment receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `Bias assessment recorded: '${parsed.data.modelId}' DP-delta=${parsed.data.demographicParityDelta} EO-delta=${parsed.data.equalizedOddsDelta} by ${assessedBy} (BAR-${receipt.barSerial})`,
  });
});

// GET /api/biasassessment/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getBarChain(100);
  return res.json({ chain, count: chain.length });
});

export default router;
