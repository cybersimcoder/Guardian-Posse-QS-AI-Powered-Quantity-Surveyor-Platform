/**
 * Routes: PCM-LI Data Retention Receipt (DRR)
 * POST /api/retention        — record a data purge event
 * GET  /api/retention/chain  — fetch the retention receipt chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordDataPurge,
  getDrrChain,
} from "../services/dataRetentionReceipt.js";

const router: IRouter = Router();

const DataPurgeSchema = z.object({
  datasetId: z.string().min(1),
  purgeType: z.enum(["scheduled", "user_request", "legal_hold_lifted", "retention_expired"]),
  recordCount: z.string().regex(/^\d+$/, "Must be a non-negative integer string"),
  purgeReason: z.string().min(1),
});

// POST /api/retention
router.post("/", requireAdmin, async (req, res) => {
  const parsed = DataPurgeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const executedBy = getUserEmail(req) ?? "unknown";

  const receipt = await recordDataPurge({ ...parsed.data, executedBy });
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record data retention receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `Data purge recorded: dataset '${parsed.data.datasetId}' (${parsed.data.recordCount} records, ${parsed.data.purgeType}) executed by ${executedBy} (DRR-${receipt.drrSerial})`,
  });
});

// GET /api/retention/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getDrrChain(100);
  return res.json({ chain, count: chain.length });
});

export default router;
