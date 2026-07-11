/**
 * Routes: PCM-XLIX Model Deployment Receipt (MDR)
 * POST /api/deployment          — record a model deployment config at go-live
 * GET  /api/deployment/chain    — fetch the deployment receipt chain
 * GET  /api/deployment/latest   — fetch the most recent deployment receipt
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordModelDeployment,
  getMdrChain,
  getLatestDeployment,
} from "../services/modelDeploymentReceipt.js";

const router: IRouter = Router();

const ModelDeploymentSchema = z.object({
  modelId: z.string().min(1),
  modelVersion: z.string().min(1),
  endpointUrl: z.string().min(1),
  systemPromptHash: z.string().length(64, "Must be a 64-char sha256 hex string"),
  temperature: z.string().regex(/^\d+(\.\d+)?$/, "Must be a numeric string"),
  maxTokens: z.string().regex(/^\d+$/, "Must be a positive integer string"),
});

// POST /api/deployment
router.post("/", requireAdmin, async (req, res) => {
  const parsed = ModelDeploymentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const deployedBy = getUserEmail(req) ?? "unknown";

  const receipt = await recordModelDeployment({ ...parsed.data, deployedBy });
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record model deployment" });
  }

  return res.status(201).json({
    receipt,
    message: `Deployment receipt for '${parsed.data.modelId}@${parsed.data.modelVersion}' recorded by ${deployedBy} (MDR-${receipt.mdrSerial})`,
  });
});

// GET /api/deployment/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getMdrChain(100);
  return res.json({ chain, count: chain.length });
});

// GET /api/deployment/latest
router.get("/latest", requireAdmin, async (_req, res) => {
  const latest = await getLatestDeployment();
  if (!latest) {
    return res.status(404).json({ error: "No deployment receipt recorded yet" });
  }
  return res.json(latest);
});

export default router;
