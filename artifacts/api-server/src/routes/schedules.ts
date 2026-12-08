/**
 * Schedule Intelligence routes — Tiers 1-3.
 *
 *   GET    /schedules                 — list all saved snapshots for the user
 *   GET    /schedules/:id             — full snapshot (header + activities)
 *   GET    /schedules/:id/activities/:taskCode  — single activity drilldown
 *   PATCH  /schedules/:id             — { label?, isBaseline? } rename / mark
 *   DELETE /schedules/:id             — drop snapshot (cascades to activities)
 *
 *   POST   /schedules/diff            — { fromId, toId } → structured changeset
 *   POST   /schedules/:id/ask         — { question, compareWithId? } NL Q&A
 *
 * Snapshots are persisted by documents.ts /documents/parse-xer via
 * persistScheduleSnapshot(). Diff matches activities by task_code across
 * snapshots; the AI Q&A endpoint sends a deterministic, structured context
 * block (project + summary + diff stats + cited activities) to chat() so
 * answers reference specific task codes instead of hallucinating.
 */
import { Router } from "express";
import { eq, and, desc, inArray, isNull } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  scheduleSnapshotsTable,
  scheduleActivitiesTable,
  projectsTable,
  type ScheduleActivity,
} from "@workspace/db/schema";
import { getUserEmail, isAdmin } from "../middleware/security.js";
import { chat } from "../lib/aiClient.js";
import { detectTopics, buildKnowledgeContext } from "../lib/nuclear-dd-knowledge.js";

const router: any = Router();

// ── Helpers ──────────────────────────────────────────────────────────────────
function userScope(req: any) {
  const email = getUserEmail(req);
  return { email, admin: isAdmin(email) };
}

/**
 * Object-level authorization guard. Loads the snapshot, returns it if the
 * caller is the uploader (or an admin), otherwise sends 404 (we deliberately
 * do NOT distinguish "not found" from "forbidden" — both mean "you can't see
 * this snapshot"). Returns null when the response has already been sent.
 */
async function authorizeSnapshot(req: any, res: any, snapshotId: string) {
  const { email, admin } = userScope(req);
  const [snap] = await db.select().from(scheduleSnapshotsTable)
    .where(eq(scheduleSnapshotsTable.id, snapshotId)).limit(1);
  if (!snap) { res.status(404).json({ error: "not_found" }); return null; }
  if (!admin && snap.uploadedBy && email && snap.uploadedBy !== email) {
    res.status(404).json({ error: "not_found" });
    return null;
  }
  return snap;
}

function dateDiffDays(a?: string | null, b?: string | null): number | null {
  if (!a || !b) return null;
  const da = new Date(a); const db_ = new Date(b);
  if (isNaN(da.getTime()) || isNaN(db_.getTime())) return null;
  return Math.round((db_.getTime() - da.getTime()) / 86_400_000);
}

// ── LIST ────────────────────────────────────────────────────────────────────
router.get("/schedules", async (req: any, res: any) => {
  try {
    const { email, admin } = userScope(req);

    // Optional ?projectId= filter — used by the in-project Schedule
    // Intelligence card to scope the saved list to one project. When missing,
    // returns all visible snapshots (legacy /schedule-snapshot behavior).
    const rawPid = req.query.projectId as string | undefined;
    const projectId = rawPid && /^\d+$/.test(rawPid) ? parseInt(rawPid, 10) : null;

    const conds: any[] = [];
    if (email && !admin) conds.push(eq(scheduleSnapshotsTable.uploadedBy, email));
    if (projectId != null) conds.push(eq(scheduleSnapshotsTable.projectId, projectId));

    const base = db.select({
      id:             scheduleSnapshotsTable.id,
      label:          scheduleSnapshotsTable.label,
      filename:       scheduleSnapshotsTable.filename,
      projectId:      scheduleSnapshotsTable.projectId,
      projectName:    scheduleSnapshotsTable.projectName,
      planStart:      scheduleSnapshotsTable.planStart,
      planEnd:        scheduleSnapshotsTable.planEnd,
      isBaseline:     scheduleSnapshotsTable.isBaseline,
      uploadedBy:     scheduleSnapshotsTable.uploadedBy,
      uploadedAt:     scheduleSnapshotsTable.uploadedAt,
      activityCount:  scheduleSnapshotsTable.activityCount,
      summary:        scheduleSnapshotsTable.summary,
    }).from(scheduleSnapshotsTable);

    const rows = conds.length > 0
      ? await base.where(and(...conds)).orderBy(desc(scheduleSnapshotsTable.uploadedAt)).limit(200)
      : await base.orderBy(desc(scheduleSnapshotsTable.uploadedAt)).limit(200);
    res.json({ count: rows.length, snapshots: rows });
  } catch (err: any) {
    console.error("[Schedules] list failed:", err);
    res.status(500).json({ error: "list_failed", message: err?.message });
  }
});

