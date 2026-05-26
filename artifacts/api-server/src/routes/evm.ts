import { Router } from "express";
import { db } from "@workspace/db";
import { evmSnapshotsTable, changeLogTable, boqItemsTable, projectsTable, riskRegisterTable, marssimSurveysTable, approvalsTable } from "@workspace/db/schema";
import { eq, desc, asc, sql, and, ne } from "drizzle-orm";

const router = Router();

// ── DOE O 413.3B Critical Decision Gate Thresholds ───────────────────────────
// Default deviation thresholds for execution-phase projects (post-CD-2).
// Cost: greater-of-{absolute, %BAC} breach triggers re-baseline approval.
// Schedule: cumulative slip > 6 months on the cost/schedule baseline.
// These are conservative defaults aligned with DOE 413.3B Appendix C — the
// final values for any given project would be set in the Project Execution Plan.
const CD_GATE_COST_ABS = 5_000_000;   // $5 M absolute floor
const CD_GATE_COST_PCT = 5;            // 5 % of BAC
const CD_GATE_SCHEDULE_DAYS = 180;     // 6 months

async function computeProjectBac(projectId: number): Promise<number> {
  const items = await db.select({
    plannedQuantity: boqItemsTable.plannedQuantity,
    unitRate:        boqItemsTable.unitRate,
  }).from(boqItemsTable).where(eq(boqItemsTable.projectId, projectId));
  return items.reduce((s, b) => s + (b.plannedQuantity * (b.unitRate ?? 0)), 0);
}

interface CdGateStatus {
  bac: number;
  approvedCostDelta: number;
  approvedScheduleDelta: number;
  costThreshold: number;
  scheduleThreshold: number;
  costBreached: boolean;
  scheduleBreached: boolean;
  breached: boolean;
  pendingRebaselineApprovalId: number | null;
}

async function computeCdGateStatus(projectId: number): Promise<CdGateStatus> {
  const bac = await computeProjectBac(projectId);
  const approved = await db.select({
    costImpact:         changeLogTable.costImpact,
    scheduleImpactDays: changeLogTable.scheduleImpactDays,
  }).from(changeLogTable)
    .where(and(eq(changeLogTable.projectId, projectId), eq(changeLogTable.status, "approved")));
  const approvedCostDelta = approved.reduce((s, c) => s + (c.costImpact ?? 0), 0);
  const approvedScheduleDelta = approved.reduce((s, c) => s + (c.scheduleImpactDays ?? 0), 0);

  const costThreshold = bac > 0
    ? Math.min(CD_GATE_COST_ABS, bac * CD_GATE_COST_PCT / 100)
    : CD_GATE_COST_ABS;
  const scheduleThreshold = CD_GATE_SCHEDULE_DAYS;

  const costBreached = Math.abs(approvedCostDelta) > costThreshold;
  const scheduleBreached = Math.abs(approvedScheduleDelta) > scheduleThreshold;

  // Existing pending re-baseline approval, if any
  const [pending] = await db.select({ id: approvalsTable.id })
    .from(approvalsTable)
    .where(and(
      eq(approvalsTable.projectId, projectId),
      eq(approvalsTable.entityType, "re-baseline-required"),
      eq(approvalsTable.status, "pending"),
    ))
    .limit(1);

  return {
    bac,
    approvedCostDelta,
    approvedScheduleDelta,
    costThreshold,
    scheduleThreshold,
    costBreached,
    scheduleBreached,
    breached: costBreached || scheduleBreached,
    pendingRebaselineApprovalId: pending?.id ?? null,
  };
}

/**
 * Recompute CD-gate breach status for a project. If thresholds are breached and
 * no pending re-baseline approval exists, auto-create one. Also updates the
 * `cdGateBreached` flag on every approved change-log row so the UI can
 * highlight the offending PCOs.
 */
