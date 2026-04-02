import { Router } from "express";
import { db } from "@workspace/db";
import { evmSnapshotsTable, changeLogTable, boqItemsTable, projectsTable, riskRegisterTable, marssimSurveysTable } from "@workspace/db/schema";
import { eq, desc, asc, sql, and } from "drizzle-orm";

const router = Router();

// ── EVM Snapshots ────────────────────────────────────────────────────────────

router.get("/projects/:projectId/evm-snapshots", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rows = await db.select().from(evmSnapshotsTable)
      .where(eq(evmSnapshotsTable.projectId, projectId))
      .orderBy(asc(evmSnapshotsTable.periodDate));
    res.json(rows);
  } catch (err: any) {
    console.error("[EvmSnapshots GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/evm-snapshots", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const { periodLabel, periodDate, plannedPct, earnedPct, actualCost, notes } = req.body;
    if (!periodLabel || !periodDate || plannedPct == null || earnedPct == null || actualCost == null) {
      return res.status(400).json({ error: "periodLabel, periodDate, plannedPct, earnedPct, actualCost required" });
    }
    const [row] = await db.insert(evmSnapshotsTable).values({
      projectId,
      periodLabel,
      periodDate,
      plannedPct: Number(plannedPct),
      earnedPct: Number(earnedPct),
      actualCost: Number(actualCost),
      notes: notes ?? "",
    }).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[EvmSnapshots POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/projects/:projectId/evm-snapshots/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const projectId = Number(req.params.projectId);
    const [existing] = await db.select({ id: evmSnapshotsTable.id, projectId: evmSnapshotsTable.projectId })
      .from(evmSnapshotsTable).where(eq(evmSnapshotsTable.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: "not_found" });
    if (existing.projectId !== projectId) return res.status(403).json({ error: "forbidden" });
    await db.delete(evmSnapshotsTable).where(eq(evmSnapshotsTable.id, id));
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[EvmSnapshots DELETE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Change Control Log ───────────────────────────────────────────────────────

router.get("/projects/:projectId/change-log", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rows = await db.select().from(changeLogTable)
      .where(eq(changeLogTable.projectId, projectId))
      .orderBy(desc(changeLogTable.dateSubmitted), desc(changeLogTable.createdAt));
    res.json(rows);
  } catch (err: any) {
    console.error("[ChangeLog GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/change-log", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const {
      changeRef, title, description, requestedBy, status,
      costImpact, scheduleImpactDays, dateSubmitted, dateDecided, notes,
    } = req.body;
    if (!changeRef || !title || !dateSubmitted) {
      return res.status(400).json({ error: "changeRef, title, dateSubmitted required" });
    }
    const [row] = await db.insert(changeLogTable).values({
      projectId, changeRef, title,
      description: description ?? "",
      requestedBy: requestedBy ?? "",
      status: status ?? "pending",
      costImpact: costImpact != null ? Number(costImpact) : null,
      scheduleImpactDays: scheduleImpactDays != null ? Number(scheduleImpactDays) : null,
      dateSubmitted,
      dateDecided: dateDecided || null,
      notes: notes ?? "",
    }).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[ChangeLog POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.patch("/projects/:projectId/change-log/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const projectId = Number(req.params.projectId);
    const [existing] = await db.select({ id: changeLogTable.id, projectId: changeLogTable.projectId })
      .from(changeLogTable).where(eq(changeLogTable.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: "not_found" });
    if (existing.projectId !== projectId) return res.status(403).json({ error: "forbidden" });
    const {
      changeRef, title, description, requestedBy, status,
      costImpact, scheduleImpactDays, dateSubmitted, dateDecided, notes,
    } = req.body;
    const [row] = await db.update(changeLogTable)
      .set({
        ...(changeRef !== undefined && { changeRef }),
        ...(title !== undefined && { title }),
        ...(description !== undefined && { description }),
        ...(requestedBy !== undefined && { requestedBy }),
        ...(status !== undefined && { status }),
        ...(costImpact !== undefined && { costImpact: costImpact != null ? Number(costImpact) : null }),
        ...(scheduleImpactDays !== undefined && { scheduleImpactDays: scheduleImpactDays != null ? Number(scheduleImpactDays) : null }),
        ...(dateSubmitted !== undefined && { dateSubmitted }),
        ...(dateDecided !== undefined && { dateDecided: dateDecided || null }),
        ...(notes !== undefined && { notes }),
      })
      .where(eq(changeLogTable.id, id))
      .returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[ChangeLog PATCH]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/projects/:projectId/change-log/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const projectId = Number(req.params.projectId);
    const [existing] = await db.select({ id: changeLogTable.id, projectId: changeLogTable.projectId })
      .from(changeLogTable).where(eq(changeLogTable.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: "not_found" });
    if (existing.projectId !== projectId) return res.status(403).json({ error: "forbidden" });
    await db.delete(changeLogTable).where(eq(changeLogTable.id, id));
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[ChangeLog DELETE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Program Portfolio Summary ─────────────────────────────────────────────────
// Returns EVM health summary for all active projects (for Program Dashboard).
router.get("/program/evm-summary", async (req, res) => {
  try {
    const projects = await db.select().from(projectsTable).orderBy(asc(projectsTable.name));

    const summaries = await Promise.all(projects.map(async (p) => {
      const boqItems = await db.select().from(boqItemsTable)
        .where(eq(boqItemsTable.projectId, p.id));

      const bac = boqItems.reduce((s, b) =>
        s + (b.plannedQuantity * (b.unitRate ?? 0)), 0);
      const ev = boqItems.reduce((s, b) =>
        s + ((b.completionPct / 100) * b.plannedQuantity * (b.unitRate ?? 0)), 0);

      const [latestSnap] = await db.select().from(evmSnapshotsTable)
        .where(eq(evmSnapshotsTable.projectId, p.id))
        .orderBy(desc(evmSnapshotsTable.periodDate))
        .limit(1);

      const pv = latestSnap ? (latestSnap.plannedPct / 100) * bac : null;
      const ac = latestSnap?.actualCost ?? null;
      const spi = pv && pv > 0 ? ev / pv : null;
      const cpi = ac && ac > 0 ? ev / ac : null;
      const eac = cpi && cpi > 0 ? bac / cpi : null;
      const vac = eac != null ? bac - eac : null;

      const changesPending = await db.select({ cnt: sql<number>`count(*)::int` })
        .from(changeLogTable)
        .where(eq(changeLogTable.projectId, p.id));
      const pendingChanges = changesPending[0]?.cnt ?? 0;

      // MARSSIM FSS survey progress — aggregate across all surveys for this project
      const marssimSurveys = await db.select({
        totalUnits:   sql<number>`coalesce(sum(total_survey_units),0)::int`,
        passingUnits: sql<number>`coalesce(sum(passing_units),0)::int`,
        failingUnits: sql<number>`coalesce(sum(failing_units),0)::int`,
        surveyCount:  sql<number>`count(*)::int`,
      }).from(marssimSurveysTable).where(eq(marssimSurveysTable.projectId, p.id));
      const marssim = marssimSurveys[0] ?? { totalUnits: 0, passingUnits: 0, failingUnits: 0, surveyCount: 0 };

      // Open risk count
      const openRisksQ = await db.select({ cnt: sql<number>`count(*)::int` })
        .from(riskRegisterTable)
        .where(and(eq(riskRegisterTable.projectId, p.id), eq(riskRegisterTable.status, "open")));
      const openRisks = openRisksQ[0]?.cnt ?? 0;

      return {
        projectId: p.id,
        projectName: p.name,
        status: p.status,
        overallCompletion: p.overallCompletion,
        bac: bac || null,
        ev: ev || null,
        pv,
        ac,
        spi,
        cpi,
        eac,
        vac,
        latestPeriod: latestSnap?.periodLabel ?? null,
        latestDate: latestSnap?.periodDate ?? null,
        pendingChanges,
        fssTotal:    marssim.totalUnits,
        fssPassing:  marssim.passingUnits,
        fssFailing:  marssim.failingUnits,
        fssSurveys:  marssim.surveyCount,
        openRisks,
      };
    }));

    res.json(summaries);
  } catch (err: any) {
    console.error("[Program EVM Summary]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
