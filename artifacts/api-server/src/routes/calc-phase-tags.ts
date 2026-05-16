/**
 * Calculator Phase Tag routes.
 *
 * Public/library endpoints (auth required, no project scope):
 *   GET    /api/calc-phase-tags                 — all tags, optionally ?phase=<type>
 *   POST   /api/calc-phase-tags                 — upsert a tag (admin-only)
 *   DELETE /api/calc-phase-tags                 — remove a tag (admin-only)
 *
 * Project-scoped:
 *   GET    /api/projects/:id/phase-context      — { activePhase, recommendedCalcs }
 *
 * "Active phase" derivation (server-side, single source of truth):
 *   1. Of all phases for the project ordered by sort_order, pick the first
 *      whose [planned_start, planned_end] range contains today AND whose
 *      completion_pct < 100.
 *   2. If none qualify, pick the first phase with completion_pct < 100.
 *   3. If every phase is 100% complete (or no phases exist), no active phase.
 *
 * recommendedCalcs returns up to 12 calcs tagged with the active phase's
 * phase_type, ordered by weight DESC then calc_path. Untagged calcs are
 * intentionally absent (HONESTY rule).
 */

import { Router, type Request } from "express";
import { db } from "@workspace/db";
import {
  calcPhaseTagsTable,
  projectPhasesTable,
  projectsTable,
} from "@workspace/db";
import { eq, and, desc, sql } from "drizzle-orm";
import { getUserEmail, isAdmin } from "../middleware/security.js";

const router = Router();

// Local mirror of projects.ts checkProjectAccess (same semantics — kept local
// to avoid mid-file import-order coupling with the projects route module).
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

// Defense-in-depth path validator — must match the one in projects.ts pin
// endpoints so any future cross-validation stays consistent.
const CALC_PATH_RE = /^\/[a-z0-9][a-z0-9\-/]{0,128}$/i;
// Phase types are user-extensible strings, but bound them so we cannot get
// arbitrary payloads as taxonomy values.
const PHASE_TYPE_RE = /^[a-z][a-z0-9_]{0,40}$/i;

// ── GET library ─────────────────────────────────────────────────────────────
router.get("/calc-phase-tags", async (req, res) => {
  try {
    const phase = req.query.phase ? String(req.query.phase) : null;
    if (phase && !PHASE_TYPE_RE.test(phase)) {
      return res.status(400).json({ error: "invalid_phase" });
    }
    const rows = phase
      ? await db
          .select()
          .from(calcPhaseTagsTable)
          .where(eq(calcPhaseTagsTable.phaseType, phase))
          .orderBy(desc(calcPhaseTagsTable.weight), calcPhaseTagsTable.calcPath)
      : await db
          .select()
          .from(calcPhaseTagsTable)
          .orderBy(calcPhaseTagsTable.calcPath, desc(calcPhaseTagsTable.weight));
    res.json(rows);
  } catch {
    res.status(500).json({ error: "internal_error" });
  }
});

// ── POST upsert (admin) ─────────────────────────────────────────────────────
// Body: { calcPath, phaseType, weight? }
router.post("/calc-phase-tags", async (req, res) => {
  const email = getUserEmail(req);
  if (!isAdmin(email)) return res.status(403).json({ error: "admin_required" });

  const calcPath = String(req.body?.calcPath ?? "").trim();
  const phaseType = String(req.body?.phaseType ?? "").trim();
  if (!CALC_PATH_RE.test(calcPath))   return res.status(400).json({ error: "invalid_calc_path" });
  if (!PHASE_TYPE_RE.test(phaseType)) return res.status(400).json({ error: "invalid_phase_type" });
  const weightRaw = req.body?.weight;
  let weight = 50;
  if (weightRaw !== undefined) {
    const n = Number(weightRaw);
    if (!Number.isFinite(n) || n < 0 || n > 100) {
      return res.status(400).json({ error: "invalid_weight" });
    }
    weight = Math.round(n);
  }

  try {
    // Upsert: insert; on (calc_path, phase_type) conflict, update weight.
    const [row] = await db
      .insert(calcPhaseTagsTable)
      .values({ calcPath, phaseType, weight, isSeed: false, createdBy: email })
      .onConflictDoUpdate({
        target: [calcPhaseTagsTable.calcPath, calcPhaseTagsTable.phaseType],
        set: { weight },
      })
      .returning();
    res.status(201).json(row);
  } catch {
    res.status(500).json({ error: "internal_error" });
  }
});

