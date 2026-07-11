/**
 * Routes: PCM-XLV Calibration Anchor Receipt (CAR)
 * POST /api/calibration         — record a calibration anchor at deployment
 * GET  /api/calibration/chain   — fetch the calibration anchor chain
 * GET  /api/calibration/latest  — fetch the most recent calibration anchor
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordCalibrationAnchor,
  getCalibrationAnchorChain,
  getLatestCalibrationAnchor,
} from "../services/calibrationAnchorReceipt.js";
import { createHash } from "node:crypto";

const router: IRouter = Router();

const CalibrationAnchorSchema = z.object({
  modelId: z.string().min(1),
  expectedCalibrationError: z.string().regex(/^\d+(\.\d+)?$/, "Must be a numeric string (0.0–1.0)"),
  confidenceBins: z.array(z.record(z.string(), z.unknown())).optional(),
  confidenceBinsSummaryHash: z.string().optional(), // caller can pre-hash or pass bins
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD"),
});

// POST /api/calibration
router.post("/", requireAdmin, async (req, res) => {
  const parsed = CalibrationAnchorSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  // If caller passed confidenceBins array, derive the summary hash
  const confidenceBinsSummaryHash =
    parsed.data.confidenceBinsSummaryHash ??
    (parsed.data.confidenceBins
      ? createHash("sha256").update(JSON.stringify(parsed.data.confidenceBins)).digest("hex")
      : createHash("sha256").update("no-bins").digest("hex"));

  const receipt = await recordCalibrationAnchor({
    modelId: parsed.data.modelId,
    expectedCalibrationError: parsed.data.expectedCalibrationError,
    confidenceBinsSummaryHash,
    validUntil: parsed.data.validUntil,
  });

  if (!receipt) {
    return res.status(500).json({ error: "Failed to record calibration anchor" });
  }

  return res.status(201).json({
    receipt,
    message: `Calibration anchor for model '${parsed.data.modelId}' recorded (CAR-${receipt.carSerial})`,
  });
});

// GET /api/calibration/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getCalibrationAnchorChain(100);
  return res.json({ chain, count: chain.length });
});

// GET /api/calibration/latest
router.get("/latest", requireAdmin, async (_req, res) => {
  const latest = await getLatestCalibrationAnchor();
  if (!latest) {
    return res.status(404).json({ error: "No calibration anchor recorded yet" });
  }
  return res.json(latest);
});

export default router;