// ── GET ONE (header + activities, capped for transport) ──────────────────────
router.get("/schedules/:id", async (req: any, res: any) => {
  try {
    const { id } = req.params;
    const snap = await authorizeSnapshot(req, res, id);
    if (!snap) return;
    const acts = await db.select().from(scheduleActivitiesTable)
      .where(eq(scheduleActivitiesTable.snapshotId, id))
      .limit(5000);
    res.json({ snapshot: snap, activities: acts });
  } catch (err: any) {
    console.error("[Schedules] get failed:", err);
    res.status(500).json({ error: "get_failed", message: err?.message });
  }
});

// ── ACTIVITY DRILLDOWN ───────────────────────────────────────────────────────
router.get("/schedules/:id/activities/:taskCode", async (req: any, res: any) => {
  try {
    const { id, taskCode } = req.params;
    if (!(await authorizeSnapshot(req, res, id))) return;
    const [act] = await db.select().from(scheduleActivitiesTable)
      .where(and(
        eq(scheduleActivitiesTable.snapshotId, id),
        eq(scheduleActivitiesTable.taskCode, taskCode),
      ))
      .limit(1);
    if (!act) return res.status(404).json({ error: "not_found" });
    // Compute schedule variance vs baseline on the fly so the UI doesn't have to.
    const startVar = dateDiffDays(act.baselineStartDate, act.startDate);
    const endVar   = dateDiffDays(act.baselineEndDate,   act.endDate);
    res.json({
      activity: act,
      variance: { startShiftDays: startVar, endShiftDays: endVar },
    });
  } catch (err: any) {
    console.error("[Schedules] drilldown failed:", err);
    res.status(500).json({ error: "drilldown_failed", message: err?.message });
  }
});

// ── PATCH ───────────────────────────────────────────────────────────────────
router.patch("/schedules/:id", async (req: any, res: any) => {
  try {
    const { id } = req.params;
    if (!(await authorizeSnapshot(req, res, id))) return;
    const { label, isBaseline } = req.body ?? {};
    const patch: Record<string, any> = {};
    if (typeof label === "string")        patch.label      = label.slice(0, 200);
    if (typeof isBaseline === "boolean")  patch.isBaseline = isBaseline;
    if (Object.keys(patch).length === 0)  return res.status(400).json({ error: "no_fields" });
    await db.update(scheduleSnapshotsTable).set(patch).where(eq(scheduleSnapshotsTable.id, id));
    res.json({ success: true });
  } catch (err: any) {
    console.error("[Schedules] patch failed:", err);
    res.status(500).json({ error: "patch_failed", message: err?.message });
  }
});

// ── DELETE ──────────────────────────────────────────────────────────────────
router.delete("/schedules/:id", async (req: any, res: any) => {
  try {
    if (!(await authorizeSnapshot(req, res, req.params.id))) return;
    await db.delete(scheduleSnapshotsTable).where(eq(scheduleSnapshotsTable.id, req.params.id));
    res.json({ success: true });
  } catch (err: any) {
    console.error("[Schedules] delete failed:", err);
    res.status(500).json({ error: "delete_failed", message: err?.message });
  }
});

// ── DIFF ────────────────────────────────────────────────────────────────────
// Match by task_code. Emit a structured changeset PMs can sort, filter, and
// export. This is the federal-PM workflow that today is done by hand in Excel.
interface ChangedActivity {
  taskCode:           string;
  taskName:           string;
  wbsPath?:           string | null;
  startShiftDays?:    number | null;
  endShiftDays?:      number | null;
  durationDeltaDays?: number;
  pctDelta?:          number;
  statusFrom?:        string | null;
  statusTo?:          string | null;
  floatDeltaHours?:   number | null;
  becameCritical?:    boolean;
  leftCriticalPath?:  boolean;
}

