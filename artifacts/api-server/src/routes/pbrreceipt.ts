/**
 * Route: POST /api/pbr-receipt  — record a Power Budget Receipt (PCM-LXXXIX)
 * Route: GET  /api/pbr-receipt/chain — latest PBR chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordPbrReceipt, getPbrChain } from "../services/pbrReceipt";

const router: IRouter = Router();

const pbrSchema = z.object({
  powerHeadroom: z.number().int().min(0).max(100),
});

router.post("/api/pbr-receipt", requireAdmin, async (req, res) => {
  const parsed = pbrSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const receipt = await recordPbrReceipt(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to record PBR receipt" });
    return;
  }
  res.status(201).json({ message: "PBR receipt recorded", receipt });
});

router.get("/api/pbr-receipt/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getPbrChain(limit);
  res.json({ chain, count: chain.length });
});

export default router;
