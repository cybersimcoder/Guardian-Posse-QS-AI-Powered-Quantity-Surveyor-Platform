/** Explicitly mounted server composition only; never enabled by a request or a key label.
 * Existing browser authentication AND admin status remain required. This router cannot run jobs.
 */
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireAdmin, getUserEmail } from "../middleware/security.js";
import { hash } from "../services/pcmRoundTripContract.js";
import {
  requestCanonicalTransferReview, type composeEnrolledSource,
} from "../services/verigateNucleusOperational.js";
import type { PcmRoundTripSandbox } from "../services/pcmRoundTripSandbox.js";
import type { NucleusEnrollment } from "../services/verigateNucleusEnrollment.js";
import type { appendGovernanceAction } from "../lib/governance-action.js";

export function createNucleusVeriGateOperatorRouter(options: {
  enrollment: NucleusEnrollment;
  broker: Pick<PcmRoundTripSandbox, "verifiedTransferEvidence">;
  source: ReturnType<typeof composeEnrolledSource>;
  intake: typeof appendGovernanceAction;
}) {
  const router = Router();
  router.use(requireAuth, requireAdmin);
  router.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    if (getUserEmail(req) !== options.enrollment.body.requester)
      return res.status(403).json({ error: "enrolled_owner_required" });
    next();
  });
  const id = z.string().uuid(), empty = z.object({}).strict();
  router.post("/jobs/:id/transfer-review", async (req, res) => {
    if (!id.safeParse(req.params.id).success || !empty.safeParse(req.body).success)
      return res.status(400).json({ error: "invalid_request" });
    try {
      return res.status(202).json(await requestCanonicalTransferReview({
        jobId: String(req.params.id), actor: getUserEmail(req)!, enrollment: options.enrollment,
        broker: options.broker, intake: options.intake,
      }));
    } catch { return res.status(409).json({ error: "transfer_review_not_available", productionReady: false }); }
  });
  router.post("/jobs/:id/enqueue", async (req, res) => {
    if (!id.safeParse(req.params.id).success || !empty.safeParse(req.body).success)
      return res.status(400).json({ error: "invalid_request" });
    try {
      const evidence = await options.broker.verifiedTransferEvidence(String(req.params.id));
      const envelope = await options.source.enqueue(evidence);
      // No encoded input or reconstructible envelope is returned to the browser.
      return res.status(202).json({
        jobId: envelope.body.evidence.job.id, deliveryDigest: hash(envelope),
        receiptDigest: hash(envelope.body.evidence.receipt), productionReady: false,
      });
    } catch { return res.status(409).json({ error: "approved_transfer_not_available", productionReady: false }); }
  });
  router.post("/jobs/:id/deliver", async (req, res) => {
    if (!id.safeParse(req.params.id).success || !empty.safeParse(req.body).success)
      return res.status(400).json({ error: "invalid_request" });
    try {
      const retained = options.source.retained(String(req.params.id));
      if (!retained) return res.status(404).json({ error: "retained_delivery_required" });
      return res.json(await options.source.deliver(retained));
    } catch { return res.status(409).json({ error: "delivery_not_confirmed", productionReady: false }); }
  });
  return router;
}
