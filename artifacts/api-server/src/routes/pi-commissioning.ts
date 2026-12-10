import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * SovereignPi fleet commissioning.
 *
 * This route deliberately has no dependency on a volatile process-local
 * process-local registry).  The accepted pi_telemetry_packets table is the
 * evidence source for node presence; node_id is always returned as the
 * reported identifier and is never treated as proof of identity.
 */
import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import crypto from "node:crypto";
import { makePiInstallerToken } from "../services/piInstallerToken.js";
import { isEmailConfigured, sendEmail } from "../emailService.js";

export const COMMISSIONING_STALE_MS = 150_000;
export const COMMISSIONING_STATES = [
  "NOT_COMMISSIONED",
  "INSTALLER_ISSUED",
  "TELEMETRY_ACCEPTED",
  "LIVE",
  "STALE",
  "ACTION_REQUIRED",
] as const;
export type CommissioningState = (typeof COMMISSIONING_STATES)[number];

export type CanonicalFleetRole = {
  role: string;
  name: string;
  installerTarget: string;
  receiptType: string;
};

/** The only fleet cardinality used by commissioning. */
export const CANONICAL_FLEET_ROLES: readonly CanonicalFleetRole[] = [
  { role: "harvest-pi", name: "FPE-HARVEST-Pi", installerTarget: "fpe-harvest-pi", receiptType: "FPEH-CR" },
  { role: "hub-pi", name: "GP-HUB-Pi Pro", installerTarget: "gp-hub-pi", receiptType: "GHUB-CR" },
  { role: "mint-pi", name: "MINT-Pi Industrial", installerTarget: "mint-pi", receiptType: "MNTX-CR" },
  { role: "pentest-pi", name: "PenTest-Pi Elite", installerTarget: "pentest-pi-elite", receiptType: "PTEX-CR" },
  { role: "pcmsignal-pi", name: "PCM-SIGNAL-Pi", installerTarget: "pcm-signal-pi", receiptType: "PCMS-CR" },
  { role: "postquantum-pi", name: "PostQuantum-Pi", installerTarget: "postquantum-pi", receiptType: "PQPI-CR" },
  { role: "cmmc-pi", name: "CMMC-Pi", installerTarget: "cmmc-pi", receiptType: "CCPI-CR" },
] as const;

const roleByName = new Map<string, CanonicalFleetRole>(
  CANONICAL_FLEET_ROLES.flatMap((role) => [
    [role.role, role],
    [role.role.replace(/-pi$/, ""), role],
  ]),
);
const router = Router();
let bootstrapPromise: Promise<void> | null = null;
let monitorRunning = false;

type PacketEvidence = {
  id: number;
  reportedNodeId: string;
  receivedAt: string;
  receiptType: string;
  payload: Record<string, unknown>;
};
type RecordRow = {
  role: string;
  installer_target: string;
  installer_issued_at: string | null;
  installer_issued_by: string | null;
  state: CommissioningState;
  first_telemetry_at: string | null;
  last_telemetry_at: string | null;
  last_receipt_id: number | null;
  last_reported_node_id: string | null;
  state_changed_at: string;
};

/**
 * Runtime bootstrap is intentionally idempotent and is safe to call from a
 * request as well as from the non-blocking startup hook below.
 */
