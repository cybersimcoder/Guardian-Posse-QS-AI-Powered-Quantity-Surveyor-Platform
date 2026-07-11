/**
 * Routes: PCM-LXXVI Read-Disturb Attestation Receipt (RDA)
 * POST /api/rda-receipt        — attest PCM read-disturb event status
 * GET  /api/rda-receipt/chain  — fetch RDA chain
 */
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security.js";
import { recordRdaReceipt, getRdaChain } from "../services/rdaReceipt.js";

const router: IRouter = Router();

const RdaSchema = z.object({
  cellAddr: z.string().min(1).max(128),
  readCount: z.number().int().min(0),
  disturbThreshold: z.number().int().min(1),
});

router.post("/", requireAdmin, async (req, res) => {
  const parsed = RdaSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  const receipt = await recordRdaReceipt(parsed.data);
  if (!receipt) return res.status(500).json({ error: "Failed to record RDA receipt" });
  return res.status(201).json({
    receipt,
    message: `RDA sealed: cell=${parsed.data.cellAddr} reads=${parsed.data.readCount}/${parsed.data.disturbThreshold} disturb=${receipt.disturbDetected} (RDA-${receipt.rdaSerial})`,
  });
});

router.get("/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query["limit"] ?? 50), 200);
  const chain = await getRdaChain(limit);
  return res.json({ chain, count: chain.length });
});

export default router;
