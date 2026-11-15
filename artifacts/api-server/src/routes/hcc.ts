import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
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
 *   PRE-AUTH-WALL (each route enforces Pi HMAC or Clerk workspace authorization):
 *     GET  /hcc/fleet/stream          HCCA  SSE live fleet feed
 *     GET  /hcc/commands              HCCD  Pi polls pending commands (HMAC-SHA256 auth)
 *     POST /hcc/command-ack           HCCE  Pi acknowledges command execution
 *     POST /hcc/alert                 HCCG  Pi pushes alert to Hub
 *
 *   WORKSPACE-SCOPED (active verified Clerk workspace membership):
 *     GET  /hcc/fleet                 HCCB  Fleet snapshot with health scores
 *     POST /hcc/command               HCCC  Owner issues command to Pi node
 *     GET  /hcc/alerts                HCCG  Workspace alert feed
 *     POST /hcc/alerts/:id/ack        HCCG  Workspace superuser acknowledges alert
 *     DELETE /hcc/command/:id         HCCC  Workspace superuser cancels command
 *     GET  /hcc/audit                 HCCJ  Workspace audit chain
 */

import { Request, Response, Router } from "express";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { pool } from "@workspace/db";
import { requireWorkspaceAccess } from "./white-label-telemetry.js";

export const hccPublicRouter = Router();
export const hccRouter = Router();

// ── Table bootstrap ───────────────────────────────────────────────────────────

const hccTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS hcc_commands (
        id           TEXT PRIMARY KEY,
        node_id      TEXT NOT NULL,
        wl_id        TEXT NOT NULL,
        command_type TEXT NOT NULL,
        payload      JSONB,
        status       TEXT NOT NULL DEFAULT 'pending',
        issued_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        sent_at      TIMESTAMPTZ,
        acked_at     TIMESTAMPTZ,
        result       JSONB,
        issued_by    TEXT,
        crta_cr      TEXT,
        ack_challenge TEXT,
        ack_challenge_issued_at TIMESTAMPTZ,
        delivery_lease_until TIMESTAMPTZ,
        ack_body_hash TEXT,
        ack_sequence BIGINT
      )
    `);
    await client.query(`
      ALTER TABLE hcc_commands ADD COLUMN IF NOT EXISTS wl_id TEXT;
      ALTER TABLE hcc_commands ADD COLUMN IF NOT EXISTS ack_challenge TEXT;
      ALTER TABLE hcc_commands ADD COLUMN IF NOT EXISTS ack_challenge_issued_at TIMESTAMPTZ;
      ALTER TABLE hcc_commands ADD COLUMN IF NOT EXISTS delivery_lease_until TIMESTAMPTZ;
      ALTER TABLE hcc_commands ADD COLUMN IF NOT EXISTS ack_body_hash TEXT;
      ALTER TABLE hcc_commands ADD COLUMN IF NOT EXISTS ack_sequence BIGINT
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS hcc_node_ack_sequences (
        node_id TEXT PRIMARY KEY,
        wl_id TEXT NOT NULL,
        last_sequence BIGINT NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    // Only backfill legacy commands whose persisted node has exactly one
    // workspace assignment. Ambiguous rows remain non-deliverable.
    await client.query(`
      UPDATE hcc_commands c
      SET wl_id = assigned.wl_id
      FROM (
        SELECT node_id, MIN(wl_id) AS wl_id
        FROM wup_node_states
        WHERE wl_id IS NOT NULL
        GROUP BY node_id
        HAVING COUNT(DISTINCT wl_id) = 1
      ) assigned
      WHERE c.node_id = assigned.node_id AND c.wl_id IS NULL
    `).catch(() => { /* node-state schema may be initialized later */ });
    await client.query(`
      CREATE INDEX IF NOT EXISTS hcc_commands_node_status
        ON hcc_commands(node_id, status)
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS hcc_commands_delivery_lease
        ON hcc_commands(node_id, wl_id, delivery_lease_until)
        WHERE status = 'sent'
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS hcc_alerts (
        id        TEXT PRIMARY KEY,
        node_id   TEXT NOT NULL,
        wl_id     TEXT,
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
      ALTER TABLE hcc_alerts ADD COLUMN IF NOT EXISTS wl_id TEXT
    `);
    await client.query(`
      UPDATE hcc_alerts a
      SET wl_id = assigned.wl_id
      FROM (
        SELECT node_id, MIN(wl_id) AS wl_id
        FROM wup_node_states
        WHERE wl_id IS NOT NULL
        GROUP BY node_id
        HAVING COUNT(DISTINCT wl_id) = 1
      ) assigned
      WHERE a.node_id = assigned.node_id AND a.wl_id IS NULL
    `).catch(() => { /* node-state schema may be initialized later */ });
    await client.query(`
      CREATE INDEX IF NOT EXISTS hcc_alerts_node_ts ON hcc_alerts(node_id, ts DESC)
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS hcc_alerts_workspace_ts ON hcc_alerts(wl_id, ts DESC)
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

/** Verify time-windowed HMAC for the legacy shared-bearer Pi poll (HCCD). */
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

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map((key) =>
      `${JSON.stringify(key)}:${canonicalJson(record[key])}`,
    ).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export type HccSignedAck = {
  version: 1;
  commandId: string;
  nodeId: string;
  status: "done" | "failed";
  sequence: number;
  timestamp: number;
  challenge: string;
  result: unknown;
};

export function canonicalHccAck(ack: HccSignedAck): string {
  return `hcc:ack:v1:${canonicalJson(ack)}`;
}

export function verifyHccAckHmac(ack: HccSignedAck, hmac: string, secret: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(hmac)) return false;
  const expected = createHmac("sha256", secret).update(canonicalHccAck(ack)).digest();
  const supplied = Buffer.from(hmac, "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function mayManageWorkspace(role: string): boolean {
  return role === "superuser";
}

function validAckBody(body: Record<string, unknown>): body is Record<string, unknown> & HccSignedAck & { hmac: string } {
  const expectedKeys = ["challenge", "commandId", "hmac", "nodeId", "result", "sequence", "status", "timestamp", "version"];
  if (Object.keys(body).sort().join(",") !== expectedKeys.join(",")) return false;
  return body.version === 1
    && typeof body.commandId === "string" && body.commandId.trim().length > 0
    && typeof body.nodeId === "string" && body.nodeId.trim().length > 0
    && (body.status === "done" || body.status === "failed")
    && Number.isSafeInteger(body.sequence) && Number(body.sequence) > 0
    && Number.isSafeInteger(body.timestamp)
    && typeof body.challenge === "string" && /^[a-f0-9]{48,128}$/i.test(body.challenge)
    && typeof body.hmac === "string"
    && Buffer.byteLength(JSON.stringify(body.result ?? null) ?? "null", "utf8") <= 32 * 1024;
}

async function buildFleetPayload(wlId: string): Promise<Record<string, unknown>[]> {
  await hccTableReady;
  const result = await pool.query(`
      SELECT w.node_id, w.wl_id, w.current_version, w.target_version,
             w.last_check_at, w.last_ack_at, w.ack_status,
             w.ip_addr, w.hostname, w.arc_hmac_secret,
             (SELECT COUNT(*) FROM hcc_commands c
               WHERE c.node_id = w.node_id AND c.wl_id = w.wl_id AND c.status = 'pending') AS pending_cmds,
             (SELECT COUNT(*) FROM hcc_alerts a
               WHERE a.node_id = w.node_id AND a.wl_id = w.wl_id AND a.acked_at IS NULL) AS open_alerts
      FROM wup_node_states w
       WHERE w.wl_id = $1
      ORDER BY w.last_check_at DESC NULLS LAST
    `, [wlId]);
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
      identity_class:  "legacy_shared_bearer_operational_presence_not_node_signed",
      health,
      health_score,
      pending_cmds:    Number(n.pending_cmds ?? 0),
      open_alerts:     Number(n.open_alerts ?? 0),
    };
  });
}

function fleetEvent(nodes: Record<string, unknown>[]) {
  const total = nodes.length;
  const online = nodes.filter((n) => n.health === "online").length;
  const stale = nodes.filter((n) => n.health === "stale").length;
  const dead = nodes.filter((n) => n.health === "dead").length;
  const fleetScore = total === 0 ? 0 : Math.round(
    nodes.reduce((sum, node) => sum + Number(node.health_score ?? 0), 0) / total,
  );
  return { type: "fleet", nodes, total, online, stale, dead, fleetScore, ts: new Date().toISOString() };
}

// EventSource receives no bearer header, so this route derives an allowed
// workspace from a server-verified Clerk session before streaming anything.
hccPublicRouter.get("/hcc/fleet/stream", async (req: Request, res: Response) => {
  const requestedWorkspace = typeof req.query.wlId === "string" ? req.query.wlId.trim() : "";
  if (!requestedWorkspace) return res.status(400).json({ error: "wlId_required" });
  const access = await requireWorkspaceAccess(req, res, requestedWorkspace);
  if (!access) return;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  const send = async () => {
    try {
      const nodes = await buildFleetPayload(access.partner.slug);
      res.write(`data: ${JSON.stringify(fleetEvent(nodes))}\n\n`);
    } catch {
      res.write(`data: ${JSON.stringify({ type: "error", error: "workspace_fleet_unavailable" })}\n\n`);
    }
  };
  void send();
  const heartbeat = setInterval(() => {
    res.write(`data: ${JSON.stringify({ type: "heartbeat", ts: new Date().toISOString() })}\n\n`);
    void send();
  }, 5_000);
  res.on("close", () => clearInterval(heartbeat));
});

// ── HCCD — Pi Command Poll  (GP-#2948) ───────────────────────────────────────
// The poll credential is a legacy shared-bearer HMAC, not a node-signed
// identity. Delivery leases expire after the ACK challenge lifetime. An expired
// sent row can be redelivered with a fresh challenge; accepted effects stay terminal.

hccPublicRouter.get("/hcc/commands", async (req: Request, res: Response) => {
  await hccTableReady;
  const nodeId = String(req.query.nodeId ?? "").trim();
  const hmac   = String(req.query.hmac ?? "").trim();

  if (!nodeId) return res.status(400).json({ ok: false, error: "nodeId required" });

  // Look up arc_hmac_secret for this node
  const nodeRow = await pool.query(
    "SELECT arc_hmac_secret, wl_id FROM wup_node_states WHERE node_id = $1",
    [nodeId],
  ).catch(() => null);
  if (!nodeRow) {
    return res.status(503).json({ ok: false, error: "node_credential_lookup_unavailable" });
  }

  const node = nodeRow?.rows?.[0] as Record<string, string> | undefined;
  const secret: string | null = node?.arc_hmac_secret ?? null;

  if (!secret || !node?.wl_id) {
    return res.status(401).json({ ok: false, error: "node not enrolled" });
  }

  if (!hmac || !verifyPiHmac(nodeId, hmac, secret)) {
    return res.status(403).json({ ok: false, error: "invalid HMAC" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const pending = await client.query(
      `SELECT id, command_type, payload, issued_at
       FROM hcc_commands
       WHERE node_id = $1 AND wl_id = $2
         AND (status = 'pending'
           OR (status = 'sent' AND
             (delivery_lease_until IS NULL OR delivery_lease_until <= NOW())))
       ORDER BY issued_at ASC LIMIT 10 FOR UPDATE SKIP LOCKED`,
      [nodeId, node.wl_id],
    );
    const commands: Record<string, unknown>[] = [];
    for (const command of pending.rows as Array<Record<string, unknown>>) {
      const challenge = randomBytes(32).toString("hex");
      const delivered = await client.query(
        `UPDATE hcc_commands
         SET status = 'sent', sent_at = NOW(), ack_challenge = $3,
             ack_challenge_issued_at = NOW(),
             delivery_lease_until = NOW() + INTERVAL '5 minutes'
         WHERE id = $1 AND node_id = $2 AND wl_id = $4
           AND (status = 'pending'
             OR (status = 'sent' AND
               (delivery_lease_until IS NULL OR delivery_lease_until <= NOW())))
         RETURNING id, node_id, wl_id, command_type, payload, issued_at, ack_challenge`,
        [command.id, nodeId, challenge, node.wl_id],
      );
      if (delivered.rows[0]) commands.push(delivered.rows[0] as Record<string, unknown>);
    }
    await client.query("COMMIT");
    return res.json({
      ok: true,
      authClass: "legacy_shared_bearer_hmac_not_node_signed_identity",
      commands,
    });
  } catch {
    await client.query("ROLLBACK").catch(() => {});
    return res.status(503).json({ ok: false, error: "command_poll_unavailable" });
  } finally {
    client.release();
  }
});

// ── HCCE — Command Acknowledgment  (GP-#2949) ────────────────────────────────
// Pi reports execution result back to Hub with CRTA receipt.

hccPublicRouter.post("/hcc/command-ack", async (req: Request, res: Response) => {
  await hccTableReady;
  const body      = req.body as Record<string, unknown>;
  if (!body || !validAckBody(body)) {
    return res.status(400).json({
      ok: false,
      error: "signed_ack_requires_exact_body_with_command_node_status_sequence_timestamp_challenge_result",
    });
  }
  const { hmac: requestHmac, ...unsignedAck } = body;
  const ack = unsignedAck as HccSignedAck;
  const { commandId, nodeId, status, sequence, timestamp, challenge, result } = ack;
  const nodeRow = await pool.query(
    "SELECT arc_hmac_secret, wl_id FROM wup_node_states WHERE node_id = $1",
    [nodeId],
  ).catch(() => null);
  if (!nodeRow) {
    return res.status(503).json({ ok: false, error: "node_credential_lookup_unavailable" });
  }
  const node = nodeRow?.rows?.[0] as Record<string, string> | undefined;
  const secret: string | null = node?.arc_hmac_secret ?? null;

  if (!secret || !node?.wl_id || !verifyHccAckHmac(ack, requestHmac as string, secret)) {
    return res.status(403).json({ ok: false, error: "invalid_signed_ack_hmac" });
  }
  const ackBodyHash = createHash("sha256").update(canonicalJson(body)).digest("hex");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO hcc_node_ack_sequences (node_id, wl_id, last_sequence)
       VALUES ($1, $2, 0) ON CONFLICT (node_id) DO NOTHING`,
      [nodeId, node.wl_id],
    );
    const sequenceResult = await client.query(
      `SELECT wl_id, last_sequence FROM hcc_node_ack_sequences
       WHERE node_id = $1 FOR UPDATE`,
      [nodeId],
    );
    const commandResult = await client.query(
      `SELECT id, node_id, wl_id, status, ack_challenge, ack_challenge_issued_at,
              ack_body_hash, ack_sequence, crta_cr
       FROM hcc_commands
       WHERE id = $1 AND node_id = $2 AND wl_id = $3
       FOR UPDATE`,
      [commandId, nodeId, node.wl_id],
    );
    const sequenceState = sequenceResult.rows[0] as { wl_id: string; last_sequence: string | number } | undefined;
    const command = commandResult.rows[0] as {
      status: string;
      ack_challenge: string | null;
      ack_challenge_issued_at: Date | string | null;
      ack_body_hash: string | null;
      ack_sequence: string | number | null;
      crta_cr: string | null;
    } | undefined;
    if (!command) {
      await client.query("ROLLBACK");
      return res.status(404).json({ ok: false, error: "sent_command_challenge_not_found_for_node_workspace" });
    }
    if (command.status === "acked" || command.status === "failed") {
      const exactAcceptedRetry = command.ack_body_hash === ackBodyHash
        && command.ack_challenge === challenge
        && Number(command.ack_sequence) === sequence;
      if (!exactAcceptedRetry) {
        await client.query("ROLLBACK");
        return res.status(409).json({ ok: false, error: "command_already_acknowledged_with_different_receipt" });
      }
      await client.query("COMMIT");
      return res.json({
        ok: true,
        commandId,
        status: command.status,
        sequence,
        crtaCr: command.crta_cr,
        idempotent: true,
        authClass: "legacy_shared_bearer_hmac_not_node_signed_identity",
      });
    }
    if (command.status !== "sent" || command.ack_challenge !== challenge) {
      await client.query("ROLLBACK");
      return res.status(404).json({ ok: false, error: "sent_command_challenge_not_found_for_node_workspace" });
    }
    if (!sequenceState || sequenceState.wl_id !== node.wl_id) {
      await client.query("ROLLBACK");
      return res.status(409).json({ ok: false, error: "node_ack_workspace_binding_changed" });
    }
    const challengeIssuedAt = command.ack_challenge_issued_at
      ? new Date(command.ack_challenge_issued_at).getTime()
      : Number.NaN;
    if (!Number.isFinite(challengeIssuedAt) || Date.now() - challengeIssuedAt > 5 * 60_000) {
      await client.query("ROLLBACK");
      return res.status(409).json({ ok: false, error: "ack_challenge_expired" });
    }
    if (Math.abs(Date.now() - timestamp) > 5 * 60_000) {
      await client.query("ROLLBACK");
      return res.status(409).json({ ok: false, error: "ack_timestamp_expired" });
    }
    if (sequence <= Number(sequenceState.last_sequence)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ ok: false, error: "ack_sequence_replayed_or_out_of_order" });
    }

    // An accepted ACK is a receipt only; it does not run or authorize a command.
    const ackStatus = status === "failed" ? "failed" : "acked";
    const crta = crtaSeal("HCCE-CR", commandId, `${nodeId}:${ackStatus}:${sequence}:${challenge}`);
    const update = await client.query(
      `UPDATE hcc_commands
       SET status = $1, acked_at = NOW(), result = $2, crta_cr = $3,
           ack_body_hash = $4, ack_sequence = $5
       WHERE id = $6 AND node_id = $7 AND wl_id = $8 AND status = 'sent'
         AND ack_challenge = $9`,
      [ackStatus, JSON.stringify(result ?? null), crta, ackBodyHash, sequence,
        commandId, nodeId, node.wl_id, challenge],
    );
    if (update.rowCount !== 1) {
      await client.query("ROLLBACK");
      return res.status(409).json({ ok: false, error: "command_ack_state_changed" });
    }
    await client.query(
      `UPDATE hcc_node_ack_sequences
       SET last_sequence = $2, updated_at = NOW()
       WHERE node_id = $1 AND wl_id = $3`,
      [nodeId, sequence, node.wl_id],
    );
    await client.query("COMMIT");
    return res.json({
      ok: true,
      commandId,
      status: ackStatus,
      sequence,
      crtaCr: crta,
      authClass: "legacy_shared_bearer_hmac_not_node_signed_identity",
    });
  } catch {
    await client.query("ROLLBACK").catch(() => {});
    return res.status(503).json({ ok: false, error: "command_ack_unavailable" });
  } finally {
    client.release();
  }
});

