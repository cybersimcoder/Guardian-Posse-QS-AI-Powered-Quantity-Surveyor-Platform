/**
 * Route: POST /api/vmr-receipt  — record an SDK Version Matrix Receipt (PCM-XCIV)
 * Route: GET  /api/vmr-receipt/chain — latest VMR chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordVmrReceipt, getVmrChain } from "../services/vmrReceipt";

const router: IRouter = Router();

const vmrSchema = z.object({
  versionVector: z.string().min(1).max(64),
  capabilities: z.array(z.string().min(1).max(64)).min(1).max(64),
});

router.post("/api/vmr-receipt", requireAdmin, async (req, res) => {
  const parsed = vmrSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const receipt = await recordVmrReceipt(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to record VMR receipt" });
    return;
  }
  res.status(201).json({ message: "VMR receipt recorded", receipt });
});

router.get("/api/vmr-receipt/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getVmrChain(limit);
  res.json({ chain, count: chain.length });
});

export default router;
