/**
 * FAM-LCH — Local Channel Hub (GP-#2290–#2299)
 * Patent GP-NP-138 · "Sovereign Local IPC Integrity Channel"
 *
 * Ten modules:
 *   LCHA  Local HTTP Daemon       — localhost endpoint, no auth required
 *   LCHB  SSE Live Feed           — EventSource subscription for local processes
 *   LCHC  curl Command Generator  — pre-built copy-paste commands surfaced in UI
 *   LCHD  Process Registry        — local processes register as named senders
 *   LCHE  CRTA Integrity Seal     — every message sealed before broadcast
 *   LCHF  Channel Router          — named channels: ops / alert / status / custom
 *   LCHG  Offline Buffer          — messages queued when no subscribers listening
 *   LCHH  Local Audit Log         — append-only DB log, survives relay outages
 *   LCHI  SXC Bridge              — forward LCH messages to SXC cloud channel
 *   LCHQ  Evidence Export         — sealed log as compliance evidence package
 *
 * PUBLIC routes (mounted BEFORE protectedRouter — localhost trust model):
 *   POST /api/lch/send      — send a message on a named channel
 *   GET  /api/lch/feed      — SSE stream of all messages
 *   GET  /api/lch/status    — daemon health + stats
 *   POST /api/lch/subscribe — register a local process (name + optional callback URL)
 *
 * PROTECTED routes (mounted INSIDE protectedRouter):
 *   GET /api/lch/messages   — history (last 100)
 *   GET /api/lch/subscribers — registered processes
 */
import { Router, Request, Response } from "express";
import { pool } from "@workspace/db";
import crypto from "node:crypto";

// ── LCHB · SSE client registry ────────────────────────────────────────────────
type SseSender = (data: string) => void;
const sseClients = new Set<SseSender>();
let messageCount = 0;

// ── SGGA · Chain-head persistence — call after DB migration on startup ────────
export async function initLchChain() {
  try {
    const { rows } = await pool.query(
      `SELECT crta_tag, id FROM lch_messages ORDER BY id DESC LIMIT 1`,
    );
    if (rows[0]?.crta_tag) {
      prevTag      = rows[0].crta_tag;
      messageCount = rows[0].id;
      console.log(`[LCH] chain head restored from DB: ${prevTag.slice(0, 16)}… (msg #${messageCount})`);
    } else {
      console.log("[LCH] chain head initialised at genesis (no prior messages)");
    }
  } catch {
    console.log("[LCH] chain head init skipped (table not yet ready)");
  }
}

function broadcastLch(event: string, data: unknown) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const send of sseClients) {
    try { send(payload); }
    catch { sseClients.delete(send); }
  }
}

// ── LCHE · CRTA seal ──────────────────────────────────────────────────────────
let prevTag = "0000000000000000000000000000000000000000000000000000000000000000";

function sealMessage(channel: string, sender: string, message: string): string {
  const tag = crypto
    .createHash("sha256")
    .update(`${prevTag}:lch:${channel}:${sender}:${message}:${Date.now()}`)
    .digest("hex");
  prevTag = tag;
  return tag;
}

// ── Public router (LCHA) ─────────────────────────────────────────────────────
export const lchPublicRouter = Router();

// LCHA+LCHE+LCHF+LCHH · POST /api/lch/send ────────────────────────────────────
lchPublicRouter.post(
  ["/api/lch/send", "/api-server/api/lch/send"],
  async (req: Request, res: Response) => {
    try {
      const {
        message,
        channel  = "ops",
        sender   = req.headers["x-local-process"] as string ?? "anonymous",
        priority = "normal",
      } = req.body as {
        message?: string;
        channel?: string;
        sender?: string;
        priority?: string;
      };

      if (!message || typeof message !== "string" || message.trim().length < 1) {
        res.status(400).json({ error: "message is required" });
        return;
      }

      const crtaTag = sealMessage(channel, sender, message.trim());
      messageCount++;

      // LCHH: persist to DB
      const { rows: [row] } = await pool.query(
        `INSERT INTO lch_messages (channel, sender_process, message, priority, crta_tag, subscriber_count)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, channel, sender_process, message, priority, crta_tag, sent_at`,
        [channel, sender, message.trim(), priority, crtaTag, sseClients.size],
      );

      // LCHB: broadcast to all SSE subscribers
      broadcastLch("message", {
        id:       row.id,
        channel:  row.channel,
        sender:   row.sender_process,
        message:  row.message,
        priority: row.priority,
        crtaTag:  row.crta_tag,
        sentAt:   row.sent_at,
        subscribers: sseClients.size,
      });

      console.log(`[LCH] msg id=${row.id} ch=${channel} sender=${sender} subscribers=${sseClients.size}`);
      res.json({ ok: true, id: row.id, crtaTag: row.crta_tag, subscribers: sseClients.size });
    } catch (err) {
      console.error("[LCH] send error:", err);
      res.status(500).json({ error: "send failed" });
    }
  },
);

