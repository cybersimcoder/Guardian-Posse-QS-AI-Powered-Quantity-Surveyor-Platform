/**
 * FAM-FBS — Forward Plan Baseline Studio
 *
 * End-to-end AI-assisted baseline generation from historical project data:
 *   1. Upload a completed building project baseline (Excel, CSV, P6 XER, MSP XML)
 *   2. AI analyses historical actuals → generates a draft baseline for the next project
 *   3. Lessons-learned Q&A — ask questions against the historical activity data
 *   4. AI risk register — risks ranked by probability + impact, with mitigations
 *
 * Tables (runtime-bootstrapped):
 *   fpe_bs_baselines  — one row per uploaded completed project
 *   fpe_bs_generated  — AI-generated next baselines (one per baseline, regeneratable)
 *   fpe_bs_risks      — AI risk registers (one per baseline, regeneratable)
 *   fpe_bs_qa         — lessons-learned Q&A history
 */

import { Router } from "express";
import multer      from "multer";
import * as XLSX   from "xlsx";
import { pool }    from "@workspace/db";
import { requireAuth } from "../middleware/security.js";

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
  const avgDurVar = durVars.length ? durVars.reduce((s, v) => s + v, 0) / durVars.length : null;

  const costVars = hasCostActual.map(a =>
    ((a.actual_cost! - a.planned_cost) / a.planned_cost) * 100,
  );
  const avgCostVar = costVars.length ? costVars.reduce((s, v) => s + v, 0) / costVars.length : null;

  const spi = totalPlanned > 0 && totalActual > 0 ? totalPlanned / totalActual : null;
  const cpi = totalPlannedCost > 0 && totalActualCost > 0 ? totalPlannedCost / totalActualCost : null;

  return {
    project_name:                name,
    total_activities:            activities.length,
    total_planned_duration_days: totalPlanned,
    total_actual_duration_days:  hasActual.length ? totalActual : null,
    total_planned_cost:          totalPlannedCost,
    total_actual_cost:           hasCostActual.length ? totalActualCost : null,
    avg_duration_variance_pct:   avgDurVar,
    avg_cost_variance_pct:       avgCostVar,
    spi,
    cpi,
    activities,
  };
}

// ─── parsers ──────────────────────────────────────────────────────────────────

function parseP6Xer(content: string): ProjectPattern {
  type XerRows = { fields: string[]; rows: Record<string, string>[] };
  const tables: Record<string, XerRows> = {};
  let cur = "";
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (line.startsWith("%T ")) {
      cur = line.slice(3).trim();
      tables[cur] = { fields: [], rows: [] };
    } else if (line.startsWith("%F ") && tables[cur]) {
      tables[cur].fields = line.slice(3).split("\t").map(f => f.trim());
    } else if (line.startsWith("%R ") && tables[cur]?.fields.length) {
      const vals = line.slice(3).split("\t");
      const row: Record<string, string> = {};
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
    id: extractOne(t, "UID") || String(i),
    name: extractOne(t, "Name"),
    wbs: extractOne(t, "WBS") || null,
    planned_duration_days: parseDur(extractOne(t, "Duration")),
    actual_duration_days:  extractOne(t, "ActualDuration") ? parseDur(extractOne(t, "ActualDuration")) : null,
    planned_start: extractOne(t, "Start") || null,
    planned_finish: extractOne(t, "Finish") || null,
    actual_start: extractOne(t, "ActualStart") || null,
    actual_finish: extractOne(t, "ActualFinish") || null,
    planned_cost: parseFloat(extractOne(t, "Cost")) || 0,
    actual_cost: parseFloat(extractOne(t, "ActualCost")) || null,
    complete_pct: parseFloat(extractOne(t, "PercentComplete")) || 0,
    float_days: parseFloat(extractOne(t, "TotalSlack")) / 480 || null,
  }));
  return computePattern(projName, activities.filter(a => a.name));
}

