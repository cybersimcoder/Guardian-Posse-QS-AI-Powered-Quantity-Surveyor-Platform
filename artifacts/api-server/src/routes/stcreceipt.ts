/**
 * Routes: PCM-LXXIII State-Transition CRTA Receipt (STC)
 * POST /api/stc-receipt        — seal PCM cell state transition into CRTA chain
 * GET  /api/stc-receipt/chain  — fetch STC chain
 */
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security.js";
import { recordStcReceipt, getStcChain } from "../services/stcReceipt.js";

const router: IRouter = Router();

const StcSchema = z.object({
  cellAddr: z.string().min(1).max(128),
  prevState: z.number().int().min(0).max(3),
  nextState: z.number().int().min(0).max(3),
});

router.post("/", requireAdmin, async (req, res) => {
  const parsed = StcSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  const receipt = await recordStcReceipt(parsed.data);
  if (!receipt) return res.status(500).json({ error: "Failed to record STC receipt" });
  return res.status(201).json({
    receipt,
    message: `STC sealed: cell=${parsed.data.cellAddr} ${parsed.data.prevState}→${parsed.data.nextState} (STC-${receipt.stcSerial})`,
  });
});

router.get("/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query["limit"] ?? 50), 200);
  const chain = await getStcChain(limit);
  return res.json({ chain, count: chain.length });
});

export default router;