export async function ensurePiCommissioningTables(): Promise<void> {
  if (!bootstrapPromise) {
    bootstrapPromise = pool.query(`
      CREATE TABLE IF NOT EXISTS sovereign_pi_commissioning_records (
        role                 TEXT PRIMARY KEY,
        installer_target     TEXT NOT NULL,
        installer_issued_at  TIMESTAMPTZ,
        installer_issued_by  TEXT,
        state                TEXT NOT NULL DEFAULT 'NOT_COMMISSIONED',
        first_telemetry_at   TIMESTAMPTZ,
        last_telemetry_at    TIMESTAMPTZ,
        last_receipt_id      INTEGER,
        last_reported_node_id TEXT,
        state_changed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS sovereign_pi_commissioning_events (
        id                 BIGSERIAL PRIMARY KEY,
        role               TEXT NOT NULL,
        event_type         TEXT NOT NULL,
        from_state         TEXT,
        to_state           TEXT,
        reported_node_id   TEXT,
        receipt_id         INTEGER,
        metadata            JSONB NOT NULL DEFAULT '{}',
        event_key          TEXT NOT NULL UNIQUE,
        occurred_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS sovereign_pi_commissioning_alerts (
        id                 BIGSERIAL PRIMARY KEY,
        role               TEXT NOT NULL,
        alert_key          TEXT NOT NULL UNIQUE,
        alert_type         TEXT NOT NULL,
        severity            TEXT NOT NULL,
        message             TEXT NOT NULL,
        reported_node_id   TEXT,
        observed_at        TIMESTAMPTZ,
        resolved_at        TIMESTAMPTZ,
         notified_at        TIMESTAMPTZ,
         notification_error TEXT,
        created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
       ALTER TABLE sovereign_pi_commissioning_alerts
         ADD COLUMN IF NOT EXISTS notified_at TIMESTAMPTZ;
       ALTER TABLE sovereign_pi_commissioning_alerts
         ADD COLUMN IF NOT EXISTS notification_error TEXT;
      CREATE INDEX IF NOT EXISTS idx_spc_events_role_time
        ON sovereign_pi_commissioning_events(role, occurred_at DESC);
      CREATE INDEX IF NOT EXISTS idx_spc_alerts_role_time
        ON sovereign_pi_commissioning_alerts(role, created_at DESC);
    `).then(async () => {
      for (const role of CANONICAL_FLEET_ROLES) {
        await pool.query(
          `INSERT INTO sovereign_pi_commissioning_records (role, installer_target)
           VALUES ($1, $2) ON CONFLICT (role) DO NOTHING`,
          [role.role, role.installerTarget],
        );
      }
    }).catch((error) => {
      bootstrapPromise = null;
      throw error;
    });
  }
  await bootstrapPromise;
}

function canonicalRole(value: string): CanonicalFleetRole | undefined {
  return roleByName.get(value.trim().toLowerCase());
}

function payloadNeedsAction(payload: Record<string, unknown>): boolean {
  if (payload.actionRequired === true || payload.action_required === true) return true;
  const status = payload.healthStatus ?? payload.health_status ?? payload.status;
  return typeof status === "string" && ["action_required", "error", "failed", "critical"].includes(status.toLowerCase());
}

export function deriveCommissioningState(
  record: Pick<RecordRow, "state" | "installer_issued_at" | "first_telemetry_at" | "last_receipt_id">,
  packet: PacketEvidence | null,
  now = Date.now(),
): CommissioningState {
  if (!packet) return record.installer_issued_at ? "INSTALLER_ISSUED" : "NOT_COMMISSIONED";
  if (record.first_telemetry_at === null || record.last_receipt_id === null) return "TELEMETRY_ACCEPTED";
  const age = now - new Date(packet.receivedAt).getTime();
  if (!Number.isFinite(age) || age > COMMISSIONING_STALE_MS) return "STALE";
  return payloadNeedsAction(packet.payload) ? "ACTION_REQUIRED" : "LIVE";
}

async function latestPackets(): Promise<Map<string, PacketEvidence>> {
  const receiptTypes = CANONICAL_FLEET_ROLES.map((role) => role.receiptType);
  const result = await pool.query<{
    id: number;
    node_id: string;
    received_at: string;
    receipt_type: string;
    payload: Record<string, unknown>;
  }>(
    `SELECT DISTINCT ON (p.payload->>'receiptType')
       p.id, p.node_id, p.received_at, p.payload->>'receiptType' AS receipt_type, p.payload
     FROM pi_telemetry_packets p
     WHERE p.accepted = TRUE AND p.payload->>'receiptType' = ANY($1::text[])
     ORDER BY p.payload->>'receiptType', p.received_at DESC, p.id DESC`,
    [receiptTypes],
  );
  const packets = new Map<string, PacketEvidence>();
  for (const row of result.rows) {
    packets.set(row.receipt_type, {
      id: row.id,
      reportedNodeId: row.node_id,
      receivedAt: row.received_at,
      receiptType: row.receipt_type,
      payload: row.payload ?? {},
    });
  }
  return packets;
}