// ── HCCG — Pi Alert Push  (GP-#2951) ─────────────────────────────────────────
// Pi nodes push alerts to Hub alert aggregator.

hccPublicRouter.post("/hcc/alert", async (req: Request, res: Response) => {
  await hccTableReady;
  const body     = req.body as Record<string, unknown>;
  const nodeId   = String(body?.nodeId ?? "").trim();
  const hmac     = String(body?.hmac ?? "").trim();
  const severity = String(body?.severity ?? "info").trim().toLowerCase();
  const message  = String(body?.message ?? "").trim().slice(0, 500);
  const source   = String(body?.source ?? "pi-agent").trim().slice(0, 100);
  const detail   = body?.detail ?? null;
  const detailJson = JSON.stringify(detail) ?? "null";

  if (!nodeId || !message) {
    return res.status(400).json({ ok: false, error: "nodeId and message required" });
  }
  if (nodeId.length > 128 || (detail !== null &&
      Buffer.byteLength(detailJson, "utf8") > 16 * 1024)) {
    return res.status(413).json({ ok: false, error: "alert_payload_too_large" });
  }
  if (!["info", "warn", "warning", "error", "critical"].includes(severity)) {
    return res.status(400).json({ ok: false, error: "invalid_alert_severity" });
  }

  const nodeRow = await pool.query(
    "SELECT arc_hmac_secret, wl_id FROM wup_node_states WHERE node_id = $1",
    [nodeId],
  ).catch(() => null);
  if (!nodeRow) {
    return res.status(503).json({ ok: false, error: "node_credential_lookup_unavailable" });
  }
  const nodeRecord = nodeRow.rows[0] as Record<string, string | null> | undefined;
  const secret: string | null = nodeRecord?.arc_hmac_secret ?? null;
  const wlId: string | null = nodeRecord?.wl_id ?? null;
  if (!secret || !wlId) {
    return res.status(401).json({ ok: false, error: "node_not_enrolled_for_authenticated_alerts" });
  }
  if (!hmac || !verifyPiHmac(nodeId, hmac, secret)) {
    return res.status(403).json({ ok: false, error: "invalid HMAC" });
  }

  const id = uid();
  try {
    await pool.query(
      `INSERT INTO hcc_alerts (id, node_id, wl_id, severity, source, message, detail)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, nodeId, wlId, severity, source, message, detailJson],
    );
  } catch {
    return res.status(503).json({ ok: false, error: "alert_persistence_unavailable" });
  }

  return res.json({ ok: true, alertId: id });
});

// ── HCCB — Fleet Snapshot  (GP-#2946) — protected ───────────────────────────

hccPublicRouter.get("/hcc/fleet", async (_req: Request, res: Response) => {
  await hccTableReady;
  const wlId = typeof _req.query.wlId === "string" ? _req.query.wlId.trim() : "";
  if (!wlId) return res.status(400).json({ ok: false, error: "wlId_required" });
  const access = await requireWorkspaceAccess(_req, res, wlId);
  if (!access) return;
  let nodes: Record<string, unknown>[];
  try {
    nodes = await buildFleetPayload(access.partner.slug);
  } catch {
    return res.status(503).json({ ok: false, error: "workspace_fleet_unavailable" });
  }
  const total = nodes.length;
  const online = nodes.filter((n) => n.health === "online").length;
  const stale  = nodes.filter((n) => n.health === "stale").length;
  const dead   = nodes.filter((n) => n.health === "dead").length;
  const fleetScore = total === 0 ? 0 :
    Math.round(nodes.reduce((s, n) => s + Number(n.health_score ?? 0), 0) / total);
  return res.json({
    ok: true,
    workspace: { slug: access.partner.slug, name: access.partner.name },
    evidenceClass: "legacy_shared_bearer_operational_presence_not_node_signed",
    nodes, total, online, stale, dead, fleetScore,
  });
});

// ── HCCC — Command Dispatch  (GP-#2947) — protected ─────────────────────────

hccPublicRouter.post(
  "/hcc/command",
  async (req: Request, res: Response) => {
    await hccTableReady;
    const body    = req.body as Record<string, unknown>;
    const nodeId  = String(body?.nodeId ?? "").trim();
    const type    = String(body?.commandType ?? "ping").trim();
    const payload = body?.payload ?? null;
    const wlId    = String(body?.wlId ?? "").trim();

    const VALID_TYPES = ["ping", "status", "recertify", "update", "restart", "custom"];
    if (!nodeId) return res.status(400).json({ ok: false, error: "nodeId required" });
    if (!wlId) return res.status(400).json({ ok: false, error: "wlId required" });
    const access = await requireWorkspaceAccess(req, res, wlId);
    if (!access) return;
    if (!mayManageWorkspace(access.role)) {
      return res.status(403).json({ ok: false, error: "workspace_superuser_required_for_command_dispatch" });
    }
    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({ ok: false, error: `commandType must be one of: ${VALID_TYPES.join(", ")}` });
    }
    let id: string;
    let crta: string;
    try {
      const membership = await pool.query(
        "SELECT 1 FROM wup_node_states WHERE node_id = $1 AND wl_id = $2 AND arc_hmac_secret IS NOT NULL",
        [nodeId, access.partner.slug],
      );
      if (!membership.rows[0]) {
        return res.status(404).json({ ok: false, error: "node_not_found_in_workspace" });
      }

      id = uid();
      crta = crtaSeal("HCCC-CR", id, `${nodeId}:${access.partner.slug}:${type}`);
      await pool.query(
        `INSERT INTO hcc_commands (id, node_id, wl_id, command_type, payload, issued_by, crta_cr)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, nodeId, access.partner.slug, type, JSON.stringify(payload), `clerk:${access.identity.userId}`, crta],
      );
    } catch {
      return res.status(503).json({ ok: false, error: "workspace_command_dispatch_unavailable" });
    }

    return res.json({
      ok: true, commandId: id, nodeId, wlId: access.partner.slug,
      commandType: type, crtaCr: crta,
    });
  },
);

