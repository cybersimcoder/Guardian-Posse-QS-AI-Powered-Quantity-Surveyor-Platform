/**
 * FAM-HCC — Hub Cluster Command (GP-#2945–#2954 · GP-NP-201)
 * Guardian Posse, LLC — MacBook Pro Hub sovereign cluster control
 *
 * Inventions:
 *   HCCA GP-#2945  Fleet Sentinel SSE — real-time node state stream to Hub browser
 *   HCCB GP-#2946  Fleet Live Dashboard — health-scored Pi node grid
 *   HCCC GP-#2947  Command Dispatch Queue — Hub-to-Pi command issuance with CRTA seal
 *   HCCD GP-#2948  Pi Command Poll — Pi-side command polling protocol (HMAC auth)
 *   HCCE GP-#2949  Command Acknowledgment Chain — Pi executes → Hub confirms + receipt
 *   HCCF GP-#2950  Node Detail & Action Panel — per-node state + command UI
 *   HCCG GP-#2951  Fleet Alert Aggregator — Pi→Hub push alerts with severity scoring
 *   HCCH GP-#2952  Remote Recertify Trigger — Hub-initiated ARCS recertification dispatch
 *   HCCI GP-#2953  Fleet Health Score Engine — composite 0-100 per-node + cluster aggregate
 *   HCCJ GP-#2954  Cluster Audit Chain — CRTA-sealed log of all Hub↔Pi interactions
 *
 * Route map:
 *   PUBLIC (before auth wall — LAN-local endpoints for Pi agents and Hub browser SSE):
 *     GET  /hcc/fleet/stream          HCCA  SSE live fleet feed
 *     GET  /hcc/commands              HCCD  Pi polls pending commands (HMAC-SHA256 auth)
 *     POST /hcc/command-ack           HCCE  Pi acknowledges command execution
 *     POST /hcc/alert                 HCCG  Pi pushes alert to Hub
 *
 *   PROTECTED (requireAuth + requireAdmin):
 *     GET  /hcc/fleet                 HCCB  Fleet snapshot with health scores
 *     POST /hcc/command               HCCC  Hub issues command to Pi node
 *     GET  /hcc/alerts                HCCG  Hub reads aggregated alert feed
 *     POST /hcc/alerts/:id/ack        HCCG  Hub acknowledges alert
 *     DELETE /hcc/command/:id         HCCC  Cancel pending command
 *     GET  /hcc/audit                 HCCJ  Cluster audit chain
 */

import { Request, Response, Router } from "express";
import { createHash, createHmac, timingSafeEqual } from "crypto";
import { pool } from "@workspace/db";
import { requireAuth, requireAdmin } from "../middleware/security.js";

export const hccPublicRouter = Router();
export const hccRouter = Router();

// ── Table bootstrap ───────────────────────────────────────────────────────────