async function commissioningRows(): Promise<RecordRow[]> {
  const result = await pool.query<RecordRow>(
    `SELECT role, installer_target, installer_issued_at, installer_issued_by,
            state, first_telemetry_at, last_telemetry_at, last_receipt_id,
            last_reported_node_id, state_changed_at
     FROM sovereign_pi_commissioning_records
     ORDER BY role ASC`,
  );
  return result.rows;
}

async function recordEvent(input: {
  role: string;
  eventType: string;
  fromState?: CommissioningState | null;
  toState?: CommissioningState | null;
  packet?: PacketEvidence | null;
  metadata?: Record<string, unknown>;
  eventKey: string;
}): Promise<void> {
  await pool.query(
    `INSERT INTO sovereign_pi_commissioning_events
       (role, event_type, from_state, to_state, reported_node_id, receipt_id, metadata, event_key)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (event_key) DO NOTHING`,
    [
      input.role,
      input.eventType,
      input.fromState ?? null,
      input.toState ?? null,
      input.packet?.reportedNodeId ?? null,
      input.packet?.id ?? null,
      JSON.stringify(input.metadata ?? {}),
      input.eventKey,
    ],
  );
}

async function recordAlert(input: {
  role: string;
  alertKey: string;
  alertType: string;
  severity: string;
  message: string;
  packet: PacketEvidence;
}): Promise<void> {
  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO sovereign_pi_commissioning_alerts
       (role, alert_key, alert_type, severity, message, reported_node_id, observed_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (alert_key) DO NOTHING
     RETURNING id`,
    [input.role, input.alertKey, input.alertType, input.severity, input.message, input.packet.reportedNodeId, input.packet.receivedAt],
  );
  const alertId = inserted.rows[0]?.id;
  const recipient = process.env.PI_FLEET_ALERT_EMAIL?.trim();
  if (!alertId || !recipient || !isEmailConfigured()) return;
  try {
    const safe = (value: string) => value.replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character] ?? character);
    await sendEmail({
      to: recipient,
      subject: `[SovereignPi] ${input.severity.toUpperCase()}: ${input.role}`,
      text: `${input.message}\nRole: ${input.role}\nReported ID: ${input.packet.reportedNodeId}\nObserved: ${input.packet.receivedAt}`,
      html: `<p>${safe(input.message)}</p><dl><dt>Role</dt><dd>${safe(input.role)}</dd><dt>Reported ID</dt><dd>${safe(input.packet.reportedNodeId)}</dd><dt>Observed</dt><dd>${safe(input.packet.receivedAt)}</dd></dl>`,
    });
    await pool.query(
      `UPDATE sovereign_pi_commissioning_alerts SET notified_at = NOW(), notification_error = NULL WHERE id = $1`,
      [alertId],
    );
  } catch (error) {
    await pool.query(
      `UPDATE sovereign_pi_commissioning_alerts SET notification_error = $2 WHERE id = $1`,
      [alertId, error instanceof Error ? error.message.slice(0, 500) : "notification_failed"],
    ).catch(() => undefined);
  }
}

/**
 * Reconciles durable records with accepted durable packets. Updates are
 * conditional and event/alert keys are unique, so repeated sweeps are safe.
 */
export async function runPiCommissioningHealthSweep(): Promise<{
  checkedAt: string;
  statuses: CommissioningFleetStatus[];
}> {
  await ensurePiCommissioningTables();
  const [rows, packets] = await Promise.all([commissioningRows(), latestPackets()]);
  const now = new Date();
  for (const record of rows) {
    const role = roleByName.get(record.role);
    if (!role) continue;
    const packet = packets.get(role.receiptType) ?? null;
    const nextState = deriveCommissioningState(record, packet, now.getTime());
    const firstPacket = packet && record.last_receipt_id === null;
    const changed = record.state !== nextState;
    if (firstPacket) {
      await recordEvent({
        role: role.role,
        eventType: "telemetry_accepted",
        fromState: record.state,
        toState: "TELEMETRY_ACCEPTED",
        packet,
        eventKey: `telemetry-accepted:${role.role}:${packet.id}`,
      });
    }
    if (changed) {
      const eventType = nextState === "STALE"
        ? "stale"
        : nextState === "LIVE" && (record.state === "STALE" || record.state === "ACTION_REQUIRED")
          ? "recovered"
          : "state_changed";
      await recordEvent({
        role: role.role,
        eventType,
        fromState: record.state,
        toState: nextState,
        packet,
        eventKey: `state:${role.role}:${record.state}:${nextState}:${packet?.id ?? "none"}`,
      });
      if (nextState === "STALE" && packet) {
        await recordAlert({
          role: role.role,
          alertKey: `stale:${role.role}:${packet.id}`,
          alertType: "stale",
          severity: "warning",
          message: "No accepted telemetry packet within the 150-second freshness window.",
          packet,
        });
      }
      if (nextState === "ACTION_REQUIRED" && packet) {
        await recordAlert({
          role: role.role,
          alertKey: `action-required:${role.role}:${packet.id}`,
          alertType: "action_required",
          severity: "critical",
          message: "Accepted telemetry reports that operator action is required.",
          packet,
        });
      }
      if (nextState === "LIVE" && (record.state === "STALE" || record.state === "ACTION_REQUIRED")) {
        await pool.query(
          `UPDATE sovereign_pi_commissioning_alerts
           SET resolved_at = COALESCE(resolved_at, NOW())
           WHERE role = $1 AND alert_type IN ('stale', 'action_required') AND resolved_at IS NULL`,
          [role.role],
        );
      }
    }
    await pool.query(
      `UPDATE sovereign_pi_commissioning_records
       SET state = $2,
           first_telemetry_at = COALESCE(first_telemetry_at, CASE WHEN $3::boolean THEN $4 ELSE NULL END),
           last_telemetry_at = CASE WHEN $5::boolean THEN $4 ELSE last_telemetry_at END,
           last_receipt_id = CASE WHEN $5::boolean THEN $6 ELSE last_receipt_id END,
           last_reported_node_id = CASE WHEN $5::boolean THEN $7 ELSE last_reported_node_id END,
           state_changed_at = CASE WHEN $8::boolean THEN NOW() ELSE state_changed_at END,
           updated_at = NOW()
       WHERE role = $1`,
      [
        role.role,
        nextState,
        Boolean(firstPacket),
        packet?.receivedAt ?? null,
        Boolean(packet),
        packet?.id ?? null,
        packet?.reportedNodeId ?? null,
        changed || Boolean(firstPacket),
      ],
    );
  }
  return { checkedAt: now.toISOString(), statuses: await buildFleetStatus() };
}

export type CommissioningFleetStatus = {
  role: string;
  name: string;
  installerTarget: string;
  state: CommissioningState;
  installerIssuedAt: string | null;
  firstTelemetryAt: string | null;
  lastTelemetryAt: string | null;
  reportedNodeId: string | null;
  receiptType: string;
  telemetryAccepted: boolean;
};

async function buildFleetStatus(): Promise<CommissioningFleetStatus[]> {
  const [rows, packets] = await Promise.all([commissioningRows(), latestPackets()]);
  const byRole = new Map(rows.map((row) => [row.role, row]));
  return CANONICAL_FLEET_ROLES.map((role) => {
    const row = byRole.get(role.role);
    const packet = packets.get(role.receiptType) ?? null;
    const state = row ? deriveCommissioningState(row, packet) : "NOT_COMMISSIONED";
    return {
      role: role.role,
      name: role.name,
      installerTarget: role.installerTarget,
      state,
      installerIssuedAt: row?.installer_issued_at ?? null,
      firstTelemetryAt: row?.first_telemetry_at ?? null,
      lastTelemetryAt: packet?.receivedAt ?? row?.last_telemetry_at ?? null,
      reportedNodeId: packet?.reportedNodeId ?? row?.last_reported_node_id ?? null,
      receiptType: role.receiptType,
      telemetryAccepted: packet !== null,
    };
  });
}

async function buildFleetEvents(): Promise<unknown[]> {
  const result = await pool.query(
    `SELECT role, event_type AS "eventType", from_state AS "fromState",
            to_state AS "toState", reported_node_id AS "reportedNodeId",
            receipt_id AS "receiptId", occurred_at AS "occurredAt"
     FROM sovereign_pi_commissioning_events
     ORDER BY occurred_at ASC, id ASC`,
  );
  return result.rows;
}

export function jsonReport(statuses: CommissioningFleetStatus[], events: unknown[]): object {
  return {
    reportVersion: "sovereign-pi-commissioning-v1",
    roles: statuses,
    events,
  };
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

export function csvReport(statuses: CommissioningFleetStatus[]): string {
  const headers = [
    "role", "name", "installerTarget", "state", "installerIssuedAt",
    "firstTelemetryAt", "lastTelemetryAt", "reportedNodeId", "receiptType", "telemetryAccepted",
  ];
  const lines = [headers.join(",")];
  for (const status of statuses) {
    lines.push(headers.map((header) => csvCell(status[header as keyof CommissioningFleetStatus])).join(","));
  }
  return `${lines.join("\n")}\n`;
}

async function fullFleetResponse(): Promise<{ statuses: CommissioningFleetStatus[]; events: unknown[] }> {
  await ensurePiCommissioningTables();
  const statuses = await buildFleetStatus();
  const events = await buildFleetEvents();
  return { statuses, events };
}

// All commissioning reads and writes are admin-only. The outer index router
// also has the normal authenticated protectedRouter wall.
router.use("/pi-commissioning", requireAuth, requireAdmin);

router.get("/pi-commissioning", async (_req: Request, res: Response) => {
  try {
    const fleet = await fullFleetResponse();
    res.json({ ok: true, fleet: fleet.statuses, events: fleet.events });
  } catch {
    res.status(503).json({ ok: false, error: "commissioning_unavailable" });
  }
});

router.get("/pi-commissioning/fleet", async (_req: Request, res: Response) => {
  try {
    await ensurePiCommissioningTables();
    res.json({ ok: true, fleet: await buildFleetStatus() });
  } catch {
    res.status(503).json({ ok: false, error: "commissioning_unavailable" });
  }
});

router.get("/pi-commissioning/status", async (_req: Request, res: Response) => {
  try {
    await ensurePiCommissioningTables();
    res.json({ ok: true, fleet: await buildFleetStatus() });
  } catch {
    res.status(503).json({ ok: false, error: "commissioning_unavailable" });
  }
});

router.get("/pi-commissioning/fleet/status", async (_req: Request, res: Response) => {
  try {
    await ensurePiCommissioningTables();
    res.json({ ok: true, fleet: await buildFleetStatus() });
  } catch {
    res.status(503).json({ ok: false, error: "commissioning_unavailable" });
  }
});

router.get("/pi-commissioning/events", async (_req: Request, res: Response) => {
  try {
    await ensurePiCommissioningTables();
    res.json({ ok: true, events: await buildFleetEvents() });
  } catch {
    res.status(503).json({ ok: false, error: "commissioning_unavailable" });
  }
});

router.get("/pi-commissioning/fleet/events", async (_req: Request, res: Response) => {
  try {
    await ensurePiCommissioningTables();
    res.json({ ok: true, events: await buildFleetEvents() });
  } catch {
    res.status(503).json({ ok: false, error: "commissioning_unavailable" });
  }
});

router.get("/pi-commissioning/alerts", async (_req: Request, res: Response) => {
  try {
    await ensurePiCommissioningTables();
    const result = await pool.query(
      `SELECT role, alert_type AS "alertType", severity, message,
              reported_node_id AS "reportedNodeId", observed_at AS "observedAt",
              resolved_at AS "resolvedAt"
       FROM sovereign_pi_commissioning_alerts
       ORDER BY created_at ASC, id ASC`,
    );
    res.json({ ok: true, alerts: result.rows });
  } catch {
    res.status(503).json({ ok: false, error: "commissioning_unavailable" });
  }
});

router.post("/pi-commissioning/health-sweep", async (_req: Request, res: Response) => {
  try {
    const sweep = await runPiCommissioningHealthSweep();
    res.json({ ok: true, ...sweep });
  } catch {
    res.status(503).json({ ok: false, error: "commissioning_sweep_unavailable" });
  }
});

router.post("/pi-commissioning/:role/installer", async (req: Request, res: Response) => {
  const requestedRole = Array.isArray(req.params.role) ? req.params.role[0] : req.params.role;
  const role = canonicalRole(requestedRole);
  if (!role) {
    res.status(404).json({ ok: false, error: "canonical_role_not_found" });
    return;
  }
  try {
    await ensurePiCommissioningTables();
    const issuedAt = new Date().toISOString();
    const issuedBy = (req as Request & { verifiedEmail?: string }).verifiedEmail ?? "admin";
    const issuanceId = crypto.randomUUID();
    await pool.query(
      `UPDATE sovereign_pi_commissioning_records
       SET installer_issued_at = $2, installer_issued_by = $3,
           installer_target = $4, state = CASE
             WHEN first_telemetry_at IS NULL THEN 'INSTALLER_ISSUED' ELSE state END,
           state_changed_at = CASE
             WHEN first_telemetry_at IS NULL AND state = 'NOT_COMMISSIONED' THEN NOW()
             ELSE state_changed_at END,
           updated_at = NOW()
       WHERE role = $1`,
      [role.role, issuedAt, issuedBy, role.installerTarget],
    );
    await recordEvent({
      role: role.role,
      eventType: "installer_issued",
      fromState: null,
      toState: "INSTALLER_ISSUED",
      metadata: { target: role.installerTarget, reissued: Boolean(req.body?.reissue) },
      eventKey: `installer-issued:${role.role}:${issuanceId}`,
    });
    const tokenResult = makePiInstallerToken(role.installerTarget);
    if (!tokenResult) {
      res.status(503).json({ ok: false, error: "installer_signing_unavailable" });
      return;
    }
    const proto = String(req.headers["x-forwarded-proto"] ?? req.protocol ?? "https");
    const host = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? "localhost");
    const scriptUrl = `${proto}://${host}/api/kojie/pi/script?target=${encodeURIComponent(role.installerTarget)}&token=${encodeURIComponent(tokenResult.token)}`;
    res.status(201).json({
      ok: true,
      installer: {
        role: role.role,
        target: role.installerTarget,
        scriptUrl,
        issuedAt,
        expiresAt: tokenResult.expiresAt,
        reissued: Boolean(req.body?.reissue),
      },
    });
  } catch {
    res.status(503).json({ ok: false, error: "installer_issuance_unavailable" });
  }
});

router.get("/pi-commissioning/report", async (req: Request, res: Response) => {
  try {
    const fleet = await fullFleetResponse();
    const format = String(req.query.format ?? "json").toLowerCase();
    if (format === "csv") {
      res.type("text/csv").send(csvReport(fleet.statuses));
      return;
    }
    if (format !== "json") {
      res.status(400).json({ ok: false, error: "format_must_be_json_or_csv" });
      return;
    }
    res.json({ ok: true, report: jsonReport(fleet.statuses, fleet.events) });
  } catch {
    res.status(503).json({ ok: false, error: "commissioning_report_unavailable" });
  }
});

// Runtime bootstrap and monitoring never participate in API startup. A failed
// database connection is retried on the next request/interval rather than
// becoming an unhandled rejection.
if (!CLOUD_PILOT_BUILD) void ensurePiCommissioningTables().catch(() => undefined);
import { backgroundInterval } from "../lib/applicationLifecycle.js";
const monitor = CLOUD_PILOT_BUILD ? null : backgroundInterval(() => {
  if (monitorRunning) return;
  monitorRunning = true;
  return runPiCommissioningHealthSweep()
    .catch(() => undefined)
    .finally(() => { monitorRunning = false; });
}, 30_000);
monitor?.unref();

export default router;