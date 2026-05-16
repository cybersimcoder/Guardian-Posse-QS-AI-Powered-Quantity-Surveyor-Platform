/**
 * Calculator Workflow Kit routes (v1 — curated kits, no progression yet).
 *
 * Endpoints:
 *   GET    /api/calc-workflows                           — list all kits + step counts (auth required)
 *   GET    /api/calc-workflows/:id                       — single kit with full ordered steps
 *   GET    /api/projects/:id/workflows                   — kits attached to project + their steps
 *   POST   /api/projects/:id/workflows                   — attach kit { workflowId }
 *   DELETE /api/projects/:id/workflows/:workflowId       — detach
 *
 * Mounted under protectedRouter — every handler runs after requireAuth, and
 * the project-scoped endpoints additionally verify access via checkProjectAccess.
 */

import { Router, type Request } from "express";
import { db } from "@workspace/db";
import {
  calcWorkflowsTable,
  calcWorkflowStepsTable,
  projectWorkflowsTable,
  projectsTable,
} from "@workspace/db";
import { eq, and, inArray, sql } from "drizzle-orm";
import { getUserEmail, isAdmin } from "../middleware/security.js";

const router = Router();

// Re-implements the projects.ts access check locally (same logic, same fields)
// to avoid coupling this route file's import order with that one. NOTE:
// `isAdmin` is called with the email string (NOT the request object) — that
// matches the signature in middleware/security.ts and the usage in
// routes/projects.ts. Earlier draft passed `req` directly, which silently
// returned false for every admin and denied them access to non-owned projects.
async function checkProjectAccess(projectId: number, req: Request) {
  const [project] = await db
    .select()
    .from(projectsTable)
    .where(eq(projectsTable.id, projectId));
  if (!project) return null;
  const userEmail = getUserEmail(req);
  if (isAdmin(userEmail)) return project;
  if (!userEmail) return null;
  // Case-sensitive match — keeps semantics identical to projects.ts
  // checkProjectAccess so authz behaves the same across every project-scoped route.
  if (project.ownerEmail && project.ownerEmail === userEmail) return project;
  return null;
}

// ── Library ─────────────────────────────────────────────────────────────────
// List every workflow kit visible to the caller. v1 = global library, no
// per-user scoping (seeds + future user-created kits all visible to all
// authenticated users). Step counts are joined in one query.
router.get("/calc-workflows", async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: calcWorkflowsTable.id,
        slug: calcWorkflowsTable.slug,
        name: calcWorkflowsTable.name,
        description: calcWorkflowsTable.description,
        discipline: calcWorkflowsTable.discipline,
        isSeed: calcWorkflowsTable.isSeed,
        stepCount: sql<number>`COALESCE(COUNT(${calcWorkflowStepsTable.id}), 0)::int`,
      })
      .from(calcWorkflowsTable)
      .leftJoin(calcWorkflowStepsTable, eq(calcWorkflowStepsTable.workflowId, calcWorkflowsTable.id))
      .groupBy(calcWorkflowsTable.id)
      .orderBy(calcWorkflowsTable.discipline, calcWorkflowsTable.name);
    res.json(rows);
  } catch {
    res.status(500).json({ error: "internal_error" });
  }
});

