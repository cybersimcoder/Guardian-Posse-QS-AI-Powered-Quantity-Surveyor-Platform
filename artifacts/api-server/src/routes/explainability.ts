/**
 * Routes: PCM-LXI Explainability Audit Receipt (EAR)
 * POST /api/explainability        — record explainability audit results
 * GET  /api/explainability/chain  — fetch the explainability receipt chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { createHash } from "node:crypto";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordExplainabilityAudit,
  getEarChain,
} from "../services/explainabilityAuditReceipt.js";

const router: IRouter = Router();

const ExplainabilitySchema = z.object({
  modelId: z.string().min(1),
  explanationMethod: z.string().min(1), // "SHAP" | "LIME" | "IG" | "attention" | custom
  evalDatasetHash: z.string().length(64, "Must be a 64-char sha256 hex string"),
  topFeatures: z.array(z.record(z.string(), z.unknown())).optional(), // ordered list of features+scores
  topFeaturesHash: z.string().optional(), // or pre-hash
  fidelityScore: z.string().regex(/^-?\d+(\.\d+)?$/, "Must be a numeric string"),
});

// POST /api/explainability
router.post("/", requireAdmin, async (req, res) => {
  const parsed = ExplainabilitySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const auditedBy = getUserEmail(req) ?? "unknown";

  const topFeaturesHash =
    parsed.data.topFeaturesHash ??
    (parsed.data.topFeatures
      ? createHash("sha256").update(JSON.stringify(parsed.data.topFeatures)).digest("hex")
      : createHash("sha256").update("no-features-provided").digest("hex"));

  const receipt = await recordExplainabilityAudit({
    modelId: parsed.data.modelId,
    explanationMethod: parsed.data.explanationMethod,
    evalDatasetHash: parsed.data.evalDatasetHash,
    topFeaturesHash,
    fidelityScore: parsed.data.fidelityScore,
    auditedBy,
  });

  if (!receipt) {
    return res.status(500).json({ error: "Failed to record explainability audit receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `Explainability audit recorded: '${parsed.data.modelId}' method=${parsed.data.explanationMethod} fidelity=${parsed.data.fidelityScore} by ${auditedBy} (EAR-${receipt.earSerial})`,
  });
});

// GET /api/explainability/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getEarChain(100);
  return res.json({ chain, count: chain.length });
});

export default router;
