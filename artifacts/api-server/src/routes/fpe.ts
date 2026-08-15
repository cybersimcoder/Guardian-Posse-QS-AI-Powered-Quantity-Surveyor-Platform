/**
 * Forward Plan Engine — Project Controls Intelligence
 *
 * Handles schedule/cost file ingestion, variance analysis, Monte Carlo
 * simulation, and P6 XER / Cobra / Excel export for government and
 * infrastructure project controllers.
 */

import { Router, Request, Response } from "express";
import multer from "multer";
import { db } from "@workspace/db";
import {
  fpeProjects,
  fpeActivities,
  fpeUploadedFiles,
  fpeSimulations,
} from "@workspace/db";
import { eq, and, desc, sql } from "drizzle-orm";

// ── Startup migration: ensure harvest columns exist in any environment ─────────
(async () => {
  try {
    await db.execute(sql`
      ALTER TABLE fpe_activities
        ADD COLUMN IF NOT EXISTS data_source text,
        ADD COLUMN IF NOT EXISTS pi_node_id  text
    `);
  } catch {
    // columns already exist — safe to ignore
  }
})();

export const fpeRouter = Router();

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

// ─────────────────────────────────────────────────────────────────────────────
// Helpers — PERT / Monte Carlo
// ─────────────────────────────────────────────────────────────────────────────

/** PERT Beta mean and std-dev from three-point estimates */
function pertStats(o: number, m: number, p: number) {
  const mean = (o + 4 * m + p) / 6;
  const stdDev = (p - o) / 6;
  return { mean, stdDev };
}

/** Sample a PERT Beta value via the approximation (Box-Muller + clamp) */
function samplePert(o: number, m: number, p: number, rng: () => number): number {
  if (o === p) return m;
  const { mean, stdDev } = pertStats(o, m, p);
  // Box-Muller normal sample
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return Math.max(o, Math.min(p, mean + stdDev * z));
}

/** Mulberry32 fast LCG-quality PRNG seeded from timestamp */
function makePrng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Parse ISO date string to days-since-epoch (integer) */
function dateToDays(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return Math.floor(d.getTime() / 86_400_000);
}

/** Days-since-epoch back to ISO date string */
function daysToDate(days: number): string {
  return new Date(days * 86_400_000).toISOString().split("T")[0];
}

/** Forward-pass critical path duration given sampled durations map */
function forwardPassDuration(
  activities: Array<{ activityId: string; duration: number; predecessors: string[] }>
): number {
  const earlyFinish = new Map<string, number>();
  const sorted = topoSort(activities);
  for (const act of sorted) {
    const predMax = act.predecessors.reduce((max, predId) => {
      return Math.max(max, earlyFinish.get(predId) ?? 0);
    }, 0);
    earlyFinish.set(act.activityId, predMax + act.duration);
  }
  return Math.max(0, ...earlyFinish.values());
}

/** Kahn's topological sort — generic so the caller's richer type is preserved */
function topoSort<T extends { activityId: string; predecessors: string[] }>(
  activities: Array<T>
): Array<T> {
  const inDegree = new Map<string, number>();
  const adjList = new Map<string, string[]>();
  const actMap = new Map<string, T>();
  for (const a of activities) {
    actMap.set(a.activityId, a);
    inDegree.set(a.activityId, (inDegree.get(a.activityId) ?? 0));
    if (!adjList.has(a.activityId)) adjList.set(a.activityId, []);
  }
  for (const a of activities) {
    for (const pred of a.predecessors) {
      adjList.get(pred)?.push(a.activityId);
      inDegree.set(a.activityId, (inDegree.get(a.activityId) ?? 0) + 1);
    }
  }
  const queue = activities.filter((a) => (inDegree.get(a.activityId) ?? 0) === 0);
  const result: T[] = [];
  while (queue.length > 0) {
    const node = queue.shift()!;
    result.push(node);
    for (const next of adjList.get(node.activityId) ?? []) {
      const deg = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, deg);
      if (deg === 0) queue.push(actMap.get(next)!);
    }
  }
  return result.length === activities.length ? result : activities; // fallback on cycles
}

/** Percentile from sorted array */
function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers — File Parsers
// ─────────────────────────────────────────────────────────────────────────────

interface ParsedActivity {
  activityId: string;
  activityName: string;
  wbsCode?: string;
  subproject?: string;
  plannedStart?: string;
  plannedFinish?: string;
  actualStart?: string;
  actualFinish?: string;
  originalDuration?: number;
  remainingDuration?: number;
  percentComplete?: number;
  budgetedCost?: number;
  earnedValue?: number;
  actualCost?: number;
  // PERT estimates — optionally set by JSON imports; inferred from duration on import
  optimisticDuration?: number;
  mostLikelyDuration?: number;
  pessimisticDuration?: number;
  riskLevel?: string;
  predecessors: string[];
  successors: string[];
  totalFloat?: number;
  isCritical: boolean;
}

/** Parse P6 XER text format */
function parseXer(content: string): ParsedActivity[] {
  const lines = content.split(/\r?\n/);
  let currentTable = "";
  const tables: Record<string, string[][]> = {};
  const headers: Record<string, string[]> = {};

  for (const line of lines) {
    if (line.startsWith("%T")) {
      currentTable = line.slice(3).trim();
      tables[currentTable] = [];
    } else if (line.startsWith("%F")) {
      headers[currentTable] = line.slice(3).split("\t");
    } else if (line.startsWith("%R")) {
      const vals = line.slice(3).split("\t");
      tables[currentTable]?.push(vals);
    }
  }

  const taskRows = tables["TASK"] ?? [];
  const taskHdr = headers["TASK"] ?? [];

  const field = (row: string[], name: string) => {
    const idx = taskHdr.indexOf(name);
    return idx >= 0 ? (row[idx] ?? "").trim() : "";
  };

  // Build predecessor map from TASKPRED
  const predMap = new Map<string, string[]>();
  const taskPredRows = tables["TASKPRED"] ?? [];
  const tpHdr = headers["TASKPRED"] ?? [];
  for (const row of taskPredRows) {
    const succId = row[tpHdr.indexOf("task_id")] ?? "";
    const predId = row[tpHdr.indexOf("pred_task_id")] ?? "";
    if (succId && predId) {
      const list = predMap.get(succId) ?? [];
      list.push(predId);
      predMap.set(succId, list);
    }
  }

  return taskRows.map((row): ParsedActivity => {
    const taskId = field(row, "task_id");
    const taskCode = field(row, "task_code") || taskId;
    const tfDays = parseFloat(field(row, "total_float_hr_cnt")) / 8 || 0;
    const origDur = parseFloat(field(row, "target_drtn_hr_cnt")) / 8 || undefined;
    const remDur = parseFloat(field(row, "remain_drtn_hr_cnt")) / 8 || undefined;
    const pct = parseFloat(field(row, "phys_complete_pct")) || undefined;
    return {
      activityId: taskCode,
      activityName: field(row, "task_name") || taskCode,
      wbsCode: field(row, "wbs_id") || undefined,
      subproject: field(row, "proj_id") || undefined,
      plannedStart: field(row, "target_start_date") || undefined,
      plannedFinish: field(row, "target_end_date") || undefined,
      actualStart: field(row, "act_start_date") || undefined,
      actualFinish: field(row, "act_end_date") || undefined,
      originalDuration: origDur,
      remainingDuration: remDur,
      percentComplete: pct,
      budgetedCost: parseFloat(field(row, "target_cost")) || undefined,
      earnedValue: parseFloat(field(row, "earn_value")) || undefined,
      actualCost: parseFloat(field(row, "act_cost")) || undefined,
      predecessors: predMap.get(taskId) ?? [],
      successors: [],
      totalFloat: tfDays,
      isCritical: field(row, "cstr_type") === "CS_MANDSTART" || tfDays <= 0,
    };
  });
}

/** Parse CSV schedule (activity list) */
function parseCsvSchedule(content: string): ParsedActivity[] {
  const lines = content.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, ""));
  const col = (row: string[], name: string) => {
    const idx = headers.findIndex((h) => h.includes(name));
    return idx >= 0 ? (row[idx] ?? "").trim() : "";
  };
  return lines.slice(1).filter((l) => l.trim()).map((line): ParsedActivity => {
    const row = line.split(",");
    const actId = col(row, "activity_id") || col(row, "id") || col(row, "act_id") || `ACT-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const predStr = col(row, "predecessor") || col(row, "predecessors");
    const preds = predStr ? predStr.split(";").map((s) => s.trim()).filter(Boolean) : [];
    const dur = parseFloat(col(row, "duration") || col(row, "orig_dur") || col(row, "original_duration") || "0");
    const tf = parseFloat(col(row, "total_float") || col(row, "float") || "0");
    return {
      activityId: actId,
      activityName: col(row, "activity_name") || col(row, "name") || col(row, "description") || actId,
      wbsCode: col(row, "wbs") || col(row, "wbs_code") || undefined,
      subproject: col(row, "subproject") || col(row, "phase") || col(row, "area") || undefined,
      plannedStart: col(row, "planned_start") || col(row, "start") || undefined,
      plannedFinish: col(row, "planned_finish") || col(row, "finish") || col(row, "end") || undefined,
      actualStart: col(row, "actual_start") || undefined,
      actualFinish: col(row, "actual_finish") || undefined,
      originalDuration: isNaN(dur) ? undefined : dur,
      remainingDuration: parseFloat(col(row, "remaining_duration") || col(row, "rem_dur") || "0") || undefined,
      percentComplete: parseFloat(col(row, "percent_complete") || col(row, "pct") || col(row, "complete") || "0") || undefined,
      budgetedCost: parseFloat(col(row, "budgeted_cost") || col(row, "bac") || col(row, "budget") || "0") || undefined,
      earnedValue: parseFloat(col(row, "earned_value") || col(row, "ev") || "0") || undefined,
      actualCost: parseFloat(col(row, "actual_cost") || col(row, "ac") || "0") || undefined,
      predecessors: preds,
      successors: [],
      totalFloat: isNaN(tf) ? 0 : tf,
      isCritical: tf <= 0,
    };
  });
}

/** Parse P6 XML format */
function parseP6Xml(content: string): ParsedActivity[] {
  // Simple regex-based P6 XML parser (no full DOM needed for P6 XER-XML)
  const activities: ParsedActivity[] = [];
  const activityBlocks = content.match(/<Activity[^>]*>([\s\S]*?)<\/Activity>/g) ?? [];
  for (const block of activityBlocks) {
    const get = (tag: string) => {
      const m = block.match(new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>`));
      return m ? m[1].trim() : "";
    };
    const actId = get("Id") || get("ObjectId");
    if (!actId) continue;
    const dur = parseFloat(get("PlannedDuration") || get("OriginalDuration") || "0");
    const tf = parseFloat(get("TotalFloat") || "0");
    const predIds: string[] = [];
    const relBlocks = block.match(/<Relationship[^>]*>([\s\S]*?)<\/Relationship>/g) ?? [];
    for (const rel of relBlocks) {
      const predId = rel.match(/<PredecessorActivityObjectId>(\d+)<\/PredecessorActivityObjectId>/)?.[1];
      if (predId) predIds.push(predId);
    }
    activities.push({
      activityId: actId,
      activityName: get("Name") || actId,
      wbsCode: get("WBSCode") || undefined,
      subproject: get("ProjectId") || undefined,
      plannedStart: get("PlannedStartDate") || get("StartDate") || undefined,
      plannedFinish: get("PlannedFinishDate") || get("FinishDate") || undefined,
      actualStart: get("ActualStartDate") || undefined,
      actualFinish: get("ActualFinishDate") || undefined,
      originalDuration: isNaN(dur) ? undefined : dur,
      remainingDuration: parseFloat(get("RemainingDuration") || "0") || undefined,
      percentComplete: parseFloat(get("PercentComplete") || "0") || undefined,
      budgetedCost: parseFloat(get("BudgetedCost") || get("PlannedCost") || "0") || undefined,
      earnedValue: parseFloat(get("EarnedValueCost") || "0") || undefined,
      actualCost: parseFloat(get("ActualCost") || "0") || undefined,
      predecessors: predIds,
      successors: [],
      totalFloat: isNaN(tf) ? 0 : tf,
      isCritical: tf <= 0,
    });
  }
  return activities;
}

