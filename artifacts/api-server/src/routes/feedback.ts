/**
 * Routes: PCM-LV Feedback Binding Receipt (FBR)
 * POST /api/feedback        — record an AI output feedback submission
 * GET  /api/feedback/chain  — fetch the feedback receipt chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { createHash } from "node:crypto";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordFeedback,
  getFbrChain,
} from "../services/feedbackBindingReceipt.js";

const router: IRouter = Router();

const FeedbackSchema = z.object({
  runId: z.string().min(1),
  feedbackType: z.enum(["operator", "user", "automated"]),
  rating: z.string().min(1), // "positive" | "negative" | "neutral" | numeric
  feedbackDetails: z.record(z.string(), z.unknown()).optional(),
  feedbackSummaryHash: z.string().optional(), // or pre-hash
});

// POST /api/feedback
router.post("/", requireAdmin, async (req, res) => {
  const parsed = FeedbackSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const submittedBy = getUserEmail(req) ?? "unknown";

  const feedbackSummaryHash =
    parsed.data.feedbackSummaryHash ??
    (parsed.data.feedbackDetails
      ? createHash("sha256").update(JSON.stringify(parsed.data.feedbackDetails)).digest("hex")
      : createHash("sha256").update("no-details").digest("hex"));

  const receipt = await recordFeedback({
    runId: parsed.data.runId,
    feedbackType: parsed.data.feedbackType,
    rating: parsed.data.rating,
    feedbackSummaryHash,
    submittedBy,
  });

  if (!receipt) {
    return res.status(500).json({ error: "Failed to record feedback binding receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `Feedback recorded: run '${parsed.data.runId}' rated '${parsed.data.rating}' (${parsed.data.feedbackType}) by ${submittedBy} (FBR-${receipt.fbrSerial})`,
  });
});

// GET /api/feedback/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getFbrChain(100);
  return res.json({ chain, count: chain.length });
});

export default router;
