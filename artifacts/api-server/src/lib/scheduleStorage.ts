/**
 * Schedule snapshot persistence.
 *
 * Takes the raw XER tables (already parsed by `parseXER` in documents.ts) plus
 * the analysis blob and writes:
 *   • one row into qs_schedule_snapshots (the header / metadata / consensus)
 *   • one row per activity into qs_schedule_activities, with full predecessor,
 *     successor, and resource detail captured from TASKPRED + TASKRSRC + RSRC.
 *
 * The drilldown UI and the diff engine read from qs_schedule_activities so the
 * raw XER never has to be re-parsed.
 */
import crypto from "crypto";
import { db } from "@workspace/db";
import { scheduleSnapshotsTable, scheduleActivitiesTable } from "@workspace/db/schema";

interface XerTables { [k: string]: Array<Record<string, string>> }

interface PersistArgs {
  id?:          string;
  label?:       string;
  filename:     string;
  uploadedBy?:  string | null;
  sizeBytes:    number;
  tables:       XerTables;
  analysis:     any;
  /** Optional FK to qs_projects.id — set when uploaded from within a project. */
  projectId?:   number | null;
}

export async function persistScheduleSnapshot(args: PersistArgs): Promise<string> {
  const id = args.id ?? crypto.randomUUID();
  const { tables, analysis, filename, uploadedBy, sizeBytes, label, projectId } = args;

  const tasks    = tables["TASK"]     ?? [];
  const taskpred = tables["TASKPRED"] ?? [];
  const taskrsrc = tables["TASKRSRC"] ?? [];
  const rsrc     = tables["RSRC"]     ?? [];
  const wbs      = tables["WBS"]      ?? [];

  // Lookup maps — O(1) joins for predecessors/successors/resources.
  const taskById = new Map(tasks.map(t => [t.task_id, t]));
  const rsrcById = new Map(rsrc.map(r => [r.rsrc_id, r]));
  const wbsById  = new Map(wbs.map(w => [w.wbs_id, w]));

  // Pre-bucket TASKPRED and TASKRSRC so we don't re-scan them N times below
  // (large XERs blew up from N² filtering on >1000-task schedules).
  const predsByTask: Map<string, typeof taskpred> = new Map();
  const succsByTask: Map<string, typeof taskpred> = new Map();
  for (const p of taskpred) {
    if (!predsByTask.has(p.task_id))     predsByTask.set(p.task_id, []);
    if (!succsByTask.has(p.pred_task_id)) succsByTask.set(p.pred_task_id, []);
    predsByTask.get(p.task_id)!.push(p);
    succsByTask.get(p.pred_task_id)!.push(p);
  }
  const rsrcByTask: Map<string, typeof taskrsrc> = new Map();
  for (const tr of taskrsrc) {
    if (!rsrcByTask.has(tr.task_id)) rsrcByTask.set(tr.task_id, []);
    rsrcByTask.get(tr.task_id)!.push(tr);
  }

  // Walk WBS parents to build a "Project / Phase / Area" breadcrumb.
  function wbsPath(wbsId?: string | null): string {
    if (!wbsId) return "";
    const parts: string[] = [];
    let cur: any = wbsById.get(wbsId);
    let safety = 0;
    while (cur && safety++ < 20) {
      parts.unshift(cur.wbs_name || cur.wbs_short_name || "?");
      cur = wbsById.get(cur.parent_wbs_id);
    }
    return parts.join(" / ");
  }

  // ── Activity rows (built first so we can write everything atomically) ───
  const rows = tasks.map(t => {
    const preds = (predsByTask.get(t.task_id) ?? []).map(p => ({
      taskCode: taskById.get(p.pred_task_id)?.task_code ?? p.pred_task_id,
      taskName: taskById.get(p.pred_task_id)?.task_name ?? "",
      type:     (p.pred_type ?? "PR_FS").replace("PR_", ""),
      lagHours: parseFloat(p.lag_hr_cnt ?? "0") || 0,
    }));
    const succs = (succsByTask.get(t.task_id) ?? []).map(p => ({
      taskCode: taskById.get(p.task_id)?.task_code ?? p.task_id,
      taskName: taskById.get(p.task_id)?.task_name ?? "",
      type:     (p.pred_type ?? "PR_FS").replace("PR_", ""),
      lagHours: parseFloat(p.lag_hr_cnt ?? "0") || 0,
    }));
    const resources = (rsrcByTask.get(t.task_id) ?? []).map(tr => {
      const r = rsrcById.get(tr.rsrc_id);
      return {
        code:  r?.rsrc_short_name ?? tr.rsrc_id,
        name:  r?.rsrc_name       ?? "",
        type:  r?.rsrc_type       ?? "",
        units: parseFloat(tr.target_qty  ?? "0") || 0,
        cost:  parseFloat(tr.target_cost ?? "0") || 0,
      };
    });
    const floatHr = parseFloat(t.total_float_hr_cnt ?? "");
    const durHr   = parseFloat(t.target_drtn_hr_cnt ?? "0") || 0;
    return {
      snapshotId:        id,
      taskCode:          t.task_code ?? t.task_id,
      taskName:          t.task_name ?? "",
      wbsId:             t.wbs_id ?? null,
      wbsPath:           wbsPath(t.wbs_id),
      taskType:          t.task_type ?? null,
      status:            t.status_code ?? null,
      pctComplete:       parseFloat(t.phys_complete_pct ?? t.target_complete_pct ?? "0") || 0,
      durationDays:      durHr / 8,
      startDate:         t.early_start_date || t.act_start_date || t.target_start_date || null,
      endDate:           t.early_end_date   || t.act_end_date   || t.target_end_date   || null,
      baselineStartDate: t.target_start_date || null,
      baselineEndDate:   t.target_end_date   || null,
      actualStartDate:   t.act_start_date    || null,
      actualEndDate:     t.act_end_date      || null,
      totalFloatHours:   isNaN(floatHr) ? null : floatHr,
      isCritical:        !isNaN(floatHr) && floatHr <= 0,
      calendarId:        t.clndr_id  ?? null,
      constraintType:    t.cstr_type ?? null,
      constraintDate:    t.cstr_date ?? null,
      predecessors:      preds,
      successors:        succs,
      resources,
    };
  });

  // ── Write snapshot header + activities atomically ───────────────────────
  // If anything fails partway through, we want zero orphan rows — otherwise
  // the diff/drilldown/chat panels would operate on a half-loaded snapshot
  // and silently mislead the PM.
  const CHUNK = 500;
  await db.transaction(async (tx) => {
    await tx.insert(scheduleSnapshotsTable).values({
      id,
      label:            label ?? "",
      filename,
      projectId:        projectId ?? null,
      projectName:      analysis?.project?.name        ?? null,
      planStart:        analysis?.project?.planStart   ?? null,
      planEnd:          analysis?.project?.planEnd     ?? null,
      isBaseline:       false,
      uploadedBy:       uploadedBy ?? null,
      sizeBytes,
      activityCount:    tasks.length,
      summary:          analysis?.summary          ?? {},
      agents:           analysis?.agents           ?? [],
      consensus:        analysis?.consensus        ?? {},
      wbsSummary:       analysis?.wbsSummary       ?? [],
      resourceSummary:  analysis?.resourceSummary  ?? [],
      milestoneList:    analysis?.milestoneList    ?? [],
      sovereign144Hash: analysis?.consensus?.sovereign144Hash ?? null,
    });
    for (let i = 0; i < rows.length; i += CHUNK) {
      await tx.insert(scheduleActivitiesTable).values(rows.slice(i, i + CHUNK));
    }
  });

  return id;
}
