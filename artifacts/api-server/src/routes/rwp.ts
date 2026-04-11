/**
 * Radiation Work Permit (RWP) Routes
 *
 * NRC 10 CFR 20.1101 — ALARA work control.
 *
 * GET    /projects/:projectId/rwp              — list all permits
 * POST   /projects/:projectId/rwp              — create permit
 * PATCH  /rwp/:id                              — update / close permit
 * DELETE /rwp/:id                              — delete permit
 */

import { Router } from "express";
import { db } from "@workspace/db";
import { rwpPermitsTable } from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";

const router = Router();

// ─── GET /projects/:projectId/rwp ─────────────────────────────────────────────

router.get("/projects/:projectId/rwp", async (req, res) => {
  try {
    const permits = await db
      .select()
      .from(rwpPermitsTable)
      .where(eq(rwpPermitsTable.projectId, Number(req.params.projectId)))
      .orderBy(desc(rwpPermitsTable.createdAt));
    return res.json(permits);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to fetch RWP permits" });
  }
});

// ─── POST /projects/:projectId/rwp ────────────────────────────────────────────

router.post("/projects/:projectId/rwp", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const {
      permitNumber, workTitle, workLocation, surveyUnitRef,
      hazardType, radiologicalHazards, contaminationClass,
      ppe, dosimeterRequired, doseRateLimitMremHr, doseLimitMrem,
      issuedBy, approvedBy, workStartDate, workEndDate, workers,
    } = req.body;

    if (!permitNumber || !workTitle || !workLocation || !issuedBy) {
      return res.status(400).json({ error: "permitNumber, workTitle, workLocation, and issuedBy are required" });
    }

    const [permit] = await db.insert(rwpPermitsTable).values({
      projectId,
      permitNumber,
      workTitle,
      workLocation,
      surveyUnitRef: surveyUnitRef ?? null,
      hazardType: hazardType ?? "radiological",
      radiologicalHazards: radiologicalHazards ?? null,
      contaminationClass: contaminationClass ?? "Class 3",
      ppe: ppe ?? "",
      dosimeterRequired: dosimeterRequired !== false,
      doseRateLimitMremHr: doseRateLimitMremHr != null ? Number(doseRateLimitMremHr) : null,
      doseLimitMrem: doseLimitMrem != null ? Number(doseLimitMrem) : null,
      issuedBy,
      approvedBy: approvedBy ?? null,
      workStartDate: workStartDate ?? null,
      workEndDate: workEndDate ?? null,
      workers: workers ?? null,
      status: "open",
    }).returning();

    return res.status(201).json(permit);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to create RWP permit" });
  }
});

// ─── PATCH /rwp/:id ───────────────────────────────────────────────────────────

router.patch("/rwp/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const {
      status, closedBy, closureNotes, actualDoseMrem,
      workTitle, workLocation, ppe, workers,
      doseRateLimitMremHr, doseLimitMrem, approvedBy,
    } = req.body;

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (workTitle !== undefined) updates.workTitle = workTitle;
    if (workLocation !== undefined) updates.workLocation = workLocation;
    if (ppe !== undefined) updates.ppe = ppe;
    if (workers !== undefined) updates.workers = workers;
    if (approvedBy !== undefined) updates.approvedBy = approvedBy;
    if (doseRateLimitMremHr !== undefined) updates.doseRateLimitMremHr = Number(doseRateLimitMremHr);
    if (doseLimitMrem !== undefined) updates.doseLimitMrem = Number(doseLimitMrem);
    if (status !== undefined) {
      updates.status = status;
      if (status === "closed") {
        updates.closedBy = closedBy ?? null;
        updates.closedAt = new Date();
        updates.closureNotes = closureNotes ?? null;
        updates.actualDoseMrem = actualDoseMrem != null ? Number(actualDoseMrem) : null;
      }
    }

    const [updated] = await db
      .update(rwpPermitsTable)
      .set(updates as any)
      .where(eq(rwpPermitsTable.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: "Permit not found" });
    return res.json(updated);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to update RWP permit" });
  }
});

// ─── DELETE /rwp/:id ──────────────────────────────────────────────────────────

router.delete("/rwp/:id", async (req, res) => {
  try {
    const [deleted] = await db
      .delete(rwpPermitsTable)
      .where(eq(rwpPermitsTable.id, Number(req.params.id)))
      .returning();
    if (!deleted) return res.status(404).json({ error: "Permit not found" });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to delete RWP permit" });
  }
});

export default router;
