/**
 * Routes: PCM-LXXVIII Freshness Gate Receipt (RFG)
 * POST /api/rfg-receipt        — assert PCM wear-counter freshness gate
 * GET  /api/rfg-receipt/chain  — fetch RFG chain
 */
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security.js";
import { recordRfgReceipt, getRfgChain } from "../services/rfgReceipt.js";

const router: IRouter = Router();

const RfgSchema = z.object({
  cellAddr: z.string().min(1).max(128),
  wearEpoch: z.number().int().min(0),
  referenceEpoch: z.number().int().min(0),
  freshnessBound: z.number().int().min(1),
});

router.post("/", requireAdmin, async (req, res) => {
  const parsed = RfgSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  const receipt = await recordRfgReceipt(parsed.data);
  if (!receipt) return res.status(500).json({ error: "Failed to record RFG receipt" });
  return res.status(201).json({
    receipt,
    message: `RFG gated: cell=${parsed.data.cellAddr} epoch=${parsed.data.wearEpoch} ref=${parsed.data.referenceEpoch} fresh=${receipt.fresh} (RFG-${receipt.rfgSerial})`,
  });
});

router.get("/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query["limit"] ?? 50), 200);
  const chain = await getRfgChain(limit);
  return res.json({ chain, count: chain.length });
});

export default router;
