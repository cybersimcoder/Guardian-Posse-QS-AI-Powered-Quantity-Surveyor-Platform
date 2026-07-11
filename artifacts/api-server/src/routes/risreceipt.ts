/**
 * Routes: PCM-LXXIX Integrity Seal Receipt (RIS)
 * POST /api/ris-receipt        — cross-layer PCM + payload integrity seal
 * GET  /api/ris-receipt/chain  — fetch RIS chain
 */
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security.js";
import { recordRisReceipt, getRisChain } from "../services/risReceipt.js";

const router: IRouter = Router();

const RisSchema = z.object({
  payloadHash: z.string().regex(/^[0-9a-f]{64}$/, "must be hex sha256"),
  cellAddr: z.string().min(1).max(128),
  cellState: z.number().int().min(0).max(3),
});

router.post("/", requireAdmin, async (req, res) => {
  const parsed = RisSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  const receipt = await recordRisReceipt(parsed.data);
  if (!receipt) return res.status(500).json({ error: "Failed to record RIS receipt" });
  return res.status(201).json({
    receipt,
    message: `RIS sealed: cell=${parsed.data.cellAddr} state=${parsed.data.cellState} combinedSeal=${receipt.combinedSeal.slice(0, 12)}… (RIS-${receipt.risSerial})`,
  });
});

router.get("/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query["limit"] ?? 50), 200);
  const chain = await getRisChain(limit);
  return res.json({ chain, count: chain.length });
});

export default router;
