import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
import { Router, type Request, type Response } from "express";
import { clerkClient } from "@clerk/express";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import { isAdminEmail } from "@workspace/admin-emails";
import { pool } from "@workspace/db";
import { ensureDesktopTelemetryTables } from "./desktop-agent.js";
import { ensurePiTelemetryTables } from "./pi-telemetry.js";
import { whiteLabelRegistryReady } from "./white-label-registry.js";
import { recoverableReadiness } from "../lib/recoverableReadiness.js";
import { receiptSigningPayload } from "../services/pi-telemetry-evidence.js";

const router = Router();

type SourceKind = "desktop" | "cloud-edge" | "cloud-relay" | "cloud-hub";
type SourceStatus = "online" | "stale" | "offline" | "unknown";
type VerificationStatus = "verified" | "legacy" | "failed";

type WorkspacePartnerRow = {
  slug: string;
  name: string;
  abbrev: string;
  tagline: string;
  primary_color: string;
  secondary_color: string;
  bg_color: string;
  logo_svg: string | null;
  contact_email: string | null;
  status: string;
  pi_nodes: unknown;
  desktop_nodes: unknown;
};

type DesktopSourceRow = {
  node_id: string;
  hostname: string | null;
  platform: string | null;
  agent_version?: string | null;
  last_seen: Date | string | null;
  last_payload: unknown;
};

type DesktopWorkspaceStatusRow = {
  node_id: string;
  hostname: string | null;
  platform: string | null;
  agent_version: string | null;
  last_seen: Date | string | null;
  auth_mode: string | null;
  integrity_verified: boolean | null;
  credential_status: string | null;
  credential_created_at: Date | string | null;
  credential_last_used_at: Date | string | null;
};

type CloudSourceRow = {
  node_id: string;
  role: string;
  label: string;
  last_seen: Date | string | null;
  status: string;
};

type DesktopEventRow = {
  id: number;
  node_id: string;
  type: string;
  payload: unknown;
  crta_hash: string;
  prev_hash: string | null;
  invention: string | null;
  gp: number | null;
  ts: Date | string;
};

type CloudEventRow = {
  id: number;
  node_id: string;
  epoch_seq: string | number;
  payload: unknown;
  crta_hash: string | null;
  verified: boolean;
  accepted: boolean;
  crypto_status: string;
  received_at: Date | string;
};

type DesktopProofRow = DesktopEventRow;

type CloudProofRow = CloudEventRow & {
  receipt_version: number | null;
  key_id: string | null;
  issued_at: Date | string | null;
  prev_receipt_hash: string | null;
  signature: string | null;
  receipt_hash: string | null;
  crypto_error: string | null;
  verified_at: Date | string | null;
  public_key_pem: string | null;
  key_algorithm: string | null;
  key_status: string | null;
};

interface WorkspaceSource {
  id: string;
  label: string;
  sourceType: SourceKind;
  status: SourceStatus;
  lastSeen: string | null;
  platform?: string;
  role?: string;
  posture?: {
    firewallEnabled?: boolean;
    peerCount?: number;
    processCount?: number;
    adminCount?: number;
  };
}

interface WorkspaceEvent {
  id: string;
  sourceId: string;
  sourceLabel: string;
  sourceType: SourceKind;
  eventType: string;
  receivedAt: string;
  accepted: boolean;
  verificationStatus: VerificationStatus;
  receiptHash?: string;
  epochSequence?: number;
  summary: string;
  payload: Record<string, unknown>;
}

const membershipReady = recoverableReadiness(async () => { if (CLOUD_PILOT_BUILD) return;
  await whiteLabelRegistryReady;
  await pool.query(`
  CREATE TABLE IF NOT EXISTS white_label_workspace_members (
    id              SERIAL PRIMARY KEY,
    partner_slug    TEXT NOT NULL,
    clerk_user_id   TEXT,
    email           TEXT,
    role            TEXT NOT NULL DEFAULT 'viewer',
    status          TEXT NOT NULL DEFAULT 'active',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (clerk_user_id IS NOT NULL OR email IS NOT NULL)
  );
  CREATE UNIQUE INDEX IF NOT EXISTS uq_wl_workspace_member_user
    ON white_label_workspace_members (partner_slug, clerk_user_id)
    WHERE clerk_user_id IS NOT NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS uq_wl_workspace_member_email
    ON white_label_workspace_members (partner_slug, LOWER(email))
    WHERE email IS NOT NULL;
`);
});

