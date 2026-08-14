/**
 * mcp-intelligence.ts — GP Intelligence Layer MCP Server
 * GP-#2212
 *
 * Exposes the Guardian Posse Knowledge Bank and Intelligence Layer as a
 * standard MCP (Model Context Protocol) tool server. AI agents, Zapier
 * AI steps, Claude Desktop, and any MCP-compatible client can call these
 * tools to query, search, and ingest documents without accessing the
 * Guardian QS UI.
 *
 * MCP Protocol: JSON-RPC 2.0 over HTTP POST (stateless transport)
 *
 * Endpoints:
 *   GET  /api/mcp/intelligence           — capability manifest (tools/list)
 *   POST /api/mcp/intelligence           — tool execution (tools/call)
 *   GET  /api/mcp/intelligence/health    — liveness probe
 *
 * Tools exposed:
 *   gp_kb_search        Full-text search over the Knowledge Bank
 *   gp_kb_ingest        Ingest a document (URL or base64) into the KB
 *   gp_kb_summary       Get the consolidated KB summary + key findings
 *   gp_project_list     List all projects with baseline + posture data
 *   gp_compliance_scan  Run a compliance control scan on a text snippet
 *   gp_zapier_push      Push a compliance evidence record to the ZEB bridge
 *
 * Auth: KOJIE_API_KEY header (Bearer) or MARKETING_API_KEY for read-only ops.
 * No auth: gp_kb_summary (read-only, non-sensitive consolidated view).
 */

import { Router, Request, Response } from "express";
import crypto from "node:crypto";
import { pool } from "@workspace/db";
import { sanitizeForLlm } from "../services/promptInjectionGuard.js";
import { generateToken } from "../middleware/security.js";

/** Generate a short-lived service JWT for internal HTTP calls to protected routes. */
function serviceToken(): string {
  return generateToken("mcp-service@guardian-posse.internal", false);
}

function hmacHex(data: object | string): string {
  const secret = process.env["SESSION_SECRET"] ?? "gp-mcp-dev-key";
  const s = typeof data === "string" ? data : JSON.stringify(data);
  return crypto.createHmac("sha256", secret).update(s).digest("hex");
}

export const router = Router();
export default router;

// ── Auth ──────────────────────────────────────────────────────────────────────

function checkMcpAuth(req: Request): { ok: boolean; tier: "full" | "read" | "none" } {
  const auth = req.headers["authorization"] ?? "";
  const key  = req.headers["x-api-key"] ?? "";
  const combined = String(auth).replace(/^Bearer\s+/i, "") || String(key);

  const kojieKey    = process.env["KOJIE_API_KEY"]    ?? "";
  const marketingKey = process.env["MARKETING_API_KEY"] ?? "";
  const adminKey    = process.env["ADMIN_KEY"]         ?? "";

  if (combined && (combined === kojieKey || combined === adminKey)) return { ok: true, tier: "full" };
  if (combined && combined === marketingKey) return { ok: true, tier: "read" };
  return { ok: false, tier: "none" };
}

// ── Tool Manifest ─────────────────────────────────────────────────────────────

