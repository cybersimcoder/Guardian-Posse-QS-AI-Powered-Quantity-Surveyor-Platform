/**
 * Contractor Spend Forensics — Document Cost Intelligence API
 *
 * Endpoints:
 *   POST /api/contractor-forensics           — Run forensic analysis (tables or corpus)
 *   POST /api/contractor-forensics/ingest    — Extract text from PDF/DOCX (base64)
 *   POST /api/contractor-forensics/detect    — DocDetective: classify + extract fields
 *   POST /api/contractor-forensics/ask       — Follow-up Q&A on loaded corpus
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

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Lazy-load pdf-parse to avoid import-time crash (v2 breaking change).
 *  pdf-parse v2 ships as CJS; under tsx/ESM the callable may land on
 *  mod, mod.default, or mod.default.default depending on the bundler.
 */
async function extractPdfText(buffer: Buffer): Promise<string> {
  type PdfFn = (buf: Buffer, opts?: object) => Promise<{ text: string }>;
  const mod = await import("pdf-parse");
  // Walk the export chain until we find a callable
  const pdfParse = (
    typeof mod === "function" ? mod :
    typeof (mod as Record<string, unknown>).default === "function" ? (mod as Record<string, unknown>).default :
    typeof ((mod as Record<string, unknown>).default as Record<string, unknown>)?.default === "function"
      ? ((mod as Record<string, unknown>).default as Record<string, unknown>).default
      : null
  ) as PdfFn | null;
  if (!pdfParse) throw new Error("pdf-parse module loaded but no callable export found");
  const result = await pdfParse(buffer, { max: 0 });
  return result.text ?? "";
}

/** Extract plain text from a DOCX buffer using mammoth. */
async function extractDocxText(buffer: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer });
  return result.value ?? "";
}

