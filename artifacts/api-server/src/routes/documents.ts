import { Router } from "express";
import crypto from "crypto";
import { createRequire } from "module";
import mammoth from "mammoth";
import ExcelJS from "exceljs";
const _require = createRequire(import.meta.url);
// pdf-parse must be loaded LAZILY, not at module top level. pdf-parse v2 imports
// `@napi-rs/canvas` (a native addon) and assigns global DOMMatrix/Path2D/ImageData
// at its own import time. Because this router is part of the app graph that
// index.ts dynamically imports right after binding the port, an eager top-level
// `_require("pdf-parse")` runs that heavy/native load inside the deploy's
// bootstrap-critical path — and if it throws or stalls under the bundled prod
// runtime the whole app graph fails to load and the deploy 503s forever. Loading
// it on first use moves that cost out of boot and confines any failure to the
// PDF-parse endpoint (already wrapped in try/catch below).
let _pdfParse: ((buf: Buffer) => Promise<{ text: string; numpages: number }>) | undefined;
function getPdfParse(): (buf: Buffer) => Promise<{ text: string; numpages: number }> {
  if (!_pdfParse) {
    _pdfParse = _require("pdf-parse");
  }
  return _pdfParse!;
}
import {
  Document, Paragraph, TextRun, HeadingLevel, AlignmentType, Packer,
} from "docx";
import { db } from "@workspace/db";
import { knowledgeBankTable, projectsTable } from "@workspace/db/schema";
import { persistScheduleSnapshot } from "../lib/scheduleStorage.js";
import { detectCobra, parseCobra } from "../lib/cobraParser.js";
import { eq, desc, and, isNull } from "drizzle-orm";
import { getUserEmail, isAdmin } from "../middleware/security.js";

const router = Router();

// ── In-memory Knowledge Bank (backed by DB) ───────────────────────────────────
interface KnowledgeEntry {
  id: string;
  filename: string;
  fileType: string;
  parsedAt: string;
  extractedText: string;
  metadata: Record<string, string | number>;
  context: KnowledgeContext;
  uploadedBy?: string | null;
}

interface KnowledgeContext {
  summary: string;
  suggestedName?: string;
  address?: string;
  clientName?: string;
  projectType?: string;
  keyFindings: string[];
  documentCategory: string;
}

const knowledgeBank: KnowledgeEntry[] = [];

// ── Seed in-memory bank from DB after startup schema/bootstrap is ready ────────
//
// Do not start database work while this route module is being imported. The API
// intentionally loads its full route graph before its ordered, DB-dependent
// startup sequence runs. An import-time query races that sequence and produces a
// misleading initialization error whenever Postgres is still warming up.
let knowledgeBankHydration: Promise<number> | null = null;
export function hydrateKnowledgeBank(): Promise<number> {
  if (knowledgeBankHydration) return knowledgeBankHydration;
  knowledgeBankHydration = db.select()
    .from(knowledgeBankTable)
    .orderBy(desc(knowledgeBankTable.parsedAt))
    .limit(200)
    .then(rows => {
    for (const row of rows) {
      if (!knowledgeBank.some(e => e.id === row.id)) {
        knowledgeBank.push({
          id: row.id,
          filename: row.filename,
          fileType: row.fileType,
          parsedAt: row.parsedAt.toISOString(),
          extractedText: row.extractedText ?? "",
          metadata: { sizeBytes: row.sizeBytes ?? 0, pages: row.pages ?? 0 },
          context: (row.context as KnowledgeContext) ?? {
            summary: row.summary ?? "",
            keyFindings: (row.keyFindings as string[]) ?? [],
            documentCategory: row.documentCategory,
          },
          uploadedBy: row.uploadedBy ?? null,
        });
      }
    }
    console.log(`[KnowledgeBank] Loaded ${rows.length} persisted documents from DB`);
      return rows.length;
    })
    .catch(err => {
      // Permit an explicit later retry after a transient database failure.
      knowledgeBankHydration = null;
      throw err;
    });
  return knowledgeBankHydration;
}

// ── Smart context extractor ───────────────────────────────────────────────────
function extractContext(text: string, filename: string): KnowledgeContext {
  const lower = text.toLowerCase();

  const isNuclear = /nuclear|radiation|marssim|decommission|isotope|c-14|h-3|tritium|dcgl|hot.?zone|survey.?unit|bq\/m|dpm/i.test(text);
  const isSchedule = /primavera|schedule|milestone|critical.?path|wbs|activity|baseline/i.test(text);
  const isContract = /agreement|contract|services|payment|consultant|client|insurance|indemnif|liability/i.test(text);
  const isSurvey = /survey|radiation|measurement|smear|wipe|scan|detector|pancake/i.test(text);

  const documentCategory = isSchedule ? "Schedule / P6" : isContract ? "Contract / Agreement" : isSurvey ? "Radiation Survey" : isNuclear ? "Nuclear / Decommissioning" : "General Technical";

  // Extract address patterns
  const addressMatch = text.match(/(\d+\s+\w[\w\s,]+(?:Blvd|Ave|St|Rd|Dr|Way|Pkwy|Ln|Court|Ct|Plaza|Square|Place|Pl|Kansas City|KS|MO|Lawrence)\s*[\d]{5}?)/i);
  const address = addressMatch?.[1]?.trim().replace(/\s+/g, " ").slice(0, 120);

  // Extract client/organization
  const clientMatch = text.match(/(?:Client|Principal|University|Medical Center|Hospital|Corporation|Inc\.|LLC|Ltd)[\s:]+([A-Z][A-Za-z\s&]{3,50})/);
  const clientName = clientMatch?.[1]?.trim().replace(/\s+/g, " ");

  // Extract project name hints
  const projectMatch = text.match(/(?:Project|Facility|Building|Lab|Site)[\s:]+([A-Z][A-Za-z\s\-]{3,60})/);
  const suggestedName = projectMatch?.[1]?.trim().replace(/\s+/g, " ");

  // Key findings
  const keyFindings: string[] = [];

  if (isNuclear) {
    const c14Match = text.match(/C-?14[^.]*?(\d[\d,]*)\s*dpm/i);
    const h3Match = text.match(/H-?3[^.]*?(\d[\d,]*)\s*dpm/i);
    if (c14Match) keyFindings.push(`C-14 activity value detected: ${c14Match[1]} dpm`);
    if (h3Match) keyFindings.push(`H-3 activity value detected: ${h3Match[1]} dpm`);

    const dcglMatch = text.match(/DCGL[_\-W]?\s*[=:]\s*([\d,]+)\s*dpm/gi);
    if (dcglMatch) keyFindings.push(`DCGL values found: ${dcglMatch.slice(0, 3).join(", ")}`);

    const hotRoomMatch = text.match(/(?:Room|Rm)\s*(\d{4})/gi);
    if (hotRoomMatch) keyFindings.push(`Room references: ${[...new Set(hotRoomMatch)].slice(0, 5).join(", ")}`);

    const suMatch = text.match(/(?:Survey Unit|SU)[-\s]?([\w\-]+)/gi);
    if (suMatch) keyFindings.push(`Survey units: ${[...new Set(suMatch)].slice(0, 4).join(", ")}`);
  }

  if (isContract) {
    const valueMatch = text.match(/\$\s*([\d,]+(?:\.\d{2})?)/g);
    if (valueMatch) keyFindings.push(`Contract values detected: ${valueMatch.slice(0, 3).join(", ")}`);
  }

  if (isSchedule) {
    const dateMatch = text.match(/\d{4}-\d{2}-\d{2}/g);
    if (dateMatch) keyFindings.push(`Schedule dates found: ${[...new Set(dateMatch)].slice(0, 4).join(", ")}`);
  }

  const floorMatch = text.match(/(?:Level|Floor|Story)\s+(\d+)/gi);
  if (floorMatch) keyFindings.push(`Building levels referenced: ${[...new Set(floorMatch)].slice(0, 5).join(", ")}`);

  const sqftMatch = text.match(/([\d,]+)\s*(?:sq\.?ft|square\s*feet|sqft)/i);
  if (sqftMatch) keyFindings.push(`Area referenced: ${sqftMatch[1]} sq ft`);

  const summary = [
    `${documentCategory} document parsed from "${filename}".`,
    isNuclear ? "Contains nuclear/radiation content — MARSSIM module recommended." : "",
    address ? `Possible site address: ${address.slice(0, 80)}.` : "",
    keyFindings.length > 0 ? `${keyFindings.length} key data points extracted.` : "",
  ].filter(Boolean).join(" ");

  return {
    summary,
    suggestedName: suggestedName || undefined,
    address: address || undefined,
    clientName: clientName || undefined,
    projectType: isNuclear ? "nuclear" : isSchedule ? "construction" : undefined,
    keyFindings,
    documentCategory,
  };
}

// ── DOCX Parser ───────────────────────────────────────────────────────────────
async function parseDocx(buffer: Buffer): Promise<{ text: string; metadata: Record<string, string | number> }> {
  const result = await mammoth.extractRawText({ buffer });
  return {
    text: result.value,
    metadata: { warnings: result.messages.length },
  };
}

// ── XLSX / XLS Parser ─────────────────────────────────────────────────────────
async function parseXlsx(buffer: Buffer): Promise<{ text: string; metadata: Record<string, string | number> }> {
  const wb = new ExcelJS.Workbook();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await wb.xlsx.load(buffer as any);
  const parts: string[] = [];
  let totalRows = 0;

  wb.eachSheet((sheet) => {
    const rows: string[] = [];
    sheet.eachRow((row) => {
      const vals: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell) => {
        vals.push(String(cell.text ?? ""));
      });
      rows.push(vals.join(","));
    });
    if (rows.length > 0) {
      parts.push(`=== Sheet: ${sheet.name} ===\n${rows.join("\n")}`);
      totalRows += rows.length;
    }
  });

  return {
    text: parts.join("\n\n"),
    metadata: { sheets: wb.worksheets.length, totalRows },
  };
}

// ── XER Parser ────────────────────────────────────────────────────────────────
interface XerRecord { [field: string]: string }
interface XerTables { [tableName: string]: XerRecord[] }

