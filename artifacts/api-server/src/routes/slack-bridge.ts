/**
 * GP Slack Agent Bridge — SABR-CR · AOSS-CR
 *
 * GP-#1754 SABR-CR — Slack Agent Bridge Receipt
 *   Routes GP agent events to purpose-built Slack channels with per-message
 *   CRTA-style receipts. Each message is HMAC-bound to its channel + timestamp
 *   so auditors can confirm delivery without reading channel content.
 *
 * GP-#1755 AOSS-CR — Agent Offline Sync Summary Receipt
 *   When a Pi or field agent restores connectivity, it calls /slack/sync-offline
 *   which reads all offline_ops_tasks since last sync, formats a structured Slack
 *   summary (per task type), posts to #gp-agents, mirrors critical findings to
 *   their domain channels, and seals an AOSS-CR receipt for audit.
 *
 * Channel taxonomy (standard GP channel names):
 *   gp-agents      — general agent activity + offline sync logs
 *   gp-compliance  — SpiderClaw drift alerts + CMMC findings
 *   gp-pentest     — PTFN-CR findings + pentest job updates
 *   gp-patches     — WLPM-CR patch deployments + fleet receipts
 *   gp-governance  — governance chain events + Zapier trigger receipts
 *   gp-crm         — CRM deal/contact pipeline updates
 *
 * Graceful degradation:
 *   - No webhook configured → message is stored in slack_message_log with
 *     status='undelivered' so it can be replayed once a webhook is added.
 *   - Offline → same queue behavior as the Zapier triggers in sc-offline-ops.ts.
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { pool } from "@workspace/db";
import crypto from "node:crypto";
import { fetchWithTimeout } from "../lib/aiUtils.js";
import { sealProjectEnclave } from "./pqe-enclave.js";
import { requireAdmin } from "../middleware/security.js";
import { getAuth } from "@clerk/express";

// ── Auth helpers ──────────────────────────────────────────────────────────────
// Accepts any of:
//   1. x-admin-key header matching ADMIN_KEY  — Pi machine-to-machine credential
//   2. Clerk session (cookie or Authorization: Bearer <clerk-token>)  — browser CRM users
// Rejects with 401 if none of the above is present.
function requireAuthOrAdminKey(req: Request, res: Response, next: NextFunction): void {
  const adminKey = (req.headers["x-admin-key"] ?? "") as string;
  if (adminKey && adminKey === process.env.ADMIN_KEY) { next(); return; }
  // Fall back to Clerk session validation (set by clerkMiddleware upstream)
  const auth = getAuth(req) as { userId?: string; sessionClaims?: Record<string, unknown> } | null;
  const userId = auth?.userId ?? (auth?.sessionClaims?.["userId"] as string | undefined);
  if (userId) { next(); return; }
  res.status(401).json({ error: "Authentication required (Clerk session or x-admin-key)." });
}

// Admin-level gate: Clerk session + admin email list OR machine ADMIN_KEY.
function requireAdminOrAdminKey(req: Request, res: Response, next: NextFunction): void {
  const adminKey = (req.headers["x-admin-key"] ?? "") as string;
  if (adminKey && adminKey === process.env.ADMIN_KEY) { next(); return; }
  requireAuthOrAdminKey(req, res, () => requireAdmin(req, res, next));
}

// ── Auth helpers ──────────────────────────────────────────────────────────────
// Operational Slack routes (send/sync/agent-event) accept EITHER a valid Clerk
// session OR the ADMIN_KEY machine credential so Pi field nodes can call them
// without a user session.
function requireAuthOrAdminKey(req: Request, res: Response, next: NextFunction): void {
  const adminKey = (req.headers["x-admin-key"] ?? "") as string;
  if (adminKey && adminKey === process.env.ADMIN_KEY) { next(); return; }
  // Fall back to Clerk session validation (set by clerkMiddleware upstream)
  const auth = getAuth(req) as { userId?: string; sessionClaims?: Record<string, unknown> } | null;
  const userId = auth?.userId ?? (auth?.sessionClaims?.["userId"] as string | undefined);
  if (userId) { next(); return; }
  res.status(401).json({ error: "Authentication required (Clerk session or x-admin-key)." });
}
const router = Router();

function nanoid()  { return crypto.randomBytes(8).toString("hex"); }
function nowIso()  { return new Date().toISOString(); }
function sabrHash(channel: string, text: string, ts: string): string {
  return crypto.createHmac("sha256", `sabr:${channel}`)
    .update(`${text}|${ts}`)
    .digest("hex")
    .slice(0, 16);
}

// ── Table bootstrap ────────────────────────────────────────────────────────────
async function ensureTables() {
  await pool.query(`
    -- Channel registry: one row per GP Slack channel
    CREATE TABLE IF NOT EXISTS slack_channel_configs (
      id           TEXT PRIMARY KEY,
      channel_name TEXT NOT NULL UNIQUE,   -- e.g. "gp-agents"
      webhook_url  TEXT,                   -- Slack incoming webhook URL (nullable = unconfigured)
      description  TEXT,
      active       BOOLEAN NOT NULL DEFAULT TRUE,
      last_posted  TIMESTAMPTZ,
      post_count   INT NOT NULL DEFAULT 0,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- Message log: every GP→Slack message, delivered or queued
    CREATE TABLE IF NOT EXISTS slack_message_log (
      id           TEXT PRIMARY KEY,
      channel_name TEXT NOT NULL,
      message_type TEXT NOT NULL DEFAULT 'agent_event',   -- agent_event | offline_sync | zapier | crm | pentest | patch
      text         TEXT NOT NULL,
      blocks       JSONB,                                 -- Slack Block Kit payload (optional)
      status       TEXT NOT NULL DEFAULT 'delivered',     -- delivered | undelivered | queued_offline
      sabr_receipt TEXT,                                  -- SABR-CR hash
      aoss_receipt TEXT,                                  -- AOSS-CR hash (only on offline syncs)
      source       TEXT NOT NULL DEFAULT 'gp-crm',
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- Offline sync log: tracks last_synced_at per agent node
    CREATE TABLE IF NOT EXISTS slack_sync_log (
      id             TEXT PRIMARY KEY,
      agent_node     TEXT NOT NULL DEFAULT 'default',
      tasks_included INT NOT NULL DEFAULT 0,
      channels_sent  TEXT[] NOT NULL DEFAULT '{}',
      aoss_receipt   TEXT NOT NULL,
      synced_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await seedChannels();
}

// ── Seed standard GP channels ─────────────────────────────────────────────────
async function seedChannels() {
  const defaults = [
    { name: "gp-agents",     desc: "General agent activity + offline sync logs" },
    { name: "gp-compliance", desc: "SpiderClaw drift alerts + CMMC findings" },
    { name: "gp-pentest",    desc: "PTFN-CR findings + pentest job updates" },
    { name: "gp-patches",    desc: "WLPM-CR patch deployments + fleet receipts" },
    { name: "gp-governance", desc: "Governance chain events + Zapier trigger receipts" },
    { name: "gp-crm",        desc: "CRM deal/contact pipeline updates" },
  ];
  for (const ch of defaults) {
    await pool.query(
      `INSERT INTO slack_channel_configs (id, channel_name, description)
       VALUES ($1, $2, $3) ON CONFLICT (channel_name) DO NOTHING`,
      [nanoid(), ch.name, ch.desc]
    );
  }
}

// ── Core: post one Slack message ──────────────────────────────────────────────
interface SlackPostResult {
  ok: boolean;
  status?: number;
  queued?: boolean;
  undelivered?: boolean;
  sabr_receipt: string;
  logId: string;
}

async function postToSlack(
  channelName: string,
  text: string,
  blocks?: object[],
  messageType = "agent_event",
  source = "gp-crm",
  aossReceipt?: string,
): Promise<SlackPostResult> {
  await ensureTables();
  const ts = nowIso();
  const receipt = sabrHash(channelName, text, ts);
  const logId = nanoid();

  // Look up channel webhook
  const { rows } = await pool.query(
    `SELECT webhook_url FROM slack_channel_configs WHERE channel_name=$1 AND active=TRUE`,
    [channelName]
  );
  const webhookUrl = (rows[0] as { webhook_url: string | null } | undefined)?.webhook_url;

  let deliveryStatus = "undelivered";
  let ok = false;

  if (webhookUrl) {
    // Attempt delivery
    const body = blocks
      ? JSON.stringify({ text, blocks })
      : JSON.stringify({ text });

    const r = await fetchWithTimeout(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    }, 6000).catch(() => null);

    ok = r?.ok ?? false;
    deliveryStatus = ok ? "delivered" : "undelivered";
  }

  // Log regardless of delivery
  await pool.query(
    `INSERT INTO slack_message_log
       (id, channel_name, message_type, text, blocks, status, sabr_receipt, aoss_receipt, source)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [logId, channelName, messageType,
     text, blocks ? JSON.stringify(blocks) : null,
     deliveryStatus, receipt, aossReceipt ?? null, source]
  );

  // Update channel stats
  if (ok) {
    await pool.query(
      `UPDATE slack_channel_configs SET last_posted=NOW(), post_count=post_count+1
       WHERE channel_name=$1`, [channelName]
    );
  }

  return { ok, sabr_receipt: receipt, logId, undelivered: !ok };
}

// ── GET /slack/channels ────────────────────────────────────────────────────────
router.get("/slack/channels", async (_req: Request, res: Response) => {
  try {
    await ensureTables();
      const { rows } = await pool.query(
        `SELECT webhook_url FROM slack_channel_configs WHERE channel_name=$1`, [channelName]
      );
    res.json({ channels: rows });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── POST /slack/channels ───────────────────────────────────────────────────────
// Register or update a webhook URL for a named channel.
router.post("/slack/channels", requireAdminOrAdminKey, async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const { channel_name, webhook_url, description } = req.body as {
      channel_name?: string; webhook_url?: string; description?: string;
    };
    if (!channel_name || !webhook_url)
      return res.status(400).json({ error: "channel_name and webhook_url required." });
    if (!webhook_url.startsWith("https://hooks.slack.com/"))
      return res.status(400).json({ error: "webhook_url must be a valid Slack incoming webhook (https://hooks.slack.com/…)." });

    await pool.query(
      `INSERT INTO slack_channel_configs (id, channel_name, webhook_url, description)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (channel_name)
       DO UPDATE SET webhook_url=$3, description=COALESCE($4, slack_channel_configs.description),
                     active=TRUE`,
      [nanoid(), channel_name, webhook_url, description ?? null]
    );
    res.json({ ok: true, channel_name });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── DELETE /slack/channels/:name ──────────────────────────────────────────────
router.delete("/slack/channels/:name", requireAdminOrAdminKey, async (req: Request, res: Response) => {
  try {
    await ensureTables();
    await pool.query(
      `UPDATE slack_channel_configs SET webhook_url=NULL, active=FALSE
       WHERE channel_name=$1`, [req.params.name]
    );
    res.json({ ok: true, channel_name: req.params.name });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── POST /slack/send ──────────────────────────────────────────────────────────
// Post an ad-hoc message to a named GP channel.
router.post("/slack/send", requireAuthOrAdminKey, async (req: Request, res: Response) => {
  try {
    const { channel, text, blocks, message_type, source } = req.body as {
      channel?: string; text?: string; blocks?: object[];
      message_type?: string; source?: string;
    };
    if (!channel || !text)
      return res.status(400).json({ error: "channel and text required." });

    const result = await postToSlack(channelName, text, undefined, "agent_event", "test");
    res.json(result);
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── GET /slack/feed ───────────────────────────────────────────────────────────
// Public read — operational message log for CRM Slack panel.
// CRM public-read policy applies (same as /crm/activities); no secrets exposed.
router.get("/slack/feed", async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const limit  = Math.min(parseInt((req.query.limit as string) ?? "50"), 200);
    const channel = channelMap[event_type] ?? "gp-agents";
      const { rows } = await pool.query(
        `SELECT webhook_url FROM slack_channel_configs WHERE channel_name=$1`, [channelName]
      );
    res.json({ messages: rows });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── POST /slack/sync-offline ──────────────────────────────────────────────────
// AOSS-CR — Agent Offline Sync Summary
// Reads all offline_ops_tasks since last sync, formats a structured Slack
// summary, posts to gp-agents (+ mirrors critical to domain channels).
router.post("/slack/sync-offline", requireAuthOrAdminKey, async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const agentNode = (req.body as { agentNode?: string }).agentNode ?? "default";

    // When was the last sync for this agent node?
    const { rows: lastRows } = await pool.query(
      `SELECT synced_at FROM slack_sync_log
       WHERE agent_node=$1 ORDER BY synced_at DESC LIMIT 1`,
      [agentNode]
    );
    const lastSyncedAt: string = (lastRows[0] as { synced_at: string } | undefined)?.synced_at
      ?? new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString(); // default: 7 days

    // TaskRow used by both the in-window tasks and the pending-seal query below.
    interface TaskRow {
      id: string; title: string; task_type: string; status: string;
      priority: string; source: string; result: unknown; created_at: string; executed_at: string | null;
    }

    // Always query for pending pqe_auto_seal tasks by status (independent of date window)
    // so seals queued before the last sync window are never silently dropped.
    const { rows: allPendingSealTasks } = await pool.query<TaskRow>(
      `SELECT id, title, task_type, status, priority, source, result, created_at, executed_at
         FROM offline_ops_tasks
        WHERE task_type='pqe_auto_seal' AND status IN ('queued','pending_approval','failed')
        ORDER BY created_at ASC`
    );

    // Pull tasks completed or queued since last sync
    const { rows: tasks } = await pool.query(
      `SELECT id, title, task_type, status, priority, source, result, created_at, executed_at
       FROM offline_ops_tasks
       WHERE created_at > $1
       ORDER BY created_at ASC`,
      [lastSyncedAt]
    );

    if (tasks.length === 0 && allPendingSealTasks.length === 0) {
      return res.json({
        ok: true,
        tasksIncluded: 0,
        message: "No new activity since last sync.",
        agentNode,
        lastSyncedAt,
      });
    }

    // Group by task_type
    const byType: Record<string, TaskRow[]> = {};
    for (const t of tasks as TaskRow[]) {
      const key = t.task_type ?? "other";
      if (!byType[key]) byType[key] = [];
      byType[key].push(t);
    }

    const typeEmoji: Record<string, string> = {
      ai_local: "🤖", zapier: "⚡", mcp: "🔗", network_scan: "🔍",
      notification: "📣", approval_gate: "🔒", network_change: "🌐",
      other: "📋",
    };
    const statusEmoji: Record<string, string> = {
      completed: "✅", queued: "⏳", pending_approval: "⏸️",
      queued_online_only: "📡", rejected: "❌", executing: "⚙️",
    };

    const syncTs  = nowIso();
    const taskCount = tasks.length;
    const aossReceipt = crypto.createHmac("sha256", "aoss")
      .update(`${agentNode}|${lastSyncedAt}|${syncTs}|${taskCount}`)
      .digest("hex")
      .slice(0, 20);

    // Build summary text
    const header = `🛰️ *GP Agent Offline Sync* — \`${agentNode}\``;
    const timeRange = `📅 Coverage: ${new Date(lastSyncedAt).toLocaleString()} → ${new Date(syncTs).toLocaleString()}`;
    const receiptLine = `🔐 AOSS-CR Receipt: \`${aossReceipt}\` · GP-#1755`;

    const typeLines: string[] = [];
    for (const [type, typeTasks] of Object.entries(byType)) {
      const emoji = typeEmoji[type] ?? "📋";
      const completed = typeTasks.filter(t => t.status === "completed").length;
      const pending   = typeTasks.filter(t => ["queued","pending_approval","queued_online_only"].includes(t.status)).length;
      typeLines.push(`${emoji} *${type}*: ${typeTasks.length} tasks (${completed} done, ${pending} queued)`);
      // List up to 5 tasks per type
      for (const t of typeTasks.slice(0, 5)) {
        const se = statusEmoji[t.status] ?? "❓";
        typeLines.push(`  ${se} ${t.title} _(${t.status})_`);
      }
      if (typeTasks.length > 5) typeLines.push(`  … +${typeTasks.length - 5} more`);
    }

    const fullText = [header, timeRange, "", ...typeLines, "", receiptLine].join("\n");

    // Post to gp-agents
    const channelsSent: string[] = [];
    const mainResult = await postToSlack(
      "gp-agents", fullText, undefined, "offline_sync", agentNode, aossReceipt
    );
    if (mainResult.ok) channelsSent.push("gp-agents");

    // Mirror critical network findings to gp-compliance
    const networkTasks = (byType["network_scan"] ?? []).filter(t => t.status === "completed");
    if (networkTasks.length > 0) {
      const complianceText = `🔍 *Network Scan Sync* from \`${agentNode}\`\n${networkTasks.length} scans completed offline.\nAOSS-CR: \`${aossReceipt}\``;
      const cr = await postToSlack("gp-compliance", complianceText, undefined, "offline_sync", agentNode, aossReceipt);
      if (cr.ok) channelsSent.push("gp-compliance");
    }

    // Mirror zapier events to gp-governance
    const zapierTasks = (byType["zapier"] ?? []);
    if (zapierTasks.length > 0) {
      const govText = `⚡ *Queued Zapier Triggers Synced* from \`${agentNode}\`\n${zapierTasks.length} triggers were queued offline.\nAOSS-CR: \`${aossReceipt}\``;
      const gr = await postToSlack("gp-governance", govText, undefined, "offline_sync", agentNode, aossReceipt);
      if (gr.ok) channelsSent.push("gp-governance");
    }


    // PQC auto-seal: merge in-window pqe_auto_seal tasks with the status-based
    // pending set already queried above (dedup by id to avoid double-processing).
    const inWindowIds = new Set((byType["pqe_auto_seal"] ?? []).map((t: TaskRow) => t.id));
    const pqeSealTasks = [
      ...(byType["pqe_auto_seal"] ?? []).filter((t: TaskRow) => t.status === "queued" || t.status === "pending_approval"),
      ...allPendingSealTasks.filter((t: TaskRow) => !inWindowIds.has(t.id)),
    ];
    interface SealResult { projectId: number; ok: boolean; receiptId?: string; error?: string; }
    const pqeSealResults: SealResult[] = [];

    if (pqeSealTasks.length > 0) {
      const seenProjects = new Set<number>();
      for (const t of pqeSealTasks as TaskRow[]) {
        const payload = typeof t.result === "object" && t.result !== null
          ? (t.result as Record<string, unknown>)
          : {};
        const { rows: tRows } = await pool.query<{ payload: { projectId?: number; pqe_auto_sealed?: boolean } }>(
          `SELECT payload FROM offline_ops_tasks WHERE id=$1`, [t.id]
        ).catch(() => ({ rows: [] }));
        const tPayload = tRows[0]?.payload as { projectId?: number; pqe_auto_sealed?: boolean } | undefined;
        void payload;
        const projectId = tPayload?.projectId;
        if (!projectId || seenProjects.has(projectId)) continue;
        seenProjects.add(projectId);

    const result = await postToSlack(channelName, text, undefined, "agent_event", "test");
        pqeSealResults.push({
          projectId,
          ok: result.ok,
          receiptId: result.ok ? result.receipt.receiptId : undefined,
          error:     result.ok ? undefined : (result as { ok: false; error: string }).error,
        });

        if (result.ok) {
          await pool.query(
            `UPDATE offline_ops_tasks
                SET status='completed', executed_at=NOW(),
                    result=$1
              WHERE id=$2`,
            [JSON.stringify({ pqe_auto_sealed: true, receiptId: result.receipt.receiptId }), t.id]
          );
        }
      }
    }

    // Post PQC seal summary to gp-compliance if any seals were applied
    const sealOk   = pqeSealResults.filter(r => r.ok).length;
    const sealFail = pqeSealResults.filter(r => !r.ok).length;
    if (pqeSealResults.length > 0) {
      const sealText = [
        `🔐 *Pi PQC Auto-Seal* from \`${agentNode}\``,
        `${sealOk} project(s) sealed under ML-KEM-768 during offline period.`,
        sealFail > 0 ? `⚠ ${sealFail} project(s) failed (no keys initialized).` : "",
        `PQCE-CR · GP-#1756 · AOSS-CR: \`${aossReceipt}\``,
      ].filter(Boolean).join("\n");
      const pr = await postToSlack("gp-compliance", sealText, undefined, "offline_sync", agentNode, aossReceipt);
      if (pr.ok && !channelsSent.includes("gp-compliance")) channelsSent.push("gp-compliance");
    }

    // Persist sync record
    const syncLogId = nanoid();
    await pool.query(
      `INSERT INTO slack_sync_log (id, agent_node, tasks_included, channels_sent, aoss_receipt)
       VALUES ($1,$2,$3,$4,$5)`,
      [syncLogId, agentNode, taskCount, channelsSent, aossReceipt]
    );

    res.json({
      ok: true,
      tasksIncluded: taskCount,
      channelsSent,
      aossReceipt,
      lastSyncedAt,
      syncTs,
      sabr_receipt: mainResult.sabr_receipt,
      delivered: mainResult.ok,
      undelivered: !mainResult.ok,
      pqeSealResults,
      pqeSealCount: sealOk,
      note: mainResult.ok
        ? "Sync posted to Slack successfully."
        : "No Slack webhook configured for gp-agents — sync receipt stored for replay.",
    });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── GET /slack/sync-log ────────────────────────────────────────────────────────
// Public read — sync metadata for CRM Slack panel (no message content).
router.get("/slack/sync-log", async (_req: Request, res: Response) => {
  try {
    await ensureTables();
      const { rows } = await pool.query(
        `SELECT webhook_url FROM slack_channel_configs WHERE channel_name=$1`, [channelName]
      );
    res.json({ syncs: rows });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── POST /slack/agent-event ───────────────────────────────────────────────────
// Structured event from any GP agent — auto-routes to the right channel.
// Payload: { event_type, title, detail, agent, priority }
router.post("/slack/agent-event", requireAuthOrAdminKey, async (req: Request, res: Response) => {
  try {
    const {
      event_type = "general",
      title,
      detail,
      agent = "gp-crm",
      priority = "normal",
    } = req.body as {
      event_type?: string; title?: string; detail?: string;
      agent?: string; priority?: string;
    };
    if (!title) return res.status(400).json({ error: "title required." });

    // Route to channel based on event_type
    const channelMap: Record<string, string> = {
      compliance: "gp-compliance",
      drift:      "gp-compliance",
      pentest:    "gp-pentest",
      finding:    "gp-pentest",
      patch:      "gp-patches",
      deployment: "gp-patches",
      governance: "gp-governance",
      zapier:     "gp-governance",
      crm:        "gp-crm",
      deal:       "gp-crm",
      contact:    "gp-crm",
    };
    const channel = channelMap[event_type] ?? "gp-agents";

    const priorityEmoji: Record<string, string> = {
      critical: "🚨", high: "🔴", normal: "🔵", low: "⚪"
    };
    const pe = priorityEmoji[priority] ?? "🔵";
    const text = `✅ *GP Channel Test* — \`#${channelName}\` is connected.\n_SABR-CR · GP-#1754 · ${new Date().toLocaleString()}_`;

    const result = await postToSlack(channelName, text, undefined, "agent_event", "test");
    res.json({ ...result, channel, event_type });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── POST /slack/test ──────────────────────────────────────────────────────────
// Test a specific channel webhook with a ping message.
router.post("/slack/test/:channelName", requireAdminOrAdminKey, async (req: Request, res: Response) => {
  try {
    await ensureTables();
    const channelName = req.params["channelName"] as string;
    const text = `✅ *GP Channel Test* — \`#${channelName}\` is connected.\n_SABR-CR · GP-#1754 · ${new Date().toLocaleString()}_`;
    const result = await postToSlack(channelName, text, undefined, "agent_event", "test");
    if (!result.ok && result.undelivered) {
      const { rows } = await pool.query(
        `SELECT webhook_url FROM slack_channel_configs WHERE channel_name=$1`, [channelName]
      );
      const hasWebhook = !!(rows[0] as { webhook_url: string | null } | undefined)?.webhook_url;
      return res.json({
        ok: false,
        reason: hasWebhook ? "Webhook configured but Slack rejected the request" : "No webhook URL configured for this channel",
        sabr_receipt: result.sabr_receipt,
        channelName,
      });
    }
    res.json({ ok: true, channelName, sabr_receipt: result.sabr_receipt });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

export default router;
