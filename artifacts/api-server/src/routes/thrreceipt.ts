/**
 * Route: POST /api/thr-receipt  — record a Thermal Headroom Receipt (PCM-XCI)
 * Route: GET  /api/thr-receipt/chain — latest THR chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordThrReceipt, getThrChain } from "../services/thrReceipt";

const router: IRouter = Router();

const thrSchema = z.object({
  thermalHeadroomC: z.number().int().min(0).max(200),
});

router.post("/api/thr-receipt", requireAdmin, async (req, res) => {
  const parsed = thrSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const receipt = await recordThrReceipt(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to record THR receipt" });
    return;
  }
  res.status(201).json({ message: "THR receipt recorded", receipt });
});

router.get("/api/thr-receipt/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getThrChain(limit);
  res.json({ chain, count: chain.length });
});

export default router;
