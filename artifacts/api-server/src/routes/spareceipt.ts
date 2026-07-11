/**
 * Route: POST /api/spa-receipt  — record an SDK Package Anchor (PCM-XCIII)
 * Route: GET  /api/spa-receipt/chain — latest SPA chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security";
import { recordSpaReceipt, getSpaChain } from "../services/spaReceipt";

const router: IRouter = Router();

const spaSchema = z.object({
  sdkBinaryHash: z.string().min(1).max(128),
  sdkVersion: z.string().min(1).max(64),
  buildAt: z.string().optional(),
});

router.post("/api/spa-receipt", requireAdmin, async (req, res) => {
  const parsed = spaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
    return;
  }
  const receipt = await recordSpaReceipt(parsed.data);
  if (!receipt) {
    res.status(500).json({ error: "Failed to record SPA receipt" });
    return;
  }
  res.status(201).json({ message: "SPA receipt recorded", receipt });
});

router.get("/api/spa-receipt/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getSpaChain(limit);
  res.json({ chain, count: chain.length });
});

export default router;