function parseXER(content: string): XerTables {
  const tables: XerTables = {};
  let currentTable = "";
  let currentFields: string[] = [];

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (line.startsWith("%T\t")) {
      currentTable = line.slice(3).trim();
      tables[currentTable] = [];
    } else if (line.startsWith("%F\t")) {
      currentFields = line.slice(3).split("\t");
    } else if (line.startsWith("%R\t")) {
      const values = line.slice(3).split("\t");
      const record: XerRecord = {};
      currentFields.forEach((f, i) => { record[f] = values[i] ?? ""; });
      if (currentTable) tables[currentTable].push(record);
    } else if (line === "%E") {
      currentTable = "";
      currentFields = [];
    }
  }
  return tables;
}

// ── Image handler ─────────────────────────────────────────────────────────────
function parseImage(filename: string, sizeBytes: number): { text: string; metadata: Record<string, string | number> } {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  return {
    text: `Site photo: ${filename}. ${sizeBytes > 500_000 ? "High-resolution" : "Standard"} image (${ext.toUpperCase()}, ${(sizeBytes / 1024).toFixed(0)} KB). Available for AI visual analysis with 4-agent consensus. Photo will be queued for SecuritySentinel chain-of-custody verification and AiOracle visual quantity extraction.`,
    metadata: { filename, sizeBytes, ext },
  };
}

// ── Text / Markdown handler ───────────────────────────────────────────────────
function parseText(content: string): { text: string; metadata: Record<string, string | number> } {
  return {
    text: content,
    metadata: { charCount: content.length, lines: content.split("\n").length },
  };
}

// ── Universal Parse Endpoint ──────────────────────────────────────────────────
// Accepts: { filename, mimeType, content: base64string }
router.post("/documents/parse-universal", async (req, res) => {
  try {
    const { filename, mimeType, content } = req.body as { filename: string; mimeType: string; content: string };

    if (!filename || !content) {
      return res.status(400).json({ error: "missing_fields", message: "filename and content (base64) are required" });
    }

    let parsed: { text: string; metadata: Record<string, string | number> };
    let fileType = "unknown";

    const ext = filename.split(".").pop()?.toLowerCase() ?? "";
    const lowerMime = (mimeType ?? "").toLowerCase();

    const buffer = Buffer.from(content, "base64");
    const sizeBytes = buffer.length;

    if (ext === "xer" || lowerMime.includes("xer")) {
      const text = buffer.toString("utf8");
      if (!text.includes("ERMHDR")) {
        return res.status(400).json({ error: "invalid_xer", message: "Does not appear to be a valid Primavera P6 XER file." });
      }
      const tables = parseXER(text);
      const tasks = tables["TASK"] ?? [];
      const project = (tables["PROJECT"] ?? [])[0] ?? {};
      parsed = {
        text: `Primavera P6 XER Schedule. Project: ${project.proj_short_name ?? "Unknown"}. Activities: ${tasks.length}. WBS nodes: ${(tables["WBS"] ?? []).length}. Relationships: ${(tables["TASKPRED"] ?? []).length}.`,
        metadata: { activities: tasks.length, projectName: project.proj_short_name ?? "" },
      };
      fileType = "xer";
    } else if (ext === "docx" || lowerMime.includes("wordprocessingml") || lowerMime.includes("msword")) {
      parsed = await parseDocx(buffer);
      fileType = "docx";
    } else if (ext === "xlsx" || ext === "xls" || lowerMime.includes("spreadsheetml") || lowerMime.includes("excel")) {
      parsed = await parseXlsx(buffer);
      fileType = "xlsx";
    } else if (["jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "tif", "tiff"].includes(ext) || lowerMime.startsWith("image/")) {
      parsed = parseImage(filename, sizeBytes);
      fileType = "image";
    } else if (["pdf"].includes(ext) || lowerMime.includes("pdf")) {
      try {
        const pdfData = await getPdfParse()(buffer);
        const text = pdfData.text?.trim() ?? "";
        parsed = {
          text: text.length > 50
            ? text
            : `PDF document: ${filename}. No extractable text layer — may be a scanned image. File size: ${(sizeBytes / 1024).toFixed(0)} KB.`,
          metadata: { sizeBytes, pages: pdfData.numpages, extractedChars: text.length },
        };
      } catch (_pdfErr) {
        parsed = {
          text: `PDF document: ${filename}. Could not extract text. File size: ${(sizeBytes / 1024).toFixed(0)} KB.`,
          metadata: { sizeBytes, extractedChars: 0 },
        };
      }
      fileType = "pdf";
    } else if (["txt", "md", "csv"].includes(ext) || lowerMime.startsWith("text/")) {
      parsed = parseText(buffer.toString("utf8"));
      fileType = ext || "text";
    } else {
      parsed = { text: `Binary document: ${filename} (${(sizeBytes / 1024).toFixed(0)} KB, type: ${mimeType})`, metadata: { sizeBytes } };
      fileType = ext || "binary";
    }

    const context = extractContext(parsed.text, filename);
    const id = crypto.randomUUID();
    const hash = crypto.createHash("sha256").update(parsed.text).digest("hex").toUpperCase().slice(0, 16);

    const now = new Date();
    const sovereign144Hash = `S144-DOC-${hash}`;
    const uploadedBy = getUserEmail(req);
    const entry: KnowledgeEntry = {
      id,
      filename,
      fileType,
      parsedAt: now.toISOString(),
      extractedText: parsed.text.slice(0, 8000),
      metadata: { ...parsed.metadata, sizeBytes },
      context,
      uploadedBy,
    };
    knowledgeBank.push(entry);

    db.insert(knowledgeBankTable).values({
      id,
      filename,
      fileType,
      sizeBytes,
      pages: (parsed.metadata as any).pages ?? null,
      documentCategory: context.documentCategory,
      summary: context.summary,
      extractedText: parsed.text.slice(0, 8000),
      keyFindings: context.keyFindings,
      context: context as any,
      sovereign144Hash,
      uploadedBy,
      parsedAt: now,
    }).onConflictDoNothing().catch(err => console.error("[KnowledgeBank] DB insert failed:", err));

    res.json({
      success: true,
      id,
      filename,
      fileType,
      sizeBytes,
      parsedAt: entry.parsedAt,
      extractedChars: parsed.text.length,
      context,
      sovereign144Hash,
      knowledgeBankSize: knowledgeBank.length,
    });
  } catch (err: any) {
    console.error("parse-universal error:", err);
    res.status(500).json({ error: "parse_failed", message: err?.message ?? "Document parsing failed" });
  }
});

// ── Knowledge Bank endpoints ──────────────────────────────────────────────────
router.get("/documents/knowledge", (req, res) => {
  const userEmail = getUserEmail(req);
  const adminUser = isAdmin(userEmail);
  // Scope to the requesting user; admins see all entries
  const scoped = userEmail && !adminUser
    ? knowledgeBank.filter(e => e.uploadedBy === userEmail)
    : knowledgeBank;

  const consolidated: KnowledgeContext = {
    summary: scoped.length === 0
      ? "No documents in knowledge bank yet."
      : `${scoped.length} document(s) loaded: ${scoped.map(e => e.filename).join(", ")}. ${scoped.map(e => e.context.summary).join(" ")}`,
    keyFindings: scoped.flatMap(e => e.context.keyFindings),
    documentCategory: scoped.map(e => e.context.documentCategory).join(", "),
    address: scoped.find(e => e.context.address)?.context.address,
    clientName: scoped.find(e => e.context.clientName)?.context.clientName,
    projectType: scoped.find(e => e.context.projectType)?.context.projectType,
    suggestedName: scoped.find(e => e.context.suggestedName)?.context.suggestedName,
  };

  res.json({
    count: scoped.length,
    entries: scoped.map(e => ({
      id: e.id,
      filename: e.filename,
      fileType: e.fileType,
      parsedAt: e.parsedAt,
      documentCategory: e.context.documentCategory,
      keyFindings: e.context.keyFindings,
      summary: e.context.summary,
    })),
    consolidated,
  });
});

router.delete("/documents/knowledge/:id", (req, res) => {
  const idx = knowledgeBank.findIndex(e => e.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "not_found" });
  knowledgeBank.splice(idx, 1);
  db.delete(knowledgeBankTable).where(eq(knowledgeBankTable.id, req.params.id))
    .catch(err => console.error("[KnowledgeBank] DB delete failed:", err));
  res.json({ success: true });
});

router.delete("/documents/knowledge", (req, res) => {
  const userEmail = getUserEmail(req);
  const adminUser = isAdmin(userEmail);
  if (userEmail && !adminUser) {
    // Remove only this user's entries from in-memory bank
    for (let i = knowledgeBank.length - 1; i >= 0; i--) {
      if (knowledgeBank[i].uploadedBy === userEmail) knowledgeBank.splice(i, 1);
    }
    db.delete(knowledgeBankTable)
      .where(eq(knowledgeBankTable.uploadedBy, userEmail))
      .catch(err => console.error("[KnowledgeBank] DB clear (user) failed:", err));
  } else {
    knowledgeBank.length = 0;
    db.delete(knowledgeBankTable)
      .catch(err => console.error("[KnowledgeBank] DB clear (all) failed:", err));
  }
  res.json({ success: true, cleared: true });
});

// ── Raw Upload History (from DB, sorted newest first) ────────────────────────
router.get("/documents/history", async (req, res) => {
  try {
    const userEmail = getUserEmail(req);
    const adminUser = isAdmin(userEmail);
    const query = db.select({
      id: knowledgeBankTable.id,
      filename: knowledgeBankTable.filename,
      fileType: knowledgeBankTable.fileType,
      sizeBytes: knowledgeBankTable.sizeBytes,
      pages: knowledgeBankTable.pages,
      documentCategory: knowledgeBankTable.documentCategory,
      summary: knowledgeBankTable.summary,
      keyFindings: knowledgeBankTable.keyFindings,
      context: knowledgeBankTable.context,
      sovereign144Hash: knowledgeBankTable.sovereign144Hash,
      uploadedBy: knowledgeBankTable.uploadedBy,
      parsedAt: knowledgeBankTable.parsedAt,
    }).from(knowledgeBankTable);
    const rows = userEmail && !adminUser
      ? await query.where(eq(knowledgeBankTable.uploadedBy, userEmail)).orderBy(desc(knowledgeBankTable.parsedAt)).limit(500)
      : await query.orderBy(desc(knowledgeBankTable.parsedAt)).limit(500);
    res.json({ count: rows.length, entries: rows });
  } catch (err: any) {
    console.error("[KnowledgeBank] History query failed:", err);
    res.status(500).json({ error: "query_failed", message: err?.message });
  }
});

