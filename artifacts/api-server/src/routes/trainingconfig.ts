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
import { domainHash, emitGovernedTrainingEvent } from "../services/governedTrainingBridge.js";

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
  // The TCR insert is the durable boundary: this receipt records certification
  // after a separately executed training run; candidate approval never reaches here.
  try {
    await emitGovernedTrainingEvent({
      eventClass: "training.certification.issued",
      tenantId: certifiedBy,
      actorId: certifiedBy,
      idempotencyKey: domainHash("governed-training/tcr-idempotency/v1", `${receipt.modelId}:${receipt.datasetHash}:${receipt.hyperparamsHash}:${receipt.certifiedBy}`),
      toolId: "training-config-receipt",
      toolVersion: "v1",
      runHash: domainHash("governed-training/tcr-run/v1", String(receipt.tcrSerial)),
      inputHash: parsed.data.datasetHash,
      outputHash: parsed.data.hyperparamsHash,
      contextHash: domainHash("governed-training/model/v1", parsed.data.modelId),
      correlationHash: receipt.tcrTag ?? domainHash("governed-training/tcr/v1", String(receipt.tcrSerial)),
      outcome: "verified",
    });
  } catch {
    // The certification is already durable; report the ledger failure plainly
    // rather than falsely claiming that the governed event was recorded.
    return res.status(201).json({
      receipt,
      governedEvent: { recorded: false, status: "unavailable" },
      message: "Training certification persisted; governed event recording is unavailable and may be reconciled.",
    });
  }

  return res.status(201).json({
    receipt,
    governedEvent: { recorded: true, status: "recorded" },
    message: `Training config certified: '${parsed.data.modelId}' on ${parsed.data.frameworkId} (compute: ${parsed.data.computeBudget}) by ${certifiedBy} (TCR-${receipt.tcrSerial})`,
  });
});

// GET /api/trainingconfig/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getTcrChain(100);
  return res.json({ chain, count: chain.length });
});

export default router;
