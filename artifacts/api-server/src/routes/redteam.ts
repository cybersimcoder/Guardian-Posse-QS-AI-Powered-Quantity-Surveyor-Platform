/**
 * Routes: PCM-LII Red Team Receipt (RTR)
 * POST /api/redteam        — record adversarial test results
 * GET  /api/redteam/chain  — fetch the red team receipt chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { createHash } from "node:crypto";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordRedTeamResults,
  getRtrChain,
} from "../services/redTeamReceipt.js";

const router: IRouter = Router();

const RedTeamSchema = z.object({
  testSuiteId: z.string().min(1),
  passRate: z.string().regex(/^0(\.\d+)?$|^1(\.0+)?$/, "Must be a decimal string between 0.0 and 1.0"),
  failureCategories: z.array(z.string()).optional(),
  failureCategoriesSummaryHash: z.string().optional(), // caller can pre-hash or pass categories array
  coverageLevel: z.enum(["basic", "intermediate", "advanced", "adversarial"]),
});

// POST /api/redteam
router.post("/", requireAdmin, async (req, res) => {
  const parsed = RedTeamSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const testerEmail = getUserEmail(req) ?? "unknown";

  // Derive hash from categories array if not pre-supplied
  const failureCategoriesSummaryHash =
    parsed.data.failureCategoriesSummaryHash ??
    (parsed.data.failureCategories
      ? createHash("sha256").update(JSON.stringify(parsed.data.failureCategories)).digest("hex")
      : createHash("sha256").update("no-failures").digest("hex"));

  const receipt = await recordRedTeamResults({
    testSuiteId: parsed.data.testSuiteId,
    testerEmail,
    passRate: parsed.data.passRate,
    failureCategoriesSummaryHash,
    coverageLevel: parsed.data.coverageLevel,
  });

  if (!receipt) {
    return res.status(500).json({ error: "Failed to record red team receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `Red team results recorded: suite '${parsed.data.testSuiteId}' pass-rate=${parsed.data.passRate} (${parsed.data.coverageLevel}) by ${testerEmail} (RTR-${receipt.rtrSerial})`,
  });
});

// GET /api/redteam/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getRtrChain(100);
  return res.json({ chain, count: chain.length });
});

export default router;
