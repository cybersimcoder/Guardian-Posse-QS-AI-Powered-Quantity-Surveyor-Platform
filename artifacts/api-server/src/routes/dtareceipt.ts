/**
 * Route: POST /api/dta-receipt  — record a Dual-Time Anchor (PCM-LXXXVI)
 * Route: GET  /api/dta-receipt/chain — latest DTA chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordDtaReceipt, getDtaChain } from "../services/dtaReceipt";

const router: IRouter = Router();

const dtaSchema = z.object({
  cellAddr: z.string().min(1).max(64),
  wearEpoch: z.number().int().nonnegative(),
  wallClockTs: z.string().min(1).max(64),
});

router.post("/api/dta-receipt", requireAdmin, async (req, res) => {
  const parsed = dtaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const receipt = await recordDtaReceipt(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to record DTA receipt" });
    return;
  }
  res.status(201).json({ message: "DTA receipt recorded", receipt });
});

router.get("/api/dta-receipt/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getDtaChain(limit);
  res.json({ chain, count: chain.length });
});

export default router;
