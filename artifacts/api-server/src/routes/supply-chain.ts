/**
 * Supply Chain Intelligence & Vendor Risk Management
 *
 * GET  /projects/:id/supply-chain          — list vendors + todos + gap summary
 * POST /projects/:id/supply-chain/parse    — AI-parse knowledge bank for vendors
 * POST /projects/:id/supply-chain/vendors  — manually add a vendor
 * PATCH /projects/:id/supply-chain/vendors/:vid — update vendor
 * DELETE /projects/:id/supply-chain/vendors/:vid — remove vendor
 * POST /projects/:id/supply-chain/todos    — create action item (+ optional calendar event)
 * PATCH /projects/:id/supply-chain/todos/:tid — update todo status
 * DELETE /projects/:id/supply-chain/todos/:tid — delete todo
 */

import { Router } from "express";
import { db } from "@workspace/db";
import {
  vendorContactsTable,
  supplyTodosTable,
  calendarEventsTable,
  projectsTable,
} from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { fetchWithTimeout } from "../lib/aiUtils.js";
import {
  resolveOpenAICompatEndpoint,
  adaptChatBodyForEndpoint,
  withoutJsonMode,
  extractJsonObject,
  resolveLocalTimeoutMs,
} from "../lib/localAiConfig.js";
import { normalizeOpenAIChatBody } from "../lib/openaiCompat.js";

const router = Router();


// ── GET /projects/:id/supply-chain ─────────────────────────────────────────

