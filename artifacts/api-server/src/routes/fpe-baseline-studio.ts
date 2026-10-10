/**
 * FAM-FBS — Forward Plan Baseline Studio
 *
 * AI-assisted baseline authoring from historical project data:
 *   1. Upload a completed building baseline (Excel, CSV, P6 XER, MSP XML)
 *   2. Index lessons into the FDA corpus — trains the offline (Ollama) model
 *   3. Generate a date-sequenced future schedule with AI-calibrated durations + costs
 *   4. Generate a draft next-project baseline from historical actuals
 *   5. Lessons-learned Q&A (RAG-assisted when local model is active)
 *   6. AI risk register ranked by historical evidence
 *   7. Full document store — save, view, edit, delete every generated output
 *
 * Offline-first: all AI calls route through resolveOpenAICompatEndpoint so they
 * work against Ollama/LM Studio with AI_PROVIDER_DEFAULT=local.
 *
 * Tables (runtime-bootstrapped):
 *   fpe_bs_baselines  — one row per uploaded completed project
 *   fpe_bs_generated  — AI-generated next baselines (regeneratable)
 *   fpe_bs_risks      — AI risk registers (regeneratable)
 *   fpe_bs_qa         — lessons-learned Q&A history
 *   fpe_bs_documents  — document store (view / edit / delete)
 */

import { Router }            from "express";
import multer                from "multer";
import { isCobraFilename, parseCobraBackup } from "../services/cobraBackup.js";
import { pool }              from "@workspace/db";
import { requireAuth }       from "../middleware/security.js";
import { loadSpreadsheet, worksheetToObjects } from "../lib/spreadsheet.js";
import {
  resolveOpenAICompatEndpoint,
  adaptChatBodyForEndpoint,
  extractJsonObject,
  resolveLocalTimeoutMs,
} from "../lib/localAiConfig.js";

// ─── types ────────────────────────────────────────────────────────────────────

interface ParsedActivity {
  id:                    string;
  name:                  string;
  wbs:                   string | null;
  planned_duration_days: number;
  actual_duration_days:  number | null;
  planned_start:         string | null;
  planned_finish:        string | null;
  actual_start:          string | null;
  actual_finish:         string | null;
  planned_cost:          number;
  actual_cost:           number | null;
  complete_pct:          number;
  float_days:            number | null;
}

interface ProjectPattern {
  project_name:                string;
  total_activities:            number;
  total_planned_duration_days: number;
  total_actual_duration_days:  number | null;
  total_planned_cost:          number;
  total_actual_cost:           number | null;
  avg_duration_variance_pct:   number | null;
  avg_cost_variance_pct:       number | null;
  spi:                         number | null;
  cpi:                         number | null;
  activities:                  ParsedActivity[];
}

// ─── pattern computation ──────────────────────────────────────────────────────

function computePattern(name: string, activities: ParsedActivity[]): ProjectPattern {
  const totalPlanned     = activities.reduce((s, a) => s + a.planned_duration_days, 0);
  const hasActual        = activities.filter(a => a.actual_duration_days != null);
  const totalActual      = hasActual.reduce((s, a) => s + (a.actual_duration_days ?? 0), 0);
  const totalPlannedCost = activities.reduce((s, a) => s + a.planned_cost, 0);
  const hasCostActual    = activities.filter(a => a.actual_cost != null && a.planned_cost > 0);
  const totalActualCost  = hasCostActual.reduce((s, a) => s + (a.actual_cost ?? 0), 0);
  const durVars = activities
    .filter(a => a.actual_duration_days != null && a.planned_duration_days > 0)
    .map(a => ((a.actual_duration_days! - a.planned_duration_days) / a.planned_duration_days) * 100);
  const avgDurVar  = durVars.length  ? durVars.reduce((s, v) => s + v, 0) / durVars.length : null;
  const costVars   = hasCostActual.map(a => ((a.actual_cost! - a.planned_cost) / a.planned_cost) * 100);
  const avgCostVar = costVars.length ? costVars.reduce((s, v) => s + v, 0) / costVars.length : null;
  const spi = totalPlanned > 0 && totalActual > 0 ? totalPlanned / totalActual : null;
  const cpi = totalPlannedCost > 0 && totalActualCost > 0 ? totalPlannedCost / totalActualCost : null;
  return {
    project_name: name, total_activities: activities.length,
    total_planned_duration_days: totalPlanned,
    total_actual_duration_days:  hasActual.length ? totalActual : null,
    total_planned_cost: totalPlannedCost,
    total_actual_cost:  hasCostActual.length ? totalActualCost : null,
    avg_duration_variance_pct: avgDurVar, avg_cost_variance_pct: avgCostVar,
    spi, cpi, activities,
  };
}

// ─── parsers ──────────────────────────────────────────────────────────────────

function parseP6Xer(content: string): ProjectPattern {
  type XerRows = { fields: string[]; rows: Record<string, string>[] };
  const tables: Record<string, XerRows> = {};
  let cur = "";
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (line.startsWith("%T ")) { cur = line.slice(3).trim(); tables[cur] = { fields: [], rows: [] }; }
    else if (line.startsWith("%F ") && tables[cur]) tables[cur].fields = line.slice(3).split("\t").map(f => f.trim());
    else if (line.startsWith("%R ") && tables[cur]?.fields.length) {
      const vals = line.slice(3).split("\t"); const row: Record<string, string> = {};
      tables[cur].fields.forEach((f, i) => { row[f] = vals[i]?.trim() ?? ""; });
      tables[cur].rows.push(row);
    }
  }
  const projRow  = tables["PROJECT"]?.rows[0] ?? {};
  const taskRows = tables["TASK"]?.rows ?? [];
  const rsrcRows = tables["TASKRSRC"]?.rows ?? [];
  const costMap: Record<string, { p: number; a: number }> = {};
  for (const r of rsrcRows) {
    const tid = r["task_id"] ?? "";
    if (!costMap[tid]) costMap[tid] = { p: 0, a: 0 };
    costMap[tid].p += parseFloat(r["target_cost"] ?? "0") || 0;
    costMap[tid].a += parseFloat(r["act_reg_cost"] ?? "0") || 0;
  }
  const activities: ParsedActivity[] = taskRows.map((t, i) => {
    const pH = parseFloat(t["target_drtn_hr_cnt"] ?? "0") || 0;
    const aH = t["act_drtn_hr_cnt"] !== "" ? (parseFloat(t["act_drtn_hr_cnt"]) || null) : null;
    const c  = costMap[t["task_id"] ?? ""] ?? { p: 0, a: 0 };
    return {
      id: t["task_id"] ?? String(i), name: t["task_name"] ?? "", wbs: t["task_code"] || null,
      planned_duration_days: pH / 8, actual_duration_days: aH != null ? aH / 8 : null,
      planned_start: t["target_start_date"] || null, planned_finish: t["target_end_date"] || null,
      actual_start: t["act_start_date"] || null, actual_finish: t["act_end_date"] || null,
      planned_cost: c.p, actual_cost: c.a > 0 ? c.a : null,
      complete_pct: parseFloat(t["phys_complete_pct"] ?? "0") || 0,
      float_days: t["total_float_hr_cnt"] ? (parseFloat(t["total_float_hr_cnt"]) / 8 || null) : null,
    };
  });
  return computePattern(projRow["proj_short_name"] ?? projRow["proj_id"] ?? "P6 Project", activities);
}

