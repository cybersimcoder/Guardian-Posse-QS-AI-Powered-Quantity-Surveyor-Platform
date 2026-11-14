/**
 * Routes: PCM-LIII Audit Trail Receipt (AUR)
 * POST /api/audittrail        — record an audit event into the CRTA chain
 * GET  /api/audittrail/chain  — fetch the audit trail receipt chain
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { createHash } from "node:crypto";
import { requireAuth, requireAdmin, getUserEmail } from "../middleware/security.js";
import { GetAurVerificationQueryParams, GetAurVerificationResponse, GetAurVerificationBundleResponse } from "@workspace/api-zod";
import { captureAurVerificationBundle, verifyStoredAur } from "../services/aurVerification.js";
import {
  recordAuditEvent,
  getAurChain,
} from "../services/auditTrailReceipt.js";
import aurCustodyRoutes from "./aurCustodyRoutes.js";

const router: IRouter = Router();
router.use(aurCustodyRoutes);

router.get("/verify", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  res.set("Cache-Control", "private, no-store");
  const query = GetAurVerificationQueryParams.strict().safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: "Invalid independently retained snapshot digest." }); return; }
  try { res.json(GetAurVerificationResponse.parse(await verifyStoredAur(query.data.expectedSnapshotDigest))); }
  catch { res.status(503).json({ error: "A complete consistent receipt snapshot or valid key configuration is unavailable. No partial verification was reported." }); }
});
router.get("/verification-bundle", requireAuth, requireAdmin, async (_req, res): Promise<void> => {
  res.set("Cache-Control", "private, no-store");
  try {
    const bundle = GetAurVerificationBundleResponse.parse(await captureAurVerificationBundle());
    res.setHeader("Content-Disposition", 'attachment; filename="gp-aur-verification-bundle.json"');
    res.json(bundle);
  } catch { res.status(503).json({ error: "A complete verification bundle could not be captured. No partial bundle was exported." }); }
});

const AuditEventSchema = z.object({
  eventType: z.enum(["data_access", "config_change", "model_invocation", "admin_action"]),
  resourceId: z.string().min(1),
  actionDetails: z.record(z.string(), z.unknown()).optional(), // caller can pass details to hash
  actionSummaryHash: z.string().optional(),                    // or pre-hash
  outcome: z.enum(["success", "failure", "partial"]),
});

// POST /api/audittrail
router.post("/", requireAdmin, async (req, res) => {
  const parsed = AuditEventSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const actor = getUserEmail(req) ?? "unknown";

  const actionSummaryHash =
    parsed.data.actionSummaryHash ??
    (parsed.data.actionDetails
      ? createHash("sha256").update(JSON.stringify(parsed.data.actionDetails)).digest("hex")
      : createHash("sha256").update("no-details").digest("hex"));

  const receipt = await recordAuditEvent({
    eventType: parsed.data.eventType,
    actor,
    resourceId: parsed.data.resourceId,
    actionSummaryHash,
    outcome: parsed.data.outcome,
  });

  if (!receipt) {
    return res.status(500).json({ error: "Failed to record audit trail receipt" });
  }

  return res.status(201).json({
    receipt,
    message: `Audit event recorded: ${parsed.data.eventType} on '${parsed.data.resourceId}' (${parsed.data.outcome}) by ${actor} (AUR-${receipt.aurSerial})`,
  });
});

// GET /api/audittrail/chain
router.get("/chain", requireAdmin, async (_req, res) => {
  const chain = await getAurChain(100);
  return res.json({ chain, count: chain.length });
});

export default router;
