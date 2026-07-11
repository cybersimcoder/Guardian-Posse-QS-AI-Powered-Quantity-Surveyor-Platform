/**
 * Routes: PCM-LXXVII Hardware Anchor Receipt (RHA)
 * POST /api/rha-receipt        — anchor VeriGate commitment to PCM cell state
 * GET  /api/rha-receipt/chain  — fetch RHA chain
 */
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security.js";
import { recordRhaReceipt, getRhaChain } from "../services/rhaReceipt.js";

const router: IRouter = Router();

const RhaSchema = z.object({
  anchorCellAddr: z.string().min(1).max(128),
  cellState: z.number().int().min(0).max(3),
  wearEpoch: z.number().int().min(0),
});

router.post("/", requireAdmin, async (req, res) => {
  const parsed = RhaSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  const receipt = await recordRhaReceipt(parsed.data);
  if (!receipt) return res.status(500).json({ error: "Failed to record RHA receipt" });
  return res.status(201).json({
    receipt,
    message: `RHA anchored: cell=${parsed.data.anchorCellAddr} state=${parsed.data.cellState} epoch=${parsed.data.wearEpoch} (RHA-${receipt.rhaSerial})`,
  });
});

router.get("/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query["limit"] ?? 50), 200);
  const chain = await getRhaChain(limit);
  return res.json({ chain, count: chain.length });
});

export default router;