// ── Delete / cancel command — protected ───────────────────────────────────────

hccPublicRouter.delete(
  "/hcc/command/:id",
  async (req: Request, res: Response) => {
    await hccTableReady;
    const { id } = req.params;
    const wlId = typeof req.query.wlId === "string" ? req.query.wlId.trim() : "";
    if (!wlId) return res.status(400).json({ ok: false, error: "wlId_required" });
    const access = await requireWorkspaceAccess(req, res, wlId);
    if (!access) return;
    if (!mayManageWorkspace(access.role)) {
      return res.status(403).json({ ok: false, error: "workspace_superuser_required_for_command_cancel" });
    }
    let result: { rowCount: number | null };
    try {
      result = await pool.query(
        `UPDATE hcc_commands SET status = 'cancelled'
         WHERE id = $1 AND wl_id = $2 AND status = 'pending'`,
        [id, access.partner.slug],
      );
    } catch {
      return res.status(503).json({ ok: false, error: "workspace_command_cancel_unavailable" });
    }
    if (result.rowCount !== 1) return res.status(404).json({ ok: false, error: "pending_workspace_command_not_found" });
    return res.json({ ok: true, commandId: id });
  },
);

// ── HCCG — Alert feed (Hub reads)  (GP-#2951) — protected ───────────────────

