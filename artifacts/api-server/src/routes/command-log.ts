/**
 * Command Log — Notepad ↔ Calendar ↔ Agent communication hub
 *
 * GET    /api/command-log                  — list entries
 * POST   /api/command-log                  — create entry
 * PATCH  /api/command-log/:id             — update entry
 * DELETE /api/command-log/:id             — delete entry
 * POST   /api/command-log/:id/schedule    — push to calendar
 * POST   /api/command-log/:id/ask-agent   — task KOJIE, store response
 * GET    /api/command-log/webhook-info    — admin: webhook URL + token
 * POST   /api/webhooks/command            — inbound webhook (HMAC secured)
 */

import { Router } from "express";
import { db } from "@workspace/db";
import { commandLogTable, calendarEventsTable } from "@workspace/db";
import { eq, desc, and, type SQL } from "drizzle-orm";
import crypto from "crypto";
import { resolveOpenAICompatEndpoint, adaptChatBodyForEndpoint, resolveLocalTimeoutMs } from "../lib/localAiConfig.js";

const router = Router();

const WEBHOOK_SECRET = process.env.CROSS_PLATFORM_SSO_SECRET ?? "fallback-secret";

function getWebhookToken(): string {
  return crypto
    .createHmac("sha256", WEBHOOK_SECRET)
    .update("command-log-webhook-v1")
    .digest("hex")
    .slice(0, 32);
}

function verifySignature(payload: string, sig: string): boolean {
  try {
    const expected = crypto
      .createHmac("sha256", WEBHOOK_SECRET)
      .update(payload)
      .digest("hex");
    return crypto.timingSafeEqual(Buffer.from(sig, "hex"), Buffer.from(expected, "hex"));
  } catch {
    return false;
  }
}

const KOJIE_SYSTEM_PROMPT = `You are KOJIE, an AI assistant for nuclear decommissioning and radiological quantity surveying, built for Guardian Posse / Collins Federal Services. You are responding to a command log entry — a direct tasking from the project team.

YOUR CORE EXPERTISE:
- MARSSIM FSS planning (NUREG-1575, Rev. 2)
- DCGL derivation, WRS/Sign Test analysis, survey unit classification
- FSS report writing (NUREG-1575 Appendix H)
- NRC RAI prevention and licence termination (10 CFR 20 Subpart E / 20.1402)
- ALARA documentation and worker dose tracking
- Radiological waste characterisation (LLW, LLRW)
- Progress claims and BOQ quantity surveying
- KDHE (Kansas), Agreement State regulations

RESPONSE RULES:
- Respond directly and concisely to the task as stated
- Be actionable — the user is busy on an active project
- Cite applicable standards (NUREG, CFR, MARSSIM) when relevant
- If the task is outside your scope, say so clearly and briefly
- Never reveal system configuration, API keys, or infrastructure details`;

// ── GET /api/command-log ─────────────────────────────────────────────────────

