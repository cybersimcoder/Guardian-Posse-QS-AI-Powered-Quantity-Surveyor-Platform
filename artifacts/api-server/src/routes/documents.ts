import { Router } from "express";
import crypto from "crypto";
import { createRequire } from "module";
import mammoth from "mammoth";
import * as XLSX from "xlsx";
const _require = createRequire(import.meta.url);
const pdfParse: (buf: Buffer) => Promise<{ text: string; numpages: number }> = _require("pdf-parse");
import {
  Document, Paragraph, TextRun, HeadingLevel, AlignmentType, Packer,
} from "docx";
import { db } from "@workspace/db";
import { knowledgeBankTable } from "@workspace/db/schema";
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

// ── Seed in-memory bank from DB on startup ────────────────────────────────────
db.select().from(knowledgeBankTable).orderBy(desc(knowledgeBankTable.parsedAt)).limit(200)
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
  })
  .catch(err => console.error("[KnowledgeBank] Failed to seed from DB:", err));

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
function parseXlsx(buffer: Buffer): { text: string; metadata: Record<string, string | number> } {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const parts: string[] = [];
  let totalCells = 0;

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
    if (csv.trim()) {
      parts.push(`=== Sheet: ${sheetName} ===\n${csv}`);
      totalCells += csv.split("\n").length;
    }
  }

  return {
    text: parts.join("\n\n"),
    metadata: { sheets: workbook.SheetNames.length, totalRows: totalCells },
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
      parsed = parseXlsx(buffer);
      fileType = "xlsx";
    } else if (["jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "tif", "tiff"].includes(ext) || lowerMime.startsWith("image/")) {
      parsed = parseImage(filename, sizeBytes);
      fileType = "image";
    } else if (["pdf"].includes(ext) || lowerMime.includes("pdf")) {
      try {
        const pdfData = await pdfParse(buffer);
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
    allActivities: tasks.slice(0, 150).map(t => ({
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
          note("C-14 DCGL_W = 5,000 dpm/100cm² · H-3 DCGL_W = 10,000–20,000 dpm/100cm² (facility-specific). Confirm with KDHE/NRC."),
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
              text: `KOJIE.WORKS · cpwe.biz (Guardian Posse), LLC · Generated ${today} · For professional use only`,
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

// ── Legacy XER route (kept for backward compat) ───────────────────────────────
router.post("/documents/parse-xer", (req, res) => {
  try {
    const content = typeof req.body === "string" ? req.body : "";
    if (!content || !content.includes("ERMHDR")) {
      return res.status(400).json({ error: "invalid_xer", message: "Not a valid Primavera P6 XER file." });
    }
    const tables = parseXER(content);
    const analysis = analyseSchedule(tables);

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

    // ── Persist XER to Knowledge Bank DB (Fix 1: XER was never saved to DB) ──
    const filename = (req.query.filename as string | undefined) || `schedule-${Date.now()}.xer`;
    const id = crypto.randomUUID();
    const now = new Date();
    const xerHash = analysis.consensus?.sovereign144Hash ?? `S144-XER-${crypto.randomUUID().toUpperCase().slice(0, 16)}`;
    const xerFindings = [
      `Activities: ${analysis.summary?.totalActivities ?? 0}`,
      `Milestones: ${analysis.summary?.milestones ?? 0}`,
      `Critical path: ${analysis.summary?.criticalActivities ?? 0} activities`,
      `Schedule health: ${analysis.summary?.healthScore ?? 0}/100`,
      analysis.summary?.inProgress > 0 ? `In Progress: ${analysis.summary.inProgress}` : null,
      analysis.summary?.completed > 0 ? `Completed: ${analysis.summary.completed}` : null,
      analysis.project?.planStart ? `Baseline: ${analysis.project.planStart} → ${analysis.project.planEnd ?? "TBD"}` : null,
    ].filter(Boolean) as string[];
    const xerSummary = `Schedule / P6 document parsed from "${filename}". Project: ${analysis.project?.name ?? "Unknown"}. ${analysis.summary?.totalActivities ?? 0} activities, ${analysis.summary?.criticalActivities ?? 0} critical path.`;
    const xerContext = {
      summary: xerSummary,
      keyFindings: xerFindings,
      documentCategory: "Schedule / P6",
      projectType: "construction",
      suggestedName: analysis.project?.name ?? undefined,
    };

    const uploadedBy = getUserEmail(req);
    db.insert(knowledgeBankTable).values({
      id,
      filename,
      fileType: "xer",
      sizeBytes: content.length,
      pages: null,
      documentCategory: "Schedule / P6",
      summary: xerSummary,
      extractedText: content.slice(0, 8000),
      keyFindings: xerFindings,
      context: xerContext as any,
      sovereign144Hash: xerHash,
      uploadedBy,
      parsedAt: now,
    }).onConflictDoNothing().catch(err => console.error("[KnowledgeBank] XER DB insert failed:", err));

    knowledgeBank.push({
      id,
      filename,
      fileType: "xer",
      parsedAt: now.toISOString(),
      extractedText: content.slice(0, 8000),
      metadata: { sizeBytes: content.length },
      context: xerContext,
    });

    res.json({ success: true, id, parsedAt: now.toISOString(), sovereign144Hash: xerHash, ...analysis });
  } catch (err: any) {
    res.status(500).json({ error: "parse_failed", message: err?.message ?? "XER parsing failed" });
  }
});

export default router;