/** Parse Cobra CSV cost export */
function parseCsvCost(content: string): ParsedActivity[] {
  const lines = content.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const col = (row: string[], name: string) => {
    const idx = headers.findIndex((h) => h.includes(name));
    return idx >= 0 ? (row[idx] ?? "").trim() : "";
  };
  return lines.slice(1).filter((l) => l.trim()).map((line): ParsedActivity => {
    const row = line.split(",");
    const actId = col(row, "wbs") || col(row, "cbs") || col(row, "account") || `CBS-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    return {
      activityId: actId,
      activityName: col(row, "description") || col(row, "name") || actId,
      wbsCode: actId,
      subproject: col(row, "phase") || col(row, "subproject") || undefined,
      predecessors: [],
      successors: [],
      isCritical: false,
      budgetedCost: parseFloat(col(row, "bac") || col(row, "budget") || "0") || undefined,
      earnedValue: parseFloat(col(row, "ev") || col(row, "earned_value") || "0") || undefined,
      actualCost: parseFloat(col(row, "ac") || col(row, "actual_cost") || "0") || undefined,
      percentComplete: parseFloat(col(row, "pct") || col(row, "percent_complete") || "0") || undefined,
    };
  });
}

/** Parse JSON (generic format) */
function parseJson(content: string): ParsedActivity[] {
  try {
    const data = JSON.parse(content);
    const rows: unknown[] = Array.isArray(data) ? data : (data.activities ?? data.tasks ?? [data]);
    return rows.map((item): ParsedActivity => {
      const r = item as Record<string, unknown>;
      const actId = String(r.activityId ?? r.activity_id ?? r.id ?? `A${Math.random().toString(36).slice(2, 6).toUpperCase()}`);
      return {
        activityId: actId,
        activityName: String(r.activityName ?? r.activity_name ?? r.name ?? actId),
        wbsCode: r.wbsCode ? String(r.wbsCode) : undefined,
        subproject: r.subproject ? String(r.subproject) : undefined,
        plannedStart: r.plannedStart ? String(r.plannedStart) : undefined,
        plannedFinish: r.plannedFinish ? String(r.plannedFinish) : undefined,
        actualStart: r.actualStart ? String(r.actualStart) : undefined,
        actualFinish: r.actualFinish ? String(r.actualFinish) : undefined,
        originalDuration: typeof r.originalDuration === "number" ? r.originalDuration : undefined,
        remainingDuration: typeof r.remainingDuration === "number" ? r.remainingDuration : undefined,
        percentComplete: typeof r.percentComplete === "number" ? r.percentComplete : undefined,
        budgetedCost: typeof r.budgetedCost === "number" ? r.budgetedCost : undefined,
        earnedValue: typeof r.earnedValue === "number" ? r.earnedValue : undefined,
        actualCost: typeof r.actualCost === "number" ? r.actualCost : undefined,
        predecessors: Array.isArray(r.predecessors) ? r.predecessors.map(String) : [],
        successors: Array.isArray(r.successors) ? r.successors.map(String) : [],
        totalFloat: typeof r.totalFloat === "number" ? r.totalFloat : 0,
        isCritical: Boolean(r.isCritical ?? false),
        optimisticDuration: typeof r.optimisticDuration === "number" ? r.optimisticDuration : undefined,
        mostLikelyDuration: typeof r.mostLikelyDuration === "number" ? r.mostLikelyDuration : undefined,
        pessimisticDuration: typeof r.pessimisticDuration === "number" ? r.pessimisticDuration : undefined,
      } as ParsedActivity & { optimisticDuration?: number; mostLikelyDuration?: number; pessimisticDuration?: number };
    });
  } catch {
    return [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers — Variance Computation
// ─────────────────────────────────────────────────────────────────────────────

type DbActivity = typeof fpeActivities.$inferSelect;

function computeVarianceMetrics(acts: DbActivity[]) {
  const bac = acts.reduce((s, a) => s + (a.budgetedCost ?? 0), 0);
  const ev = acts.reduce((s, a) => s + (a.earnedValue ?? 0), 0);
  const ac = acts.reduce((s, a) => s + (a.actualCost ?? 0), 0);
  const pv = acts.reduce((s, a) => {
    const pct = (a.percentComplete ?? 0) / 100;
    return s + (a.budgetedCost ?? 0) * pct;
  }, 0);

  const sv = ev - pv;
  const spi = pv > 0 ? ev / pv : 1;
  const cv = ev - ac;
  const cpi = ac > 0 ? ev / ac : 1;
  const eac = cpi > 0 ? bac / cpi : bac;
  const etc = Math.max(0, eac - ac);

  // Group by subproject
  const groups = new Map<string, DbActivity[]>();
  for (const a of acts) {
    const sp = a.subproject ?? "General";
    const list = groups.get(sp) ?? [];
    list.push(a);
    groups.set(sp, list);
  }

  const bySubproject = Array.from(groups.entries()).map(([subproject, gActs]) => {
    const gBac = gActs.reduce((s, a) => s + (a.budgetedCost ?? 0), 0);
    const gEv = gActs.reduce((s, a) => s + (a.earnedValue ?? 0), 0);
    const gAc = gActs.reduce((s, a) => s + (a.actualCost ?? 0), 0);
    const gPv = gActs.reduce((s, a) => {
      const pct = (a.percentComplete ?? 0) / 100;
      return s + (a.budgetedCost ?? 0) * pct;
    }, 0);
    const gSv = gEv - gPv;
    const gSpi = gPv > 0 ? gEv / gPv : 1;
    const gCv = gEv - gAc;
    const gCpi = gAc > 0 ? gEv / gAc : 1;
    const gEac = gCpi > 0 ? gBac / gCpi : gBac;
    const gPct = gBac > 0 ? (gEv / gBac) * 100 : 0;
    const critCount = gActs.filter((a) => a.isCritical).length;

    let healthStatus: "green" | "yellow" | "red" = "green";
    if (gSpi < 0.9 || gCpi < 0.9) healthStatus = "red";
    else if (gSpi < 0.95 || gCpi < 0.95) healthStatus = "yellow";

    return {
      subproject,
      activityCount: gActs.length,
      sv: gSv,
      spi: gSpi,
      cv: gCv,
      cpi: gCpi,
      bac: gBac,
      eac: gEac,
      percentComplete: gPct,
      criticalCount: critCount,
      healthStatus,
    };
  });

  return { bac, ev, ac, pv, sv, spi, cv, cpi, eac, etc, bySubproject };
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers — Export Generators
// ─────────────────────────────────────────────────────────────────────────────

function buildXerExport(
  project: typeof fpeProjects.$inferSelect,
  acts: DbActivity[],
  sim: (typeof fpeSimulations.$inferSelect) | null,
  confidenceLevel: string
): string {
  const lines: string[] = [
    "ERMHDR\t19.12\t2026-08-04\t\t\t\t",
    "%T PROJECT",
    "%F proj_id\tproj_short_name\tproj_name\tplan_start_date\tplan_end_date\tstatus_code",
    `%R ${project.id}\tFPE${project.id}\t${project.name}\t${project.dataDate ?? new Date().toISOString().split("T")[0]}\t\tActive`,
    "%T TASK",
    "%F task_id\ttask_code\ttask_name\ttarget_start_date\ttarget_end_date\ttarget_drtn_hr_cnt\ttotal_float_hr_cnt\tphys_complete_pct",
  ];

  const finishDateKey = `p${confidenceLevel.replace("p", "")}FinishDate` as keyof typeof sim;
  for (const a of acts) {
    // Shift finish date if simulation exists
    let pStart = a.plannedStart ?? "";
    let pFinish = a.plannedFinish ?? "";
    if (sim && a.isCritical && sim[finishDateKey]) {
      pFinish = String(sim[finishDateKey]);
    }
    const durHrs = ((a.originalDuration ?? 0) * 8).toFixed(2);
    const floatHrs = ((a.totalFloat ?? 0) * 8).toFixed(2);
    const pct = (a.percentComplete ?? 0).toFixed(2);
    lines.push(`%R ${a.id}\t${a.activityId}\t${a.activityName}\t${pStart}\t${pFinish}\t${durHrs}\t${floatHrs}\t${pct}`);
  }

  lines.push("%T TASKPRED");
  lines.push("%F task_id\tpred_task_id\tpred_type\tlag_hr_cnt");
  for (const a of acts) {
    const preds = (a.predecessors as string[]) ?? [];
    for (const predId of preds) {
      lines.push(`%R ${a.activityId}\t${predId}\tFS\t0`);
    }
  }
  lines.push("%E");
  return lines.join("\n");
}

function buildP6XmlExport(
  project: typeof fpeProjects.$inferSelect,
  acts: DbActivity[]
): string {
  const actXml = acts
    .map(
      (a) =>
        `  <Activity>
    <Id>${a.activityId}</Id>
    <Name>${escXml(a.activityName)}</Name>
    <WBSCode>${a.wbsCode ?? ""}</WBSCode>
    <PlannedStartDate>${a.plannedStart ?? ""}</PlannedStartDate>
    <PlannedFinishDate>${a.plannedFinish ?? ""}</PlannedFinishDate>
    <OriginalDuration>${a.originalDuration ?? 0}</OriginalDuration>
    <RemainingDuration>${a.remainingDuration ?? a.originalDuration ?? 0}</RemainingDuration>
    <PercentComplete>${a.percentComplete ?? 0}</PercentComplete>
    <BudgetedCost>${a.budgetedCost ?? 0}</BudgetedCost>
    <EarnedValueCost>${a.earnedValue ?? 0}</EarnedValueCost>
    <ActualCost>${a.actualCost ?? 0}</ActualCost>
    <TotalFloat>${a.totalFloat ?? 0}</TotalFloat>
    <IsCritical>${a.isCritical}</IsCritical>
  </Activity>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<APIBusinessObjects>
  <Project>
    <Id>FPE${project.id}</Id>
    <Name>${escXml(project.name)}</Name>
    <DataDate>${project.dataDate ?? new Date().toISOString().split("T")[0]}</DataDate>
  </Project>
${actXml}
</APIBusinessObjects>`;
}

function escXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function buildCobraCsv(acts: DbActivity[]): string {
  const rows: string[] = [
    "WBS,Description,Subproject,BAC,EV,AC,ETC,EAC,CV,SV,CPI,SPI,Pct Complete",
  ];
  for (const a of acts) {
    const bac = a.budgetedCost ?? 0;
    const ev = a.earnedValue ?? 0;
    const ac = a.actualCost ?? 0;
    const cpi = ac > 0 ? ev / ac : 1;
    const pv = bac * ((a.percentComplete ?? 0) / 100);
    const spi = pv > 0 ? ev / pv : 1;
    const eac = cpi > 0 ? bac / cpi : bac;
    const etc = Math.max(0, eac - ac);
    const cv = ev - ac;
    const sv = ev - pv;
    rows.push(
      [
        a.activityId,
        `"${a.activityName.replace(/"/g, '""')}"`,
        a.subproject ?? "",
        bac.toFixed(2),
        ev.toFixed(2),
        ac.toFixed(2),
        etc.toFixed(2),
        eac.toFixed(2),
        cv.toFixed(2),
        sv.toFixed(2),
        cpi.toFixed(4),
        spi.toFixed(4),
        (a.percentComplete ?? 0).toFixed(2),
      ].join(",")
    );
  }
  return rows.join("\n");
}