function parseMspXml(content: string): ProjectPattern {
  const extractAll = (xml: string, tag: string) => {
    const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "gi");
    const out: string[] = []; let m: RegExpExecArray | null;
    while ((m = re.exec(xml)) !== null) out.push(m[1]);
    return out;
  };
  const extractOne = (xml: string, tag: string) => {
    const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i").exec(xml);
    return m ? m[1].trim() : "";
  };
  const parseDur = (d: string) => {
    if (!d) return 0;
    const dm = /P(\d+(?:\.\d+)?)D/i.exec(d); if (dm) return parseFloat(dm[1]);
    const hm = /T(\d+(?:\.\d+)?)H/i.exec(d); if (hm) return parseFloat(hm[1]) / 8;
    return parseFloat(d) / 480 || 0;
  };
  const taskBlocks = extractAll(content, "Task");
  const projName   = extractOne(content, "Title") || extractOne(content, "Name") || "MSP Project";
  const activities: ParsedActivity[] = taskBlocks.map((t, i) => ({
    id: extractOne(t, "UID") || String(i), name: extractOne(t, "Name"),
    wbs: extractOne(t, "WBS") || null,
    planned_duration_days: parseDur(extractOne(t, "Duration")),
    actual_duration_days:  extractOne(t, "ActualDuration") ? parseDur(extractOne(t, "ActualDuration")) : null,
    planned_start: extractOne(t, "Start") || null, planned_finish: extractOne(t, "Finish") || null,
    actual_start: extractOne(t, "ActualStart") || null, actual_finish: extractOne(t, "ActualFinish") || null,
    planned_cost: parseFloat(extractOne(t, "Cost")) || 0,
    actual_cost: parseFloat(extractOne(t, "ActualCost")) || null,
    complete_pct: parseFloat(extractOne(t, "PercentComplete")) || 0,
    float_days: parseFloat(extractOne(t, "TotalSlack")) / 480 || null,
  }));
  return computePattern(projName, activities.filter(a => a.name));
}

async function parseXlsx(buffer: Buffer): Promise<ProjectPattern> {
  const wb = await loadSpreadsheet(buffer);
  const sheet = wb.worksheets[0];
  if (!sheet) return computePattern("Excel Project", []);
  const sName = sheet.name;
  const rows = worksheetToObjects(sheet);
  if (!rows.length) return computePattern("Excel Project", []);
  const projName = wb.title || sName || "Excel Project";
  const col = (row: Record<string, unknown>, keys: string[]): string => {
    for (const k of keys) {
      const v = Object.entries(row).find(([rk]) => rk.toLowerCase().includes(k.toLowerCase()));
      if (v && v[1] !== "" && v[1] != null) return String(v[1]);
    }
    return "";
  };
  const activities: ParsedActivity[] = rows.map((row, i) => {
    const pDur = parseFloat(col(row, ["planned duration","duration","baseline duration"])) || 0;
    const aDurRaw = col(row, ["actual duration","actual dur"]);
    return {
      id: col(row, ["id","activity id","task id"]) || String(i),
      name: col(row, ["name","activity name","task name","description"]) || `Row ${i}`,
      wbs: col(row, ["wbs","wbs code"]) || null,
      planned_duration_days: pDur, actual_duration_days: aDurRaw ? (parseFloat(aDurRaw) || null) : null,
      planned_start: col(row, ["planned start","start","baseline start"]) || null,
      planned_finish: col(row, ["planned finish","finish","baseline finish"]) || null,
      actual_start: col(row, ["actual start"]) || null, actual_finish: col(row, ["actual finish"]) || null,
      planned_cost: parseFloat(col(row, ["planned cost","budget","baseline cost"])) || 0,
      actual_cost:  parseFloat(col(row, ["actual cost","actual expenditure","spent"])) || null,
      complete_pct: parseFloat(col(row, ["complete","% complete","pct complete"])) || 0,
      float_days:   parseFloat(col(row, ["float","total float","slack"])) || null,
    };
  }).filter(a => a.name && a.name !== "Row 0");
  return computePattern(projName, activities);
}

function parseCsv(content: string): ProjectPattern {
  const lines = content.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return computePattern("CSV Project", []);
  const headers = lines[0].split(/,|\t/).map(h => h.trim().toLowerCase().replace(/^"|"$/g, ""));
  const col = (row: string[], keys: string[]): string => {
    for (const k of keys) {
      const idx = headers.findIndex(h => h.includes(k));
      if (idx >= 0 && row[idx]) return row[idx].replace(/^"|"$/g, "").trim();
    }
    return "";
  };
  const activities: ParsedActivity[] = lines.slice(1).map((line, i) => {
    const row = line.split(/,|\t/);
    return {
      id: col(row, ["id","activity id","task id"]) || String(i),
      name: col(row, ["name","activity name","task name","description"]) || `Row ${i}`,
      wbs: col(row, ["wbs"]) || null,
      planned_duration_days: parseFloat(col(row, ["planned duration","duration","baseline duration"])) || 0,
      actual_duration_days: col(row, ["actual duration","actual dur"]) ? (parseFloat(col(row, ["actual duration","actual dur"])) || null) : null,
      planned_start: col(row, ["planned start","start"]) || null,
      planned_finish: col(row, ["planned finish","finish"]) || null,
      actual_start: col(row, ["actual start"]) || null, actual_finish: col(row, ["actual finish"]) || null,
      planned_cost: parseFloat(col(row, ["planned cost","budget","cost"])) || 0,
      actual_cost:  parseFloat(col(row, ["actual cost","actual expenditure"])) || null,
      complete_pct: parseFloat(col(row, ["complete","% complete"])) || 0,
      float_days:   parseFloat(col(row, ["float","slack"])) || null,
    };
  }).filter(a => a.name && a.name !== "Row 0");
  return computePattern("CSV Project", activities);
}