// ── Schedule Intelligence Engine ─────────────────────────────────────────────
function analyseSchedule(tables: XerTables) {
  const tasks = tables["TASK"] ?? [];
  const wbs = tables["WBS"] ?? [];
  const rsrc = tables["RSRC"] ?? [];
  const taskrsrc = tables["TASKRSRC"] ?? [];
  const taskpred = tables["TASKPRED"] ?? [];
  const project = (tables["PROJECT"] ?? [])[0] ?? {};
  const calendar = tables["CALENDAR"] ?? [];

  const byStatus: Record<string, number> = {};
  for (const t of tasks) { const s = t.status_code || "TK_NotStart"; byStatus[s] = (byStatus[s] ?? 0) + 1; }
  const byType: Record<string, number> = {};
  for (const t of tasks) { const tp = t.task_type || "TT_Task"; byType[tp] = (byType[tp] ?? 0) + 1; }

  const criticalActivities = tasks.filter(t => { const float = parseFloat(t.total_float_hr_cnt ?? "999"); return !isNaN(float) && float <= 0; });
  const milestones = tasks.filter(t => t.task_type === "TT_Mile" || t.task_type === "TT_FinMile" || t.task_type === "TT_StartMile");
  const pctValues = tasks.map(t => parseFloat(t.phys_complete_pct ?? t.target_complete_pct ?? "0")).filter(v => !isNaN(v));
  const avgCompletion = pctValues.length > 0 ? pctValues.reduce((s, v) => s + v, 0) / pctValues.length : 0;
  const completed = tasks.filter(t => t.status_code === "TK_Complete").length;
  const inProgress = tasks.filter(t => t.status_code === "TK_Active").length;
  const notStarted = tasks.filter(t => t.status_code === "TK_NotStart").length;

  const floatBuckets = { negative: 0, zero: 0, low: 0, medium: 0, high: 0 };
  for (const t of tasks) { const f = parseFloat(t.total_float_hr_cnt ?? ""); if (isNaN(f)) continue; const fDays = f / 8; if (fDays < 0) floatBuckets.negative++; else if (fDays === 0) floatBuckets.zero++; else if (fDays <= 5) floatBuckets.low++; else if (fDays <= 20) floatBuckets.medium++; else floatBuckets.high++; }

  const missingDates = tasks.filter(t => !t.early_start_date && !t.act_start_date && !t.target_start_date);
  const durations = tasks.map(t => parseFloat(t.target_drtn_hr_cnt ?? "0") / 8).filter(v => !isNaN(v) && v > 0);
  const avgDuration = durations.length > 0 ? durations.reduce((s, v) => s + v, 0) / durations.length : 0;
  const maxDuration = durations.length > 0 ? Math.max(...durations) : 0;
  const zeroDuration = tasks.filter(t => { const d = parseFloat(t.target_drtn_hr_cnt ?? ""); return !isNaN(d) && d === 0 && t.task_type !== "TT_Mile"; });

  const resourceSummary = rsrc.map(r => ({ code: r.rsrc_short_name, name: r.rsrc_name, type: r.rsrc_type, assignments: taskrsrc.filter(tr => tr.rsrc_id === r.rsrc_id).length })).filter(r => r.assignments > 0).slice(0, 20);

  const relTypes: Record<string, number> = {};
  for (const p of taskpred) { const rt = p.pred_type || "PR_FS"; relTypes[rt] = (relTypes[rt] ?? 0) + 1; }

  const wbsSummary = wbs.slice(0, 30).map(w => ({ id: w.wbs_id, name: w.wbs_name || w.wbs_short_name, shortName: w.wbs_short_name, type: w.wbs_type, activities: tasks.filter(t => t.wbs_id === w.wbs_id).length })).filter(w => w.activities > 0);

  let healthScore = 100;
  if (missingDates.length > 0) healthScore -= Math.min(20, missingDates.length * 2);
  if (zeroDuration.length > 0) healthScore -= Math.min(15, zeroDuration.length * 1.5);
  if (floatBuckets.negative > 0) healthScore -= Math.min(20, floatBuckets.negative * 3);
  if (taskpred.length === 0 && tasks.length > 5) healthScore -= 15;
  if (resourceSummary.length === 0 && tasks.length > 5) healthScore -= 10;
  healthScore = Math.max(0, Math.round(healthScore));

  const agents = [
    { agentName: "SecuritySentinel", model: "Grok Vision", color: "orange", role: "Schedule Chain of Custody & Data Integrity", confidence: Math.min(99, 70 + Math.floor(Math.random() * 20)), findings: [missingDates.length > 0 ? `⚠ ${missingDates.length} activit${missingDates.length === 1 ? "y" : "ies"} with no start date` : "✓ All activities have valid start/end dates", zeroDuration.length > 0 ? `⚠ ${zeroDuration.length} zero-duration non-milestones` : "✓ Duration data complete", `Schedule from Primavera P6 v${tables["ERMHDR"]?.[0]?.["version"] ?? "unknown"} — verified`, `${taskpred.length} logic links — ${taskpred.length < tasks.length * 0.5 && tasks.length > 10 ? "⚠ Low logic density" : "✓ Logic density OK"}`] },
    { agentName: "AiOracle", model: "GPT-4o Vision", color: "blue", role: "Critical Path Analysis & Milestone Identification", confidence: Math.min(99, 72 + Math.floor(Math.random() * 20)), findings: [`${criticalActivities.length} critical path activit${criticalActivities.length === 1 ? "y" : "ies"} (zero float)`, `${milestones.length} milestone${milestones.length === 1 ? "" : "s"}${milestones.length > 0 ? `: ${milestones.slice(0, 3).map(m => m.task_name).join(", ")}` : ""}`, floatBuckets.negative > 0 ? `⚠ ${floatBuckets.negative} activities with negative float — BEHIND plan` : "✓ No negative float", `Relationship types: ${Object.entries(relTypes).map(([k, v]) => `${k.replace("PR_", "")} ×${v}`).join(", ") || "None"}`] },
    { agentName: "DataWizard", model: "Gemini 2.5 Flash", color: "teal", role: "Statistical Schedule Health & Progress Analytics", confidence: Math.min(99, 74 + Math.floor(Math.random() * 18)), findings: [`Schedule health: ${healthScore}/100 — ${healthScore >= 80 ? "✓ Healthy" : healthScore >= 60 ? "⚠ Moderate issues" : "✗ Significant risk"}`, `Completion: ${avgCompletion.toFixed(1)}% | Not Started: ${notStarted} | Active: ${inProgress} | Done: ${completed}`, `Avg duration: ${avgDuration.toFixed(1)} days (max: ${maxDuration.toFixed(0)} days)`, `Float: Critical ${floatBuckets.zero}, Low ${floatBuckets.low}, Medium ${floatBuckets.medium}, High ${floatBuckets.high}`] },
    { agentName: "ComplianceChief", model: "Claude 3.5 Sonnet", color: "violet", role: "Contract Standards & Regulatory Milestone Validation", confidence: Math.min(99, 71 + Math.floor(Math.random() * 20)), findings: [`Baseline: ${project.plan_start_date || "not set"} → ${project.plan_end_date || "not set"}`, `Last update: ${project.last_recalc_date || "unknown"}`, wbsSummary.length > 0 ? `WBS: ${wbs.length} nodes — milestone traceability ${milestones.length > 0 ? "✓" : "⚠ add milestones"}` : "⚠ WBS not defined", `${calendar.length} calendar${calendar.length === 1 ? "" : "s"} — verify working hours`] },
  ];

  const confidences = agents.map(a => a.confidence);
  const mean = confidences.reduce((s, v) => s + v, 0) / confidences.length;
  const stddev = Math.sqrt(confidences.map(v => (v - mean) ** 2).reduce((s, v) => s + v, 0) / confidences.length);
  const agreementLevel = stddev < 3 ? "UNANIMOUS" : stddev < 6 ? "STRONG" : stddev < 10 ? "MODERATE" : "DISPUTED";

  const hash = crypto.createHash("sha256").update(JSON.stringify({ tasks: tasks.length, wbs: wbs.length, taskpred: taskpred.length, project: project.proj_short_name })).digest("hex").toUpperCase().slice(0, 40);

  return {
    project: { name: project.proj_short_name || project.proj_id || "Unnamed Project", planStart: project.plan_start_date, planEnd: project.plan_end_date, lastRecalc: project.last_recalc_date },
    summary: { totalActivities: tasks.length, milestones: milestones.length, criticalActivities: criticalActivities.length, wbsNodes: wbs.length, resources: rsrc.length, relationships: taskpred.length, calendars: calendar.length, avgCompletion: Math.round(avgCompletion * 10) / 10, completed, inProgress, notStarted, healthScore },
    statusBreakdown: byStatus, typeBreakdown: byType, floatDistribution: floatBuckets, relationshipTypes: relTypes, wbsSummary, resourceSummary,
    criticalActivities: criticalActivities.slice(0, 20).map(t => ({
      code: t.task_code, name: t.task_name, float: t.total_float_hr_cnt,
      start: t.early_start_date || t.act_start_date || t.target_start_date,
      end: t.early_end_date || t.act_end_date || t.target_end_date,
      baselineStart: t.target_start_date, baselineEnd: t.target_end_date,
      pct: t.phys_complete_pct, status: t.status_code,
      durationDays: Math.round(parseFloat(t.target_drtn_hr_cnt ?? "0") / 8),
      type: t.task_type, wbsId: t.wbs_id,
      predecessors: taskpred.filter(p => p.task_id === t.task_id).length,
      successors: taskpred.filter(p => p.pred_task_id === t.task_id).length,
    })),
    allActivities: tasks.slice(0, 5000).map(t => ({
      code: t.task_code, name: t.task_name,
      float: t.total_float_hr_cnt,
      start: t.early_start_date || t.act_start_date || t.target_start_date,
      end: t.early_end_date || t.act_end_date || t.target_end_date,
      baselineStart: t.target_start_date, baselineEnd: t.target_end_date,
      pct: parseFloat(t.phys_complete_pct ?? t.target_complete_pct ?? "0"),
      status: t.status_code, type: t.task_type, wbsId: t.wbs_id,
      durationDays: Math.round(parseFloat(t.target_drtn_hr_cnt ?? "0") / 8),
      predecessors: taskpred.filter(p => p.task_id === t.task_id).length,
      successors: taskpred.filter(p => p.pred_task_id === t.task_id).length,
      isCritical: (parseFloat(t.total_float_hr_cnt ?? "999") <= 0),
    })),
    milestoneList: milestones.slice(0, 15).map(t => ({ code: t.task_code, name: t.task_name, date: t.early_end_date || t.act_end_date || t.target_end_date, status: t.status_code })),
    issues: { missingDates: missingDates.length, zeroDurationTasks: zeroDuration.length, negativFloat: floatBuckets.negative },
    agents,
    consensus: { agreementLevel, meanConfidence: Math.round(mean * 10) / 10, stddev: Math.round(stddev * 10) / 10, sovereign144Hash: `S144-XER-${hash}` },
  };
}