const hccTableReady: Promise<void> = (async () => {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS hcc_commands (
        id           TEXT PRIMARY KEY,
        node_id      TEXT NOT NULL,
        command_type TEXT NOT NULL,
        payload      JSONB,
        status       TEXT NOT NULL DEFAULT 'pending',
        issued_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        sent_at      TIMESTAMPTZ,
        acked_at     TIMESTAMPTZ,
        result       JSONB,
        issued_by    TEXT,
        crta_cr      TEXT
      )
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS hcc_commands_node_status
        ON hcc_commands(node_id, status)
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS hcc_alerts (
        id        TEXT PRIMARY KEY,
        node_id   TEXT NOT NULL,
        severity  TEXT NOT NULL DEFAULT 'info',
        source    TEXT,
        message   TEXT NOT NULL,
        detail    JSONB,
        ts        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        acked_at  TIMESTAMPTZ,
        acked_by  TEXT
      )
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS hcc_alerts_node_ts ON hcc_alerts(node_id, ts DESC)
    `);
    // Ensure arc_hmac_secret column exists in wup_node_states for HCCD auth
    await client.query(`
      ALTER TABLE wup_node_states ADD COLUMN IF NOT EXISTS arc_hmac_secret TEXT
    `).catch(() => { /* table may not exist yet */ });
  } finally {
    client.release();
  }
})().catch((error) => {
  console.error("[HCC] table bootstrap error:", error);
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function crtaSeal(family: string, id: string, data: string): string {
  return createHash("sha256")
    .update(`${family}:${id}:${new Date().toISOString()}:${data}`)
    .digest("hex")
    .slice(0, 24);
}

function uid(): string {
  return `${Date.now().toString(36)}-${createHash("sha256")
    .update(Math.random().toString())
    .digest("hex")
    .slice(0, 8)}`;
}

/** HCCI — composite health score for a node row */
function computeHealth(node: Record<string, unknown>): {
  health: "online" | "stale" | "dead";
  health_score: number;
} {
  const lastCheck = node.last_check_at as string | null;
  const arcEnrolled = !!(node.arc_hmac_secret as string | null);

  if (!lastCheck) return { health: "dead", health_score: arcEnrolled ? 5 : 0 };

  const minutesAgo = (Date.now() - new Date(lastCheck).getTime()) / 60000;

  let health: "online" | "stale" | "dead";
  let score: number;

  if (minutesAgo < 5) {
    health = "online";
    score = Math.min(100, 90 + (arcEnrolled ? 10 : 0));
  } else if (minutesAgo < 30) {
    // Linear decay from 89 → 60 over 5–30 min window
    const decay = Math.floor(((minutesAgo - 5) / 25) * 29);
    health = "stale";
    score = Math.max(60, 89 - decay) + (arcEnrolled ? 5 : 0);
    score = Math.min(89, score);
  } else {
    health = "dead";
    score = arcEnrolled ? 5 : 0;
  }

  return { health, health_score: score };
}

/** Verify time-windowed HMAC for Pi command poll (HCCD) */
function verifyPiHmac(
  nodeId: string,
  hmac: string,
  secret: string,
): boolean {
  const windowId = Math.floor(Date.now() / 300_000); // 5-min window
  for (const w of [windowId, windowId - 1]) {
    const canonical = `hcc:${nodeId}:${w}`;
    const expected = createHmac("sha256", secret)
      .update(canonical)
      .digest("hex");
    try {
      if (timingSafeEqual(Buffer.from(hmac, "hex"), Buffer.from(expected, "hex"))) {
        return true;
      }
    } catch {
      // buffers of different lengths — mismatch
    }
  }
  return false;
}

// ── HCCA — Fleet Sentinel SSE  (GP-#2945) ────────────────────────────────────
// Streams real-time fleet state to Hub browser every 5 seconds.
// Mounted in public router — Hub browser EventSource has no auth headers;
// LAN-local deployment means the Hub operator is the only browser.

const sseClients = new Set<Response>();

async function buildFleetPayload(wlId?: string): Promise<Record<string, unknown>[]> {
  await hccTableReady;
  try {
    const params: unknown[] = [];
    const workspaceFilter = wlId ? "WHERE w.wl_id = $1" : "";
    if (wlId) params.push(wlId);
    const result = await pool.query(`
      SELECT w.node_id, w.wl_id, w.current_version, w.target_version,
             w.last_check_at, w.last_ack_at, w.ack_status,
             w.ip_addr, w.hostname, w.arc_hmac_secret,
             (SELECT COUNT(*) FROM hcc_commands c
              WHERE c.node_id = w.node_id AND c.status = 'pending') AS pending_cmds,
             (SELECT COUNT(*) FROM hcc_alerts a
              WHERE a.node_id = w.node_id AND a.acked_at IS NULL) AS open_alerts
      FROM wup_node_states w
      ${workspaceFilter}
      ORDER BY w.last_check_at DESC NULLS LAST
    `, params);
    return (result.rows as Record<string, unknown>[]).map((n) => {
      const { health, health_score } = computeHealth(n);
      return {
        node_id:         n.node_id,
        wl_id:           n.wl_id,
        current_version: n.current_version,
        target_version:  n.target_version,
        last_check_at:   n.last_check_at,
        last_ack_at:     n.last_ack_at,
        ack_status:      n.ack_status,
        ip_addr:         n.ip_addr,
        hostname:        n.hostname,
        arc_enrolled:    !!(n.arc_hmac_secret as string | null),
        health,
        health_score,
        pending_cmds:    Number(n.pending_cmds ?? 0),
        open_alerts:     Number(n.open_alerts ?? 0),
      };
    });
  } catch {
    return [];
  }
}

function broadcastFleet(): void {
  if (sseClients.size === 0) return;
  buildFleetPayload().then((nodes) => {
    const total = nodes.length;
    const online = nodes.filter((n) => n.health === "online").length;
    const stale  = nodes.filter((n) => n.health === "stale").length;
    const dead   = nodes.filter((n) => n.health === "dead").length;
    const fleetScore = total === 0 ? 0 :
      Math.round(
        (nodes as any[]).reduce((s: number, n: any) => s + n.health_score, 0) / total
      );
    const payload = JSON.stringify({
      type: "fleet", nodes, total, online, stale, dead, fleetScore,
      ts: new Date().toISOString(),
    });
    for (const res of sseClients) {
      try { res.write(`data: ${payload}\n\n`); } catch { sseClients.delete(res); }
    }
  }).catch(() => {});
}

// Start 5-second broadcast loop
setInterval(broadcastFleet, 5_000);

hccPublicRouter.get("/hcc/fleet/stream", (_req: Request, res: Response) => {
  res.setHeader("Content-Type",  "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection",    "keep-alive");
  res.flushHeaders();

  sseClients.add(res);

  // Send current fleet immediately on connect
  buildFleetPayload().then((nodes) => {
    const total = nodes.length;
    const online = nodes.filter((n) => n.health === "online").length;
    const stale  = nodes.filter((n) => n.health === "stale").length;
    const dead   = nodes.filter((n) => n.health === "dead").length;
    const fleetScore = total === 0 ? 0 :
      Math.round(
        (nodes as any[]).reduce((s: number, n: any) => s + n.health_score, 0) / total
      );
    const payload = JSON.stringify({
      type: "fleet", nodes, total, online, stale, dead, fleetScore,
      ts: new Date().toISOString(),
    });
    try { res.write(`data: ${payload}\n\n`); } catch { /* disconnected */ }
  }).catch(() => {});

  // Heartbeat every 25s to keep the connection alive through proxies
  const hb = setInterval(() => {
    try {
      res.write(`data: ${JSON.stringify({ type: "heartbeat", ts: new Date().toISOString() })}\n\n`);
    } catch {
      sseClients.delete(res);
      clearInterval(hb);
    }
  }, 25_000);

  res.on("close", () => { sseClients.delete(res); clearInterval(hb); });
});

// ── HCCD — Pi Command Poll  (GP-#2948) ───────────────────────────────────────
// Pi nodes poll this endpoint for pending commands using time-windowed HMAC auth.
// Authentication: HMAC-SHA256("hcc:<nodeId>:<5-min-window>", NODE_ARC_SECRET)

hccPublicRouter.get("/hcc/commands", async (req: Request, res: Response) => {
  await hccTableReady;
  const nodeId = String(req.query.nodeId ?? "").trim();
  const hmac   = String(req.query.hmac ?? "").trim();

  if (!nodeId) return res.status(400).json({ ok: false, error: "nodeId required" });

  // Look up arc_hmac_secret for this node
  const nodeRow = await pool.query(
    "SELECT arc_hmac_secret FROM wup_node_states WHERE node_id = $1",
    [nodeId],
  ).catch(() => null);

  const secret: string | null =
    (nodeRow?.rows?.[0] as Record<string, string> | undefined)?.arc_hmac_secret ?? null;

  if (!secret) {
    return res.status(401).json({ ok: false, error: "node not enrolled" });
  }

  if (!hmac || !verifyPiHmac(nodeId, hmac, secret)) {
    return res.status(403).json({ ok: false, error: "invalid HMAC" });
  }

  // Fetch pending commands, mark them as sent
  const cmds = await pool.query(
    `SELECT id, command_type, payload, issued_at FROM hcc_commands
     WHERE node_id = $1 AND status = 'pending'
     ORDER BY issued_at ASC LIMIT 10`,
    [nodeId],
  ).catch(() => ({ rows: [] }));

  if ((cmds.rows as unknown[]).length > 0) {
    const ids = (cmds.rows as any[]).map((c: any) => c.id);
    await pool.query(
      `UPDATE hcc_commands SET status = 'sent', sent_at = NOW()
       WHERE id = ANY($1)`,
      [ids],
    ).catch(() => {});
  }

  return res.json({ ok: true, commands: cmds.rows });
});

// ── HCCE — Command Acknowledgment  (GP-#2949) ────────────────────────────────
// Pi reports execution result back to Hub with CRTA receipt.

hccPublicRouter.post("/hcc/command-ack", async (req: Request, res: Response) => {
  await hccTableReady;
  const body      = req.body as Record<string, unknown>;
  const commandId = String(body?.commandId ?? "").trim();
  const nodeId    = String(body?.nodeId ?? "").trim();
  const hmac      = String(body?.hmac ?? "").trim();
  const status    = String(body?.status ?? "").trim(); // done|failed
  const result    = body?.result ?? null;

  if (!commandId || !nodeId || !hmac) {
    return res.status(400).json({ ok: false, error: "commandId, nodeId, hmac required" });
  }

  const nodeRow = await pool.query(
    "SELECT arc_hmac_secret FROM wup_node_states WHERE node_id = $1",
    [nodeId],
  ).catch(() => null);
  const secret: string | null =
    (nodeRow?.rows?.[0] as Record<string, string> | undefined)?.arc_hmac_secret ?? null;

  if (!secret || !verifyPiHmac(nodeId, hmac, secret)) {
    return res.status(403).json({ ok: false, error: "invalid HMAC" });
  }

  const ackStatus = status === "failed" ? "failed" : "acked";
  const crta = crtaSeal("HCCE-CR", commandId, `${nodeId}:${ackStatus}`);

  await pool.query(
    `UPDATE hcc_commands
     SET status = $1, acked_at = NOW(), result = $2, crta_cr = $3
     WHERE id = $4`,
    [ackStatus, JSON.stringify(result), crta, commandId],
  ).catch(() => {});

  broadcastFleet();
  return res.json({ ok: true, commandId, status: ackStatus, crtaCr: crta });
});

// ── HCCG — Pi Alert Push  (GP-#2951) ─────────────────────────────────────────
// Pi nodes push alerts to Hub alert aggregator.

hccPublicRouter.post("/hcc/alert", async (req: Request, res: Response) => {
  await hccTableReady;
  const body     = req.body as Record<string, unknown>;
  const nodeId   = String(body?.nodeId ?? "").trim();
  const hmac     = String(body?.hmac ?? "").trim();
  const severity = String(body?.severity ?? "info").trim();
  const message  = String(body?.message ?? "").trim().slice(0, 500);
  const source   = String(body?.source ?? "pi-agent").trim();
  const detail   = body?.detail ?? null;

  if (!nodeId || !message) {
    return res.status(400).json({ ok: false, error: "nodeId and message required" });
  }

  // HMAC optional for alert push — verify if provided
  if (hmac) {
    const nodeRow = await pool.query(
      "SELECT arc_hmac_secret FROM wup_node_states WHERE node_id = $1",
      [nodeId],
    ).catch(() => null);
    const secret: string | null =
      (nodeRow?.rows?.[0] as Record<string, string> | undefined)?.arc_hmac_secret ?? null;
    if (secret && !verifyPiHmac(nodeId, hmac, secret)) {
      return res.status(403).json({ ok: false, error: "invalid HMAC" });
    }
  }

  const id = uid();
  await pool.query(
    `INSERT INTO hcc_alerts (id, node_id, severity, source, message, detail)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [id, nodeId, severity, source, message, JSON.stringify(detail)],
  ).catch(() => {});

  broadcastFleet();
  return res.json({ ok: true, alertId: id });
});