function parseXlsx(buffer: Buffer): ProjectPattern {
  const wb       = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const sName    = wb.SheetNames[0];
  if (!sName) return computePattern("Excel Project", []);
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sName], { defval: "" });
  if (!rows.length) return computePattern("Excel Project", []);
  const projName = (wb.Props?.Title as string) || sName || "Excel Project";

  const col = (row: Record<string, unknown>, keys: string[]): string => {
    for (const k of keys) {
      const v = Object.entries(row).find(([rk]) => rk.toLowerCase().includes(k.toLowerCase()));
      if (v && v[1] !== "" && v[1] != null) return String(v[1]);
    }
    return "";
  };

  const activities: ParsedActivity[] = rows.map((row, i) => {
    const pDur = parseFloat(col(row, ["planned duration", "duration", "baseline duration"])) || 0;
    const aDurRaw = col(row, ["actual duration", "actual dur"]);
    const aDur = aDurRaw ? (parseFloat(aDurRaw) || null) : null;
    const pCost = parseFloat(col(row, ["planned cost", "budget", "baseline cost"])) || 0;
    const aCostRaw = col(row, ["actual cost", "actual expenditure", "spent"]);
    const aCost = aCostRaw ? (parseFloat(aCostRaw) || null) : null;
    return {
      id: col(row, ["id", "activity id", "task id"]) || String(i),
      name: col(row, ["name", "activity name", "task name", "description"]) || `Row ${i}`,
      wbs: col(row, ["wbs", "wbs code"]) || null,
      planned_duration_days: pDur,
      actual_duration_days:  aDur,
      planned_start: col(row, ["planned start", "start", "baseline start"]) || null,
      planned_finish: col(row, ["planned finish", "finish", "baseline finish"]) || null,
      actual_start: col(row, ["actual start"]) || null,
      actual_finish: col(row, ["actual finish"]) || null,
      planned_cost: pCost,
      actual_cost: aCost,
      complete_pct: parseFloat(col(row, ["complete", "% complete", "pct complete"])) || 0,
      float_days: parseFloat(col(row, ["float", "total float", "slack"])) || null,
    };
  }).filter(a => a.name && a.name !== `Row 0`);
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
    const pDur = parseFloat(col(row, ["planned duration", "duration", "baseline duration"])) || 0;
    const aDurRaw = col(row, ["actual duration", "actual dur"]);
    return {
      id: col(row, ["id", "activity id", "task id"]) || String(i),
      name: col(row, ["name", "activity name", "task name", "description"]) || `Row ${i}`,
      wbs: col(row, ["wbs"]) || null,
      planned_duration_days: pDur,
      actual_duration_days: aDurRaw ? (parseFloat(aDurRaw) || null) : null,
      planned_start: col(row, ["planned start", "start"]) || null,
      planned_finish: col(row, ["planned finish", "finish"]) || null,
      actual_start: col(row, ["actual start"]) || null,
      actual_finish: col(row, ["actual finish"]) || null,
      planned_cost: parseFloat(col(row, ["planned cost", "budget", "cost"])) || 0,
      actual_cost: parseFloat(col(row, ["actual cost", "actual expenditure"])) || null,
      complete_pct: parseFloat(col(row, ["complete", "% complete"])) || 0,
      float_days: parseFloat(col(row, ["float", "slack"])) || null,
    };
  }).filter(a => a.name && a.name !== `Row 0`);
  return computePattern("CSV Project", activities);
}

// ─── OpenAI helpers ───────────────────────────────────────────────────────────

const OAI_BASE = () => process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "https://api.openai.com/v1";
const OAI_KEY  = () => process.env.AI_INTEGRATIONS_OPENAI_API_KEY  ?? process.env.OPENAI_API_KEY ?? "";

