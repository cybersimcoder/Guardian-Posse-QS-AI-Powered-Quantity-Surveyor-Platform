/**
 * Routes: PCM-LX Consent & Fairness Receipt (CFR)
 * POST /api/consentfairness        — record a data consent event
 * GET  /api/consentfairness/chain  — fetch the consent receipt chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordConsent,
  getCfrChain,
} from "../services/consentFairnessReceipt.js";

const router: IRouter = Router();

const ConsentSchema = z.object({
  dataSubjectId: z.string().min(1), // pseudonymous / hashed subject identifier
  consentScope: z.enum(["inference_only", "training", "evaluation", "all"]),
  consentBasis: z.enum(["consent", "legitimate_interest", "contract", "legal_obligation"]),
  purposeHash: z.string().length(64, "Must be a 64-char sha256 hex string"),
  expiryHash: z.string().length(64, "Must be a 64-char sha256 hex string"),
});

// POST /api/consentfairness
router.post("/", requireAdmin, async (req, res) => {
  const parsed = ConsentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const recordedBy = getUserEmail(req) ?? "unknown";

  const receipt = await recordConsent({ ...parsed.data, recordedBy });
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record consent fairness receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `Consent recorded: subject '${parsed.data.dataSubjectId}' scope='${parsed.data.consentScope}' basis='${parsed.data.consentBasis}' by ${recordedBy} (CFR-${receipt.cfrSerial})`,
  });
});

// GET /api/consentfairness/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getCfrChain(100);
  return res.json({ chain, count: chain.length });
});

export default router;
