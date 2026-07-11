/**
 * Route: POST /api/scr-receipt  — record a Scrub-Cycle Receipt (PCM-LXXXIII)
 * Route: GET  /api/scr-receipt/chain — latest SCR chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordScrReceipt, getScrChain } from "../services/scrReceipt";

const router: IRouter = Router();

const scrSchema = z.object({
  scrubId: z.string().min(1).max(128),
  cellsScrubbedCount: z.number().int().nonnegative(),
  errorsFound: z.number().int().nonnegative(),
  errorsCorrected: z.number().int().nonnegative(),
  wearEpoch: z.number().int().nonnegative(),
});

router.post("/api/scr-receipt", requireAdmin, async (req, res) => {
  const parsed = scrSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const receipt = await recordScrReceipt(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to record SCR receipt" });
    return;
  }
  res.status(201).json({ message: "SCR receipt recorded", receipt });
});

router.get("/api/scr-receipt/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getScrChain(limit);
  res.json({ chain, count: chain.length });
});

export default router;