function diffActivities(from: ScheduleActivity[], to: ScheduleActivity[]) {
  const fromMap = new Map(from.map(a => [a.taskCode, a]));
  const toMap   = new Map(to.map(a => [a.taskCode, a]));

  const added:   ScheduleActivity[] = [];
  const removed: ScheduleActivity[] = [];
  const changed: ChangedActivity[]  = [];

  for (const a of to) if (!fromMap.has(a.taskCode)) added.push(a);
  for (const a of from) if (!toMap.has(a.taskCode)) removed.push(a);

  for (const a of to) {
    const prev = fromMap.get(a.taskCode);
    if (!prev) continue;
    const startShift = dateDiffDays(prev.startDate, a.startDate);
    const endShift   = dateDiffDays(prev.endDate,   a.endDate);
    const durDelta   = Math.round((a.durationDays - prev.durationDays) * 10) / 10;
    const pctDelta   = Math.round((a.pctComplete  - prev.pctComplete) * 10) / 10;
    const statusChanged = a.status !== prev.status;
    const floatDelta = (a.totalFloatHours != null && prev.totalFloatHours != null)
      ? Math.round((a.totalFloatHours - prev.totalFloatHours) * 10) / 10
      : null;
    const becameCritical    = !prev.isCritical && a.isCritical;
    const leftCriticalPath  =  prev.isCritical && !a.isCritical;

    const meaningful =
      (startShift  != null && startShift  !== 0) ||
      (endShift    != null && endShift    !== 0) ||
      durDelta     !== 0 ||
      pctDelta     !== 0 ||
      statusChanged ||
      (floatDelta != null && Math.abs(floatDelta) >= 8) || // ≥1 working day swing
      becameCritical ||
      leftCriticalPath;

    if (!meaningful) continue;

    changed.push({
      taskCode:          a.taskCode,
      taskName:          a.taskName,
      wbsPath:           a.wbsPath,
      startShiftDays:    startShift,
      endShiftDays:      endShift,
      durationDeltaDays: durDelta,
      pctDelta,
      statusFrom:        statusChanged ? prev.status : undefined,
      statusTo:          statusChanged ? a.status    : undefined,
      floatDeltaHours:   floatDelta,
      becameCritical:    becameCritical || undefined,
      leftCriticalPath:  leftCriticalPath || undefined,
    });
  }

  // Worst slippages by end-date shift (positive = later than baseline).
  const slippages = changed
    .filter(c => (c.endShiftDays ?? 0) > 0)
    .sort((a, b) => (b.endShiftDays ?? 0) - (a.endShiftDays ?? 0))
    .slice(0, 10);

  return {
    summary: {
      addedCount:           added.length,
      removedCount:         removed.length,
      changedCount:         changed.length,
      slippedCount:         changed.filter(c => (c.endShiftDays ?? 0) > 0).length,
      pulledInCount:        changed.filter(c => (c.endShiftDays ?? 0) < 0).length,
      becameCriticalCount:  changed.filter(c => c.becameCritical).length,
      leftCriticalCount:    changed.filter(c => c.leftCriticalPath).length,
    },
    topSlippages: slippages,
    added:   added.slice(0, 200),
    removed: removed.slice(0, 200),
    changed: changed.slice(0, 1000),
  };
}

router.post("/schedules/diff", async (req: any, res: any) => {
  try {
    const { fromId, toId } = req.body ?? {};
    if (!fromId || !toId) return res.status(400).json({ error: "missing_ids" });
    if (fromId === toId)  return res.status(400).json({ error: "same_snapshot" });

    // Authorize BOTH ids — otherwise users could diff against snapshots they
    // don't own and read their activity codes/dates via the response.
    const fromSnap = await authorizeSnapshot(req, res, fromId);
    if (!fromSnap) return;
    const toSnap   = await authorizeSnapshot(req, res, toId);
    if (!toSnap)   return;

    const [fromActs, toActs] = await Promise.all([
      db.select().from(scheduleActivitiesTable).where(eq(scheduleActivitiesTable.snapshotId, fromId)).limit(20_000),
      db.select().from(scheduleActivitiesTable).where(eq(scheduleActivitiesTable.snapshotId, toId)).limit(20_000),
    ]);

    const diff = diffActivities(fromActs, toActs);
    res.json({
      from: { id: fromSnap.id, label: fromSnap.label, filename: fromSnap.filename, uploadedAt: fromSnap.uploadedAt, activityCount: fromSnap.activityCount },
      to:   { id: toSnap.id,   label: toSnap.label,   filename: toSnap.filename,   uploadedAt: toSnap.uploadedAt,   activityCount: toSnap.activityCount },
      ...diff,
    });
  } catch (err: any) {
    console.error("[Schedules] diff failed:", err);
    res.status(500).json({ error: "diff_failed", message: err?.message });
  }
});

