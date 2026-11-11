import { Router } from "express";
import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { complianceBrokerProposalsTable, nuclearPilotSystemsTable, projectsTable } from "@workspace/db/schema";
import { requireAuth } from "../middleware/security.js";
import { BROKER_SOURCE_CLASSES, DIRECT_SOURCES, ownsProject, propose, qualifyEvidenceCollection, refreshAcceptedProposalStatuses, reviewByProposalId } from "../services/nuclearEvidenceBroker.js";
import { latestReceiverQualification, retainReceiverQualification } from "../services/gpEngineeringReceiverQualification.js";

const router = Router();
const body = (req: any) => (req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {});
const actor = (req: any) => String(req.verifiedEmail ?? "");
function collectionFailure(res: any, error: unknown) {
  const reason = error instanceof Error ? error.message : "";
  const safe = /^[a-z][a-z0-9_]{0,159}$/.test(reason);
  return res.status(reason === "project_access_denied" ? 403 : safe ? 400 : 503)
    .json({ error: safe ? reason : "collection_source_service_unavailable" });
}
export const collectionRequestSchema = z.object({
  projectId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  system: z.string().min(1).max(160), asset: z.string().min(1).max(128),
  controlCandidate: z.string().min(1).max(128),
  sourceClass: z.enum(BROKER_SOURCE_CLASSES), sourceRecord: z.string().min(1).max(160),
  pilotSystemId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
  requirementId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
}).strict();
async function reviewerScope(req: any, projectId: number, pilotSystemId?: number) {
  if (req.verifiedIsAdmin !== true) throw new Error("reviewer_role_required");
  const [project] = await db.select({ id: projectsTable.id }).from(projectsTable).where(eq(projectsTable.id, projectId)).limit(1);
  if (!project) throw new Error("project_not_found");
  if (pilotSystemId != null) {
    const [pilot] = await db.select({ id: nuclearPilotSystemsTable.id }).from(nuclearPilotSystemsTable).where(and(
      eq(nuclearPilotSystemsTable.id, pilotSystemId), eq(nuclearPilotSystemsTable.projectId, projectId),
      eq(nuclearPilotSystemsTable.tenantId, `project:${projectId}`),
    )).limit(1);
    if (!pilot) throw new Error("pilot_not_in_project");
  }
}