async function oaiJson<T>(systemPrompt: string, userContent: string, maxTokens = 4096): Promise<T> {
  const key = OAI_KEY();
  if (!key) throw new Error("AI_INTEGRATIONS_OPENAI_API_KEY not configured");
  const res = await fetch(`${OAI_BASE()}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: "gpt-4o",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user",   content: userContent },
      ],
      response_format: { type: "json_object" },
      max_tokens: maxTokens,
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`OpenAI error ${res.status}: ${t.slice(0, 300)}`);
  }
  const j = await res.json() as { choices: Array<{ message: { content: string } }> };
  return JSON.parse(j.choices[0].message.content) as T;
}

// ─── AI: generate next baseline ──────────────────────────────────────────────

const GENERATE_SYSTEM = `\
You are a senior project controls engineer specialising in building construction. \
You have been given the complete activity-level data from a COMPLETED project — including what was \
planned and what actually happened. Use this data to produce a recommended baseline for the NEXT \
similar building project. Apply lessons from the historical actuals: where activities ran long or over \
budget, adjust the recommendations upward; where they consistently came in early or under, note that too.

Return ONLY a valid JSON object with this exact shape — no markdown, no extra keys:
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
      "sequence": number,
      "name": string,
      "wbs": string,
      "recommended_duration_days": number,
      "recommended_cost": number,
      "historical_planned_duration_days": number,
      "historical_actual_duration_days": number | null,
      "historical_planned_cost": number,
      "historical_actual_cost": number | null,
      "duration_adj_pct": number,
      "cost_adj_pct": number,
      "adjustment_reason": string,
      "confidence": number,
      "risk_flag": "low" | "medium" | "high"
    }
  ],
  "key_adjustments": [string],
  "cost_savings_opportunities": [string],
  "analysis_notes": string
}
schedule_confidence and cost_confidence are 0–1. duration_adj_pct and cost_adj_pct are signed percentages \
relative to historical planned (positive = you added time/cost). Limit to the 30 most significant activities.`;

async function generateNextBaseline(pattern: ProjectPattern): Promise<Record<string, unknown>> {
  const summary = {
    project_name:           pattern.project_name,
    total_activities:       pattern.total_activities,
    total_planned_days:     Math.round(pattern.total_planned_duration_days),
    total_actual_days:      pattern.total_actual_duration_days != null ? Math.round(pattern.total_actual_duration_days) : null,
    total_planned_cost:     Math.round(pattern.total_planned_cost),
    total_actual_cost:      pattern.total_actual_cost != null ? Math.round(pattern.total_actual_cost) : null,
    spi:                    pattern.spi?.toFixed(3) ?? null,
    cpi:                    pattern.cpi?.toFixed(3) ?? null,
    avg_schedule_overrun:   pattern.avg_duration_variance_pct != null ? `${pattern.avg_duration_variance_pct.toFixed(1)}%` : null,
    avg_cost_overrun:       pattern.avg_cost_variance_pct     != null ? `${pattern.avg_cost_variance_pct.toFixed(1)}%`     : null,
    activities: pattern.activities.slice(0, 60).map(a => ({
      name: a.name, wbs: a.wbs,
      planned_days: Math.round(a.planned_duration_days),
      actual_days: a.actual_duration_days != null ? Math.round(a.actual_duration_days) : null,
      planned_cost: Math.round(a.planned_cost),
      actual_cost: a.actual_cost != null ? Math.round(a.actual_cost) : null,
      complete_pct: a.complete_pct,
      float_days: a.float_days,
    })),
  };
  return oaiJson<Record<string, unknown>>(GENERATE_SYSTEM, JSON.stringify(summary, null, 2), 4096);
}

// ─── AI: lessons-learned Q&A ─────────────────────────────────────────────────

const QA_SYSTEM = `\
You are a project controls analyst with complete visibility into a finished building project. \
You have access to every activity's planned vs actual duration, cost, and schedule performance. \
Answer the user's question precisely using the project data. Cite specific activities and numbers.

Return ONLY a valid JSON object:
{
  "answer": string,
  "evidence": [string],
  "confidence": number,
  "recommended_actions": [string]
}
confidence is 0–1. evidence is an array of specific data points from the project (activity names, numbers, dates). \
No markdown in the answer field. No extra keys.`;

async function askLessonsLearned(
  pattern: ProjectPattern,
  question: string,
): Promise<Record<string, unknown>> {
  const context = {
    project: pattern.project_name,
    spi: pattern.spi, cpi: pattern.cpi,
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
      complete_pct: a.complete_pct,
      float_days: a.float_days,
    })),
  };
  return oaiJson<Record<string, unknown>>(
    QA_SYSTEM,
    `Project data:\n${JSON.stringify(context, null, 2)}\n\nQuestion: ${question}`,
    2048,
  );
}

// ─── AI: risk register ───────────────────────────────────────────────────────

const RISK_SYSTEM = `\
You are a construction project risk expert. Given the historical actuals from a completed building \
project, identify the top risks for the NEXT similar project. Focus on patterns in the data: \
activities that overran, cost codes that blew out, late-start chains, zero-float activities that slipped.

