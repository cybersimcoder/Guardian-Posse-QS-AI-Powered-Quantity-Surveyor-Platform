import { pool } from "@workspace/db";
import { backgroundInterval, backgroundNow } from "../lib/applicationLifecycle.js";

export const PI_TELEMETRY_FRESHNESS_SECONDS = 150;
export const PI_TELEMETRY_INCIDENT_LOCK_ID = 7_314_205_019;

type IncidentStatus = "open" | "recovered" | "retired";

export type IncidentKeySnapshot = {
  ownerId: string;
  keyRef: string;
  keyId: string;
  nodeId: string;
  status: string;
  createdAt: Date | string;
  receivedAt: Date | string | null;
  issuedAt: Date | string | null;
  verifiedAt: Date | string | null;
};

export type OpenIncidentSnapshot = {
  id: number;
  ownerId: string;
  keyRef: string;
  keyId: string;
  status: string | null;
};

export type IncidentTransition = {
  kind: "open" | "recover" | "retire";
  ownerId: string;
  keyRef: string;
  keyId: string;
  nodeId?: string;
  verifiedAt?: Date | string | null;
  incidentId?: number;
};

function timestamp(value: Date | string | null): number | null {
  if (value === null) return null;
  const result = new Date(value).getTime();
  return Number.isFinite(result) ? result : null;
}

/**
 * Plan durable episode transitions using a single database-observed instant.
 * This pure function is also the policy seam covered by incident lifecycle tests.
 */
export function planPiTelemetryIncidentTransitions(
  capturedAt: Date,
  keys: IncidentKeySnapshot[],
  openIncidents: OpenIncidentSnapshot[],
): IncidentTransition[] {
  const now = capturedAt.getTime();
  const cutoff = now - PI_TELEMETRY_FRESHNESS_SECONDS * 1000;
  const openByKey = new Map(openIncidents.map((incident) => [
    `${incident.ownerId}\0${incident.keyRef}`,
    incident,
  ]));
  const transitions: IncidentTransition[] = [];

  for (const incident of openIncidents) {
    if (incident.status === "revoked") {
      transitions.push({
        kind: "retire",
        ownerId: incident.ownerId,
        keyRef: incident.keyRef,
        keyId: incident.keyId,
        incidentId: incident.id,
      });
    }
  }

  for (const key of keys) {
    if (key.status !== "active" || !key.ownerId) continue;
    const createdAt = timestamp(key.createdAt);
    // First enrollment gets a full observation window before absence is an incident.
    if (createdAt === null || now - createdAt < PI_TELEMETRY_FRESHNESS_SECONDS * 1000) continue;

    const receivedAt = timestamp(key.receivedAt);
    const issuedAt = timestamp(key.issuedAt);
    const fresh = receivedAt !== null && issuedAt !== null &&
      receivedAt >= cutoff && receivedAt <= now &&
      issuedAt >= cutoff && issuedAt <= now;
    const open = openByKey.get(`${key.ownerId}\0${key.keyRef}`);
    if (fresh && open) {
      transitions.push({
        kind: "recover",
        ownerId: key.ownerId,
        keyRef: key.keyRef,
        keyId: key.keyId,
        incidentId: open.id,
        verifiedAt: key.verifiedAt,
      });
    } else if (!fresh && !open) {
      transitions.push({
        kind: "open",
        ownerId: key.ownerId,
        keyRef: key.keyRef,
        keyId: key.keyId,
        nodeId: key.nodeId,
        verifiedAt: key.verifiedAt,
      });
    }
  }
  return transitions;
}

type Queryable = {
  query: <T = any>(sql: string, values?: unknown[]) => Promise<{ rows: T[]; rowCount?: number | null }>;
};
type IncidentDb = Queryable & {
  connect: () => Promise<Queryable & { release: () => void }>;
};

