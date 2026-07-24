/**
 * Expense Report AI — Automated Fieldglass Pipeline
 *
 * POST /api/expense/process
 *   Accepts a base64 image or PDF (receipt screenshot)
 *   → GPT-4 Vision extracts line items and receipt metadata
 *   → Builds a Fieldglass-ready expense record with description
 *   → Returns structured JSON + Fieldglass CSV + narrative description
 *
 * POST /api/expense/export-csv
 *   Re-exports stored expense batch as Fieldglass CSV
 *
 * GET  /api/expense/status
 *   Returns configuration status
 */

import { Router } from "express";
import { ReplitConnectors } from "@replit/connectors-sdk";
import OpenAI from "openai";

const router = Router();

const openai = new OpenAI({
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
  apiKey:  process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "placeholder",
});

const EXPENSE_SHEET_ID_ENV = "EXPENSE_SHEET_ID";

// ── Types ──────────────────────────────────────────────────────────────────────

type ExpenseCategory =
  | "Travel - Air" | "Travel - Ground" | "Travel - Hotel" | "Travel - Parking"
  | "Meals & Entertainment" | "Office Supplies" | "Software / Subscriptions"
  | "Equipment / Hardware" | "Professional Services" | "Utilities"
  | "Communications" | "Training / Education" | "Medical" | "Other";

interface ReceiptLineItem {
  description: string;
  quantity?:   number;
  unit_price?: number;
  amount:      number;
}

interface ExpenseRecord {
  // Core fields
  expense_date:     string;         // YYYY-MM-DD
  vendor:           string;
  category:         ExpenseCategory;
  subtotal:         number;
  tax:              number;
  total:            number;
  currency:         string;         // "USD" default
  payment_method:   string;         // "Corporate Card", "Personal Card", "Cash", "Other"

  // Fieldglass fields
  fieldglass_description:   string; // 250 char max narrative
  fieldglass_work_order?:   string; // if extractable
  fieldglass_cost_center?:  string;
  fieldglass_project_code?: string;
  fieldglass_expense_type:  string; // maps to FG dropdown values

  // Detail
  line_items:    ReceiptLineItem[];
  receipt_ref:   string;            // auto-generated
  notes:         string;
  confidence:    "high" | "medium" | "low";
  warnings:      string[];
  processed_at:  string;
}

interface ProcessResult {
  expense:     ExpenseRecord;
  csv_row:     string;
  csv_headers: string;
}

// ── Fieldglass expense type mapping ───────────────────────────────────────────

const FIELDGLASS_TYPE_MAP: Record<ExpenseCategory, string> = {
  "Travel - Air":             "AIR_TRAVEL",
  "Travel - Ground":          "GROUND_TRAVEL",
  "Travel - Hotel":           "LODGING",
  "Travel - Parking":         "PARKING",
  "Meals & Entertainment":    "MEALS_ENTERTAINMENT",
  "Office Supplies":          "OFFICE_SUPPLIES",
  "Software / Subscriptions": "SOFTWARE",
  "Equipment / Hardware":     "EQUIPMENT",
  "Professional Services":    "PROFESSIONAL_SERVICES",
  "Utilities":                "UTILITIES",
  "Communications":           "COMMUNICATIONS",
  "Training / Education":     "TRAINING",
  "Medical":                  "MEDICAL",
  "Other":                    "OTHER",
};

// ── Vision extraction ──────────────────────────────────────────────────────────

async function extractReceiptData(imageBase64: string, mimeType: string): Promise<Omit<ExpenseRecord, "receipt_ref" | "processed_at">> {
  const systemPrompt = `You are an expert expense report processor. Extract all data from receipt images and format it precisely for Fieldglass vendor management system submission.

Extract the following and return ONLY valid JSON (no markdown, no prose):

{
  "expense_date": "YYYY-MM-DD (use today if not visible)",
  "vendor": "merchant/vendor name",
  "category": one of exactly: "Travel - Air"|"Travel - Ground"|"Travel - Hotel"|"Travel - Parking"|"Meals & Entertainment"|"Office Supplies"|"Software / Subscriptions"|"Equipment / Hardware"|"Professional Services"|"Utilities"|"Communications"|"Training / Education"|"Medical"|"Other",
  "subtotal": number (before tax),
  "tax": number (tax amount, 0 if not shown),
  "total": number (total charged),
  "currency": "USD" (or actual currency if visible),
  "payment_method": "Corporate Card"|"Personal Card"|"Cash"|"Other",
  "fieldglass_description": "Concise professional narrative max 250 chars. Format: [Category] expense at [Vendor] on [date]. [Key details]. Purpose: [inferred business purpose if clear]. Total: $[amount].",
  "fieldglass_work_order": "" (if any PO/WO number visible, else ""),
  "fieldglass_cost_center": "" (if visible, else ""),
  "fieldglass_project_code": "" (if visible, else ""),
  "fieldglass_expense_type": "(use the category mapped value)",
  "line_items": [{"description": "item name", "quantity": 1, "unit_price": 0.00, "amount": 0.00}],
  "notes": "any anomalies, missing info, or items needing human review",
  "confidence": "high"|"medium"|"low",
  "warnings": ["list of any concerns"]
}

Fieldglass description rules:
- Professional, third-person business tone
- Include: what was purchased, from whom, when, and inferred business purpose
- Never include personal commentary
- Max 250 characters
- Example: "Meals & Entertainment expense at Marriott Restaurant on 2026-07-24. Team working lunch (4 attendees). Purpose: project kickoff. Total: $87.42"`;

  const response = await openai.chat.completions.create({
    model: "gpt-5.6-terra",
    max_completion_tokens: 2048,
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
            text: "Extract all expense data from this receipt. Return JSON only.",
          },
        ],
      },
    ],
  });

  const raw = response.choices[0]?.message?.content ?? "{}";
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

  try {
    return JSON.parse(cleaned) as Omit<ExpenseRecord, "receipt_ref" | "processed_at">;
  } catch {
    console.warn("[ExpenseAI] JSON parse failed:", cleaned.slice(0, 200));
    throw new Error("Could not parse receipt data from image");
  }
}

