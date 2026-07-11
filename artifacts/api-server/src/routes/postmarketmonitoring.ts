/**
 * Routes: PCM-LXIV Post-Market Monitoring Receipt (PMR)
 * POST /api/postmarketmonitoring        — record a monitoring check result
 * GET  /api/postmarketmonitoring/chain  — fetch the monitoring receipt chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordMonitoringCheck,
  getPmrChain,
  type MonitoringVerdict,
} from "../services/postMarketMonitoringReceipt.js";

const router: IRouter = Router();

const MonitoringSchema = z.object({
  modelId: z.string().min(1),
  metricName: z.string().min(1), // e.g. "accuracy" | "false_positive_rate" | "drift_score"
  measuredValue: z.string().regex(/^-?\d+(\.\d+)?$/, "Must be a numeric string"),
  threshold: z.string().regex(/^-?\d+(\.\d+)?$/, "Must be a numeric string"),
  verdict: z.enum(["pass", "fail", "warn"]),
});

// POST /api/postmarketmonitoring
router.post("/", requireAdmin, async (req, res) => {
  const parsed = MonitoringSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const monitoredBy = getUserEmail(req) ?? "unknown";

  const receipt = await recordMonitoringCheck({
    ...parsed.data,
    verdict: parsed.data.verdict as MonitoringVerdict,
    monitoredBy,
  });

  if (!receipt) {
    return res.status(500).json({ error: "Failed to record post-market monitoring receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `Monitoring check recorded: '${parsed.data.modelId}' ${parsed.data.metricName}=${parsed.data.measuredValue} threshold=${parsed.data.threshold} verdict=${parsed.data.verdict} by ${monitoredBy} (PMR-${receipt.pmrSerial})`,
  });
});

// GET /api/postmarketmonitoring/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getPmrChain(100);
  return res.json({ chain, count: chain.length });
});

export default router;
