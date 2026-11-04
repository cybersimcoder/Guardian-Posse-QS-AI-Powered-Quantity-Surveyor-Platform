import { Router } from "express";
import { asc, eq } from "drizzle-orm";
import { db, projectsTable } from "@workspace/db";
import { requireAuth, isAdmin } from "../middleware/security.js";
import { canApproveAs, governanceApprovers } from "../lib/governance-approvers.js";

export const governanceContextRouter = Router();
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
