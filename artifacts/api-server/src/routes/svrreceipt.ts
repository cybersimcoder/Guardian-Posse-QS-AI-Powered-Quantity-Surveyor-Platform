/**
 * Route: POST /api/svr-receipt  — record an SDK Self-Verification Receipt (PCM-XCVI)
 * Route: GET  /api/svr-receipt/chain — latest SVR chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordSvrReceipt, getSvrChain } from "../services/svrReceipt";

const router: IRouter = Router();

const svrSchema = z.object({
  sdkBinaryHash: z.string().min(1).max(128),
  spaTag: z.string().length(64),
  vmrTag: z.string().length(64),
});

router.post("/api/svr-receipt", requireAdmin, async (req, res) => {
  const parsed = svrSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const receipt = await recordSvrReceipt(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to record SVR receipt" });
    return;
  }
  res.status(201).json({ message: "SVR receipt recorded", receipt });
});

router.get("/api/svr-receipt/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getSvrChain(limit);
  res.json({ chain, count: chain.length });
});

export default router;