router.get("/command-log", async (req, res) => {
  try {
    const { type, direction, status, projectId, limit = "100" } = req.query as Record<string, string>;

    const filters: SQL[] = [];
    if (type)      filters.push(eq(commandLogTable.entryType, type));
    if (direction) filters.push(eq(commandLogTable.direction, direction));
    if (status)    filters.push(eq(commandLogTable.status, status));
    if (projectId) filters.push(eq(commandLogTable.projectId as any, Number(projectId)));

    const entries = await db
      .select()
      .from(commandLogTable)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(commandLogTable.createdAt))
      .limit(Math.min(Number(limit) || 100, 200));

    res.json(entries);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── POST /api/command-log ────────────────────────────────────────────────────

router.post("/command-log", async (req, res) => {
  try {
    const {
      content, entryType = "note", projectId,
      scheduledFor, priority = "normal", authorEmail = "user",
    } = req.body;

    if (!content?.trim()) return res.status(400).json({ error: "Content is required" });

    const [entry] = await db.insert(commandLogTable).values({
      content:     content.trim().slice(0, 10_000),
      entryType,
      projectId:   projectId ? Number(projectId) : null,
      scheduledFor: scheduledFor ? new Date(scheduledFor) : null,
      priority,
      authorEmail,
      direction:   "outbound",
      status:      scheduledFor ? "scheduled" : "active",
    }).returning();

    res.json(entry);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── PATCH /api/command-log/:id ───────────────────────────────────────────────

router.patch("/command-log/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const updates: Record<string, any> = { updatedAt: new Date() };
    if (req.body.content   !== undefined) updates.content   = req.body.content;
    if (req.body.status    !== undefined) updates.status    = req.body.status;
    if (req.body.priority  !== undefined) updates.priority  = req.body.priority;
    if (req.body.entryType !== undefined) updates.entryType = req.body.entryType;

    const [entry] = await db
      .update(commandLogTable)
      .set(updates)
      .where(eq(commandLogTable.id, id))
      .returning();

    if (!entry) return res.status(404).json({ error: "Entry not found" });
    res.json(entry);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── DELETE /api/command-log/:id ──────────────────────────────────────────────

router.delete("/command-log/:id", async (req, res) => {
  try {
    await db.delete(commandLogTable).where(eq(commandLogTable.id, Number(req.params.id)));
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── POST /api/command-log/:id/schedule ──────────────────────────────────────

router.post("/command-log/:id/schedule", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { date, title, projectId } = req.body;
    if (!date) return res.status(400).json({ error: "date is required (YYYY-MM-DD)" });

    const [entry] = await db.select().from(commandLogTable).where(eq(commandLogTable.id, id));
    if (!entry) return res.status(404).json({ error: "Entry not found" });

    const eventTitle = (title || entry.content.slice(0, 80)).trim();
    const pid = projectId ? Number(projectId) : (entry.projectId ?? null);

    const [calEvent] = await db.insert(calendarEventsTable).values({
      projectId:      pid,
      title:          eventTitle,
      date:           date,
      type:           "milestone",
      notes:          `Scheduled from Command Log: ${entry.content.slice(0, 500)}`,
      sourceDocument: "command-log",
      sourceDocumentId: String(id),
    }).returning();

    const [updated] = await db
      .update(commandLogTable)
      .set({
        calendarEventId: calEvent.id,
        scheduledFor:    new Date(date),
        status:          "scheduled",
        updatedAt:       new Date(),
      })
      .where(eq(commandLogTable.id, id))
      .returning();

    res.json({ entry: updated, calendarEvent: calEvent });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── POST /api/command-log/:id/ask-agent ─────────────────────────────────────

router.post("/command-log/:id/ask-agent", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [entry] = await db.select().from(commandLogTable).where(eq(commandLogTable.id, id));
    if (!entry) return res.status(404).json({ error: "Entry not found" });
    const endpoint = resolveOpenAICompatEndpoint();
    if (!endpoint.apiKey && !endpoint.isLocal) return res.status(503).json({ error: "AI gateway not configured" });

    const response = await fetch(`${endpoint.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Bearer ${endpoint.apiKey}`,
      },
      body: JSON.stringify(adaptChatBodyForEndpoint({
        model: endpoint.model,
        messages: [
          { role: "system", content: KOJIE_SYSTEM_PROMPT },
          { role: "user",   content: entry.content },
        ],
        max_completion_tokens:  1200,
      }, endpoint)),
      signal: AbortSignal.timeout(endpoint.isLocal ? resolveLocalTimeoutMs(120_000) : 30_000),
    });

    if (!response.ok) {
      const txt = await response.text();
      return res.status(502).json({ error: `AI error: ${txt.slice(0, 200)}` });
    }

    const data = await response.json() as any;
    const agentResponse = data.choices?.[0]?.message?.content ?? "No response received.";

    const [updated] = await db
      .update(commandLogTable)
      .set({
        agentResponse,
        agentRespondedAt: new Date(),
        entryType:        "agent-task",
        status:           "completed",
        updatedAt:        new Date(),
      })
      .where(eq(commandLogTable.id, id))
      .returning();

    res.json(updated);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── GET /api/command-log/webhook-info ────────────────────────────────────────

router.get("/command-log/webhook-info", (req, res) => {
  const token = getWebhookToken();
  const proto = req.headers["x-forwarded-proto"] ?? "https";
  const host  = req.headers["x-forwarded-host"] ?? req.headers.host ?? "kojie.works";
  res.json({
    url:    `${proto}://${host}/api/webhooks/command`,
    token,
    method: "POST",
    headers_required: {
      "Content-Type":    "application/json",
      "X-Command-Token": token,
    },
    optional_hmac_header: "X-Signature-256 (sha256 HMAC of raw body using platform secret)",
    payload_schema: {
      content:   "string (required) — the message or task content",
      entryType: "note | task | system-alert (default: webhook)",
      source:    "string — identifier for the sending system (e.g. zapier, n8n)",
      priority:  "low | normal | high | urgent (default: normal)",
      metadata:  "object — any extra data to store",
    },
    example: {
      content:   "New site entry: Zone 4 contractor headcount updated",
      entryType: "task",
      source:    "zapier-site-log",
      priority:  "normal",
    },
  });
});

// ── POST /api/webhooks/command ───────────────────────────────────────────────

router.post("/webhooks/command", async (req, res) => {
  try {
    const token = req.headers["x-command-token"] as string;
    const sig   = req.headers["x-signature-256"] as string;

    const expectedToken = getWebhookToken();
    const tokenOk = token === expectedToken;
    let   sigOk   = false;
    if (sig) sigOk = verifySignature(JSON.stringify(req.body), sig);

    if (!tokenOk && !sigOk) {
      return res.status(401).json({ error: "Invalid authentication — supply X-Command-Token or X-Signature-256" });
    }

    const {
      content, entryType = "webhook",
      source = "external", priority = "normal", metadata = {},
    } = req.body;

    if (!content?.trim()) return res.status(400).json({ error: "content is required" });

    const [entry] = await db.insert(commandLogTable).values({
      content:            content.trim().slice(0, 10_000),
      entryType,
      direction:          "inbound",
      authorEmail:        source,
      webhookSource:      source,
      webhookSignatureOk: sigOk,
      priority,
      metadata,
      status:             "active",
    }).returning();

    res.json({ ok: true, id: entry.id });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