// ── Google Sheets helpers ──────────────────────────────────────────────────────

const SHEET_HEADERS = [
  "Processed At", "Receipt Ref", "Expense Date", "Vendor", "Category",
  "Subtotal", "Tax", "Total", "Currency", "Payment Method",
  "Fieldglass Description", "Fieldglass Expense Type",
  "Work Order", "Cost Center", "Project Code",
  "Confidence", "Notes",
];

async function ensureExpenseHeaders(connectors: ReplitConnectors, sheetId: string): Promise<void> {
  const checkRes = await connectors.proxy("google-sheet", `/v4/spreadsheets/${sheetId}/values/A1:Q1`);
  const data = await checkRes.json() as any;
  if (data?.values?.length) return;

  await connectors.proxy("google-sheet", `/v4/spreadsheets/${sheetId}/values/A1:Q1`, {
    method:  "PUT",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify({
      range:          "A1:Q1",
      majorDimension: "ROWS",
      values:         [SHEET_HEADERS],
    }),
    params: { valueInputOption: "RAW" },
  });
}

async function appendExpenseRow(
  connectors: ReplitConnectors,
  sheetId: string,
  exp: ExpenseRecord,
): Promise<void> {
  const row = [
    exp.processed_at,
    exp.receipt_ref,
    exp.expense_date,
    exp.vendor,
    exp.category,
    exp.subtotal,
    exp.tax,
    exp.total,
    exp.currency,
    exp.payment_method,
    exp.fieldglass_description,
    exp.fieldglass_expense_type,
    exp.fieldglass_work_order   ?? "",
    exp.fieldglass_cost_center  ?? "",
    exp.fieldglass_project_code ?? "",
    exp.confidence,
    exp.notes,
  ];

  await connectors.proxy("google-sheet", `/v4/spreadsheets/${sheetId}/values/A:Q:append`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify({
      range:          "A:Q",
      majorDimension: "ROWS",
      values:         [row],
    }),
    params: { valueInputOption: "USER_ENTERED", insertDataOption: "INSERT_ROWS" },
  });
}

// ── CSV (Fieldglass import format) ────────────────────────────────────────────

const FG_CSV_HEADERS =
  "ExpenseDate,Vendor,ExpenseType,Subtotal,TaxAmount,TotalAmount,Currency,PaymentMethod,Description,WorkOrder,CostCenter,ProjectCode,ReceiptRef,ProcessedAt";

function buildFieldglassCsvRow(exp: ExpenseRecord): string {
  const q = (v: string) => `"${v.replace(/"/g, "'")}"`;
  return [
    q(exp.expense_date),
    q(exp.vendor),
    q(exp.fieldglass_expense_type),
    exp.subtotal.toFixed(2),
    exp.tax.toFixed(2),
    exp.total.toFixed(2),
    q(exp.currency),
    q(exp.payment_method),
    q(exp.fieldglass_description.slice(0, 250)),
    q(exp.fieldglass_work_order   ?? ""),
    q(exp.fieldglass_cost_center  ?? ""),
    q(exp.fieldglass_project_code ?? ""),
    q(exp.receipt_ref),
    q(exp.processed_at),
  ].join(",");
}

function generateReceiptRef(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `EXP-${ts}-${rand}`;
}

// ── Routes ─────────────────────────────────────────────────────────────────────