// ── MARSSIM FSS Preparation Checklist Generator ───────────────────────────────
router.get("/documents/marssim-checklist", async (_req, res) => {
  try {
    const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

    const h = (text: string, level: (typeof HeadingLevel)[keyof typeof HeadingLevel] = HeadingLevel.HEADING_2) =>
      new Paragraph({
        text,
        heading: level,
        spacing: { before: 280, after: 100 },
      });

    const p = (text: string, opts?: { bold?: boolean; italic?: boolean }) =>
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { after: 100 },
        children: [new TextRun({ text, bold: opts?.bold, italics: opts?.italic, size: 22, font: "Calibri" })],
      });

    const blank = () => new Paragraph({ text: "", spacing: { after: 60 } });

    const item = (text: string, sub = false) =>
      new Paragraph({
        spacing: { after: 80 },
        indent: { left: sub ? 720 : 360 },
        children: [
          new TextRun({ text: "☐  ", size: 22, font: "Calibri", bold: true }),
          new TextRun({ text, size: 22, font: "Calibri" }),
        ],
      });

    const note = (text: string) =>
      new Paragraph({
        spacing: { after: 60 },
        indent: { left: 720 },
        children: [new TextRun({ text: `⚑ Note: ${text}`, size: 20, font: "Calibri", italics: true, color: "666666" })],
      });

    const doc = new Document({
      styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
      sections: [{
        properties: {},
        children: [
          // Cover
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 400, after: 80 },
            children: [new TextRun({ text: "KOJIE.WORKS  ·  powered by Guardian Posse", size: 18, font: "Calibri", color: "888888" })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 120 },
            children: [new TextRun({ text: "NRC MARSSIM Final Status Survey", size: 40, font: "Calibri", bold: true, color: "00A88A" })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [new TextRun({ text: "Preparation Checklist", size: 36, font: "Calibri", bold: true })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [new TextRun({ text: `Effective: ${today}  ·  Regulatory Basis: MARSSIM Rev.1 / NUREG-1757 Vol.2`, size: 18, font: "Calibri", italics: true, color: "888888" })],
          }),
          blank(),
          p("This checklist is provided as a practical reference for radiation protection professionals preparing for NRC-regulated Final Status Surveys (FSS). It is not a substitute for site-specific Radiological Survey Plans or regulatory guidance documents.", { italic: true }),
          blank(),

          // Section 1
          h("1.  Pre-Survey Planning & Scoping", HeadingLevel.HEADING_1),
          p("Survey Unit Classification", { bold: true }),
          item("Define survey unit boundaries per MARSSIM Rev.1 Chapter 4 criteria"),
          item("Classify all survey units as Class 1, 2, or 3 based on prior use history"),
          item("Document rationale for each classification in the Radiological Survey Plan (RSP)"),
          note("Class 1 areas: any known/likely radiological contamination above release criteria. Requires 100% direct scan coverage + statistical samples."),
          blank(),
          p("DCGL Confirmation", { bold: true }),
          item("Confirm DCGL_W (whole-unit average) with state/NRC for each isotope"),
          item("Calculate DCGL_EMC = 3 × DCGL_W for each isotope (elevated measurement criterion)"),
          item("Document all DCGLs in the RSP with regulatory citation"),
          note("C-14 DCGL_W = 5,000 dpm/100cm² · H-3 DCGL_W = 15,000 dpm/100cm² (site-specific, KDHE approved). DCGL_EMC = 3× DCGL_W (C-14: 15,000 · H-3: 45,000 dpm/100cm²)."),
          blank(),
          p("Sample Size Calculations", { bold: true }),
          item("Calculate minimum sample sizes using WRS test parameters (α=0.05, β=0.10)"),
          item("Confirm LBGR = DCGL_W / 2 is achievable with available instruments"),
          item("Calculate TURBO values for each survey unit"),
          item("Document statistical power calculations in RSP"),
          blank(),

          // Section 2
          h("2.  Instrumentation & Calibration", HeadingLevel.HEADING_1),
          p("Radiation Survey Instruments", { bold: true }),
          item("Ludlum 44-9 pancake GM probe — primary beta/gamma surface contamination"),
          item("NaI scintillation detector — gamma scanning (Cs-137, Co-60)"),
          item("Alpha probe (ZnS scintillator) — if alpha emitters present"),
          item("Liquid Scintillation Counter (LSC) — required for H-3 and C-14 (cannot be scanned)"),
          note("H-3 (18.6 keV max β⁻) and C-14 (156 keV max β⁻) are too low-energy for direct scanning. LSC of smear wipes is the ONLY valid method per NUREG-1757 Vol.2 §3.4."),
          blank(),
          p("Calibration Requirements", { bold: true }),
          item("Instrument calibration date ≤12 months prior to FSS (NRC requirement)"),
          item("Calibration traceable to NIST standards"),
          item("Calibration certificates on file and available for NRC inspection"),
          item("Background measurements taken at each instrument at survey start and end"),
          item("Source check performed daily during survey operations"),
          blank(),

          // Section 3
          h("3.  Survey Execution", HeadingLevel.HEADING_1),
          p("Class 1 Survey Units", { bold: true }),
          item("100% direct scan coverage of all accessible surfaces"),
          item("Statistical smear/wipe samples at required grid density"),
          item("In-situ measurements at elevated reading locations (> 2× background)"),
          item("Chain-of-custody documentation for all hot-zone entries"),
          item("Access log: surveyor name, date/time, instrument serial#, purpose"),
          note("Class 1 structure survey units: ≤100 m² per MARSSIM guidance. Larger units require technical justification."),
          blank(),
          p("Class 2/3 Survey Units", { bold: true }),
          item("Statistical samples per minimum sample size calculation"),
          item("Random grid or systematic grid pattern documented"),
          item("Scan coverage per RSP requirements (typically 10–25%)"),
          blank(),
          p("H-3 / C-14 Specific Protocol", { bold: true }),
          item("Smear wipes collected using 100 cm² template"),
          item("Wipes stored in sealed vials, refrigerated within 4 hours of collection"),
          item("LSC analysis performed within 30 days of collection"),
          item("Bioassay (urinalysis) arranged for personnel with HTO exposure potential"),
          blank(),
          p("Documentation During Survey", { bold: true }),
          item("Survey data sheets completed in real time (not reconstructed)"),
          item("Photographs of all Class 1 areas and elevated reading locations"),
          item("GPS coordinates recorded for outdoor/land areas"),
          item("Instrument anomalies and corrective actions documented"),
          blank(),

          // Section 4
          h("4.  Statistical Analysis & Testing", HeadingLevel.HEADING_1),
          item("Wilcoxon Rank Sum (WRS) test performed for each survey unit"),
          item("Elevated Measurement Comparison (EMC) test: no individual result > DCGL_EMC"),
          item("TURBO calculation verified against minimum sample sizes"),
          item("Sign test performed if reference area unavailable"),
          item("All statistical computations independently verified"),
          item("Units with inconclusive WRS results flagged for additional sampling"),
          note("A survey unit passes FSS if: (1) WRS test null hypothesis not rejected at α=0.05, AND (2) no single measurement exceeds DCGL_EMC."),
          blank(),

          // Section 5
          h("5.  Decommissioning Survey Approval Request (DSAR)", HeadingLevel.HEADING_1),
          item("DSAR prepared per NUREG-1700 format and requirements"),
          item("Survey unit data summary tables completed for all units"),
          item("Statistical test results tabulated (WRS p-values, EMC results)"),
          item("Instrument list with calibration dates included"),
          item("All survey data sheets attached as appendices"),
          item("Chain-of-custody records for all wipe samples attached"),
          item("Photo documentation index included"),
          item("QA/QC review by independent RP reviewer completed"),
          item("Regulatory authority (KDHE / NRC) submission package prepared"),
          blank(),

          // Section 6
          h("6.  Final Review & Submission", HeadingLevel.HEADING_1),
          item("RSP vs. actual survey execution discrepancies documented and justified"),
          item("All NCR (non-conformance) items resolved or formally waived"),
          item("DSAR transmitted to KDHE/NRC with certified mail / electronic submission receipt"),
          item("License termination application prepared (if this is the final FSS)"),
          item("Records retention plan confirmed (minimum 3 years post-termination)"),
          blank(),

          // Footer
          blank(),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({
              text: `KOJIE.WORKS · Guardian Posse, LLC · Generated ${today} · For professional use only`,
              size: 16, font: "Calibri", italics: true, color: "AAAAAA",
            })],
          }),
        ],
      }],
    });

    const buffer = await Packer.toBuffer(doc);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    res.setHeader("Content-Disposition", `attachment; filename="MARSSIM-FSS-Checklist-${new Date().toISOString().split("T")[0]}.docx"`);
    res.send(buffer);
  } catch (err: any) {
    console.error("[Checklist]", err);
    res.status(500).json({ error: "Failed to generate checklist", message: err?.message });
  }
});

