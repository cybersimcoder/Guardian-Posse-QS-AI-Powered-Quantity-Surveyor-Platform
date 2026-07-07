/**
 * ALARA / Worker Dose Tracking Routes
 *
 * POST /api/projects/:projectId/dose-records   — log a dose event
 * GET  /api/projects/:projectId/dose-records   — list all events (optionally ?workerId=)
 * GET  /api/projects/:projectId/dose-summary   — per-worker totals + ALARA status
 * DELETE /api/dose-records/:id                 — delete a record
 */

import { Router } from "express";
import { db } from "@workspace/db";
import { alaraDoseRecordsTable } from "@workspace/db/schema";
import { eq, and, sql, desc } from "drizzle-orm";

const router = Router();

// ─── POST /projects/:projectId/dose-records ────────────────────────────────

router.post("/projects/:projectId/dose-records", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const {
      surveyId, surveyUnitId,
      workerName, workerId, activityType,
      doseRate, doseUnit = "mrem/hr",
      timeInAreaMinutes,
      ppeFactor = 1.0,
      entryDatetime, exitDatetime,
      loggedBy, notes,
    } = req.body;

    if (!workerName || !activityType || doseRate == null || timeInAreaMinutes == null || !entryDatetime || !loggedBy) {
      return res.status(400).json({ error: "workerName, activityType, doseRate, timeInAreaMinutes, entryDatetime, and loggedBy are required" });
    }

    const calcDose = (Number(doseRate) * Number(timeInAreaMinutes)) / 60;
    const effectiveDose = calcDose * Number(ppeFactor);

    const [record] = await db.insert(alaraDoseRecordsTable).values({
      projectId,
      surveyId: surveyId ? Number(surveyId) : null,
      surveyUnitId: surveyUnitId ? Number(surveyUnitId) : null,
      workerName,
      workerId: workerId ?? null,
      activityType,
      doseRate: Number(doseRate),
      doseUnit,
      timeInAreaMinutes: Number(timeInAreaMinutes),
      calculatedDoseMrem: calcDose,
      ppeFactor: Number(ppeFactor),
      effectiveDoseMrem: effectiveDose,
      entryDatetime: new Date(entryDatetime),
      exitDatetime: exitDatetime ? new Date(exitDatetime) : null,
      loggedBy,
      notes: notes ?? null,
    }).returning();

    return res.status(201).json(formatRecord(record));
  } catch (err) {
    console.error("[alara] POST dose-records error:", err);
    return res.status(500).json({ error: "Failed to create dose record" });
  }
});

// ─── GET /projects/:projectId/dose-records ─────────────────────────────────

router.get("/projects/:projectId/dose-records", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const records = await db.select().from(alaraDoseRecordsTable)
      .where(eq(alaraDoseRecordsTable.projectId, projectId))
      .orderBy(desc(alaraDoseRecordsTable.entryDatetime));
    return res.json(records.map(formatRecord));
  } catch (err) {
    console.error("[alara] GET dose-records error:", err);
    return res.status(500).json({ error: "Failed to fetch dose records" });
  }
});

// ─── GET /projects/:projectId/dose-summary ────────────────────────────────

const ANNUAL_LIMIT_MREM = 5000;
const ALARA_WARNING_MREM = 500;   // per quarter — maps to ~2000/year (40% of limit)

router.get("/projects/:projectId/dose-summary", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);

    // Aggregate per worker
    const rawRows = await db
      .select({
        workerName: alaraDoseRecordsTable.workerName,
        workerId: alaraDoseRecordsTable.workerId,
        totalDose: sql<number>`sum(${alaraDoseRecordsTable.effectiveDoseMrem})`,
        recordCount: sql<number>`count(*)`,
        lastEntry: sql<string>`max(${alaraDoseRecordsTable.entryDatetime})`,
        activities: sql<string>`string_agg(distinct ${alaraDoseRecordsTable.activityType}, ', ')`,
        avgDoseRate: sql<number>`avg(${alaraDoseRecordsTable.doseRate})`,
        totalTimeMin: sql<number>`sum(${alaraDoseRecordsTable.timeInAreaMinutes})`,
      })
      .from(alaraDoseRecordsTable)
      .where(eq(alaraDoseRecordsTable.projectId, projectId))
      .groupBy(alaraDoseRecordsTable.workerName, alaraDoseRecordsTable.workerId);

    const workers = rawRows.map(r => {
      const total = Number(r.totalDose ?? 0);
      const pctOfLimit = (total / ANNUAL_LIMIT_MREM) * 100;
      const alaraStatus: "ok" | "warning" | "critical" =
        total >= ANNUAL_LIMIT_MREM * 0.75 ? "critical"
        : total >= ALARA_WARNING_MREM ? "warning"
        : "ok";
      return {
        workerName: r.workerName,
        workerId: r.workerId ?? null,
        totalEffectiveDoseMrem: Number(total.toFixed(2)),
        recordCount: Number(r.recordCount),
        lastEntry: r.lastEntry,
        activities: r.activities ?? "",
        avgDoseRateMremHr: Number((Number(r.avgDoseRate ?? 0)).toFixed(2)),
        totalTimeMinutes: Number((Number(r.totalTimeMin ?? 0)).toFixed(1)),
        pctOfAnnualLimit: Number(pctOfLimit.toFixed(1)),
        alaraStatus,
        annualLimitMrem: ANNUAL_LIMIT_MREM,
      };
    });

    // Project-level totals
    const projectTotalDose = workers.reduce((s, w) => s + w.totalEffectiveDoseMrem, 0);
    const collectiveDoseMrem = Number(projectTotalDose.toFixed(2));

    return res.json({
      workers: workers.sort((a, b) => b.totalEffectiveDoseMrem - a.totalEffectiveDoseMrem),
      projectId,
      collectiveDoseMrem,
      workerCount: workers.length,
      annualLimitMrem: ANNUAL_LIMIT_MREM,
      alaraWarningMrem: ALARA_WARNING_MREM,
    });
  } catch (err) {
    console.error("[alara] GET dose-summary error:", err);
    return res.status(500).json({ error: "Failed to fetch dose summary" });
  }
});