hccPublicRouter.get("/hcc/alerts", async (req: Request, res: Response) => {
  await hccTableReady;
  const limit    = Math.min(200, Number(req.query.limit ?? 50));
  const nodeId   = req.query.nodeId ? String(req.query.nodeId) : null;
  const wlId     = typeof req.query.wlId === "string" ? req.query.wlId.trim() : "";
  const unacked  = req.query.unacked === "true";
  if (!wlId) return res.status(400).json({ ok: false, error: "wlId_required" });
  const access = await requireWorkspaceAccess(req, res, wlId);
  if (!access) return;

  let query = `SELECT id, node_id, severity, source, message, detail, ts, acked_at
               FROM hcc_alerts`;
  const params: unknown[] = [access.partner.slug];
  const where: string[] = [`hcc_alerts.wl_id = $1`, `EXISTS (
    SELECT 1 FROM wup_node_states w
    WHERE w.node_id = hcc_alerts.node_id AND w.wl_id = $1
  )`];

  if (nodeId) { params.push(nodeId); where.push(`node_id = $${params.length}`); }
  if (unacked) where.push("acked_at IS NULL");
  query += ` WHERE ${where.join(" AND ")}`;
  query += ` ORDER BY ts DESC LIMIT $${params.length + 1}`;
  params.push(limit);

  try {
    const result = await pool.query(query, params);
    return res.json({ ok: true, alerts: result.rows });
  } catch {
    return res.status(503).json({ ok: false, error: "workspace_alerts_unavailable" });
  }
});