function logRouteError(req: Request, error: unknown, message: string): void {
  const logger = (req as Request & {
    log?: { error: (context: object, message: string) => void };
  }).log;
  if (logger) logger.error({ err: error }, message);
}

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function asStringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function statusFromLastSeen(
  lastSeen: Date | string | null,
  onlineMs: number,
  staleMs: number,
): SourceStatus {
  const iso = toIso(lastSeen);
  if (!iso) return "unknown";
  const age = Date.now() - new Date(iso).getTime();
  if (age <= onlineMs) return "online";
  if (age <= staleMs) return "stale";
  return "offline";
}

export type DesktopWorkspaceState =
  | "online"
  | "stale"
  | "offline"
  | "unavailable"
  | "not-enrolled"
  | "not-ready";

/**
 * `last_seen` is the time this service accepted a receipt.  It intentionally
 * describes receipt freshness, not whether a local desktop GUI is running.
 */
export function desktopWorkspaceState(row: DesktopWorkspaceStatusRow): DesktopWorkspaceState {
  if (!row.credential_status || row.credential_status !== "active") return "not-enrolled";
  if (
    !row.last_seen
    || row.auth_mode !== "node-credential"
    || row.integrity_verified !== true
  ) {
    return "not-ready";
  }
  const freshnessState = statusFromLastSeen(row.last_seen, 7 * 60_000, 20 * 60_000);
  return freshnessState === "unknown" ? "not-ready" : freshnessState;
}

function receiptAgeMs(lastSeen: Date | string | null): number | null {
  const iso = toIso(lastSeen);
  if (!iso) return null;
  return Math.max(0, Date.now() - new Date(iso).getTime());
}

function cloudSourceKind(role: string): SourceKind {
  if (role === "relay") return "cloud-relay";
  if (role === "hub") return "cloud-hub";
  return "cloud-edge";
}

function verificationStatus(row: Pick<CloudEventRow, "accepted" | "verified" | "crypto_status">): VerificationStatus {
  if (row.verified && row.crypto_status === "verified") return "verified";
  if (!row.accepted || row.crypto_status === "failed") return "failed";
  return "legacy";
}

function desktopPosture(lastPayload: unknown): WorkspaceSource["posture"] {
  const payload = asRecord(lastPayload);
  const firewall = asRecord(payload.fw);
  const network = asRecord(payload.net);
  const process = asRecord(payload.proc);
  const admin = asRecord(payload.adm);
  const posture: NonNullable<WorkspaceSource["posture"]> = {};

  if (typeof firewall.enabled === "boolean") posture.firewallEnabled = firewall.enabled;
  const peerCount = asNumber(network.peerCount);
  if (peerCount !== undefined) posture.peerCount = peerCount;
  const processCount = asNumber(process.count);
  if (processCount !== undefined) posture.processCount = processCount;
  const adminCount = asNumber(admin.adminCount);
  if (adminCount !== undefined) posture.adminCount = adminCount;

  return posture;
}

function desktopSummary(row: DesktopEventRow): string {
  if (row.type === "boot") return "Sovereign Desktop boot attestation received";
  const payload = asRecord(row.payload);
  const firewall = asRecord(payload.fw);
  const network = asRecord(payload.net);
  const process = asRecord(payload.proc);
  const details: string[] = [];
  if (typeof firewall.enabled === "boolean") {
    details.push(`firewall ${firewall.enabled ? "enabled" : "not confirmed"}`);
  }
  if (typeof network.peerCount === "number") details.push(`${network.peerCount} network peers`);
  if (typeof process.count === "number") details.push(`${process.count} processes observed`);
  return details.length > 0
    ? `Desktop posture: ${details.join(", ")}`
    : "Sovereign Desktop telemetry received";
}