const TOOL_MANIFEST = {
  protocolVersion: "2024-11-05",
  serverInfo: {
    name: "gp-intelligence-layer",
    version: "1.0.0",
    description:
      "Guardian Posse Knowledge Bank and Compliance Intelligence Layer — search, ingest, and query compliance documents, projects, and evidence receipts.",
  },
  capabilities: { tools: {} },
  tools: [
    {
      name: "gp_kb_search",
      description:
        "Full-text search the GP Knowledge Bank. Returns matching document entries with summaries, key findings, document category, and a sovereign hash. Use this to find compliance documents, regulatory guidance, project schedules, or evidence already ingested into the platform.",
      inputSchema: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Search query — keywords, control IDs, regulation citations, or document names.",
          },
          limit: {
            type: "number",
            description: "Maximum results to return (default 10, max 50).",
          },
          category: {
            type: "string",
            description: "Optional filter by document category (e.g. 'nuclear', 'cmmc', 'schedule', 'legal').",
          },
        },
        required: ["query"],
      },
    },
    {
      name: "gp_kb_ingest",
      description:
        "Ingest a document into the GP Knowledge Bank from a URL or base64 content. The document is parsed, categorized, and added to the Intelligence Layer for all subsequent queries. Returns a sovereign hash receipt. Supports PDF, DOCX, XLSX, XER, CSV, TXT, and MD.",
      inputSchema: {
        type: "object",
        properties: {
          filename: { type: "string", description: "Document filename with extension." },
          content:  { type: "string", description: "Base64-encoded document content." },
          url:      { type: "string", description: "Public URL to fetch and ingest (alternative to content)." },
          source:   { type: "string", description: "Source label for audit trail (e.g. 'gpcybersecurity.com', 'client-upload', 'zapier')." },
          tags:     { type: "array", items: { type: "string" }, description: "Optional tags for categorization." },
        },
        required: ["filename"],
      },
    },
    {
      name: "gp_kb_summary",
      description:
        "Get the consolidated Knowledge Bank summary — total document count, key themes, document categories, and top findings across all ingested documents. No auth required (read-only, non-sensitive).",
      inputSchema: {
        type: "object",
        properties: {
          includeList: { type: "boolean", description: "If true, include the full document list with metadata." },
        },
      },
    },
    {
      name: "gp_project_list",
      description:
        "List all GP projects with their current status, baseline count, pending approvals, and posture score. Use to discover what projects are under management before querying project-specific data.",
      inputSchema: {
        type: "object",
        properties: {
          status: { type: "string", description: "Filter by project status (active, completed, on-hold)." },
          limit:  { type: "number", description: "Max results (default 20)." },
        },
      },
    },
    {
      name: "gp_compliance_scan",
      description:
        "Run a rapid compliance classification on a text snippet — maps it to CMMC, NIST 800-53, NIST AI RMF, NERC CIP, or NRC control families and returns the best-fit control IDs with confidence scores. Use to classify incoming documents, Zapier payloads, or free-text evidence before formal ingestion.",
      inputSchema: {
        type: "object",
        properties: {
          text:       { type: "string", description: "Text to classify (max 4000 chars)." },
          frameworks: { type: "array", items: { type: "string" }, description: "Frameworks to check (default: all). Options: cmmc, nist-800-53, nist-ai-rmf, nerc-cip, nrc." },
        },
        required: ["text"],
      },
    },
    {
      name: "gp_zapier_push",
      description:
        "Push a compliance evidence record into the GP Zapier Evidence Bridge (ZEB). The evidence is CRTA-sealed and mapped to control frameworks. Use when an external system (gpcybersecurity.com, Slack, email) generates compliance evidence that needs to be formally recorded in the GP posture chain.",
      inputSchema: {
        type: "object",
        properties: {
          source:      { type: "string", description: "Evidence source (e.g. 'gpcybersecurity.com', 'slack', 'email')." },
          eventType:   { type: "string", description: "Event type (e.g. 'policy-published', 'audit-completed', 'control-tested')." },
          description: { type: "string", description: "Human-readable description of the evidence." },
          payload:     { type: "object", description: "Optional structured payload (key-value metadata)." },
        },
        required: ["source", "eventType", "description"],
      },
    },
  ],
};

// ── Tool Handlers ─────────────────────────────────────────────────────────────