// ── HCCB — Fleet Snapshot  (GP-#2946) — protected ───────────────────────────

hccRouter.get("/hcc/fleet", requireAuth, requireAdmin, async (_req: Request, res: Response) => {
  await hccTableReady;
  const wlId = typeof _req.query.wlId === "string" ? _req.query.wlId.trim() : undefined;
  const nodes = await buildFleetPayload(wlId || undefined);
  const total = nodes.length;
  const online = nodes.filter((n) => n.health === "online").length;
  const stale  = nodes.filter((n) => n.health === "stale").length;
  const dead   = nodes.filter((n) => n.health === "dead").length;
  const fleetScore = total === 0 ? 0 :
    Math.round((nodes as any[]).reduce((s: number, n: any) => s + n.health_score, 0) / total);
  return res.json({ ok: true, nodes, total, online, stale, dead, fleetScore });
});

// ── HCCC — Command Dispatch  (GP-#2947) — protected ─────────────────────────

hccRouter.post(
  "/hcc/command",
  requireAuth,
  requireAdmin,
  async (req: Request, res: Response) => {
    await hccTableReady;
    const body    = req.body as Record<string, unknown>;
    const nodeId  = String(body?.nodeId ?? "").trim();
    const type    = String(body?.commandType ?? "ping").trim();
    const payload = body?.payload ?? null;
    const wlId    = String(body?.wlId ?? "").trim();
    const issuedBy = (req as any).user?.email ?? "hub-admin";

    const VALID_TYPES = ["ping", "status", "recertify", "update", "restart", "custom"];
    if (!nodeId) return res.status(400).json({ ok: false, error: "nodeId required" });
    if (!wlId) return res.status(400).json({ ok: false, error: "wlId required" });
    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({ ok: false, error: `commandType must be one of: ${VALID_TYPES.join(", ")}` });
    }
    const membership = await pool.query(
      "SELECT 1 FROM wup_node_states WHERE node_id = $1 AND wl_id = $2",
      [nodeId, wlId],
    );
    if (!membership.rows[0]) {
      return res.status(404).json({ ok: false, error: "node_not_found_in_workspace" });
    }

    const id   = uid();
    const crta = crtaSeal("HCCC-CR", id, `${nodeId}:${type}`);

    await pool.query(
      `INSERT INTO hcc_commands (id, node_id, command_type, payload, issued_by, crta_cr)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, nodeId, type, JSON.stringify(payload), issuedBy, crta],
    );

    broadcastFleet();
    return res.json({ ok: true, commandId: id, nodeId, commandType: type, crtaCr: crta });
  },
);

// ── Delete / cancel command — protected ───────────────────────────────────────

hccRouter.delete(
  "/hcc/command/:id",
  requireAuth,
  requireAdmin,
  async (req: Request, res: Response) => {
    await hccTableReady;
    const { id } = req.params;
    await pool.query(
      `UPDATE hcc_commands SET status = 'cancelled'
       WHERE id = $1 AND status = 'pending'`,
      [id],
    );
    broadcastFleet();
    return res.json({ ok: true, commandId: id });
  },
);

// ── HCCG — Alert feed (Hub reads)  (GP-#2951) — protected ───────────────────

hccRouter.get("/hcc/alerts", requireAuth, requireAdmin, async (req: Request, res: Response) => {
  await hccTableReady;
  const limit    = Math.min(200, Number(req.query.limit ?? 50));
  const nodeId   = req.query.nodeId ? String(req.query.nodeId) : null;
  const wlId     = req.query.wlId ? String(req.query.wlId) : null;
  const unacked  = req.query.unacked === "true";

  let query = `SELECT id, node_id, severity, source, message, detail, ts, acked_at
               FROM hcc_alerts`;
  const params: unknown[] = [];
  const where: string[] = [];

  if (nodeId) { params.push(nodeId); where.push(`node_id = $${params.length}`); }
  if (wlId) {
    params.push(wlId);
    where.push(`EXISTS (
      SELECT 1 FROM wup_node_states w
      WHERE w.node_id = hcc_alerts.node_id AND w.wl_id = $${params.length}
    )`);
  }
  if (unacked) where.push("acked_at IS NULL");
  if (where.length) query += ` WHERE ${where.join(" AND ")}`;
  query += ` ORDER BY ts DESC LIMIT $${params.length + 1}`;
  params.push(limit);

  const result = await pool.query(query, params).catch(() => ({ rows: [] }));
  return res.json({ ok: true, alerts: result.rows });
});

hccRouter.post(
  "/hcc/alerts/:id/ack",
  requireAuth,
  requireAdmin,
  async (req: Request, res: Response) => {
    await hccTableReady;
    const { id } = req.params;
    const ackedBy = (req as any).user?.email ?? "hub-admin";
    await pool.query(
      `UPDATE hcc_alerts SET acked_at = NOW(), acked_by = $1 WHERE id = $2`,
      [ackedBy, id],
    ).catch(() => {});
    return res.json({ ok: true, alertId: id });
  },
);

// ── HCCJ — Cluster Audit Chain  (GP-#2954) — protected ───────────────────────

hccRouter.get("/hcc/audit", requireAuth, requireAdmin, async (req: Request, res: Response) => {
  await hccTableReady;
  const limit = Math.min(500, Number(req.query.limit ?? 100));
  const wlId = typeof req.query.wlId === "string" ? req.query.wlId.trim() : "";
  const result = await pool.query(
    `SELECT id, node_id, command_type, status, issued_at, sent_at, acked_at,
            issued_by, crta_cr, result
     FROM hcc_commands
     WHERE ($2::text = '' OR EXISTS (
       SELECT 1 FROM wup_node_states w
       WHERE w.node_id = hcc_commands.node_id AND w.wl_id = $2
     ))
     ORDER BY issued_at DESC LIMIT $1`,
    [limit, wlId],
  ).catch(() => ({ rows: [] }));
  return res.json({ ok: true, audit: result.rows });
});
