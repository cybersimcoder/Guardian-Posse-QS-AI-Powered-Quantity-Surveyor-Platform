/**
 * Route: POST /api/fum-receipt  — record a Firmware Update Migration Receipt (PCM-LXXXVII)
 * Route: GET  /api/fum-receipt/chain — latest FUM chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordFumReceipt, getFumChain } from "../services/fumReceipt";

const router: IRouter = Router();

const fumSchema = z.object({
  oldFirmwareHash: z.string().min(1).max(128),
  newFirmwareHash: z.string().min(1).max(128),
  lastChainHead: z.string().length(64),
  migrationId: z.string().min(1).max(128),
});

router.post("/api/fum-receipt", requireAdmin, async (req, res) => {
  const parsed = fumSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const receipt = await recordFumReceipt(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to record FUM receipt" });
    return;
  }
  res.status(201).json({ message: "FUM receipt recorded", receipt });
});

router.get("/api/fum-receipt/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getFumChain(limit);
  res.json({ chain, count: chain.length });
});

export default router;