// ─── AI helper (local/hosted routing) ────────────────────────────────────────

async function oaiJson<T>(systemPrompt: string, userContent: string, maxTokens = 4096): Promise<T> {
  const ep = resolveOpenAICompatEndpoint();
  if (!ep.apiKey && !ep.isLocal) throw new Error("AI_INTEGRATIONS_OPENAI_API_KEY not configured");
  const bodyBase: Record<string, unknown> = {
    model: ep.model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user",   content: userContent  },
    ],
    response_format: { type: "json_object" },
    max_tokens: maxTokens,
  };
  const body = adaptChatBodyForEndpoint(bodyBase, ep);
  const timeout = ep.isLocal ? resolveLocalTimeoutMs(120_000) : 90_000;
  const res = await fetch(`${ep.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${ep.apiKey}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`AI error ${res.status}: ${t.slice(0, 300)}`);
  }
  const j = await res.json() as { choices: Array<{ message: { content: string } }> };
  return extractJsonObject(j.choices[0].message.content) as T;
}

// ─── AI: generate next baseline ──────────────────────────────────────────────

const GENERATE_SYSTEM = `You are a senior project controls engineer specialising in building construction.
Given COMPLETED project activity-level data — planned vs actual durations and costs — produce a recommended
baseline for the NEXT similar building project. Apply lessons from actuals: where activities ran long or
over budget, adjust upward; where they came in under, note it.

Return ONLY valid JSON with this exact shape (no markdown, no extra keys):
{
  "project_name": string,
  "total_recommended_duration_days": number,
  "total_recommended_cost": number,
  "schedule_confidence": number,
  "cost_confidence": number,
  "overall_spi_applied": number,
  "overall_cpi_applied": number,
  "activities": [
    {
      "sequence": number, "name": string, "wbs": string,
      "recommended_duration_days": number, "recommended_cost": number,
      "historical_planned_duration_days": number, "historical_actual_duration_days": number|null,
      "historical_planned_cost": number, "historical_actual_cost": number|null,
      "duration_adj_pct": number, "cost_adj_pct": number,
      "adjustment_reason": string, "confidence": number,
      "risk_flag": "low"|"medium"|"high"
    }
  ],
  "key_adjustments": [string],
  "cost_savings_opportunities": [string],
  "analysis_notes": string
}`;

async function generateNextBaseline(pattern: ProjectPattern): Promise<Record<string, unknown>> {
  const summary = {
    project_name: pattern.project_name,
    total_activities: pattern.total_activities,
    total_planned_days: Math.round(pattern.total_planned_duration_days),
    total_actual_days: pattern.total_actual_duration_days != null ? Math.round(pattern.total_actual_duration_days) : null,
    total_planned_cost: Math.round(pattern.total_planned_cost),
    total_actual_cost:  pattern.total_actual_cost != null ? Math.round(pattern.total_actual_cost) : null,
    spi: pattern.spi?.toFixed(3) ?? null, cpi: pattern.cpi?.toFixed(3) ?? null,
    avg_schedule_overrun: pattern.avg_duration_variance_pct != null ? `${pattern.avg_duration_variance_pct.toFixed(1)}%` : null,
    avg_cost_overrun:     pattern.avg_cost_variance_pct     != null ? `${pattern.avg_cost_variance_pct.toFixed(1)}%`     : null,
    activities: pattern.activities.slice(0, 60).map(a => ({
      name: a.name, wbs: a.wbs, planned_days: Math.round(a.planned_duration_days),
      actual_days: a.actual_duration_days != null ? Math.round(a.actual_duration_days) : null,
      planned_cost: Math.round(a.planned_cost),
      actual_cost: a.actual_cost != null ? Math.round(a.actual_cost) : null,
      complete_pct: a.complete_pct, float_days: a.float_days,
    })),
  };
  return oaiJson<Record<string, unknown>>(GENERATE_SYSTEM, JSON.stringify(summary, null, 2), 4096);
}

// ─── AI: generate future schedule (date-sequenced) ───────────────────────────

const SCHEDULE_SYSTEM = `You are a senior construction planner. Given a completed building project's
historical activity data and a requested project start date, produce a FULLY DATE-SEQUENCED schedule
for the NEXT similar project. Apply lessons from the historical data to calibrate durations.

Group activities into logical construction phases. Assign predecessor relationships and compute
start/end dates for every activity, respecting dependencies. Identify the critical path.

Return ONLY valid JSON (no markdown, no extra keys):
{
  "schedule_name": string,
  "project_type": string,
  "project_start_date": string,
  "project_end_date": string,
  "total_duration_days": number,
  "total_budget": number,
  "critical_path_length_days": number,
  "schedule_confidence": number,
  "phases": [
    {
      "phase_id": string, "phase_name": string,
      "start_date": string, "end_date": string,
      "duration_days": number, "budget": number,
      "activity_count": number
    }
  ],
  "activities": [
    {
      "id": string, "name": string, "wbs": string,
      "phase_id": string,
      "predecessors": [string],
      "start_date": string, "end_date": string,
      "duration_days": number, "resource_type": string,
      "cost_budget": number, "is_critical": boolean,
      "float_days": number,
      "lessons_applied": string
    }
  ],
  "milestones": [
    { "name": string, "date": string, "description": string, "is_critical": boolean }
  ],
  "lessons_incorporated": [string],
  "schedule_notes": string
}
Limit to 30 activities max. schedule_confidence is 0-1. Dates must be ISO 8601 (YYYY-MM-DD).`;

async function generateSchedule(
  pattern: ProjectPattern,
  projectStartDate: string,
  projectType: string,
): Promise<Record<string, unknown>> {
  const context = {
    project_type: projectType,
    project_start_date: projectStartDate,
    historical_project: pattern.project_name,
    total_planned_days: Math.round(pattern.total_planned_duration_days),
    total_actual_days:  pattern.total_actual_duration_days != null ? Math.round(pattern.total_actual_duration_days) : null,
    total_planned_cost: Math.round(pattern.total_planned_cost),
    total_actual_cost:  pattern.total_actual_cost != null ? Math.round(pattern.total_actual_cost) : null,
    spi: pattern.spi, cpi: pattern.cpi,
    avg_schedule_overrun_pct: pattern.avg_duration_variance_pct,
    avg_cost_overrun_pct:     pattern.avg_cost_variance_pct,
    key_overruns: pattern.activities
      .filter(a => a.actual_duration_days != null && a.planned_duration_days > 0 &&
        (a.actual_duration_days - a.planned_duration_days) / a.planned_duration_days > 0.1)
      .sort((a, b) =>
        ((b.actual_duration_days! - b.planned_duration_days) / b.planned_duration_days) -
        ((a.actual_duration_days! - a.planned_duration_days) / a.planned_duration_days)
      ).slice(0, 15).map(a => ({
        name: a.name, wbs: a.wbs,
        planned: Math.round(a.planned_duration_days), actual: Math.round(a.actual_duration_days!),
        overrun_pct: Math.round(((a.actual_duration_days! - a.planned_duration_days) / a.planned_duration_days) * 100),
        float_days: a.float_days,
      })),
    cost_overruns: pattern.activities
      .filter(a => a.actual_cost != null && a.planned_cost > 0 &&
        (a.actual_cost - a.planned_cost) / a.planned_cost > 0.1)
      .sort((a, b) =>
        ((b.actual_cost! - b.planned_cost) / b.planned_cost) -
        ((a.actual_cost! - a.planned_cost) / a.planned_cost)
      ).slice(0, 10).map(a => ({
        name: a.name, planned_cost: Math.round(a.planned_cost), actual_cost: Math.round(a.actual_cost!),
        overrun_pct: Math.round(((a.actual_cost! - a.planned_cost) / a.planned_cost) * 100),
      })),
    all_activities: pattern.activities.slice(0, 40).map(a => ({
      name: a.name, wbs: a.wbs, planned_days: Math.round(a.planned_duration_days),
      actual_days: a.actual_duration_days != null ? Math.round(a.actual_duration_days) : null,
      planned_cost: Math.round(a.planned_cost),
    })),
  };
  return oaiJson<Record<string, unknown>>(SCHEDULE_SYSTEM, JSON.stringify(context, null, 2), 5000);
}

// ─── AI: lessons-learned Q&A ─────────────────────────────────────────────────

const QA_SYSTEM = `You are a project controls analyst with full visibility into a completed building project.
Answer the user's question using the project data: planned vs actual durations, costs, variances, dates.
Cite specific activities and numbers.

Return ONLY valid JSON:
{
  "answer": string,
  "evidence": [string],
  "confidence": number,
  "recommended_actions": [string]
}
confidence is 0-1. No markdown, no extra keys.`;

async function askLessonsLearned(pattern: ProjectPattern, question: string): Promise<Record<string, unknown>> {
  const context = {
    project: pattern.project_name, spi: pattern.spi, cpi: pattern.cpi,
    avg_schedule_overrun_pct: pattern.avg_duration_variance_pct,
    avg_cost_overrun_pct: pattern.avg_cost_variance_pct,
    total_planned_days: pattern.total_planned_duration_days,
    total_actual_days: pattern.total_actual_duration_days,
    total_planned_cost: pattern.total_planned_cost,
    total_actual_cost: pattern.total_actual_cost,
    activities: pattern.activities.map(a => ({
      name: a.name, wbs: a.wbs,
      planned_days: Math.round(a.planned_duration_days),
      actual_days: a.actual_duration_days != null ? Math.round(a.actual_duration_days) : null,
      planned_cost: Math.round(a.planned_cost),
      actual_cost: a.actual_cost != null ? Math.round(a.actual_cost) : null,
      complete_pct: a.complete_pct, float_days: a.float_days,
    })),
  };
  return oaiJson<Record<string, unknown>>(
    QA_SYSTEM,
    `Project data:\n${JSON.stringify(context, null, 2)}\n\nQuestion: ${question}`,
    2048,
  );
}

// ─── AI: risk register ───────────────────────────────────────────────────────

const RISK_SYSTEM = `You are a construction project risk expert. Given historical actuals from a completed
building project, identify the top risks for the NEXT similar project.
Focus on patterns: activities that overran, cost codes that blew out, zero-float activities that slipped.

Return ONLY valid JSON:
{
  "risks": [
    {
      "risk_id": string, "category": "Schedule"|"Cost"|"Resource"|"Procurement"|"Regulatory"|"Safety"|"Quality",
      "title": string, "description": string,
      "probability": "Low"|"Medium"|"High",
      "impact_schedule_days": number, "impact_cost_pct": number,
      "early_warning_signs": [string], "mitigation": string, "contingency": string,
      "historical_evidence": string
    }
  ],
  "top_cost_drivers": [string], "top_schedule_drivers": [string], "register_notes": string
}
Generate 8-12 risks. impact_cost_pct = % of total project cost.`;

async function generateRiskRegister(pattern: ProjectPattern): Promise<Record<string, unknown>> {
  const overrunActivities = pattern.activities
    .filter(a => a.actual_duration_days != null && a.planned_duration_days > 0 &&
      (a.actual_duration_days - a.planned_duration_days) / a.planned_duration_days > 0.1)
    .sort((a, b) =>
      ((b.actual_duration_days! - b.planned_duration_days) / b.planned_duration_days) -
      ((a.actual_duration_days! - a.planned_duration_days) / a.planned_duration_days)
    ).slice(0, 20);
  const costOverrunActivities = pattern.activities
    .filter(a => a.actual_cost != null && a.planned_cost > 0 &&
      (a.actual_cost - a.planned_cost) / a.planned_cost > 0.1)
    .sort((a, b) =>
      ((b.actual_cost! - b.planned_cost) / b.planned_cost) -
      ((a.actual_cost! - a.planned_cost) / a.planned_cost)
    ).slice(0, 20);
  const zeroFloatOverruns = pattern.activities
    .filter(a => (a.float_days ?? 99) <= 0 && a.actual_duration_days != null &&
      a.actual_duration_days > a.planned_duration_days).slice(0, 10);
  const context = {
    project: pattern.project_name, spi: pattern.spi, cpi: pattern.cpi,
    avg_schedule_overrun_pct: pattern.avg_duration_variance_pct,
    avg_cost_overrun_pct: pattern.avg_cost_variance_pct,
    total_planned_cost: pattern.total_planned_cost,
    schedule_overrun_activities: overrunActivities.map(a => ({
      name: a.name, planned_days: Math.round(a.planned_duration_days),
      actual_days: Math.round(a.actual_duration_days!),
      overrun_pct: Math.round(((a.actual_duration_days! - a.planned_duration_days) / a.planned_duration_days) * 100),
    })),
    cost_overrun_activities: costOverrunActivities.map(a => ({
      name: a.name, planned_cost: Math.round(a.planned_cost), actual_cost: Math.round(a.actual_cost!),
      overrun_pct: Math.round(((a.actual_cost! - a.planned_cost) / a.planned_cost) * 100),
    })),
    zero_float_slipped: zeroFloatOverruns.map(a => ({
      name: a.name, planned_days: Math.round(a.planned_duration_days),
      actual_days: Math.round(a.actual_duration_days!),
    })),
  };
  return oaiJson<Record<string, unknown>>(RISK_SYSTEM, JSON.stringify(context, null, 2), 3000);
}

// ─── Corpus indexing (offline model training) ─────────────────────────────────

async function indexBaselineCorpus(baselineId: number, pattern: ProjectPattern): Promise<number> {
  // Build corpus chunks from the baseline lessons
  const topOverruns = pattern.activities
    .filter(a => a.actual_duration_days != null && a.planned_duration_days > 0)
    .sort((a, b) =>
      Math.abs((b.actual_duration_days! - b.planned_duration_days) / b.planned_duration_days) -
      Math.abs((a.actual_duration_days! - a.planned_duration_days) / a.planned_duration_days)
    ).slice(0, 10);
  const topCostOverruns = pattern.activities
    .filter(a => a.actual_cost != null && a.planned_cost > 0)
    .sort((a, b) =>
      Math.abs((b.actual_cost! - b.planned_cost) / b.planned_cost) -
      Math.abs((a.actual_cost! - a.planned_cost) / a.planned_cost)
    ).slice(0, 10);

  const chunks: { section_id: string; title: string; content: string; tags: string[] }[] = [];

  // Chunk 1: project overview
  chunks.push({
    section_id: `fpe_bs_${baselineId}_overview`,
    title: `Building Project Baseline: ${pattern.project_name}`,
    content: [
      `Project: ${pattern.project_name}`,
      `Total activities: ${pattern.total_activities}`,
      `Planned duration: ${Math.round(pattern.total_planned_duration_days)} days`,
      pattern.total_actual_duration_days != null ? `Actual duration: ${Math.round(pattern.total_actual_duration_days)} days` : null,
      `Planned cost: $${Math.round(pattern.total_planned_cost).toLocaleString()}`,
      pattern.total_actual_cost != null ? `Actual cost: $${Math.round(pattern.total_actual_cost).toLocaleString()}` : null,
      pattern.spi != null ? `Schedule Performance Index (SPI): ${pattern.spi.toFixed(3)} (${pattern.spi >= 1 ? "on/ahead of schedule" : "behind schedule"})` : null,
      pattern.cpi != null ? `Cost Performance Index (CPI): ${pattern.cpi.toFixed(3)} (${pattern.cpi >= 1 ? "under/on budget" : "over budget"})` : null,
      pattern.avg_duration_variance_pct != null ? `Average schedule variance: ${pattern.avg_duration_variance_pct.toFixed(1)}%` : null,
      pattern.avg_cost_variance_pct != null ? `Average cost variance: ${pattern.avg_cost_variance_pct.toFixed(1)}%` : null,
    ].filter(Boolean).join("\n"),
    tags: ["fpe_baselines", "building_construction", "project_performance", pattern.project_name.toLowerCase().replace(/\s+/g, "_")],
  });

  // Chunk 2: schedule lessons
  if (topOverruns.length > 0) {
    chunks.push({
      section_id: `fpe_bs_${baselineId}_schedule_lessons`,
      title: `Schedule Lessons Learned: ${pattern.project_name}`,
      content: [
        `Schedule lessons from ${pattern.project_name}:`,
        ...topOverruns.map(a => {
          const pct = Math.round(((a.actual_duration_days! - a.planned_duration_days) / a.planned_duration_days) * 100);
          return `- ${a.name} (WBS: ${a.wbs ?? "—"}): planned ${Math.round(a.planned_duration_days)}d, actual ${Math.round(a.actual_duration_days!)}d, variance ${pct > 0 ? "+" : ""}${pct}%, float: ${a.float_days ?? 0}d`;
        }),
        "",
        `Key lesson: Activities most prone to overrun in building construction projects of this type include ${topOverruns.slice(0, 3).map(a => a.name).join(", ")}.`,
        `When estimating future projects, apply ${Math.abs(Math.round(pattern.avg_duration_variance_pct ?? 0))}% schedule contingency based on historical performance.`,
      ].join("\n"),
      tags: ["fpe_baselines", "schedule_lessons", "building_construction", pattern.project_name.toLowerCase().replace(/\s+/g, "_")],
    });
  }

  // Chunk 3: cost lessons
  if (topCostOverruns.length > 0) {
    chunks.push({
      section_id: `fpe_bs_${baselineId}_cost_lessons`,
      title: `Cost Lessons Learned: ${pattern.project_name}`,
      content: [
        `Cost lessons from ${pattern.project_name}:`,
        ...topCostOverruns.map(a => {
          const pct = Math.round(((a.actual_cost! - a.planned_cost) / a.planned_cost) * 100);
          return `- ${a.name} (WBS: ${a.wbs ?? "—"}): planned $${Math.round(a.planned_cost).toLocaleString()}, actual $${Math.round(a.actual_cost!).toLocaleString()}, variance ${pct > 0 ? "+" : ""}${pct}%`;
        }),
        "",
        `Key lesson: Cost codes most prone to overrun include ${topCostOverruns.slice(0, 3).map(a => a.name).join(", ")}.`,
        `CPI of ${pattern.cpi?.toFixed(2) ?? "N/A"} indicates ${(pattern.cpi ?? 1) >= 1 ? "good cost control" : "cost overrun tendency"}. Build in ${Math.abs(Math.round(pattern.avg_cost_variance_pct ?? 0))}% cost contingency.`,
      ].join("\n"),
      tags: ["fpe_baselines", "cost_lessons", "building_construction", pattern.project_name.toLowerCase().replace(/\s+/g, "_")],
    });
  }

  // Chunk 4: critical path analysis
  const zeroFloat = pattern.activities.filter(a => (a.float_days ?? 99) <= 0);
  if (zeroFloat.length > 0) {
    chunks.push({
      section_id: `fpe_bs_${baselineId}_critical_path`,
      title: `Critical Path Analysis: ${pattern.project_name}`,
      content: [
        `Critical path activities (zero or negative float) in ${pattern.project_name}:`,
        ...zeroFloat.slice(0, 10).map(a =>
          `- ${a.name} (WBS: ${a.wbs ?? "—"}): ${Math.round(a.planned_duration_days)}d planned` +
          (a.actual_duration_days != null ? `, ${Math.round(a.actual_duration_days)}d actual` : "")
        ),
        "",
        "These activities drove the overall project schedule. Any delay to these activities directly delayed project completion.",
        "For future projects, allocate additional resource and monitoring to these activity types.",
      ].join("\n"),
      tags: ["fpe_baselines", "critical_path", "building_construction", pattern.project_name.toLowerCase().replace(/\s+/g, "_")],
    });
  }

  // Upsert all chunks
  let inserted = 0;
  for (const chunk of chunks) {
    await pool.query(`
      INSERT INTO fda_corpus_chunks (framework, section_id, title, content, tags)
      VALUES ('fpe_baselines', $1, $2, $3, $4)
      ON CONFLICT (framework, section_id) DO UPDATE SET title=$2, content=$3, tags=$4, ingested_at=NOW()
    `, [chunk.section_id, chunk.title, chunk.content, chunk.tags]);
    inserted++;
  }
  return inserted;
}

// ─── table bootstrap ─────────────────────────────────────────────────────────

let bsReady: Promise<void>;

function ensureTables(): Promise<void> {
  if (bsReady) return bsReady;
  bsReady = pool.query(`
    CREATE TABLE IF NOT EXISTS fpe_bs_baselines (
      id           SERIAL PRIMARY KEY,
      filename     TEXT        NOT NULL,
      source_fmt   TEXT        NOT NULL,
      project_name TEXT,
      project_type TEXT        NOT NULL DEFAULT 'building_construction',
      pattern_json JSONB       NOT NULL,
      corpus_indexed BOOLEAN   NOT NULL DEFAULT FALSE,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE fpe_bs_baselines ADD COLUMN IF NOT EXISTS corpus_indexed BOOLEAN NOT NULL DEFAULT FALSE;

    CREATE TABLE IF NOT EXISTS fpe_bs_generated (
      id          SERIAL PRIMARY KEY,
      baseline_id INTEGER     NOT NULL REFERENCES fpe_bs_baselines(id) ON DELETE CASCADE,
      result_json JSONB       NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS fpe_bs_generated_baseline_idx ON fpe_bs_generated(baseline_id);

    CREATE TABLE IF NOT EXISTS fpe_bs_risks (
      id          SERIAL PRIMARY KEY,
      baseline_id INTEGER     NOT NULL REFERENCES fpe_bs_baselines(id) ON DELETE CASCADE,
      result_json JSONB       NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS fpe_bs_risks_baseline_idx ON fpe_bs_risks(baseline_id);

    CREATE TABLE IF NOT EXISTS fpe_bs_qa (
      id          SERIAL PRIMARY KEY,
      baseline_id INTEGER     NOT NULL REFERENCES fpe_bs_baselines(id) ON DELETE CASCADE,
      question    TEXT        NOT NULL,
      answer_json JSONB       NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS fpe_bs_qa_baseline_idx ON fpe_bs_qa(baseline_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS fpe_bs_documents (
      id           SERIAL PRIMARY KEY,
      baseline_id  INTEGER     NOT NULL REFERENCES fpe_bs_baselines(id) ON DELETE CASCADE,
      doc_type     TEXT        NOT NULL,
      title        TEXT        NOT NULL,
      content_json JSONB       NOT NULL,
      user_notes   TEXT        NOT NULL DEFAULT '',
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS fpe_bs_documents_baseline_idx ON fpe_bs_documents(baseline_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS fpe_bs_documents_type_idx ON fpe_bs_documents(doc_type);
  `).then(() => undefined);
  return bsReady;
}

// ─── multer ───────────────────────────────────────────────────────────────────

const bsUpload = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const n = file.originalname.toLowerCase();
    const ok = n.endsWith(".xer") || n.endsWith(".xml") || n.endsWith(".mpp")
      || n.endsWith(".csv") || n.endsWith(".xlsx") || n.endsWith(".xls") || isCobraFilename(n);
    cb(null, ok || ["text/plain","text/csv","application/xml","text/xml",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-excel"].includes(file.mimetype));
  },
});

// ─── router ───────────────────────────────────────────────────────────────────

export const fpeBaselineStudioRouter = Router();
const auth = [requireAuth] as const;

// ── POST /fpe/baseline-studio/upload ─────────────────────────────────────────
fpeBaselineStudioRouter.post(
  "/fpe/baseline-studio/upload",
  ...auth, bsUpload.single("file"),
  async (req, res) => {
    await ensureTables();
    if (!req.file) return res.status(400).json({ ok: false, error: "No file uploaded" });
    const name    = req.file.originalname.toLowerCase();
    const content = req.file.buffer.toString("utf8");
    const pType   = (req.body?.project_type as string) || "building_construction";
    let pattern: ProjectPattern; let sourceFmt: string;
    try {
      if (isCobraFilename(name))                    { pattern = parseCobraBackup(req.file.buffer).pattern; sourceFmt = "cobra_backup"; }
      else if (name.endsWith(".xer"))               { pattern = parseP6Xer(content);           sourceFmt = "p6_xer"; }
      else if (name.endsWith(".xml") || name.endsWith(".mpp")) { pattern = parseMspXml(content); sourceFmt = "msp_xml"; }
      else if (name.endsWith(".xlsx") || name.endsWith(".xls")) { pattern = await parseXlsx(req.file.buffer); sourceFmt = "excel"; }
      else                                          { pattern = parseCsv(content);             sourceFmt = "csv"; }
      const { rows } = await pool.query(
        `INSERT INTO fpe_bs_baselines (filename, source_fmt, project_name, project_type, pattern_json)
         VALUES ($1,$2,$3,$4,$5)
         RETURNING id, filename, project_name, project_type, source_fmt, created_at`,
        [req.file.originalname, sourceFmt, pattern.project_name, pType, JSON.stringify(pattern)],
      );
      res.json({ ok: true, baseline: rows[0], pattern });
    } catch (err: unknown) {
      res.status(isCobraFilename(req.file?.originalname ?? "") ? 422 : 500).json({ ok: false, error: String(err instanceof Error ? err.message : err) });
    }
  },
);

// ── GET /fpe/baseline-studio/baselines ───────────────────────────────────────
fpeBaselineStudioRouter.get("/fpe/baseline-studio/baselines", ...auth, async (_req, res) => {
  await ensureTables();
  const { rows } = await pool.query(`
    SELECT b.id, b.filename, b.project_name, b.project_type, b.source_fmt, b.created_at,
           b.corpus_indexed,
           (b.pattern_json->>'total_activities')::int       AS total_activities,
           (b.pattern_json->>'total_planned_cost')::numeric AS total_planned_cost,
           (b.pattern_json->>'total_actual_cost')::numeric  AS total_actual_cost,
           (b.pattern_json->>'spi')::numeric                AS spi,
           (b.pattern_json->>'cpi')::numeric                AS cpi,
           (b.pattern_json->>'avg_duration_variance_pct')::numeric AS avg_schedule_overrun_pct,
           (b.pattern_json->>'avg_cost_variance_pct')::numeric     AS avg_cost_overrun_pct,
           (b.pattern_json->>'total_planned_duration_days')::numeric AS total_planned_duration_days,
           (b.pattern_json->>'total_actual_duration_days')::numeric  AS total_actual_duration_days,
           (SELECT id FROM fpe_bs_generated g WHERE g.baseline_id = b.id ORDER BY g.created_at DESC LIMIT 1) AS generated_id,
           (SELECT id FROM fpe_bs_risks r WHERE r.baseline_id = b.id ORDER BY r.created_at DESC LIMIT 1) AS risk_id,
           (SELECT COUNT(*) FROM fpe_bs_documents d WHERE d.baseline_id = b.id) AS document_count
    FROM fpe_bs_baselines b ORDER BY b.created_at DESC
  `);
  res.json({ ok: true, baselines: rows });
});

// ── GET /fpe/baseline-studio/baselines/:id ───────────────────────────────────
fpeBaselineStudioRouter.get("/fpe/baseline-studio/baselines/:id", ...auth, async (req, res) => {
  await ensureTables();
  const { rows } = await pool.query("SELECT * FROM fpe_bs_baselines WHERE id=$1", [req.params.id]);
  if (!rows.length) return res.status(404).json({ ok: false, error: "Not found" });
  const [gen, risk, qa, docs] = await Promise.all([
    pool.query("SELECT * FROM fpe_bs_generated WHERE baseline_id=$1 ORDER BY created_at DESC LIMIT 1", [req.params.id]),
    pool.query("SELECT * FROM fpe_bs_risks WHERE baseline_id=$1 ORDER BY created_at DESC LIMIT 1", [req.params.id]),
    pool.query("SELECT * FROM fpe_bs_qa WHERE baseline_id=$1 ORDER BY created_at DESC LIMIT 20", [req.params.id]),
    pool.query("SELECT id, doc_type, title, user_notes, created_at, updated_at FROM fpe_bs_documents WHERE baseline_id=$1 ORDER BY created_at DESC", [req.params.id]),
  ]);
  res.json({ ok: true, baseline: rows[0], generated: gen.rows[0] ?? null, risks: risk.rows[0] ?? null, qa_history: qa.rows, documents: docs.rows });
});

// ── POST /fpe/baseline-studio/baselines/:id/generate ─────────────────────────
fpeBaselineStudioRouter.post("/fpe/baseline-studio/baselines/:id/generate", ...auth, async (req, res) => {
  await ensureTables();
  const { rows } = await pool.query("SELECT * FROM fpe_bs_baselines WHERE id=$1", [req.params.id]);
  if (!rows.length) return res.status(404).json({ ok: false, error: "Baseline not found" });
  const pattern = rows[0].pattern_json as ProjectPattern;
  try {
    const result = await generateNextBaseline(pattern);
    await pool.query("DELETE FROM fpe_bs_generated WHERE baseline_id=$1", [req.params.id]);
    const { rows: genRows } = await pool.query(
      "INSERT INTO fpe_bs_generated (baseline_id, result_json) VALUES ($1,$2) RETURNING *",
      [req.params.id, JSON.stringify(result)],
    );
    // Auto-save to document store
    const title = `Next Baseline — ${pattern.project_name} (${new Date().toLocaleDateString()})`;
    await pool.query(
      "INSERT INTO fpe_bs_documents (baseline_id, doc_type, title, content_json) VALUES ($1,'generated_baseline',$2,$3)",
      [req.params.id, title, JSON.stringify(result)],
    );
    res.json({ ok: true, generated: genRows[0] });
  } catch (err: unknown) { res.status(500).json({ ok: false, error: String(err instanceof Error ? err.message : err) }); }
});

// ── POST /fpe/baseline-studio/baselines/:id/schedule ─────────────────────────
fpeBaselineStudioRouter.post("/fpe/baseline-studio/baselines/:id/schedule", ...auth, async (req, res) => {
  await ensureTables();
  const { project_start_date, project_type } = req.body ?? {};
  if (!project_start_date) return res.status(400).json({ ok: false, error: "project_start_date required (YYYY-MM-DD)" });
  const { rows } = await pool.query("SELECT * FROM fpe_bs_baselines WHERE id=$1", [req.params.id]);
  if (!rows.length) return res.status(404).json({ ok: false, error: "Baseline not found" });
  const pattern = rows[0].pattern_json as ProjectPattern;
  try {
    const result = await generateSchedule(pattern, project_start_date, project_type || rows[0].project_type);
    // Save as document
    const title = `Schedule — ${(result.schedule_name as string) || pattern.project_name} starting ${project_start_date}`;
    const { rows: docRows } = await pool.query(
      "INSERT INTO fpe_bs_documents (baseline_id, doc_type, title, content_json) VALUES ($1,'schedule',$2,$3) RETURNING *",
      [req.params.id, title, JSON.stringify(result)],
    );
    res.json({ ok: true, schedule: result, document: docRows[0] });
  } catch (err: unknown) { res.status(500).json({ ok: false, error: String(err instanceof Error ? err.message : err) }); }
});

// ── POST /fpe/baseline-studio/baselines/:id/ask ──────────────────────────────
fpeBaselineStudioRouter.post("/fpe/baseline-studio/baselines/:id/ask", ...auth, async (req, res) => {
  await ensureTables();
  const { question } = req.body ?? {};
  if (!question?.trim()) return res.status(400).json({ ok: false, error: "question required" });
  const { rows } = await pool.query("SELECT * FROM fpe_bs_baselines WHERE id=$1", [req.params.id]);
  if (!rows.length) return res.status(404).json({ ok: false, error: "Baseline not found" });
  const pattern = rows[0].pattern_json as ProjectPattern;
  try {
    const answer = await askLessonsLearned(pattern, question);
    const { rows: qaRows } = await pool.query(
      "INSERT INTO fpe_bs_qa (baseline_id, question, answer_json) VALUES ($1,$2,$3) RETURNING *",
      [req.params.id, question, JSON.stringify(answer)],
    );
    res.json({ ok: true, qa: qaRows[0] });
  } catch (err: unknown) { res.status(500).json({ ok: false, error: String(err instanceof Error ? err.message : err) }); }
});

// ── POST /fpe/baseline-studio/baselines/:id/risks ────────────────────────────
fpeBaselineStudioRouter.post("/fpe/baseline-studio/baselines/:id/risks", ...auth, async (req, res) => {
  await ensureTables();
  const { rows } = await pool.query("SELECT * FROM fpe_bs_baselines WHERE id=$1", [req.params.id]);
  if (!rows.length) return res.status(404).json({ ok: false, error: "Baseline not found" });
  const pattern = rows[0].pattern_json as ProjectPattern;
  try {
    const result = await generateRiskRegister(pattern);
    await pool.query("DELETE FROM fpe_bs_risks WHERE baseline_id=$1", [req.params.id]);
    const { rows: riskRows } = await pool.query(
      "INSERT INTO fpe_bs_risks (baseline_id, result_json) VALUES ($1,$2) RETURNING *",
      [req.params.id, JSON.stringify(result)],
    );
    // Auto-save to document store
    const title = `Risk Register — ${pattern.project_name} (${new Date().toLocaleDateString()})`;
    await pool.query(
      "INSERT INTO fpe_bs_documents (baseline_id, doc_type, title, content_json) VALUES ($1,'risk_register',$2,$3)",
      [req.params.id, title, JSON.stringify(result)],
    );
    res.json({ ok: true, risks: riskRows[0] });
  } catch (err: unknown) { res.status(500).json({ ok: false, error: String(err instanceof Error ? err.message : err) }); }
});

// ── POST /fpe/baseline-studio/baselines/:id/index-corpus ─────────────────────
fpeBaselineStudioRouter.post("/fpe/baseline-studio/baselines/:id/index-corpus", ...auth, async (req, res) => {
  await ensureTables();
  const { rows } = await pool.query("SELECT * FROM fpe_bs_baselines WHERE id=$1", [req.params.id]);
  if (!rows.length) return res.status(404).json({ ok: false, error: "Baseline not found" });
  const pattern = rows[0].pattern_json as ProjectPattern;
  try {
    const chunksInserted = await indexBaselineCorpus(parseInt(req.params.id as string, 10), pattern);
    await pool.query("UPDATE fpe_bs_baselines SET corpus_indexed=TRUE WHERE id=$1", [req.params.id]);
    res.json({ ok: true, chunks_inserted: chunksInserted, message: `Indexed ${chunksInserted} lesson chunks into offline model corpus` });
  } catch (err: unknown) { res.status(500).json({ ok: false, error: String(err instanceof Error ? err.message : err) }); }
});

// ── GET /fpe/baseline-studio/baselines/:id/documents ─────────────────────────
fpeBaselineStudioRouter.get("/fpe/baseline-studio/baselines/:id/documents", ...auth, async (req, res) => {
  await ensureTables();
  const { rows } = await pool.query(
    "SELECT id, doc_type, title, user_notes, created_at, updated_at FROM fpe_bs_documents WHERE baseline_id=$1 ORDER BY created_at DESC",
    [req.params.id],
  );
  res.json({ ok: true, documents: rows });
});

// ── GET /fpe/baseline-studio/documents/:id ───────────────────────────────────
fpeBaselineStudioRouter.get("/fpe/baseline-studio/documents/:id", ...auth, async (req, res) => {
  await ensureTables();
  const { rows } = await pool.query("SELECT * FROM fpe_bs_documents WHERE id=$1", [req.params.id]);
  if (!rows.length) return res.status(404).json({ ok: false, error: "Document not found" });
  res.json({ ok: true, document: rows[0] });
});

// ── PUT /fpe/baseline-studio/documents/:id ───────────────────────────────────
fpeBaselineStudioRouter.put("/fpe/baseline-studio/documents/:id", ...auth, async (req, res) => {
  await ensureTables();
  const { title, user_notes } = req.body ?? {};
  const { rows } = await pool.query(
    "UPDATE fpe_bs_documents SET title=COALESCE($1,title), user_notes=COALESCE($2,user_notes), updated_at=NOW() WHERE id=$3 RETURNING *",
    [title ?? null, user_notes ?? null, req.params.id],
  );
  if (!rows.length) return res.status(404).json({ ok: false, error: "Document not found" });
  res.json({ ok: true, document: rows[0] });
});

// ── DELETE /fpe/baseline-studio/documents/:id ────────────────────────────────
fpeBaselineStudioRouter.delete("/fpe/baseline-studio/documents/:id", ...auth, async (req, res) => {
  await ensureTables();
  await pool.query("DELETE FROM fpe_bs_documents WHERE id=$1", [req.params.id]);
  res.json({ ok: true });
});

// ── DELETE /fpe/baseline-studio/baselines/:id ────────────────────────────────
fpeBaselineStudioRouter.delete("/fpe/baseline-studio/baselines/:id", ...auth, async (req, res) => {
  await ensureTables();
  await pool.query("DELETE FROM fpe_bs_baselines WHERE id=$1", [req.params.id]);
  res.json({ ok: true });
});
