/**
 * Route: POST /api/har-receipt  — record a HAL Attestation Receipt (PCM-LXXXI)
 * Route: GET  /api/har-receipt/chain — latest HAR chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordHarReceipt, getHarChain } from "../services/harReceipt";

const router: IRouter = Router();

const harSchema = z.object({
  firmwareHash: z.string().min(1).max(128),
  halVersion: z.string().min(1).max(64),
  bootEpoch: z.number().int().nonnegative(),
  cellBankId: z.string().min(1).max(64),
});

router.post("/api/har-receipt", requireAdmin, async (req, res) => {
  const parsed = harSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const receipt = await recordHarReceipt(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to record HAR receipt" });
    return;
  }
  res.status(201).json({ message: "HAR receipt recorded", receipt });
});

router.get("/api/har-receipt/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getHarChain(limit);
  res.json({ chain, count: chain.length });
});

export default router;
