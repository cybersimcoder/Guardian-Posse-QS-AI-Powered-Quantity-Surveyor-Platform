/**
 * Route: POST /api/wcr-receipt  — record a Wear-Cost Encoding Receipt (PCM-XC)
 * Route: GET  /api/wcr-receipt/chain — latest WCR chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordWcrReceipt, getWcrChain } from "../services/wcrReceipt";

const router: IRouter = Router();

const wcrSchema = z.object({
  wearCostWeight: z.number().min(0).max(1),
  codebookSize: z.number().int().positive().optional(),
});

router.post("/api/wcr-receipt", requireAdmin, async (req, res) => {
  const parsed = wcrSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const receipt = await recordWcrReceipt(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to record WCR receipt" });
    return;
  }
  res.status(201).json({ message: "WCR receipt recorded", receipt });
});

router.get("/api/wcr-receipt/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getWcrChain(limit);
  res.json({ chain, count: chain.length });
});

export default router;