// ─── GET /projects/:projectId/dose-accumulation ───────────────────────────
// Real-time per-worker accumulation with VeriGate anchor chain link.
// Returns the same shape as /dose-summary plus per-worker AL-1/AL-2
// classification against the configurable investigation levels. Frontend
// polls this at 30-second intervals to drive the ALARA live dashboard.

const AL1_MREM = 100;   // investigation level A (NRC RG 8.29) — per quarter
const AL2_MREM = 250;   // investigation level B — per quarter

router.get("/projects/:projectId/dose-accumulation", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);

    const rawRows = await db
      .select({
        workerName:  alaraDoseRecordsTable.workerName,
        workerId:    alaraDoseRecordsTable.workerId,
        totalDose:   sql<number>`sum(${alaraDoseRecordsTable.effectiveDoseMrem})`,
        recordCount: sql<number>`count(*)`,
        lastEntry:   sql<string>`max(${alaraDoseRecordsTable.entryDatetime})`,
        activities:  sql<string>`string_agg(distinct ${alaraDoseRecordsTable.activityType}, ', ')`,
        avgDoseRate: sql<number>`avg(${alaraDoseRecordsTable.doseRate})`,
        totalTimeMin: sql<number>`sum(${alaraDoseRecordsTable.timeInAreaMinutes})`,
      })
      .from(alaraDoseRecordsTable)
      .where(eq(alaraDoseRecordsTable.projectId, projectId))
      .groupBy(alaraDoseRecordsTable.workerName, alaraDoseRecordsTable.workerId);

    const workers = rawRows.map(r => {
      const dose     = Number(r.totalDose ?? 0);
      const al1Pct   = Number(((dose / AL1_MREM) * 100).toFixed(1));
      const al2Pct   = Number(((dose / AL2_MREM) * 100).toFixed(1));
      const limitPct = Number(((dose / ANNUAL_LIMIT_MREM) * 100).toFixed(1));
      const alaraStatus: "ok" | "al1" | "al2" | "limit" =
        dose >= ANNUAL_LIMIT_MREM ? "limit"
        : dose >= AL2_MREM        ? "al2"
        : dose >= AL1_MREM        ? "al1"
        : "ok";
      return {
        workerName:             r.workerName,
        workerId:               r.workerId ?? null,
        totalEffectiveDoseMrem: Number(dose.toFixed(2)),
        recordCount:            Number(r.recordCount),
        lastEntry:              r.lastEntry ?? null,
        activities:             r.activities ?? "",
        avgDoseRateMremHr:      Number((Number(r.avgDoseRate ?? 0)).toFixed(2)),
        totalTimeMinutes:       Number((Number(r.totalTimeMin ?? 0)).toFixed(1)),
        al1Pct,
        al2Pct,
        limitPct,
        alaraStatus,
        thresholds: { al1Mrem: AL1_MREM, al2Mrem: AL2_MREM, annualLimitMrem: ANNUAL_LIMIT_MREM },
      };
    });

    const collectiveDoseMrem = Number(
      workers.reduce((s, w) => s + w.totalEffectiveDoseMrem, 0).toFixed(2),
    );

    return res.json({
      workers: workers.sort((a, b) => b.totalEffectiveDoseMrem - a.totalEffectiveDoseMrem),
      projectId,
      collectiveDoseMrem,
      workerCount: workers.length,
      annualLimitMrem: ANNUAL_LIMIT_MREM,
      al1Mrem: AL1_MREM,
      al2Mrem: AL2_MREM,
      regulation: "10 CFR 20.1201 · NRC RG 8.29 ALARA programme",
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[alara] GET dose-accumulation error:", err);
    return res.status(500).json({ error: "Failed to fetch dose accumulation" });
  }
});

// ─── DELETE /dose-records/:id ──────────────────────────────────────────────

router.delete("/dose-records/:id", async (req, res) => {
  try {
    const [deleted] = await db.delete(alaraDoseRecordsTable)
      .where(eq(alaraDoseRecordsTable.id, Number(req.params.id)))
      .returning();
    if (!deleted) return res.status(404).json({ error: "Record not found" });
    return res.json({ deleted: true, id: Number(req.params.id) });
  } catch (err) {
    console.error("[alara] DELETE dose-record error:", err);
    return res.status(500).json({ error: "Failed to delete record" });
  }
});

// ─── Formatter ──────────────────────────────────────────────────────────────

function formatRecord(r: typeof alaraDoseRecordsTable.$inferSelect) {
  return {
    id: r.id,
    projectId: r.projectId,
    surveyId: r.surveyId,
    surveyUnitId: r.surveyUnitId,
    workerName: r.workerName,
    workerId: r.workerId,
    activityType: r.activityType,
    doseRate: r.doseRate,
    doseUnit: r.doseUnit,
    timeInAreaMinutes: r.timeInAreaMinutes,
    calculatedDoseMrem: r.calculatedDoseMrem,
    ppeFactor: r.ppeFactor,
    effectiveDoseMrem: r.effectiveDoseMrem,
    entryDatetime: r.entryDatetime,
    exitDatetime: r.exitDatetime,
    loggedBy: r.loggedBy,
    notes: r.notes,
    createdAt: r.createdAt,
  };
}

export default router;