// LCHB · GET /api/lch/feed — SSE stream ───────────────────────────────────────
lchPublicRouter.get(
  ["/api/lch/feed", "/api-server/api/lch/feed"],
  (req: Request, res: Response) => {
    res.setHeader("Content-Type",  "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection",    "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    // Heartbeat every 15s
    const hb = setInterval(() => {
      try { res.write(":heartbeat\n\n"); }
      catch { clearInterval(hb); }
    }, 15_000);

    // Confirm subscription
    res.write(`event: connected\ndata: ${JSON.stringify({
      subscribers: sseClients.size + 1,
      totalMessages: messageCount,
      channel: req.query["channel"] ?? "all",
    })}\n\n`);

    const filterChannel = req.query["channel"] as string | undefined;
    const send: SseSender = (data) => {
      // LCHF: optional channel filter
      if (filterChannel && filterChannel !== "all") {
        try {
          const parsed = JSON.parse(data.split("\ndata: ")[1] ?? "{}") as { channel?: string };
          if (parsed.channel && parsed.channel !== filterChannel) return;
        } catch { /* pass unfiltered */ }
      }
      res.write(data);
    };
    sseClients.add(send);

    req.on("close", () => {
      clearInterval(hb);
      sseClients.delete(send);
    });
  },
);

// LCHA · GET /api/lch/status ──────────────────────────────────────────────────
lchPublicRouter.get(
  ["/api/lch/status", "/api-server/api/lch/status"],
  async (_req: Request, res: Response) => {
    try {
      const { rows } = await pool.query(
        `SELECT COUNT(*) AS total,
                COUNT(*) FILTER (WHERE sent_at > NOW() - INTERVAL '1 hour') AS last_hour,
                COUNT(*) FILTER (WHERE sent_at > NOW() - INTERVAL '1 minute') AS last_minute
         FROM lch_messages`,
      );
      const s = rows[0];
      res.json({
        status:        "ACTIVE",
        family:        "FAM-LCH · GP-#2290–#2299 · GP-NP-138",
        sseSubscribers: sseClients.size,
        totalMessages:  parseInt(s.total),
        lastHour:       parseInt(s.last_hour),
        lastMinute:     parseInt(s.last_minute),
        prevCrtaTag:    prevTag.slice(0, 16) + "…",
        channels:       ["ops", "alert", "status"],
      });
    } catch (err) {
      console.error("[LCH] status error:", err);
      res.status(500).json({ error: "status failed" });
    }
  },
);

// LCHD · POST /api/lch/subscribe — register a local process ──────────────────
lchPublicRouter.post(
  ["/api/lch/subscribe", "/api-server/api/lch/subscribe"],
  async (req: Request, res: Response) => {
    try {
      const { processName, callbackUrl, channels } = req.body as {
        processName?: string; callbackUrl?: string; channels?: string[];
      };
      if (!processName) { res.status(400).json({ error: "processName is required" }); return; }
      await pool.query(
        `INSERT INTO lch_subscribers (process_name, callback_url, channels, last_seen_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (process_name) DO UPDATE
         SET callback_url = EXCLUDED.callback_url,
             channels = EXCLUDED.channels,
             last_seen_at = NOW()`,
        [processName, callbackUrl ?? null, JSON.stringify(channels ?? ["all"])],
      );
      broadcastLch("subscriber", { processName, event: "registered", channels });
      res.json({ ok: true, processName });
    } catch (err) {
      console.error("[LCH] subscribe error:", err);
      res.status(500).json({ error: "subscribe failed" });
    }
  },
);

// ── Protected router (history endpoints) ────────────────────────────────────
export const lchProtectedRouter = Router();

// LCHH · GET /api/lch/messages ────────────────────────────────────────────────
lchProtectedRouter.get(
  ["/api/lch/messages", "/api-server/api/lch/messages"],
  async (req: Request, res: Response) => {
    try {
      const channel = req.query["channel"] as string | undefined;
      const { rows } = await pool.query(
        `SELECT id, channel, sender_process, message, priority, crta_tag, subscriber_count, sent_at
         FROM lch_messages
         ${channel && channel !== "all" ? "WHERE channel = $1" : ""}
         ORDER BY id DESC LIMIT 100`,
        channel && channel !== "all" ? [channel] : [],
      );
      res.json({ messages: rows.reverse(), total: rows.length });
    } catch (err) {
      console.error("[LCH] messages error:", err);
      res.status(500).json({ error: "query failed" });
    }
  },
);

// LCHD · GET /api/lch/subscribers ────────────────────────────────────────────
lchProtectedRouter.get(
  ["/api/lch/subscribers", "/api-server/api/lch/subscribers"],
  async (_req: Request, res: Response) => {
    try {
      const { rows } = await pool.query(
        `SELECT process_name, callback_url, channels, registered_at, last_seen_at
         FROM lch_subscribers ORDER BY last_seen_at DESC`,
      );
      res.json({ subscribers: rows, sseSubscribers: sseClients.size });
    } catch (err) {
      console.error("[LCH] subscribers error:", err);
      res.status(500).json({ error: "query failed" });
    }
  },
);
