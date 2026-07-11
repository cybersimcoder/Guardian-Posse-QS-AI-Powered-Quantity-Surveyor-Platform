/**
 * Routes: PCM-LXIII Data Currency Receipt (DCR)
 * POST /api/datacurrency        — record a data freshness assessment at deployment
 * GET  /api/datacurrency/chain  — fetch the data currency receipt chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordDataCurrency,
  getDcrChain,
  type DataCurrencyVerdict,
} from "../services/dataCurrencyReceipt.js";

const router: IRouter = Router();

const DataCurrencySchema = z.object({
  modelId: z.string().min(1),
  datasetVintage: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD"),
  stalenessThresholdDays: z.number().int().positive(),
  dataAgeAtDeploymentDays: z.number().int().nonnegative(),
  verdict: z.enum(["fresh", "stale-approved", "stale-blocked"]),
});

// POST /api/datacurrency
router.post("/", requireAdmin, async (req, res) => {
  const parsed = DataCurrencySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const approvedBy = getUserEmail(req) ?? "unknown";

  const receipt = await recordDataCurrency({
    ...parsed.data,
    verdict: parsed.data.verdict as DataCurrencyVerdict,
    approvedBy,
  });

  if (!receipt) {
    return res.status(500).json({ error: "Failed to record data currency receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `Data currency recorded: '${parsed.data.modelId}' vintage=${parsed.data.datasetVintage} age=${parsed.data.dataAgeAtDeploymentDays}d threshold=${parsed.data.stalenessThresholdDays}d verdict=${parsed.data.verdict} by ${approvedBy} (DCR-${receipt.dcrSerial})`,
  });
});

// GET /api/datacurrency/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getDcrChain(100);
  return res.json({ chain, count: chain.length });
});

export default router;
