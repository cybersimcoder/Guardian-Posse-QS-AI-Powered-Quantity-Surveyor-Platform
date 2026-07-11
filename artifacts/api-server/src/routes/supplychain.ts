/**
 * Routes: PCM-LVII Supply Chain Receipt (SCR)
 * POST /api/supplychain          — certify AI model supply chain provenance
 * GET  /api/supplychain/chain    — fetch the supply chain receipt chain
 * GET  /api/supplychain/:modelId — fetch latest receipt for a specific model
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordSupplyChainCertification,
  getScrChain,
  getLatestSupplyChain,
} from "../services/supplyChainReceipt.js";

const router: IRouter = Router();

const SupplyChainSchema = z.object({
  modelId: z.string().min(1),
  baseModelId: z.string().min(1),
  trainingDataSourceHash: z.string().length(64, "Must be a 64-char sha256 hex string"),
  fineTunerProvider: z.string().min(1),
  sbomHash: z.string().length(64, "Must be a 64-char sha256 hex string"),
});

// POST /api/supplychain
router.post("/", requireAdmin, async (req, res) => {
  const parsed = SupplyChainSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const certifiedBy = getUserEmail(req) ?? "unknown";

  const receipt = await recordSupplyChainCertification({ ...parsed.data, certifiedBy });
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record supply chain receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `Supply chain certified: '${parsed.data.modelId}' (base: ${parsed.data.baseModelId}, fine-tuner: ${parsed.data.fineTunerProvider}) by ${certifiedBy} (SCR-${receipt.scrSerial})`,
  });
});

// GET /api/supplychain/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getScrChain(100);
  return res.json({ chain, count: chain.length });
});

// GET /api/supplychain/:modelId
router.get("/:modelId", requireAdmin, async (req, res) => {
  const modelId = String(req.params.modelId);
  const latest = await getLatestSupplyChain(modelId);
  if (!latest) {
    return res.status(404).json({ error: `No supply chain receipt found for model '${modelId}'` });
  }
  return res.json(latest);
});

export default router;
