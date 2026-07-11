/**
 * Route: POST /api/ecr-receipt  — record an Efficiency Cascade Receipt (PCM-XCII)
 * Route: GET  /api/ecr-receipt/chain — latest ECR chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordEcrReceipt, getEcrChain } from "../services/ecrReceipt";

const router: IRouter = Router();

const ecrSchema = z.object({
  compRatio: z.number().positive(),
  powerRatio: z.number().positive(),
  wearRatio: z.number().positive(),
});

router.post("/api/ecr-receipt", requireAdmin, async (req, res) => {
  const parsed = ecrSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const receipt = await recordEcrReceipt(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to record ECR receipt" });
    return;
  }
  res.status(201).json({ message: "ECR receipt recorded", receipt });
});

router.get("/api/ecr-receipt/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getEcrChain(limit);
  res.json({ chain, count: chain.length });
});

export default router;
