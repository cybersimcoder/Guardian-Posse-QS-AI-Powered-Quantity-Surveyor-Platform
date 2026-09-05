/**
 * Routes: PCM-LVIII Training Configuration Receipt (TCR)
 * POST /api/trainingconfig        — certify a training run configuration
 * GET  /api/trainingconfig/chain  — fetch the training config receipt chain
 */

import { Router, type IRouter } from "express";
import { requireAdmin } from "../middleware/security.js";
import {
  getTcrChain,
} from "../services/trainingConfigReceipt.js";

const router: IRouter = Router();

// A TCR is emitted only by the governed runner after verified adapter output.
// This retained endpoint deliberately cannot be used to self-certify a run.
router.post("/", requireAdmin, async (req, res) => {
  return res.status(403).json({
    error: "Training certification is internal-only and requires a successful governed training job.",
  });
});

// GET /api/trainingconfig/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getTcrChain(100);
  return res.json({ chain, count: chain.length });
});

export default router;
