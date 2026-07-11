/**
 * Routes: PCM-LXVII Formal Compliance Predicate Receipt (FCPR)
 * POST /api/formal-compliance-predicate          — evaluate predicate + seal result
 * GET  /api/formal-compliance-predicate/chain    — fetch FCPR chain
 * GET  /api/formal-compliance-predicate/library  — list all built-in predicates
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security.js";
import {
  recordFormalCompliancePredicate,
  getFcprChain,
  PREDICATE_LIBRARY,
  evaluatePredicate,
} from "../services/formalCompliancePredicate.js";

const router: IRouter = Router();

const PREDICATE_IDS = [
  "EU-AI-ACT-ART13",
  "EU-AI-ACT-ART22",
  "NIST-AI-RMF-GOVERN",
  "ISO-42001-DESIGN",
  "CISA-AI-SECURITY",
] as const;

const FcprSchema = z.object({
  predicateId: z.enum(PREDICATE_IDS),
  chainReceiptIds: z.array(z.string()).min(1),
  receiptTypes: z.array(z.string()).min(1),
});

// POST /api/formal-compliance-predicate
router.post("/", requireAdmin, async (req, res) => {
  const parsed = FcprSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const receipt = await recordFormalCompliancePredicate(parsed.data);
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record formal compliance predicate receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `FCPR-${receipt.fcprSerial}: predicate=${parsed.data.predicateId} verdict=${receipt.z3Verdict}`,
  });
});

// GET /api/formal-compliance-predicate/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getFcprChain(100);
  return res.json({ chain, count: chain.length });
});

// GET /api/formal-compliance-predicate/library
router.get("/library", requireAdmin, (_req, res) => {
  return res.json({ predicates: Object.values(PREDICATE_LIBRARY) });
});

// POST /api/formal-compliance-predicate/dry-run
router.post("/dry-run", requireAdmin, (req, res) => {
  const schema = z.object({
    predicateId: z.enum(PREDICATE_IDS),
    receiptTypes: z.array(z.string()).min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const spec = PREDICATE_LIBRARY[parsed.data.predicateId];
  const result = evaluatePredicate(spec, parsed.data.receiptTypes);
  return res.json({ predicateId: parsed.data.predicateId, spec, result });
});

export default router;
