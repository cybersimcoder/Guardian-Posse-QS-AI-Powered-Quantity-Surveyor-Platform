/**
 * Routes: PCM-LXII Incident Override Receipt (IOR)
 * POST /api/override        — record a human override of an AI decision
 * GET  /api/override/chain  — fetch the override receipt chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordOverride,
  getIorChain,
} from "../services/incidentOverrideReceipt.js";

const router: IRouter = Router();

const OverrideSchema = z.object({
  incidentId: z.string().min(1),
  aiRecommendation: z.string().min(1),
  humanDecision: z.string().min(1),
  overrideReason: z.string().min(1),
});

// POST /api/override
router.post("/", requireAdmin, async (req, res) => {
  const parsed = OverrideSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const overriddenBy = getUserEmail(req) ?? "unknown";

  const receipt = await recordOverride({ ...parsed.data, overriddenBy });
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record incident override receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `Override recorded: incident '${parsed.data.incidentId}' AI='${parsed.data.aiRecommendation.slice(0, 40)}' human='${parsed.data.humanDecision.slice(0, 40)}' by ${overriddenBy} (IOR-${receipt.iorSerial})`,
  });
});

// GET /api/override/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getIorChain(100);
  return res.json({ chain, count: chain.length });
});

export default router;
