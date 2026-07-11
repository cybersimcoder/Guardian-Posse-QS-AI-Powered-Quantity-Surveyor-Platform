/**
 * Routes: PCM-L Prompt Integrity Receipt (PIR)
 * POST /api/prompt          — record an approved system prompt hash
 * GET  /api/prompt/chain    — fetch the prompt receipt chain
 * GET  /api/prompt/latest   — fetch the most recent approved prompt receipt
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordPromptApproval,
  getPirChain,
  getLatestPromptReceipt,
} from "../services/promptIntegrityReceipt.js";

const router: IRouter = Router();

const PromptIntegritySchema = z.object({
  promptVersion: z.string().min(1),
  promptHash: z.string().length(64, "Must be a 64-char sha256 hex string"),
  purpose: z.string().min(1),
});

// POST /api/prompt
router.post("/", requireAdmin, async (req, res) => {
  const parsed = PromptIntegritySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const approvedBy = getUserEmail(req) ?? "unknown";

  const receipt = await recordPromptApproval({ ...parsed.data, approvedBy });
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record prompt integrity receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `Prompt approval recorded: v${parsed.data.promptVersion} for '${parsed.data.purpose}' approved by ${approvedBy} (PIR-${receipt.pirSerial})`,
  });
});

// GET /api/prompt/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getPirChain(100);
  return res.json({ chain, count: chain.length });
});

// GET /api/prompt/latest
router.get("/latest", requireAdmin, async (_req, res) => {
  const latest = await getLatestPromptReceipt();
  if (!latest) {
    return res.status(404).json({ error: "No prompt receipt recorded yet" });
  }
  return res.json(latest);
});

export default router;