function cloudSummary(row: CloudEventRow, label: string): string {
  const payload = asRecord(row.payload);
  const suppliedSummary = payload.summary;
  if (typeof suppliedSummary === "string" && suppliedSummary.trim()) {
    return suppliedSummary.trim().slice(0, 240);
  }
  return `${label} telemetry packet ${Number(row.epoch_seq) || row.epoch_seq} received`;
}

async function clerkIdentity(req: Request): Promise<{
  userId: string;
  email: string | null;
  emailVerified: boolean;
  providerUnavailable?: boolean;
} | null> {
  // Native Hub requests may deliberately bypass optional Clerk decoration.
  // They are not cloud workspace identities and must receive an ordinary denial.
  let auth: ReturnType<typeof getAuth>;
  try { auth = getAuth(req); } catch { return null; }
  // Only Clerk's verified auth context establishes the actor. User IDs copied
  // from arbitrary session claims are not a fallback identity source.
  const userId = auth.userId;
  if (!userId) return null;

  try {
    const user = await clerkClient.users.getUser(userId);
    const primary = user.emailAddresses.find((item) => item.id === user.primaryEmailAddressId)
      ?? user.emailAddresses[0];
    const emailVerified = primary?.verification?.status === "verified";
    const email = emailVerified ? primary?.emailAddress?.trim().toLowerCase() ?? null : null;
    return { userId, email, emailVerified };
  } catch {
    return { userId, email: null, emailVerified: false, providerUnavailable: true };
  }
}

async function loadPartner(slug: string): Promise<WorkspacePartnerRow | null> {
  await whiteLabelRegistryReady;
  const result = await pool.query<WorkspacePartnerRow>(
    `SELECT slug, name, abbrev, tagline, primary_color, secondary_color, bg_color,
            logo_svg, contact_email, status, pi_nodes, desktop_nodes
     FROM white_label_partners
     WHERE slug = $1 AND status IN ('active', 'onboarding')`,
    [slug],
  );
  return result.rows[0] ?? null;
}

async function authorizeWorkspace(
  req: Request,
  res: Response,
  slug: string,
): Promise<{
  partner: WorkspacePartnerRow;
  identity: { userId: string; email: string | null };
  role: string;
} | null> {
  res.setHeader("Cache-Control", "private, no-store");
  const identity = await clerkIdentity(req);
  if (!identity) {
    res.status(401).json({ error: "authentication_required" });
    return null;
  }
  if (identity.providerUnavailable) {
    res.status(503).json({ error: "workspace_identity_service_unavailable" });
    return null;
  }

  const partner = await loadPartner(slug);
  if (!partner) {
    res.status(404).json({ error: "workspace_not_found" });
    return null;
  }

  await membershipReady;
  const member = await pool.query<{ allowed: boolean; role: string }>(
    `SELECT TRUE AS allowed, role
     FROM white_label_workspace_members
     WHERE partner_slug = $1
       AND status = 'active'
       AND (
         clerk_user_id = $2
         OR ($3::text IS NOT NULL AND LOWER(email) = $3)
       )
     LIMIT 1`,
    [slug, identity.userId, identity.email],
  );
  if (!member.rows[0]?.allowed) {
    res.status(403).json({ error: "workspace_access_required" });
    return null;
  }

  return { partner, identity, role: member.rows[0].role };
}

// Shared by workspace-scoped operational routes (including HCC). The callback
// resolves the workspace from server-owned registry data and requires an
// active workspace membership for the verified Clerk user. A global
// platform-admin email does not bypass workspace membership.
export const requireWorkspaceAccess = authorizeWorkspace;

function workspaceBrand(partner: WorkspacePartnerRow) {
  return {
    slug: partner.slug,
    name: partner.name,
    abbrev: partner.abbrev,
    tagline: partner.tagline,
    primaryColor: partner.primary_color,
    secondaryColor: partner.secondary_color,
    backgroundColor: partner.bg_color,
    logoSvg: partner.logo_svg,
  };
}

/**
 * Application-facing Desktop Agent view.  Node assignment is derived only
 * from the server-owned white-label registry, never an agent-provided field.
 * Receipt freshness is deliberately not presented as proof of a running GUI.
 */
