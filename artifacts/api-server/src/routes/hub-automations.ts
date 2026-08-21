/**
 * FAM-HAZ — Hub Automation Zapier Bridge (GP-#2955–#2964)
 *
 * Outbound Hub → Zapier event firing system.
 * Two trigger classes:
 *   user_action — operator presses "Fire" on the Hub Automations page
 *   pi_offline  — a Pi node's last_check_at has not been updated in >5 min
 *                 (detected by background watcher, fires once per transition)
 *
 * Tables (runtime-bootstrapped):
 *   hub_automation_hooks — registered webhook configs
 *   hub_automation_log   — one row per outbound fire attempt
 *
 * All API routes require auth + admin.
 * HMAC-SHA256 of the full payload is sent as X-GP-Sig on every outbound POST.
 */

import { Router }       from "express";
import { createHmac }   from "crypto";
import { pool }         from "@workspace/db";
import { requireAuth, requireAdmin } from "../middleware/security.js";

// ─── table bootstrap ─────────────────────────────────────────────────────────

let hazReady: Promise<void>;

function ensureTables() {
  if (hazReady) return hazReady;
  hazReady = (async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS hub_automation_hooks (
        id           SERIAL PRIMARY KEY,
        name         TEXT    NOT NULL,
        event_type   TEXT    NOT NULL CHECK (event_type IN ('user_action','pi_offline')),
        webhook_url  TEXT    NOT NULL,
        description  TEXT    NOT NULL DEFAULT '',
        active       BOOLEAN NOT NULL DEFAULT TRUE,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS hub_automation_log (
        id              SERIAL PRIMARY KEY,
        hook_id         INTEGER,
        hook_name       TEXT    NOT NULL,
        event_type      TEXT    NOT NULL,
        payload         JSONB,
        status          TEXT    NOT NULL CHECK (status IN ('success','error')),
        response_status INTEGER,
        response_body   TEXT,
        fired_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  })();
  return hazReady;
}

// ─── outbound fire helper ─────────────────────────────────────────────────────

async function fireWebhook(
  hookId: number,
  hookName: string,
  eventType: string,
  webhookUrl: string,
  payload: Record<string, unknown>,
): Promise<void> {
  await ensureTables();
  const body = JSON.stringify(payload);
  const sig  = createHmac("sha256", process.env.SESSION_SECRET ?? "haz-dev")
    .update(body)
    .digest("hex");

  let status: "success" | "error" = "error";
  let responseStatus: number | null = null;
  let responseBody = "";

  try {
    const res = await fetch(webhookUrl, {
      method:  "POST",
      headers: {
        "Content-Type": "application/json",
        "X-GP-Sig":     sig,
        "X-GP-Source":  "guardian-posse-hub",
      },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    responseStatus = res.status;
    const text = await res.text();
    responseBody = text.slice(0, 300);
    status = res.ok ? "success" : "error";
  } catch (err: unknown) {
    responseBody = String(err instanceof Error ? err.message : err).slice(0, 300);
  }

  await pool.query(
    `INSERT INTO hub_automation_log
       (hook_id, hook_name, event_type, payload, status, response_status, response_body)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [hookId, hookName, eventType, JSON.stringify(payload),
     status, responseStatus, responseBody],
  );
}

async function fireHooksForEvent(
  eventType: "user_action" | "pi_offline",
  extraPayload: Record<string, unknown> = {},
): Promise<number> {
  await ensureTables();
  const { rows } = await pool.query<{
    id: number; name: string; webhook_url: string;
  }>(
    "SELECT id, name, webhook_url FROM hub_automation_hooks WHERE event_type=$1 AND active=TRUE",
    [eventType],
  );
  const base: Record<string, unknown> = {
    event_type:  eventType,
    source:      "guardian-posse-hub",
    timestamp:   new Date().toISOString(),
    ...extraPayload,
  };
  await Promise.all(rows.map(h => fireWebhook(h.id, h.name, eventType, h.webhook_url, base)));
  return rows.length;
}

// ─── Pi offline watcher ───────────────────────────────────────────────────────

/** node_ids currently in offline state — prevents re-firing on every poll */
const offlineSet = new Set<string>();
const OFFLINE_THRESHOLD_MS = 5 * 60 * 1000;   // 5 min

async function runOfflineCheck() {
  try {
    await ensureTables();

    // Nodes that haven't checked in for >5 min
    const { rows: stale } = await pool.query<{
      node_id: string; hostname: string; ip_addr: string; last_check_at: Date;
    }>(
      `SELECT node_id, hostname, ip_addr, last_check_at
       FROM wup_node_states
       WHERE last_check_at < NOW() - INTERVAL '5 minutes'`,
    );

    // Nodes that recently checked in (online) — clear from set
    const { rows: online } = await pool.query<{ node_id: string }>(
      `SELECT node_id FROM wup_node_states
       WHERE last_check_at >= NOW() - INTERVAL '5 minutes'`,
    );
    for (const n of online) offlineSet.delete(n.node_id);

    // Fire for newly-offline nodes only
    for (const n of stale) {
      if (offlineSet.has(n.node_id)) continue;   // already fired this transition
      offlineSet.add(n.node_id);

      const lastSeenMs = n.last_check_at
        ? Date.now() - new Date(n.last_check_at).getTime()
        : null;
      const minutesAgo = lastSeenMs != null
        ? Math.round(lastSeenMs / 60_000)
        : null;

      // Check if any pi_offline hooks are configured before doing work
      const { rows } = await pool.query(
        "SELECT id FROM hub_automation_hooks WHERE event_type='pi_offline' AND active=TRUE LIMIT 1",
      );
      if (rows.length === 0) continue;

      await fireHooksForEvent("pi_offline", {
        node_id:            n.node_id,
        hostname:           n.hostname ?? "unknown",
        ip_addr:            n.ip_addr  ?? "unknown",
        last_seen_minutes_ago: minutesAgo,
      });
    }
  } catch {
    // watcher is best-effort — never crash the server
  }
}

// Start the watcher (2-min cadence, 30-sec initial delay)
setTimeout(() => {
  runOfflineCheck();
  setInterval(runOfflineCheck, 2 * 60 * 1000);
}, 30_000);

// ─── router ───────────────────────────────────────────────────────────────────

export const hubAutomationsRouter = Router();

const auth = [requireAuth, requireAdmin] as const;

// ── GET /hub-automations/hooks ───────────────────────────────────────────────
hubAutomationsRouter.get("/hub-automations/hooks", ...auth, async (_req, res) => {
  await ensureTables();
  const { rows } = await pool.query(
    "SELECT * FROM hub_automation_hooks ORDER BY created_at DESC",
  );
  res.json({ ok: true, hooks: rows });
});

// ── POST /hub-automations/hooks ──────────────────────────────────────────────
hubAutomationsRouter.post("/hub-automations/hooks", ...auth, async (req, res) => {
  await ensureTables();
  const { name, event_type, webhook_url, description = "" } = req.body ?? {};
  if (!name || !event_type || !webhook_url)
    return res.status(400).json({ ok: false, error: "name, event_type, webhook_url required" });
  if (!["user_action", "pi_offline"].includes(event_type))
    return res.status(400).json({ ok: false, error: "event_type must be user_action or pi_offline" });
  if (!webhook_url.startsWith("https://"))
    return res.status(400).json({ ok: false, error: "webhook_url must be HTTPS" });

  const { rows } = await pool.query(
    `INSERT INTO hub_automation_hooks (name, event_type, webhook_url, description)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [name, event_type, webhook_url, description],
  );
  res.status(201).json({ ok: true, hook: rows[0] });
});

// ── PATCH /hub-automations/hooks/:id/toggle ──────────────────────────────────
hubAutomationsRouter.patch("/hub-automations/hooks/:id/toggle", ...auth, async (req, res) => {
  await ensureTables();
  const { rows } = await pool.query(
    "UPDATE hub_automation_hooks SET active = NOT active WHERE id=$1 RETURNING *",
    [req.params.id],
  );
  if (!rows.length) return res.status(404).json({ ok: false, error: "not found" });
  res.json({ ok: true, hook: rows[0] });
});

// ── DELETE /hub-automations/hooks/:id ────────────────────────────────────────
hubAutomationsRouter.delete("/hub-automations/hooks/:id", ...auth, async (req, res) => {
  await ensureTables();
  await pool.query("DELETE FROM hub_automation_hooks WHERE id=$1", [req.params.id]);
  res.json({ ok: true });
});

// ── POST /hub-automations/hooks/:id/fire ────────────────────────────────────
// Manually fire a single hook (any event_type).
hubAutomationsRouter.post("/hub-automations/hooks/:id/fire", ...auth, async (req, res) => {
  await ensureTables();
  const { rows } = await pool.query<{
    id: number; name: string; webhook_url: string; event_type: string; active: boolean;
  }>(
    "SELECT * FROM hub_automation_hooks WHERE id=$1",
    [req.params.id],
  );
  const hook = rows[0];
  if (!hook) return res.status(404).json({ ok: false, error: "hook not found" });
  if (!hook.active) return res.status(400).json({ ok: false, error: "hook is disabled" });

  const extraPayload: Record<string, unknown> = {
    triggered_by: "manual",
    ...(req.body?.custom_data ? { custom_data: req.body.custom_data } : {}),
  };

  await fireWebhook(hook.id, hook.name, hook.event_type, hook.webhook_url, {
    event_type:  hook.event_type,
    source:      "guardian-posse-hub",
    timestamp:   new Date().toISOString(),
    ...extraPayload,
  });
  res.json({ ok: true, fired: hook.name });
});

// ── POST /hub-automations/fire-event ─────────────────────────────────────────
// Fire ALL active hooks for a given event_type at once (manual broadcast).
hubAutomationsRouter.post("/hub-automations/fire-event", ...auth, async (req, res) => {
  const { event_type, custom_data } = req.body ?? {};
  if (!["user_action", "pi_offline"].includes(event_type))
    return res.status(400).json({ ok: false, error: "invalid event_type" });
  const n = await fireHooksForEvent(event_type as "user_action" | "pi_offline", {
    triggered_by: "manual",
    ...(custom_data ? { custom_data } : {}),
  });
  res.json({ ok: true, hooks_fired: n });
});

// ── GET /hub-automations/log ─────────────────────────────────────────────────
hubAutomationsRouter.get("/hub-automations/log", ...auth, async (req, res) => {
  await ensureTables();
  const limit  = Math.min(Number(req.query.limit  ?? 50), 200);
  const offset = Number(req.query.offset ?? 0);
  const { rows } = await pool.query(
    "SELECT * FROM hub_automation_log ORDER BY fired_at DESC LIMIT $1 OFFSET $2",
    [limit, offset],
  );
  const { rows: cnt } = await pool.query("SELECT COUNT(*)::int AS total FROM hub_automation_log");
  res.json({ ok: true, log: rows, total: cnt[0].total });
});

// ── DELETE /hub-automations/log ──────────────────────────────────────────────
hubAutomationsRouter.delete("/hub-automations/log", ...auth, async (_req, res) => {
  await ensureTables();
  await pool.query("DELETE FROM hub_automation_log");
  res.json({ ok: true });
});

// ── GET /hub-automations/status ──────────────────────────────────────────────
hubAutomationsRouter.get("/hub-automations/status", ...auth, async (_req, res) => {
  await ensureTables();
  const { rows: h } = await pool.query(
    "SELECT event_type, COUNT(*)::int AS total, SUM(CASE WHEN active THEN 1 ELSE 0 END)::int AS active FROM hub_automation_hooks GROUP BY event_type",
  );
  const { rows: l } = await pool.query(
    "SELECT status, COUNT(*)::int AS cnt FROM hub_automation_log GROUP BY status",
  );
  const { rows: recent } = await pool.query(
    "SELECT fired_at FROM hub_automation_log ORDER BY fired_at DESC LIMIT 1",
  );
  res.json({
    ok: true,
    hooks:          h,
    log_counts:     l,
    last_fired:     recent[0]?.fired_at ?? null,
    offline_nodes:  offlineSet.size,
  });
});
