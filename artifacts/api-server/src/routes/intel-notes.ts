/**
 * Intelligence Notebook — "Send a Note"
 * Secure, structured note-taking with industry context and report generation.
 *
 * GET    /projects/:id/intel-notes              — list notes
 * POST   /projects/:id/intel-notes              — create note (sanitized)
 * PATCH  /projects/:id/intel-notes/:nid         — update note
 * DELETE /projects/:id/intel-notes/:nid         — delete note
 * POST   /projects/:id/intel-notes/:nid/pin     — toggle pin
 * POST   /projects/:id/intel-notes/report       — generate report from selected notes
 * GET    /projects/:id/intel-notes/metrics      — platform metrics summary for dashboard
 */

import { Router } from "express";
import { db } from "@workspace/db";
import {
  intelNotesTable,
  vendorContactsTable,
  supplyTodosTable,
  photosTable,
  projectsTable,
  calendarEventsTable,
} from "@workspace/db";
import { eq, and, desc, count } from "drizzle-orm";
import { fetchWithTimeout } from "../lib/aiUtils.js";
import { resolveOpenAICompatEndpoint, adaptChatBodyForEndpoint, resolveLocalTimeoutMs } from "../lib/localAiConfig.js";
import { normalizeOpenAIChatBody } from "../lib/openaiCompat.js";

const router = Router();


// Sanitize note body — strip HTML tags and JS injection attempts
function sanitizeNoteBody(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]{0,500}>/g, "")
    .replace(/javascript:/gi, "")
    .replace(/on\w+\s*=/gi, "")
    .replace(/\x00/g, "")
    .trim()
    .slice(0, 20_000); // max note size
}

// ── GET /projects/:id/intel-notes ─────────────────────────────────────────

