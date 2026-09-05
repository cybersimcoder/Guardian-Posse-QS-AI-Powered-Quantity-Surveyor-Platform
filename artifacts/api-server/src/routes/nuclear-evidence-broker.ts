import { Router } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { complianceBrokerProposalsTable, nuclearPilotSystemsTable, projectsTable } from "@workspace/db/schema";
import { requireAuth } from "../middleware/security.js";
import { propose, refreshAcceptedProposalStatuses, reviewByProposalId, type ProposalRequest } from "../services/nuclearEvidenceBroker.js";

const router = Router();
const body = (req: any) => (req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {});
const actor = (req: any) => String(req.verifiedEmail ?? "");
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
  priority: ["cmmc-collector", "site-command-center-cm", "nucleus-field", "pi-telemetry-v1", "governance-approval", "verified-legal-audit-pack"],
  unsupported: [{ sourceClass: "verified-legal-audit-pack", diagnostic: "legal_review_provenance_only" }, { sourceClass: "calculator", diagnostic: "not_implemented_direct_tools_first" }, { sourceClass: "fpe", diagnostic: "not_implemented_direct_tools_first" }, { sourceClass: "advisory-ai", diagnostic: "not_direct_evidence" }],
}));
router.post("/nuclear-evidence-broker/proposals", requireAuth, async (req: any, res) => {
  try { res.status(202).json(await propose(body(req) as ProposalRequest, actor(req), req.verifiedIsAdmin === true)); }
  catch (error) { res.status(error instanceof Error && error.message === "project_access_denied" ? 403 : 400).json({ error: error instanceof Error ? error.message : "proposal_failed" }); }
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
export default router;