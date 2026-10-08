/**
 * FAM-FPI — Forward Plan Intelligence Hub (GP-#2975–#2984)
 *
 * Accepts past project schedule uploads in four formats:
 *   P6 XER  — Primavera P6 tab-delimited export
 *   MSP XML — Microsoft Project XML export
 *   Excel / CSV — any column-structured schedule
 *   PDF     — scanned or printed schedule reports (GPT-4o vision)
 *
 * Parses each upload into a canonical ProjectPattern (activities +
 * duration/cost performance metrics), stores them, and offers an
 * AI recommendation engine that analyses all patterns to produce a
 * probabilistic baseline for the next project.
 *
 * Table (runtime-bootstrapped):
 *   fpe_intelligence_uploads — one row per uploaded schedule file
 *
 * Tuned for nuclear decommissioning and construction project types.
 */

import { Router } from "express";
import multer      from "multer";
import { pool }    from "@workspace/db";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import { loadSpreadsheet, worksheetToObjects } from "../lib/spreadsheet.js";
import { isCobraFilename, parseCobraBackup } from "../services/cobraBackup.js";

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

// ─── table bootstrap ─────────────────────────────────────────────────────────

let fpiReady: Promise<void>;

function ensureTables() {
  if (fpiReady) return fpiReady;
  fpiReady = pool.query(`
    CREATE TABLE IF NOT EXISTS fpe_intelligence_uploads (
      id            SERIAL PRIMARY KEY,
      filename      TEXT        NOT NULL,
      source_format TEXT        NOT NULL,
      project_type  TEXT        NOT NULL DEFAULT 'unknown',
      project_name  TEXT,
      pattern_json  JSONB,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `).then(() => undefined);
  return fpiReady;
}

// ─── schedule parsers ─────────────────────────────────────────────────────────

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

// ── P6 XER parser ─────────────────────────────────────────────────────────────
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

  const projRow   = tables["PROJECT"]?.rows[0] ?? {};
  const taskRows  = tables["TASK"]?.rows ?? [];
  const rsrcRows  = tables["TASKRSRC"]?.rows ?? [];

  const costMap: Record<string, { p: number; a: number }> = {};
  for (const r of rsrcRows) {
    const tid = r["task_id"] ?? "";
    if (!costMap[tid]) costMap[tid] = { p: 0, a: 0 };
    costMap[tid].p += parseFloat(r["target_cost"] ?? "0") || 0;
    costMap[tid].a += parseFloat(r["act_reg_cost"] ?? "0") || 0;
  }

  const activities: ParsedActivity[] = taskRows.map((t, i) => {
    const pH  = parseFloat(t["target_drtn_hr_cnt"] ?? "0") || 0;
    const aHs = t["act_drtn_hr_cnt"] ?? "";
    const aH  = aHs !== "" ? (parseFloat(aHs) || null) : null;
    const c   = costMap[t["task_id"] ?? ""] ?? { p: 0, a: 0 };
    return {
      id:                    t["task_id"] ?? String(i),
      name:                  t["task_name"] ?? "",
      wbs:                   t["task_code"] || null,
      planned_duration_days: pH / 8,
      actual_duration_days:  aH != null ? aH / 8 : null,
      planned_start:         t["target_start_date"] || null,
      planned_finish:        t["target_end_date"]   || null,
      actual_start:          t["act_start_date"]    || null,
      actual_finish:         t["act_end_date"]      || null,
      planned_cost:          c.p,
      actual_cost:           c.a > 0 ? c.a : null,
      complete_pct:          parseFloat(t["phys_complete_pct"] ?? "0") || 0,
      float_days:            t["total_float_hr_cnt"]
        ? (parseFloat(t["total_float_hr_cnt"]) / 8 || null)
        : null,
    };
  });

  return computePattern(
    projRow["proj_short_name"] ?? projRow["proj_id"] ?? "P6 Project",
    activities,
  );
}