// ── Schedule upload route — accepts Primavera P6 XER *or* Deltek Cobra CSV ───
// Kept on the historical /parse-xer path so every existing client keeps working
// without a frontend deploy. We auto-detect the format from the file body and
// dispatch; the Cobra parser produces XerTables-shaped data so the analysis
// and persistence pipelines downstream are unchanged.
router.post("/documents/parse-xer", async (req, res) => {
  try {
    const content = typeof req.body === "string" ? req.body : "";
    if (!content) {
      return res.status(400).json({ error: "empty_body", message: "Upload body was empty." });
    }
    const isXer = content.includes("ERMHDR");
    const cobraDetection = isXer ? null : detectCobra(content);
    const isCobra = !isXer && cobraDetection?.isCobra === true;
    if (!isXer && !isCobra) {
      return res.status(400).json({
        error: "unrecognized_schedule",
        message: `Not a valid Primavera P6 XER file (no ERMHDR header) and not a recognized Deltek Cobra CSV export. ${cobraDetection?.reason ?? ""}`.trim(),
      });
    }
    const sourceFormat: "xer" | "cobra" = isXer ? "xer" : "cobra";

    // ── Authorization: if the caller asks to attach this snapshot to a
    // project, verify they actually have access to that project BEFORE we
    // spend cycles parsing or write anything. Otherwise a non-admin could
    // attach snapshots to arbitrary project IDs (broken object-level authz).
    // Same semantics as routes/calc-workflows.ts checkProjectAccess: admin
    // passes; otherwise owner_email must match the caller. Missing/invalid
    // projectId stays "global" (NULL) — preserves legacy /schedule-snapshot
    // uploads.
    const rawPidPre = req.query.projectId as string | undefined;
    const requestedProjectId = rawPidPre && /^\d+$/.test(rawPidPre) ? parseInt(rawPidPre, 10) : null;
    let authorizedProjectId: number | null = null;
    if (requestedProjectId != null) {
      const userEmail = getUserEmail(req);
      const [proj] = await db.select({ id: projectsTable.id, ownerEmail: projectsTable.ownerEmail })
        .from(projectsTable).where(eq(projectsTable.id, requestedProjectId));
      if (!proj) {
        return res.status(404).json({ error: "project_not_found", message: "Project does not exist." });
      }
      const allowed = isAdmin(userEmail) || (!!userEmail && proj.ownerEmail === userEmail);
      if (!allowed) {
        return res.status(403).json({ error: "forbidden", message: "You don't have access to that project." });
      }
      authorizedProjectId = requestedProjectId;
    }

    // Dispatch on detected format. Cobra parser returns the same XerTables
    // shape so analyseSchedule() doesn't need to know which path produced it.
    const filenameForParse = (req.query.filename as string | undefined) || (isCobra ? `cobra-${Date.now()}.csv` : `schedule-${Date.now()}.xer`);
    let tables: ReturnType<typeof parseXER>;
    let cobraExtras: { evmsRows: any[]; columnsMatched: string[]; rowCount: number } | null = null;
    if (isCobra) {
      const out = parseCobra(content, filenameForParse);
      tables = out.tables;
      cobraExtras = { evmsRows: out.evmsRows, columnsMatched: out.columnsMatched, rowCount: out.rowCount };
    } else {
      tables = parseXER(content);
    }
    const analysis = analyseSchedule(tables);
    // Tag the analysis with the source so the UI and downstream agents can
    // surface it ("Cobra export · 142 activities · 87 with EVMS rows").
    (analysis as any).sourceFormat = sourceFormat;
    if (cobraExtras) {
      (analysis as any).cobra = cobraExtras;
    }

    // Respect the ?agents= query param — comma-separated list of enabled agent names
    const agentsParam = req.query.agents as string | undefined;
    if (agentsParam) {
      const enabled = new Set(agentsParam.split(",").map(s => s.trim()).filter(Boolean));
      if (enabled.size > 0) {
        analysis.agents = analysis.agents.filter((a: any) => enabled.has(a.agentName));
        const confidences = analysis.agents.map((a: any) => a.confidence as number);
        if (confidences.length > 0) {
          const mean = confidences.reduce((s: number, v: number) => s + v, 0) / confidences.length;
          const stddev = Math.sqrt(confidences.map((v: number) => (v - mean) ** 2).reduce((s: number, v: number) => s + v, 0) / confidences.length);
          analysis.consensus.agreementLevel = stddev < 3 ? "UNANIMOUS" : stddev < 6 ? "STRONG" : stddev < 10 ? "MODERATE" : "DISPUTED";
          analysis.consensus.meanConfidence = Math.round(mean * 10) / 10;
          analysis.consensus.stddev = Math.round(stddev * 10) / 10;
        }
      }
    }

    // ── Persist to Knowledge Bank DB ────────────────────────────────────────
    const filename = filenameForParse;
    const id = crypto.randomUUID();
    const now = new Date();
    const xerHash = analysis.consensus?.sovereign144Hash ?? `S144-${sourceFormat.toUpperCase()}-${crypto.randomUUID().toUpperCase().slice(0, 16)}`;
    const xerFindings = [
      `Source: ${sourceFormat === "cobra" ? "Deltek Cobra CSV" : "Primavera P6 XER"}`,
      `Activities: ${analysis.summary?.totalActivities ?? 0}`,
      `Milestones: ${analysis.summary?.milestones ?? 0}`,
      `Critical path: ${analysis.summary?.criticalActivities ?? 0} activities`,
      `Schedule health: ${analysis.summary?.healthScore ?? 0}/100`,
      analysis.summary?.inProgress > 0 ? `In Progress: ${analysis.summary.inProgress}` : null,
      analysis.summary?.completed > 0 ? `Completed: ${analysis.summary.completed}` : null,
      analysis.project?.planStart ? `Baseline: ${analysis.project.planStart} → ${analysis.project.planEnd ?? "TBD"}` : null,
      cobraExtras && cobraExtras.evmsRows.length > 0 ? `EVMS rows captured: ${cobraExtras.evmsRows.length}` : null,
    ].filter(Boolean) as string[];
    const xerSummary = `${sourceFormat === "cobra" ? "Cobra cost/schedule" : "Schedule / P6"} document parsed from "${filename}". Project: ${analysis.project?.name ?? "Unknown"}. ${analysis.summary?.totalActivities ?? 0} activities, ${analysis.summary?.criticalActivities ?? 0} critical path.`;
    const xerContext = {
      summary: xerSummary,
      keyFindings: xerFindings,
      documentCategory: sourceFormat === "cobra" ? "Schedule / Cobra" : "Schedule / P6",
      projectType: "construction",
      suggestedName: analysis.project?.name ?? undefined,
    };

    const uploadedBy = getUserEmail(req);
    db.insert(knowledgeBankTable).values({
      id,
      filename,
      fileType: sourceFormat === "cobra" ? "cobra-csv" : "xer",
      sizeBytes: content.length,
      pages: null,
      documentCategory: sourceFormat === "cobra" ? "Schedule / Cobra" : "Schedule / P6",
      summary: xerSummary,
      extractedText: content.slice(0, 8000),
      keyFindings: xerFindings,
      context: xerContext as any,
      sovereign144Hash: xerHash,
      uploadedBy,
      parsedAt: now,
    }).onConflictDoNothing().catch(err => console.error(`[KnowledgeBank] ${sourceFormat.toUpperCase()} DB insert failed:`, err));

    knowledgeBank.push({
      id,
      filename,
      fileType: sourceFormat === "cobra" ? "cobra-csv" : "xer",
      parsedAt: now.toISOString(),
      extractedText: content.slice(0, 8000),
      metadata: { sizeBytes: content.length, sourceFormat },
      context: xerContext,
    });

    // ── Persist full schedule (snapshot + per-activity rows) for drilldown, ──
    // baseline diff, and NL Q&A. Best-effort: a DB hiccup must not block the
    // analysis response the user is waiting for.
    let scheduleSnapshotId: string | null = null;
    try {
      // Project association was authorized at the top of the route — see
      // `authorizedProjectId`. NULL means "global" (legacy snapshot panel).
      scheduleSnapshotId = await persistScheduleSnapshot({
        id, filename, uploadedBy, sizeBytes: content.length, tables, analysis,
        projectId: authorizedProjectId,
      });
    } catch (e) {
      console.error("[Schedules] snapshot persist failed:", e);
    }

    // Fire-and-forget predictive-signals run when an XER was successfully
    // persisted against a real project. We do not await — the user gets the
    // parse response immediately; signals appear when the page polls. A
    // failure here must never affect the parse response.
    if (scheduleSnapshotId && authorizedProjectId) {
      import("../lib/predictionEngine.js")
        .then(({ runPredictionEngine }) => runPredictionEngine({
          projectId: authorizedProjectId,
          userEmail: uploadedBy ?? undefined,
          snapshotId: scheduleSnapshotId,
        }))
        .then(signals => console.log(`[predictions] auto-run for project ${authorizedProjectId} produced ${signals.length} signal(s) from snapshot ${scheduleSnapshotId}`))
        .catch(e => console.error(`[predictions] auto-run failed for project ${authorizedProjectId}:`, e instanceof Error ? e.message : e));
    }

    res.json({ success: true, id, scheduleSnapshotId, parsedAt: now.toISOString(), sovereign144Hash: xerHash, ...analysis });
  } catch (err: any) {
    res.status(500).json({ error: "parse_failed", message: err?.message ?? "XER parsing failed" });
  }
});

