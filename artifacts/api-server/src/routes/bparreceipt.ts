/**
 * Route: POST /api/bpar-receipt  — record a Boot Posture Attestation Receipt (PCM-XCVII)
 * Route: GET  /api/bpar-receipt/chain — latest BPAR chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordBparReceipt, getBparChain } from "../services/bparReceipt";

const router: IRouter = Router();

const bparSchema = z.object({
  deviceId: z.string().min(1).max(256),
  firmwareHash: z.string().length(64).regex(/^[0-9a-f]+$/),
  cryptoAlgorithms: z.array(z.string().min(1).max(64)).min(1).max(32),
  authorizedCapabilities: z.array(z.string().min(1).max(128)).min(0).max(64),
});

router.post("/api/bpar-receipt", requireAdmin, async (req, res) => {
  const parsed = bparSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const receipt = await recordBparReceipt(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to record BPAR receipt" });
    return;
  }
  res.status(201).json({ message: "BPAR receipt recorded", receipt });
});

router.get("/api/bpar-receipt/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getBparChain(limit);
  res.json({ chain, count: chain.length });
});

export default router;