async function handleKbSearch(
  args: { query: string; limit?: number; category?: string },
): Promise<unknown> {
  const q = sanitizeForLlm(args.query, 500).cleaned;
  const limit = Math.min(args.limit ?? 10, 50);

  const rows = await pool.query<{
    id: string; filename: string; file_type: string; document_category: string;
    summary: string; key_findings: string; sovereign_144_hash: string;
    parsed_at: string; uploaded_by: string;
  }>(
    `SELECT id, filename, file_type, document_category, summary,
            key_findings, sovereign_144_hash, parsed_at, uploaded_by
     FROM knowledge_bank_documents
     WHERE (
       LOWER(filename)          ILIKE $1 OR
       LOWER(summary)           ILIKE $1 OR
       LOWER(key_findings)      ILIKE $1 OR
       LOWER(document_category) ILIKE $1 OR
       LOWER(extracted_text)    ILIKE $1
     )
     ${args.category ? "AND LOWER(document_category) ILIKE $3" : ""}
     ORDER BY parsed_at DESC
     LIMIT $2`,
    args.category
      ? [`%${q.toLowerCase()}%`, limit, `%${args.category.toLowerCase()}%`]
      : [`%${q.toLowerCase()}%`, limit],
  );

  return {
    query: q,
    count: rows.rowCount ?? 0,
    results: rows.rows.map((r: {
      id: string; filename: string; file_type: string; document_category: string;
      summary: string; key_findings: string; sovereign_144_hash: string;
      parsed_at: string; uploaded_by: string;
    }) => ({
      id:               r.id,
      filename:         r.filename,
      fileType:         r.file_type,
      documentCategory: r.document_category,
      summary:          r.summary,
      keyFindings:      r.key_findings,
      sovereignHash:    r.sovereign_144_hash,
      parsedAt:         r.parsed_at,
      uploadedBy:       r.uploaded_by,
    })),
  };
}

async function handleKbIngest(
  args: { filename: string; content?: string; url?: string; source?: string; tags?: string[] },
  localPort: string,
): Promise<unknown> {
  let content = args.content;
  let mimeType = "application/octet-stream";
  const ext = args.filename.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") mimeType = "application/pdf";
  else if (ext === "docx") mimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  else if (ext === "xlsx") mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  else if (["txt", "md", "csv"].includes(ext)) mimeType = "text/plain";

  // Fetch from URL if no content provided
  if (!content && args.url) {
    try {
      const urlRes = await fetch(args.url, { signal: AbortSignal.timeout(15_000) });
      if (!urlRes.ok) throw new Error(`URL fetch failed: ${urlRes.status}`);
      const buf = await urlRes.arrayBuffer();
      content = Buffer.from(buf).toString("base64");
      const ct = urlRes.headers.get("content-type");
      if (ct) mimeType = ct.split(";")[0].trim();
    } catch (e: any) {
      throw new Error(`Failed to fetch document from URL: ${e.message}`);
    }
  }

  if (!content) throw new Error("Either content (base64) or url is required.");

  // Call parse-universal internally
  const parseRes = await fetch(`http://localhost:${localPort}/api/documents/parse-universal`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${serviceToken()}`,
      "x-user-email": `mcp:${args.source ?? "mcp-ingest"}`,
    },
    body: JSON.stringify({ filename: args.filename, mimeType, content }),
  });
  const parseData = await parseRes.json() as any;
  if (!parseRes.ok) throw new Error(parseData.message ?? "Ingest failed");

  return {
    success: true,
    id:            parseData.id,
    filename:      parseData.filename,
    fileType:      parseData.fileType,
    sovereignHash: parseData.sovereign144Hash,
    knowledgeBankSize: parseData.knowledgeBankSize,
    source:        args.source ?? "mcp",
    tags:          args.tags ?? [],
    parsedAt:      parseData.parsedAt,
  };
}

async function handleKbSummary(
  args: { includeList?: boolean },
): Promise<unknown> {
  // Query the DB directly — avoids going through the protected HTTP route.
  const rows = await pool.query<{
    id: string; filename: string; file_type: string; document_category: string;
    summary: string; key_findings: string; sovereign_144_hash: string;
    parsed_at: string; size_bytes: number;
  }>(
    `SELECT id, filename, file_type, document_category, summary,
            key_findings, sovereign_144_hash, parsed_at, size_bytes
     FROM knowledge_bank
     ORDER BY parsed_at DESC
     LIMIT 500`,
  );

  const entries = rows.rows.map((r: {
    id: string; filename: string; file_type: string; document_category: string;
    summary: string; key_findings: string; sovereign_144_hash: string;
    parsed_at: string; size_bytes: number;
  }) => ({
    id:               r.id,
    filename:         r.filename,
    fileType:         r.file_type,
    documentCategory: r.document_category,
    summary:          r.summary,
    keyFindings:      r.key_findings,
    sovereignHash:    r.sovereign_144_hash,
    parsedAt:         r.parsed_at,
    sizeBytes:        r.size_bytes,
  }));

  const categories: Record<string, number> = {};
  for (const e of entries) {
    const cat = e.documentCategory ?? "unknown";
    categories[cat] = (categories[cat] ?? 0) + 1;
  }

  const summary = {
    count: entries.length,
    categories,
    consolidated: entries.length > 0
      ? `Knowledge Bank contains ${entries.length} document${entries.length !== 1 ? "s" : ""} across ${Object.keys(categories).length} categor${Object.keys(categories).length !== 1 ? "ies" : "y"}: ${Object.entries(categories).map(([k,v]) => `${k}(${v})`).join(", ")}.`
      : "Knowledge Bank is empty.",
  };

  if (args.includeList) return { ...summary, entries };
  return summary;
}

async function handleProjectList(
  args: { status?: string; limit?: number },
  localPort: string,
): Promise<unknown> {
  const res = await fetch(`http://localhost:${localPort}/api/projects`, {
    headers: {
      "Authorization": `Bearer ${serviceToken()}`,
      "x-user-email": "mcp:project-list",
    },
  });
  if (!res.ok) throw new Error("Projects API unavailable");
  const projects = await res.json() as any[];
  const limit = Math.min(args.limit ?? 20, 100);
  const filtered = args.status
    ? projects.filter(p => p.status?.toLowerCase() === args.status!.toLowerCase())
    : projects;
  return { count: filtered.length, projects: filtered.slice(0, limit) };
}

