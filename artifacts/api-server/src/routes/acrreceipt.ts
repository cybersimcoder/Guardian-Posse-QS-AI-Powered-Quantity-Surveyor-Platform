/**
 * Route: POST /api/acr-receipt  — record an Array Consensus Receipt (PCM-LXXXII)
 * Route: GET  /api/acr-receipt/chain — latest ACR chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordAcrReceipt, getAcrChain } from "../services/acrReceipt";

const router: IRouter = Router();

const acrSchema = z.object({
  cellBankId: z.string().min(1).max(64),
  cellStateHashes: z.array(z.string().length(64)).min(1).max(1024),
  quorum: z.number().int().nonnegative(),
  quorumThreshold: z.number().int().nonnegative(),
});

router.post("/api/acr-receipt", requireAdmin, async (req, res) => {
  const parsed = acrSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const receipt = await recordAcrReceipt(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to record ACR receipt" });
    return;
  }
  res.status(201).json({ message: "ACR receipt recorded", receipt });
});

router.get("/api/acr-receipt/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getAcrChain(limit);
  res.json({ chain, count: chain.length });
});

export default router;
