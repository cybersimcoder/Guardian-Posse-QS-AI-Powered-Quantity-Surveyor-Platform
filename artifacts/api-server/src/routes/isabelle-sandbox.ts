/**
 * Default-off, non-production integration. Uses existing auth/admin middleware
 * and canonical governance approval records. No public permit or raw shell API.
 */
import { Router } from "express";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { requireAuth, requireAdmin, getUserEmail } from "../middleware/security.js";
import { appendGovernanceAction, validateGovernanceApproval } from "../lib/governance-action.js";
import { IsabelleSandbox, ISABELLE_SESSIONS } from "../services/isabelleSandbox.js";

const router = Router();
router.use(requireAuth, requireAdmin);
let store: IsabelleSandbox | undefined;
function broker() {
  // Never create a database or launch anything just because a module is imported.
  if (process.env.NODE_ENV === "production" || process.env.REPLIT_DEPLOYMENT ||
      process.env.GP_ISABELLE_SANDBOX !== "1" ||
      !process.env.GP_ISABELLE_SANDBOX_DIRECTORY) throw Error("sandbox_disabled");
  if (!store) store = new IsabelleSandbox(process.env.GP_ISABELLE_SANDBOX_DIRECTORY, {
    kind: "isabelle", digest: "unqualified", sourceDigest: "unqualified",
    isolationScript: fileURLToPath(new URL("../../../../scripts/spiderclaw-pi/isabelle-boundary-isolate.sh", import.meta.url)),
    probeFile: fileURLToPath(new URL("../../../../scripts/spiderclaw-pi/isabelle-boundary-probe.cjs", import.meta.url)),
  });
  return store;
}
const idSchema = z.string().uuid();
router.get("/jobs/:id", (req, res) => {
  if (!idSchema.safeParse(req.params.id).success) return res.status(400).json({ error: "invalid_job" });
  try {
    const result = broker().inspect(String(req.params.id));
    return result ? res.json(result) : res.status(404).json({ error: "not_found" });
  } catch { return res.status(503).json({ error: "sandbox_unavailable", productionReady: false }); }
});
router.post("/jobs", async (req, res) => {
  const parsed = z.object({ session: z.enum(ISABELLE_SESSIONS) }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_job_request" });
  try {
    const job = broker().request(parsed.data.session);
    const receipt = await appendGovernanceAction({
      actionId: job.id, requestId: `isabelle:${job.id}:request`,
      agent: "spiderclaw-isabelle", actor: getUserEmail(req) ?? "authenticated-admin",
      actionType: "isabelle_session_evaluation", target: "isolated-isabelle-sandbox",
      phase: "request", decision: "pending", outcome: "requested",
      approvalRequired: true, approvalSatisfied: false,
      payloadHashes: { isabelleJob: job.digest }, receiptIds: [job.id],
    });
    if (!receipt.rowId) return res.status(503).json({ error: "approval_intake_unavailable" });
    return res.status(202).json({
      ...job, actionId: job.id, approvalRequired: true,
      selectedProfileComplete: false,
      next: "Review this action in the existing Governance Operations approval surface.",
    });
  } catch { return res.status(503).json({ error: "sandbox_unavailable" }); }
});
router.post("/jobs/:id/authorize", async (req, res) => {
  const parsed = z.object({ approvalReference: z.string().min(1).max(200) }).strict().safeParse(req.body);
  if (!idSchema.safeParse(req.params.id).success || !parsed.success) return res.status(400).json({ error: "invalid_approval_request" });
  try {
    const core = broker(), id = String(req.params.id), job = core.inspect(id);
    if (!job) return res.status(404).json({ error: "not_found" });
    const approval = await validateGovernanceApproval(id, parsed.data.approvalReference, { isabelleJob: job.digest });
    const approver = approval?.envelope.approvalBoundary.approver;
    const decided = Date.parse(approval?.envelope.decidedAt ?? "");
    if (!approval || !approver || !Number.isFinite(decided)) return res.status(403).json({ error: "invalid_operator_approval" });
    core.recordVerifiedApproval(id, job.digest, approver, parsed.data.approvalReference, decided + 5 * 60_000);
    return res.json({ state: "APPROVED", expires: decided + 5 * 60_000, selectedProfileComplete: false });
  } catch { return res.status(409).json({ error: "approval_not_usable" }); }
});
router.post("/jobs/:id/revoke", (req, res) => {
  if (!idSchema.safeParse(req.params.id).success || Object.keys(req.body ?? {}).length) return res.status(400).json({ error: "invalid_request" });
  try { return res.json({ status: broker().revoke(String(req.params.id)) }); }
  catch { return res.status(503).json({ error: "sandbox_unavailable" }); }
});
router.post("/jobs/:id/run", async (req, res) => {
  if (!idSchema.safeParse(req.params.id).success || Object.keys(req.body ?? {}).length) return res.status(400).json({ error: "invalid_request" });
  try {
    const core = broker(), id = String(req.params.id), job = core.inspect(id);
    if (!job) return res.status(404).json({ error: "not_found" });
    const result = await core.execute(id, job.digest);
    return res.status(result.status === "DENIED" ? 403 : result.status === "BLOCKED" ? 503 : 200).json(result);
  } catch { return res.status(503).json({ error: "sandbox_unavailable" }); }
});
export default router;