router.get("/projects/:id/intel-notes", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project ID" });

    const notes = await db.select().from(intelNotesTable)
      .where(eq(intelNotesTable.projectId, projectId))
      .orderBy(desc(intelNotesTable.pinned), desc(intelNotesTable.createdAt));

    res.json(notes);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /projects/:id/intel-notes/metrics ─────────────────────────────────

router.get("/projects/:id/intel-notes/metrics", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project ID" });

    const [
      noteCountRows,
      vendorCountRows,
      todoCountRows,
      photoCountRows,
      calCountRows,
    ] = await Promise.all([
      db.select({ c: count() }).from(intelNotesTable).where(eq(intelNotesTable.projectId, projectId)),
      db.select({ c: count() }).from(vendorContactsTable).where(eq(vendorContactsTable.projectId, projectId)),
      db.select({ c: count() }).from(supplyTodosTable).where(and(
        eq(supplyTodosTable.projectId, projectId),
        // open todos
      )),
      db.select({ c: count() }).from(photosTable).where(eq(photosTable.projectId, projectId)),
      db.select({ c: count() }).from(calendarEventsTable).where(eq(calendarEventsTable.projectId, projectId)),
    ]);

    // Vendor risk breakdown
    const vendorRisks = await db.select({ riskLevel: vendorContactsTable.riskLevel, c: count() })
      .from(vendorContactsTable)
      .where(eq(vendorContactsTable.projectId, projectId))
      .groupBy(vendorContactsTable.riskLevel);

    const riskMap = Object.fromEntries(vendorRisks.map(r => [r.riskLevel, Number(r.c)]));

    res.json({
      noteCount:       Number(noteCountRows[0]?.c ?? 0),
      vendorCount:     Number(vendorCountRows[0]?.c ?? 0),
      todoCount:       Number(todoCountRows[0]?.c ?? 0),
      photoCount:      Number(photoCountRows[0]?.c ?? 0),
      calendarEvents:  Number(calCountRows[0]?.c ?? 0),
      vendorRisk: {
        critical: riskMap["critical"] ?? 0,
        high:     riskMap["high"] ?? 0,
        medium:   riskMap["medium"] ?? 0,
        low:      riskMap["low"] ?? 0,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /projects/:id/intel-notes ────────────────────────────────────────

router.post("/projects/:id/intel-notes", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project ID" });

    const { title, body, noteType, industry, tags, linkedVendors, linkedDocs, isPrivate,
            rationale, confidence, predictedImpact, dataSource } = req.body;
    if (!title || !body) return res.status(400).json({ error: "title and body are required" });

    // Authorship is derived from the verified session — never trust a body-supplied
    // userEmail (would allow trivial authorship spoofing).
    const authorEmail = (req as any).verifiedEmail as string | undefined;

    const cleanTitle = title.replace(/<[^>]{0,200}>/g, "").trim().slice(0, 200);
    const cleanBody  = sanitizeNoteBody(body);

    if (!cleanBody) return res.status(400).json({ error: "Note body is empty after sanitization" });

    // Bound the optional reasoning fields (free-text). confidence is an enum.
    const allowedConfidence = ["high", "medium", "low"] as const;
    const cleanConfidence = allowedConfidence.includes(confidence) ? confidence : "medium";

    const [note] = await db.insert(intelNotesTable).values({
      projectId,
      userEmail:     authorEmail ?? null,
      title:         cleanTitle,
      body:          cleanBody,
      noteType:      noteType ?? "observation",
      industry:      industry ?? "nuclear-dd",
      tags:          Array.isArray(tags) ? tags.map(String) : [],
      linkedVendors: Array.isArray(linkedVendors) ? linkedVendors.map(Number) : [],
      linkedDocs:    Array.isArray(linkedDocs) ? linkedDocs.map(String) : [],
      isPrivate:     Boolean(isPrivate),
      rationale:       typeof rationale === "string"       ? rationale.trim().slice(0, 4000)       : null,
      confidence:      cleanConfidence,
      predictedImpact: typeof predictedImpact === "string" ? predictedImpact.trim().slice(0, 4000) : null,
      dataSource:      typeof dataSource === "string"      ? dataSource.trim().slice(0, 2000)      : null,
    }).returning();

    res.json(note);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── PATCH /projects/:id/intel-notes/:nid ─────────────────────────────────

router.patch("/projects/:id/intel-notes/:nid", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const nid       = Number(req.params.nid);
    const raw       = req.body;

    const updates: any = { updatedAt: new Date() };
    if (raw.title !== undefined)        updates.title        = raw.title.replace(/<[^>]{0,200}>/g, "").trim().slice(0, 200);
    if (raw.body !== undefined)         updates.body         = sanitizeNoteBody(raw.body);
    if (raw.noteType !== undefined)     updates.noteType     = raw.noteType;
    if (raw.industry !== undefined)     updates.industry     = raw.industry;
    if (raw.tags !== undefined)         updates.tags         = Array.isArray(raw.tags) ? raw.tags.map(String) : [];
    if (raw.linkedVendors !== undefined) updates.linkedVendors = Array.isArray(raw.linkedVendors) ? raw.linkedVendors.map(Number) : [];
    if (raw.linkedDocs !== undefined)   updates.linkedDocs   = Array.isArray(raw.linkedDocs) ? raw.linkedDocs.map(String) : [];
    if (raw.pinned !== undefined)       updates.pinned       = Boolean(raw.pinned);
    if (raw.isPrivate !== undefined)    updates.isPrivate    = Boolean(raw.isPrivate);
    if (raw.rationale !== undefined)       updates.rationale       = raw.rationale       == null ? null : String(raw.rationale).trim().slice(0, 4000);
    if (raw.predictedImpact !== undefined) updates.predictedImpact = raw.predictedImpact == null ? null : String(raw.predictedImpact).trim().slice(0, 4000);
    if (raw.dataSource !== undefined)      updates.dataSource      = raw.dataSource      == null ? null : String(raw.dataSource).trim().slice(0, 2000);
    if (raw.confidence !== undefined && ["high","medium","low"].includes(raw.confidence)) {
      updates.confidence = raw.confidence;
    }

    const [updated] = await db.update(intelNotesTable)
      .set(updates)
      .where(and(eq(intelNotesTable.id, nid), eq(intelNotesTable.projectId, projectId)))
      .returning();

    if (!updated) return res.status(404).json({ error: "Note not found" });
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /projects/:id/intel-notes/:nid/pin ──────────────────────────────

router.post("/projects/:id/intel-notes/:nid/pin", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const nid       = Number(req.params.nid);

    const [note] = await db.select({ pinned: intelNotesTable.pinned })
      .from(intelNotesTable)
      .where(and(eq(intelNotesTable.id, nid), eq(intelNotesTable.projectId, projectId)));

    if (!note) return res.status(404).json({ error: "Note not found" });

    const [updated] = await db.update(intelNotesTable)
      .set({ pinned: !note.pinned, updatedAt: new Date() })
      .where(eq(intelNotesTable.id, nid))
      .returning();

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /projects/:id/intel-notes/:nid ────────────────────────────────

router.delete("/projects/:id/intel-notes/:nid", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const nid       = Number(req.params.nid);

    await db.delete(intelNotesTable)
      .where(and(eq(intelNotesTable.id, nid), eq(intelNotesTable.projectId, projectId)));

    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /projects/:id/intel-notes/report ────────────────────────────────
// Generates a formatted intelligence report from selected notes + platform data

router.post("/projects/:id/intel-notes/report", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project ID" });

    const { noteIds, industry, outputFormat, focus } = req.body;

    // Load selected notes (or all if none specified)
    let notes;
    if (Array.isArray(noteIds) && noteIds.length > 0) {
      notes = await db.select().from(intelNotesTable)
        .where(and(eq(intelNotesTable.projectId, projectId)));
      notes = notes.filter(n => noteIds.includes(n.id));
    } else {
      notes = await db.select().from(intelNotesTable)
        .where(eq(intelNotesTable.projectId, projectId))
        .orderBy(desc(intelNotesTable.createdAt));
      notes = notes.slice(0, 20);
    }

    if (notes.length === 0) return res.json({ report: "No notes selected for report generation." });

    // Load project
    const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId));

    // Load vendor context
    const vendors = await db.select({ name: vendorContactsTable.name, riskLevel: vendorContactsTable.riskLevel, category: vendorContactsTable.category })
      .from(vendorContactsTable).where(eq(vendorContactsTable.projectId, projectId));

    const notesText = notes.map(n =>
      `[${n.noteType.toUpperCase()}] ${n.title}\n${n.body}\nTags: ${(n.tags as string[]).join(", ") || "none"}`
    ).join("\n\n---\n\n");

    const vendorSummary = vendors.length > 0
      ? `Vendors (${vendors.length}): ${vendors.map(v => `${v.name} (${v.riskLevel} risk)`).join(", ")}`
      : "No vendor data";

    const prompt = `You are a senior nuclear decommissioning project intelligence analyst.
Generate a professional intelligence report from the following project notes.

PROJECT: ${project?.name ?? "Unknown Project"}
CLIENT: ${project?.clientName ?? "Unknown"}
INDUSTRY CONTEXT: ${industry ?? "nuclear-dd"}
FOCUS AREA: ${focus ?? "general project intelligence"}
${outputFormat ? `OUTPUT FORMAT: ${outputFormat}` : ""}

VENDOR CONTEXT:
${vendorSummary}

PROJECT NOTES (${notes.length} notes):
${notesText}

Generate a structured intelligence report with:
1. EXECUTIVE SUMMARY (2-3 sentences)
2. KEY FINDINGS (bullet points, most important observations)
3. VENDOR & SUPPLY CHAIN STATUS (if relevant)
4. IDENTIFIED RISKS & GAPS (prioritized)
5. RECOMMENDED ACTIONS (specific, actionable, prioritized)
6. COMPLIANCE NOTES (regulatory considerations)

Format the report clearly with section headers. Be specific and professional. 
Do NOT include generic filler — every sentence should contain actionable intelligence.`;

    const endpoint = resolveOpenAICompatEndpoint();
    const aiRes = await fetchWithTimeout(
      `${endpoint.baseUrl}/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${endpoint.apiKey}`,
        },
        body: JSON.stringify(normalizeOpenAIChatBody(adaptChatBodyForEndpoint({
          model: endpoint.isLocal ? endpoint.model : "gpt-5.4-mini",
          temperature: 0.3,
          max_tokens: 2000,
          messages: [{ role: "user", content: prompt }],
        }, endpoint))),
      },
      endpoint.isLocal ? resolveLocalTimeoutMs(150_000) : 45_000,
    );

    if (!aiRes.ok) throw new Error(`AI error: ${aiRes.status}`);

    const aiJson = await aiRes.json() as { choices: Array<{ message: { content: string } }> };
    const report = aiJson.choices?.[0]?.message?.content ?? "Report generation failed.";

    res.json({ report, noteCount: notes.length, project: project?.name });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