hccPublicRouter.post(
  "/hcc/alerts/:id/ack",
  async (req: Request, res: Response) => {
    await hccTableReady;
    const { id } = req.params;
    const wlId = typeof req.body?.wlId === "string" ? req.body.wlId.trim() : "";
    if (!wlId) return res.status(400).json({ ok: false, error: "wlId_required" });
    const access = await requireWorkspaceAccess(req, res, wlId);
    if (!access) return;
    if (!mayManageWorkspace(access.role)) {
      return res.status(403).json({ ok: false, error: "workspace_superuser_required_for_alert_ack" });
    }
    const result = await pool.query(
      `UPDATE hcc_alerts
       SET acked_at = NOW(), acked_by = $1
       WHERE id = $2 AND wl_id = $3 AND EXISTS (
         SELECT 1 FROM wup_node_states w
         WHERE w.node_id = hcc_alerts.node_id AND w.wl_id = $3
       )`,
      [`clerk:${access.identity.userId}`, id, access.partner.slug],
    );
    if (result.rowCount !== 1) return res.status(404).json({ ok: false, error: "workspace_alert_not_found" });
    return res.json({ ok: true, alertId: id });
  },
);

// ── HCCJ — Cluster Audit Chain  (GP-#2954) — protected ───────────────────────

hccPublicRouter.get("/hcc/audit", async (req: Request, res: Response) => {
  await hccTableReady;
  const limit = Math.min(500, Number(req.query.limit ?? 100));
  const wlId = typeof req.query.wlId === "string" ? req.query.wlId.trim() : "";
  if (!wlId) return res.status(400).json({ ok: false, error: "wlId_required" });
  const access = await requireWorkspaceAccess(req, res, wlId);
  if (!access) return;
  try {
    const result = await pool.query(
    `SELECT id, node_id, command_type, status, issued_at, sent_at, acked_at,
            wl_id, issued_by, crta_cr, result
     FROM hcc_commands
     WHERE wl_id = $2
     ORDER BY issued_at DESC LIMIT $1`,
      [limit, access.partner.slug],
    );
    return res.json({ ok: true, audit: result.rows });
  } catch {
    return res.status(503).json({ ok: false, error: "workspace_audit_unavailable" });
  }
});
