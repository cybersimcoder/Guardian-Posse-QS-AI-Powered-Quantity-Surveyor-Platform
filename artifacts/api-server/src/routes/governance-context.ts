import { Router } from "express";
import { asc, eq } from "drizzle-orm";
import { db, projectsTable } from "@workspace/db";
import { requireAuth, isAdmin, verifyToken } from "../middleware/security.js";
import { z } from "zod";
import { readGovernanceProvenance } from "../services/governanceProvenance.js";
import { canApproveAs, governanceApprovers } from "../lib/governance-approvers.js";

export const governanceContextRouter = Router();
governanceContextRouter.get("/governance/provenance", requireAuth, async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  const parsed = z.object({
    projectId: z.coerce.number().int().positive(),
    sha256: z.string().regex(/^[a-fA-F0-9]{64}$/).transform(s => s.toLowerCase()).optional(),
  }).strict().safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "invalid_source_scope" }); return; }
  const token = verifyToken(String(req.headers.authorization ?? "").replace(/^Bearer /, ""));
  if (!token?.verifiedClerkUserId) {
    res.status(403).json({ error: "verified_cloud_identity_required" }); return;
  }
  const email = token.email.trim().toLowerCase();
  const requestEmail = (req as typeof req & { verifiedEmail?: string }).verifiedEmail?.trim().toLowerCase();
  if (requestEmail !== email) { res.status(403).json({ error: "identity_scope_mismatch" }); return; }
  try {
    const [project] = await db.select({ id: projectsTable.id, name: projectsTable.name, ownerEmail: projectsTable.ownerEmail })
      .from(projectsTable).where(eq(projectsTable.id, parsed.data.projectId)).limit(1);
    if (!project || (!isAdmin(email) && project.ownerEmail !== email)) {
      res.status(404).json({ error: "project_unavailable" }); return;
    }
    res.json(await readGovernanceProvenance({ ...parsed.data, projectName: project.name, ownerEmail: email }));
  } catch {
    res.status(503).json({ error: "source_chain_unavailable" });
  }
});
governanceContextRouter.get("/governance-context", requireAuth, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const email = (req as typeof req & { verifiedEmail?: string }).verifiedEmail;
  if (!email || email.startsWith("unverified:")) {
    res.status(401).json({ error: "verified_actor_required" });
    return;
  }
  try {
    const projects = await db.select({ id: projectsTable.id, name: projectsTable.name })
      .from(projectsTable)
      .where(isAdmin(email) ? undefined : eq(projectsTable.ownerEmail, email))
      .orderBy(asc(projectsTable.name), asc(projectsTable.id));
    res.json({
      projects, approvers: governanceApprovers(), actorEmail: email.toLowerCase(),
      canApprove: canApproveAs(req),
      templateSet: "GP retained reports: SSP, SAP, SAR, POA&M, cATO and insurance packages",
    });
  } catch {
    res.status(503).json({ error: "governance_context_unavailable" });
  }
});