router.get("/white-label-workspaces/:slug/desktop-status", async (req: Request, res: Response): Promise<void> => {
  const slug = firstParam(req.params.slug);
  try {
    const access = await authorizeWorkspace(req, res, slug);
    if (!access) return;

    const assignedNodeIds = asStringList(access.partner.desktop_nodes);
    if (assignedNodeIds.length === 0) {
      res.json({
        format: "white-label-desktop-status/v1",
        workspace: workspaceBrand(access.partner),
        generatedAt: new Date().toISOString(),
        summary: { assignedNodeCount: 0, onlineCount: 0, staleCount: 0, offlineCount: 0, unavailableCount: 0 },
        nodes: [],
        errors: [],
      });
      return;
    }

    try {
      await ensureDesktopTelemetryTables();
      const result = await pool.query<DesktopWorkspaceStatusRow>(
        `SELECT assigned.node_id,
                agent.hostname, agent.platform, agent.agent_version, agent.last_seen,
                agent.auth_mode, agent.integrity_verified,
                credential.status AS credential_status,
                credential.created_at AS credential_created_at,
                credential.last_used_at AS credential_last_used_at
         FROM unnest($1::text[]) AS assigned(node_id)
         LEFT JOIN desktop_agents AS agent ON agent.node_id = assigned.node_id
         LEFT JOIN desktop_agent_credentials AS credential ON credential.node_id = assigned.node_id
         ORDER BY assigned.node_id`,
        [assignedNodeIds],
      );
      const nodes = result.rows.map((row) => {
        const state = desktopWorkspaceState(row);
        const lastReceiptAt = toIso(row.last_seen);
        const enrolled = row.credential_status === "active";
        const acceptedAuthenticatedReceipt = row.auth_mode === "node-credential"
          && row.integrity_verified === true;
        return {
          source: {
            kind: "desktop-agent",
            nodeId: row.node_id,
            assignment: "white-label-registry",
            hostname: row.hostname,
            platform: row.platform,
            agentVersion: row.agent_version,
          },
          state,
          freshness: {
            observedAt: new Date().toISOString(),
            lastAcceptedReceiptAt: lastReceiptAt,
            ageMs: receiptAgeMs(row.last_seen),
            meaning: "Server receipt freshness only; it does not prove a desktop GUI is currently running.",
          },
          enrollment: {
            enrolled,
            credentialStatus: row.credential_status,
            enrolledAt: toIso(row.credential_created_at),
            credentialLastUsedAt: toIso(row.credential_last_used_at),
          },
          runtime: {
            ready: state === "online" || state === "stale" || state === "offline",
            evidence: acceptedAuthenticatedReceipt ? "accepted_authenticated_receipt" : "no_accepted_authenticated_receipt",
            guiRunning: "not-asserted",
          },
          integrity: {
            agentRecordPresent: row.auth_mode !== null,
            authenticatedIngestion: acceptedAuthenticatedReceipt,
            authMode: row.auth_mode,
            receiptIntegrityVerified: row.integrity_verified === true,
          },
        };
      });
      res.json({
        format: "white-label-desktop-status/v1",
        workspace: workspaceBrand(access.partner),
        generatedAt: new Date().toISOString(),
        summary: {
          assignedNodeCount: nodes.length,
          onlineCount: nodes.filter((node) => node.state === "online").length,
          staleCount: nodes.filter((node) => node.state === "stale").length,
          offlineCount: nodes.filter((node) => node.state === "offline").length,
          unavailableCount: 0,
        },
        nodes,
        errors: [],
      });
    } catch (error) {
      logRouteError(req, error, "white-label desktop status query failed");
      const nodes = assignedNodeIds.map((nodeId) => ({
        source: { kind: "desktop-agent", nodeId, assignment: "white-label-registry" },
        state: "unavailable" as const,
        freshness: {
          observedAt: new Date().toISOString(),
          lastAcceptedReceiptAt: null,
          ageMs: null,
          meaning: "Desktop status data is temporarily unavailable; no runtime assertion can be made.",
        },
        enrollment: { enrolled: null, credentialStatus: null, enrolledAt: null, credentialLastUsedAt: null },
        runtime: { ready: null, evidence: "status_data_unavailable", guiRunning: "not-asserted" },
        integrity: { agentRecordPresent: null, authenticatedIngestion: null, authMode: null, receiptIntegrityVerified: null },
      }));
      res.status(503).json({
        format: "white-label-desktop-status/v1",
        workspace: workspaceBrand(access.partner),
        generatedAt: new Date().toISOString(),
        summary: { assignedNodeCount: nodes.length, onlineCount: 0, staleCount: 0, offlineCount: 0, unavailableCount: nodes.length },
        nodes,
        errors: [{ source: "desktop", message: "Sovereign Desktop status is temporarily unavailable." }],
      });
    }
  } catch (error) {
    logRouteError(req, error, "white-label desktop workspace status failed");
    res.status(500).json({ error: "workspace_desktop_status_unavailable" });
  }
});