// Lightweight keyword-to-control mapper for the MCP compliance scan tool
const FRAMEWORK_PATTERNS: Record<string, Array<{ id: string; keywords: RegExp }>> = {
  cmmc: [
    { id: "AC.1.001", keywords: /access\s+control|authorized\s+user|user\s+account/i },
    { id: "AU.2.041", keywords: /audit\s+log|event\s+log|logging/i },
    { id: "CM.2.061", keywords: /configuration|baseline\s+config|change\s+control/i },
    { id: "IA.1.076", keywords: /identif(y|ication)|authenticat|password|credential/i },
    { id: "IR.2.092", keywords: /incident\s+response|incident\s+report|security\s+event/i },
    { id: "MP.2.120", keywords: /media\s+protect|removable\s+media|portable\s+storage/i },
    { id: "SC.1.175", keywords: /encrypt(ion|ed)?|cryptograph|tls|https/i },
    { id: "SI.1.210", keywords: /malicious\s+code|antivirus|malware|scan|vulnerability/i },
  ],
  "nist-800-53": [
    { id: "AC-2",  keywords: /account\s+management|user\s+account/i },
    { id: "AU-2",  keywords: /audit\s+event|log\s+event|auditable\s+event/i },
    { id: "CM-6",  keywords: /configuration\s+setting|config\s+baseline/i },
    { id: "IA-5",  keywords: /authenticator\s+management|password\s+policy|credential/i },
    { id: "IR-4",  keywords: /incident\s+handling|incident\s+response/i },
    { id: "SC-8",  keywords: /transmission\s+confidentiality|encrypt.*transit/i },
    { id: "SI-2",  keywords: /flaw\s+remediation|patch|vulnerability/i },
    { id: "RA-5",  keywords: /vulnerability\s+scan|risk\s+assessment/i },
  ],
  "nist-ai-rmf": [
    { id: "GOVERN-1", keywords: /ai\s+governance|ai\s+policy|responsible\s+ai/i },
    { id: "MAP-1",    keywords: /ai\s+risk|risk\s+context|stakeholder/i },
    { id: "MEASURE-2",keywords: /ai\s+testing|model\s+evaluation|bias|fairness/i },
    { id: "MANAGE-1", keywords: /ai\s+incident|model\s+failure|ai\s+override/i },
  ],
  "nerc-cip": [
    { id: "CIP-003", keywords: /security\s+management|security\s+policy/i },
    { id: "CIP-004", keywords: /personnel\s+training|security\s+awareness/i },
    { id: "CIP-005", keywords: /electronic\s+security\s+perimeter|esp|network\s+segment/i },
    { id: "CIP-007", keywords: /system\s+security|patch\s+management|port.*service/i },
    { id: "CIP-010", keywords: /configuration\s+change|baseline\s+configuration/i },
    { id: "CIP-011", keywords: /information\s+protection|bcs\s+information/i },
  ],
  nrc: [
    { id: "10CFR73.54", keywords: /cyber\s+security\s+plan|nuclear\s+cyber|plant\s+computer/i },
    { id: "10CFR50.55a",keywords: /asme.*code|inservice\s+inspection|pressure\s+boundary/i },
    { id: "10CFR20",    keywords: /radiation\s+protection|dose.*limit|alara|occupational\s+dose/i },
    { id: "NUREG-0800", keywords: /safety\s+review|standard\s+review\s+plan|srp/i },
  ],
};