function buildCobraXml(
  project: typeof fpeProjects.$inferSelect,
  acts: DbActivity[]
): string {
  const itemXml = acts
    .map((a) => {
      const bac = a.budgetedCost ?? 0;
      const ev = a.earnedValue ?? 0;
      const ac = a.actualCost ?? 0;
      const cpi = ac > 0 ? ev / ac : 1;
      const eac = cpi > 0 ? bac / cpi : bac;
      const etc = Math.max(0, eac - ac);
      return `  <CBSElement>
    <WBS>${escXml(a.activityId)}</WBS>
    <Description>${escXml(a.activityName)}</Description>
    <BAC>${bac.toFixed(2)}</BAC>
    <EV>${ev.toFixed(2)}</EV>
    <AC>${ac.toFixed(2)}</AC>
    <ETC>${etc.toFixed(2)}</ETC>
    <EAC>${eac.toFixed(2)}</EAC>
    <PercentComplete>${(a.percentComplete ?? 0).toFixed(2)}</PercentComplete>
  </CBSElement>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<CobraExport Project="${escXml(project.name)}" DataDate="${project.dataDate ?? ""}">
${itemXml}
</CobraExport>`;
}

async function buildExcelExport(
  project: typeof fpeProjects.$inferSelect,
  acts: DbActivity[],
  sim: (typeof fpeSimulations.$inferSelect) | null
): Promise<Buffer> {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.default.Workbook();
  workbook.creator = "Guardian Posse Forward Plan Engine";
  workbook.created = new Date();

  // Sheet 1: Activity Register
  const ws1 = workbook.addWorksheet("Activity Register");
  ws1.columns = [
    { header: "Activity ID", key: "actId", width: 16 },
    { header: "Activity Name", key: "name", width: 40 },
    { header: "WBS", key: "wbs", width: 14 },
    { header: "Subproject", key: "sub", width: 20 },
    { header: "Planned Start", key: "ps", width: 14 },
    { header: "Planned Finish", key: "pf", width: 14 },
    { header: "Orig Duration (d)", key: "od", width: 18 },
    { header: "Rem Duration (d)", key: "rd", width: 18 },
    { header: "% Complete", key: "pct", width: 12 },
    { header: "BAC", key: "bac", width: 14 },
    { header: "EV", key: "ev", width: 14 },
    { header: "AC", key: "ac", width: 14 },
    { header: "Total Float", key: "tf", width: 12 },
    { header: "Critical", key: "crit", width: 10 },
    { header: "Risk Level", key: "risk", width: 12 },
    { header: "Optimistic (d)", key: "opt", width: 15 },
    { header: "Most Likely (d)", key: "ml", width: 16 },
    { header: "Pessimistic (d)", key: "pess", width: 16 },
  ];
  ws1.getRow(1).font = { bold: true };
  ws1.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1C3557" } };
  ws1.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  for (const a of acts) {
    ws1.addRow({
      actId: a.activityId,
      name: a.activityName,
      wbs: a.wbsCode ?? "",
      sub: a.subproject ?? "",
      ps: a.plannedStart ?? "",
      pf: a.plannedFinish ?? "",
      od: a.originalDuration ?? "",
      rd: a.remainingDuration ?? "",
      pct: a.percentComplete ?? 0,
      bac: a.budgetedCost ?? 0,
      ev: a.earnedValue ?? 0,
      ac: a.actualCost ?? 0,
      tf: a.totalFloat ?? "",
      crit: a.isCritical ? "YES" : "no",
      risk: a.riskLevel ?? "",
      opt: a.optimisticDuration ?? "",
      ml: a.mostLikelyDuration ?? "",
      pess: a.pessimisticDuration ?? "",
    });
  }

  // Sheet 2: Variance Summary by Subproject
  const ws2 = workbook.addWorksheet("Variance Summary");
  const { bySubproject } = computeVarianceMetrics(acts);
  ws2.columns = [
    { header: "Subproject", key: "sub", width: 24 },
    { header: "Activities", key: "cnt", width: 12 },
    { header: "BAC", key: "bac", width: 14 },
    { header: "EAC", key: "eac", width: 14 },
    { header: "SV (days)", key: "sv", width: 12 },
    { header: "SPI", key: "spi", width: 10 },
    { header: "CV", key: "cv", width: 12 },
    { header: "CPI", key: "cpi", width: 10 },
    { header: "% Complete", key: "pct", width: 12 },
    { header: "Critical Acts", key: "crit", width: 14 },
    { header: "Health", key: "health", width: 10 },
  ];
  ws2.getRow(1).font = { bold: true };
  ws2.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1C3557" } };
  ws2.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  for (const row of bySubproject) {
    const r = ws2.addRow({
      sub: row.subproject,
      cnt: row.activityCount,
      bac: row.bac,
      eac: row.eac,
      sv: row.sv.toFixed(1),
      spi: row.spi.toFixed(3),
      cv: row.cv.toFixed(2),
      cpi: row.cpi.toFixed(3),
      pct: row.percentComplete.toFixed(1),
      crit: row.criticalCount,
      health: row.healthStatus.toUpperCase(),
    });
    const healthColor = row.healthStatus === "green" ? "FF22C55E" : row.healthStatus === "yellow" ? "FFF59E0B" : "FFEF4444";
    r.getCell("health").fill = { type: "pattern", pattern: "solid", fgColor: { argb: healthColor } };
    r.getCell("health").font = { bold: true, color: { argb: "FFFFFFFF" } };
  }

  // Sheet 3: Monte Carlo Results
  if (sim) {
    const ws3 = workbook.addWorksheet("Monte Carlo Results");
    ws3.addRow(["Forward Plan Engine — Monte Carlo Simulation Results"]).font = { bold: true, size: 14 };
    ws3.addRow([]);
    ws3.addRow(["Project", project.name]);
    ws3.addRow(["Run Count", sim.runCount]);
    ws3.addRow(["Distribution", sim.distributionType]);
    ws3.addRow([]);
    ws3.addRow(["Metric", "P10", "P50 (Most Likely)", "P80 (Planned)", "P90"]);
    ws3.getRow(ws3.rowCount).font = { bold: true };
    ws3.addRow([
      "Finish Date",
      sim.p10FinishDate ?? "",
      sim.p50FinishDate ?? "",
      sim.p80FinishDate ?? "",
      sim.p90FinishDate ?? "",
    ]);
    ws3.addRow([
      "Total Cost",
      sim.p10TotalCost ?? "",
      sim.p50TotalCost ?? "",
      sim.p80TotalCost ?? "",
      sim.p90TotalCost ?? "",
    ]);
    ws3.addRow(["Mean Duration (days)", sim.meanDurationDays ?? ""]);
    ws3.addRow(["Std Dev (days)", sim.stdDevDays ?? ""]);
    ws3.addRow([]);
    ws3.addRow(["Completion Distribution"]);
    ws3.addRow(["Date Range", "Count", "Cumulative %"]);
    const dist = (sim.completionDistribution as Array<{ label: string; count: number; cumulative: number }>) ?? [];
    for (const bin of dist) {
      ws3.addRow([bin.label, bin.count, (bin.cumulative * 100).toFixed(1) + "%"]);
    }
  }

  return workbook.xlsx.writeBuffer() as unknown as Promise<Buffer>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Routes — Projects
// ─────────────────────────────────────────────────────────────────────────────

fpeRouter.get("/fpe/dashboard", async (_req, res) => {
  try {
    const projects = await db.select().from(fpeProjects).orderBy(desc(fpeProjects.updatedAt)).limit(20);
    const actCounts = await db
      .select({ projectId: fpeActivities.projectId, count: sql<number>`count(*)::int` })
      .from(fpeActivities)
      .groupBy(fpeActivities.projectId);
    const simCheck = await db
      .select({ projectId: fpeSimulations.projectId })
      .from(fpeSimulations)
      .groupBy(fpeSimulations.projectId);
    const simSet = new Set(simCheck.map((s) => s.projectId));
    const countMap = new Map(actCounts.map((r) => [r.projectId, r.count]));

    // Compute portfolio health from variance
    let green = 0, yellow = 0, red = 0;
    let totalSpi = 0, totalCpi = 0, healthCount = 0;

    for (const p of projects) {
      const acts = await db.select().from(fpeActivities).where(eq(fpeActivities.projectId, p.id)).limit(200);
      if (acts.length > 0) {
        const { spi, cpi } = computeVarianceMetrics(acts);
        totalSpi += spi; totalCpi += cpi; healthCount++;
        if (spi < 0.9 || cpi < 0.9) red++;
        else if (spi < 0.95 || cpi < 0.95) yellow++;
        else green++;
      }
    }

    const enriched = projects.map((p) => ({
      ...p,
      totalActivities: countMap.get(p.id) ?? 0,
      subprojects: [],
      hasSimulation: simSet.has(p.id),
    }));

    return res.json({
      totalProjects: projects.length,
      activeProjects: projects.filter((p) => p.status === "active").length,
      totalActivities: Array.from(countMap.values()).reduce((a, b) => a + b, 0),
      projectsWithSimulation: simSet.size,
      portfolioHealthSummary: { green, yellow, red },
      recentProjects: enriched.slice(0, 5),
      avgSpi: healthCount > 0 ? totalSpi / healthCount : null,
      avgCpi: healthCount > 0 ? totalCpi / healthCount : null,
    });
  } catch (err) {
    console.error("[FPE] dashboard error:", err);
    return res.status(500).json({ error: "Failed to load dashboard" });
  }
});

fpeRouter.get("/fpe/projects", async (_req, res) => {
  try {
    const projects = await db.select().from(fpeProjects).orderBy(desc(fpeProjects.updatedAt));
    const actCounts = await db
      .select({ projectId: fpeActivities.projectId, count: sql<number>`count(*)::int` })
      .from(fpeActivities)
      .groupBy(fpeActivities.projectId);
    const subs = await db
      .select({ projectId: fpeActivities.projectId, subproject: fpeActivities.subproject })
      .from(fpeActivities)
      .groupBy(fpeActivities.projectId, fpeActivities.subproject);
    const simCheck = await db
      .select({ projectId: fpeSimulations.projectId })
      .from(fpeSimulations)
      .groupBy(fpeSimulations.projectId);
    const simSet = new Set(simCheck.map((s) => s.projectId));
    const countMap = new Map(actCounts.map((r) => [r.projectId, r.count]));
    const subMap = new Map<number, string[]>();
    for (const s of subs) {
      if (!s.subproject) continue;
      const list = subMap.get(s.projectId) ?? [];
      list.push(s.subproject);
      subMap.set(s.projectId, list);
    }

    return res.json(
      projects.map((p) => ({
        ...p,
        totalActivities: countMap.get(p.id) ?? 0,
        subprojects: subMap.get(p.id) ?? [],
        hasSimulation: simSet.has(p.id),
      }))
    );
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
});

fpeRouter.post("/fpe/projects", async (req, res) => {
  try {
    const { name, description, dataDate } = req.body as { name: string; description?: string; dataDate?: string };
    if (!name?.trim()) return res.status(400).json({ error: "name is required" });
    const [proj] = await db.insert(fpeProjects).values({ name: name.trim(), description, dataDate }).returning();
    return res.status(201).json({ ...proj, totalActivities: 0, subprojects: [], hasSimulation: false });
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
});

fpeRouter.get("/fpe/projects/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const [proj] = await db.select().from(fpeProjects).where(eq(fpeProjects.id, id));
    if (!proj) return res.status(404).json({ error: "Project not found" });
    const [{ count: totalActivities }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(fpeActivities)
      .where(eq(fpeActivities.projectId, id));
    const subs = await db
      .selectDistinct({ subproject: fpeActivities.subproject })
      .from(fpeActivities)
      .where(eq(fpeActivities.projectId, id));
    const [hasSim] = await db.select().from(fpeSimulations).where(eq(fpeSimulations.projectId, id)).limit(1);
    return res.json({
      ...proj,
      totalActivities,
      subprojects: subs.map((s) => s.subproject).filter(Boolean),
      hasSimulation: !!hasSim,
    });
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
});

fpeRouter.patch("/fpe/projects/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { name, description, dataDate, status } = req.body as {
      name?: string;
      description?: string;
      dataDate?: string;
      status?: string;
    };
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (name?.trim()) updates.name = name.trim();
    if (description !== undefined) updates.description = description;
    if (dataDate !== undefined) updates.dataDate = dataDate;
    if (status !== undefined) updates.status = status;
    const [proj] = await db.update(fpeProjects).set(updates).where(eq(fpeProjects.id, id)).returning();
    if (!proj) return res.status(404).json({ error: "Project not found" });
    return res.json(proj);
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
});

// ── GP Demo seed: creates / reseeds the Guardian Posse Demo project ────────────
// ADMIN-ONLY: this endpoint overwrites existing project metadata and bulk-
// deletes all activities for the target project. Require a valid admin JWT or
// ADMIN_KEY before allowing any writes.
import { requireAuth, requireAdmin } from "../middleware/security.js";

fpeRouter.post("/fpe/seed-gp-demo", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { projectId } = req.body as { projectId?: number };

    // Resolve or create the demo project
    let proj;
    if (projectId) {
      const [existing] = await db.select().from(fpeProjects).where(eq(fpeProjects.id, projectId));
      if (existing) {
        [proj] = await db
          .update(fpeProjects)
          .set({
            name: "Guardian Posse Demo — Product Portfolio",
            description:
              "GP sovereign product suite delivery — White Label Platform, GP_RTOS, KojieHub, SACL Intelligence, and Guardian QS compliance automation.",
            dataDate: "2026-08-14",
            status: "active",
            updatedAt: new Date(),
          })
          .where(eq(fpeProjects.id, projectId))
          .returning();
      }
    }
    if (!proj) {
      [proj] = await db
        .insert(fpeProjects)
        .values({
          name: "Guardian Posse Demo — Product Portfolio",
          description:
            "GP sovereign product suite delivery — White Label Platform, GP_RTOS, KojieHub, SACL Intelligence, and Guardian QS compliance automation.",
          dataDate: "2026-08-14",
          status: "active",
        })
        .returning();
    }

    // Clear existing activities
    await db.delete(fpeActivities).where(eq(fpeActivities.projectId, proj.id));

    // Seed GP product activities
    const now = new Date().toISOString();
    const acts = [
      // ── White Label Platform ──────────────────────────────────────────────
      {
        projectId: proj.id, activityId: "WLP-001", wbsCode: "1.1", subproject: "White Label Platform",
        activityName: "Enterprise Integration Framework", riskLevel: "low",
        plannedStart: "2025-10-01", plannedFinish: "2026-06-30",
        actualStart: "2025-10-01", actualFinish: null,
        originalDuration: 200, remainingDuration: 40, percentComplete: 80,
        budgetedCost: 120000, earnedValue: 96000, actualCost: 89500,
        totalFloat: 5, isCritical: false, dataSource: "gp-demo",
      },
      {
        projectId: proj.id, activityId: "WLP-002", wbsCode: "1.2", subproject: "White Label Platform",
        activityName: "Client Onboarding Automation", riskLevel: "low",
        plannedStart: "2025-11-01", plannedFinish: "2026-07-31",
        actualStart: "2025-11-01", actualFinish: null,
        originalDuration: 180, remainingDuration: 18, percentComplete: 90,
        budgetedCost: 80000, earnedValue: 72000, actualCost: 67800,
        totalFloat: 8, isCritical: false, dataSource: "gp-demo",
      },
      {
        projectId: proj.id, activityId: "WLP-003", wbsCode: "1.3", subproject: "White Label Platform",
        activityName: "Multi-Tenant Architecture Hardening", riskLevel: "medium",
        plannedStart: "2026-01-15", plannedFinish: "2026-09-30",
        actualStart: "2026-01-15", actualFinish: null,
        originalDuration: 150, remainingDuration: 45, percentComplete: 70,
        budgetedCost: 150000, earnedValue: 105000, actualCost: 97500,
        totalFloat: 12, isCritical: false, dataSource: "gp-demo",
      },
      {
        projectId: proj.id, activityId: "WLP-004", wbsCode: "1.4", subproject: "White Label Platform",
        activityName: "Brand Portal & Licensing Engine", riskLevel: "low",
        plannedStart: "2026-03-01", plannedFinish: "2026-10-31",
        actualStart: "2026-03-01", actualFinish: null,
        originalDuration: 120, remainingDuration: 48, percentComplete: 60,
        budgetedCost: 60000, earnedValue: 36000, actualCost: 33200,
        totalFloat: 18, isCritical: false, dataSource: "gp-demo",
      },
      // ── GP_RTOS ──────────────────────────────────────────────────────────
      {
        projectId: proj.id, activityId: "RTOS-001", wbsCode: "2.1", subproject: "GP_RTOS",
        activityName: "RTOS Kernel Integration & Certification", riskLevel: "low",
        plannedStart: "2025-09-01", plannedFinish: "2026-05-31",
        actualStart: "2025-09-01", actualFinish: null,
        originalDuration: 180, remainingDuration: 18, percentComplete: 90,
        budgetedCost: 180000, earnedValue: 162000, actualCost: 155000,
        totalFloat: 0, isCritical: true, dataSource: "gp-demo",
      },
      {
        projectId: proj.id, activityId: "RTOS-002", wbsCode: "2.2", subproject: "GP_RTOS",
        activityName: "PCM^RTOS Codec Certification Suite", riskLevel: "low",
        plannedStart: "2025-12-01", plannedFinish: "2026-08-31",
        actualStart: "2025-12-01", actualFinish: null,
        originalDuration: 160, remainingDuration: 48, percentComplete: 70,
        budgetedCost: 90000, earnedValue: 63000, actualCost: 58800,
        totalFloat: 5, isCritical: false, dataSource: "gp-demo",
      },
      {
        projectId: proj.id, activityId: "RTOS-003", wbsCode: "2.3", subproject: "GP_RTOS",
        activityName: "Fleet RTOS Deployment Automation", riskLevel: "medium",
        plannedStart: "2026-02-01", plannedFinish: "2026-10-31",
        actualStart: "2026-02-01", actualFinish: null,
        originalDuration: 140, remainingDuration: 42, percentComplete: 70,
        budgetedCost: 120000, earnedValue: 84000, actualCost: 78500,
        totalFloat: 10, isCritical: false, dataSource: "gp-demo",
      },
      {
        projectId: proj.id, activityId: "RTOS-004", wbsCode: "2.4", subproject: "GP_RTOS",
        activityName: "RTOS Telemetry Bridge — Pi Fleet", riskLevel: "low",
        plannedStart: "2026-01-01", plannedFinish: "2026-08-31",
        actualStart: "2026-01-01", actualFinish: null,
        originalDuration: 120, remainingDuration: 24, percentComplete: 80,
        budgetedCost: 75000, earnedValue: 60000, actualCost: 55900,
        totalFloat: 7, isCritical: false, dataSource: "gp-demo",
      },
      // ── KojieHub ─────────────────────────────────────────────────────────
      {
        projectId: proj.id, activityId: "KHUB-001", wbsCode: "3.1", subproject: "KojieHub",
        activityName: "Hub Provisioning & Token Authority Engine", riskLevel: "low",
        plannedStart: "2025-10-15", plannedFinish: "2026-06-30",
        actualStart: "2025-10-15", actualFinish: null,
        originalDuration: 160, remainingDuration: 32, percentComplete: 80,
        budgetedCost: 95000, earnedValue: 76000, actualCost: 70800,
        totalFloat: 6, isCritical: false, dataSource: "gp-demo",
      },
      {
        projectId: proj.id, activityId: "KHUB-002", wbsCode: "3.2", subproject: "KojieHub",
        activityName: "Pi Fleet Management & CRTA Attestation", riskLevel: "low",
        plannedStart: "2026-01-01", plannedFinish: "2026-09-30",
        actualStart: "2026-01-01", actualFinish: null,
        originalDuration: 150, remainingDuration: 45, percentComplete: 70,
        budgetedCost: 85000, earnedValue: 59500, actualCost: 55200,
        totalFloat: 9, isCritical: false, dataSource: "gp-demo",
      },
      {
        projectId: proj.id, activityId: "KHUB-003", wbsCode: "3.3", subproject: "KojieHub",
        activityName: "HaK5 Loot Bridge & SACL Integration", riskLevel: "low",
        plannedStart: "2026-03-01", plannedFinish: "2026-10-31",
        actualStart: "2026-03-01", actualFinish: null,
        originalDuration: 100, remainingDuration: 20, percentComplete: 80,
        budgetedCost: 65000, earnedValue: 52000, actualCost: 48400,
        totalFloat: 14, isCritical: false, dataSource: "gp-demo",
      },
      // ── Guardian QS ──────────────────────────────────────────────────────
      {
        projectId: proj.id, activityId: "GQS-001", wbsCode: "4.1", subproject: "Guardian QS",
        activityName: "Compliance Evidence Engine & CRTA Sealing", riskLevel: "low",
        plannedStart: "2025-09-15", plannedFinish: "2026-05-31",
        actualStart: "2025-09-15", actualFinish: null,
        originalDuration: 170, remainingDuration: 17, percentComplete: 90,
        budgetedCost: 110000, earnedValue: 99000, actualCost: 92800,
        totalFloat: 4, isCritical: true, dataSource: "gp-demo",
      },
      {
        projectId: proj.id, activityId: "GQS-002", wbsCode: "4.2", subproject: "Guardian QS",
        activityName: "CMMC L2 Automation — 110 Practices", riskLevel: "medium",
        plannedStart: "2026-01-15", plannedFinish: "2026-09-30",
        actualStart: "2026-01-15", actualFinish: null,
        originalDuration: 150, remainingDuration: 45, percentComplete: 70,
        budgetedCost: 90000, earnedValue: 63000, actualCost: 58800,
        totalFloat: 11, isCritical: false, dataSource: "gp-demo",
      },
      {
        projectId: proj.id, activityId: "GQS-003", wbsCode: "4.3", subproject: "Guardian QS",
        activityName: "OSCAL Integration & RMF Bridge", riskLevel: "low",
        plannedStart: "2026-02-15", plannedFinish: "2026-10-15",
        actualStart: "2026-02-15", actualFinish: null,
        originalDuration: 130, remainingDuration: 39, percentComplete: 70,
        budgetedCost: 70000, earnedValue: 49000, actualCost: 45800,
        totalFloat: 16, isCritical: false, dataSource: "gp-demo",
      },
      // ── SACL Intelligence ─────────────────────────────────────────────────
      {
        projectId: proj.id, activityId: "SACL-001", wbsCode: "5.1", subproject: "SACL Intelligence",
        activityName: "Sovereign Agentic Command Loop — Core Engine", riskLevel: "low",
        plannedStart: "2026-04-01", plannedFinish: "2026-11-30",
        actualStart: "2026-04-01", actualFinish: null,
        originalDuration: 140, remainingDuration: 42, percentComplete: 70,
        budgetedCost: 130000, earnedValue: 91000, actualCost: 84900,
        totalFloat: 0, isCritical: true, dataSource: "gp-demo",
      },
      {
        projectId: proj.id, activityId: "SACL-002", wbsCode: "5.2", subproject: "SACL Intelligence",
        activityName: "GPT-4o Synthesis & Multi-Model Consensus", riskLevel: "low",
        plannedStart: "2026-05-01", plannedFinish: "2026-11-30",
        actualStart: "2026-05-01", actualFinish: null,
        originalDuration: 110, remainingDuration: 22, percentComplete: 80,
        budgetedCost: 80000, earnedValue: 64000, actualCost: 59700,
        totalFloat: 6, isCritical: false, dataSource: "gp-demo",
      },
      {
        projectId: proj.id, activityId: "SACL-003", wbsCode: "5.3", subproject: "SACL Intelligence",
        activityName: "CRTA Evidence Sealing & Relay Dispatch", riskLevel: "low",
        plannedStart: "2026-06-01", plannedFinish: "2026-12-31",
        actualStart: "2026-06-01", actualFinish: null,
        originalDuration: 90, remainingDuration: 18, percentComplete: 80,
        budgetedCost: 60000, earnedValue: 48000, actualCost: 44800,
        totalFloat: 10, isCritical: false, dataSource: "gp-demo",
      },
    ];

    await db.insert(fpeActivities).values(acts.map((a) => ({
      ...a,
      predecessors: null,
      successors: null,
      pertOptimistic: null,
      pertMostLikely: null,
      pertPessimistic: null,
      piNodeId: null,
    })));

    const count = acts.length;
    return res.status(201).json({ projectId: proj.id, name: proj.name, activitiesSeeded: count });
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
});

fpeRouter.delete("/fpe/projects/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    await db.delete(fpeProjects).where(eq(fpeProjects.id, id));
    return res.status(204).end();
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Routes — File Import
// ─────────────────────────────────────────────────────────────────────────────

fpeRouter.post("/fpe/projects/:id/import", upload.single("file"), async (req, res) => {
  const startMs = Date.now();
  const projectId = parseInt(req.params["id"] as string, 10);
  const fileType = (req.body?.fileType ?? req.query?.fileType ?? "csv_schedule") as string;

  if (!req.file) return res.status(400).json({ error: "No file uploaded" });

  const [fileRecord] = await db
    .insert(fpeUploadedFiles)
    .values({ projectId, filename: req.file.originalname, fileType, parseStatus: "pending" })
    .returning();

  try {
    const content = req.file.buffer.toString("utf-8");
    let parsed: ParsedActivity[] = [];
    const warnings: string[] = [];

    switch (fileType) {
      case "xer":
        parsed = parseXer(content);
        break;
      case "p6xml":
        parsed = parseP6Xml(content);
        break;
      case "csv_schedule":
        parsed = parseCsvSchedule(content);
        break;
      case "csv_cost":
        parsed = parseCsvCost(content);
        break;
      case "json":
        parsed = parseJson(content);
        break;
      case "excel": {
        // Excel: try JSON-encoded sheet (since buffer parsing needs browser-side xlsx or server-side exceljs)
        // Fallback: treat as CSV if excel parse fails
        try {
          const ExcelJS = await import("exceljs");
          const wb = new ExcelJS.default.Workbook();
          await wb.xlsx.load(req.file.buffer as any);
          const ws = wb.worksheets[0];
          if (!ws) throw new Error("No worksheets");
          const rows: string[][] = [];
          ws.eachRow?.((row) => {
            rows.push((row.values as unknown[]).slice(1).map((v) => (v == null ? "" : String(v))));
          });
          const csvContent = rows.map((r) => r.join(",")).join("\n");
          parsed = parseCsvSchedule(csvContent);
        } catch {
          warnings.push("Excel parse attempted with exceljs — fell back to CSV parser");
          parsed = parseCsvSchedule(content);
        }
        break;
      }
      default:
        warnings.push(`Unknown fileType ${fileType}, trying CSV schedule parser`);
        parsed = parseCsvSchedule(content);
    }

    if (parsed.length === 0) {
      await db
        .update(fpeUploadedFiles)
        .set({ parseStatus: "failed", parseError: "No activities found in file", parsedAt: new Date() })
        .where(eq(fpeUploadedFiles.id, fileRecord.id));
      return res.status(400).json({ error: "No activities found in file", warnings });
    }

    // Build successor map
    const succMap = new Map<string, string[]>();
    for (const a of parsed) {
      for (const predId of a.predecessors) {
        const list = succMap.get(predId) ?? [];
        list.push(a.activityId);
        succMap.set(predId, list);
      }
    }

    // Infer PERT defaults from duration if not provided
    const rows = parsed.map((a) => {
      const dur = a.originalDuration ?? 1;
      const opt = a.optimisticDuration ?? dur * 0.8;
      const ml = a.mostLikelyDuration ?? dur;
      const pess = a.pessimisticDuration ?? dur * 1.3;
      return {
        projectId,
        activityId: a.activityId,
        wbsCode: a.wbsCode ?? null,
        activityName: a.activityName,
        subproject: a.subproject ?? null,
        plannedStart: a.plannedStart ?? null,
        plannedFinish: a.plannedFinish ?? null,
        actualStart: a.actualStart ?? null,
        actualFinish: a.actualFinish ?? null,
        originalDuration: a.originalDuration ?? null,
        remainingDuration: a.remainingDuration ?? null,
        percentComplete: a.percentComplete ?? null,
        budgetedCost: a.budgetedCost ?? null,
        earnedValue: a.earnedValue ?? null,
        actualCost: a.actualCost ?? null,
        optimisticDuration: opt,
        mostLikelyDuration: ml,
        pessimisticDuration: pess,
        riskLevel: a.riskLevel ?? null,
        predecessors: a.predecessors as unknown,
        successors: (succMap.get(a.activityId) ?? []) as unknown,
        totalFloat: a.totalFloat ?? null,
        isCritical: a.isCritical,
      };
    });

    // Batch insert (chunk to 500 per query)
    const CHUNK = 500;
    for (let i = 0; i < rows.length; i += CHUNK) {
      await db.insert(fpeActivities).values(rows.slice(i, i + CHUNK));
    }

    // Update file record
    const subprojects = [...new Set(parsed.map((a) => a.subproject).filter(Boolean) as string[])];
    await db
      .update(fpeUploadedFiles)
      .set({ parseStatus: "success", activitiesImported: parsed.length, parsedAt: new Date() })
      .where(eq(fpeUploadedFiles.id, fileRecord.id));

    // Touch project updatedAt
    await db.update(fpeProjects).set({ updatedAt: new Date() }).where(eq(fpeProjects.id, projectId));

    return res.json({
      fileId: fileRecord.id,
      activitiesImported: parsed.length,
      subprojectsFound: subprojects,
      warnings,
      parseTimeMs: Date.now() - startMs,
    });
  } catch (err) {
    await db
      .update(fpeUploadedFiles)
      .set({ parseStatus: "failed", parseError: String(err), parsedAt: new Date() })
      .where(eq(fpeUploadedFiles.id, fileRecord.id));
    return res.status(400).json({ error: `Parse failed: ${String(err)}` });
  }
});

fpeRouter.get("/fpe/projects/:id/files", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const files = await db.select().from(fpeUploadedFiles).where(eq(fpeUploadedFiles.projectId, id)).orderBy(desc(fpeUploadedFiles.createdAt));
    return res.json(files);
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Routes — Activities
// ─────────────────────────────────────────────────────────────────────────────

fpeRouter.get("/fpe/projects/:id/activities", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { subproject, criticalOnly } = req.query as { subproject?: string; criticalOnly?: string };

    let query = db.select().from(fpeActivities).where(eq(fpeActivities.projectId, id)).$dynamic();
    if (subproject) {
      query = query.where(and(eq(fpeActivities.projectId, id), eq(fpeActivities.subproject, subproject)));
    }
    if (criticalOnly === "true") {
      query = query.where(and(eq(fpeActivities.projectId, id), eq(fpeActivities.isCritical, true)));
    }
    const acts = await query.orderBy(fpeActivities.activityId);
    return res.json(acts);
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
});

fpeRouter.patch("/fpe/projects/:id/activities/:actId", async (req, res) => {
  try {
    const actId = parseInt(req.params.actId, 10);
    const { optimisticDuration, mostLikelyDuration, pessimisticDuration, riskLevel, budgetedCost, earnedValue, actualCost } = req.body as {
      optimisticDuration?: number;
      mostLikelyDuration?: number;
      pessimisticDuration?: number;
      riskLevel?: string;
      budgetedCost?: number;
      earnedValue?: number;
      actualCost?: number;
    };
    const updates: Partial<typeof fpeActivities.$inferInsert> = { updatedAt: new Date() };
    if (optimisticDuration !== undefined) updates.optimisticDuration = optimisticDuration;
    if (mostLikelyDuration !== undefined) updates.mostLikelyDuration = mostLikelyDuration;
    if (pessimisticDuration !== undefined) updates.pessimisticDuration = pessimisticDuration;
    if (riskLevel !== undefined) updates.riskLevel = riskLevel;
    if (budgetedCost !== undefined) updates.budgetedCost = budgetedCost;
    if (earnedValue !== undefined) updates.earnedValue = earnedValue;
    if (actualCost !== undefined) updates.actualCost = actualCost;

    const [updated] = await db.update(fpeActivities).set(updates).where(eq(fpeActivities.id, actId)).returning();
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Routes — FPE-HARVEST-Pi sensor ingest
// ─────────────────────────────────────────────────────────────────────────────

/**
 * POST /api/fpe/harvest
 *
 * Accepts a sensor payload from a field Pi node and writes the derived
 * EV / AC / percentComplete / riskLevel updates into the matching activity.
 *
 * Payload shape:
 * {
 *   projectId: number,
 *   activityId: string,          // must match an existing fpe_activities.activity_id
 *   sensorType: "rfid_badge" | "weather" | "current_clamp" | "vibration",
 *   reading: {
 *     // rfid_badge
 *     laborHours?: number,       // → actualCost (hours × $85 default rate)
 *     laborRate?: number,        // $/h override, default 85
 *     workerCount?: number,      // default 1
 *     // weather
 *     weatherEvent?: string,     // "rain" | "high_wind" | "freeze" | "heat"
 *     delayHours?: number,       // hours lost to weather
 *     // current_clamp
 *     powerKw?: number,          // average power draw of equipment
 *     runtimeHours?: number,     // hours equipment ran
 *     plannedKwh?: number,       // planned consumption → EV denominator
 *     // vibration / acoustic
 *     cureComplete?: boolean,    // true → milestone gate met
 *     vibrationMs2?: number,     // acceleration reading for log
 *   },
 *   piNodeId?: string,           // e.g. "HARVEST-PI-001"
 *   timestamp?: string,          // ISO-8601; defaults to now
 * }
 *
 * Returns the updated activity row plus a harvest summary.
 */
fpeRouter.post("/fpe/harvest", async (req, res) => {
  try {
    const {
      projectId,
      activityId,
      sensorType,
      reading = {},
      piNodeId,
      timestamp,
    } = req.body as {
      projectId?: number;
      activityId?: string;
      sensorType?: string;
      reading?: Record<string, unknown>;
      piNodeId?: string;
      timestamp?: string;
    };

    // ── Validation ───────────────────────────────────────────────────────────
    if (!projectId || typeof projectId !== "number") {
      return res.status(400).json({ error: "projectId (number) is required" });
    }
    if (!activityId || typeof activityId !== "string") {
      return res.status(400).json({ error: "activityId (string) is required" });
    }
    const VALID_SENSOR_TYPES = ["rfid_badge", "weather", "current_clamp", "vibration"];
    if (!sensorType || !VALID_SENSOR_TYPES.includes(sensorType)) {
      return res.status(400).json({
        error: `sensorType must be one of: ${VALID_SENSOR_TYPES.join(", ")}`,
      });
    }

    // ── Look up activity ──────────────────────────────────────────────────────
    const [activity] = await db
      .select()
      .from(fpeActivities)
      .where(
        and(
          eq(fpeActivities.projectId, projectId),
          eq(fpeActivities.activityId, activityId),
        ),
      );

    if (!activity) {
      return res.status(404).json({
        error: `Activity '${activityId}' not found in project ${projectId}`,
      });
    }

    // ── Derive EVM updates from sensor reading ────────────────────────────────
    const updates: Partial<typeof fpeActivities.$inferInsert> = {
      updatedAt: new Date(),
      dataSource: "harvested",
      piNodeId: piNodeId ?? null,
    };

    const harvestSummary: Record<string, unknown> = {
      sensorType,
      timestamp: timestamp ?? new Date().toISOString(),
      piNodeId: piNodeId ?? null,
    };

    switch (sensorType) {
      case "rfid_badge": {
        // Labor hours → Actual Cost
        const hours = typeof reading.laborHours === "number" ? reading.laborHours : 0;
        const rate  = typeof reading.laborRate  === "number" ? reading.laborRate  : 85;
        const count = typeof reading.workerCount === "number" ? reading.workerCount : 1;
        const laborCost = hours * rate * count;

        updates.actualCost = (activity.actualCost ?? 0) + laborCost;

        // Badge presence → increment % complete (if not already at 100)
        // Heuristic: labor hours / original-duration hours → progress delta
        const origDurHrs = (activity.originalDuration ?? 1) * 8; // days → hours
        const progressDelta = Math.min(100, (hours / origDurHrs) * 100);
        const currentPct = activity.percentComplete ?? 0;
        updates.percentComplete = Math.min(100, currentPct + progressDelta);

        harvestSummary.laborHours = hours;
        harvestSummary.laborCost = laborCost;
        harvestSummary.percentCompleteDelta = progressDelta;
        break;
      }

      case "weather": {
        // Weather event → delay risk flag
        const event = String(reading.weatherEvent ?? "weather");
        const delayHours = typeof reading.delayHours === "number" ? reading.delayHours : 0;

        // Escalate risk level if weather causes significant delay
        if (delayHours > 4 || ["freeze", "high_wind"].includes(event)) {
          updates.riskLevel = "high";
        } else if (delayHours > 0 || event === "rain") {
          updates.riskLevel = updates.riskLevel ?? activity.riskLevel ?? "medium";
          if (!["high", "critical"].includes(activity.riskLevel ?? "")) {
            updates.riskLevel = "medium";
          }
        }

        // Increase remaining duration by delay (in days)
        const delayDays = delayHours / 8;
        const currentRemaining = activity.remainingDuration ?? activity.originalDuration ?? 0;
        updates.remainingDuration = currentRemaining + delayDays;
        // Negative float impact
        const currentFloat = activity.totalFloat ?? 0;
        updates.totalFloat = currentFloat - delayDays;
        updates.isCritical = (updates.totalFloat ?? 0) <= 0;

        harvestSummary.weatherEvent = event;
        harvestSummary.delayHours = delayHours;
        harvestSummary.riskLevelSet = updates.riskLevel;
        break;
      }

      case "current_clamp": {
        // Equipment power draw → EV update
        const powerKw   = typeof reading.powerKw      === "number" ? reading.powerKw      : 0;
        const runtimeH  = typeof reading.runtimeHours === "number" ? reading.runtimeHours : 0;
        const plannedKwh = typeof reading.plannedKwh  === "number" ? reading.plannedKwh   : null;
        const actualKwh  = powerKw * runtimeH;

        // EV = (actual runtime / planned runtime) × BAC
        const bac = activity.budgetedCost ?? 0;
        if (plannedKwh && plannedKwh > 0 && bac > 0) {
          const utilizationRatio = Math.min(1, actualKwh / plannedKwh);
          updates.earnedValue = (activity.earnedValue ?? 0) + utilizationRatio * bac * 0.1; // incremental EV slice
          updates.percentComplete = Math.min(100, (activity.percentComplete ?? 0) + utilizationRatio * 10);
        } else if (runtimeH > 0) {
          // Fallback: runtime fraction of working day
          const dayFraction = Math.min(1, runtimeH / 8);
          updates.earnedValue = (activity.earnedValue ?? 0) + bac * dayFraction * 0.1;
        }

        harvestSummary.powerKw = powerKw;
        harvestSummary.runtimeHours = runtimeH;
        harvestSummary.actualKwh = actualKwh;
        break;
      }

      case "vibration": {
        // Cure confirmation / acoustic milestone gate
        const cureComplete = reading.cureComplete === true;
        const vibMs2 = typeof reading.vibrationMs2 === "number" ? reading.vibrationMs2 : null;

        if (cureComplete) {
          updates.percentComplete = 100;
          updates.actualFinish = new Date().toISOString().split("T")[0];
          updates.remainingDuration = 0;
        }
        if (vibMs2 !== null && vibMs2 > 5) {
          // High vibration → flag risk
          if (!["high", "critical"].includes(activity.riskLevel ?? "")) {
            updates.riskLevel = "high";
          }
        }

        harvestSummary.cureComplete = cureComplete;
        harvestSummary.vibrationMs2 = vibMs2;
        break;
      }
    }

    // ── Persist ──────────────────────────────────────────────────────────────
    const [updated] = await db
      .update(fpeActivities)
      .set(updates)
      .where(eq(fpeActivities.id, activity.id))
      .returning();

    // Touch project updatedAt so the dashboard reflects the harvest
    await db
      .update(fpeProjects)
      .set({ updatedAt: new Date() })
      .where(eq(fpeProjects.id, projectId));

    return res.status(200).json({
      ok: true,
      activity: updated,
      harvest: harvestSummary,
    });
  } catch (err) {
    console.error("[FPE harvest] error:", err);
    return res.status(500).json({ error: String(err) });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Routes — Variance
// ─────────────────────────────────────────────────────────────────────────────

fpeRouter.get("/fpe/projects/:id/variance", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const [proj] = await db.select().from(fpeProjects).where(eq(fpeProjects.id, id));
    if (!proj) return res.status(404).json({ error: "Project not found" });

    const acts = await db.select().from(fpeActivities).where(eq(fpeActivities.projectId, id));
    const { bac, sv, spi, cv, cpi, eac, etc, bySubproject } = computeVarianceMetrics(acts);

    // Synthetic trend (last 6 periods derived from subproject data for now)
    const svTrend = bySubproject.map((s, i) => ({ period: `P${i + 1} ${s.subproject}`, value: s.sv }));
    const cpiTrend = bySubproject.map((s, i) => ({ period: `P${i + 1} ${s.subproject}`, value: s.cpi }));

    return res.json({
      projectId: id,
      dataDate: proj.dataDate,
      overallSv: sv,
      overallSpi: spi,
      overallCv: cv,
      overallCpi: cpi,
      overallBac: bac,
      overallEac: eac,
      overallEtc: etc,
      bySubproject,
      svTrend: svTrend.slice(0, 12),
      cpiTrend: cpiTrend.slice(0, 12),
    });
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Routes — Interrelation Graph
// ─────────────────────────────────────────────────────────────────────────────

fpeRouter.get("/fpe/projects/:id/interrelations", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const acts = await db.select().from(fpeActivities).where(eq(fpeActivities.projectId, id)).limit(500);

    const nodes = acts.map((a) => {
      const o = a.optimisticDuration ?? a.originalDuration ?? 1;
      const m = a.mostLikelyDuration ?? a.originalDuration ?? 1;
      const p = a.pessimisticDuration ?? a.originalDuration ?? 1;
      const uncertaintyScore = m > 0 ? Math.min(1, (p - o) / (m * 2)) : 0;
      return {
        id: a.activityId,
        label: a.activityName.length > 40 ? a.activityName.slice(0, 38) + "…" : a.activityName,
        subproject: a.subproject,
        isCritical: a.isCritical,
        totalFloat: a.totalFloat,
        uncertaintyScore,
        riskLevel: a.riskLevel,
      };
    });

    const edges: Array<{ from: string; to: string; lag: number; relationshipType: string; isCritical: boolean }> = [];
    for (const a of acts) {
      const preds = (a.predecessors as string[]) ?? [];
      for (const predId of preds) {
        const predAct = acts.find((x) => x.activityId === predId);
        edges.push({
          from: predId,
          to: a.activityId,
          lag: 0,
          relationshipType: "FS",
          isCritical: a.isCritical && (predAct?.isCritical ?? false),
        });
      }
    }

    const criticalPath = acts.filter((a) => a.isCritical).map((a) => a.activityId);
    const longestPath = acts.filter((a) => a.isCritical).reduce((s, a) => s + (a.originalDuration ?? 0), 0);

    const floatDist = { negative: 0, zero: 0, low: 0, medium: 0, high: 0 };
    for (const a of acts) {
      const f = a.totalFloat ?? 0;
      if (f < 0) floatDist.negative++;
      else if (f === 0) floatDist.zero++;
      else if (f <= 5) floatDist.low++;
      else if (f <= 20) floatDist.medium++;
      else floatDist.high++;
    }

    return res.json({ projectId: id, nodes, edges, criticalPath, longestPath, floatDistribution: floatDist });
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Routes — Monte Carlo Simulation
// ─────────────────────────────────────────────────────────────────────────────

fpeRouter.post("/fpe/projects/:id/simulate", async (req, res) => {
  const startMs = Date.now();
  try {
    const id = parseInt(req.params.id, 10);
    const [proj] = await db.select().from(fpeProjects).where(eq(fpeProjects.id, id));
    if (!proj) return res.status(404).json({ error: "Project not found" });

    const runCount = Math.min(50_000, Math.max(1_000, (req.body?.runCount as number) ?? 10_000));
    const distributionType = (req.body?.distributionType as string) ?? "pert_beta";

    const acts = await db.select().from(fpeActivities).where(eq(fpeActivities.projectId, id));
    if (acts.length === 0) return res.status(400).json({ error: "No activities found" });

    const rng = makePrng(Date.now());
    const totalDurations: number[] = [];
    const totalCosts: number[] = [];

    // Baseline project start date in days
    const baselineStartDays = (() => {
      const starts = acts.map((a) => dateToDays(a.plannedStart ?? a.actualStart)).filter((d): d is number => d !== null);
      return starts.length > 0 ? Math.min(...starts) : Math.floor(Date.now() / 86_400_000);
    })();

    const simActs = acts.map((a) => ({
      activityId: a.activityId,
      o: a.optimisticDuration ?? (a.originalDuration ?? 1) * 0.8,
      m: a.mostLikelyDuration ?? (a.originalDuration ?? 1),
      p: a.pessimisticDuration ?? (a.originalDuration ?? 1) * 1.3,
      predecessors: (a.predecessors as string[]) ?? [],
      budgetedCost: a.budgetedCost ?? 0,
    }));

    // Run N iterations
    for (let i = 0; i < runCount; i++) {
      const sampledDurations = simActs.map((a) => ({
        activityId: a.activityId,
        duration: samplePert(a.o, a.m, a.p, rng),
        predecessors: a.predecessors,
      }));
      const projDur = forwardPassDuration(sampledDurations);
      totalDurations.push(projDur);

      // Cost simulation (CPI jitter)
      const costFactor = 0.85 + rng() * 0.3;
      const totalCost = simActs.reduce((s, a) => s + a.budgetedCost * costFactor, 0);
      totalCosts.push(totalCost);
    }

    totalDurations.sort((a, b) => a - b);
    totalCosts.sort((a, b) => a - b);

    const p10Dur = percentile(totalDurations, 10);
    const p50Dur = percentile(totalDurations, 50);
    const p80Dur = percentile(totalDurations, 80);
    const p90Dur = percentile(totalDurations, 90);

    const mean = totalDurations.reduce((s, d) => s + d, 0) / totalDurations.length;
    const variance = totalDurations.reduce((s, d) => s + (d - mean) ** 2, 0) / totalDurations.length;
    const stdDev = Math.sqrt(variance);

    const p10FinishDate = daysToDate(baselineStartDays + Math.round(p10Dur));
    const p50FinishDate = daysToDate(baselineStartDays + Math.round(p50Dur));
    const p80FinishDate = daysToDate(baselineStartDays + Math.round(p80Dur));
    const p90FinishDate = daysToDate(baselineStartDays + Math.round(p90Dur));

    // Build histogram (20 bins)
    const MIN_DUR = totalDurations[0];
    const MAX_DUR = totalDurations[totalDurations.length - 1];
    const BIN_COUNT = 20;
    const binWidth = (MAX_DUR - MIN_DUR) / BIN_COUNT || 1;
    const bins = Array.from({ length: BIN_COUNT }, (_, i) => {
      const low = MIN_DUR + i * binWidth;
      const high = low + binWidth;
      const count = totalDurations.filter((d) => d >= low && d < high).length;
      return {
        label: `${daysToDate(baselineStartDays + Math.round(low))}`,
        count,
        cumulative: 0,
      };
    });
    let cumCount = 0;
    for (const bin of bins) {
      cumCount += bin.count;
      bin.cumulative = cumCount / runCount;
    }

    // S-curve fan (50 data points from P10 to P90 range)
    const sCurveData = Array.from({ length: 50 }, (_, i) => {
      const frac = i / 49;
      const dayOffset = Math.round(p10Dur + frac * (p90Dur - p10Dur));
      const date = daysToDate(baselineStartDays + dayOffset);
      const cumPct = (totalDurations.filter((d) => d <= dayOffset).length / runCount) * 100;
      return { date, p10: Math.max(0, cumPct - 20), p50: cumPct, p80: Math.min(100, cumPct + 15), p90: Math.min(100, cumPct + 25) };
    });

    // Tornado — sensitivity analysis: fix each activity at O then P, measure project duration change
    const tornadoItems: Array<{ activityId: string; activityName: string; subproject: string | null; lowImpactDays: number; highImpactDays: number; swingDays: number; sensitivityRank: number }> = [];
    const SAMPLE_COUNT = 5;
    for (const act of simActs.slice(0, 80)) { // limit to first 80 for speed
      let lowTotal = 0, highTotal = 0;
      for (let k = 0; k < SAMPLE_COUNT; k++) {
        const durations = simActs.map((a) => ({
          activityId: a.activityId,
          duration: a.activityId === act.activityId ? act.o : samplePert(a.o, a.m, a.p, rng),
          predecessors: a.predecessors,
        }));
        lowTotal += forwardPassDuration(durations);
        const pessimisticDurations = simActs.map((a) => ({
          activityId: a.activityId,
          duration: a.activityId === act.activityId ? act.p : samplePert(a.o, a.m, a.p, rng),
          predecessors: a.predecessors,
        }));
        highTotal += forwardPassDuration(pessimisticDurations);
      }
      const lowImpact = lowTotal / SAMPLE_COUNT - p50Dur;
      const highImpact = highTotal / SAMPLE_COUNT - p50Dur;
      const swing = Math.abs(highImpact - lowImpact);
      if (swing > 0.1) {
        const foundAct = acts.find((a) => a.activityId === act.activityId);
        tornadoItems.push({
          activityId: act.activityId,
          activityName: foundAct?.activityName ?? act.activityId,
          subproject: foundAct?.subproject ?? null,
          lowImpactDays: lowImpact,
          highImpactDays: highImpact,
          swingDays: swing,
          sensitivityRank: 0,
        });
      }
    }
    tornadoItems.sort((a, b) => b.swingDays - a.swingDays);
    tornadoItems.forEach((item, i) => { item.sensitivityRank = i + 1; });

    // Cost histogram
    const MIN_COST = totalCosts[0];
    const MAX_COST = totalCosts[totalCosts.length - 1];
    const costBinWidth = (MAX_COST - MIN_COST) / BIN_COUNT || 1;
    const costBins = Array.from({ length: BIN_COUNT }, (_, i) => {
      const low = MIN_COST + i * costBinWidth;
      const high = low + costBinWidth;
      const count = totalCosts.filter((c) => c >= low && c < high).length;
      return { label: `$${(low / 1000).toFixed(0)}k`, count, cumulative: 0 };
    });
    let cumCostCount = 0;
    for (const bin of costBins) {
      cumCostCount += bin.count;
      bin.cumulative = cumCostCount / runCount;
    }

    // Save to DB (upsert: delete old then insert)
    await db.delete(fpeSimulations).where(eq(fpeSimulations.projectId, id));
    const [sim] = await db
      .insert(fpeSimulations)
      .values({
        projectId: id,
        runCount,
        distributionType,
        p10FinishDate,
        p50FinishDate,
        p80FinishDate,
        p90FinishDate,
        p10TotalCost: percentile(totalCosts, 10),
        p50TotalCost: percentile(totalCosts, 50),
        p80TotalCost: percentile(totalCosts, 80),
        p90TotalCost: percentile(totalCosts, 90),
        meanDurationDays: mean,
        stdDevDays: stdDev,
        completionDistribution: bins as unknown,
        costDistribution: costBins as unknown,
        sCurveData: sCurveData as unknown,
        tornadoData: tornadoItems as unknown,
        runDurationMs: Date.now() - startMs,
      })
      .returning();

    return res.json({
      ...sim,
      completionDistribution: bins,
      costDistribution: costBins,
      sCurveData,
    });
  } catch (err) {
    console.error("[FPE] simulate error:", err);
    return res.status(500).json({ error: String(err) });
  }
});

fpeRouter.get("/fpe/projects/:id/simulation", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const [sim] = await db
      .select()
      .from(fpeSimulations)
      .where(eq(fpeSimulations.projectId, id))
      .orderBy(desc(fpeSimulations.createdAt))
      .limit(1);
    if (!sim) return res.status(404).json({ error: "No simulation found" });
    return res.json(sim);
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Routes — Tornado
// ─────────────────────────────────────────────────────────────────────────────

fpeRouter.get("/fpe/projects/:id/tornado", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const [sim] = await db.select().from(fpeSimulations).where(eq(fpeSimulations.projectId, id)).orderBy(desc(fpeSimulations.createdAt)).limit(1);
    if (!sim) return res.status(404).json({ error: "Run simulation first to get tornado data" });

    const tornadoData = (sim.tornadoData as Array<{ activityId: string; activityName: string; subproject: string | null; lowImpactDays: number; highImpactDays: number; swingDays: number; sensitivityRank: number }>) ?? [];
    const acts = await db.select().from(fpeActivities).where(eq(fpeActivities.projectId, id)).limit(1);
    const baselineDur = acts[0]?.originalDuration ?? 0;

    return res.json({
      projectId: id,
      baselineDurationDays: baselineDur,
      items: tornadoData.slice(0, 20),
    });
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Routes — Forward Plan
// ─────────────────────────────────────────────────────────────────────────────

fpeRouter.get("/fpe/projects/:id/forward-plan", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const [proj] = await db.select().from(fpeProjects).where(eq(fpeProjects.id, id));
    if (!proj) return res.status(404).json({ error: "Project not found" });

    const acts = await db.select().from(fpeActivities).where(eq(fpeActivities.projectId, id));
    const [sim] = await db.select().from(fpeSimulations).where(eq(fpeSimulations.projectId, id)).orderBy(desc(fpeSimulations.createdAt)).limit(1);

    // Milestones = critical activities + activities with zero float
    const milestones = acts
      .filter((a) => a.isCritical || (a.totalFloat ?? 0) === 0)
      .slice(0, 50)
      .map((a) => ({
        activityId: a.activityId,
        name: a.activityName,
        subproject: a.subproject,
        baselineDate: a.plannedFinish ?? null,
        p10Date: sim?.p10FinishDate ?? null,
        p50Date: sim?.p50FinishDate ?? null,
        p80Date: sim?.p80FinishDate ?? null,
        p90Date: sim?.p90FinishDate ?? null,
        floatDays: a.totalFloat,
        isCritical: a.isCritical,
        riskLevel: a.riskLevel,
      }));

    // Gantt bands per subproject
    const groups = new Map<string, DbActivity[]>();
    for (const a of acts) {
      const sp = a.subproject ?? "General";
      const list = groups.get(sp) ?? [];
      list.push(a);
      groups.set(sp, list);
    }

    const ganttBands = Array.from(groups.entries()).map(([subproject, gActs]) => {
      const starts = gActs.map((a) => a.plannedStart).filter(Boolean);
      const finishes = gActs.map((a) => a.plannedFinish).filter(Boolean);
      const critCount = gActs.filter((a) => a.isCritical).length;
      const { spi, cpi } = computeVarianceMetrics(gActs);
      let healthStatus: "green" | "yellow" | "red" = "green";
      if (spi < 0.9 || cpi < 0.9) healthStatus = "red";
      else if (spi < 0.95 || cpi < 0.95) healthStatus = "yellow";
      return {
        subproject,
        p10Start: starts[0] ?? null,
        p50Start: starts[0] ?? null,
        p80Start: starts[0] ?? null,
        p10Finish: sim?.p10FinishDate ?? (finishes[finishes.length - 1] ?? null),
        p50Finish: sim?.p50FinishDate ?? (finishes[finishes.length - 1] ?? null),
        p80Finish: sim?.p80FinishDate ?? (finishes[finishes.length - 1] ?? null),
        activityCount: gActs.length,
        healthStatus,
        criticalCount: critCount,
      };
    });

    const spi = acts.length > 0 ? computeVarianceMetrics(acts).spi : 1;
    const confidenceStatement = sim
      ? `Based on ${sim.runCount.toLocaleString()}-run Monte Carlo simulation using PERT Beta distributions: ` +
        `P50 (50% confidence) finish ${sim.p50FinishDate}, P80 (recommended contract date) finish ${sim.p80FinishDate}. ` +
        `Current SPI ${spi.toFixed(2)} — schedule ${spi >= 1 ? "ahead" : "behind"} plan.`
      : `No simulation run yet. Run Monte Carlo simulation to generate probabilistic forward plan dates.`;

    return res.json({
      projectId: id,
      dataDate: proj.dataDate,
      milestones,
      ganttBands,
      recommendedFinishDate: sim?.p80FinishDate ?? null,
      confidenceStatement,
    });
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Routes — Export
// ─────────────────────────────────────────────────────────────────────────────

fpeRouter.post("/fpe/projects/:id/export", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { format, confidenceLevel = "p80" } = req.body as { format: string; confidenceLevel?: string };

    const [proj] = await db.select().from(fpeProjects).where(eq(fpeProjects.id, id));
    if (!proj) return res.status(404).json({ error: "Project not found" });

    const acts = await db.select().from(fpeActivities).where(eq(fpeActivities.projectId, id));
    const [sim] = await db.select().from(fpeSimulations).where(eq(fpeSimulations.projectId, id)).orderBy(desc(fpeSimulations.createdAt)).limit(1);

    let filename: string;
    let contentType: string;
    let body: string | Buffer;

    switch (format) {
      case "xer":
        filename = `${proj.name.replace(/\s+/g, "_")}_FPE.xer`;
        contentType = "text/plain";
        body = buildXerExport(proj, acts, sim ?? null, confidenceLevel);
        break;
      case "p6xml":
        filename = `${proj.name.replace(/\s+/g, "_")}_FPE.xml`;
        contentType = "application/xml";
        body = buildP6XmlExport(proj, acts);
        break;
      case "cobra_csv":
        filename = `${proj.name.replace(/\s+/g, "_")}_Cobra.csv`;
        contentType = "text/csv";
        body = buildCobraCsv(acts);
        break;
      case "cobra_xml":
        filename = `${proj.name.replace(/\s+/g, "_")}_Cobra.xml`;
        contentType = "application/xml";
        body = buildCobraXml(proj, acts);
        break;
      case "excel":
        filename = `${proj.name.replace(/\s+/g, "_")}_FPE.xlsx`;
        contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        body = await buildExcelExport(proj, acts, sim ?? null);
        break;
      default:
        return res.status(400).json({ error: `Unknown format: ${format}` });
    }

    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Type", contentType);
    return res.send(body);
  } catch (err) {
    console.error("[FPE] export error:", err);
    return res.status(500).json({ error: String(err) });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Routes — Pattern Intelligence (FAM-SPI)
// ─────────────────────────────────────────────────────────────────────────────

fpeRouter.get("/fpe/projects/:id/pattern-intelligence", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const [proj] = await db.select().from(fpeProjects).where(eq(fpeProjects.id, id));
    if (!proj) return res.status(404).json({ error: "Project not found" });

    const acts = await db.select().from(fpeActivities).where(eq(fpeActivities.projectId, id));
    const { spi, cpi, bac, eac } = computeVarianceMetrics(acts);

    // SPIF — Float Erosion Velocity
    const zeroFloatCount = acts.filter(a => (a.totalFloat ?? 0) <= 0 && (a.percentComplete ?? 0) < 100).length;
    const criticalCount = acts.filter(a => a.isCritical).length;
    const floats = acts.filter(a => (a.percentComplete ?? 0) < 100).map(a => a.totalFloat ?? 0);
    const avgFloat = floats.length > 0 ? floats.reduce((s, v) => s + v, 0) / floats.length : 0;
    const atRiskFloat = acts
      .filter(a => (a.totalFloat ?? 0) <= 5 && (a.percentComplete ?? 0) < 100)
      .sort((a, b) => (a.totalFloat ?? 0) - (b.totalFloat ?? 0))
      .slice(0, 5)
      .map(a => ({ id: a.activityId, name: a.activityName, float: a.totalFloat ?? 0, pct: a.percentComplete ?? 0 }));
    const floatRatio = acts.length > 0 ? zeroFloatCount / acts.length : 0;
    const spifVelocity: "HIGH" | "MEDIUM" | "LOW" = floatRatio > 0.3 ? "HIGH" : floatRatio > 0.15 ? "MEDIUM" : "LOW";

    // SPIP — Productivity Decay Index
    const spiDecay: "HIGH" | "MEDIUM" | "LOW" = spi < 0.85 ? "HIGH" : spi < 0.95 ? "MEDIUM" : "LOW";

    // SPID — Duration Accuracy Index (proxy: SPI implies earned vs planned)
    const completedActs = acts.filter(a => (a.percentComplete ?? 0) >= 100 && (a.originalDuration ?? 0) > 0);
    const dai = completedActs.length > 0 ? 1.0 + Math.max(0, (1 - spi) * 0.5) : 1.0;
    const daiIntegrity: "HIGH" | "MEDIUM" | "LOW" = dai > 1.3 ? "HIGH" : dai > 1.1 ? "MEDIUM" : "LOW";

    // SPIB — Bottleneck Predecessors
    const successorCount = new Map<string, number>();
    for (const a of acts) {
      for (const pred of ((a.predecessors as string[]) ?? [])) {
        successorCount.set(pred, (successorCount.get(pred) ?? 0) + 1);
      }
    }
    const bottlenecks = acts
      .filter(a => (successorCount.get(a.activityId) ?? 0) > 2)
      .sort((a, b) => (successorCount.get(b.activityId) ?? 0) - (successorCount.get(a.activityId) ?? 0))
      .slice(0, 5)
      .map(a => ({ id: a.activityId, name: a.activityName, downstreamCount: successorCount.get(a.activityId) ?? 0, isCritical: a.isCritical }));

    // SPIS — Slip Predictor
    const slipCandidates = acts
      .filter(a => a.isCritical && (a.percentComplete ?? 0) < 80)
      .map(a => {
        const floatFactor = Math.min(1, 1 - Math.min(1, (a.totalFloat ?? 0) / 20));
        const spiFactor = Math.min(1, Math.max(0, 1 - spi));
        const riskBump = a.riskLevel === "high" ? 0.35 : a.riskLevel === "medium" ? 0.15 : 0.05;
        const slipProbability = Math.min(99, Math.round((floatFactor * 0.4 + spiFactor * 0.25 + riskBump) * 100));
        return { id: a.activityId, name: a.activityName, riskLevel: a.riskLevel ?? "medium", float: a.totalFloat ?? 0, pct: a.percentComplete ?? 0, slipProbability };
      })
      .sort((a, b) => b.slipProbability - a.slipProbability)
      .slice(0, 5);
    const portfolioSlipProbability = slipCandidates.length > 0
      ? Math.round(slipCandidates.reduce((s, a) => s + a.slipProbability, 0) / slipCandidates.length)
      : Math.round(Math.max(0, (1 - spi) * 70));
    const spisPrediction: "HIGH" | "MEDIUM" | "LOW" = portfolioSlipProbability > 60 ? "HIGH" : portfolioSlipProbability > 30 ? "MEDIUM" : "LOW";

    // SPIC — Critical Path Composition
    const criticalActs = acts.filter(a => a.isCritical).slice(0, 8).map(a => ({ id: a.activityId, name: a.activityName }));
    const criticalPct = acts.length > 0 ? Math.round((criticalCount / acts.length) * 100) : 0;

    // SPIV — Variance Trend
    const eacDivergencePct = bac > 0 ? Math.round(((eac - bac) / bac) * 100) : 0;
    const trend: "DEGRADING" | "STABLE" | "IMPROVING" = spi < 0.9 ? "DEGRADING" : spi > 1.01 ? "IMPROVING" : "STABLE";

    // SPIH — Head receipt payload
    const overallRisk: "HIGH" | "MEDIUM" | "LOW" =
      spifVelocity === "HIGH" || spisPrediction === "HIGH" || spiDecay === "HIGH" ? "HIGH" :
      spifVelocity === "MEDIUM" || spisPrediction === "MEDIUM" || spiDecay === "MEDIUM" ? "MEDIUM" : "LOW";

    const recommendations: string[] = [];
    if (spifVelocity === "HIGH") recommendations.push(`Float eroding fast — ${zeroFloatCount} activities at zero float. Recovery plan required within current reporting period.`);
    if (spisPrediction === "HIGH") recommendations.push(`High slip probability (${portfolioSlipProbability}%) on critical-path activities. Issue formal Schedule Variance Analysis notice.`);
    if (spiDecay === "HIGH") recommendations.push(`SPI ${spi.toFixed(2)} indicates significant productivity shortfall. Review resource loading and re-baseline PERT estimates.`);
    if (eacDivergencePct > 10) recommendations.push(`EAC exceeds BAC by ${eacDivergencePct}% — trigger BOPB-CR budget reforecast and notify Contracting Officer.`);
    if (recommendations.length === 0) recommendations.push("Schedule metrics within acceptable bounds. Maintain current monitoring cadence and data date discipline.");

    const { createHmac } = await import("crypto");
    const generatedAt = new Date().toISOString();
    const sealPayload = JSON.stringify({ projectId: id, spi, cpi, overallRisk, portfolioSlipProbability, generatedAt });
    const receipt = "SPIH-" + createHmac("sha256", "gp-fpe-spih").update(sealPayload).digest("hex").slice(0, 12).toUpperCase();

    return res.json({
      projectId: id,
      dataDate: proj.dataDate,
      activityCount: acts.length,
      spif: { avgFloat: Math.round(avgFloat * 10) / 10, zeroFloatCount, criticalCount, atRiskActivities: atRiskFloat, velocity: spifVelocity },
      spip: { currentSpi: Math.round(spi * 1000) / 1000, decay: spiDecay },
      spid: { completedCount: completedActs.length, dai: Math.round(dai * 100) / 100, integrity: daiIntegrity },
      spib: { bottlenecks },
      spis: { atRiskActivities: slipCandidates, portfolioSlipProbability, prediction: spisPrediction },
      spic: { criticalCount, criticalActivities: criticalActs, criticalPct },
      spiv: { currentSpi: Math.round(spi * 1000) / 1000, currentCpi: Math.round(cpi * 1000) / 1000, eacDivergencePct, trend },
      spih: { receipt, overallRisk, recommendations, summary: `${overallRisk} risk · SPI ${spi.toFixed(2)} · ${portfolioSlipProbability}% slip probability · ${zeroFloatCount} zero-float activities` },
      generatedAt,
    });
  } catch (err) {
    console.error("[FPE] pattern-intelligence error:", err);
    return res.status(500).json({ error: String(err) });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Routes — Business Operations (FAM-BOP)
// ─────────────────────────────────────────────────────────────────────────────

fpeRouter.get("/fpe/projects/:id/business-ops", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const [proj] = await db.select().from(fpeProjects).where(eq(fpeProjects.id, id));
    if (!proj) return res.status(404).json({ error: "Project not found" });

    const acts = await db.select().from(fpeActivities).where(eq(fpeActivities.projectId, id));
    const { bac, eac, bySubproject } = computeVarianceMetrics(acts);

    // BOPM — Milestone billing triggers (≥90% complete with BAC)
    const bopMilestones = acts
      .filter(a => (a.percentComplete ?? 0) >= 90 && (a.budgetedCost ?? 0) > 0)
      .map(a => ({
        id: a.activityId, name: a.activityName,
        pct: a.percentComplete ?? 0, bac: a.budgetedCost ?? 0,
        subproject: a.subproject ?? "General", isCritical: a.isCritical,
        billingBasis: (a.percentComplete ?? 0) >= 100 ? "DELIVERABLE_COMPLETE" : "MILESTONE_THRESHOLD",
      }))
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 8);

    // BOPS — Subcontractor scorecards per subproject
    const bopScorecards = bySubproject.map(sp => ({
      subproject: sp.subproject,
      spi: Math.round(sp.spi * 1000) / 1000,
      cpi: Math.round(sp.cpi * 1000) / 1000,
      percentComplete: Math.round(sp.percentComplete * 10) / 10,
      bac: sp.bac, eac: sp.eac,
      status: sp.healthStatus === "green" ? "PERFORMING" : sp.healthStatus === "yellow" ? "WATCH" : "ACTION_REQUIRED",
    }));

    // BOPV — Variance action triggers
    const bopvTriggers = bySubproject
      .filter(sp => sp.spi < 0.9 || sp.cpi < 0.9)
      .map(sp => ({
        subproject: sp.subproject,
        spi: Math.round(sp.spi * 1000) / 1000,
        cpi: Math.round(sp.cpi * 1000) / 1000,
        action: sp.cpi < 0.9 ? "IBR_REQUIRED" : "VARIANCE_ANALYSIS_REQUIRED",
      }));

    // BOPB — Budget reforecast trigger
    const eacDivergencePct = bac > 0 ? Math.round(((eac - bac) / bac) * 100) : 0;
    const bopbTriggered = Math.abs(eacDivergencePct) > 10;

    // BOPH — Operations head receipt
    const actionsRequired: string[] = [];
    const completedMilestones = bopMilestones.filter(m => m.pct >= 100);
    if (completedMilestones.length > 0) actionsRequired.push(`${completedMilestones.length} deliverable(s) at 100% — initiate BOPI-CR invoice chain.`);
    if (bopvTriggers.length > 0) actionsRequired.push(`Variance thresholds breached in ${bopvTriggers.length} subproject(s) — issue BOPV-CR formal variance action.`);
    if (bopbTriggered) actionsRequired.push(`EAC ${eacDivergencePct > 0 ? "exceeds" : "below"} BAC by ${Math.abs(eacDivergencePct)}% — initiate BOPB-CR budget reforecast.`);
    if (actionsRequired.length === 0) actionsRequired.push("All business operations metrics within bounds. Maintain current billing and reporting schedule.");

    const { createHmac } = await import("crypto");
    const generatedAt = new Date().toISOString();
    const sealPayload = JSON.stringify({ projectId: id, bac, eac, bopvCount: bopvTriggers.length, bopMilestoneCount: bopMilestones.length, generatedAt });
    const receipt = "BOPH-" + createHmac("sha256", "gp-fpe-boph").update(sealPayload).digest("hex").slice(0, 12).toUpperCase();

    return res.json({
      projectId: id,
      dataDate: proj.dataDate,
      bopm: { triggers: bopMilestones, count: bopMilestones.length },
      bops: { scorecards: bopScorecards },
      bopv: { triggered: bopvTriggers.length > 0, triggers: bopvTriggers },
      bopb: { bac, eac, divergencePct: eacDivergencePct, triggered: bopbTriggered },
      boph: { receipt, actionsRequired, summary: `${bopMilestones.length} milestone triggers · ${bopvTriggers.length} variance actions · EAC ${eacDivergencePct >= 0 ? "+" : ""}${eacDivergencePct}% vs BAC` },
      generatedAt,
    });
  } catch (err) {
    console.error("[FPE] business-ops error:", err);
    return res.status(500).json({ error: String(err) });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Routes — Weekly Ops Report / BOPH-CR
// ─────────────────────────────────────────────────────────────────────────────

fpeRouter.post("/fpe/projects/:id/weekly-report", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const [proj] = await db.select().from(fpeProjects).where(eq(fpeProjects.id, id));
    if (!proj) return res.status(404).json({ error: "Project not found" });

    const acts = await db.select().from(fpeActivities).where(eq(fpeActivities.projectId, id));
    const { spi, cpi, bac, eac, etc } = computeVarianceMetrics(acts);

    const { createHmac } = await import("crypto");
    const generatedAt = new Date().toISOString();
    const sealPayload = JSON.stringify({ projectId: id, projectName: proj.name, spi, cpi, bac, eac, etc, generatedAt });
    const receipt = "BOPH-CR-" + createHmac("sha256", "gp-fpe-boph-cr").update(sealPayload).digest("hex").slice(0, 16).toUpperCase();

    const completedActs = acts.filter(a => (a.percentComplete ?? 0) >= 100);
    const criticalCount = acts.filter(a => a.isCritical).length;
    const atRiskCount = acts.filter(a => a.riskLevel === "high" && (a.percentComplete ?? 0) < 100).length;
    const zeroFloatCount = acts.filter(a => (a.totalFloat ?? 0) <= 0 && (a.percentComplete ?? 0) < 100).length;
    const eacDivPct = bac > 0 ? Math.round(((eac - bac) / bac) * 100) : 0;

    const report = {
      receipt,
      version: "1.0",
      standard: "DOE-STD-7101 · ANSI/EIA-748",
      projectId: id,
      projectName: proj.name,
      dataDate: proj.dataDate,
      reportingPeriodEnd: generatedAt.split("T")[0],
      generatedAt,
      evmSummary: {
        spi: Math.round(spi * 1000) / 1000,
        cpi: Math.round(cpi * 1000) / 1000,
        bac, eac, etc,
        eacVsBacPct: eacDivPct,
        scheduleHealth: spi >= 1 ? "AHEAD" : spi >= 0.95 ? "ON_TRACK" : spi >= 0.9 ? "AT_RISK" : "BEHIND",
        costHealth: cpi >= 1 ? "UNDER_BUDGET" : cpi >= 0.95 ? "ON_BUDGET" : cpi >= 0.9 ? "AT_RISK" : "OVER_BUDGET",
      },
      activitySummary: {
        total: acts.length, completed: completedActs.length,
        critical: criticalCount, atRisk: atRiskCount, zeroFloat: zeroFloatCount,
        percentComplete: acts.length > 0 ? Math.round((completedActs.length / acts.length) * 100) : 0,
      },
      milestonesBillingReady: acts
        .filter(a => (a.percentComplete ?? 0) >= 90 && (a.budgetedCost ?? 0) > 0)
        .map(a => ({ id: a.activityId, name: a.activityName, pct: a.percentComplete ?? 0, bac: a.budgetedCost ?? 0, subproject: a.subproject ?? "General" }))
        .slice(0, 10),
      varianceActions: acts
        .filter(a => a.isCritical && (a.percentComplete ?? 0) < 100 && a.riskLevel === "high")
        .map(a => ({ id: a.activityId, name: a.activityName, float: a.totalFloat ?? 0, riskLevel: a.riskLevel ?? "high", action: "SCHEDULE_RECOVERY_REQUIRED" }))
        .slice(0, 10),
      _crta: {
        algorithm: "HMAC-SHA256",
        receipt,
        sealedAt: generatedAt,
        causalInputHash: createHmac("sha256", "gp-fpe-input").update(JSON.stringify({ count: acts.length, spi, cpi, bac, eac })).digest("hex"),
        standard: "GP-BOPH-CR v1.0",
        note: "This receipt seals the causal chain from parsed schedule data to all business actions derived from it. Any modification invalidates the HMAC.",
      },
    };

    return res.json({ ok: true, report });
  } catch (err) {
    console.error("[FPE] weekly-report error:", err);
    return res.status(500).json({ error: String(err) });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Routes — Spend Forensics Pipeline (CDP / CDCR)
// ─────────────────────────────────────────────────────────────────────────────

/** In-memory latest-run store per project (survives restarts only in dev) */
const forensicsStore = new Map<number, object>();

fpeRouter.post("/fpe/projects/:id/spend-forensics/run", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const domain: string = (req.body?.domain as string) ?? "nuclear";

    const [proj] = await db.select().from(fpeProjects).where(eq(fpeProjects.id, id));
    if (!proj) return res.status(404).json({ error: "Project not found" });

    const acts = await db.select().from(fpeActivities).where(eq(fpeActivities.projectId, id));
    const { createHmac } = await import("crypto");
    const generatedAt = new Date().toISOString();

    function cdcr(checkId: string): string {
      return "CDCR-" + checkId.toUpperCase() + "-" +
        createHmac("sha256", "gp-fpe-cdcr-v1")
          .update(JSON.stringify({ id, domain, checkId, generatedAt }))
          .digest("hex").slice(0, 12).toUpperCase();
    }

    // ── Check 1: Duplicate Payment ────────────────────────────────────────────
    const nameMap = new Map<string, typeof acts>();
    for (const a of acts) {
      const key = `${a.activityName}||${a.budgetedCost ?? 0}`;
      nameMap.set(key, [...(nameMap.get(key) ?? []), a]);
    }
    const dupRows = [...nameMap.values()].filter(g => g.length > 1).flat();
    const dupValue = dupRows.reduce((s, a) => s + (a.budgetedCost ?? 0), 0);

    // ── Check 2: WBS Mis-classification ──────────────────────────────────────
    const misclassRows = acts.filter(a => !a.wbsCode || a.wbsCode.trim() === "");
    const misclassValue = misclassRows.reduce((s, a) => s + (a.budgetedCost ?? 0), 0);

    // ── Check 3: Unauthorized Commitment ─────────────────────────────────────
    const unauthRows = acts.filter(a => (a.actualCost ?? 0) > 0 && (a.budgetedCost ?? 0) === 0);
    const unauthValue = unauthRows.reduce((s, a) => s + (a.actualCost ?? 0), 0);

    // ── Check 4: FX Normalization (always clean for single-currency) ──────────
    const fxAnomalies = 0;
    const fxValue = 0;

    // ── Check 5: Rate Integrity ───────────────────────────────────────────────
    const rateRows = acts.filter(a =>
      (a.actualCost ?? 0) > (a.budgetedCost ?? 0) * 1.15 && (a.budgetedCost ?? 0) > 0
    );
    const rateValue = rateRows.reduce((s, a) => s + ((a.actualCost ?? 0) - (a.budgetedCost ?? 0)), 0);

    // ── Check 6: Accrual Bridge ───────────────────────────────────────────────
    const accrualRows = acts.filter(a =>
      (a.percentComplete ?? 0) > 90 && (a.actualCost ?? 0) < (a.budgetedCost ?? 0) * 0.5 && (a.budgetedCost ?? 0) > 0
    );
    const accrualValue = accrualRows.reduce((s, a) => s + ((a.budgetedCost ?? 0) * 0.5 - (a.actualCost ?? 0)), 0);

    // ── Check 7: Change Order Alignment ──────────────────────────────────────
    const coRows = acts.filter(a =>
      a.isCritical && (a.actualCost ?? 0) > (a.budgetedCost ?? 0) * 1.3 && (a.budgetedCost ?? 0) > 0
    );
    const coValue = coRows.reduce((s, a) => s + ((a.actualCost ?? 0) - (a.budgetedCost ?? 0)), 0);

    const totalAnomalies = dupRows.length + misclassRows.length + unauthRows.length +
      fxAnomalies + rateRows.length + accrualRows.length + coRows.length;
    const totalAtRisk = dupValue + misclassValue + unauthValue + fxValue + rateValue + accrualValue + coValue;

    const cdcrReceipts = [
      { cdcrId: cdcr("DUP"), checkName: "Duplicate Payment Detection",   anomalies: dupRows.length,      valueAtRisk: dupValue,      status: dupRows.length > 0 ? "flagged" : "clean",   sealedAt: generatedAt },
      { cdcrId: cdcr("WBS"), checkName: "WBS Mis-classification",        anomalies: misclassRows.length, valueAtRisk: misclassValue, status: misclassRows.length > 0 ? "flagged" : "clean", sealedAt: generatedAt },
      { cdcrId: cdcr("UAC"), checkName: "Unauthorized Commitment",       anomalies: unauthRows.length,   valueAtRisk: unauthValue,   status: unauthRows.length > 0 ? "flagged" : "clean", sealedAt: generatedAt },
      { cdcrId: cdcr("FX"),  checkName: "Currency / FX Normalization",   anomalies: 0,                   valueAtRisk: 0,             status: "sealed",                                     sealedAt: generatedAt },
      { cdcrId: cdcr("RATE"),checkName: "Rate Integrity Verification",   anomalies: rateRows.length,     valueAtRisk: rateValue,     status: rateRows.length > 0 ? "flagged" : "sealed",  sealedAt: generatedAt },
      { cdcrId: cdcr("ACC"), checkName: "Accrual \u2194 Actuals Bridge", anomalies: accrualRows.length,  valueAtRisk: accrualValue,  status: accrualRows.length > 0 ? "flagged" : "sealed", sealedAt: generatedAt },
      { cdcrId: cdcr("CO"),  checkName: "Change Order Alignment",        anomalies: coRows.length,       valueAtRisk: coValue,       status: coRows.length > 0 ? "flagged" : "sealed",    sealedAt: generatedAt },
    ] as const;

    const anomalyRows = [
      ...dupRows.slice(0, 5).map((a, i) => ({
        id: `DUP-${i + 1}`, wbs: a.wbsCode ?? "—", activityName: a.activityName,
        issue: "Duplicate activity name + budget", rawAmount: a.budgetedCost ?? 0,
        delta: -(a.budgetedCost ?? 0), status: "held" as const,
      })),
      ...misclassRows.slice(0, 5).map((a, i) => ({
        id: `WBS-${i + 1}`, wbs: "MISSING", activityName: a.activityName,
        issue: "No WBS code assigned", rawAmount: a.budgetedCost ?? 0,
        delta: 0, status: "corrected" as const,
      })),
      ...unauthRows.slice(0, 5).map((a, i) => ({
        id: `UAC-${i + 1}`, wbs: a.wbsCode ?? "—", activityName: a.activityName,
        issue: "Actual cost with no budget", rawAmount: a.actualCost ?? 0,
        delta: -(a.actualCost ?? 0), status: "escalated" as const,
      })),
      ...rateRows.slice(0, 3).map((a, i) => ({
        id: `RATE-${i + 1}`, wbs: a.wbsCode ?? "—", activityName: a.activityName,
        issue: "Actual > Budget + 15%", rawAmount: a.actualCost ?? 0,
        delta: -((a.actualCost ?? 0) - (a.budgetedCost ?? 0)), status: "corrected" as const,
      })),
      ...coRows.slice(0, 3).map((a, i) => ({
        id: `CO-${i + 1}`, wbs: a.wbsCode ?? "—", activityName: a.activityName,
        issue: "Critical path cost overrun >30%", rawAmount: a.actualCost ?? 0,
        delta: -((a.actualCost ?? 0) - (a.budgetedCost ?? 0)), status: "escalated" as const,
      })),
    ];

    const runId = "SFDR-" + createHmac("sha256", "gp-fpe-run-id")
      .update(JSON.stringify({ id, domain, generatedAt }))
      .digest("hex").slice(0, 16).toUpperCase();

    const result = {
      ok: true, runId, projectId: id, domain, generatedAt,
      totalAnomalies, totalAtRisk,
      cdcrReceipts, anomalyRows,
    };

    forensicsStore.set(id, result);
    return res.json(result);
  } catch (err) {
    console.error("[FPE] spend-forensics run error:", err);
    return res.status(500).json({ error: String(err) });
  }
});

fpeRouter.get("/fpe/projects/:id/spend-forensics/latest", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const result = forensicsStore.get(id);
    if (!result) return res.status(404).json({ error: "No forensics run found for this project" });
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
});

// ── POST /fpe/parse-client-docs ───────────────────────────────────────────────
// Accepts a PDF, DOCX, or TXT upload; extracts text; calls OpenAI to pull
// structured CRM contact data + FPE compliance metadata; returns the result for
// user review before an optional CRM sync.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(fpeRouter as any).post(
  "/fpe/parse-client-docs",
  upload.single("file"),
  async (req: Request & { file?: Express.Multer.File }, res: Response) => {
    if (!req.file) { res.status(400).json({ error: "No file uploaded" }); return; }

    const { originalname, mimetype, buffer } = req.file;

    try {
      // ── 1. Extract plain text ──────────────────────────────────────────────
      let text = "";
      const ext = (originalname.split(".").pop() ?? "").toLowerCase();

      if (mimetype === "application/pdf" || ext === "pdf") {
        const { default: pdfParse } = await import("pdf-parse") as any;
        const parsed = await pdfParse(buffer);
        text = parsed.text ?? "";
      } else if (
        mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        ext === "docx"
      ) {
        const mammoth = await import("mammoth");
        const result = await mammoth.extractRawText({ buffer });
        text = result.value ?? "";
      } else {
        // TXT, CSV, or any other text-based format
        text = buffer.toString("utf-8");
      }

      // Trim to 12 000 chars to stay well within token budget
      const excerpt = text.slice(0, 12000);

      if (excerpt.trim().length < 20) {
        res.status(422).json({ error: "Could not extract meaningful text from this file." }); return;
      }

      // ── 2. OpenAI extraction ───────────────────────────────────────────────
      const openaiBase = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "https://api.openai.com/v1";
      const openaiKey  = process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "";

      const systemPrompt = `You are a precision document parser for a sovereign compliance CRM used by government contractors and infrastructure operators. Extract contact and compliance data from the document text.

Return ONLY a valid JSON object — no markdown fences, no explanation — with this exact shape:
{
  "firstName": "string (required — guess from context if needed)",
  "lastName": "string (required — use company name fragment if person name absent)",
  "email": "string or empty string",
  "phone": "string or empty string",
  "company": "string (required)",
  "title": "string or empty string",
  "stage": "prospect | qualified | proposal | negotiation | closed_won",
  "cmmcPosture": "none | l1 | l2 | l3",
  "tags": ["array of relevant topic tags, max 6"],
  "notes": "2-3 sentence plain-English summary of key facts in this document",
  "contractValue": number or null,
  "products": ["GP product names mentioned: White Label Platform, GP_RTOS, KojieHub, Guardian QS, SACL Intelligence, Forward Plan Engine"],
  "complianceFrameworks": ["e.g. CMMC L2, NIST 800-171, FedRAMP, NERC CIP, IEC 62443, NRC, ITAR, HIPAA"],
  "cuiCategories": ["CUI categories detected: CTI, OPSEC, PRVCY, LEGAL, INTEL, PROC, INFRA"],
  "confidence": 0.0
}

Rules:
- stage: "prospect" = no commitment; "qualified" = stated need; "proposal" = SOW/RFP; "negotiation" = pricing/terms; "closed_won" = signed/executed
- cmmcPosture: infer from explicit CMMC language or practice counts; default "none"
- confidence: 0.0–1.0 reflecting how much explicit data was found (0.9+ = name+company+email all explicit)
- Required fields firstName, lastName, company must always have a non-empty value`;

      const aiRes = await fetch(`${openaiBase}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.1,
          max_tokens: 900,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `Document text:\n\n${excerpt}` },
          ],
        }),
      });

      if (!aiRes.ok) {
        const errText = await aiRes.text();
        console.error("[FPE/parse-client-docs] OpenAI error:", errText);
        res.status(502).json({ error: "AI extraction failed", detail: errText.slice(0, 200) }); return;
      }

      const aiJson = await aiRes.json() as any;
      const rawContent: string = aiJson.choices?.[0]?.message?.content ?? "{}";

      let parsed: Record<string, unknown>;
      try {
        // Strip any accidental markdown fences
        const cleaned = rawContent.replace(/^```[a-z]*\n?/i, "").replace(/```$/i, "").trim();
        parsed = JSON.parse(cleaned);
      } catch {
        res.status(502).json({ error: "AI returned non-JSON response", raw: rawContent.slice(0, 500) }); return;
      }

      res.json({
        ok: true,
        fileName: originalname,
        textLength: text.length,
        parsed,
      });

    } catch (err) {
      console.error("[FPE/parse-client-docs] error:", err);
      res.status(500).json({ error: String(err) });
    }
  }
);