export async function ensurePiTelemetryIncidentSchema(db: Queryable = pool): Promise<void> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS pi_telemetry_incidents (
      id BIGSERIAL PRIMARY KEY,
      owner_id TEXT NOT NULL,
      node_id TEXT NOT NULL,
      node_key_id TEXT NOT NULL,
      key_id TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('open', 'recovered', 'retired')),
      reason TEXT NOT NULL CHECK (reason = 'signed_receipt_stale'),
      opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_verified_at TIMESTAMPTZ,
      recovered_at TIMESTAMPTZ,
      retired_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS idx_pi_telemetry_incidents_owner_opened
      ON pi_telemetry_incidents(owner_id, opened_at DESC, id DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_pi_telemetry_incidents_open_key
      ON pi_telemetry_incidents(owner_id, node_key_id)
      WHERE status = 'open';
    CREATE TABLE IF NOT EXISTS pi_telemetry_incident_monitor_state (
      singleton BOOLEAN PRIMARY KEY DEFAULT TRUE,
      last_success_at TIMESTAMPTZ NOT NULL
    );
  `);
}

export type PiTelemetryIncidentTickResult =
  | { ran: true; transitions: number }
  | { ran: false; reason: "locked" | "inflight" };

let localTickInflight = false;

export async function runPiTelemetryIncidentTick(
  db: IncidentDb = pool as unknown as IncidentDb,
): Promise<PiTelemetryIncidentTickResult> {
  if (localTickInflight) return { ran: false, reason: "inflight" };
  localTickInflight = true;
  let client: Awaited<ReturnType<IncidentDb["connect"]>> | null = null;
  let transactionStarted = false;
  try {
    client = await db.connect();
    await client.query("BEGIN");
    transactionStarted = true;
    const lock = await client.query<{ acquired: boolean }>(
      "SELECT pg_try_advisory_xact_lock($1::bigint) AS acquired",
      [PI_TELEMETRY_INCIDENT_LOCK_ID],
    );
    if (!lock.rows[0]?.acquired) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return { ran: false, reason: "locked" };
    }

    await ensurePiTelemetryIncidentSchema(client);
    const clock = await client.query<{ captured_at: Date | string }>(
      "SELECT clock_timestamp() AS captured_at",
    );
    const capturedAt = new Date(clock.rows[0]!.captured_at);
    const keyRows = await client.query<IncidentKeySnapshot>(`
      SELECT
        k.owner_id AS "ownerId",
        k.key_id AS "keyRef",
        COALESCE(k.public_key_id, k.key_id) AS "keyId",
        COALESCE(k.public_node_id, k.node_id) AS "nodeId",
        k.status,
        k.created_at AS "createdAt",
        p.received_at AS "receivedAt",
        p.issued_at AS "issuedAt",
        p.verified_at AS "verifiedAt"
      FROM pi_telemetry_node_keys k
      LEFT JOIN LATERAL (
        SELECT received_at, issued_at, verified_at
        FROM pi_telemetry_packets
        WHERE node_id = k.node_id
          AND key_id = k.key_id
          AND owner_id IS NOT DISTINCT FROM k.owner_id
          AND accepted = TRUE
          AND crypto_status = 'verified'
        ORDER BY received_at DESC, id DESC
        LIMIT 1
      ) p ON TRUE
      WHERE k.owner_id IS NOT NULL AND k.algorithm = 'Ed25519'
        AND k.status = 'active'
    `);
    const openRows = await client.query<OpenIncidentSnapshot>(`
      SELECT i.id, i.owner_id AS "ownerId", i.node_key_id AS "keyRef", i.key_id AS "keyId",
             CASE WHEN k.status = 'revoked' THEN 'revoked' ELSE k.status END AS status
      FROM pi_telemetry_incidents i
      LEFT JOIN pi_telemetry_node_keys k
        ON k.owner_id = i.owner_id AND k.key_id = i.node_key_id
      WHERE i.status = 'open'
    `);
    const transitions = planPiTelemetryIncidentTransitions(
      capturedAt,
      keyRows.rows,
      openRows.rows,
    );

    for (const transition of transitions) {
      if (transition.kind === "open") {
        await client.query(`
          INSERT INTO pi_telemetry_incidents
            (owner_id, node_id, node_key_id, key_id, status, reason, opened_at, last_verified_at)
          VALUES ($1, $2, $3, $4, 'open', 'signed_receipt_stale', $5, $6)
          ON CONFLICT (owner_id, node_key_id) WHERE status = 'open' DO NOTHING
        `, [
          transition.ownerId,
          transition.nodeId,
          transition.keyRef,
          transition.keyId,
          capturedAt,
          transition.verifiedAt ?? null,
        ]);
      } else if (transition.kind === "recover") {
        await client.query(`
          UPDATE pi_telemetry_incidents
          SET status = 'recovered', recovered_at = $2, last_verified_at = $3
          WHERE id = $1 AND status = 'open'
        `, [transition.incidentId, capturedAt, transition.verifiedAt ?? null]);
      } else {
        await client.query(`
          UPDATE pi_telemetry_incidents
          SET status = 'retired', retired_at = $2
          WHERE id = $1 AND status = 'open'
        `, [transition.incidentId, capturedAt]);
      }
    }
    // Update the monitor watermark in the same transaction as the episodes.
    // A failed tick must never make an old incident snapshot appear evaluated.
    await client.query(`
      INSERT INTO pi_telemetry_incident_monitor_state (singleton, last_success_at)
      VALUES (TRUE, $1)
      ON CONFLICT (singleton) DO UPDATE SET last_success_at = EXCLUDED.last_success_at
    `, [capturedAt]);
    await client.query("COMMIT");
    transactionStarted = false;
    return { ran: true, transitions: transitions.length };
  } catch (error) {
    if (transactionStarted) {
      const rollbackClient = client;
      if (rollbackClient) {
        try { await rollbackClient.query("ROLLBACK"); } catch { /* retain the original database error */ }
      }
    }
    throw error;
  } finally {
    client?.release();
    localTickInflight = false;
  }
}

let tickTimer: NodeJS.Timeout | null = null;

async function safeTick(): Promise<void> {
  try {
    await runPiTelemetryIncidentTick();
  } catch (error) {
    // This monitoring plane is deliberately isolated from API boot and request handling.
    console.warn("[pi-telemetry-incidents] tick unavailable; will retry:", error);
  }
}

export function startPiTelemetryIncidentScheduler(): void {
  if (tickTimer) return;
  backgroundNow(safeTick);
  tickTimer = backgroundInterval(safeTick, 60_000);
  tickTimer.unref?.();
}

export function stopPiTelemetryIncidentScheduler(): void {
  if (tickTimer) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
}

export type PiTelemetryIncidentAlert = {
  id: number;
  nodeId: string;
  keyId: string;
  status: IncidentStatus;
  openedAt: Date | string;
  lastVerifiedAt: Date | string | null;
  recoveredAt: Date | string | null;
  reason: "signed_receipt_stale";
};