async function handleComplianceScan(
  args: { text: string; frameworks?: string[] },
): Promise<unknown> {
  const { cleaned } = sanitizeForLlm(args.text, 4000);
  const targetFrameworks = args.frameworks?.length
    ? args.frameworks.filter(f => f in FRAMEWORK_PATTERNS)
    : Object.keys(FRAMEWORK_PATTERNS);

  const matches: Array<{ framework: string; controlId: string; confidence: "high" | "medium"; snippet: string }> = [];

  for (const fw of targetFrameworks) {
    const patterns = FRAMEWORK_PATTERNS[fw] ?? [];
    for (const { id, keywords } of patterns) {
      const m = cleaned.match(keywords);
      if (m) {
        const start = Math.max(0, (m.index ?? 0) - 40);
        const snippet = cleaned.slice(start, start + 100).trim();
        matches.push({
          framework: fw,
          controlId: id,
          confidence: m[0].length > 10 ? "high" : "medium",
          snippet,
        });
      }
    }
  }

  const summary = matches.length > 0
    ? `${matches.length} control mapping${matches.length !== 1 ? "s" : ""} found across ${[...new Set(matches.map(m => m.framework))].join(", ")}.`
    : "No control mappings found for the given text. Consider rephrasing or providing more context.";

  return {
    inputLength: cleaned.length,
    frameworksChecked: targetFrameworks,
    matchCount: matches.length,
    summary,
    matches,
  };
}