router.get("/white-label-workspaces/:slug/telemetry", async (req: Request, res: Response): Promise<void> => {
  const slug = firstParam(req.params.slug);
  const requestedLimit = Number.parseInt(String(req.query.limit ?? "40"), 10);
  const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 100) : 40;

  try {
    const access = await authorizeWorkspace(req, res, slug);
    if (!access) return;

    const [desktopBootstrap, cloudBootstrap] = await Promise.allSettled([
      ensureDesktopTelemetryTables(),
      ensurePiTelemetryTables(),
    ]);

    const desktopNodeIds = asStringList(access.partner.desktop_nodes);
    const cloudNodeIds = asStringList(access.partner.pi_nodes);
    const queryResults = await Promise.allSettled([
      desktopNodeIds.length > 0
        ? desktopBootstrap.status === "fulfilled"
          ? pool.query<DesktopSourceRow>(
          `SELECT node_id, hostname, platform, last_seen, last_payload
           FROM desktop_agents
           WHERE node_id = ANY($1::text[])
             AND integrity_verified = TRUE
             AND auth_mode = 'node-credential'
           ORDER BY last_seen DESC NULLS LAST`,
          [desktopNodeIds],
          )
          : Promise.reject(desktopBootstrap.reason)
        : Promise.resolve({ rows: [] as DesktopSourceRow[] }),
      cloudNodeIds.length > 0
        ? cloudBootstrap.status === "fulfilled"
          ? pool.query<CloudSourceRow>(
          `SELECT node_id, role, label, last_seen, status
           FROM pi_telemetry_nodes
           WHERE node_id = ANY($1::text[])
           ORDER BY last_seen DESC NULLS LAST`,
          [cloudNodeIds],
          )
          : Promise.reject(cloudBootstrap.reason)
        : Promise.resolve({ rows: [] as CloudSourceRow[] }),
      desktopNodeIds.length > 0
        ? desktopBootstrap.status === "fulfilled"
          ? pool.query<DesktopEventRow>(
          `SELECT id, node_id, type, payload, crta_hash, prev_hash, invention, gp, ts
           FROM desktop_telemetry
           WHERE node_id = ANY($1::text[])
             AND integrity_verified = TRUE
             AND auth_mode = 'node-credential'
           ORDER BY ts DESC
           LIMIT $2`,
          [desktopNodeIds, limit],
          )
          : Promise.reject(desktopBootstrap.reason)
        : Promise.resolve({ rows: [] as DesktopEventRow[] }),
      cloudNodeIds.length > 0
        ? cloudBootstrap.status === "fulfilled"
          ? pool.query<CloudEventRow>(
          `SELECT id, node_id, epoch_seq, payload, crta_hash, verified, accepted,
                  crypto_status, received_at
           FROM pi_telemetry_packets
           WHERE node_id = ANY($1::text[])
           ORDER BY received_at DESC
           LIMIT $2`,
          [cloudNodeIds, limit],
          )
          : Promise.reject(cloudBootstrap.reason)
        : Promise.resolve({ rows: [] as CloudEventRow[] }),
    ]);

    const errors: Array<{ source: "desktop" | "cloud"; message: string }> = [];
    const desktopSources = queryResults[0].status === "fulfilled" ? queryResults[0].value.rows : [];
    const cloudSources = queryResults[1].status === "fulfilled" ? queryResults[1].value.rows : [];
    const desktopEvents = queryResults[2].status === "fulfilled" ? queryResults[2].value.rows : [];
    const cloudEvents = queryResults[3].status === "fulfilled" ? queryResults[3].value.rows : [];
    const desktopUnavailable = desktopNodeIds.length > 0
      && queryResults[0].status === "rejected"
      && queryResults[2].status === "rejected";
    const cloudUnavailable = cloudNodeIds.length > 0
      && queryResults[1].status === "rejected"
      && queryResults[3].status === "rejected";
    const configuredFamilyCount = Number(desktopNodeIds.length > 0) + Number(cloudNodeIds.length > 0);
    const unavailableFamilyCount = Number(desktopUnavailable) + Number(cloudUnavailable);

    if (configuredFamilyCount > 0 && unavailableFamilyCount === configuredFamilyCount) {
      logRouteError(req, { desktopUnavailable, cloudUnavailable }, "all configured white-label telemetry sources unavailable");
      res.status(503).json({ error: "workspace_telemetry_unavailable" });
      return;
    }

    if (queryResults[0].status === "rejected" || queryResults[2].status === "rejected") {
      errors.push({ source: "desktop", message: "Sovereign Desktop telemetry is temporarily unavailable." });
      logRouteError(req, queryResults[0].status === "rejected" ? queryResults[0].reason : queryResults[2].status === "rejected" ? queryResults[2].reason : null, "white-label desktop telemetry query failed");
    }
    if (queryResults[1].status === "rejected" || queryResults[3].status === "rejected") {
      errors.push({ source: "cloud", message: "Cloud telemetry is temporarily unavailable." });
      logRouteError(req, queryResults[1].status === "rejected" ? queryResults[1].reason : queryResults[3].status === "rejected" ? queryResults[3].reason : null, "white-label cloud telemetry query failed");
    }

    const reportedDesktopIds = new Set(desktopSources.map((row) => row.node_id));
    const reportedCloudIds = new Set(cloudSources.map((row) => row.node_id));
    const sources: WorkspaceSource[] = [
      ...desktopSources.map((row) => ({
        id: row.node_id,
        label: row.hostname || row.node_id,
        sourceType: "desktop" as const,
        status: statusFromLastSeen(row.last_seen, 7 * 60_000, 20 * 60_000),
        lastSeen: toIso(row.last_seen),
        platform: row.platform ?? undefined,
        posture: desktopPosture(row.last_payload),
      })),
      ...cloudSources.map((row) => ({
        id: row.node_id,
        label: row.label || row.node_id,
        sourceType: cloudSourceKind(row.role),
        status: statusFromLastSeen(row.last_seen, 90_000, 5 * 60_000),
        lastSeen: toIso(row.last_seen),
        role: row.role,
      })),
      ...desktopNodeIds
        .filter((nodeId) => !reportedDesktopIds.has(nodeId))
        .map((nodeId) => ({
          id: nodeId,
          label: nodeId,
          sourceType: "desktop" as const,
          status: "unknown" as const,
          lastSeen: null,
        })),
      ...cloudNodeIds
        .filter((nodeId) => !reportedCloudIds.has(nodeId))
        .map((nodeId) => ({
          id: nodeId,
          label: nodeId,
          sourceType: "cloud-edge" as const,
          status: "unknown" as const,
          lastSeen: null,
          role: "unreported",
        })),
    ];
    const sourceById = new Map(sources.map((source) => [source.id, source]));
    const events: WorkspaceEvent[] = [
      ...desktopEvents.map((row) => ({
        id: `desktop:${row.id}`,
        sourceId: row.node_id,
        sourceLabel: sourceById.get(row.node_id)?.label ?? row.node_id,
        sourceType: "desktop" as const,
        eventType: row.type === "boot" ? "Desktop boot" : "Desktop posture",
        receivedAt: toIso(row.ts) ?? new Date(0).toISOString(),
        accepted: true,
        verificationStatus: "legacy" as const,
        receiptHash: row.crta_hash,
        summary: desktopSummary(row),
        payload: asRecord(row.payload),
      })),
      ...cloudEvents.map((row) => {
        const source = sourceById.get(row.node_id);
        return {
          id: `cloud:${row.id}`,
          sourceId: row.node_id,
          sourceLabel: source?.label ?? row.node_id,
          sourceType: source?.sourceType ?? "cloud-edge",
          eventType: "Cloud telemetry",
          receivedAt: toIso(row.received_at) ?? new Date(0).toISOString(),
          accepted: row.accepted,
          verificationStatus: verificationStatus(row),
          receiptHash: row.crta_hash ?? undefined,
          epochSequence: Number(row.epoch_seq),
          summary: cloudSummary(row, source?.label ?? row.node_id),
          payload: asRecord(row.payload),
        };
      }),
    ]
      .sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt))
      .slice(0, limit);

    res.json({
      workspace: workspaceBrand(access.partner),
      summary: {
        sourceCount: sources.length,
        onlineCount: sources.filter((source) => source.status === "online").length,
        staleCount: sources.filter((source) => source.status === "stale" || source.status === "offline").length,
        verifiedEventCount: events.filter((event) => event.verificationStatus === "verified").length,
        legacyEventCount: events.filter((event) => event.verificationStatus === "legacy").length,
        newestEventAt: events[0]?.receivedAt ?? null,
      },
      sources,
      events,
      errors,
    });
  } catch (error) {
    logRouteError(req, error, "white-label telemetry workspace failed");
    res.status(500).json({ error: "workspace_telemetry_unavailable" });
  }
});