/** Extract dollar amounts, PO/invoice numbers, and vendor-like tokens from text. */
function extractFinancialSignals(text: string): string[] {
  const signals: string[] = [];

  // Dollar amounts
  const amounts = text.match(/\$[\d,]+(?:\.\d{2})?(?:\s*(?:million|M|K|thousand))?/gi) ?? [];
  signals.push(...amounts.slice(0, 10));

  // Invoice / PO / CO numbers
  const refs = text.match(/(?:INV|PO|CO|WO|RFI|CR|NCR|SO|VO)[-#\s]?\d[\d\-A-Z]*/gi) ?? [];
  signals.push(...[...new Set(refs)].slice(0, 8));

  return [...new Set(signals)];
}

// ── System prompts ─────────────────────────────────────────────────────────────

const FORENSICS_SYSTEM_PROMPT = `You are a forensic financial analyst specializing in nuclear decommissioning and data center construction contractor spend. Your job is to review uploaded project document data and identify exactly where money has gone missing, where charges are inconsistent, and where documentation is absent.

You serve project owners and project controls teams using Guardian QS by Guardian Posse, LLC.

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
- Sudden large charges with no prior activity

### 5. Reconciliation Holes
- Sum of payments > sum of invoices
- Credits or write-offs with no explanation
- Running balance that doesn't match stated balance
- Amounts present in one document but absent in another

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
      "detail": "specific description citing document names, amounts, dates, vendor names from the data",
      "amount": "dollar amount involved or null if not quantifiable",
      "recommendation": "what to do next"
    }
  ],
  "dataQualityNotes": "observations about data completeness, format issues, or missing information that limited the analysis"
}

Sort findings by severity (critical first). If data is too limited for a definitive finding, say so in detail rather than guessing.`;

const DETECT_SYSTEM_PROMPT = `You are DocDetective, a document intelligence engine trained on nuclear decommissioning and data center construction project documents.

Your job is to classify any project document and extract its key metadata fields.

## DOCUMENT TYPES you recognize:
Invoice, Purchase Order, Change Order, Work Order, Payment Voucher, Daily Log, RFI (Request for Information), Submittal, LLRW Manifest, Waste Characterization, Radiation Work Permit, NCR (Non-Conformance Report), Field Change Request, Subcontract, Material Certification, Test Report, Inspection Report, Progress Report, Meeting Minutes, Safety Observation, Contract Modification, Budget Transfer, Cost Report, Timesheet

## OUTPUT FORMAT
Return a JSON object with this exact structure:
{
  "docType": "one of the document types above, or 'Unknown Document' if unrecognizable",
  "confidence": "high" | "medium" | "low",
  "vendor": "vendor or contractor name if found, null if not present",
  "amount": "primary dollar amount in the document, null if not found",
  "date": "primary date in the document (YYYY-MM-DD format preferred), null if not found",
  "referenceIds": ["array of reference IDs found: invoice numbers, PO numbers, WO numbers, CO numbers, etc."],
  "flags": ["array of anomaly flags — examples: 'Missing PO reference', 'Round-number amount with no itemization', 'Date precedes typical project start', 'Duplicate reference ID pattern', 'Missing vendor signature block'"],
  "excerpt": "one sentence describing what this document is about based on its content"
}`;

const QA_SYSTEM_PROMPT = `You are a forensic financial analyst. The user has already uploaded project document data (provided below) and received an initial analysis. You are now answering follow-up questions about that data.

Rules:
- Answer in plain, direct language. Be specific — cite document names, vendor names, amounts, and dates from the data wherever possible.
- If the answer is in the data, state it. If the data is insufficient, say so clearly and explain what additional data would help.
- Keep answers concise unless the question requires depth. No filler.
- You are NOT a general-purpose assistant. Only answer questions about the provided data and analysis.
- Do not re-run the full forensic analysis unless explicitly asked.`;

// ── POST /contractor-forensics/ingest ────────────────────────────────────────

router.post("/contractor-forensics/ingest", async (req, res) => {
  const { filename, contentBase64 } = req.body as {
    filename: string;
    contentBase64: string;
  };

  if (!filename || !contentBase64) {
    res.status(400).json({ error: "filename and contentBase64 are required" });
    return;
  }

  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const buffer = Buffer.from(contentBase64, "base64");

  let text = "";
  let docType = "Unknown Document";

  try {
    if (ext === "pdf") {
      text = await extractPdfText(buffer);
    } else if (ext === "docx") {
      text = await extractDocxText(buffer);
    } else if (["csv", "tsv", "txt"].includes(ext)) {
      text = buffer.toString("utf-8");
    } else {
      res.status(400).json({ error: `Unsupported file type: .${ext}. Supported: PDF, DOCX, CSV, TSV, TXT` });
      return;
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: `Text extraction failed: ${msg}` });
    return;
  }

  if (!text.trim()) {
    res.status(422).json({ error: `Could not extract any text from "${filename}". The file may be scanned/image-only or encrypted.` });
    return;
  }

  // Quick heuristic doc-type classification
  const lc = text.toLowerCase();
  if (lc.includes("invoice") || lc.includes("inv #") || lc.includes("bill to")) docType = "Invoice";
  else if (lc.includes("purchase order") || lc.includes("p.o.") || lc.includes("po number")) docType = "Purchase Order";
  else if (lc.includes("change order") || lc.includes("change #") || lc.includes("co-")) docType = "Change Order";
  else if (lc.includes("work order") || lc.includes("wo-") || lc.includes("work request")) docType = "Work Order";
  else if (lc.includes("manifest") || lc.includes("llrw") || lc.includes("radioactive waste")) docType = "LLRW Manifest";
  else if (lc.includes("payment") || lc.includes("voucher") || lc.includes("check #")) docType = "Payment Voucher";
  else if (lc.includes("daily log") || lc.includes("field log") || lc.includes("daily report")) docType = "Daily Log";
  else if (lc.includes("subcontract") || lc.includes("agreement") || lc.includes("contract")) docType = "Subcontract";
  else if (lc.includes("rfi") || lc.includes("request for information")) docType = "RFI";
  else if (lc.includes("ncr") || lc.includes("non-conformance")) docType = "NCR";

  const words = text.trim().split(/\s+/);
  const financialSignals = extractFinancialSignals(text);
  const excerpt = text.trim().slice(0, 300).replace(/\s+/g, " ");

  res.json({
    filename,
    docType,
    text,
    charCount: text.length,
    wordCount: words.length,
    excerpt,
    financialSignals,
  });
});

// ── POST /contractor-forensics/detect ────────────────────────────────────────

router.post("/contractor-forensics/detect", async (req, res) => {
  const { text } = req.body as { text: string };

  if (!text?.trim()) {
    res.status(400).json({ error: "text is required" });
    return;
  }

  const endpoint = resolveOpenAICompatEndpoint();
  const timeoutMs = resolveLocalTimeoutMs(30_000);

  const body = {
    model: "gpt-4o",
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: DETECT_SYSTEM_PROMPT },
      { role: "user", content: `Please classify the following document and extract its key fields:\n\n${text.trim().slice(0, 6000)}` },
    ],
    temperature: 0.05,
    max_tokens: 1024,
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

// ── POST /contractor-forensics ────────────────────────────────────────────────

router.post("/contractor-forensics", async (req, res) => {
  const { tables, corpus } = req.body as {
    tables?: Array<{ filename: string; headers: string[]; rows: string[][] }>;
    corpus?: Array<{ filename: string; text: string; docType: string }>;
  };

  const hasTables = tables && tables.length > 0;
  const hasCorpus = corpus && corpus.length > 0;

  if (!hasTables && !hasCorpus) {
    res.status(400).json({ error: "No data provided — supply tables (CSV rows) or corpus (document texts)" });
    return;
  }

  // Validate table row count if tables present
  if (hasTables) {
    const totalRows = tables!.reduce((sum, t) => sum + t.rows.length, 0);
    if (totalRows > 50_000) {
      res.status(400).json({ error: "Too many rows — please limit to 50,000 rows across all CSV files" });
      return;
    }
  }

  // Build the data block for the AI
  const parts: string[] = [];

  if (hasTables) {
    const tableText = tables!.map(t => {
      const header = t.headers.join(" | ");
      const rows = t.rows.slice(0, 800).map((r, i) =>
        `Row ${i + 1}: ${r.join(" | ")}`
      ).join("\n");
      return `=== SPREADSHEET: ${t.filename} ===\nColumns: ${header}\n${rows}${
        t.rows.length > 800 ? `\n[...${t.rows.length - 800} additional rows]` : ""
      }`;
    }).join("\n\n");
    parts.push(tableText);
  }

  if (hasCorpus) {
    const corpusText = corpus!.map(doc => {
      const snippet = doc.text.slice(0, 3000);
      return `=== DOCUMENT: ${doc.filename} [${doc.docType}] ===\n${snippet}${
        doc.text.length > 3000 ? `\n[...${doc.text.length - 3000} additional characters]` : ""
      }`;
    }).join("\n\n");
    parts.push(corpusText);
  }

  const dataBlock = parts.join("\n\n");
  const docCount = (tables?.length ?? 0) + (corpus?.length ?? 0);

  const userMessage = `Please analyze the following ${docCount} project document(s) from a nuclear decommissioning or data center project for financial inconsistencies, missing amounts, duplicate charges, and potential misappropriation:\n\n${dataBlock}`;

  const endpoint = resolveOpenAICompatEndpoint();
  const timeoutMs = resolveLocalTimeoutMs(90_000);

  const body = {
    model: "gpt-4o",
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: FORENSICS_SYSTEM_PROMPT },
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

// ── POST /contractor-forensics/ask ────────────────────────────────────────────

router.post("/contractor-forensics/ask", async (req, res) => {
  const { tables, corpus, result, question, history } = req.body as {
    tables?: Array<{ filename: string; headers: string[]; rows: string[][] }>;
    corpus?: Array<{ filename: string; text: string; docType: string }>;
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

  if ((!tables || tables.length === 0) && (!corpus || corpus.length === 0)) {
    res.status(400).json({ error: "No document data provided" });
    return;
  }
  if (!question?.trim()) {
    res.status(400).json({ error: "No question provided" });
    return;
  }

  const parts: string[] = [];

  if (tables && tables.length > 0) {
    const tableText = tables.map(t => {
      const header = t.headers.join(" | ");
      const rows = t.rows.slice(0, 400).map((r, i) =>
        `Row ${i + 1}: ${r.join(" | ")}`
      ).join("\n");
      return `=== SPREADSHEET: ${t.filename} ===\nColumns: ${header}\n${rows}${
        t.rows.length > 400 ? `\n[...${t.rows.length - 400} additional rows]` : ""
      }`;
    }).join("\n\n");
    parts.push(tableText);
  }

  if (corpus && corpus.length > 0) {
    const corpusText = corpus.map(doc => {
      const snippet = doc.text.slice(0, 2000);
      return `=== DOCUMENT: ${doc.filename} [${doc.docType}] ===\n${snippet}`;
    }).join("\n\n");
    parts.push(corpusText);
  }

  const dataBlock = parts.join("\n\n");

  const findingsSummary = result?.findings?.length
    ? result.findings.map((f, i) =>
        `Finding ${i + 1} [${f.severity.toUpperCase()}] ${f.category}: ${f.title} — ${f.detail}${f.amount ? ` (${f.amount})` : ""}`
      ).join("\n")
    : "No prior findings.";

  const contextBlock = `## UPLOADED DOCUMENTS\n${dataBlock}\n\n## PRIOR ANALYSIS SUMMARY\n${result?.summary ?? "N/A"}\nEstimated discrepancy: ${result?.totalDiscrepancy ?? "N/A"}\n\n## PRIOR FINDINGS\n${findingsSummary}`;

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