async function handleZapierPush(
  args: { source: string; eventType: string; description: string; payload?: Record<string, unknown> },
  localPort: string,
): Promise<unknown> {
  const res = await fetch(`http://localhost:${localPort}/api/zapier/evidence`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${serviceToken()}` },
    body: JSON.stringify({
      source:      sanitizeForLlm(args.source, 100).cleaned,
      event_type:  sanitizeForLlm(args.eventType, 100).cleaned,
      description: sanitizeForLlm(args.description, 2000).cleaned,
      payload:     args.payload ?? {},
    }),
  });
  const data = await res.json() as any;
  if (!res.ok) throw new Error(data.error ?? "ZEB push failed");
  return data;
}

// ── Route: GET /api/mcp/intelligence ─────────────────────────────────────────

router.get("/mcp/intelligence", (_req: Request, res: Response) => {
  res.json(TOOL_MANIFEST);
});

router.get("/mcp/intelligence/health", (_req: Request, res: Response) => {
  res.json({ ok: true, server: "gp-intelligence-layer", ts: new Date().toISOString() });
});

// ── Route: POST /api/mcp/intelligence ────────────────────────────────────────

router.post("/mcp/intelligence", async (req: Request, res: Response) => {
  const { id = null, method, params } = req.body as {
    id?: string | number | null;
    method: string;
    params?: { name?: string; arguments?: Record<string, unknown> };
  };

  const jsonrpc = "2.0";

  function ok(result: unknown) { res.json({ jsonrpc, id, result }); }
  function err(code: number, message: string) { res.status(400).json({ jsonrpc, id, error: { code, message } }); }

  // Handle MCP initialize / ping
  if (method === "initialize") {
    ok({
      protocolVersion: TOOL_MANIFEST.protocolVersion,
      serverInfo: TOOL_MANIFEST.serverInfo,
      capabilities: TOOL_MANIFEST.capabilities,
    });
    return;
  }

  if (method === "tools/list") {
    ok({ tools: TOOL_MANIFEST.tools });
    return;
  }

  if (method !== "tools/call") {
    err(-32601, `Method not found: ${method}`);
    return;
  }

  const toolName = params?.name;
  const args = (params?.arguments ?? {}) as Record<string, any>;
  const localPort = process.env["PORT"] ?? "8080";

  // Auth check — gp_kb_summary is open; all others require auth
  if (toolName !== "gp_kb_summary") {
    const auth = checkMcpAuth(req);
    if (!auth.ok) {
      err(-32000, "Authentication required. Provide KOJIE_API_KEY or MARKETING_API_KEY as Authorization: Bearer <key> or x-api-key header.");
      return;
    }
    // Write tools require full tier
    if (["gp_kb_ingest", "gp_zapier_push"].includes(toolName ?? "") && auth.tier === "read") {
      err(-32000, "Write operations require full API key (KOJIE_API_KEY). MARKETING_API_KEY grants read-only access.");
      return;
    }
  }

  try {
    let result: unknown;
    switch (toolName) {
      case "gp_kb_search":
        result = await handleKbSearch(args as any);
        break;
      case "gp_kb_ingest":
        result = await handleKbIngest(args as any, localPort);
        break;
      case "gp_kb_summary":
        result = await handleKbSummary(args as any);
        break;
      case "gp_project_list":
        result = await handleProjectList(args as any, localPort);
        break;
      case "gp_compliance_scan":
        result = await handleComplianceScan(args as any);
        break;
      case "gp_zapier_push":
        result = await handleZapierPush(args as any, localPort);
        break;
      default:
        err(-32602, `Unknown tool: ${toolName}`);
        return;
    }

    ok({
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      isError: false,
    });
  } catch (e: any) {
    const msg = e?.message ?? "Tool execution failed";
    console.error(`[MCP] tool=${toolName} error:`, e);
    res.json({
      jsonrpc,
      id,
      result: {
        content: [{ type: "text", text: `Error: ${msg}` }],
        isError: true,
      },
    });
  }
});

// ── Route: GET /api/mcp/intelligence/audit ────────────────────────────────────
// Read the calc injection audit log — admin only.

router.get("/mcp/intelligence/audit", async (req: Request, res: Response) => {
  const auth = checkMcpAuth(req);
  if (!auth.ok || auth.tier !== "full") {
    res.status(401).json({ error: "Admin API key required." });
    return;
  }
  try {
    const rows = await pool.query(
      `SELECT id, route, hits, user_email, ip, created_at
       FROM calc_injection_audit_log
       ORDER BY created_at DESC
       LIMIT 200`,
    );
    res.json({ count: rows.rowCount ?? 0, entries: rows.rows });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Public Zapier Webhook Routes ──────────────────────────────────────────────
// These are mounted here (before protectedRouter) so external systems
// (Zapier, gpcybersecurity.com, CI pipelines) can reach them with an API key
// rather than a user JWT. They handle their own key-based authentication.

// POST /api/zapier/doc-ingest (ZEBDI-CR) — ingest a document into the KB
router.post("/zapier/doc-ingest", async (req: Request, res: Response) => {
  const auth = checkMcpAuth(req);
  if (!auth.ok) {
    res.status(401).json({ error: "unauthorized", message: "Provide KOJIE_API_KEY, MARKETING_API_KEY, or ADMIN_KEY as Authorization: Bearer <key> or x-api-key header." });
    return;
  }

  const { filename, content, url, source = "zapier", tags = [] } = req.body ?? {};
  if (!filename) { res.status(400).json({ error: "missing_fields", message: "filename is required." }); return; }
  if (!content && !url) { res.status(400).json({ error: "missing_content", message: "Provide content (base64) or a public url." }); return; }

  let docContent = content as string | undefined;
  let mimeType = "application/octet-stream";
  const ext = String(filename).split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") mimeType = "application/pdf";
  else if (ext === "docx") mimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  else if (["txt", "md", "csv"].includes(ext)) mimeType = "text/plain";

  if (!docContent && url) {
    try {
      const urlRes = await fetch(String(url), { signal: AbortSignal.timeout(20_000) });
      if (!urlRes.ok) throw new Error(`URL fetch returned ${urlRes.status}`);
      const buf = await urlRes.arrayBuffer();
      docContent = Buffer.from(buf).toString("base64");
      const ct = urlRes.headers.get("content-type");
      if (ct) mimeType = ct.split(";")[0].trim();
    } catch (e: any) {
      res.status(422).json({ error: "url_fetch_failed", message: e.message });
      return;
    }
  }

  const localPort = process.env["PORT"] ?? "8080";
  try {
    const parseRes = await fetch(`http://localhost:${localPort}/api/documents/parse-universal`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${serviceToken()}`,
        "x-user-email": `zapier-doc-ingest:${source}`,
      },
      body: JSON.stringify({ filename, mimeType, content: docContent }),
    });
    const parseData = await parseRes.json() as any;
    if (!parseRes.ok) { res.status(parseRes.status).json({ error: "ingest_failed", detail: parseData }); return; }

    const crtaTag = `ZEBDI-${String(source).slice(0, 10).toUpperCase()}-${Date.now()}-${hmacHex({ id: parseData.id, hash: parseData.sovereign144Hash }).slice(0, 8)}`;
    console.log(`[MCP-ZEBDI] Ingested "${filename}" source="${source}" id=${parseData.id}`);

    res.status(201).json({
      ok:            true,
      invention:     "ZEBDI-CR",
      id:            parseData.id,
      filename:      parseData.filename,
      fileType:      parseData.fileType,
      sovereignHash: parseData.sovereign144Hash,
      knowledgeBankSize: parseData.knowledgeBankSize,
      source,
      tags,
      crtaTag,
      parsedAt:      parseData.parsedAt,
      regulation:    "NIST SP 800-53 SI-12 · CMMC AU.2.042 · NIST AI RMF GOVERN 1.4",
    });
  } catch (e: any) {
    console.error("[MCP-ZEBDI] ingest error:", e);
    res.status(500).json({ error: "ingest_error", message: e.message });
  }
});