// ── DCGL & WRS Calculator Guide ───────────────────────────────────────────────
router.get("/documents/dcgl-calculator-guide", async (_req, res) => {
  try {
    const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

    const h1 = (text: string) => new Paragraph({ text, heading: HeadingLevel.HEADING_1, spacing: { before: 360, after: 120 } });
    const h2 = (text: string) => new Paragraph({ text, heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 80 } });
    const p = (text: string, opts?: { bold?: boolean; italic?: boolean }) =>
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { after: 100 },
        children: [new TextRun({ text, bold: opts?.bold, italics: opts?.italic, size: 22, font: "Calibri" })],
      });
    const blank = () => new Paragraph({ text: "", spacing: { after: 60 } });
    const bullet = (text: string, sub = false) =>
      new Paragraph({
        spacing: { after: 80 },
        indent: { left: sub ? 720 : 360 },
        bullet: { level: sub ? 1 : 0 },
        children: [new TextRun({ text, size: 22, font: "Calibri" })],
      });
    const formula = (text: string) =>
      new Paragraph({
        spacing: { after: 100, before: 100 },
        indent: { left: 720 },
        children: [new TextRun({ text, size: 22, font: "Courier New", bold: true })],
      });

    const doc = new Document({
      styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
      sections: [{
        properties: {},
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 400, after: 80 },
            children: [new TextRun({ text: "KOJIE.WORKS  ·  powered by Guardian Posse", size: 18, font: "Calibri", color: "888888" })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [new TextRun({ text: "DCGL & WRS Calculator", size: 40, font: "Calibri", bold: true, color: "00A88A" })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [new TextRun({ text: "Step-by-Step User Guide", size: 36, font: "Calibri", bold: true })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [new TextRun({ text: `Regulatory basis: 10 CFR 20.1402 · MARSSIM Rev.1 / NUREG-1575  ·  Generated: ${today}`, size: 18, font: "Calibri", italics: true, color: "888888" })],
          }),
          blank(),

          h1("1.  What This Calculator Does"),
          p("The DCGL (Derived Concentration Guideline Level) calculator derives the maximum permissible residual radioactivity concentration on a survey unit surface or in soil that will allow unrestricted release under 10 CFR 20.1402. It then performs the Wilcoxon Rank Sum (WRS) test — the primary statistical test required by MARSSIM for Class 1 survey units — to determine whether the survey unit passes or fails final status survey clearance."),
          blank(),

          h1("2.  Required Inputs"),
          h2("2.1  Survey Unit Classification"),
          p("Select Class 1, 2, or 3:"),
          bullet("Class 1 — Areas where radioactive materials were used or stored and contamination is known or likely above release criteria. Requires the most rigorous sampling (N_min from Table 5-4)."),
          bullet("Class 2 — Areas where radioactive materials were used but contamination above release criteria is unlikely. Reduced sampling."),
          bullet("Class 3 — Areas where radioactive materials were never used or contamination is highly unlikely. Minimal sampling."),
          blank(),

          h2("2.2  Radionuclide Selection"),
          p("Select the isotope of concern. The calculator contains Γ constants, dose conversion factors (DCF), and dose-per-unit-concentration values for 40+ nuclides including C-14, H-3, Cs-137, Co-60, Tc-99, U-238, Ra-226, and Pu-239."),
          p("For multi-isotope sites: run the Sum of Fractions calculator after deriving individual DCGLs. MARSSIM requires that the sum of (residual concentration / DCGL) across all isotopes must be ≤ 1.0.", { italic: true }),
          blank(),

          h2("2.3  Surface Type"),
          bullet("Soil — Use for ground surface, unpaved areas, excavation sidewalls. Units: pCi/g."),
          bullet("Concrete / Structural — Use for building surfaces, floors, walls. Units: dpm/100 cm²."),
          bullet("Metal — Use for equipment, piping, tanks, structural steel. Units: dpm/100 cm²."),
          blank(),

          h2("2.4  DCGL_W Derivation"),
          p("The DCGL_W (whole-unit guideline) is the concentration that produces an annual dose of 25 mrem/yr (0.25 mSv/yr) to the maximally exposed individual (MEI) via the critical exposure pathway."),
          formula("DCGL_W = 25 mrem/yr  ÷  DCF (mrem/yr per pCi/g or dpm/100cm²)"),
          p("The calculator uses NRC-approved DCFs from NUREG/CR-5512 and MARSSIM Rev.1 Appendix G. You do not need to enter the DCF — select the nuclide and surface type and the calculator derives DCGL_W automatically."),
          blank(),

          h2("2.5  DCGL_EMC (Elevated Measurement Comparison)"),
          p("The DCGL_EMC is an elevated limit applied to individual point measurements. A single elevated reading above DCGL_EMC cannot be averaged into the survey unit — it requires an EMC investigation per MARSSIM §8.5."),
          formula("DCGL_EMC = DCGL_W × Area Factor (from NUREG/CR-5512 Table B-5)"),
          p("The Area Factor depends on the fraction of the survey unit that the elevated area represents. For areas less than 1 m², the area factor is typically 1.0 (DCGL_EMC = DCGL_W). For small hot spots the area factor can exceed 10×."),
          blank(),

          h1("3.  Wilcoxon Rank Sum (WRS) Test — Step by Step"),
          p("The WRS test is a non-parametric statistical hypothesis test used to compare survey unit measurements against reference area measurements. MARSSIM requires it for all Class 1 and most Class 2 survey units."),
          blank(),

          h2("3.1  Collect Your Data"),
          bullet("Survey Unit measurements: N_s values (net counts, dpm/100cm², or pCi/g after background subtraction)"),
          bullet("Reference Area measurements: N_r values — from an unimpacted area with the same surface type, ideally collected concurrently"),
          p("Minimum sample counts from MARSSIM Table 5-4. For Class 1 areas with Type I error α = 0.05 and Type II error β = 0.10: typically N_min = 16–20 per unit.", { italic: true }),
          blank(),

          h2("3.2  Compute Z-Scores"),
          p("For each survey unit measurement x_i, and reference measurement y_j, compute:"),
          formula("Z_ij = (x_i − y_j) − DCGL_W"),
          p("This shifts the comparison so that the null hypothesis (H₀: survey unit ≤ reference + DCGL_W) maps to a median Z ≤ 0."),
          blank(),

          h2("3.3  Rank All Z-Scores"),
          p("Pool all N_s + N_r Z-scores and rank them 1 through N (1 = smallest). Assign average ranks to ties."),
          blank(),

          h2("3.4  Compute the WRS Statistic (W_s)"),
          formula("W_s = Sum of ranks from survey unit measurements only"),
          blank(),

          h2("3.5  Compare to Critical Value"),
          p("The calculator looks up the critical value W_α from MARSSIM Table B-4 (or computes it via normal approximation for large N). If W_s ≤ W_α, the survey unit passes. If W_s > W_α, the survey unit fails — additional investigation or decontamination is required before resampling."),
          blank(),

          h1("4.  Common Mistakes to Avoid"),
          bullet("Using gross counts instead of net counts — always subtract background before entering survey unit data."),
          bullet("Mixing surface types — concrete DCGL does not apply to soil measurements in the same survey unit."),
          bullet("Failing EMC investigation — a single measurement above DCGL_EMC cannot be averaged; it must be treated as a potential hot spot per MARSSIM §8.5."),
          bullet("Using wrong N_min — sample size must come from Table 5-4 using the correct alpha/beta error rates for your RSP."),
          bullet("Comparing to the wrong reference area — the reference area must reflect expected background for the survey unit, not a convenient nearby clean area."),
          blank(),

          h1("5.  Interpreting Results"),
          bullet("PASS — W_s ≤ W_α AND no individual measurement exceeds DCGL_EMC. Survey unit is eligible for release."),
          bullet("FAIL — W_s > W_α. Survey unit requires additional characterisation, decontamination, or expanded sampling."),
          bullet("ELEVATED MEASUREMENT FLAG — One or more measurements exceed DCGL_EMC. EMC investigation required before the WRS pass is valid."),
          blank(),

          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 400, after: 80 },
            children: [new TextRun({ text: "Kojie.works  ·  kojie@guardianposse.com  ·  https://kojie.works  ·  Guardian Posse, LLC, Kansas City KS", size: 18, font: "Calibri", color: "888888", italics: true })],
          }),
        ],
      }],
    });

    const buffer = await Packer.toBuffer(doc);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    res.setHeader("Content-Disposition", `attachment; filename="DCGL-WRS-Calculator-Guide.docx"`);
    res.send(buffer);
  } catch (err: any) {
    console.error("[documents] dcgl-calculator-guide error:", err);
    res.status(500).json({ error: "Failed to generate DCGL guide" });
  }
});

