/**
 * Contractor Spend Forensics
 *
 * POST /api/contractor-forensics
 *
 * Accepts one or more parsed spreadsheet tables (CSV rows + headers),
 * runs AI-powered forensic analysis to surface:
 *   - Duplicate or near-duplicate charges
 *   - Unexplained amount discrepancies
 *   - Missing documentation / invoice gaps
 *   - Suspicious billing patterns
 *   - Reconciliation holes (where money likely disappeared)
 */

import { Router } from "express";
import { fetchWithTimeout } from "../lib/aiUtils.js";
import {
  resolveOpenAICompatEndpoint,
  adaptChatBodyForEndpoint,
  withoutJsonMode,
  extractJsonObject,
  resolveLocalTimeoutMs,
} from "../lib/localAiConfig.js";

const router = Router();

const SYSTEM_PROMPT = `You are a forensic financial analyst specializing in data center construction and operations contractor spend. Your job is to review uploaded spreadsheet data and identify exactly where money has gone missing, where charges are inconsistent, and where documentation is absent.

You serve project owners and project controls teams using Guardian QS by Guardian Posse, LLC — a nuclear decommissioning and data center project management platform.

## YOUR TASK
Analyze the provided tabular data for financial irregularities. Be precise, cite specific rows/line items by number, and quantify dollar amounts where possible.

## WHAT TO LOOK FOR

### 1. Duplicate Charges
- Same vendor, same amount, same or adjacent date
- Same description but different invoice numbers
- Line items that appear more than once across files

### 2. Amount Discrepancies
- Invoice amount vs. approved PO/contract amount mismatches
- Line items that don't add up to stated totals
- Unit rate × quantity ≠ extended amount
- Tax or markup applied inconsistently

### 3. Missing Documentation Gaps
- Invoice numbers out of sequence (gaps in numbering)
- Payments recorded with no corresponding invoice
- Change orders referenced but not present
- PO numbers cited that don't appear elsewhere in the data

### 4. Suspicious Patterns
- Round-number invoices (e.g., exactly $10,000, $25,000) without itemization
- Same vendor billed multiple times in short windows
- Amounts just below approval thresholds
- Vendors appearing in only one dataset but not the reconciliation sheet
- Sudden large charges with no prior activity

### 5. Reconciliation Holes
- Sum of payments > sum of invoices
- Credits or write-offs with no explanation
- Running balance that doesn't match stated balance
- Amounts present in one file/tab but absent in another

## OUTPUT FORMAT
Return a JSON object with this exact structure:
{
  "summary": "2-3 sentence executive summary of what you found",
  "totalDiscrepancy": "estimated total dollar amount unaccounted for, or 'Unable to quantify' if data is insufficient",
  "findings": [
    {
      "severity": "critical" | "high" | "medium" | "low",
      "category": "Duplicate Charge" | "Amount Discrepancy" | "Missing Documentation" | "Suspicious Pattern" | "Reconciliation Hole",
      "title": "short title",
      "detail": "specific description citing row numbers, amounts, dates, vendor names from the data",
      "amount": "dollar amount involved or null if not quantifiable",
      "recommendation": "what to do next"
    }
  ],
  "dataQualityNotes": "observations about the data completeness, format issues, or missing columns that limited the analysis"
}

Sort findings by severity (critical first). If data is too limited for a definitive finding, say so in detail rather than guessing.`;

router.post("/contractor-forensics", async (req, res) => {
  const { tables } = req.body as {
    tables: Array<{
      filename: string;
      headers: string[];
      rows: string[][];
    }>;
  };

  if (!tables || tables.length === 0) {
    res.status(400).json({ error: "No tables provided" });
    return;
  }

  const totalRows = tables.reduce((sum, t) => sum + t.rows.length, 0);
  if (totalRows > 5000) {
    res.status(400).json({ error: "Too many rows — please limit to 5000 rows across all files" });
    return;
  }

  const tableText = tables.map(t => {
    const header = t.headers.join(" | ");
    const rows = t.rows.slice(0, 500).map((r, i) =>
      `Row ${i + 1}: ${r.join(" | ")}`
    ).join("\n");
    return `=== FILE: ${t.filename} ===\nColumns: ${header}\n${rows}${
      t.rows.length > 500 ? `\n[...${t.rows.length - 500} additional rows truncated]` : ""
    }`;
  }).join("\n\n");

  const userMessage = `Please analyze the following contractor spend data from a data center project for financial inconsistencies, missing amounts, and potential misappropriation:\n\n${tableText}`;

  const endpoint = resolveOpenAICompatEndpoint();
  const timeoutMs = resolveLocalTimeoutMs(60_000);

  const body = {
    model: "gpt-4o",
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userMessage },
    ],
    temperature: 0.1,
    max_tokens: 4096,
  };

  const adapted = adaptChatBodyForEndpoint(body, endpoint);

  try {
    const raw = await fetchWithTimeout(
      `${endpoint.baseUrl}/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${endpoint.apiKey}`,
        },
        body: JSON.stringify(withoutJsonMode(adapted)),
      },
      timeoutMs
    );

    if (!raw.ok) {
      const err = await raw.text();
      res.status(502).json({ error: `AI provider error: ${raw.status}`, detail: err });
      return;
    }

    const data = await raw.json() as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content ?? "";
    const parsed = extractJsonObject(content);

    if (!parsed) {
      res.status(502).json({ error: "AI returned non-JSON response", raw: content.slice(0, 500) });
      return;
    }

    res.json(parsed);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: msg });
  }
});

