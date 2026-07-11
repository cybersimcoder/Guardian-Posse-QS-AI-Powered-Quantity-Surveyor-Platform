/**
 * Routes: PCM-LVI Vulnerability Correction Receipt (VCR)
 * POST /api/vulncorrection        — record a vulnerability remediation event
 * GET  /api/vulncorrection/chain  — fetch the vulnerability correction chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { createHash } from "node:crypto";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordVulnerabilityRemediation,
  getVcrChain,
} from "../services/vulnerabilityCorrectionReceipt.js";

const router: IRouter = Router();

const VulnCorrectionSchema = z.object({
  vulnerabilityId: z.string().min(1), // CVE-XXXX-YYYY or internal ID
  severity: z.enum(["critical", "high", "medium", "low"]),
  remediationType: z.enum(["patch", "guardrail", "config_change", "model_update", "mitigation"]),
  remediationDetails: z.record(z.string(), z.unknown()).optional(),
  remediationSummaryHash: z.string().optional(), // or pre-hash
});

// POST /api/vulncorrection
router.post("/", requireAdmin, async (req, res) => {
  const parsed = VulnCorrectionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const remediatedBy = getUserEmail(req) ?? "unknown";

  const remediationSummaryHash =
    parsed.data.remediationSummaryHash ??
    (parsed.data.remediationDetails
      ? createHash("sha256").update(JSON.stringify(parsed.data.remediationDetails)).digest("hex")
      : createHash("sha256").update("no-details").digest("hex"));

  const receipt = await recordVulnerabilityRemediation({
    vulnerabilityId: parsed.data.vulnerabilityId,
    severity: parsed.data.severity,
    remediationType: parsed.data.remediationType,
    remediationSummaryHash,
    remediatedBy,
  });

  if (!receipt) {
    return res.status(500).json({ error: "Failed to record vulnerability correction receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `Vulnerability remediation recorded: '${parsed.data.vulnerabilityId}' (${parsed.data.severity}, ${parsed.data.remediationType}) by ${remediatedBy} (VCR-${receipt.vcrSerial})`,
  });
});

// GET /api/vulncorrection/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getVcrChain(100);
  return res.json({ chain, count: chain.length });
});

export default router;