Return ONLY a valid JSON object:
{
  "risks": [
    {
      "risk_id": string,
      "category": "Schedule" | "Cost" | "Resource" | "Procurement" | "Regulatory" | "Safety" | "Quality",
      "title": string,
      "description": string,
      "probability": "Low" | "Medium" | "High",
      "impact_schedule_days": number,
      "impact_cost_pct": number,
      "early_warning_signs": [string],
      "mitigation": string,
      "contingency": string,
      "historical_evidence": string
    }
  ],
  "top_cost_drivers": [string],
  "top_schedule_drivers": [string],
  "register_notes": string
}
Generate 8–12 risks. impact_cost_pct is % of total project cost. No markdown, no extra keys.`;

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
      a.actual_duration_days > a.planned_duration_days)
    .slice(0, 10);

  const context = {
    project: pattern.project_name,
    spi: pattern.spi, cpi: pattern.cpi,
    avg_schedule_overrun_pct: pattern.avg_duration_variance_pct,
    avg_cost_overrun_pct: pattern.avg_cost_variance_pct,
    total_planned_cost: pattern.total_planned_cost,
    schedule_overrun_activities: overrunActivities.map(a => ({
      name: a.name, planned_days: Math.round(a.planned_duration_days),
      actual_days: Math.round(a.actual_duration_days!),
      overrun_pct: Math.round(((a.actual_duration_days! - a.planned_duration_days) / a.planned_duration_days) * 100),
    })),
    cost_overrun_activities: costOverrunActivities.map(a => ({
      name: a.name, planned_cost: Math.round(a.planned_cost),
      actual_cost: Math.round(a.actual_cost!),
      overrun_pct: Math.round(((a.actual_cost! - a.planned_cost) / a.planned_cost) * 100),
    })),
    zero_float_slipped: zeroFloatOverruns.map(a => ({
      name: a.name, planned_days: Math.round(a.planned_duration_days),
      actual_days: Math.round(a.actual_duration_days!),
    })),
  };
  return oaiJson<Record<string, unknown>>(RISK_SYSTEM, JSON.stringify(context, null, 2), 3000);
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
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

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
  `).then(() => undefined);
  return bsReady;
}

// ─── multer ───────────────────────────────────────────────────────────────────

const bsUpload = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const n = file.originalname.toLowerCase();
    const byExt = n.endsWith(".xer") || n.endsWith(".xml") || n.endsWith(".mpp")
      || n.endsWith(".csv") || n.endsWith(".xlsx") || n.endsWith(".xls");
    const byMime = ["text/plain","text/csv","application/xml","text/xml",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-excel"].includes(file.mimetype);
    cb(null, byExt || byMime);
  },
});

// ─── router ───────────────────────────────────────────────────────────────────

export const fpeBaselineStudioRouter = Router();
const auth = [requireAuth] as const;

// ── POST /fpe/baseline-studio/upload ─────────────────────────────────────────
fpeBaselineStudioRouter.post(
  "/fpe/baseline-studio/upload",
  ...auth,
  bsUpload.single("file"),
  async (req, res) => {
    await ensureTables();
    if (!req.file) return res.status(400).json({ ok: false, error: "No file uploaded" });
    const name    = req.file.originalname.toLowerCase();
    const content = req.file.buffer.toString("utf8");
    const pType   = (req.body?.project_type as string) || "building_construction";
    let pattern: ProjectPattern;
    let sourceFmt: string;
    try {
      if (name.endsWith(".xer")) {
        pattern = parseP6Xer(content); sourceFmt = "p6_xer";
      } else if (name.endsWith(".xml") || name.endsWith(".mpp")) {
        pattern = parseMspXml(content); sourceFmt = "msp_xml";
      } else if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
        pattern = parseXlsx(req.file.buffer); sourceFmt = "excel";
      } else {
        pattern = parseCsv(content); sourceFmt = "csv";
      }
      const { rows } = await pool.query(
        `INSERT INTO fpe_bs_baselines (filename, source_fmt, project_name, project_type, pattern_json)
         VALUES ($1,$2,$3,$4,$5) RETURNING id, filename, project_name, project_type, source_fmt, created_at`,
        [req.file.originalname, sourceFmt, pattern.project_name, pType, JSON.stringify(pattern)],
      );
      res.json({ ok: true, baseline: rows[0], pattern });
    } catch (err: unknown) {
      res.status(500).json({ ok: false, error: String(err instanceof Error ? err.message : err) });
    }
  },
);