// ── DELETE (admin) ──────────────────────────────────────────────────────────
// Query: ?calcPath=...&phaseType=...
router.delete("/calc-phase-tags", async (req, res) => {
  const email = getUserEmail(req);
  if (!isAdmin(email)) return res.status(403).json({ error: "admin_required" });

  const calcPath = String(req.query.calcPath ?? "").trim();
  const phaseType = String(req.query.phaseType ?? "").trim();
  if (!CALC_PATH_RE.test(calcPath))   return res.status(400).json({ error: "invalid_calc_path" });
  if (!PHASE_TYPE_RE.test(phaseType)) return res.status(400).json({ error: "invalid_phase_type" });

  await db
    .delete(calcPhaseTagsTable)
    .where(and(
      eq(calcPhaseTagsTable.calcPath, calcPath),
      eq(calcPhaseTagsTable.phaseType, phaseType),
    ));
  res.status(204).end();
});

// ── GET phase context for a project ─────────────────────────────────────────
router.get("/projects/:id/phase-context", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "bad_request" });
  const project = await checkProjectAccess(id, req);
  if (!project) return res.status(404).json({ error: "not_found" });

  try {
    const phases = await db
      .select()
      .from(projectPhasesTable)
      .where(eq(projectPhasesTable.projectId, id))
      .orderBy(projectPhasesTable.sortOrder, projectPhasesTable.plannedStart);

    if (phases.length === 0) {
      return res.json({
        hasPhases: false,
        activePhase: null,
        recommendedCalcs: [],
      });
    }

    // Use a YYYY-MM-DD comparison so timezone skew doesn't bump us out of an
    // otherwise-active phase. planned_start / planned_end are stored as date
    // columns (no time component) which Drizzle returns as strings.
    const todayStr = new Date().toISOString().split("T")[0]!;
    const inRange = phases.find(
      (p) =>
        (p.completionPct ?? 0) < 100 &&
        p.plannedStart <= todayStr &&
        todayStr <= p.plannedEnd,
    );
    const nextIncomplete = phases.find((p) => (p.completionPct ?? 0) < 100);
    const activePhase = inRange ?? nextIncomplete ?? null;

    if (!activePhase) {
      return res.json({
        hasPhases: true,
        activePhase: null,
        allComplete: true,
        recommendedCalcs: [],
      });
    }

    // Top 12 calcs tagged with the active phase_type, weighted DESC.
    const tags = await db
      .select({
        calcPath: calcPhaseTagsTable.calcPath,
        weight: calcPhaseTagsTable.weight,
      })
      .from(calcPhaseTagsTable)
      .where(eq(calcPhaseTagsTable.phaseType, activePhase.phaseType))
      .orderBy(desc(calcPhaseTagsTable.weight), calcPhaseTagsTable.calcPath)
      .limit(12);

    res.json({
      hasPhases: true,
      activePhase: {
        id: activePhase.id,
        phaseName: activePhase.phaseName,
        phaseType: activePhase.phaseType,
        color: activePhase.color,
        plannedStart: activePhase.plannedStart,
        plannedEnd: activePhase.plannedEnd,
        completionPct: activePhase.completionPct,
        inDateRange: !!inRange,
      },
      recommendedCalcs: tags,
    });
  } catch (err) {
    console.error("[phase-context] error:", err);
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