router.get("/white-label-workspaces/:slug/telemetry/events/:eventId/proof", async (req: Request, res: Response): Promise<void> => {
  const slug = firstParam(req.params.slug);
  const eventId = firstParam(req.params.eventId);
  const parsed = /^(desktop|cloud):([1-9]\d*)$/.exec(eventId);
  if (!parsed) {
    res.status(400).json({ error: "invalid_event_id" });
    return;
  }

  try {
    const access = await authorizeWorkspace(req, res, slug);
    if (!access) return;
    const rowId = Number(parsed[2]);

    if (parsed[1] === "desktop") {
      await ensureDesktopTelemetryTables();
      const allowedNodes = asStringList(access.partner.desktop_nodes);
      const result = allowedNodes.length > 0
        ? await pool.query<DesktopProofRow>(
          `SELECT id, node_id, type, payload, crta_hash, prev_hash, invention, gp, ts
           FROM desktop_telemetry
           WHERE id = $1
             AND node_id = ANY($2::text[])
             AND integrity_verified = TRUE
             AND auth_mode = 'node-credential'`,
          [rowId, allowedNodes],
        )
        : { rows: [] as DesktopProofRow[] };
      const row = result.rows[0];
      if (!row) {
        res.status(404).json({ error: "event_not_found" });
        return;
      }
      res.json({
        format: "white-label-telemetry-proof/v1",
        workspace: { slug: access.partner.slug, name: access.partner.name },
        event: {
          id: `desktop:${row.id}`,
          sourceId: row.node_id,
          eventType: row.type,
          receivedAt: toIso(row.ts),
          payload: asRecord(row.payload),
          receipt: {
            crtaHash: row.crta_hash,
            previousHash: row.prev_hash,
            invention: row.invention,
            reference: row.gp,
          },
        },
        verification: {
          status: "legacy",
          accepted: true,
          independentlyVerifiable: false,
          reason: "desktop_receipt_chain_not_signed_with_an_enrolled_public_key",
        },
        exportedAt: new Date().toISOString(),
      });
      return;
    }

    await ensurePiTelemetryTables();
    const allowedNodes = asStringList(access.partner.pi_nodes);
    const result = allowedNodes.length > 0
      ? await pool.query<CloudProofRow>(
        `SELECT p.id, p.node_id, p.epoch_seq, p.payload, p.crta_hash, p.verified,
                p.accepted, p.crypto_status, p.received_at, p.receipt_version,
                p.key_id, p.issued_at, p.prev_receipt_hash, p.signature,
                p.receipt_hash, p.crypto_error, p.verified_at,
                k.public_key_pem, k.algorithm AS key_algorithm, k.status AS key_status
         FROM pi_telemetry_packets p
         LEFT JOIN pi_telemetry_node_keys k ON k.key_id = p.key_id
         WHERE p.id = $1 AND p.node_id = ANY($2::text[])`,
        [rowId, allowedNodes],
      )
      : { rows: [] as CloudProofRow[] };
    const row = result.rows[0];
    if (!row) {
      res.status(404).json({ error: "event_not_found" });
      return;
    }

    let canonicalPayload: string | null = null;
    if (
      row.receipt_version === 1
      && row.key_id
      && row.issued_at
      && row.prev_receipt_hash
      && row.signature
    ) {
      try {
        canonicalPayload = receiptSigningPayload({
          formatVersion: 1,
          nodeId: row.node_id,
          keyId: row.key_id,
          algorithm: row.key_algorithm ?? "Ed25519",
          epochSeq: Number(row.epoch_seq),
          issuedAt: toIso(row.issued_at) ?? String(row.issued_at),
          payload: asRecord(row.payload),
          prevReceiptHash: row.prev_receipt_hash,
        });
      } catch {
        canonicalPayload = null;
      }
    }

    const status = verificationStatus(row);
    res.json({
      format: "white-label-telemetry-proof/v1",
      workspace: { slug: access.partner.slug, name: access.partner.name },
      event: {
        id: `cloud:${row.id}`,
        sourceId: row.node_id,
        epochSequence: Number(row.epoch_seq),
        receivedAt: toIso(row.received_at),
        payload: asRecord(row.payload),
        receipt: {
          version: row.receipt_version,
          keyId: row.key_id,
          algorithm: row.key_algorithm,
          issuedAt: toIso(row.issued_at),
          previousReceiptHash: row.prev_receipt_hash,
          signature: row.signature,
          receiptHash: row.receipt_hash ?? row.crta_hash,
          verifiedAt: toIso(row.verified_at),
        },
      },
      verification: {
        status,
        accepted: row.accepted,
        independentlyVerifiable: status === "verified" && Boolean(row.public_key_pem && canonicalPayload),
        error: row.crypto_error,
        canonicalPayload,
        publicKeyPem: row.public_key_pem,
        keyStatus: row.key_status,
      },
      exportedAt: new Date().toISOString(),
    });
  } catch (error) {
    logRouteError(req, error, "white-label telemetry proof export failed");
    res.status(500).json({ error: "proof_export_unavailable" });
  }
});

