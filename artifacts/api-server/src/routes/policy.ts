/**
 * Routes: PCM-LIV Policy Change Receipt (PCR)
 * POST /api/policy          — record an AI policy/guardrail configuration change
 * GET  /api/policy/chain    — fetch the policy change receipt chain
 * GET  /api/policy/:id      — fetch the latest receipt for a specific policyId
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordPolicyChange,
  getPcrChain,
  getLatestPolicy,
} from "../services/policyChangeReceipt.js";

const router: IRouter = Router();

const PolicyChangeSchema = z.object({
  policyId: z.string().min(1),
  policyVersion: z.string().min(1),
  changeType: z.enum(["create", "update", "rollback", "disable"]),
  policyConfigHash: z.string().length(64, "Must be a 64-char sha256 hex string"),
  changeReason: z.string().min(1),
});

// POST /api/policy
router.post("/", requireAdmin, async (req, res) => {
  const parsed = PolicyChangeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const changedBy = getUserEmail(req) ?? "unknown";

  const receipt = await recordPolicyChange({ ...parsed.data, changedBy });
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record policy change receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `Policy change recorded: '${parsed.data.policyId}' v${parsed.data.policyVersion} (${parsed.data.changeType}) by ${changedBy} (PCR-${receipt.pcrSerial})`,
  });
});

// GET /api/policy/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getPcrChain(100);
  return res.json({ chain, count: chain.length });
});

// GET /api/policy/:id — latest receipt for a specific policy
router.get("/:id", requireAdmin, async (req, res) => {
  const policyId = String(req.params.id);
  const latest = await getLatestPolicy(policyId);
  if (!latest) {
    return res.status(404).json({ error: `No policy receipt found for policyId '${policyId}'` });
  }
  return res.json(latest);
});

export default router;