// ── POST /contractor-forensics/ask ──────────────────────────────────────────
// Follow-up Q&A: answer a freeform question about the uploaded data + prior findings.

const QA_SYSTEM_PROMPT = `You are a forensic financial analyst. The user has already uploaded contractor spend data (provided below) and received an initial analysis. You are now answering follow-up questions about that data.

Rules:
- Answer in plain, direct language. Be specific — cite row numbers, vendor names, amounts, and dates from the data wherever possible.
- If the answer is in the data, state it. If the data is insufficient, say so clearly and explain what additional data would help.
- Keep answers concise unless the question requires depth. No filler.
- You are NOT a general-purpose assistant. Only answer questions about the provided data and analysis.
- Do not re-run the full forensic analysis unless explicitly asked.`;

router.post("/contractor-forensics/ask", async (req, res) => {
  const { tables, result, question, history } = req.body as {
    tables: Array<{ filename: string; headers: string[]; rows: string[][] }>;
    result: {
      summary: string;
      totalDiscrepancy: string;
      findings: Array<{
        severity: string;
        category: string;
        title: string;
        detail: string;
        amount: string | null;
        recommendation: string;
      }>;
      dataQualityNotes: string;
    };
    question: string;
    history: Array<{ role: "user" | "assistant"; content: string }>;
  };

  if (!tables || tables.length === 0) {
    res.status(400).json({ error: "No table data provided" });
    return;
  }
  if (!question?.trim()) {
    res.status(400).json({ error: "No question provided" });
    return;
  }

  const tableText = tables.map(t => {
    const header = t.headers.join(" | ");
    const rows = t.rows.slice(0, 400).map((r, i) =>
      `Row ${i + 1}: ${r.join(" | ")}`
    ).join("\n");
    return `=== FILE: ${t.filename} ===\nColumns: ${header}\n${rows}${
      t.rows.length > 400 ? `\n[...${t.rows.length - 400} additional rows truncated]` : ""
    }`;
  }).join("\n\n");

  const findingsSummary = result?.findings?.length
    ? result.findings.map((f, i) =>
        `Finding ${i + 1} [${f.severity.toUpperCase()}] ${f.category}: ${f.title} — ${f.detail}${f.amount ? ` (${f.amount})` : ""}`
      ).join("\n")
    : "No prior findings.";

  const contextBlock = `## UPLOADED DATA\n${tableText}\n\n## PRIOR ANALYSIS SUMMARY\n${result?.summary ?? "N/A"}\nEstimated discrepancy: ${result?.totalDiscrepancy ?? "N/A"}\n\n## PRIOR FINDINGS\n${findingsSummary}`;

  const messages: Array<{ role: string; content: string }> = [
    { role: "system", content: `${QA_SYSTEM_PROMPT}\n\n${contextBlock}` },
    ...(history ?? []).slice(-8),
    { role: "user", content: question.trim() },
  ];

  const endpoint = resolveOpenAICompatEndpoint();
  const timeoutMs = resolveLocalTimeoutMs(45_000);

  const body = {
    model: "gpt-4o",
    messages,
    temperature: 0.15,
    max_tokens: 2048,
  };

  const adapted = adaptChatBodyForEndpoint(body, endpoint);

  try {
    const raw = await fetchWithTimeout(
      `${endpoint.baseUrl}/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${endpoint.apiKey}`,
        },
        body: JSON.stringify(adapted),
      },
      timeoutMs
    );

    if (!raw.ok) {
      const err = await raw.text();
      res.status(502).json({ error: `AI provider error: ${raw.status}`, detail: err });
      return;
    }

    const data = await raw.json() as { choices?: Array<{ message?: { content?: string } }> };
    const answer = data.choices?.[0]?.message?.content?.trim() ?? "";

    if (!answer) {
      res.status(502).json({ error: "AI returned an empty response" });
      return;
    }

    res.json({ answer });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: msg });
  }
});

export default router;