router.post("/white-label-workspaces/:slug/members", async (req: Request, res: Response): Promise<void> => {
  const slug = firstParam(req.params.slug);
  try {
    const identity = await clerkIdentity(req);
    if (!identity) {
      res.status(401).json({ error: "authentication_required" });
      return;
    }
    if (!isAdminEmail(identity.email)) {
      res.status(403).json({ error: "admin_required" });
      return;
    }
    const partner = await loadPartner(slug);
    if (!partner) {
      res.status(404).json({ error: "workspace_not_found" });
      return;
    }

    const body = asRecord(req.body);
    const clerkUserId = typeof body.clerkUserId === "string" ? body.clerkUserId.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const role = body.role === "operator" ? "operator" : "viewer";
    if (!clerkUserId && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      res.status(400).json({ error: "member_identity_required" });
      return;
    }

    await membershipReady;
    if (clerkUserId) {
      await pool.query(
        `INSERT INTO white_label_workspace_members (partner_slug, clerk_user_id, email, role, status)
         VALUES ($1, $2, NULL, $3, 'active')
         ON CONFLICT (partner_slug, clerk_user_id) WHERE clerk_user_id IS NOT NULL
         DO UPDATE SET role = EXCLUDED.role, status = 'active', updated_at = NOW()`,
        [slug, clerkUserId, role],
      );
    } else {
      await pool.query(
        `INSERT INTO white_label_workspace_members (partner_slug, email, role, status)
         VALUES ($1, $2, $3, 'active')
         ON CONFLICT (partner_slug, LOWER(email)) WHERE email IS NOT NULL
         DO UPDATE SET role = EXCLUDED.role, status = 'active', updated_at = NOW()`,
        [slug, email, role],
      );
    }
    res.status(201).json({
      member: {
        partnerSlug: slug,
        clerkUserId: clerkUserId || null,
        email: email || null,
        role,
        status: "active",
      },
    });
  } catch (error) {
    logRouteError(req, error, "white-label workspace member assignment failed");
    res.status(500).json({ error: "member_assignment_failed" });
  }
});

export default router;