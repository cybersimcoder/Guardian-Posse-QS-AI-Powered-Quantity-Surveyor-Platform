/**
 * Routes: PCM-LXVI RTOS Task-Bound CRTA Receipt (RTCR)
 * POST /api/rtos-task-crta        — seal RTOS task context into CRTA chain
 * GET  /api/rtos-task-crta/chain  — fetch RTCR chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security.js";
import {
  recordRtosTaskCrta,
  getRtcrChain,
  VALID_SCHEDULER_POLICIES,
} from "../services/rtosTaskCrta.js";

const router: IRouter = Router();

const RtcrSchema = z.object({
  taskId: z.string().min(1).max(128),
  priorityLevel: z.number().int().min(0).max(31),
  stackBytesUsed: z.number().int().min(0),
  schedulerPolicy: z.enum(["FIFO", "RR", "EDF", "FIXED"]),
});

// POST /api/rtos-task-crta
router.post("/", requireAdmin, async (req, res) => {
  const parsed = RtcrSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const receipt = await recordRtosTaskCrta(parsed.data);
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record RTOS task CRTA receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `RTCR sealed: task=${parsed.data.taskId} priority=${parsed.data.priorityLevel} policy=${parsed.data.schedulerPolicy} stack=${parsed.data.stackBytesUsed}B (RTCR-${receipt.rtcrSerial})`,
  });
});

// GET /api/rtos-task-crta/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getRtcrChain(100);
  return res.json({ chain, count: chain.length, validPolicies: VALID_SCHEDULER_POLICIES });
});

export default router;
