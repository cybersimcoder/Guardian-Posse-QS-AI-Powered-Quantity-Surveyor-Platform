/**
 * Timecard AI — Automated Payroll Pipeline
 *
 * POST /api/timecard/process
 *   Accepts a base64 image (timecard screenshot from email)
 *   → GPT-4 Vision extracts all employee time entries
 *   → Appends rows to Google Sheet
 *   → Returns Paycom-ready CSV
 *
 * POST /api/timecard/export-csv
 *   Re-exports the current sheet as Paycom CSV without reprocessing
 */

import { Router } from "express";
import { ReplitConnectors } from "@replit/connectors-sdk";
import OpenAI from "openai";

const router = Router();

const openai = new OpenAI({
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
  apiKey:  process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "placeholder",
});

const SPREADSHEET_ID_ENV = "TIMECARD_SHEET_ID";

// ── Types ──────────────────────────────────────────────────────────────────────

interface TimecardEntry {
  employee_name:  string;
  employee_id:    string;
  week_ending:    string;
  regular_hours:  number;
  overtime_hours: number;
  total_hours:    number;
  pay_rate?:      string;
  department?:    string;
  notes?:         string;
}

interface ProcessResult {
  entries:          TimecardEntry[];
  raw_text:         string;
  confidence:       "high" | "medium" | "low";
  warnings:         string[];
  sheet_row_start?: number;
  csv:              string;
  processed_at:     string;
}

// ── Vision extraction ──────────────────────────────────────────────────────────

async function extractTimecardData(imageBase64: string, mimeType: string): Promise<TimecardEntry[]> {
  const systemPrompt = `You are a payroll data extraction specialist. Your job is to read timecard screenshots and extract structured data.

Extract every employee's time entry from the image. For each employee return:
- employee_name: Full name as shown
- employee_id: Employee ID / badge number if visible, else ""
- week_ending: Week ending date in YYYY-MM-DD format if visible, else today's date
- regular_hours: Regular hours (up to 40), as a number
- overtime_hours: Hours over 40 for the week, as a number (0 if none)
- total_hours: Total hours worked
- pay_rate: Hourly rate if visible, else ""
- department: Department/team if visible, else ""
- notes: Any flags, PTO, sick time, or anomalies

IMPORTANT: Return ONLY a valid JSON array. No prose, no markdown fences.
Example: [{"employee_name":"Jane Smith","employee_id":"E001","week_ending":"2026-07-18","regular_hours":40,"overtime_hours":2.5,"total_hours":42.5,"pay_rate":"","department":"","notes":""}]

If you cannot read the image clearly, return an empty array [].`;

  const response = await openai.chat.completions.create({
    model: "gpt-5.6-terra",
    max_completion_tokens: 4096,
    messages: [
      { role: "system", content: systemPrompt },
      {
        role: "user",
        content: [
          {
            type: "image_url",
            image_url: {
              url:    `data:${mimeType};base64,${imageBase64}`,
              detail: "high",
            },
          },
          {
            type: "text",
            text: "Extract all timecard entries from this screenshot. Return JSON array only.",
          },
        ],
      },
    ],
  });

  const raw = response.choices[0]?.message?.content ?? "[]";
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

  try {
    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed)) return [];
    return parsed as TimecardEntry[];
  } catch {
    console.warn("[TimecardAI] JSON parse failed:", cleaned.slice(0, 200));
    return [];
  }
}

// ── Google Sheets helpers ──────────────────────────────────────────────────────

const SHEET_HEADERS = [
  "Processed At", "Employee Name", "Employee ID", "Week Ending",
  "Regular Hours", "Overtime Hours", "Total Hours", "Pay Rate",
  "Department", "Notes", "Paycom Ready",
];

async function ensureSheetHeaders(connectors: ReplitConnectors, sheetId: string): Promise<void> {
  const checkRes = await connectors.proxy("google-sheet", `/v4/spreadsheets/${sheetId}/values/A1:K1`);
  const data = await checkRes.json() as any;
  if (data?.values?.length) return; // Headers already exist

  await connectors.proxy("google-sheet", `/v4/spreadsheets/${sheetId}/values/A1:K1`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      range:          "A1:K1",
      majorDimension: "ROWS",
      values:         [SHEET_HEADERS],
    }),
    params: { valueInputOption: "RAW" },
  });
}

async function appendToSheet(
  connectors: ReplitConnectors,
  sheetId: string,
  entries: TimecardEntry[],
  processedAt: string,
): Promise<number> {
  const rows = entries.map(e => [
    processedAt,
    e.employee_name,
    e.employee_id,
    e.week_ending,
    e.regular_hours,
    e.overtime_hours,
    e.total_hours,
    e.pay_rate   ?? "",
    e.department ?? "",
    e.notes      ?? "",
    "YES",
  ]);

  const res = await connectors.proxy("google-sheet", `/v4/spreadsheets/${sheetId}/values/A:K:append`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      range:          "A:K",
      majorDimension: "ROWS",
      values:         rows,
    }),
    params: { valueInputOption: "USER_ENTERED", insertDataOption: "INSERT_ROWS" },
  });

  const data = await res.json() as any;
  return data?.updates?.updatedRange
    ? parseInt((data.updates.updatedRange as string).split("A")[1] ?? "2", 10) - rows.length + 1
    : 2;
}

// ── CSV generation (Paycom format) ────────────────────────────────────────────