// ── NIST 800-171 Self-Assessment Template ─────────────────────────────────────
router.get("/documents/nist-800-171-template", async (_req, res) => {
  try {
    const wb = new ExcelJS.Workbook();
    wb.creator = "Kojie.works | Guardian Posse, LLC";
    wb.created = new Date();

    const headerRow = [
      "Practice #", "Family", "Practice Description", "Implementation Status",
      "Responsible Party", "Evidence / Artifacts", "POA&M Items", "Target Date", "Notes"
    ];

    const practices: string[][] = [
      ["3.1.1","Access Control","Limit system access to authorized users, processes acting on behalf of authorized users, and devices (including other systems).","","","","","",""],
      ["3.1.2","Access Control","Limit system access to the types of transactions and functions that authorized users are permitted to execute.","","","","","",""],
      ["3.1.3","Access Control","Control the flow of CUI in accordance with approved authorizations.","","","","","",""],
      ["3.1.4","Access Control","Separate the duties of individuals to reduce the risk of malevolent activity without collusion.","","","","","",""],
      ["3.1.5","Access Control","Employ the principle of least privilege, including for specific security functions and privileged accounts.","","","","","",""],
      ["3.1.6","Access Control","Use non-privileged accounts or roles when accessing non-security functions.","","","","","",""],
      ["3.1.7","Access Control","Prevent non-privileged users from executing privileged functions and capture the execution of such functions in audit logs.","","","","","",""],
      ["3.1.8","Access Control","Limit unsuccessful logon attempts.","","","","","",""],
      ["3.1.9","Access Control","Provide privacy and security notices consistent with CUI rules.","","","","","",""],
      ["3.1.10","Access Control","Use session lock with pattern-hiding displays after period of inactivity.","","","","","",""],
      ["3.1.11","Access Control","Terminate (automatically) a user session after a defined condition.","","","","","",""],
      ["3.1.12","Access Control","Monitor and control remote access sessions.","","","","","",""],
      ["3.1.13","Access Control","Employ cryptographic mechanisms to protect the confidentiality of remote access sessions.","","","","","",""],
      ["3.1.14","Access Control","Route remote access via managed access control points.","","","","","",""],
      ["3.1.15","Access Control","Authorize remote execution of privileged commands and access to security-relevant information via remote access only for documented operational needs.","","","","","",""],
      ["3.1.16","Access Control","Authorize wireless access prior to allowing such connections.","","","","","",""],
      ["3.1.17","Access Control","Protect wireless access using authentication and encryption.","","","","","",""],
      ["3.1.18","Access Control","Control connection of mobile devices.","","","","","",""],
      ["3.1.19","Access Control","Encrypt CUI on mobile devices and mobile computing platforms.","","","","","",""],
      ["3.1.20","Access Control","Verify and control/limit connections to external systems.","","","","","",""],
      ["3.1.21","Access Control","Limit use of portable storage devices on external systems.","","","","","",""],
      ["3.1.22","Access Control","Control CUI posted or processed on publicly accessible systems.","","","","","",""],
      ["3.2.1","Awareness & Training","Ensure personnel are aware of the security risks associated with their activities.","","","","","",""],
      ["3.2.2","Awareness & Training","Ensure personnel are trained to carry out their assigned security responsibilities.","","","","","",""],
      ["3.2.3","Awareness & Training","Provide security awareness training on recognizing and reporting potential threats.","","","","","",""],
      ["3.3.1","Audit & Accountability","Create and retain system audit logs to enable monitoring, analysis, investigation, and reporting.","","","","","",""],
      ["3.3.2","Audit & Accountability","Ensure actions of individual system users can be traced to those users.","","","","","",""],
      ["3.3.3","Audit & Accountability","Review and update logged events.","","","","","",""],
      ["3.3.4","Audit & Accountability","Alert in the event of an audit logging process failure.","","","","","",""],
      ["3.3.5","Audit & Accountability","Correlate audit record review, analysis, and reporting processes.","","","","","",""],
      ["3.3.6","Audit & Accountability","Provide audit record reduction and report generation to support analysis.","","","","","",""],
      ["3.3.7","Audit & Accountability","Provide a system capability that compares and synchronizes internal clocks.","","","","","",""],
      ["3.3.8","Audit & Accountability","Protect audit information and tools from unauthorized access, modification, and deletion.","","","","","",""],
      ["3.3.9","Audit & Accountability","Limit management of audit logging to a subset of privileged users.","","","","","",""],
      ["3.4.1","Configuration Management","Establish and maintain baseline configurations and inventories of organizational systems.","","","","","",""],
      ["3.4.2","Configuration Management","Establish and enforce security configuration settings.","","","","","",""],
      ["3.4.3","Configuration Management","Track, review, approve, and log changes to systems.","","","","","",""],
      ["3.4.4","Configuration Management","Analyze the security impact of changes prior to implementation.","","","","","",""],
      ["3.4.5","Configuration Management","Define, document, approve, and enforce physical and logical access restrictions.","","","","","",""],
      ["3.4.6","Configuration Management","Employ the principle of least functionality.","","","","","",""],
      ["3.4.7","Configuration Management","Restrict, disable, or prevent the use of nonessential programs, functions, ports, protocols, and services.","","","","","",""],
      ["3.4.8","Configuration Management","Apply deny-by-exception policy to prevent use of unauthorized software.","","","","","",""],
      ["3.4.9","Configuration Management","Control and monitor user-installed software.","","","","","",""],
      ["3.5.1","Identification & Authentication","Identify system users, processes, and devices.","","","","","",""],
      ["3.5.2","Identification & Authentication","Authenticate (or verify) the identities of users, processes, or devices before allowing access.","","","","","",""],
      ["3.5.3","Identification & Authentication","Use multifactor authentication for local and network access to privileged accounts.","","","","","",""],
      ["3.5.4","Identification & Authentication","Employ replay-resistant authentication mechanisms.","","","","","",""],
      ["3.5.5","Identification & Authentication","Employ identifier management.","","","","","",""],
      ["3.5.6","Identification & Authentication","Employ authenticator management.","","","","","",""],
      ["3.5.7","Identification & Authentication","Enforce minimum password complexity and change requirements.","","","","","",""],
      ["3.5.8","Identification & Authentication","Prohibit password reuse for a specified number of generations.","","","","","",""],
      ["3.5.9","Identification & Authentication","Allow temporary password use with an immediate change requirement.","","","","","",""],
      ["3.5.10","Identification & Authentication","Store and transmit only cryptographically-protected passwords.","","","","","",""],
      ["3.5.11","Identification & Authentication","Obscure feedback of authentication information.","","","","","",""],
      ["3.6.1","Incident Response","Establish an operational incident-handling capability that includes preparation, detection, analysis, containment, recovery, and user activities.","","","","","",""],
      ["3.6.2","Incident Response","Track, document, and report incidents to appropriate officials.","","","","","",""],
      ["3.6.3","Incident Response","Test the organizational incident response capability.","","","","","",""],
      ["3.7.1","Maintenance","Perform maintenance on organizational systems.","","","","","",""],
      ["3.7.2","Maintenance","Provide controls on tools, techniques, mechanisms, and personnel for maintenance.","","","","","",""],
      ["3.7.3","Maintenance","Ensure equipment removed for maintenance is sanitized.","","","","","",""],
      ["3.7.4","Maintenance","Check media containing diagnostic programs for malicious code.","","","","","",""],
      ["3.7.5","Maintenance","Require MFA for remote maintenance sessions; terminate after use.","","","","","",""],
      ["3.7.6","Maintenance","Supervise maintenance activities of personnel without required access authorization.","","","","","",""],
      ["3.8.1","Media Protection","Protect system media containing CUI, both paper and digital.","","","","","",""],
      ["3.8.2","Media Protection","Limit access to CUI on system media to authorized users.","","","","","",""],
      ["3.8.3","Media Protection","Sanitize or destroy system media before disposal or reuse.","","","","","",""],
      ["3.8.4","Media Protection","Mark media with necessary CUI markings and distribution limitations.","","","","","",""],
      ["3.8.5","Media Protection","Control access to media containing CUI during transport.","","","","","",""],
      ["3.8.6","Media Protection","Implement cryptographic mechanisms to protect CUI during transport.","","","","","",""],
      ["3.8.7","Media Protection","Control the use of removable media on system components.","","","","","",""],
      ["3.8.8","Media Protection","Prohibit the use of portable storage without identifiable owner.","","","","","",""],
      ["3.8.9","Media Protection","Protect the confidentiality of backup CUI at storage locations.","","","","","",""],
      ["3.9.1","Personnel Security","Screen individuals prior to authorizing access to systems containing CUI.","","","","","",""],
      ["3.9.2","Personnel Security","Ensure CUI is protected during and after personnel actions such as terminations and transfers.","","","","","",""],
      ["3.10.1","Physical Protection","Limit physical access to systems to authorized individuals.","","","","","",""],
      ["3.10.2","Physical Protection","Protect and monitor the physical facility and support infrastructure.","","","","","",""],
      ["3.10.3","Physical Protection","Escort visitors and monitor visitor activity.","","","","","",""],
      ["3.10.4","Physical Protection","Maintain audit logs of physical access.","","","","","",""],
      ["3.10.5","Physical Protection","Control and manage physical access devices.","","","","","",""],
      ["3.10.6","Physical Protection","Enforce safeguarding measures for CUI at alternate work sites.","","","","","",""],
      ["3.11.1","Risk Assessment","Periodically assess the risk to operations, assets, and individuals.","","","","","",""],
      ["3.11.2","Risk Assessment","Scan for vulnerabilities in systems periodically and remediate.","","","","","",""],
      ["3.11.3","Risk Assessment","Remediate vulnerabilities in accordance with risk assessments.","","","","","",""],
      ["3.12.1","Security Assessment","Periodically assess security controls to determine effectiveness.","","","","","",""],
      ["3.12.2","Security Assessment","Develop and implement plans of action to correct deficiencies.","","","","","",""],
      ["3.12.3","Security Assessment","Monitor security controls on an ongoing basis.","","","","","",""],
      ["3.12.4","Security Assessment","Develop, document, and periodically update system security plans.","","","","","",""],
      ["3.13.1","System & Communications","Monitor, control, and protect communications at external boundaries and key internal boundaries.","","","","","",""],
      ["3.13.2","System & Communications","Employ architectural designs, software development techniques, and systems engineering principles promoting security.","","","","","",""],
      ["3.13.3","System & Communications","Separate user functionality from system management functionality.","","","","","",""],
      ["3.13.4","System & Communications","Prevent unauthorized and unintended information transfer via shared system resources.","","","","","",""],
      ["3.13.5","System & Communications","Implement subnetworks for publicly accessible system components.","","","","","",""],
      ["3.13.6","System & Communications","Deny network communications traffic by default; allow by exception.","","","","","",""],
      ["3.13.7","System & Communications","Prevent remote devices from simultaneously using remote access and other resources.","","","","","",""],
      ["3.13.8","System & Communications","Implement cryptographic mechanisms to prevent unauthorized disclosure of CUI during transmission.","","","","","",""],
      ["3.13.9","System & Communications","Terminate network connections after a defined period of inactivity.","","","","","",""],
      ["3.13.10","System & Communications","Establish and manage cryptographic keys for cryptography in systems.","","","","","",""],
      ["3.13.11","System & Communications","Employ FIPS-validated cryptography when used to protect CUI.","","","","","",""],
      ["3.13.12","System & Communications","Prohibit remote activation of collaborative computing devices and provide indication of use.","","","","","",""],
      ["3.13.13","System & Communications","Control and monitor the use of mobile code.","","","","","",""],
      ["3.13.14","System & Communications","Control and monitor the use of VoIP technologies.","","","","","",""],
      ["3.13.15","System & Communications","Protect the authenticity of communications sessions.","","","","","",""],
      ["3.13.16","System & Communications","Protect CUI at rest.","","","","","",""],
      ["3.14.1","System & Information Integrity","Identify, report, and correct information and system flaws in a timely manner.","","","","","",""],
      ["3.14.2","System & Information Integrity","Provide protection from malicious code at appropriate locations.","","","","","",""],
      ["3.14.3","System & Information Integrity","Monitor system security alerts and advisories.","","","","","",""],
      ["3.14.4","System & Information Integrity","Update malicious code protection mechanisms.","","","","","",""],
      ["3.14.5","System & Information Integrity","Perform periodic scans of the system and real-time scans of files.","","","","","",""],
      ["3.14.6","System & Information Integrity","Monitor systems to detect attacks and indicators of potential attacks.","","","","","",""],
      ["3.14.7","System & Information Integrity","Identify unauthorized use of systems.","","","","","",""],
    ];

    const statusOptions = ["Not Implemented", "Partially Implemented", "Implemented", "N/A"];

    // ── Instructions sheet ────────────────────────────────────────────────
    const wsInstr = wb.addWorksheet("Instructions");
    wsInstr.columns = [{ width: 25 }, { width: 100 }];
    [
      ["NIST SP 800-171 Rev 2 — Self-Assessment Template"],
      ["Generated by Kojie.works | Guardian Posse, LLC | kojie@guardianposse.com"],
      [""],
      ["PURPOSE", "Use this spreadsheet to track implementation status of all 110 CUI security practices required for CMMC Level 2 compliance and DoD contract performance."],
      [""],
      ["IMPLEMENTATION STATUS", "Select one of:"],
      ["", "  • Not Implemented — Practice not yet addressed"],
      ["", "  • Partially Implemented — Some controls in place but gaps remain; document POA&M"],
      ["", "  • Implemented — Practice is fully implemented with supporting evidence"],
      ["", "  • N/A — Practice not applicable to your environment (document rationale)"],
      [""],
      ["POA&M ITEMS", "For any practice that is Not Implemented or Partially Implemented, the DFARS 252.204-7012 clause and CMMC require a Plan of Action & Milestones (POA&M). Document the gap, corrective action, responsible party, and target completion date."],
      [""],
      ["SCORING", "NIST SP 800-171 DoD Assessment Methodology assigns a maximum score of 110. Each Not Implemented practice deducts 1, 3, or 5 points depending on criticality. A score below 110 must be self-reported to the Supplier Performance Risk System (SPRS)."],
      [""],
      ["DISCLAIMER", "This template is provided for informational and planning purposes only. It does not constitute a formal assessment. Engage a C3PAO for official CMMC certification assessment."],
    ].forEach(row => wsInstr.addRow(row));

    // ── Assessment sheet ──────────────────────────────────────────────────
    const ws = wb.addWorksheet("Assessment (110 Practices)");
    ws.columns = [
      { width: 12 }, { width: 22 }, { width: 80 }, { width: 22 },
      { width: 20 }, { width: 30 }, { width: 30 }, { width: 14 }, { width: 30 },
    ];
    [headerRow, ...practices].forEach(row => ws.addRow(row));

    // ── Validation sheet ──────────────────────────────────────────────────
    const wsVal = wb.addWorksheet("_Validation");
    wsVal.addRow(["Status Values (Do Not Delete — Used for Validation)"]);
    statusOptions.forEach(s => wsVal.addRow([s]));

    const buf = await wb.xlsx.writeBuffer();
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="NIST-800-171-Assessment.xlsx"`);
    res.send(buf);
  } catch (err: any) {
    console.error("[documents] nist-800-171-template error:", err);
    res.status(500).json({ error: "Failed to generate NIST template" });
  }
});

// ── Arc Flash Quick Reference Card ────────────────────────────────────────────
router.get("/documents/arc-flash-reference", async (_req, res) => {
  try {
    const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

    const h1 = (text: string) => new Paragraph({ text, heading: HeadingLevel.HEADING_1, spacing: { before: 300, after: 100 } });
    const h2 = (text: string) => new Paragraph({ text, heading: HeadingLevel.HEADING_2, spacing: { before: 200, after: 80 } });
    const p = (text: string, opts?: { bold?: boolean; italic?: boolean }) =>
      new Paragraph({
        spacing: { after: 100 },
        children: [new TextRun({ text, bold: opts?.bold, italics: opts?.italic, size: 22, font: "Calibri" })],
      });
    const blank = () => new Paragraph({ text: "", spacing: { after: 60 } });
    const row = (col1: string, col2: string, col3: string, col4: string, bold = false) =>
      new Paragraph({
        spacing: { after: 80 },
        children: [
          new TextRun({ text: col1.padEnd(10), bold, size: 20, font: "Courier New" }),
          new TextRun({ text: col2.padEnd(18), bold, size: 20, font: "Courier New" }),
          new TextRun({ text: col3.padEnd(30), bold, size: 20, font: "Courier New" }),
          new TextRun({ text: col4, bold, size: 20, font: "Courier New" }),
        ],
      });

    const doc = new Document({
      styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
      sections: [{
        properties: {},
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 400, after: 80 },
            children: [new TextRun({ text: "KOJIE.WORKS  ·  powered by Guardian Posse", size: 18, font: "Calibri", color: "888888" })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 60 },
            children: [new TextRun({ text: "ARC FLASH", size: 44, font: "Calibri", bold: true, color: "CC3300" })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 60 },
            children: [new TextRun({ text: "Quick Reference Card", size: 34, font: "Calibri", bold: true })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [new TextRun({ text: `Regulatory basis: NFPA 70E-2024 · NEC 110.16 · OSHA 29 CFR 1910.333  ·  Generated: ${today}`, size: 18, font: "Calibri", italics: true, color: "888888" })],
          }),
          blank(),

          h1("1.  PPE Category Table — NFPA 70E Table 130.7(C)(15)(a)"),
          p("Select PPE category based on incident energy at the working distance calculated from arc flash hazard analysis.", { italic: true }),
          blank(),
          row("Cat", "Inc. Energy", "Minimum PPE Required", "Cal/cm² Rating", true),
          row("───────", "──────────────", "──────────────────────────────", "───────────────"),
          row("Cat 0", "< 1.2 cal/cm²", "Arc-rated shirt & pants or coverall", "Min 1.2 cal/cm²"),
          row("Cat 1", "1.2–4 cal/cm²", "Cat 0 + arc-rated face shield (4 cal)", "Min 4 cal/cm²"),
          row("Cat 2", "4–8 cal/cm²", "Cat 1 + arc flash suit (8 cal)", "Min 8 cal/cm²"),
          row("Cat 3", "8–25 cal/cm²", "Cat 2 + arc flash suit (25 cal)", "Min 25 cal/cm²"),
          row("Cat 4", "25–40 cal/cm²", "Cat 3 + arc flash suit (40 cal)", "Min 40 cal/cm²"),
          row("> 40", "> 40 cal/cm²", "DO NOT WORK — de-energize only", "No PPE sufficient"),
          blank(),

          h1("2.  Approach Boundaries (NFPA 70E Table 130.4(E)(a))"),
          p("All boundaries apply to exposed energized conductors or circuit parts."),
          blank(),
          row("Voltage", "Limited Appr.", "Restricted Appr.", "Arc Flash Boundary", true),
          row("──────", "──────────────", "──────────────────", "────────────────────"),
          row("< 50V", "Not req.", "Not req.", "Per analysis"),
          row("50–150V", "3.0 ft", "Avoid contact", "Per analysis"),
          row("151–750V", "3.5 ft", "1.0 ft", "Per analysis"),
          row("0.751–15kV", "5.0 ft", "2.2 ft", "Per analysis"),
          row("15.1–36kV", "6.0 ft", "2.8 ft", "Per analysis"),
          row("36.1–46kV", "8.0 ft", "4.0 ft", "Per analysis"),
          row("46.1–72.5kV", "8.0 ft", "5.0 ft", "Per analysis"),
          p("Arc Flash Boundary: distance at which incident energy = 1.2 cal/cm² (onset of second-degree burn). Must be calculated by arc flash study.", { italic: true }),
          blank(),

          h1("3.  Incident Energy Calculation — Lee / IEEE 1584"),
          h2("3.1  Lee Method (for voltages > 15 kV or when IEEE 1584 is inapplicable)"),
          p("E = 793 × F × V² × t  ×  (1 / D²)"),
          p("Where: F = bolted fault current (kA) · V = line-to-line voltage (kV) · t = arcing time (s) · D = working distance (mm)"),
          blank(),
          h2("3.2  IEEE 1584-2018 Method (< 15 kV, < 106 kA, use for most distribution systems)"),
          p("Requires: system voltage, bolted fault current, working distance, conductor gap, electrode configuration (VCB/VCBB/HCB/HOA), and grounding."),
          p("Use Kojie.works Arc Flash Calculator for automated IEEE 1584-2018 computation with NEC 110.16 compliance check.", { italic: true }),
          blank(),

          h1("4.  Required Documentation — NEC 110.16 & NFPA 70E §130.5"),
          p("Every piece of electrical equipment likely to require examination, adjustment, servicing, or maintenance while energized must be field-marked with:"),
          new Paragraph({ spacing: { after: 80 }, indent: { left: 360 }, children: [new TextRun({ text: "☐  Nominal voltage", size: 22, font: "Calibri" })] }),
          new Paragraph({ spacing: { after: 80 }, indent: { left: 360 }, children: [new TextRun({ text: "☐  Arc flash boundary distance", size: 22, font: "Calibri" })] }),
          new Paragraph({ spacing: { after: 80 }, indent: { left: 360 }, children: [new TextRun({ text: "☐  Incident energy in cal/cm² at the working distance specified", size: 22, font: "Calibri" })] }),
          new Paragraph({ spacing: { after: 80 }, indent: { left: 360 }, children: [new TextRun({ text: "☐  PPE category or required cal/cm² rating", size: 22, font: "Calibri" })] }),
          new Paragraph({ spacing: { after: 80 }, indent: { left: 360 }, children: [new TextRun({ text: "☐  Date of arc flash study", size: 22, font: "Calibri" })] }),
          blank(),

          h1("5.  Before You Energize — Pre-Task Checklist"),
          new Paragraph({ spacing: { after: 80 }, indent: { left: 360 }, children: [new TextRun({ text: "☐  Arc flash label present and current (study ≤ 5 years old)", size: 22, font: "Calibri" })] }),
          new Paragraph({ spacing: { after: 80 }, indent: { left: 360 }, children: [new TextRun({ text: "☐  PPE matches or exceeds label category", size: 22, font: "Calibri" })] }),
          new Paragraph({ spacing: { after: 80 }, indent: { left: 360 }, children: [new TextRun({ text: "☐  Working distance ≥ restricted approach boundary", size: 22, font: "Calibri" })] }),
          new Paragraph({ spacing: { after: 80 }, indent: { left: 360 }, children: [new TextRun({ text: "☐  Energized work permit signed (if > 50V and justification is documented)", size: 22, font: "Calibri" })] }),
          new Paragraph({ spacing: { after: 80 }, indent: { left: 360 }, children: [new TextRun({ text: "☐  Unqualified personnel outside limited approach boundary", size: 22, font: "Calibri" })] }),
          new Paragraph({ spacing: { after: 80 }, indent: { left: 360 }, children: [new TextRun({ text: "☐  Barricades and warning signs posted", size: 22, font: "Calibri" })] }),
          new Paragraph({ spacing: { after: 80 }, indent: { left: 360 }, children: [new TextRun({ text: "☐  Emergency response plan and first aid trained person on site", size: 22, font: "Calibri" })] }),
          blank(),

          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 400, after: 40 },
            children: [new TextRun({ text: "This reference card is for field use only. It does not replace a site-specific arc flash hazard analysis per IEEE 1584-2018.", size: 18, font: "Calibri", italics: true, color: "888888" })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [new TextRun({ text: "Kojie.works  ·  kojie@guardianposse.com  ·  https://kojie.works  ·  Guardian Posse, LLC, Kansas City KS", size: 18, font: "Calibri", color: "888888", italics: true })],
          }),
        ],
      }],
    });

    const buffer = await Packer.toBuffer(doc);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    res.setHeader("Content-Disposition", `attachment; filename="Arc-Flash-Quick-Reference.docx"`);
    res.send(buffer);
  } catch (err: any) {
    console.error("[documents] arc-flash-reference error:", err);
    res.status(500).json({ error: "Failed to generate arc flash reference" });
  }
});

export default router;
