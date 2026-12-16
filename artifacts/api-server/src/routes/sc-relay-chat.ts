/**
 * SpiderClaw Relay Chat — Invention #7
 * Multi-user local AI channel. Any device on the LAN connects, sends messages,
 * gets AI replies — all broadcast via SSE to every connected client.
 */
import { Router, type Response } from "express";
import { pool } from "@workspace/db";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import { logInference } from "../lib/inferenceAudit.js";
import { spiderclawInferenceActor } from "../lib/spiderclawIdentity.js";
import { ensureSpiderclawSchema } from "../lib/spiderclawSchema.js";
import { authorizeSpiderclawInference } from "../lib/spiderclawInferencePolicy.js";
import { requireAuth } from "../middleware/security.js";

const router = Router();
router.use("/relay-chat", requireAuth);

async function ready() {
  await ensureSpiderclawSchema("relay-chat-v1", `
    CREATE TABLE IF NOT EXISTS sc_relay_messages (
      id SERIAL PRIMARY KEY,
      role TEXT NOT NULL,
      user_label TEXT,
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
}

// ── SSE broadcast registry ─────────────────────────────────────────────────────
const clients = new Set<Response>();

function broadcast(event: string, data: unknown) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of clients) {
    try { client.write(payload); } catch { clients.delete(client); }
  }
}

// GET /api/spiderclaw/relay-chat/stream — SSE
router.get("/relay-chat/stream", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  clients.add(res);

  const keepAlive = setInterval(() => {
    try { res.write(": ping\n\n"); } catch { clearInterval(keepAlive); clients.delete(res); }
  }, 25_000);

  req.on("close", () => { clearInterval(keepAlive); clients.delete(res); });
});

// GET /api/spiderclaw/relay-chat/messages
router.get("/relay-chat/messages", async (_req, res) => {
  try {
    await ready();
    const { rows } = await pool.query(
      `SELECT * FROM sc_relay_messages ORDER BY created_at DESC LIMIT 80`
    );
    res.json(rows.reverse());
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// POST /api/spiderclaw/relay-chat/send
router.post("/relay-chat/send", async (req, res) => {
  const actor = spiderclawInferenceActor(req);
  if (!actor) return void res.status(401).json({ error: "Verified API-session principal required" });
  try {
    await ready();
    const { content, user_label = "User" } = req.body as { content?: string; user_label?: string };
    if (!content?.trim()) return void res.status(400).json({ error: "content required" });

    const ep = resolveOpenAICompatEndpoint({ forceLocal: true });

    const { rows: [userMsg] } = await pool.query<{ id: number; created_at: string }>(
      `INSERT INTO sc_relay_messages (role, user_label, content) VALUES ('user',$1,$2) RETURNING id, created_at`,
      [user_label.slice(0, 40), content.trim()]
    );

    broadcast("message", {
      id: userMsg.id,
      role: "user",
      user_label,
      content: content.trim(),
      created_at: userMsg.created_at,
    });

    res.json({ ok: true, id: userMsg.id });

    const { rows: history } = await pool.query<{ role: string; content: string }>(
      `SELECT role, content FROM sc_relay_messages ORDER BY created_at DESC LIMIT 20`
    );
    const messages = (history as { role: string; content: string }[]).reverse().map((r: { role: string; content: string }) => ({ role: r.role as "user" | "assistant", content: r.content }));

    const modelStarted = Date.now();
    const modelRequest = {
      model: ep.model,
      messages: [
        { role: "system", content: "You are a helpful assistant in a local multi-user chat. Be concise and clear." },
        ...messages,
      ],
      max_tokens: 600,
    };
    let authorizationRequestId: string | undefined;
    let providerStarted = false, providerCompleted = false;
    try {
      authorizationRequestId = await authorizeSpiderclawInference({
        actor, route: "sc-relay-chat/send", requestBody: JSON.stringify(modelRequest),
        provider: ep.isLocal ? "local" : "configured-hosted",
      });
      providerStarted = true;
      const aiRes = await fetch(`${ep.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ep.apiKey}` },
        body: JSON.stringify(modelRequest),
        signal: AbortSignal.timeout(90_000),
      });

      if (!aiRes.ok) throw new Error("Configured chat model request failed");
      const aiData = await aiRes.json() as { choices?: { message?: { content?: string } }[]; usage?: { total_tokens?: number } };
      const aiContent = aiData.choices?.[0]?.message?.content;
      if (typeof aiContent !== "string" || !aiContent.trim()) throw new Error("Configured chat model returned no answer");
      providerCompleted = true;
      const inferenceAudit = await logInference({
        userLabel: actor, model: ep.model, route: "sc-relay-chat/send",
        prompt: JSON.stringify(modelRequest), response: aiContent, sourceKind: "model",
        durationMs: Date.now() - modelStarted, tokenCount: aiData.usage?.total_tokens ?? 0,
        authorizationRequestId,
      });
      if (inferenceAudit.status !== "RECORDED") {
        broadcast("inference-audit", { status: "AUDIT_RETENTION_UNAVAILABLE", inferenceAudit });
        return;
      }

      const { rows: [aiMsg] } = await pool.query<{ id: number; created_at: string }>(
        `INSERT INTO sc_relay_messages (role, user_label, content) VALUES ('assistant','Nucleus AI',$1) RETURNING id, created_at`,
        [aiContent]
      );

      broadcast("message", {
        id: aiMsg.id,
        role: "assistant",
        user_label: "Nucleus AI",
        content: aiContent,
        created_at: aiMsg.created_at,
        inferenceAudit,
      });
    } catch (e) {
      const inferenceAudit = providerStarted && !providerCompleted ? await logInference({
        userLabel: actor, model: ep.model, route: "sc-relay-chat/send",
        prompt: JSON.stringify(modelRequest), response: "MODEL_REQUEST_FAILED",
        sourceKind: "model", outcome: "failed", durationMs: Date.now() - modelStarted,
        authorizationRequestId,
      }) : null;
      broadcast("inference-audit", { status: providerCompleted ? "CHAT_RETENTION_UNAVAILABLE" :
        providerStarted ? "MODEL_REQUEST_FAILED" : "MODEL_NOT_CALLED", inferenceAudit });
      console.error("[relay-chat] AI error:", (e as Error).message);
    }
  } catch (e) {
    if (res.headersSent) {
      broadcast("inference-audit", { status: "CHAT_STORAGE_UNAVAILABLE" });
      return;
    }
    res.status(500).json({ error: (e as Error).message });
  }
});

// DELETE /api/spiderclaw/relay-chat/clear
router.delete("/relay-chat/clear", async (_req, res) => {
  try {
    await ready();
    await pool.query(`TRUNCATE sc_relay_messages`);
    broadcast("cleared", { ts: new Date().toISOString() });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

export default router;