// POST /api/zapier/outbound-push (ZEBOP-CR) — push a signed digest to external URL
router.post("/zapier/outbound-push", async (req: Request, res: Response) => {
  const auth = checkMcpAuth(req);
  if (!auth.ok || auth.tier !== "full") {
    res.status(401).json({ error: "unauthorized", message: "Provide KOJIE_API_KEY or ADMIN_KEY." });
    return;
  }

  const { target_url, payload = {}, sign = true } = req.body ?? {};
  if (!target_url) { res.status(400).json({ error: "missing_target_url" }); return; }

  const ts   = new Date().toISOString();
  const body = { ...payload, _gp_ts: ts, _gp_source: "guardian-posse-intelligence-layer" };
  const sig  = sign ? hmacHex({ ...body, _sig_ts: ts }) : undefined;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (sig) { headers["X-GP-Signature"] = sig; headers["X-GP-Timestamp"] = ts; }

  try {
    const pushRes = await fetch(String(target_url), {
      method: "POST", headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    console.log(`[MCP-ZEBOP] outbound push to ${target_url} → ${pushRes.status}`);
    res.json({ ok: pushRes.ok, invention: "ZEBOP-CR", target_url, status: pushRes.status, signed: !!sig, ts });
  } catch (e: any) {
    res.status(502).json({ error: "push_failed", message: e.message });
  }
});

// ── Named exports for CI smoke tests ─────────────────────────────────────────
// These expose pure-logic pieces that can be tested without a live server.
export { TOOL_MANIFEST, FRAMEWORK_PATTERNS, checkMcpAuth, handleKbSummary };