export async function reconcileCdGate(projectId: number, requestedBy: string | null) {
  const status = await computeCdGateStatus(projectId);

  // Mark all approved PCOs with the current breach state
  await db.update(changeLogTable)
    .set({ cdGateBreached: status.breached })
    .where(and(eq(changeLogTable.projectId, projectId), eq(changeLogTable.status, "approved")));

  if (status.breached && !status.pendingRebaselineApprovalId) {
    const [project] = await db.select({ name: projectsTable.name })
      .from(projectsTable).where(eq(projectsTable.id, projectId)).limit(1);

    const reasons: string[] = [];
    if (status.costBreached) {
      reasons.push(`Cumulative approved cost delta $${status.approvedCostDelta.toLocaleString()} exceeds DOE 413.3B threshold (lesser of $5M or 5% of BAC = $${Math.round(status.costThreshold).toLocaleString()}).`);
    }
    if (status.scheduleBreached) {
      reasons.push(`Cumulative approved schedule delta ${status.approvedScheduleDelta} days exceeds 6-month threshold.`);
    }

    const [approval] = await db.insert(approvalsTable).values({
      projectId,
      entityType: "re-baseline-required",
      entityId: projectId,
      title: `Re-Baseline Required — ${project?.name ?? "Project"}`,
      summary: `DOE O 413.3B deviation threshold exceeded. Performance Measurement Baseline must be re-baselined and re-approved.`,
      rationale: reasons.join(" "),
      riskIfNotApproved: "Continued execution against an obsolete baseline violates EVMS reporting requirements and may trigger DOE Acquisition Executive escalation per 413.3B §14(d).",
      status: "pending",
      requestedBy: requestedBy ?? "system",
    }).returning();

    return { ...status, pendingRebaselineApprovalId: approval.id };
  }

  return status;
}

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
      designBasisImpact, licensingImpact, safetyClassification,
    } = req.body;
    if (!changeRef || !title || !dateSubmitted) {
      return res.status(400).json({ error: "changeRef, title, dateSubmitted required" });
    }
    // If the change touches the design basis (direct/indirect), 50.59 screening
    // is required. Otherwise the screening is not required by default.
    const dbi = designBasisImpact ?? "unknown";
    const screeningStatus =
      dbi === "direct" || dbi === "indirect" ? "required" : "not-required";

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
      designBasisImpact: dbi,
      licensingImpact: licensingImpact ?? "unknown",
      safetyClassification: safetyClassification ?? "unknown",
      screeningStatus,
    }).returning();

    if ((status ?? "pending") === "approved") {
      await reconcileCdGate(projectId, requestedBy ?? null);
    }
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
      designBasisImpact, licensingImpact, safetyClassification,
    } = req.body;

    // If designBasisImpact is being changed, recalculate screeningStatus
    // unless the screening has already been completed.
    let derivedScreeningStatus: string | undefined = undefined;
    if (designBasisImpact !== undefined) {
      const [cur] = await db.select({ screeningStatus: changeLogTable.screeningStatus })
        .from(changeLogTable).where(eq(changeLogTable.id, id)).limit(1);
      const completed = ["screened-out", "proceed-under-50.59", "requires-license-amendment"];
      if (!cur || !completed.includes(cur.screeningStatus)) {
        derivedScreeningStatus =
          designBasisImpact === "direct" || designBasisImpact === "indirect" ? "required" : "not-required";
      }
    }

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
        ...(designBasisImpact !== undefined && { designBasisImpact }),
        ...(licensingImpact !== undefined && { licensingImpact }),
        ...(safetyClassification !== undefined && { safetyClassification }),
        ...(derivedScreeningStatus !== undefined && { screeningStatus: derivedScreeningStatus }),
      })
      .where(eq(changeLogTable.id, id))
      .returning();

    // Re-reconcile CD-gate whenever cost/schedule or status changes
    if (status !== undefined || costImpact !== undefined || scheduleImpactDays !== undefined) {
      await reconcileCdGate(projectId, requestedBy ?? null);
    }
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[ChangeLog PATCH]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── 10 CFR 50.59 Screening / Evaluation ──────────────────────────────────────
router.post("/projects/:projectId/change-log/:id/screening", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const projectId = Number(req.params.projectId);
    const { answers, status } = req.body as {
      answers: Record<string, any>;
      status: string;
    };

    const [existing] = await db.select({ id: changeLogTable.id, projectId: changeLogTable.projectId })
      .from(changeLogTable).where(eq(changeLogTable.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: "not_found" });
    if (existing.projectId !== projectId) return res.status(403).json({ error: "forbidden" });

    const VALID = new Set([
      "not-required","required","in-progress",
      "screened-out","proceed-under-50.59","requires-license-amendment",
    ]);
    if (!VALID.has(status)) {
      return res.status(400).json({ error: "invalid_status" });
    }

    const completed = ["screened-out","proceed-under-50.59","requires-license-amendment"].includes(status);

    const [row] = await db.update(changeLogTable)
      .set({
        screeningAnswers: answers ?? {},
        screeningStatus: status,
        ...(completed
          ? {
              screeningCompletedBy: answers?.completedBy ?? "anonymous",
              screeningCompletedAt: new Date(),
            }
          : {}),
      })
      .where(eq(changeLogTable.id, id))
      .returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[ChangeLog Screening POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── DOE 413.3B CD-Gate Threshold Status ──────────────────────────────────────
router.get("/projects/:projectId/change-log/cd-gate-status", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const status = await computeCdGateStatus(projectId);
    res.json(status);
  } catch (err: any) {
    console.error("[CDGate GET]", err?.message);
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
    await reconcileCdGate(projectId, null);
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
