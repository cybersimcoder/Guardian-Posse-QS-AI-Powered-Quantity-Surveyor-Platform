import { Router } from "express";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import {
  db, projectsTable as projects, nuclearPilotSystemsTable as pilots,
  cmmcEvidenceArtifactsTable as artifacts, cmmcEvidenceLinksTable as links,
  compliancePoamItemsTable as poams, complianceApplicabilityDecisionsTable as decisions,
  complianceRequirementsTable as requirements,
} from "@workspace/db";
import type { CybersecuritySources } from "@workspace/api-zod";
import { getUserEmail, requireAuth } from "../middleware/security.js";
import { CMMC_L2_REV2_CANONICAL_IDENTIFIERS } from "../services/cmmcL2SourceCustody.js";

const router = Router();
const LIMIT = 1000;
function scopeId(value: unknown): number | null {
  if (value === undefined) return null;
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new Error("invalid_scope");
  }
  return Number(value);
}
const pilotView = (pilot: typeof pilots.$inferSelect) => ({
  id: pilot.id, projectId: pilot.projectId, systemName: pilot.systemName,
  systemBoundary: pilot.systemBoundary, active: pilot.active,
});

/** Inventory, not assessment: no legacy file-log counts or inferred compliance. */
router.get("/", requireAuth, async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  const email = String(getUserEmail(req) ?? "").trim().toLowerCase();
  const isAdmin = (req as typeof req & { verifiedIsAdmin?: boolean }).verifiedIsAdmin === true;
  if (!email) { res.status(401).json({ error: "verified_identity_required" }); return; }
  try {
    const projectId = scopeId(req.query.projectId), pilotId = scopeId(req.query.pilotId);
    if (pilotId !== null && projectId === null) {
      res.status(400).json({ error: "select_project_before_pilot" }); return;
    }
    const data = await db.transaction(async tx => {
      const available = await tx.select().from(projects).where(isAdmin
        ? undefined : sql`lower(${projects.ownerEmail}) = ${email}`);
      if (projectId !== null && !available.some(p => p.id === projectId)) throw new Error("scope_not_found");
      // An unfiltered admin view is NOT a cross-customer artifact inventory.
      const ownIds = available.filter(p => p.ownerEmail?.toLowerCase() === email).map(p => p.id);
      const scopedIds = projectId === null ? ownIds : [projectId];
      const availablePilots = scopedIds.length
        ? await tx.select().from(pilots).where(inArray(pilots.projectId, scopedIds))
        : [];
      if (pilotId !== null && !availablePilots.some(p => p.id === pilotId)) throw new Error("scope_not_found");
      const result: CybersecuritySources = {
        projects: available.map(p => ({ id: p.id, title: p.name })),
        pilots: availablePilots.map(pilotView), selection: { projectId, pilotId },
        artifacts: null, poams: null, collectedControls: null, baselineControls: 110,
        sourceErrors: [], truncated: false,
        limitations: [
          "Collection coverage counts distinct CMMC L2 controls with non-rejected artifact references; it is not accepted evidence, compliance or certification.",
          "Artifacts are project-level. Selecting a pilot filters POA&Ms, not the project artifact inventory.",
          "No selection shows your uploads and your owned projects. Administrators must explicitly select another authorized project.",
          "Legacy unscoped capture logs and global documentation checklists are not adopted as project evidence or pilot POA&Ms.",
        ],
      };
      // Savepoints isolate an unavailable optional source without aborting the
      // read-only snapshot or turning that failure into a false zero.
      try {
        const inventory = await tx.transaction(async source => {
          const visibility = projectId !== null ? eq(artifacts.projectId, projectId)
            : or(sql`lower(${artifacts.ownerEmail}) = ${email}`,
              scopedIds.length ? inArray(artifacts.projectId, scopedIds) : undefined);
          const rows = await source.select().from(artifacts).where(visibility)
            .orderBy(desc(artifacts.createdAt), desc(artifacts.id)).limit(LIMIT + 1);
          const displayed = rows.slice(0, LIMIT);
          const mappings = displayed.length ? await source.select().from(links)
            .where(inArray(links.artifactId, displayed.map(a => a.id))) : [];
          return {
            truncated: rows.length > LIMIT,
            artifacts: displayed.map(a => ({
              id: a.id, projectId: a.projectId, filename: a.originalFilename,
              sourceType: a.sourceType, sha256: a.sha256, createdAt: a.createdAt.toISOString(),
              links: mappings.filter(l => l.artifactId === a.id).map(l => ({ controlId: l.controlId, state: l.state })),
            })),
          };
        });
        result.artifacts = inventory.artifacts;
        result.truncated = inventory.truncated;
        if (!inventory.truncated) {
          const controls = inventory.artifacts.flatMap(a => a.links.filter(l => l.state !== "rejected")
            .map(l => l.controlId.replace(/^[A-Z]{2}\.L2-/, "")))
            .filter(id => CMMC_L2_REV2_CANONICAL_IDENTIFIERS.has(id));
          result.collectedControls = new Set(controls).size;
        }
      } catch { result.sourceErrors.push("Artifact inventory is unavailable. Retry; this does not mean there are zero artifacts."); }
      try {
        result.poams = await tx.transaction(async source => {
          if (!scopedIds.length) return [];
          const rows = await source.select({
            id: poams.id, projectId: pilots.projectId, pilotId: pilots.id,
            controlId: requirements.controlKey, status: poams.status,
            issue: poams.description, owner: poams.ownerActorId, dueDate: poams.dueDate,
          }).from(poams)
            .innerJoin(decisions, eq(decisions.id, poams.applicabilityDecisionId))
            .innerJoin(pilots, eq(pilots.id, decisions.pilotSystemId))
            .innerJoin(requirements, eq(requirements.id, decisions.requirementId))
            .where(and(
              inArray(pilots.projectId, scopedIds), eq(poams.tenantId, pilots.tenantId),
              eq(decisions.tenantId, pilots.tenantId),
              pilotId === null ? undefined : eq(pilots.id, pilotId),
            )).orderBy(desc(poams.id)).limit(LIMIT + 1);
          if (rows.length > LIMIT) result.truncated = true;
          return rows.slice(0, LIMIT);
        });
      } catch { result.sourceErrors.push("Pilot POA&M records are unavailable. Retry; this does not mean there are zero POA&Ms."); }
      return result;
    }, { isolationLevel: "repeatable read", accessMode: "read only" });
    res.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "invalid_scope") res.status(400).json({ error: message });
    else if (message === "scope_not_found") res.status(404).json({ error: "project_or_pilot_not_found" });
    else res.status(503).json({ error: "Source workspace unavailable. Retry without changing the selected scope." });
  }
});

export default router;
