/**
 * Routes: PCM-LXXV Multi-Level Cell Receipt (MCR)
 * POST /api/mcr-receipt        — certify MLC cell state within hamming-distance gate
 * GET  /api/mcr-receipt/chain  — fetch MCR chain
 */
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security.js";
import { recordMcrReceipt, getMcrChain } from "../services/mcrReceipt.js";

const router: IRouter = Router();

const McrSchema = z.object({
  cellAddr: z.string().min(1).max(128),
  observedState: z.number().int().min(0).max(3),
  expectedState: z.number().int().min(0).max(3),
  epsilonThreshold: z.number().int().min(0).max(2).optional(),
});

router.post("/", requireAdmin, async (req, res) => {
  const parsed = McrSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  const receipt = await recordMcrReceipt(parsed.data);
  if (!receipt) return res.status(500).json({ error: "Failed to record MCR receipt" });
  return res.status(201).json({
    receipt,
    message: `MCR sealed: cell=${parsed.data.cellAddr} observed=${parsed.data.observedState} expected=${parsed.data.expectedState} verdict=${receipt.verdict} (MCR-${receipt.mcrSerial})`,
  });
});

router.get("/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query["limit"] ?? 50), 200);
  const chain = await getMcrChain(limit);
  return res.json({ chain, count: chain.length });
});

export default router;