router.post("/expense/process", async (req, res) => {
  const {
    image_base64,
    mime_type = "image/png",
    sheet_id,
    work_order,
    cost_center,
    project_code,
  } = req.body as {
    image_base64:  string;
    mime_type?:    string;
    sheet_id?:     string;
    work_order?:   string;
    cost_center?:  string;
    project_code?: string;
  };

  if (!image_base64) {
    return res.status(400).json({ error: "image_base64 is required" });
  }

  const sheetId    = sheet_id || process.env[EXPENSE_SHEET_ID_ENV];
  const processedAt = new Date().toISOString();

  try {
    // 1. Vision extraction
    const extracted = await extractReceiptData(image_base64, mime_type);

    // 2. Merge any user-supplied override fields
    const expense: ExpenseRecord = {
      ...extracted,
      fieldglass_work_order:   work_order   || extracted.fieldglass_work_order   || "",
      fieldglass_cost_center:  cost_center  || extracted.fieldglass_cost_center  || "",
      fieldglass_project_code: project_code || extracted.fieldglass_project_code || "",
      fieldglass_expense_type: FIELDGLASS_TYPE_MAP[extracted.category] ?? "OTHER",
      receipt_ref:  generateReceiptRef(),
      processed_at: processedAt,
      warnings:     extracted.warnings ?? [],
    };

    // 3. Validation
    if (expense.total <= 0) {
      expense.warnings.push("Total amount is $0 — please verify the receipt");
      expense.confidence = "low";
    }
    if (!expense.vendor || expense.vendor === "Unknown") {
      expense.warnings.push("Vendor name could not be read clearly");
      expense.confidence = expense.confidence === "high" ? "medium" : expense.confidence;
    }
    if (expense.fieldglass_description.length > 250) {
      expense.fieldglass_description = expense.fieldglass_description.slice(0, 247) + "...";
    }

    // 4. Append to Google Sheet
    if (sheetId) {
      try {
        const connectors = new ReplitConnectors();
        await ensureExpenseHeaders(connectors, sheetId);
        await appendExpenseRow(connectors, sheetId, expense);
      } catch (sheetErr) {
        console.warn("[ExpenseAI] Sheet write failed:", sheetErr);
        expense.warnings.push("Google Sheet update failed — check EXPENSE_SHEET_ID");
      }
    } else {
      expense.warnings.push("No Google Sheet configured — set EXPENSE_SHEET_ID to enable auto-logging");
    }

    // 5. Build Fieldglass CSV row
    const csvRow = buildFieldglassCsvRow(expense);

    return res.json({
      expense,
      csv_row:     csvRow,
      csv_headers: FG_CSV_HEADERS,
    } as ProcessResult);

  } catch (err) {
    console.error("[ExpenseAI] Error:", err);
    return res.status(500).json({ error: "Failed to process receipt", details: String(err) });
  }
});

// Batch export from sheet
router.post("/expense/export-csv", async (req, res) => {
  const { sheet_id } = req.body as { sheet_id?: string };
  const sheetId = sheet_id || process.env[EXPENSE_SHEET_ID_ENV];

  if (!sheetId) {
    return res.status(400).json({ error: "sheet_id required or set EXPENSE_SHEET_ID" });
  }

  try {
    const connectors = new ReplitConnectors();
    const dataRes = await connectors.proxy("google-sheet", `/v4/spreadsheets/${sheetId}/values/A:Q`);
    const data = await dataRes.json() as any;
    const rows: string[][] = data?.values ?? [];

    if (rows.length <= 1) {
      return res.status(404).json({ error: "No expense data in sheet yet" });
    }

    // Rebuild as Fieldglass CSV
    const csvRows = rows.slice(1).map((r: string[]) => {
      const q = (v: string) => `"${(v ?? "").replace(/"/g, "'")}"`;
      return [
        q(r[2]  ?? ""),  // ExpenseDate
        q(r[3]  ?? ""),  // Vendor
        q(r[11] ?? ""),  // ExpenseType
        (r[5]   ?? "0"), // Subtotal
        (r[6]   ?? "0"), // Tax
        (r[7]   ?? "0"), // Total
        q(r[8]  ?? "USD"),// Currency
        q(r[9]  ?? ""),  // PaymentMethod
        q(r[10] ?? ""),  // Description
        q(r[12] ?? ""),  // WorkOrder
        q(r[13] ?? ""),  // CostCenter
        q(r[14] ?? ""),  // ProjectCode
        q(r[1]  ?? ""),  // ReceiptRef
        q(r[0]  ?? ""),  // ProcessedAt
      ].join(",");
    });

    const csv = [FG_CSV_HEADERS, ...csvRows].join("\n");
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename="expenses-fieldglass-${new Date().toISOString().slice(0,10)}.csv"`);
    return res.send(csv);
  } catch (err) {
    console.error("[ExpenseAI] CSV export error:", err);
    return res.status(500).json({ error: "Export failed", details: String(err) });
  }
});

router.get("/expense/status", (_req, res) => {
  res.json({
    sheet_configured: !!process.env[EXPENSE_SHEET_ID_ENV],
    openai_ready:     !!process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
    model:            "gpt-5.6-terra (vision)",
    fieldglass_types: Object.values(FIELDGLASS_TYPE_MAP),
  });
});

export default router;