// ── MSP XML parser ────────────────────────────────────────────────────────────
function parseMspXml(content: string): ProjectPattern {
  function extractAll(xml: string, tag: string): string[] {
    const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "gi");
    const out: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(xml)) !== null) out.push(m[1]);
    return out;
  }
  function extractOne(xml: string, tag: string): string {
    const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i").exec(xml);
    return m ? m[1].trim() : "";
  }
  function parseDuration(dur: string): number {
    // ISO 8601 like "PT40H" or "P5D" or bare hours string
    if (!dur) return 0;
    const dayMatch  = /P(\d+(?:\.\d+)?)D/i.exec(dur);
    if (dayMatch) return parseFloat(dayMatch[1]);
    const hourMatch = /T(\d+(?:\.\d+)?)H/i.exec(dur);
    if (hourMatch) return parseFloat(hourMatch[1]) / 8;
    return parseFloat(dur) / 480 || 0;   // fallback: minutes → days
  }

  const taskBlocks = extractAll(content, "Task");
  const projName   = extractOne(content, "Title") || extractOne(content, "Name") || "MSP Project";

  const activities: ParsedActivity[] = taskBlocks.map((t, i) => {
    const uid      = extractOne(t, "UID") || String(i);
    const name     = extractOne(t, "Name");
    const wbs      = extractOne(t, "WBS") || null;
    const pDur     = parseDuration(extractOne(t, "Duration"));
    const aDurRaw  = extractOne(t, "ActualDuration");
    const aDur     = aDurRaw ? parseDuration(aDurRaw) : null;
    const pCost    = parseFloat(extractOne(t, "Cost"))       || 0;
    const aCost    = parseFloat(extractOne(t, "ActualCost")) || null;
    const pct      = parseFloat(extractOne(t, "PercentComplete")) || 0;
    const ps       = extractOne(t, "Start")        || null;
    const pf       = extractOne(t, "Finish")       || null;
    const as_      = extractOne(t, "ActualStart")  || null;
    const af       = extractOne(t, "ActualFinish") || null;
    const floatH   = parseFloat(extractOne(t, "TotalSlack")) || null;
    return {
      id: uid, name, wbs,
      planned_duration_days: pDur,
      actual_duration_days:  aDur,
      planned_start: ps, planned_finish: pf,
      actual_start: as_, actual_finish: af,
      planned_cost: pCost, actual_cost: aCost,
      complete_pct: pct,
      float_days: floatH != null ? floatH / 480 : null,
    };
  });

  return computePattern(projName, activities.filter(a => a.name));
}