router.get("/projects/:id/supply-chain", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project ID" });

    const [vendors, todos] = await Promise.all([
      db.select().from(vendorContactsTable)
        .where(eq(vendorContactsTable.projectId, projectId))
        .orderBy(desc(vendorContactsTable.createdAt)),
      db.select().from(supplyTodosTable)
        .where(eq(supplyTodosTable.projectId, projectId))
        .orderBy(desc(supplyTodosTable.createdAt)),
    ]);

    // Compute gap summary
    const criticalVendors = vendors.filter(v => v.riskLevel === "critical");
    const flaggedVendors  = vendors.filter(v => v.status === "flagged" || v.status === "at-risk");
    const openTodos       = todos.filter(t => t.status === "open" || t.status === "in-progress");
    const overdueTodos    = todos.filter(t => {
      if (!t.dueDate || t.status === "done") return false;
      return new Date(t.dueDate) < new Date();
    });

    res.json({
      vendors,
      todos,
      summary: {
        totalVendors:    vendors.length,
        criticalCount:   criticalVendors.length,
        flaggedCount:    flaggedVendors.length,
        openTodos:       openTodos.length,
        overdueTodos:    overdueTodos.length,
        gapCount:        todos.filter(t => t.gap && t.status !== "done").length,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /projects/:id/supply-chain/parse ─────────────────────────────────
// AI parses knowledge bank documents to extract vendor mentions and risks

router.post("/projects/:id/supply-chain/parse", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project ID" });

    // Pull knowledge bank documents for this project (or global ones)
    const knowledgeRows: any[] = await (db as any).execute(
      `SELECT filename, summary, extracted_text, key_findings
       FROM knowledge_bank
       ORDER BY created_at DESC
       LIMIT 8`
    );

    const docs = (knowledgeRows as any[]).map(r => ({
      filename:  r.filename ?? "unknown",
      summary:   r.summary ?? "",
      text:      (r.extracted_text ?? "").slice(0, 3000),
      findings:  r.key_findings ?? {},
    }));

    if (docs.length === 0) {
      return res.json({ vendors: [], todos: [], message: "No documents found in Knowledge Bank. Upload project documents first." });
    }

    const docContext = docs.map(d =>
      `--- ${d.filename} ---\nSummary: ${d.summary}\nContent: ${d.text}`
    ).join("\n\n");

    const prompt = `You are a supply chain risk analyst for a nuclear decommissioning project. 
Analyze the following project documents and extract ALL vendors, contractors, suppliers, subcontractors, and service providers mentioned. 
Also identify supply chain risks, regulatory compliance gaps, and required action items.

DOCUMENTS:
${docContext}

Return ONLY valid JSON in this exact format (no markdown, no explanation):
{
  "vendors": [
    {
      "name": "Company Name",
      "category": "transport-ram|instrument-supplier|engineering-services|decon-chemical|waste-container|subcontractor|hvac-mechanical|electrical|construction|other",
      "riskLevel": "critical|high|medium|low",
      "riskReasons": ["reason 1", "reason 2"],
      "status": "active|qualified|at-risk|flagged",
      "notes": "brief note about this vendor and their role",
      "sourceDocument": "filename where found"
    }
  ],
  "todos": [
    {
      "title": "Action item title",
      "description": "Detailed description of what needs to be done",
      "priority": "critical|high|medium|low",
      "dueDate": "YYYY-MM-DD or null",
      "gap": "Regulatory gap or risk this addresses",
      "vendorName": "Company name if associated or null"
    }
  ],
  "gapSummary": "2-3 sentence summary of the key supply chain gaps and risks identified"
}

Focus on:
- Vendor qualification status (are they NRC-approved where required?)
- Sole-source dependencies (single vendor for critical items = high risk)
- RAM transport licensees (must have current DOT/NRC authorization)
- Long-lead items (custom containers, special equipment)
- Regulatory requirements for vendor approval
- Missing contact information or qualification documentation`;

    const endpoint = resolveOpenAICompatEndpoint();
    const requestUrl = `${endpoint.baseUrl}/chat/completions`;
    const headers = { "Content-Type": "application/json", "Authorization": `Bearer ${endpoint.apiKey}` };
    const timeoutMs = endpoint.isLocal ? resolveLocalTimeoutMs(150_000) : 45_000;
    const body = normalizeOpenAIChatBody(adaptChatBodyForEndpoint({
      model: endpoint.isLocal ? endpoint.model : "gpt-5.4-mini",
      temperature: 0.2,
      max_tokens: 3000,
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
    }, endpoint));

    let aiRes = await fetchWithTimeout(requestUrl, { method: "POST", headers, body: JSON.stringify(body) }, timeoutMs);

    // Some local OpenAI-compat servers reject response_format: json_object.
    // Retry once without JSON mode and recover JSON from raw text.
    if (!aiRes.ok && endpoint.isLocal && body.response_format) {
      const firstErr = await aiRes.text();
      const looksLikeJsonModeRejection = aiRes.status < 500 && /response_format|json_object|json mode/i.test(firstErr);
      if (looksLikeJsonModeRejection) {
        console.warn("[SupplyChain] Local endpoint rejected response_format, retrying without JSON mode:", firstErr);
        aiRes = await fetchWithTimeout(requestUrl, { method: "POST", headers, body: JSON.stringify(withoutJsonMode(body)) }, timeoutMs);
      } else {
        throw new Error(`AI error: ${aiRes.status} — ${firstErr.slice(0, 200)}`);
      }
    }

    if (!aiRes.ok) {
      const errText = await aiRes.text();
      throw new Error(`AI error: ${aiRes.status} — ${errText.slice(0, 200)}`);
    }

    const aiJson = await aiRes.json() as { choices: Array<{ message: { content: string } }> };
    const rawText = aiJson.choices?.[0]?.message?.content ?? "{}";
    let parsed: any;
    try { parsed = extractJsonObject(rawText); } catch { parsed = {}; }

    const extractedVendors: any[] = parsed.vendors ?? [];
    const extractedTodos: any[]   = parsed.todos ?? [];

    // Get existing vendor names to avoid duplicates
    const existing = await db.select({ name: vendorContactsTable.name })
      .from(vendorContactsTable)
      .where(eq(vendorContactsTable.projectId, projectId));
    const existingNames = new Set(existing.map(e => e.name.toLowerCase()));

    // Insert new vendors
    const insertedVendors: any[] = [];
    for (const v of extractedVendors) {
      if (!v.name || existingNames.has(v.name.toLowerCase())) continue;
      const [inserted] = await db.insert(vendorContactsTable).values({
        projectId,
        name:           v.name,
        category:       v.category ?? "other",
        riskLevel:      v.riskLevel ?? "medium",
        riskReasons:    v.riskReasons ?? [],
        status:         v.status ?? "active",
        notes:          v.notes ?? "",
        sourceDocument: v.sourceDocument ?? "",
      }).returning();
      insertedVendors.push(inserted);
      existingNames.add(v.name.toLowerCase());
    }

    // Build a map of vendor name -> id for linking todos
    const allVendors = await db.select({ id: vendorContactsTable.id, name: vendorContactsTable.name })
      .from(vendorContactsTable).where(eq(vendorContactsTable.projectId, projectId));
    const vendorNameMap = Object.fromEntries(allVendors.map(v => [v.name.toLowerCase(), v.id]));

    // Insert todos
    const insertedTodos: any[] = [];
    for (const t of extractedTodos) {
      if (!t.title) continue;
      const vendorId = t.vendorName ? vendorNameMap[t.vendorName.toLowerCase()] ?? null : null;
      const [inserted] = await db.insert(supplyTodosTable).values({
        projectId,
        vendorId:    vendorId ?? undefined,
        title:       t.title,
        description: t.description ?? "",
        priority:    t.priority ?? "medium",
        dueDate:     t.dueDate ?? null,
        gap:         t.gap ?? "",
        status:      "open",
      }).returning();
      insertedTodos.push(inserted);

      // Auto-create calendar event for critical/high priority items with a due date
      if ((t.priority === "critical" || t.priority === "high") && t.dueDate) {
        try {
          await db.insert(calendarEventsTable).values({
            projectId,
            title:          `[Vendor] ${t.title}`,
            date:           t.dueDate,
            type:           "milestone",
            notes:          t.gap ?? t.description ?? "",
            sourceDocument: "Supply Chain AI Parse",
          });
        } catch { /* non-fatal */ }
      }
    }

    res.json({
      insertedVendors,
      insertedTodos,
      gapSummary:  parsed.gapSummary ?? "",
      docsAnalyzed: docs.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /projects/:id/supply-chain/vendors ────────────────────────────────

router.post("/projects/:id/supply-chain/vendors", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const { name, category, riskLevel, status, contactName, contactEmail, contactPhone, notes, riskReasons } = req.body;
    if (!name) return res.status(400).json({ error: "name is required" });

    const [vendor] = await db.insert(vendorContactsTable).values({
      projectId,
      name,
      category:    category ?? "other",
      riskLevel:   riskLevel ?? "medium",
      status:      status ?? "active",
      contactName: contactName ?? null,
      contactEmail: contactEmail ?? null,
      contactPhone: contactPhone ?? null,
      notes:       notes ?? "",
      riskReasons: riskReasons ?? [],
    }).returning();

    res.json(vendor);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── PATCH /projects/:id/supply-chain/vendors/:vid ──────────────────────────

router.patch("/projects/:id/supply-chain/vendors/:vid", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const vid       = Number(req.params.vid);
    const updates   = req.body;
    delete updates.id; delete updates.projectId; delete updates.createdAt;
    updates.updatedAt = new Date();

    const [updated] = await db.update(vendorContactsTable)
      .set(updates)
      .where(and(eq(vendorContactsTable.id, vid), eq(vendorContactsTable.projectId, projectId)))
      .returning();

    if (!updated) return res.status(404).json({ error: "Vendor not found" });
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /projects/:id/supply-chain/vendors/:vid ────────────────────────

router.delete("/projects/:id/supply-chain/vendors/:vid", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const vid       = Number(req.params.vid);
    await db.delete(vendorContactsTable)
      .where(and(eq(vendorContactsTable.id, vid), eq(vendorContactsTable.projectId, projectId)));
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /projects/:id/supply-chain/todos ─────────────────────────────────

router.post("/projects/:id/supply-chain/todos", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const { title, description, priority, dueDate, vendorId, gap, assignedTo, createCalendarEvent } = req.body;
    if (!title) return res.status(400).json({ error: "title is required" });

    const [todo] = await db.insert(supplyTodosTable).values({
      projectId,
      vendorId:    vendorId ?? undefined,
      title,
      description: description ?? "",
      priority:    priority ?? "medium",
      dueDate:     dueDate ?? null,
      gap:         gap ?? "",
      assignedTo:  assignedTo ?? null,
      status:      "open",
    }).returning();

    // Optionally create a calendar event
    if (createCalendarEvent && dueDate) {
      const [calEv] = await db.insert(calendarEventsTable).values({
        projectId,
        title:  `[Vendor Action] ${title}`,
        date:   dueDate,
        type:   "milestone",
        notes:  gap ?? description ?? "",
      }).returning();
      // Link calendar event
      await db.update(supplyTodosTable)
        .set({ calendarEventId: calEv.id })
        .where(eq(supplyTodosTable.id, todo.id));
      todo.calendarEventId = calEv.id;
    }

    res.json(todo);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── PATCH /projects/:id/supply-chain/todos/:tid ───────────────────────────

router.patch("/projects/:id/supply-chain/todos/:tid", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const tid       = Number(req.params.tid);
    const updates   = req.body;
    delete updates.id; delete updates.projectId; delete updates.createdAt;
    updates.updatedAt = new Date();

    const [updated] = await db.update(supplyTodosTable)
      .set(updates)
      .where(and(eq(supplyTodosTable.id, tid), eq(supplyTodosTable.projectId, projectId)))
      .returning();

    if (!updated) return res.status(404).json({ error: "Todo not found" });
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /projects/:id/supply-chain/todos/:tid ──────────────────────────

router.delete("/projects/:id/supply-chain/todos/:tid", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const tid       = Number(req.params.tid);
    await db.delete(supplyTodosTable)
      .where(and(eq(supplyTodosTable.id, tid), eq(supplyTodosTable.projectId, projectId)));
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