// ── ASK (natural-language Q&A) ───────────────────────────────────────────────
// Build a deterministic, compact context block so answers cite real task codes
// instead of hallucinating. When compareWithId is supplied, the diff summary
// + top slippages are inlined — the model can answer "what changed?" directly.
router.post("/schedules/:id/ask", async (req: any, res: any) => {
  try {
    const { id } = req.params;
    const { question, compareWithId } = req.body ?? {};
    if (!question || typeof question !== "string") {
      return res.status(400).json({ error: "missing_question" });
    }

    const snap = await authorizeSnapshot(req, res, id);
    if (!snap) return;

    const acts = await db.select().from(scheduleActivitiesTable)
      .where(eq(scheduleActivitiesTable.snapshotId, id))
      .limit(20_000);

    // Pull most-relevant activities: critical, late, near-term milestones, plus
    // any whose code/name matches a keyword from the question.
    const q = question.toLowerCase();
    const kw = q.split(/[^a-z0-9]+/).filter(t => t.length >= 3);
    const matchesKeyword = (a: ScheduleActivity) => {
      const blob = `${a.taskCode} ${a.taskName} ${a.wbsPath ?? ""}`.toLowerCase();
      return kw.some(k => blob.includes(k));
    };
    const today = Date.now();
    const isLate = (a: ScheduleActivity) => {
      if (a.status === "TK_Complete" || !a.endDate) return false;
      const e = new Date(a.endDate).getTime();
      return !isNaN(e) && e < today;
    };

    const critical = acts.filter(a => a.isCritical).slice(0, 40);
    const late     = acts.filter(isLate).slice(0, 30);
    const matched  = kw.length ? acts.filter(matchesKeyword).slice(0, 40) : [];
    const milestones = acts.filter(a => (a.taskType ?? "").includes("Mile")).slice(0, 20);

    const seen = new Set<string>();
    const relevant: ScheduleActivity[] = [];
    for (const list of [matched, critical, late, milestones]) {
      for (const a of list) {
        if (seen.has(a.taskCode)) continue;
        seen.add(a.taskCode);
        relevant.push(a);
        if (relevant.length >= 80) break;
      }
      if (relevant.length >= 80) break;
    }

    function fmt(a: ScheduleActivity) {
      const float = a.totalFloatHours != null ? `${Math.round(a.totalFloatHours / 8)}d` : "?";
      const sv = dateDiffDays(a.baselineStartDate, a.startDate);
      const ev = dateDiffDays(a.baselineEndDate,   a.endDate);
      return `- [${a.taskCode}] ${a.taskName} | ${a.status ?? "?"} ${a.pctComplete}% | ${a.startDate ?? "?"}→${a.endDate ?? "?"} | float ${float}${a.isCritical ? " CRITICAL" : ""}${ev != null && ev !== 0 ? ` | end shift ${ev > 0 ? "+" : ""}${ev}d vs baseline` : ""}`;
    }

    let diffBlock = "";
    if (compareWithId && compareWithId !== id) {
      // Enforce ownership on the compare target too; silently skip if not
      // permitted rather than leaking via 403.
      const { email, admin } = userScope(req);
      const [otherSnap] = await db.select().from(scheduleSnapshotsTable).where(eq(scheduleSnapshotsTable.id, compareWithId)).limit(1);
      const canCompare = !!otherSnap && (admin || !otherSnap.uploadedBy || !email || otherSnap.uploadedBy === email);
      if (otherSnap && canCompare) {
        const otherActs = await db.select().from(scheduleActivitiesTable)
          .where(eq(scheduleActivitiesTable.snapshotId, compareWithId))
          .limit(20_000);
        const diff = diffActivities(otherActs, acts);
        const top = diff.topSlippages.slice(0, 10).map(s => `  [${s.taskCode}] ${s.taskName} → end +${s.endShiftDays}d`).join("\n");
        diffBlock = `\n\nCOMPARISON vs "${otherSnap.label || otherSnap.filename}" (uploaded ${otherSnap.uploadedAt}):
  Added activities:       ${diff.summary.addedCount}
  Removed activities:     ${diff.summary.removedCount}
  Changed activities:     ${diff.summary.changedCount}
  Slipped (later end):    ${diff.summary.slippedCount}
  Pulled in (earlier):    ${diff.summary.pulledInCount}
  Became critical:        ${diff.summary.becameCriticalCount}
  Off critical path:      ${diff.summary.leftCriticalCount}

  Top slippages:
${top || "  (none)"}`;
      }
    }

    const sys = `You are a senior nuclear decommissioning & decontamination (D&D) project controls analyst with expertise in Primavera P6 scheduling and NRC regulatory compliance. Answer the user's question using ONLY the structured context below. Cite specific activity codes in square brackets like [A1010]. If the data does not contain the answer, say so plainly — do not fabricate task codes or dates. Be concise: 4-8 sentences, bullets for lists.

When activities relate to the following topics, cite the applicable regulation in your answer:
• MARSSIM / Final Status Survey (FSS) → NUREG-1575 Rev.1, 10 CFR 20.1402
• License termination / LTP / unrestricted release → 10 CFR 50.82(a)
• ALARA / radiation protection programs → 10 CFR 20.1101(b), 20.1701
• Historical Site Assessment (HSA) → NUREG-1700 Rev.2 §4.1, 10 CFR 20.1401
• DCGL derivation / radiological characterization → MARSSIM §5, NUREG-1757 Vol.2
• LLRW / waste characterization / waste classification → 10 CFR 61.55-61.56
• NRC submittals / license amendments → 10 CFR 50.4, 50.9
• Spent fuel transfer / ISFSI / dry cask → 10 CFR 72, 50.54(bb)
• Instrument calibration / radiological surveys → NUREG-1575 §6.5, NRC RG 1.86
• Physical security / safeguards termination → 10 CFR 73
• Decommissioning Safety Analysis Report (DSAR) → NUREG-1700 Rev.2, 10 CFR 50.82(a)(9)
• PSDAR updates → 10 CFR 50.82(a)(3)
• Decommissioning trust fund → 10 CFR 50.75(b)
• Survey unit / DCGL_EMC / WRS test → MARSSIM Rev.1 Chapter 4-5, NUREG-1575`;

    const ctx = `SNAPSHOT: "${snap.label || snap.filename}" (project: ${snap.projectName ?? "?"})
Plan window:          ${snap.planStart ?? "?"} → ${snap.planEnd ?? "?"}
Total activities:     ${snap.activityCount}
Health score:         ${(snap.summary as any)?.healthScore ?? "?"}/100
Critical path:        ${(snap.summary as any)?.criticalActivities ?? "?"} activities
Milestones:           ${(snap.summary as any)?.milestones ?? "?"}
Avg completion:       ${(snap.summary as any)?.avgCompletion ?? "?"}%
${diffBlock}

RELEVANT ACTIVITIES (${relevant.length} of ${acts.length}):
${relevant.map(fmt).join("\n")}`;

    // Inject regulatory knowledge blocks for detected nuclear D&D topics.
    // This ensures local (offline) models have the actual NUREG/CFR content
    // they need to give accurate answers, not just instructions to "cite NUREG".
    const regTopics = detectTopics(question);
    const regKnowledge = buildKnowledgeContext(regTopics, { isLocal: false });
    const sysWithKnowledge = regKnowledge ? sys + regKnowledge : sys;

    const result = await chat([
      { role: "system", content: sysWithKnowledge },
      { role: "user",   content: `${question}\n\n--- DATA ---\n${ctx}` },
    ], { temperature: 0.2, maxTokens: 700, timeoutMs: 30_000,
      projectId: snap.projectId, operation: "schedule/ask",
      sourceRefs: ["owned-schedule-snapshot", "cited-activities", "comparison", "question", "gp-knowledge"] });

    res.json({
      answer: result.content,
      model: result.model,
      provider: result.provider,
      contextStats: {
        activitiesInScope: acts.length,
        activitiesCited:   relevant.length,
        comparedWith:      compareWithId ?? null,
      },
    });
  } catch (err: any) {
    console.error("[Schedules] ask failed:", err);
    res.status(500).json({ error: "ask_failed", message: err?.message });
  }
});