router.get("/nuclear-evidence-broker/sources", requireAuth, (_req, res) => res.json({
  priority: DIRECT_SOURCES,
  scope: "supported_adapters_not_admitted_collectors",
  unsupported: [{ sourceClass: "verified-legal-audit-pack", diagnostic: "legal_review_provenance_only" }, { sourceClass: "calculator", diagnostic: "not_implemented_direct_tools_first" }, { sourceClass: "fpe", diagnostic: "not_implemented_direct_tools_first" }, { sourceClass: "advisory-ai", diagnostic: "not_direct_evidence" }],
}));
router.post("/nuclear-evidence-broker/qualify", requireAuth, async (req: any, res) => {
  const parsed = collectionRequestSchema.safeParse(body(req));
  if (!parsed.success) return res.status(400).json({ error: "invalid_collection_request" });
  try { res.json((await qualifyEvidenceCollection(parsed.data, actor(req), req.verifiedIsAdmin === true)).qualification); }
  catch (error) { collectionFailure(res, error); }
});
router.post("/nuclear-evidence-broker/proposals", requireAuth, async (req: any, res) => {
  const parsed = collectionRequestSchema.safeParse(body(req));
  if (!parsed.success) return res.status(400).json({ error: "invalid_collection_request" });
  try { res.status(202).json(await propose(parsed.data, actor(req), req.verifiedIsAdmin === true)); }
  catch (error) { collectionFailure(res, error); }
});
router.post("/nuclear-evidence-broker/proposals/:proposalId/review", requireAuth, async (req: any, res) => {
  const value = body(req);
  if (value.decision !== "accepted" && value.decision !== "rejected") return res.status(400).json({ error: "decision_required" });
  try { res.json(await reviewByProposalId(req.params.proposalId, actor(req), req.verifiedIsAdmin === true, value.decision)); }
  catch (error) { res.status(error instanceof Error && error.message === "project_access_denied" ? 403 : 409).json({ error: error instanceof Error ? error.message : "review_failed" }); }
});
router.get("/nuclear-evidence-broker/projects/:projectId/proposals", requireAuth, async (req: any, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const pilotSystemId = req.query.pilotSystemId == null ? undefined : Number(req.query.pilotSystemId);
    if (!Number.isSafeInteger(projectId) || projectId < 1) return res.status(400).json({ error: "invalid_project_id" });
    if (req.query.view === "mine") {
      if (!(await ownsProject(projectId, actor(req), req.verifiedIsAdmin === true))) return res.status(403).json({ error: "project_access_denied" });
      const rows = await db.select().from(complianceBrokerProposalsTable).where(and(
        eq(complianceBrokerProposalsTable.projectId, projectId), eq(complianceBrokerProposalsTable.proposedBy, actor(req)),
      )).orderBy(desc(complianceBrokerProposalsTable.id)).limit(101);
      return res.json({ proposals: rows.slice(0, 100), truncated: rows.length > 100 });
    }
    await reviewerScope(req, projectId, pilotSystemId);
    const clauses = [eq(complianceBrokerProposalsTable.projectId, projectId), eq(complianceBrokerProposalsTable.state, "PENDING")];
    if (pilotSystemId != null) clauses.push(eq(complianceBrokerProposalsTable.pilotSystemId, pilotSystemId));
    const proposals = await db.select().from(complianceBrokerProposalsTable)
      .where(and(...clauses)).orderBy(desc(complianceBrokerProposalsTable.id));
    res.json({ proposals: proposals.filter(p => p.proposedBy !== actor(req)) });
  } catch (error) { res.status(403).json({ error: error instanceof Error ? error.message : "proposal_list_failed" }); }
});
router.get("/nuclear-evidence-broker/projects/:projectId/proposals/:proposalId", requireAuth, async (req: any, res) => {
  try {
    const projectId = Number(req.params.projectId); await reviewerScope(req, projectId);
    const [proposal] = await db.select().from(complianceBrokerProposalsTable).where(and(
      eq(complianceBrokerProposalsTable.projectId, projectId),
      eq(complianceBrokerProposalsTable.proposalId, req.params.proposalId),
      eq(complianceBrokerProposalsTable.state, "PENDING"),
    )).limit(1);
    if (!proposal || proposal.proposedBy === actor(req)) return res.status(404).json({ error: "proposal_not_found" });
    res.json({ proposal });
  } catch (error) { res.status(403).json({ error: error instanceof Error ? error.message : "proposal_get_failed" }); }
});
router.post("/nuclear-evidence-broker/projects/:projectId/pilots/:pilotId/refresh", requireAuth, async (req: any, res) => {
  try {
    const projectId = Number(req.params.projectId), pilotId = Number(req.params.pilotId);
    await reviewerScope(req, projectId, pilotId);
    res.json(await refreshAcceptedProposalStatuses({ projectId, pilotSystemId: pilotId, actor: actor(req) }));
  } catch (error) { res.status(403).json({ error: error instanceof Error ? error.message : "status_refresh_failed" }); }
});
router.route("/nuclear-evidence-broker/projects/:projectId/receiver/qualification")
  .all(requireAuth)
  .get(async (req: any, res) => {
    const projectId = z.coerce.number().int().positive().max(2147483647).safeParse(req.params.projectId);
    if (!projectId.success) return res.status(400).json({ error: "invalid_project_id" });
    try {
      if (!(await ownsProject(projectId.data, actor(req), req.verifiedIsAdmin === true))) return res.status(403).json({ error: "project_access_denied" });
      res.json(await latestReceiverQualification(projectId.data));
    } catch { res.status(503).json({ error: "receiver_qualification_history_unavailable" }); }
  })
  .post(async (req: any, res) => {
    const projectId = z.coerce.number().int().positive().max(2147483647).safeParse(req.params.projectId);
    if (!projectId.success || !z.object({}).strict().safeParse(req.body).success) return res.status(400).json({ error: "invalid_receiver_qualification_request" });
    try {
      if (!(await ownsProject(projectId.data, actor(req), req.verifiedIsAdmin === true))) return res.status(403).json({ error: "project_access_denied" });
      res.json(await retainReceiverQualification(projectId.data, actor(req)));
    } catch { res.status(503).json({ error: "receiver_qualification_unavailable" }); }
  });
export default router;