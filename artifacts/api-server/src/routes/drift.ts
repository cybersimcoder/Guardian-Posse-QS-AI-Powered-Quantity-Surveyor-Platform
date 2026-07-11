/**
 * Routes: PCM-XLVI Drift Detection Receipt (DDR)
 * POST /api/drift                    — record a drift measurement
 * POST /api/drift/:id/acknowledge    — acknowledge a drift alert
 * GET  /api/drift/chain              — fetch the drift receipt chain
 * GET  /api/drift/alerts             — fetch unacknowledged alerts
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordDriftMeasurement,
  acknowledgeDriftAlert,
  getDriftChain,
  getUnacknowledgedAlerts,
} from "../services/driftDetectionReceipt.js";

const router: IRouter = Router();

const DriftMeasurementSchema = z.object({
  measurementType: z.enum(["kl_divergence", "psi", "js_divergence"]),
  score: z.string().regex(/^\d+(\.\d+)?$/, "Must be a numeric string"),
  threshold: z.string().regex(/^\d+(\.\d+)?$/, "Must be a numeric string"),
});

// POST /api/drift
router.post("/", requireAdmin, async (req, res) => {
  const parsed = DriftMeasurementSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const receipt = await recordDriftMeasurement(parsed.data);
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record drift measurement" });
  }

  return res.status(201).json({
    receipt,
    alert: receipt.alertRequired,
    message: receipt.alertRequired
      ? `ALERT: ${parsed.data.measurementType} score ${parsed.data.score} exceeds threshold ${parsed.data.threshold} — DDR-${receipt.ddrSerial} requires MRR acknowledgment`
      : `Drift measurement recorded: ${parsed.data.measurementType}=${parsed.data.score} (DDR-${receipt.ddrSerial})`,
  });
});

// POST /api/drift/:id/acknowledge
router.post("/:id/acknowledge", requireAdmin, async (req, res) => {
  const id = Number(String(req.params.id));
  if (!Number.isFinite(id)) {
    return res.status(400).json({ error: "Invalid drift receipt ID" });
  }

  const acknowledgedBy = getUserEmail(req) ?? "unknown";
  const updated = await acknowledgeDriftAlert(id, acknowledgedBy);
  if (!updated) {
    return res.status(404).json({ error: "Drift receipt not found" });
  }

  return res.json({
    receipt: updated,
    message: `Drift alert DDR-${updated.ddrSerial} acknowledged by ${acknowledgedBy}`,
  });
});

// GET /api/drift/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getDriftChain(100);
  return res.json({ chain, count: chain.length });
});

// GET /api/drift/alerts
router.get("/alerts", requireAdmin, async (_req, res) => {
  const alerts = await getUnacknowledgedAlerts();
  return res.json({ alerts, count: alerts.length });
});

export default router;
