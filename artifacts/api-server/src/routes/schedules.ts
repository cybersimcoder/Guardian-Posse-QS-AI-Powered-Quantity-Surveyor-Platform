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
import { eq, and, desc, inArray } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  scheduleSnapshotsTable,
  scheduleActivitiesTable,
  type ScheduleActivity,
} from "@workspace/db/schema";
import { getUserEmail, isAdmin } from "../middleware/security.js";
import { chat } from "../lib/aiClient.js";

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

    const sys = `You are a senior Primavera P6 / federal-construction scheduling analyst. Answer the user's question using ONLY the structured context below. Cite specific activity codes in square brackets like [A1010]. If the data does not contain the answer, say so plainly — do not fabricate task codes or dates. Be concise: 4-8 sentences, bullets for lists.`;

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

    const result = await chat([
      { role: "system", content: sys },
      { role: "user",   content: `${question}\n\n--- DATA ---\n${ctx}` },
    ], { temperature: 0.2, maxTokens: 700, timeoutMs: 30_000 });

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

export default router;