// Full kit detail — workflow row + ordered steps.
router.get("/calc-workflows/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "bad_request" });
  try {
    const [workflow] = await db
      .select()
      .from(calcWorkflowsTable)
      .where(eq(calcWorkflowsTable.id, id));
    if (!workflow) return res.status(404).json({ error: "not_found" });
    const steps = await db
      .select()
      .from(calcWorkflowStepsTable)
      .where(eq(calcWorkflowStepsTable.workflowId, id))
      .orderBy(calcWorkflowStepsTable.sortOrder);
    res.json({ ...workflow, steps });
  } catch {
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Project attachments ─────────────────────────────────────────────────────
// All kits attached to a project, each returned with its full ordered steps so
// the dashboard card can render chip rows without a second round-trip per kit.
router.get("/projects/:id/workflows", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "bad_request" });
  const project = await checkProjectAccess(id, req);
  if (!project) return res.status(404).json({ error: "not_found" });
  try {
    const attachments = await db
      .select({
        attachmentId: projectWorkflowsTable.id,
        attachedAt:   projectWorkflowsTable.attachedAt,
        sortOrder:    projectWorkflowsTable.sortOrder,
        workflowId:   calcWorkflowsTable.id,
        slug:         calcWorkflowsTable.slug,
        name:         calcWorkflowsTable.name,
        description:  calcWorkflowsTable.description,
        discipline:   calcWorkflowsTable.discipline,
      })
      .from(projectWorkflowsTable)
      .innerJoin(calcWorkflowsTable, eq(calcWorkflowsTable.id, projectWorkflowsTable.workflowId))
      .where(eq(projectWorkflowsTable.projectId, id))
      .orderBy(projectWorkflowsTable.sortOrder, projectWorkflowsTable.attachedAt);

    if (attachments.length === 0) return res.json([]);
    const wfIds = attachments.map((a) => a.workflowId);
    const steps = await db
      .select()
      .from(calcWorkflowStepsTable)
      .where(inArray(calcWorkflowStepsTable.workflowId, wfIds))
      .orderBy(calcWorkflowStepsTable.workflowId, calcWorkflowStepsTable.sortOrder);

    const byWf = new Map<number, typeof steps>();
    for (const s of steps) {
      const arr = byWf.get(s.workflowId) ?? [];
      arr.push(s);
      byWf.set(s.workflowId, arr);
    }
    res.json(attachments.map((a) => ({ ...a, steps: byWf.get(a.workflowId) ?? [] })));
  } catch {
    res.status(500).json({ error: "internal_error" });
  }
});

// Attach a kit to a project. Idempotent — re-POSTing the same workflowId is
// not an error; the existing attachment row is returned.
router.post("/projects/:id/workflows", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "bad_request" });
  const project = await checkProjectAccess(id, req);
  if (!project) return res.status(404).json({ error: "not_found" });

  const workflowId = Number(req.body?.workflowId);
  if (!Number.isFinite(workflowId)) return res.status(400).json({ error: "invalid_workflow_id" });

  // Verify the referenced workflow actually exists before INSERT — gives a
  // clean 404 rather than a generic FK violation.
  const [wf] = await db
    .select({ id: calcWorkflowsTable.id })
    .from(calcWorkflowsTable)
    .where(eq(calcWorkflowsTable.id, workflowId));
  if (!wf) return res.status(404).json({ error: "workflow_not_found" });

  const email = getUserEmail(req);
  try {
    const [row] = await db
      .insert(projectWorkflowsTable)
      .values({ projectId: id, workflowId, attachedBy: email ?? null })
      .onConflictDoNothing({ target: [projectWorkflowsTable.projectId, projectWorkflowsTable.workflowId] })
      .returning();
    if (row) return res.status(201).json(row);
    const [existing] = await db
      .select()
      .from(projectWorkflowsTable)
      .where(and(
        eq(projectWorkflowsTable.projectId, id),
        eq(projectWorkflowsTable.workflowId, workflowId),
      ));
    return res.json(existing);
  } catch {
    return res.status(500).json({ error: "internal_error" });
  }
});

// Detach a kit from a project. 204 even if it wasn't attached — idempotent.
router.delete("/projects/:id/workflows/:workflowId", async (req, res) => {
  const id = Number(req.params.id);
  const workflowId = Number(req.params.workflowId);
  if (!Number.isFinite(id) || !Number.isFinite(workflowId)) {
    return res.status(400).json({ error: "bad_request" });
  }
  const project = await checkProjectAccess(id, req);
  if (!project) return res.status(404).json({ error: "not_found" });
  await db
    .delete(projectWorkflowsTable)
    .where(and(
      eq(projectWorkflowsTable.projectId, id),
      eq(projectWorkflowsTable.workflowId, workflowId),
    ));
  res.status(204).end();
});

export default router;
