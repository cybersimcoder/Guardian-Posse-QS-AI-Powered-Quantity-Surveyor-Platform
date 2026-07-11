/**
 * Routes: PCM-LXXIV Wear-Epoch CRTA Receipt (WEC)
 * POST /api/wec-receipt        — seal PCM wear epoch into CRTA chain
 * GET  /api/wec-receipt/chain  — fetch WEC chain
 */
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security.js";
import { recordWecReceipt, getWecChain } from "../services/wecReceipt.js";

const router: IRouter = Router();

const WecSchema = z.object({
  cellAddr: z.string().min(1).max(128),
  wearEpoch: z.number().int().min(0),
});

router.post("/", requireAdmin, async (req, res) => {
  const parsed = WecSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  const receipt = await recordWecReceipt(parsed.data);
  if (!receipt) return res.status(500).json({ error: "Failed to record WEC receipt" });
  return res.status(201).json({
    receipt,
    message: `WEC sealed: cell=${parsed.data.cellAddr} epoch=${parsed.data.wearEpoch} (WEC-${receipt.wecSerial})`,
  });
});

router.get("/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query["limit"] ?? 50), 200);
  const chain = await getWecChain(limit);
  return res.json({ chain, count: chain.length });
});

export default router;