// ── GET /fpe/baseline-studio/baselines ───────────────────────────────────────
fpeBaselineStudioRouter.get("/fpe/baseline-studio/baselines", ...auth, async (_req, res) => {
  await ensureTables();
  const { rows } = await pool.query(`
    SELECT b.id, b.filename, b.project_name, b.project_type, b.source_fmt, b.created_at,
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
           (SELECT id FROM fpe_bs_risks r WHERE r.baseline_id = b.id ORDER BY r.created_at DESC LIMIT 1) AS risk_id
    FROM fpe_bs_baselines b
    ORDER BY b.created_at DESC
  `);
  res.json({ ok: true, baselines: rows });
});

// ── GET /fpe/baseline-studio/baselines/:id ───────────────────────────────────
fpeBaselineStudioRouter.get("/fpe/baseline-studio/baselines/:id", ...auth, async (req, res) => {
  await ensureTables();
  const { rows } = await pool.query(
    "SELECT * FROM fpe_bs_baselines WHERE id=$1", [req.params.id],
  );
  if (!rows.length) return res.status(404).json({ ok: false, error: "Not found" });
  const { rows: genRows } = await pool.query(
    "SELECT * FROM fpe_bs_generated WHERE baseline_id=$1 ORDER BY created_at DESC LIMIT 1", [req.params.id],
  );
  const { rows: riskRows } = await pool.query(
    "SELECT * FROM fpe_bs_risks WHERE baseline_id=$1 ORDER BY created_at DESC LIMIT 1", [req.params.id],
  );
  const { rows: qaRows } = await pool.query(
    "SELECT * FROM fpe_bs_qa WHERE baseline_id=$1 ORDER BY created_at DESC LIMIT 20", [req.params.id],
  );
  res.json({
    ok: true,
    baseline: rows[0],
    generated: genRows[0] ?? null,
    risks: riskRows[0] ?? null,
    qa_history: qaRows,
  });
});

// ── POST /fpe/baseline-studio/baselines/:id/generate ─────────────────────────
fpeBaselineStudioRouter.post("/fpe/baseline-studio/baselines/:id/generate", ...auth, async (req, res) => {
  await ensureTables();
  const { rows } = await pool.query("SELECT * FROM fpe_bs_baselines WHERE id=$1", [req.params.id]);
  if (!rows.length) return res.status(404).json({ ok: false, error: "Baseline not found" });
  const pattern = rows[0].pattern_json as ProjectPattern;
  try {
    const result = await generateNextBaseline(pattern);
    // upsert (delete old, insert new)
    await pool.query("DELETE FROM fpe_bs_generated WHERE baseline_id=$1", [req.params.id]);
    const { rows: genRows } = await pool.query(
      "INSERT INTO fpe_bs_generated (baseline_id, result_json) VALUES ($1,$2) RETURNING *",
      [req.params.id, JSON.stringify(result)],
    );
    res.json({ ok: true, generated: genRows[0] });
  } catch (err: unknown) {
    res.status(500).json({ ok: false, error: String(err instanceof Error ? err.message : err) });
  }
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
  } catch (err: unknown) {
    res.status(500).json({ ok: false, error: String(err instanceof Error ? err.message : err) });
  }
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
    res.json({ ok: true, risks: riskRows[0] });
  } catch (err: unknown) {
    res.status(500).json({ ok: false, error: String(err instanceof Error ? err.message : err) });
  }
});

// ── DELETE /fpe/baseline-studio/baselines/:id ─────────────────────────────────
fpeBaselineStudioRouter.delete("/fpe/baseline-studio/baselines/:id", ...auth, async (req, res) => {
  await ensureTables();
  await pool.query("DELETE FROM fpe_bs_baselines WHERE id=$1", [req.params.id]);
  res.json({ ok: true });
});
