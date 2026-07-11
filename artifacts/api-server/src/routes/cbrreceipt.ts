/**
 * Route: POST /api/cbr-receipt  — record a Cold-Boot Continuity Receipt (PCM-LXXXIV)
 * Route: GET  /api/cbr-receipt/chain — latest CBR chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordCbrReceipt, getCbrChain } from "../services/cbrReceipt";

const router: IRouter = Router();

const cbrSchema = z.object({
  lastChainHead: z.string().length(64),
  resumeEpoch: z.number().int().nonnegative(),
  coldBootAt: z.string().optional(),
});

router.post("/api/cbr-receipt", requireAdmin, async (req, res) => {
  const parsed = cbrSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const receipt = await recordCbrReceipt(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to record CBR receipt" });
    return;
  }
  res.status(201).json({ message: "CBR receipt recorded", receipt });
});

router.get("/api/cbr-receipt/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getCbrChain(limit);
  res.json({ chain, count: chain.length });
});

export default router;
