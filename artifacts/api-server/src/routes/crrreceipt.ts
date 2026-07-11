/**
 * Route: POST /api/crr-receipt  — record a Cell Retirement Receipt (PCM-LXXXV)
 * Route: GET  /api/crr-receipt/chain — latest CRR chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordCrrReceipt, getCrrChain } from "../services/crrReceipt";

const router: IRouter = Router();

const crrSchema = z.object({
  cellAddr: z.string().min(1).max(64),
  finalCellState: z.number().int().min(0).max(3),
  finalWearEpoch: z.number().int().nonnegative(),
  retirementReason: z.enum(["WEAR_EXHAUSTION", "ERROR_RATE", "PLANNED", "FAULT"]),
});

router.post("/api/crr-receipt", requireAdmin, async (req, res) => {
  const parsed = crrSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const receipt = await recordCrrReceipt(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to record CRR receipt" });
    return;
  }
  res.status(201).json({ message: "CRR receipt recorded", receipt });
});

router.get("/api/crr-receipt/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getCrrChain(limit);
  res.json({ chain, count: chain.length });
});

export default router;