function buildPaycomCsv(entries: TimecardEntry[], processedAt: string): string {
  const header = "Employee ID,Employee Name,Week Ending,Regular Hours,Overtime Hours,Total Hours,Department,Notes,Exported At";
  const rows = entries.map(e => [
    `"${e.employee_id}"`,
    `"${e.employee_name}"`,
    `"${e.week_ending}"`,
    e.regular_hours,
    e.overtime_hours,
    e.total_hours,
    `"${e.department ?? ""}"`,
    `"${(e.notes ?? "").replace(/"/g, "'")}"`,
    `"${processedAt}"`,
  ].join(","));
  return [header, ...rows].join("\n");
}

// ── Routes ─────────────────────────────────────────────────────────────────────

router.post("/timecard/process", async (req, res) => {
  const { image_base64, mime_type = "image/png", sheet_id } = req.body as {
    image_base64: string;
    mime_type?:   string;
    sheet_id?:    string;
  };

  if (!image_base64) {
    return res.status(400).json({ error: "image_base64 is required" });
  }

  const sheetId = sheet_id || process.env[SPREADSHEET_ID_ENV];
  const processedAt = new Date().toISOString();
  const warnings: string[] = [];

  try {
    // 1. Vision extraction
    const entries = await extractTimecardData(image_base64, mime_type);

    if (entries.length === 0) {
      return res.status(422).json({
        error:   "No timecard entries could be extracted from the image.",
        hint:    "Ensure the image is a clear screenshot of a time tracking app.",
        entries: [],
      });
    }

    // 2. Validate entries
    for (const e of entries) {
      if (!e.employee_name) warnings.push("One entry is missing an employee name");
      if (e.total_hours > 80) warnings.push(`${e.employee_name}: unusually high hours (${e.total_hours})`);
      if (e.regular_hours + e.overtime_hours !== e.total_hours) {
        e.total_hours = e.regular_hours + e.overtime_hours;
        warnings.push(`${e.employee_name}: total hours corrected to ${e.total_hours}`);
      }
    }

    const confidence: "high" | "medium" | "low" =
      warnings.length === 0 ? "high" : warnings.length <= 2 ? "medium" : "low";

    // 3. Write to Google Sheet (if sheet ID available)
    let sheetRowStart: number | undefined;
    if (sheetId) {
      try {
        const connectors = new ReplitConnectors();
        await ensureSheetHeaders(connectors, sheetId);
        sheetRowStart = await appendToSheet(connectors, sheetId, entries, processedAt);
      } catch (sheetErr) {
        console.warn("[TimecardAI] Sheet write failed:", sheetErr);
        warnings.push("Google Sheet update failed — check TIMECARD_SHEET_ID env var");
      }
    } else {
      warnings.push("No Google Sheet configured — set TIMECARD_SHEET_ID to enable auto-logging");
    }

    // 4. Build Paycom CSV
    const csv = buildPaycomCsv(entries, processedAt);

    // 5. Extract raw text for audit
    const rawSummary = entries
      .map(e => `${e.employee_name}: ${e.total_hours}h (${e.regular_hours} reg + ${e.overtime_hours} OT)`)
      .join("; ");

    const result: ProcessResult = {
      entries,
      raw_text:         rawSummary,
      confidence,
      warnings,
      sheet_row_start:  sheetRowStart,
      csv,
      processed_at:     processedAt,
    };

    return res.json(result);
  } catch (err) {
    console.error("[TimecardAI] Processing error:", err);
    return res.status(500).json({ error: "Failed to process timecard image", details: String(err) });
  }
});

// Re-export CSV from existing sheet rows
router.post("/timecard/export-csv", async (req, res) => {
  const { sheet_id } = req.body as { sheet_id?: string };
  const sheetId = sheet_id || process.env[SPREADSHEET_ID_ENV];

  if (!sheetId) {
    return res.status(400).json({ error: "sheet_id required or set TIMECARD_SHEET_ID env var" });
  }

  try {
    const connectors = new ReplitConnectors();
    const dataRes = await connectors.proxy("google-sheet", `/v4/spreadsheets/${sheetId}/values/A:K`);
    const data = await dataRes.json() as any;
    const rows: string[][] = data?.values ?? [];

    if (rows.length <= 1) {
      return res.status(404).json({ error: "No timecard data found in sheet" });
    }

    // Skip header row, build CSV
    const header = "Employee ID,Employee Name,Week Ending,Regular Hours,Overtime Hours,Total Hours,Department,Notes,Processed At";
    const csvRows = rows.slice(1).map((r: string[]) => [
      `"${r[2] ?? ""}"`, // Employee ID
      `"${r[1] ?? ""}"`, // Employee Name
      `"${r[3] ?? ""}"`, // Week Ending
      r[4] ?? "0",       // Regular Hours
      r[5] ?? "0",       // Overtime Hours
      r[6] ?? "0",       // Total Hours
      `"${r[8] ?? ""}"`, // Department
      `"${r[9] ?? ""}"`, // Notes
      `"${r[0] ?? ""}"`, // Processed At
    ].join(","));

    const csv = [header, ...csvRows].join("\n");
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename="timecard-paycom-${new Date().toISOString().slice(0,10)}.csv"`);
    return res.send(csv);
  } catch (err) {
    console.error("[TimecardAI] CSV export error:", err);
    return res.status(500).json({ error: "Failed to export CSV" });
  }
});

// Status check — tells frontend what's configured
router.get("/timecard/status", (_req, res) => {
  res.json({
    sheet_configured: !!process.env[SPREADSHEET_ID_ENV],
    sheet_id:         process.env[SPREADSHEET_ID_ENV] ? "****" + process.env[SPREADSHEET_ID_ENV].slice(-6) : null,
    openai_ready:     !!process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
    model:            "gpt-5.6-terra (vision)",
  });
});

export default router;