// ── XLSX binary parser ────────────────────────────────────────────────────────
async function parseXlsx(buffer: Buffer): Promise<ProjectPattern> {
  const workbook = await loadSpreadsheet(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return computePattern("Excel Project", []);
  const sheetName = sheet.name;
  const rows = worksheetToObjects(sheet);

  if (rows.length === 0) return computePattern("Excel Project", []);

  // Try to extract the project name from a title-style cell before the header
  const projName: string = workbook.title || sheetName || "Excel Project";

  // Column-header normaliser: strip spaces, lowercase
  function norm(k: string): string { return k.replace(/\s+/g, "").toLowerCase(); }

  // Build a normalised key → raw key lookup from the first row's keys
  const rawKeys = Object.keys(rows[0]);
  const nk: Record<string, string> = {};
  for (const k of rawKeys) nk[norm(k)] = k;

  // Helper: read a numeric value tolerantly
  function num(row: Record<string, unknown>, ...candidates: string[]): number {
    for (const c of candidates) {
      const raw = row[nk[c] ?? c];
      const v = typeof raw === "number" ? raw : parseFloat(String(raw ?? ""));
      if (isFinite(v) && v !== 0) return v;
    }
    return 0;
  }
  function str(row: Record<string, unknown>, ...candidates: string[]): string {
    for (const c of candidates) {
      const raw = row[nk[c] ?? c];
      if (raw && String(raw).trim()) return String(raw).trim();
    }
    return "";
  }

  const activities: ParsedActivity[] = rows.map((row, i) => ({
    id:                    str(row, "activityid", "id", "taskid") || String(i + 1),
    name:                  str(row, "activityname", "taskname", "name", "description", "activity"),
    wbs:                   str(row, "wbs", "wbscode", "wbsname") || null,
    planned_duration_days: num(row, "plannedduration", "duration", "baselineduration", "durationdays"),
    actual_duration_days:  num(row, "actualduration", "actualdurationdays") || null,
    planned_start:         str(row, "plannedstart", "baselinestart", "start", "startdate") || null,
    planned_finish:        str(row, "plannedfinish", "baselinefinish", "finish", "finishdate") || null,
    actual_start:          str(row, "actualstart") || null,
    actual_finish:         str(row, "actualfinish") || null,
    planned_cost:          num(row, "plannedcost", "baselinecost", "budgetedcost", "cost", "totalcost"),
    actual_cost:           num(row, "actualcost", "actcost") || null,
    complete_pct:          num(row, "percentcomplete", "complete", "pctcomplete", "%complete"),
    float_days:            num(row, "totalfloat", "float") || null,
  })).filter(a => a.name.length > 0);

  return computePattern(projName, activities);
}

// ── CSV parser ────────────────────────────────────────────────────────────────
function parseCsv(content: string): ProjectPattern {
  const lines  = content.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return computePattern("CSV Project", []);

  const headers = lines[0].split(/,|\t/).map(h => h.trim().toLowerCase().replace(/["']/g, ""));

  function col(row: string[], candidates: string[]): string {
    for (const c of candidates) {
      const idx = headers.findIndex(h => h.includes(c));
      if (idx >= 0) return row[idx]?.replace(/["']/g, "").trim() ?? "";
    }
    return "";
  }

  const activities: ParsedActivity[] = lines.slice(1).map((line, i) => {
    const row = line.split(/,|\t/);
    const pDur = parseFloat(col(row, ["planned dur", "baseline dur", "orig dur", "duration"])) || 0;
    const aDurS = col(row, ["actual dur", "act dur"]);
    const aDur  = aDurS ? (parseFloat(aDurS) || null) : null;
    const pCost = parseFloat(col(row, ["planned cost", "budget", "baseline cost", "bcws"])) || 0;
    const aCostS = col(row, ["actual cost", "acwp", "act cost"]);
    const aCost  = aCostS ? (parseFloat(aCostS) || null) : null;
    const pct    = parseFloat(col(row, ["% complete", "pct", "percent"])) || 0;
    return {
      id:                    col(row, ["id", "task id", "activity id"]) || String(i),
      name:                  col(row, ["name", "task name", "activity", "description"]) || `Row ${i + 1}`,
      wbs:                   col(row, ["wbs", "wbs code"]) || null,
      planned_duration_days: pDur,
      actual_duration_days:  aDur,
      planned_start:         col(row, ["start", "planned start", "baseline start"]) || null,
      planned_finish:        col(row, ["finish", "end", "planned finish", "baseline finish"]) || null,
      actual_start:          col(row, ["actual start", "act start"]) || null,
      actual_finish:         col(row, ["actual finish", "act finish"]) || null,
      planned_cost:          pCost,
      actual_cost:           aCost,
      complete_pct:          pct,
      float_days:            parseFloat(col(row, ["float", "total float", "slack"])) || null,
    };
  }).filter(a => a.name && a.name !== `Row 0`);

  return computePattern("CSV Project", activities);
}

// ─── AI helpers ───────────────────────────────────────────────────────────────

const OAI_BASE = () => resolveOpenAICompatEndpoint().baseUrl;
const OAI_KEY  = () => resolveOpenAICompatEndpoint().apiKey;
const OAI_MODEL = () => resolveOpenAICompatEndpoint().model;
const OAI_IS_LOCAL = () => resolveOpenAICompatEndpoint().isLocal;

const PDF_EXTRACT_PROMPT = `You are a project controls analyst. Extract schedule data from this project schedule document.
Return ONLY a valid JSON object with this shape:
{
  "project_name": string,
  "activities": [
    {
      "id": string,
      "name": string,
      "wbs": string or null,
      "planned_duration_days": number,
      "actual_duration_days": number or null,
      "planned_start": "YYYY-MM-DD" or null,
      "planned_finish": "YYYY-MM-DD" or null,
      "actual_start": "YYYY-MM-DD" or null,
      "actual_finish": "YYYY-MM-DD" or null,
      "planned_cost": number,
      "actual_cost": number or null,
      "complete_pct": number,
      "float_days": number or null
    }
  ]
}
Use 0 for missing numbers. Use null for missing optional fields. No markdown.`;

async function extractPdfPattern(buffer: Buffer, mimeType: string): Promise<ProjectPattern> {
  const key = OAI_KEY();
  if (!OAI_IS_LOCAL() && !key) throw new Error("AI not configured — set AI_INTEGRATIONS_OPENAI_API_KEY or AI_PROVIDER_DEFAULT=local");

  const b64 = buffer.toString("base64");
  const res  = await fetch(`${OAI_BASE()}/chat/completions`, {
    method:  "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model:           OAI_MODEL(),
      messages: [{
        role:    "user",
        content: [
          { type: "image_url", image_url: { url: `data:${mimeType};base64,${b64}`, detail: "high" } },
          { type: "text",      text: PDF_EXTRACT_PROMPT },
        ],
      }],
      response_format: { type: "json_object" },
      max_tokens:      3000,
    }),
    signal: AbortSignal.timeout(45_000),
  });

  if (!res.ok) {
    const t = await res.text();
    throw new Error(`OpenAI PDF vision error ${res.status}: ${t.slice(0, 200)}`);
  }
  const j    = await res.json() as { choices: Array<{ message: { content: string } }> };
  const data  = JSON.parse(j.choices[0].message.content) as {
    project_name: string;
    activities: ParsedActivity[];
  };
  return computePattern(data.project_name ?? "PDF Project", data.activities ?? []);
}

// ── AI recommendation engine ──────────────────────────────────────────────────

const RECOMMEND_PROMPT = (projectType: string) => `\
You are a senior project controls specialist with deep experience in ${projectType} projects. \
You have been given JSON summaries of past completed projects: their planned vs actual durations, \
costs, SPI, CPI, and activity breakdowns. Analyse these patterns to recommend a probabilistic \
baseline for the NEW project described below.

Return ONLY a valid JSON object with this shape:
{
  "recommended_duration_days": { "p10": number, "p50": number, "p80": number, "p90": number },
  "recommended_budget": { "p10": number, "p50": number, "p80": number, "p90": number },
  "suggested_wbs": [
    {
      "phase": string,
      "description": string,
      "duration_pct": number,
      "budget_pct": number,
      "key_risks": string
    }
  ],
  "risk_factors": [
    { "risk": string, "likelihood": "Low"|"Medium"|"High", "schedule_impact_days": number, "cost_impact_pct": number, "mitigation": string }
  ],
  "lessons_learned": [string],
  "schedule_confidence": number,
  "cost_confidence": number,
  "analysis_notes": string
}
Use realistic numbers based on the historical data. For nuclear/construction projects: include regulatory, \
procurement, environmental, safety, and construction phases. schedule_confidence and cost_confidence \
are between 0 and 1. No markdown, no extra text.`;

async function generateRecommendation(
  patterns: ProjectPattern[],
  projectDescription: string,
  projectType: string,
  projectValue: number | null,
): Promise<Record<string, unknown>> {
  const key = OAI_KEY();
  if (!OAI_IS_LOCAL() && !key) throw new Error("AI not configured — set AI_INTEGRATIONS_OPENAI_API_KEY or AI_PROVIDER_DEFAULT=local");

  const summaries = patterns.map(p => ({
    name:                  p.project_name,
    total_activities:      p.total_activities,
    planned_days:          Math.round(p.total_planned_duration_days),
    actual_days:           p.total_actual_duration_days != null ? Math.round(p.total_actual_duration_days) : null,
    planned_cost:          Math.round(p.total_planned_cost),
    actual_cost:           p.total_actual_cost != null ? Math.round(p.total_actual_cost) : null,
    spi:                   p.spi != null ? parseFloat(p.spi.toFixed(3)) : null,
    cpi:                   p.cpi != null ? parseFloat(p.cpi.toFixed(3)) : null,
    avg_schedule_overrun:  p.avg_duration_variance_pct != null
      ? `${p.avg_duration_variance_pct.toFixed(1)}%` : null,
    avg_cost_overrun:      p.avg_cost_variance_pct != null
      ? `${p.avg_cost_variance_pct.toFixed(1)}%` : null,
  }));

  const userPrompt = [
    `Historical project patterns (${summaries.length} projects):`,
    JSON.stringify(summaries, null, 2),
    "",
    `New project description: ${projectDescription}`,
    `Project type: ${projectType}`,
    projectValue ? `Estimated project value: $${projectValue.toLocaleString()}` : "",
  ].join("\n");

  const res = await fetch(`${OAI_BASE()}/chat/completions`, {
    method:  "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model:           OAI_MODEL(),
      messages: [
        { role: "system", content: RECOMMEND_PROMPT(projectType) },
        { role: "user",   content: userPrompt },
      ],
      response_format: { type: "json_object" },
      max_tokens:      3000,
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!res.ok) {
    const t = await res.text();
    throw new Error(`AI recommend error ${res.status}: ${t.slice(0, 200)}`);
  }
  const j = await res.json() as { choices: Array<{ message: { content: string } }> };
  return JSON.parse(j.choices[0].message.content) as Record<string, unknown>;
}

// ─── multer setup ─────────────────────────────────────────────────────────────

const fpiUpload = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      "text/plain", "text/csv", "application/xml", "text/xml",
      "application/vnd.ms-project",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-excel",
      "application/pdf", "image/jpeg", "image/png", "image/webp",
    ];
    // also allow by extension if mimetype is generic
    const name = file.originalname.toLowerCase();
    const byExt = name.endsWith(".xer") || name.endsWith(".xml") || name.endsWith(".mpp")
      || name.endsWith(".csv") || name.endsWith(".xlsx") || name.endsWith(".xls")
      || name.endsWith(".pdf") || name.endsWith(".jpg") || name.endsWith(".png") || isCobraFilename(name);
    cb(null, allowed.includes(file.mimetype) || byExt);
  },
});

// ─── router ───────────────────────────────────────────────────────────────────

export const fpeIntelligenceRouter = Router();
const auth = [requireAuth, requireAdmin] as const;

// ── POST /fpe/intelligence/upload ─────────────────────────────────────────────
fpeIntelligenceRouter.post(
  "/fpe/intelligence/upload",
  ...auth,
  fpiUpload.single("file"),
  async (req, res) => {
    await ensureTables();
    if (!req.file) return res.status(400).json({ ok: false, error: "No file uploaded" });

    const name    = req.file.originalname.toLowerCase();
    const content = req.file.buffer.toString("utf8");
    const pType   = (req.body?.project_type as string) || "nuclear_construction";

    let pattern: ProjectPattern;
    let sourceFormat: string;

    try {
      if (isCobraFilename(name)) {
        pattern = parseCobraBackup(req.file.buffer).pattern;
        sourceFormat = "cobra_backup";
      } else if (name.endsWith(".xer")) {
        pattern      = parseP6Xer(content);
        sourceFormat = "p6_xer";
      } else if (name.endsWith(".xml") || name.endsWith(".mpp")) {
        pattern      = parseMspXml(content);
        sourceFormat = "msp_xml";
      } else if (name.endsWith(".csv") || req.file.mimetype === "text/csv") {
        pattern      = parseCsv(content);
        sourceFormat = "excel_csv";
      } else if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
        pattern      = await parseXlsx(req.file.buffer);
        sourceFormat = "excel_csv";
      } else if (name.endsWith(".pdf") || req.file.mimetype === "application/pdf") {
        // PDF: try text-parse first, vision fallback
        try {
          const { default: pdfParse } = await import("pdf-parse") as {
            default: (b: Buffer) => Promise<{ text: string }>;
          };
          const parsed = await pdfParse(req.file.buffer);
          if (parsed.text.length > 100) {
            // text-based PDF: try CSV-style parse on extracted text
            pattern = parseCsv(parsed.text);
            if (pattern.total_activities < 2) {
              // fall back to vision
              pattern = await extractPdfPattern(req.file.buffer, "image/jpeg");
            }
          } else {
            pattern = await extractPdfPattern(req.file.buffer, req.file.mimetype);
          }
        } catch {
          pattern = await extractPdfPattern(req.file.buffer, req.file.mimetype);
        }
        sourceFormat = "pdf";
      } else if (req.file.mimetype.startsWith("image/")) {
        pattern      = await extractPdfPattern(req.file.buffer, req.file.mimetype);
        sourceFormat = "pdf";
      } else {
        // try CSV as last resort
        pattern      = parseCsv(content);
        sourceFormat = "excel_csv";
      }

      const { rows } = await pool.query(
        `INSERT INTO fpe_intelligence_uploads
           (filename, source_format, project_type, project_name, pattern_json)
         VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [req.file.originalname, sourceFormat, pType, pattern.project_name, JSON.stringify(pattern)],
      );
      res.json({ ok: true, upload: rows[0], pattern });
    } catch (err: unknown) {
      res.status(isCobraFilename(req.file?.originalname ?? "") ? 422 : 500).json({ ok: false, error: String(err instanceof Error ? err.message : err) });
    }
  },
);

// ── GET /fpe/intelligence/uploads ─────────────────────────────────────────────
fpeIntelligenceRouter.get("/fpe/intelligence/uploads", ...auth, async (_req, res) => {
  await ensureTables();
  const { rows } = await pool.query(
    "SELECT * FROM fpe_intelligence_uploads ORDER BY created_at DESC",
  );
  res.json({ ok: true, uploads: rows });
});

// ── DELETE /fpe/intelligence/uploads/:id ──────────────────────────────────────
fpeIntelligenceRouter.delete("/fpe/intelligence/uploads/:id", ...auth, async (req, res) => {
  await ensureTables();
  await pool.query("DELETE FROM fpe_intelligence_uploads WHERE id=$1", [req.params.id]);
  res.json({ ok: true });
});

// ── POST /fpe/intelligence/recommend ─────────────────────────────────────────
fpeIntelligenceRouter.post("/fpe/intelligence/recommend", ...auth, async (req, res) => {
  await ensureTables();
  const {
    project_description,
    project_type = "nuclear construction",
    project_value,
    upload_ids,
  } = req.body ?? {};

  if (!project_description) {
    return res.status(400).json({ ok: false, error: "project_description required" });
  }

  // load requested uploads (or all if none specified)
  let query: string;
  let params: unknown[];
  if (Array.isArray(upload_ids) && upload_ids.length > 0) {
    query  = "SELECT pattern_json FROM fpe_intelligence_uploads WHERE id = ANY($1)";
    params = [upload_ids];
  } else {
    query  = "SELECT pattern_json FROM fpe_intelligence_uploads ORDER BY created_at DESC LIMIT 20";
    params = [];
  }

  const { rows } = await pool.query(query, params);
  if (!rows.length) {
    return res.status(400).json({ ok: false, error: "No project patterns uploaded yet — upload at least one schedule file first" });
  }

  const patterns = rows.map(r => r.pattern_json as ProjectPattern);

  try {
    const recommendation = await generateRecommendation(
      patterns,
      project_description,
      project_type,
      project_value ? Number(project_value) : null,
    );
    res.json({ ok: true, recommendation, based_on: patterns.length });
  } catch (err: unknown) {
    res.status(500).json({ ok: false, error: String(err instanceof Error ? err.message : err) });
  }
});

// ── GET /fpe/intelligence/status ──────────────────────────────────────────────
fpeIntelligenceRouter.get("/fpe/intelligence/status", ...auth, async (_req, res) => {
  await ensureTables();
  const { rows } = await pool.query(`
    SELECT
      COUNT(*)::int                                         AS total_uploads,
      COUNT(DISTINCT project_type)::int                     AS project_types,
      AVG((pattern_json->>'total_planned_duration_days')::numeric)::numeric(10,1) AS avg_planned_days,
      AVG((pattern_json->>'total_activities')::numeric)::numeric(10,1)            AS avg_activities
    FROM fpe_intelligence_uploads
  `);
  res.json({ ok: true, stats: rows[0] });
});
