/**
 * PCM-XLI: Human Oversight Receipt (HOR) routes
 *
 *   POST /api/oversight/:runId   — record a reviewer decision (approve/reject/escalate)
 *   GET  /api/oversight/:runId   — fetch the oversight decision for a run
 *   GET  /api/oversight/chain    — list the full HOR chain (latest first)
 *
 * Auth: requireAdmin — only authenticated admin users may record or view decisions.
 * The decision is immediately bound into the HOR CRTA chain; no undo.
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordOversightDecision,
  getOversightDecision,
  getOversightChain,
  getOversightChainStats,
} from "../services/humanOversightReceipt.js";
import { getRun } from "../services/legalVerifyLedger.js";
import { generateComplianceLifecycleReceipt } from "../services/complianceLifecycleReceipt.js";

const router: IRouter = Router();

const DecisionSchema = z.object({
  decision: z.enum(["approved", "rejected", "escalated"]),
  basis: z.string().min(10, "Basis must be at least 10 characters"),
});

// POST /api/oversight/:runId
router.post("/:runId", requireAdmin, async (req, res) => {
  const runId = String(req.params.runId);
  const parsed = DecisionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  // Verify the run exists and needs oversight
  const run = await getRun(runId);
  if (!run) {
    return res.status(404).json({ error: "Run not found" });
  }

  const reviewerId = getUserEmail(req) ?? "unknown";

  const receipt = await recordOversightDecision({
    runId,
    reviewerId,
    decision: parsed.data.decision,
    basis: parsed.data.basis,
  });

  if (!receipt) {
    return res.status(500).json({ error: "Failed to record oversight decision" });
  }

  // Attempt CLC generation immediately if the run has a bundle root
  const clc = await generateComplianceLifecycleReceipt(runId);

  return res.status(201).json({
    receipt,
    clc: clc ?? null,
    message: `Oversight decision '${parsed.data.decision}' recorded and bound into HOR chain (#${receipt.horSerial})`,
  });
});

// GET /api/oversight/chain
router.get("/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const [chain, stats] = await Promise.all([
    getOversightChain(limit),
    getOversightChainStats(),
  ]);
  return res.json({
    chain,
    stats,
    genesisTag: "0".repeat(64),
    keyedNote: stats.keyed
      ? "Chain is keyed (COMPLIANCE_RECEIPT_KEY configured)"
      : "Chain is unkeyed — dormant until COMPLIANCE_RECEIPT_KEY is configured",
  });
});

// GET /api/oversight/:runId
router.get("/:runId", requireAdmin, async (req, res) => {
  const decision = await getOversightDecision(String(req.params.runId));
  if (!decision) {
    return res.status(404).json({ error: "No oversight decision found for this run" });
  }
  return res.json(decision);
});

export default router;
