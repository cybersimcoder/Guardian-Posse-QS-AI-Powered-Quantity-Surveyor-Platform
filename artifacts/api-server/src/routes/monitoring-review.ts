/**
 * PCM-XLII: Monitoring Review Receipt (MRR) routes
 *
 *   POST /api/monitoring-review          — record a scheduled monitoring review
 *   GET  /api/monitoring-review/chain    — list the full MRR chain (latest first)
 *   GET  /api/monitoring-review/stats    — summary stats (last review, next due)
 *
 * Auth: requireAdmin
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordMonitoringReview,
  getMonitoringReviewChain,
  getMonitoringReviewStats,
  sha256,
} from "../services/monitoringReviewReceipt.js";

const router: IRouter = Router();

const MonitoringReviewSchema = z.object({
  postureSummary: z.record(z.string(), z.unknown()),
  chainHeadSnapshot: z.string().optional(),
  nextReviewDue: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD"),
});

// POST /api/monitoring-review
router.post("/", requireAdmin, async (req, res) => {
  const parsed = MonitoringReviewSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  

  const reviewerId = getUserEmail(req) ?? "unknown";

  // If caller didn't supply a chain head snapshot, derive one from posture summary
  const chainHeadSnapshot =
    parsed.data.chainHeadSnapshot ?? sha256(JSON.stringify(parsed.data.postureSummary));

  const receipt = await recordMonitoringReview({
    reviewerId,
    chainHeadSnapshot,
    postureSummary: parsed.data.postureSummary,
    nextReviewDue: parsed.data.nextReviewDue,
  });

  if (!receipt) {
    return res.status(500).json({ error: "Failed to record monitoring review" });
  }

  return res.status(201).json({
    receipt,
    message: `Monitoring review #${receipt.mrrSerial} recorded. Next review due ${receipt.nextReviewDue}.`,
  });
});

// GET /api/monitoring-review/chain
router.get("/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const [chain, stats] = await Promise.all([
    getMonitoringReviewChain(limit),
    getMonitoringReviewStats(),
  ]);
  return res.json({ chain, stats });
});

// GET /api/monitoring-review/stats
router.get("/stats", requireAdmin, async (_req, res) => {
  const stats = await getMonitoringReviewStats();
  return res.json(stats);
});

export default router;
