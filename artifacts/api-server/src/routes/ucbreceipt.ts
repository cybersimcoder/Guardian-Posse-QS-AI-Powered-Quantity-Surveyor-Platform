/**
 * Route: POST /api/ucb-receipt  — record an Update Channel Binding Receipt (PCM-XCV)
 * Route: GET  /api/ucb-receipt/chain — latest UCB chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordUcbReceipt, getUcbChain } from "../services/ucbReceipt";

const router: IRouter = Router();

const ucbSchema = z.object({
  channelId: z.string().min(1).max(128),
  channelKeyHash: z.string().min(1).max(128),
});

router.post("/api/ucb-receipt", requireAdmin, async (req, res) => {
  const parsed = ucbSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const receipt = await recordUcbReceipt(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to record UCB receipt" });
    return;
  }
  res.status(201).json({ message: "UCB receipt recorded", receipt });
});

router.get("/api/ucb-receipt/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getUcbChain(limit);
  res.json({ chain, count: chain.length });
});

export default router;