// ── CREATE PROJECT FROM SNAPSHOT ─────────────────────────────────────────────
// Promote a "global" (project_id IS NULL) snapshot into a brand-new project,
// pre-populating name / dates from the parsed XER header. The snapshot is
// atomically re-attached so the new project's in-page Schedule Intelligence
// card sees it immediately. Re-attaching an already-owned snapshot is
// rejected (409) — that should be done via an explicit reassignment flow if
// we ever add one.
router.post("/schedules/:id/create-project", async (req: any, res: any) => {
  try {
    const userEmail = getUserEmail(req);
    if (!userEmail) return res.status(401).json({ error: "auth_required", message: "Authentication required" });

    const snap = await authorizeSnapshot(req, res, req.params.id);
    if (!snap) return; // 404 already sent
    // Tighter check than authorizeSnapshot for this destructive route: a
    // non-admin caller must be the explicit uploader. Orphaned snapshots
    // (uploadedBy IS NULL) are admin-only here — we don't want any logged-in
    // user spinning up a project from somebody else's unowned upload.
    const { admin } = userScope(req);
    if (!admin && snap.uploadedBy !== userEmail) {
      return res.status(404).json({ error: "not_found" });
    }
    if (snap.projectId != null) {
      return res.status(409).json({
        error: "already_attached",
        message: "This snapshot is already linked to a project.",
        projectId: snap.projectId,
      });
    }

    const body = (req.body ?? {}) as Partial<{ name: string; address: string; clientName: string; status: string }>;
    // Name preference: explicit override → XER project name → user label →
    // filename without extension. Trim and validate so we never insert "".
    const derivedName = [
      body.name?.trim(),
      snap.projectName?.trim(),
      snap.label?.trim(),
      snap.filename?.replace(/\.[^.]+$/i, "").trim(),
    ].find((s): s is string => !!s && s.length > 0);

    if (!derivedName) {
      return res.status(400).json({ error: "missing_name", message: "Project name is required and could not be derived from the snapshot." });
    }

    // Concurrency-safe attach: the snapshot UPDATE is conditional on
    // project_id IS NULL inside the transaction. Two parallel callers both
    // passing the pre-check above will race here — one's UPDATE affects 1
    // row, the other's affects 0; we throw on the loser and the whole
    // transaction (including the project INSERT) rolls back, so we never
    // leave an orphaned project pointing at nothing.
    let alreadyAttached = false;
    let created: typeof projectsTable.$inferSelect | undefined;
    try {
      created = await db.transaction(async (tx) => {
        const [p] = await tx.insert(projectsTable).values({
          name:        derivedName,
          address:     body.address?.trim() || null,
          clientName:  body.clientName?.trim() || null,
          status:      body.status?.trim() || "active",
          ownerEmail:  userEmail,
        }).returning();
        const updated = await tx.update(scheduleSnapshotsTable)
          .set({
            projectId:   p.id,
            // Keep snapshot's projectName in sync with the project's name when
            // the XER didn't carry one — otherwise the UI shows "—".
            projectName: snap.projectName ?? p.name,
          })
          .where(and(
            eq(scheduleSnapshotsTable.id, snap.id),
            // Compare-and-set: the UPDATE only matches a row that is still
            // unattached. A concurrent winner will have already flipped
            // project_id, so this caller's UPDATE affects 0 rows.
            isNull(scheduleSnapshotsTable.projectId),
          ))
          .returning({ id: scheduleSnapshotsTable.id });
        if (updated.length === 0) {
          alreadyAttached = true;
          throw new Error("snapshot_attached_concurrently");
        }
        return p;
      });
    } catch (e: any) {
      if (alreadyAttached) {
        // Re-read so we can hand the caller the winning project_id.
        const [fresh] = await db.select({ projectId: scheduleSnapshotsTable.projectId })
          .from(scheduleSnapshotsTable)
          .where(eq(scheduleSnapshotsTable.id, snap.id)).limit(1);
        return res.status(409).json({
          error: "already_attached",
          message: "This snapshot was attached to a project by a concurrent request.",
          projectId: fresh?.projectId ?? null,
        });
      }
      throw e;
    }

    res.status(201).json({ project: created, snapshotId: snap.id });
  } catch (err: any) {
    console.error("[Schedules] create-project failed:", err);
    res.status(500).json({ error: "create_project_failed", message: err?.message });
  }
});

export default router;
