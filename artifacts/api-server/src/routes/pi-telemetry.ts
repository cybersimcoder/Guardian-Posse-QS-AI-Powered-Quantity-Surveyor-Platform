import { decodePiNucleusTelemetry } from "../lib/piNucleusTelemetry.js";
import { Router, type Request, type Response } from "express";
import { clerkClient } from "@clerk/express";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import { pool } from "@workspace/db";
import { PI_TARGETS, projectPiInventory, type PiInventoryRow } from "../lib/spiderclaw-pi-inventory.js";
import { ensurePiTelemetrySchema } from "../lib/piTelemetrySchema.js";
import crypto from "crypto";
import os from "os";
import fs from "fs";
import path from "path";
import { registerDemoPiNode } from "./demo-live.js";
import {
  requirePlatformAuth,
  verifyPlatformToken,
  verifyToken,
} from "../middleware/security.js";
import {
  requirePiGlobalOperatorAdmin,
  requirePiOperatorAdmin,
} from "../middleware/piOperatorAdmin.js";
import { readEnrollmentKit } from "./pi-enrollment-kit-assets.js";
import { readHostedPresenceInstaller } from "./edge-hosted-presence-assets.js";
import { discoverNearbyPiServices } from "../lib/piBonjourDiscovery.js";
import { discoverLocalLan, probeLocalService } from "../services/localLanDiscovery.js";
import {
  receiptSigningPayload,
  type SignedTelemetryReceipt,
  verifySignedTelemetryReceipt,
} from "../services/pi-telemetry-evidence.js";
import {
  PI_TELEMETRY_FRESHNESS_SECONDS,
  type PiTelemetryIncidentAlert,
} from "../services/piTelemetryIncidents.js";

const router = Router();

function deploymentScopeId(): string | null {
  if (process.env.PI_TELEMETRY_SCOPE_MODE !== "single-tenant") return null;
  const id = process.env.PI_TELEMETRY_DEPLOYMENT_ID?.trim();
  return id && /^[A-Za-z0-9._:-]{2,128}$/.test(id) ? id : null;
}

function piTelemetryOwnerId(req: Request): string | null {
  const token = bearerToken(req);
  const platformUser = token ? verifyPlatformToken(token) : null;
  const singleTenantDeploymentId = deploymentScopeId();
  if (platformUser) {
    return singleTenantDeploymentId
      ? `deployment:${singleTenantDeploymentId}`
      : `platform:${platformUser.userId}`;
  }

  let clerkUserId = (req as any).clerkUserId as string | undefined;
  if (!clerkUserId) {
    try {
      clerkUserId = getAuth(req).userId ?? undefined;
    } catch {
      clerkUserId = undefined;
    }
  }
  // The Hub UI may send the API session issued by the verified Clerk exchange
  // rather than a Clerk cookie. Only consume the subject after JWT verification;
  // email-only legacy sessions and caller-supplied IDs are not owner identities.
  const exchangedClerkUserId = token ? verifyToken(token)?.verifiedClerkUserId : undefined;
  if (clerkUserId && exchangedClerkUserId && clerkUserId !== exchangedClerkUserId) return null;
  clerkUserId ??= exchangedClerkUserId;
  if (clerkUserId) return `clerk:${clerkUserId}`;

  // Legacy email-only sessions have no immutable account subject. They may
  // share one explicitly configured offline Hub identity, never a guessed
  // per-customer owner or a hosted email-derived identity.
  if (token && verifyToken(token) && singleTenantDeploymentId) {
    return `deployment:${singleTenantDeploymentId}`;
  }
  return null;
}

function scopedNodeId(ownerId: string, publicNodeId: string): string {
  const digest = crypto.createHash("sha256").update(`${ownerId}\0${publicNodeId}`).digest("hex");
  return `scoped-pi:${digest}`;
}

export function requirePiTelemetryOwner(req: Request, res: Response, next: () => void): void {
  res.setHeader("Cache-Control", "private, no-store");
  const token = bearerToken(req);
  let hasClerkSession = false;
  try {
    hasClerkSession = Boolean((req as any).clerkUserId || getAuth(req).userId);
  } catch {
    hasClerkSession = Boolean((req as any).clerkUserId);
  }
  const isPlatformSession = Boolean(token && verifyPlatformToken(token));
  const isLegacySession = Boolean(token && verifyToken(token));
  if (!hasClerkSession && !isPlatformSession && !isLegacySession) {
    res.status(401).json({ error: "pi_fleet_sign_in_required" });
    return;
  }
  const ownerId = piTelemetryOwnerId(req);
  if (!ownerId) {
    res.status(403).json({ error: "stable_pi_fleet_owner_identity_required" });
    return;
  }
  (req as any).piTelemetryOwnerId = ownerId;
  next();
}

/** Build the clean-Pi enrollment kit from repository-owned fixed sources only. */
export function enrollmentKit(): Buffer {
  // Assets are copied into dist by build.ts and resolved beside bundled chunks,
  // independent of cwd; only the explicit tsx development path reads sources.
  return readEnrollmentKit(import.meta.url);
}

router.get("/telemetry/pi2/enrollment-kit", requirePiOperatorAdmin, (req: Request, res: Response) => {
  try {
    const body = enrollmentKit();
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Disposition", 'attachment; filename="guardian-posse-pi-enrollment-kit.sh"');
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Enrollment-Kit-Label", "Authenticated enrollment kit (not platform-signed customer release)");
    res.setHeader("X-Content-SHA256", crypto.createHash("sha256").update(body).digest("hex"));
    res.send(body);
  } catch (error) {
    logRouteError(req, error, "Pi enrollment kit generation failed");
    res.status(500).json({ error: "pi_enrollment_kit_unavailable" });
  }
});

router.get("/telemetry/pi2/nearby", requirePiOperatorAdmin, async (req: Request, res: Response) => {
  if (process.platform !== "darwin") {
    res.status(409).json({ error: "mac_hub_required" });
    return;
  }
  try {
    const candidates = await discoverNearbyPiServices();
    res.setHeader("Cache-Control", "private, no-store");
    res.json({
      ok: true,
      source: "macos-bonjour",
      scannedAt: new Date().toISOString(),
      candidates,
    });
  } catch {
    logRouteError(req, new Error("bonjour_unavailable"), "Pi nearby Bonjour discovery unavailable");
    res.status(503).json({ error: "bonjour_unavailable" });
  }
});

function requireTelemetryReadAccess(req: Request, res: Response, next: () => void): void {
  requirePiTelemetryOwner(req, res, next);
}

router.get("/telemetry/lan-discovery", requirePiTelemetryOwner, async (req, res) => {
  try {
    const snapshot = await discoverLocalLan();
    res.setHeader("Cache-Control", "private, no-store");
    res.json(snapshot);
  } catch (error) {
    const localOnly = error instanceof Error && error.message === "MAC_HUB_REQUIRED";
    res.status(localOnly ? 409 : 503).json({
      error: localOnly ? "mac_hub_required" : "local_lan_discovery_unavailable",
      detail: localOnly ? "Open this view on the installed local Mac Hub; the hosted API cannot inspect your LAN."
        : "Native neighbor observations are unavailable. No device or presence claim can be made.",
    });
  }
});

router.post("/telemetry/lan-discovery/probe", requirePiTelemetryOwner, requirePiOperatorAdmin, async (req, res) => {
  const body = isRecord(req.body) ? req.body : {};
  if (Object.keys(body).sort().join(",") !== "interface,ip,port") {
    res.status(400).json({ error: "exact_local_probe_fields_required" }); return;
  }
  try {
    const result = await probeLocalService(body.ip, body.interface, body.port);
    res.setHeader("Cache-Control", "private, no-store");
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "LOCAL_PROBE_BUSY" ? 429 : message === "MAC_HUB_REQUIRED" ? 409 :
      ["INVALID_LOCAL_PROBE", "TARGET_NOT_ON_SELECTED_LOCAL_SUBNET"].includes(message) ? 400 : 503;
    res.status(status).json({ error: status === 429 ? "local_service_check_busy" : status === 409 ? "mac_hub_required" :
      status === 400 ? "target_and_port_must_match_selected_local_subnet" : "local_service_check_unavailable" });
  }
});

router.get("/telemetry/edge/hosted-presence/installer", requirePiTelemetryOwner, (req, res) => {
  try {
    const body = readHostedPresenceInstaller(import.meta.url);
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Disposition", 'attachment; filename="gp-edge-hosted-presence.cjs"');
    res.setHeader("X-Content-SHA256", crypto.createHash("sha256").update(body).digest("hex"));
    res.setHeader("X-Installer-Qualification", "unsigned-operator-helper-not-qualified-release");
    res.send(body);
  } catch (error) {
    logRouteError(req, error, "Hosted Edge presence helper unavailable");
    res.status(503).json({ error: "hosted_edge_presence_helper_unavailable" });
  }
});

type PcmCyberActionRow = {
  recordId: unknown;
  eventType: unknown;
  campaignId: unknown;
  cmdId: unknown;
  reportedNodeId: unknown;
  reasonCode: unknown;
  eventHash: unknown;
  policyHash: unknown;
  requestHash: unknown;
  occurredAt: unknown;
};

function pcmActionTimestamp(value: unknown): string | null {
  const parsed = value instanceof Date ? value : new Date(String(value));
  return value != null && Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
}

router.get("/telemetry/pcm-cyber-actions/mine", requirePiTelemetryOwner, async (req: Request, res: Response): Promise<void> => {
  res.setHeader("Cache-Control", "private, no-store");
  const ownerId = (req as any).piTelemetryOwnerId as string;
  const capturedAt = new Date().toISOString();
  const gaps: Array<{ bucket: string; sourceClass: string; status: string; detail: string }> = [
    {
      bucket: "quarantined",
      sourceClass: "pi_quarantine",
      status: "identity_link_unavailable",
      detail: "The global Pi quarantine source has no owner-bound physical identity; no quarantine rows are joined or exposed.",
    },
    {
      bucket: "sandboxed",
      sourceClass: "training_sandbox",
      status: "execution_proof_unavailable",
      detail: "The training sandbox is separate and no PCM action has linked sandbox execution proof.",
    },
  ];

  let blocked: Array<Record<string, unknown>> = [];
  try {
    const result = await pool.query<PcmCyberActionRow>(
      `SELECT l.sequence::text AS "recordId", l.event_type AS "eventType",
              l.campaign_id AS "campaignId", l.cmd_id AS "cmdId",
              l.node_id AS "reportedNodeId", l.reason_code AS "reasonCode",
              l.event_hash AS "eventHash", l.policy_hash AS "policyHash",
              l.request_hash AS "requestHash", l.created_at AS "occurredAt"
       FROM pentest_pi_lifecycle l
       JOIN pi2_campaign_owner_bindings b ON b.campaign_id=l.campaign_id
       WHERE b.owner_id=$1 AND l.event_type IN ('denied', 'stop')
       ORDER BY l.created_at DESC, l.sequence DESC
       LIMIT 100`,
      [ownerId],
    );
    const rows = result.rows.map(row => {
      const occurredAt = pcmActionTimestamp(row.occurredAt);
      if (!occurredAt) return null;
      return {
        sourceClass: "pi2_command_lifecycle",
        recordId: String(row.recordId),
        eventType: String(row.eventType),
        campaignId: String(row.campaignId),
        cmdId: row.cmdId == null ? null : String(row.cmdId),
        reportedNodeId: row.reportedNodeId == null ? null : String(row.reportedNodeId),
        reasonCode: row.reasonCode == null ? null : String(row.reasonCode),
        eventHash: row.eventHash == null ? null : String(row.eventHash),
        policyHash: row.policyHash == null ? null : String(row.policyHash),
        requestHash: String(row.requestHash),
        occurredAt,
        trust: "server_recorded_hash_chain",
        trustNote: "This is not a device signature or proof that a command stopped.",
        mappingStatus: "unlinked",
      };
    });
    if (rows.some(row => row === null)) {
      gaps.push({
        bucket: "blocked",
        sourceClass: "pentest_pi_lifecycle",
        status: "source_unavailable",
        detail: "At least one lifecycle record had an invalid timestamp; blocked records are omitted rather than represented as empty.",
      });
    } else {
      blocked = rows as Array<Record<string, unknown>>;
    }
  } catch (error) {
    logRouteError(req, error, "PCM cyber action lifecycle source unavailable");
    gaps.push({
      bucket: "blocked",
      sourceClass: "pentest_pi_lifecycle",
      status: "source_unavailable",
      detail: "The owner-bound Pi2 lifecycle source query was unavailable; no blocked records are included.",
    });
  }

  res.json({
    capturedAt,
    freshnessSeconds: 150,
    buckets: { blocked, quarantined: [], sandboxed: [] },
    gaps,
  });
});

type GovernanceSourceRow = Record<string, unknown>;

function explicitRefs(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const refs = value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  return refs.length ? refs : undefined;
}

function governanceTimestamp(value: unknown, field: string): string {
  const parsed = value instanceof Date ? value : new Date(String(value));
  if (value == null || !Number.isFinite(parsed.getTime())) {
    throw new Error(`governance_chain_invalid_source_timestamp:${field}`);
  }
  return parsed.toISOString();
}

function governanceEvent(
  row: GovernanceSourceRow,
  sourceClass: string,
  defaults: Record<string, unknown> = {},
): Record<string, unknown> {
  const payload = row.payload && typeof row.payload === "object" ? row.payload as Record<string, unknown> : {};
  const detail = row.detail && typeof row.detail === "object" ? row.detail as Record<string, unknown> : {};
  const requirementRefs = explicitRefs(payload.requirementRefs) ?? explicitRefs(detail.requirementRefs);
  const regulationRefs = explicitRefs(payload.regulationRefs) ?? explicitRefs(detail.regulationRefs);
  const recordedAt = governanceTimestamp(row.recorded_at, "recordedAt");
  const reportedAt = row.reported_at == null ? undefined : governanceTimestamp(row.reported_at, "reportedAt");
  return {
    sourceClass,
    stage: String(row.stage ?? defaults.stage ?? "recorded"),
    trust: String(row.trust ?? defaults.trust ?? "source_recorded"),
    recordId: String(row.record_id),
    ...(sourceClass === "pi_crypto_receipt"
      ? {
          ...(row.public_node_id == null ? {} : { nodeId: String(row.public_node_id) }),
          ...(row.public_node_id == null ? {} : { publicNodeId: String(row.public_node_id) }),
          ...(row.public_key_id == null ? {} : { publicKeyId: String(row.public_key_id) }),
        }
      : (row.node_id == null ? {} : { nodeId: String(row.node_id) })),
    ...(row.scoped_node_id == null ? {} : { scopedNodeId: String(row.scoped_node_id) }),
    ...(row.key_id == null ? {} : { keyId: String(row.key_id) }),
    ...(row.receipt_hash == null ? {} : { receiptHash: String(row.receipt_hash) }),
    ...(row.project_id == null ? {} : { projectId: String(row.project_id) }),
    ...(row.proposal_id == null ? {} : { proposalId: String(row.proposal_id) }),
    ...(row.campaign_id == null ? {} : { campaignId: String(row.campaign_id) }),
    ...(row.authorization_status == null ? {} : { authorizationStatus: String(row.authorization_status) }),
    ...(row.window_start == null ? {} : { windowStart: governanceTimestamp(row.window_start, "windowStart") }),
    ...(row.window_end == null ? {} : { windowEnd: governanceTimestamp(row.window_end, "windowEnd") }),
    ...(row.outcome == null ? {} : { outcome: String(row.outcome) }),
    ...(row.action == null ? {} : { action: String(row.action) }),
    ...(row.agent == null ? {} : { agentId: String(row.agent) }),
    ...(row.tool == null ? {} : { toolId: String(row.tool) }),
    ...(row.policy_digest == null ? {} : { policyDigest: String(row.policy_digest) }),
    ...(row.policy_version == null ? {} : { policyVersion: Number(row.policy_version) }),
    ...(row.payload_hash == null ? {} : { payloadHash: String(row.payload_hash) }),
    ...(row.predecessor_hash == null ? {} : { predecessorHash: String(row.predecessor_hash) }),
    recordedAt,
    ...(reportedAt ? { reportedAt } : {}),
    ...(typeof payload.role === "string" ? { roleReported: payload.role } : {}),
    ...(requirementRefs ? { requirementRefs } : {}),
    ...(regulationRefs ? { regulationRefs } : {}),
    ...((requirementRefs || regulationRefs) ? { referenceStatus: "source_reported_unvalidated" } : {}),
    // These source fields are reported evidence, not a validated policy link.
    // No exact policy-reference registry is consulted by this read API.
    mappingStatus: "unmapped",
  };
}

async function governanceClerkIdentity(req: Request): Promise<{ userId: string; email: string } | null> {
  const token = bearerToken(req);
  // Platform and legacy token email claims are not cross-domain project
  // authority. A request carrying either identity is also not a pure Clerk
  // session, even when Clerk authentication is present alongside it.
  if (token && (verifyPlatformToken(token) || verifyToken(token))) return null;
  if (typeof (req as any).platformEmail === "string") return null;
  let clerkUserId: string | undefined;
  try {
    clerkUserId = getAuth(req).userId ?? undefined;
  } catch {
    clerkUserId = undefined;
  }
  if (!clerkUserId) return null;
  const attachedClerkUserId = (req as any).clerkUserId;
  if (attachedClerkUserId && attachedClerkUserId !== clerkUserId) return null;
  try {
    const user = await clerkClient.users.getUser(clerkUserId);
    const primary = user.emailAddresses.find(address => address.id === user.primaryEmailAddressId) ?? user.emailAddresses[0];
    if (!primary || primary.verification?.status !== "verified") return null;
    const email = primary.emailAddress.trim().toLowerCase();
    const attachedVerifiedEmail = (req as any).verifiedEmail;
    if (typeof attachedVerifiedEmail === "string" &&
        attachedVerifiedEmail.trim().toLowerCase() !== email) return null;
    return { userId: clerkUserId, email };
  } catch {
    return null;
  }
}

router.get("/telemetry/governance-chain/mine", requirePiTelemetryOwner, async (req: Request, res: Response): Promise<void> => {
  res.setHeader("Cache-Control", "private, no-store");
  const ownerId = (req as any).piTelemetryOwnerId as string;
  try {
    // Pi telemetry is the core source for this baseline and remains fail-closed.
    await ensurePiTelemetryTables();
    const pi = await pool.query<GovernanceSourceRow>(
        `SELECT p.id::text AS record_id, p.node_id AS scoped_node_id,
              k.public_node_id, k.public_key_id, p.key_id, p.receipt_hash,
              p.received_at AS recorded_at, p.issued_at AS reported_at, p.payload
       FROM pi_telemetry_packets p
       LEFT JOIN pi_telemetry_node_keys k
         ON k.key_id=p.key_id AND k.node_id=p.node_id AND k.owner_id=p.owner_id
       WHERE p.owner_id=$1 AND p.owner_id IS NOT NULL
         AND p.accepted=TRUE AND p.crypto_status='verified'
       ORDER BY p.received_at DESC, p.id DESC LIMIT 100`,
      [ownerId],
    );
    const events = pi.rows.map(row => governanceEvent(row, "pi_crypto_receipt", {
        stage: "verified_receipt",
        trust: "accepted_crypto_verified",
      }));
    const clerkIdentityPromise = governanceClerkIdentity(req);
    const gaps: Array<Record<string, string>> = [
      {
        sourceClass: "edge_ai_monitoring",
        transportStatus: "not_integrated_in_this_view",
        provenanceStatus: "no_evidence_available_in_this_view",
        detail: "Edge AI monitoring is not integrated into this view; this response provides no evidence about its infrastructure connectivity.",
      },
      {
        sourceClass: "gpcybersecurity_external_monitoring",
        transportStatus: "not_integrated_in_this_view",
        provenanceStatus: "no_evidence_available_in_this_view",
        detail: "gpcybersecurity external monitoring is not integrated into this view; this response provides no evidence about its infrastructure connectivity.",
      },
    ];
    const readOptionalSource = async (
      sourceClass: string,
      read: () => Promise<{ rows: GovernanceSourceRow[] }>,
    ): Promise<void> => {
      try {
        const result = await read();
        events.push(...result.rows.map(row => governanceEvent(row, sourceClass)));
      } catch (error) {
        logRouteError(req, error, `${sourceClass} governance source unavailable`);
        gaps.push({
          sourceClass,
          transportStatus: "source_unavailable",
          provenanceStatus: "no_evidence_available_in_this_view",
          detail: `The ${sourceClass} source query was unavailable; no events from this source are included.`,
        });
      }
    };
    await Promise.all([
      readOptionalSource("pi1_telemetry_incident", () => pool.query<GovernanceSourceRow>(
        `SELECT i.id::text AS record_id, i.node_id AS scoped_node_id,
                k.public_node_id, k.public_key_id, i.key_id,
                COALESCE(i.recovered_at, i.retired_at, i.opened_at) AS recorded_at,
                i.opened_at AS reported_at,
                i.status AS stage, i.reason AS action, i.status AS outcome,
                'server_recorded_staleness_incident' AS trust
         FROM pi_telemetry_incidents i
         LEFT JOIN pi_telemetry_node_keys k
           ON k.key_id=i.key_id AND k.node_id=i.node_id AND k.owner_id=i.owner_id
         WHERE i.owner_id=$1
         ORDER BY COALESCE(i.recovered_at, i.retired_at, i.opened_at) DESC, i.id DESC LIMIT 100`,
        [ownerId],
      )),
      readOptionalSource("pi1_nucleus_receipt", () => pool.query<GovernanceSourceRow>(
        `SELECT r.receipt_id::text AS record_id, r.node_id,
                r.hub_chain_tag AS receipt_hash, r.chain_head AS payload_hash,
                r.previous_hub_tag AS predecessor_hash,
                r.created_at AS recorded_at, r.event_ts AS reported_at,
                r.type AS stage,
                CASE WHEN r.chain_valid THEN 'chain_valid' ELSE 'chain_invalid' END AS outcome,
                'ed25519_signed_nucleus_receipt' AS trust
         FROM nucleus_field_receipts r
         JOIN nucleus_field_nodes n ON n.node_id=r.node_id
         WHERE n.owner_id=$1
         ORDER BY r.created_at DESC, r.sequence DESC LIMIT 100`,
        [ownerId],
      )),
      readOptionalSource("pi2_campaign_authorization", () => pool.query<GovernanceSourceRow>(
        `SELECT c.campaign_id AS record_id, c.campaign_id, c.created_at AS recorded_at,
                c.status AS stage, c.status AS authorization_status,
                c.window_start, c.window_end,
                CASE WHEN c.authorization_confirmed=TRUE AND c.operator_approved=TRUE
                          AND c.status='approved'
                          AND (c.window_start IS NULL OR c.window_start <= NOW())
                          AND (c.window_end IS NULL OR c.window_end >= NOW())
                  THEN 'currently_approved_authorization'
                  ELSE 'historical_or_inactive_authorization' END AS trust
         FROM pi2_campaign_owner_bindings b
         JOIN pentest_campaign_authorizations c ON c.campaign_id=b.campaign_id
         WHERE b.owner_id=$1
         ORDER BY c.created_at DESC, c.campaign_id LIMIT 100`,
        [ownerId],
      )),
      readOptionalSource("pi2_signed_evidence", () => pool.query<GovernanceSourceRow>(
        `SELECT e.evidence_id::text AS record_id, e.node_id, e.campaign_id,
                e.receipt_hash, e.created_at AS recorded_at, e.issued_at AS reported_at,
                e.evidence_type AS stage, e.metadata AS payload,
                'verified_signed_owner_bound_evidence' AS trust
         FROM pi2_signed_evidence_receipts e
         JOIN pi2_campaign_owner_bindings b
           ON b.campaign_id=e.campaign_id AND b.owner_id=e.owner_id
         WHERE e.owner_id=$1 AND b.owner_id=$1
         ORDER BY e.created_at DESC, e.evidence_id DESC LIMIT 100`,
        [ownerId],
      )),
      (async () => {
        const clerkIdentity = await clerkIdentityPromise;
        if (!clerkIdentity) {
          gaps.push({
            sourceClass: "governor_receipt",
            transportStatus: "source_unavailable",
            provenanceStatus: "no_evidence_available_in_this_view",
            detail: "A validated Clerk session with a Clerk-verified primary email was unavailable or mixed with another session identity, so Governor receipts are omitted.",
          });
          return;
        }
        await Promise.all([
          readOptionalSource("governor_receipt", () => pool.query<GovernanceSourceRow>(
            `SELECT r.id::text AS record_id, r.project_id::text AS project_id,
                    r.proposal_id, r.receipt_hash, r.created_at AS recorded_at,
                    r.event_type AS stage, r.detail, r.outcome, r.action,
                    r.agent_id AS agent, r.tool_id AS tool,
                    r.policy_digest, r.policy_version, r.payload_hash, r.predecessor_hash,
                    'project_owner_governor_receipt' AS trust
             FROM guardian_governor_receipts r
             JOIN qs_projects p ON p.id=r.project_id
             WHERE lower(p.owner_email)=lower($1)
             ORDER BY r.created_at DESC, r.id DESC LIMIT 100`,
            [clerkIdentity.email],
          )),
          readOptionalSource("cyber_finding", () => pool.query<GovernanceSourceRow>(
            `SELECT f.id::text AS record_id, f.project_id::text AS project_id,
                    f.created_at AS recorded_at, f.severity AS stage,
                    f.category AS action, f.status AS outcome,
                    'project_owner_cyber_finding' AS trust
             FROM cyber_findings f
             JOIN qs_projects p ON p.id=f.project_id
             WHERE lower(p.owner_email)=lower($1)
             ORDER BY f.created_at DESC, f.id DESC LIMIT 100`,
            [clerkIdentity.email],
          )),
        ]);
      })(),
    ]);
    events.sort((a, b) => Date.parse(String(b.recordedAt)) - Date.parse(String(a.recordedAt)));
    events.splice(100);
    const capturedAt = new Date();
    res.json({
      capturedAt: capturedAt.toISOString(),
      freshnessSeconds: 150,
      events,
      gaps,
    });
  } catch (error) {
    logRouteError(req, error, "governance chain query failed");
    if (error instanceof Error && error.message.startsWith("governance_chain_invalid_source_timestamp:")) {
      res.status(503).json({ error: error.message });
      return;
    }
    res.status(503).json({ error: "governance_chain_unavailable" });
  }
});

// ── In-memory SSE subscriber list ────────────────────────────────────────────
type SseClient = { id: string; res: Response; ownerId: string | null };
const sseClients: SseClient[] = [];

function broadcast(data: object, ownerId: string | null = null) {
  const payload = `data: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    if (client.ownerId !== ownerId) continue;
    try { client.res.write(payload); } catch { /* client disconnected */ }
  }
}

// ── DB bootstrap ─────────────────────────────────────────────────────────────
export async function ensurePiTelemetryTables(): Promise<void> {
  await ensurePiTelemetrySchema();
}

const FLEET_CAPABILITY_CATALOG = [
  { id: "sovereign-pi", label: "Sovereign Pi", controlBoundary: "Owner setup metadata only; not a purchased entitlement, installed activation, or device-attested product." },
  { id: "pen-testing-pi", label: "Pen Testing Pi", controlBoundary: "Owner setup metadata only; not a purchased entitlement, installed activation, or device-attested product." },
  { id: "spiderclaw", label: "SpiderClaw", controlBoundary: "Owner setup metadata only; not a purchased entitlement, installed activation, or device-attested product." },
  { id: "pcm-cybersecurity", label: "PCM Cybersecurity", controlBoundary: "Owner setup metadata only; not a purchased entitlement, installed activation, or device-attested product." },
  { id: "ai-governor", label: "AI Governor", controlBoundary: "Owner setup metadata only; not a purchased entitlement, installed activation, or device-attested product." },
  { id: "verigate", label: "VeriGate", controlBoundary: "Owner setup metadata only; not a purchased entitlement, installed activation, or device-attested product." },
  { id: "nucleus", label: "Nucleus", controlBoundary: "Owner setup metadata only; not a purchased entitlement, installed activation, or device-attested product." },
] as const;

const FLEET_CAPABILITY_PRODUCT_IDS = new Set<string>(FLEET_CAPABILITY_CATALOG.map(product => product.id));

async function ensureFleetCapabilityTables(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS pi_fleet_capability_configs (
      owner_id TEXT NOT NULL,
      node_id TEXT NOT NULL,
      label TEXT NOT NULL,
      role TEXT NOT NULL,
      product_ids JSONB NOT NULL,
      revision BIGINT NOT NULL CHECK (revision > 0),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      retired BOOLEAN NOT NULL DEFAULT FALSE,
      PRIMARY KEY (owner_id, node_id),
      CHECK (jsonb_typeof(product_ids) = 'array')
    );
    CREATE TABLE IF NOT EXISTS pi_fleet_capability_history (
      id BIGSERIAL PRIMARY KEY,
      owner_id TEXT NOT NULL,
      node_id TEXT NOT NULL,
      revision BIGINT NOT NULL CHECK (revision > 0),
      label TEXT NOT NULL,
      role TEXT NOT NULL,
      actor_subject TEXT,
      previous_product_ids JSONB NOT NULL,
      product_ids JSONB NOT NULL,
      retired BOOLEAN NOT NULL,
      action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'retired')),
      changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (owner_id, node_id, revision),
      CHECK (jsonb_typeof(previous_product_ids) = 'array'),
      CHECK (jsonb_typeof(product_ids) = 'array')
    );
    ALTER TABLE pi_fleet_capability_history
      ADD COLUMN IF NOT EXISTS actor_subject TEXT;
    CREATE INDEX IF NOT EXISTS idx_pi_fleet_capability_history_owner_changed
      ON pi_fleet_capability_history(owner_id, changed_at DESC, id DESC);
  `);
}

function capabilityTimestamp(value: unknown): string {
  const date = value instanceof Date ? value : new Date(String(value));
  if (!Number.isFinite(date.getTime())) throw new Error("invalid_fleet_capability_timestamp");
  return date.toISOString();
}

function fleetCapabilityActorSubject(req: Request): string | null {
  const token = bearerToken(req);
  const platformUser = token ? verifyPlatformToken(token) : null;
  if (platformUser?.userId) return `platform:${platformUser.userId}`;

  let clerkUserId: string | undefined;
  try {
    clerkUserId = getAuth(req).userId ?? undefined;
  } catch {
    clerkUserId = undefined;
  }
  const attachedClerkUserId = (req as any).clerkUserId;
  if (!clerkUserId || (attachedClerkUserId && attachedClerkUserId !== clerkUserId)) return null;
  return `clerk:${clerkUserId}`;
}

type FleetCapabilityConfigRow = {
  node_id: string;
  label: string;
  role: string;
  product_ids: string[];
  revision: string | number;
  updated_at: Date | string;
  retired: boolean;
};

type FleetCapabilityEnrollmentAlias = {
  enrolled_node_id: string;
  public_node_id: string | null;
};

function fleetCapabilityNodeIdResolver(aliases: FleetCapabilityEnrollmentAlias[]): (nodeId: string) => string {
  const enrolledNodeIds = new Set<string>();
  const publicIdsByInternal = new Map<string, Set<string>>();
  const internalIdsByPublic = new Map<string, Set<string>>();
  for (const alias of aliases) {
    enrolledNodeIds.add(alias.enrolled_node_id);
    if (!alias.public_node_id) continue;
    const publicIds = publicIdsByInternal.get(alias.enrolled_node_id) ?? new Set<string>();
    publicIds.add(alias.public_node_id);
    publicIdsByInternal.set(alias.enrolled_node_id, publicIds);
    const internalIds = internalIdsByPublic.get(alias.public_node_id) ?? new Set<string>();
    internalIds.add(alias.enrolled_node_id);
    internalIdsByPublic.set(alias.public_node_id, internalIds);
  }

  return (nodeId) => {
    const matchingInternalIds = new Set(internalIdsByPublic.get(nodeId) ?? []);
    if (enrolledNodeIds.has(nodeId)) matchingInternalIds.add(nodeId);
    if (matchingInternalIds.size === 0) return nodeId;
    if (matchingInternalIds.size !== 1) throw new Error("ambiguous_enrolled_node_identity");

    const internalId = [...matchingInternalIds][0]!;
    const publicIds = publicIdsByInternal.get(internalId) ?? new Set<string>();
    if (publicIds.size > 1) throw new Error("ambiguous_enrolled_node_identity");
    const publicId = publicIds.size === 1 ? [...publicIds][0]! : internalId;
    const publicOwners = new Set(internalIdsByPublic.get(publicId) ?? []);
    if (enrolledNodeIds.has(publicId) && !(publicIdsByInternal.get(publicId)?.size)) {
      publicOwners.add(publicId);
    }
    if (publicOwners.size !== 1) throw new Error("ambiguous_enrolled_node_identity");
    return publicId;
  };
}

router.get("/telemetry/fleet-capabilities/mine", requirePiTelemetryOwner, async (req: Request, res: Response): Promise<void> => {
  res.setHeader("Cache-Control", "private, no-store");
  const ownerId = (req as any).piTelemetryOwnerId as string;
  try {
    await ensureFleetCapabilityTables();
    const [configs, changes, enrollmentAliases] = await Promise.all([
      pool.query<FleetCapabilityConfigRow>(
        `SELECT node_id, label, role, product_ids, revision::text AS revision, updated_at, retired
         FROM pi_fleet_capability_configs
         WHERE owner_id = $1
         ORDER BY node_id`,
        [ownerId],
      ),
      pool.query<{
        node_id: string;
        revision: string | number;
        previous_product_ids: string[];
        product_ids: string[];
        action: string;
        changed_at: Date | string;
        actor_subject: string | null;
      }>(
        `SELECT node_id, revision::text AS revision,
                previous_product_ids, product_ids, action, changed_at, actor_subject
         FROM pi_fleet_capability_history
         WHERE owner_id = $1
         ORDER BY changed_at DESC, id DESC
         LIMIT 201`,
        [ownerId],
      ),
      pool.query<FleetCapabilityEnrollmentAlias>(
        `SELECT k.node_id AS enrolled_node_id,k.public_node_id
         FROM pi_telemetry_node_keys k
         JOIN pi_telemetry_nodes n ON n.node_id=k.node_id AND n.owner_id=k.owner_id
         WHERE k.owner_id=$1 AND k.status='active' AND k.revoked_at IS NULL AND k.algorithm='Ed25519'
         ORDER BY k.node_id,public_node_id`,
        [ownerId],
      ),
    ]);
    const historyTruncated = changes.rows.length > 200;
    const recentChanges = changes.rows.slice(0, 200).reverse();
    let publicNodeId: (nodeId: string) => string;
    try {
      publicNodeId = fleetCapabilityNodeIdResolver(enrollmentAliases.rows);
      configs.rows.forEach(row => publicNodeId(row.node_id));
      recentChanges.forEach(row => publicNodeId(row.node_id));
    } catch {
      res.status(409).json({ error: "ambiguous_enrolled_node_identity" });
      return;
    }
    res.json({
      capturedAt: new Date().toISOString(),
      nodes: configs.rows.map(row => ({
        nodeId: publicNodeId(row.node_id),
        label: row.label,
        role: row.role,
        productIds: row.product_ids,
        revision: Number(row.revision),
        updatedAt: capabilityTimestamp(row.updated_at),
        retired: row.retired,
      })),
      changes: recentChanges.map(row => ({
        nodeId: publicNodeId(row.node_id),
        revision: Number(row.revision),
        previousProductIds: row.previous_product_ids,
        productIds: row.product_ids,
        action: row.action,
        changedAt: capabilityTimestamp(row.changed_at),
        actorSubject: row.actor_subject,
        actorLabel: "admin configuration only",
      })),
      historyTruncated,
      catalog: FLEET_CAPABILITY_CATALOG,
    });
  } catch (error) {
    logRouteError(req, error, "Pi fleet capability configuration read failed");
    res.status(503).json({ error: "fleet_capabilities_unavailable" });
  }
});

router.put("/telemetry/fleet-capabilities/mine/:nodeId", requirePiTelemetryOwner, requirePiOperatorAdmin, async (req: Request, res: Response): Promise<void> => {
  res.setHeader("Cache-Control", "private, no-store");
  const ownerId = (req as any).piTelemetryOwnerId as string;
  const rawNodeId = Array.isArray(req.params.nodeId) ? req.params.nodeId[0] : req.params.nodeId;
  const nodeId = typeof rawNodeId === "string" ? rawNodeId.trim() : "";
  const body = req.body;
  const allowedKeys = new Set(["label", "role", "productIds", "expectedRevision", "retired"]);
  if (!/^[A-Za-z0-9._:-]{2,128}$/.test(nodeId) ||
      !isRecord(body) ||
      Object.keys(body).some(key => !allowedKeys.has(key)) ||
      typeof body.label !== "string" || body.label.trim().length < 1 || body.label.trim().length > 120 ||
      typeof body.role !== "string" || !/^[A-Za-z0-9 _.-]{1,64}$/.test(body.role.trim()) ||
      !Array.isArray(body.productIds) || body.productIds.length > FLEET_CAPABILITY_PRODUCT_IDS.size ||
      body.productIds.some((id: unknown) => typeof id !== "string" || !FLEET_CAPABILITY_PRODUCT_IDS.has(id)) ||
      new Set(body.productIds).size !== body.productIds.length ||
      typeof body.expectedRevision !== "number" || !Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 0 ||
      (body.retired !== undefined && typeof body.retired !== "boolean")) {
    res.status(400).json({ error: "invalid_fleet_capability_configuration" });
    return;
  }

  const label = body.label.trim();
  const role = body.role.trim();
  const productIds = body.productIds as string[];
  const expectedRevision = body.expectedRevision as number;
  const retired = body.retired === true;
  const actorSubject = fleetCapabilityActorSubject(req);
  if (!actorSubject) {
    res.status(403).json({ error: "stable_pi_fleet_actor_subject_required" });
    return;
  }
  let client: Awaited<ReturnType<typeof pool.connect>> | null = null;
  let transactionStarted = false;
  try {
    await ensureFleetCapabilityTables();
    client = await pool.connect();
    await client.query("BEGIN");
    transactionStarted = true;
    type EnrolledNodeRow = { node_id: string; public_node_id: string | null };
    const enrolledNodes = await client.query<EnrolledNodeRow>(
      `SELECT k.node_id,k.public_node_id
       FROM pi_telemetry_node_keys k
       JOIN pi_telemetry_nodes n ON n.node_id=k.node_id AND n.owner_id=k.owner_id
       WHERE k.owner_id=$1 AND k.status='active' AND k.revoked_at IS NULL AND k.algorithm='Ed25519'
         AND (k.node_id=$2 OR k.public_node_id=$2)
       FOR SHARE OF k,n`,
      [ownerId, nodeId],
    );
    const enrolledNodesById = new Map<string, EnrolledNodeRow>();
    for (const row of enrolledNodes.rows) enrolledNodesById.set(row.node_id, row);
    const distinctEnrolledNodes = [...enrolledNodesById.values()];
    if (distinctEnrolledNodes.length > 1) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      res.status(409).json({ error: "ambiguous_owned_node_identity" });
      return;
    }
    const storageNodeId = distinctEnrolledNodes[0]?.node_id ?? nodeId;
    const nodeAliases = [...new Set([
      storageNodeId,
      nodeId,
      ...(distinctEnrolledNodes[0]?.public_node_id ? [distinctEnrolledNodes[0].public_node_id] : []),
    ])];
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))", [ownerId, storageNodeId]);
    const existing = await client.query<FleetCapabilityConfigRow>(
      `SELECT node_id, label, role, product_ids, revision::text AS revision, updated_at, retired
       FROM pi_fleet_capability_configs
       WHERE owner_id = $1 AND node_id = ANY($2::text[])
       ORDER BY node_id
       FOR UPDATE`,
      [ownerId, nodeAliases],
    );
    const canonicalConfig = existing.rows.find(row => row.node_id === storageNodeId);
    const legacyConfigs = existing.rows.filter(row => row.node_id !== storageNodeId);
    if ((canonicalConfig && legacyConfigs.length) || legacyConfigs.length > 1) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      res.status(409).json({ error: "fleet_capability_namespace_conflict" });
      return;
    }
    const previous = canonicalConfig ?? legacyConfigs[0];
    const currentRevision = previous ? Number(previous.revision) : 0;
    if (currentRevision !== expectedRevision) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      res.status(409).json({ error: "fleet_capability_revision_conflict", currentRevision });
      return;
    }

    if (previous && previous.node_id !== storageNodeId) {
      await client.query(
        `UPDATE pi_fleet_capability_configs SET node_id=$3
         WHERE owner_id=$1 AND node_id=$2`,
        [ownerId, previous.node_id, storageNodeId],
      );
      await client.query(
        `UPDATE pi_fleet_capability_history SET node_id=$3
         WHERE owner_id=$1 AND node_id=$2`,
        [ownerId, previous.node_id, storageNodeId],
      );
    }
    const revision = currentRevision + 1;
    const action = retired ? "retired" : previous ? "updated" : "created";
    const previousProductIds = previous?.product_ids ?? [];
    const saved = await client.query<FleetCapabilityConfigRow>(
      `INSERT INTO pi_fleet_capability_configs
         (owner_id, node_id, label, role, product_ids, revision, updated_at, retired)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, NOW(), $7)
       ON CONFLICT (owner_id, node_id) DO UPDATE SET
         label = EXCLUDED.label, role = EXCLUDED.role, product_ids = EXCLUDED.product_ids,
         revision = EXCLUDED.revision, updated_at = EXCLUDED.updated_at, retired = EXCLUDED.retired
       RETURNING node_id, label, role, product_ids, revision::text AS revision, updated_at, retired`,
      [ownerId, storageNodeId, label, role, JSON.stringify(productIds), revision, retired],
    );
    await client.query(
      `INSERT INTO pi_fleet_capability_history
         (owner_id, node_id, revision, label, role, actor_subject, previous_product_ids, product_ids, retired, action)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, $10)`,
      [ownerId, storageNodeId, revision, label, role, actorSubject, JSON.stringify(previousProductIds), JSON.stringify(productIds), retired, action],
    );
    await client.query("COMMIT");
    transactionStarted = false;
    const row = saved.rows[0]!;
    res.json({
      node: {
        nodeId,
        label: row.label,
        role: row.role,
        productIds: row.product_ids,
        revision: Number(row.revision),
        updatedAt: capabilityTimestamp(row.updated_at),
        retired: row.retired,
      },
    });
  } catch (error) {
    if (client && transactionStarted) {
      try { await client.query("ROLLBACK"); } catch { /* preserve the original failure */ }
    }
    logRouteError(req, error, "Pi fleet capability configuration write failed");
    res.status(503).json({ error: "fleet_capabilities_unavailable" });
  } finally {
    client?.release();
  }
});

// ── CRTA hash derivation ──────────────────────────────────────────────────────
function deriveCrta(nodeId: string, epochSeq: number, payloadStr: string, prevHash = "GENESIS"): string {
  return crypto
    .createHash("sha256")
    .update(`${nodeId}:${epochSeq}:${payloadStr}:${prevHash}`)
    .digest("hex");
}

const MAX_FUTURE_CLOCK_SKEW_MS = 5 * 60 * 1000;
const SIGNED_FLEET_FRESHNESS_MS = 150 * 1000;

function isFreshSignedIssueTime(issuedAtMs: number, capturedAtMs: number): boolean {
  const ageMs = capturedAtMs - issuedAtMs;
  return Number.isFinite(issuedAtMs) && ageMs >= 0 && ageMs <= SIGNED_FLEET_FRESHNESS_MS;
}

class ReceiptConflictError extends Error {
  constructor(message: string) {
    super(message);
  }
}

function logRouteError(req: Request, error: unknown, message: string): void {
  const requestLogger = (req as Request & {
    log?: { error: (context: object, message: string) => void };
  }).log;
  if (requestLogger) {
    requestLogger.error({ err: error }, message);
    return;
  }
  console.error(`[pi-telemetry] ${message}`, error);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isProductionRequest(req: Request): boolean {
  return process.env.NODE_ENV === "production" || req.app.get("env") === "production";
}

function parseBoundedPositiveInteger(value: unknown, maximum: number): number | null {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= maximum ? parsed : null;
}

function hasSignedReceiptFields(body: Record<string, unknown>): boolean {
  return ["formatVersion", "keyId", "signature", "issuedAt", "prevReceiptHash"]
    .some((field) => body[field] !== undefined);
}

export function parseNodeKeyRegistration(body: Record<string, unknown>): {
  nodeId: string;
  keyId: string;
  publicKeyPem: string;
} | null {
  const nodeId = typeof body.nodeId === "string" ? body.nodeId.trim() : "";
  const keyId = typeof body.keyId === "string" ? body.keyId.trim() : "";
  const publicKeyPem = typeof body.publicKeyPem === "string" ? body.publicKeyPem.trim() : "";
  if (
    !nodeId ||
    !/^[A-Za-z0-9._:-]{2,128}$/.test(nodeId) ||
    !/^[A-Za-z0-9._:-]{4,136}$/.test(keyId) ||
    !publicKeyPem
  ) return null;
  try {
    if (crypto.createPublicKey(publicKeyPem).asymmetricKeyType !== "ed25519") return null;
  } catch {
    return null;
  }
  return { nodeId, keyId, publicKeyPem };
}

function signingKeyFingerprint(publicKeyPem: string): string {
  const der = crypto.createPublicKey(publicKeyPem).export({ type: "spki", format: "der" });
  return crypto.createHash("sha256").update(der).digest("hex");
}

function bearerToken(req: Request): string | null {
  const header = req.header("authorization");
  const match = header?.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

function validEdgeApiKey(req: Request): boolean {
  const supplied = req.header("x-api-key")?.trim() || bearerToken(req) || "";
  const expected = process.env.KOJIE_API_KEY ?? "";
  if (!supplied || !expected) return false;
  const suppliedHash = crypto.createHash("sha256").update(supplied).digest();
  const expectedHash = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(suppliedHash, expectedHash);
}

function signedReceiptFromBody(body: Record<string, unknown>): SignedTelemetryReceipt | null {
  const nodeId = body.nodeId;
  const epochSeq = typeof body.epochSeq === "number" ? body.epochSeq : null;
  const payload = body.payload;
  const keyId = body.keyId;
  const issuedAt = body.issuedAt;
  const prevReceiptHash = body.prevReceiptHash;
  const signature = body.signature;

  if (
    body.formatVersion !== 1 ||
    typeof nodeId !== "string" ||
    !Number.isSafeInteger(epochSeq) ||
    !isRecord(payload) ||
    typeof keyId !== "string" ||
    typeof issuedAt !== "string" ||
    typeof prevReceiptHash !== "string" ||
    typeof signature !== "string"
  ) {
    return null;
  }

  return {
    formatVersion: 1,
    nodeId,
    keyId,
    algorithm: typeof body.algorithm === "string" ? body.algorithm : "Ed25519",
    epochSeq: epochSeq as number,
    issuedAt,
    payload,
    prevReceiptHash,
    signature,
  };
}

async function registerVerifiedTelemetryReceipt(
  req: Request,
  receipt: SignedTelemetryReceipt,
  role: string,
  label: string | undefined,
  ipAddress: string | undefined,
): Promise<{ id: number; receiptHash: string; verifiedAt: string; ownerId: string | null }> {
  type NodeKeyRow = {
    key_id: string;
    node_id: string;
    public_node_id: string | null;
    public_key_id: string | null;
    owner_id: string | null;
    deployment_id: string | null;
    public_key_pem: string;
    algorithm: string;
    status: string;
  };
  const keyResult = await pool.query<NodeKeyRow>(
    `SELECT key_id, node_id, public_node_id, public_key_id, owner_id, deployment_id,
            public_key_pem, algorithm, status
     FROM pi_telemetry_node_keys
     WHERE status = 'active' AND algorithm = 'Ed25519'
       AND (
         (public_node_id = $1 AND public_key_id = $2)
         OR (public_node_id IS NULL AND public_key_id IS NULL AND node_id = $1 AND key_id = $2)
       )`,
    [receipt.nodeId, receipt.keyId],
  );
  const verifiedKeys = keyResult.rows.filter((candidate) => {
    const expectedNodeId = candidate.public_node_id ?? candidate.node_id;
    const expectedKeyId = candidate.public_key_id ?? candidate.key_id;
    return expectedNodeId === receipt.nodeId &&
      expectedKeyId === receipt.keyId &&
      verifySignedTelemetryReceipt(receipt, candidate.public_key_pem).ok;
  });
  if (verifiedKeys.length !== 1) {
    const error = new Error("untrusted_node_key");
    (error as Error & { status?: number }).status = 403;
    throw error;
  }
  const key = verifiedKeys[0]!;
  const nodeStorageId = key.node_id;
  const ownerId = key.owner_id;
  const deploymentId = key.deployment_id;

  const verification = verifySignedTelemetryReceipt(receipt, key.public_key_pem);
  if (!verification.ok || !verification.receiptHash) {
    const error = new Error(verification.reason ?? "receipt_verification_failed");
    (error as Error & { status?: number }).status = 422;
    throw error;
  }

  const now = new Date();
  const issuedAtMs = new Date(receipt.issuedAt).getTime();
  if (issuedAtMs > now.getTime() + MAX_FUTURE_CLOCK_SKEW_MS) {
    const error = new Error("receipt_timestamp_out_of_policy");
    (error as Error & { status?: number }).status = 422;
    throw error;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const nodeLabel = label ?? `${role === "relay" ? "Relay" : "Field"} Node — ${receipt.nodeId.slice(-6)}`;
    await client.query(
      `INSERT INTO pi_telemetry_nodes (node_id, role, label, last_seen, status, ip_address, owner_id, deployment_id)
       VALUES ($1, $2, $3, NULL, 'stale', $4, $5, $6)
       ON CONFLICT (node_id) DO UPDATE SET
         label = COALESCE(EXCLUDED.label, pi_telemetry_nodes.label),
         ip_address = COALESCE(EXCLUDED.ip_address, pi_telemetry_nodes.ip_address),
         owner_id = EXCLUDED.owner_id,
         deployment_id = EXCLUDED.deployment_id`,
      [nodeStorageId, role, nodeLabel, ipAddress ?? req.ip, ownerId, deploymentId],
    );

    type ChainState = { last_verified_seq: string | null; last_verified_receipt_hash: string | null };
    const chainResult = await client.query<ChainState>(
      `SELECT last_verified_seq, last_verified_receipt_hash
       FROM pi_telemetry_nodes WHERE node_id = $1 FOR UPDATE`,
      [nodeStorageId],
    );
    const chain = chainResult.rows[0];
    const previousSequence = chain?.last_verified_seq === null || chain?.last_verified_seq === undefined
      ? null
      : Number(chain.last_verified_seq);
    const expectedPreviousHash = chain?.last_verified_receipt_hash ?? "GENESIS";

    const chainConflict = previousSequence === null
      ? receipt.prevReceiptHash !== "GENESIS"
      : receipt.epochSeq !== previousSequence + 1 || receipt.prevReceiptHash !== expectedPreviousHash;
    if (chainConflict) {
      // The Hub may have committed this exact receipt while the Pi lost the
      // response. Reconcile only a byte-for-byte-equivalent signed receipt;
      // key status, signature, and timestamp policy were checked above.
      // Only the current chain head can be reconciled: accepting a historical
      // receipt would regress the Pi's local sequence after another writer.
      if (previousSequence !== receipt.epochSeq ||
          expectedPreviousHash !== verification.receiptHash) {
        throw new ReceiptConflictError("receipt_sequence_or_chain_reference_conflict");
      }
      type ExistingReceiptRow = { id: number; verified_at: Date | string };
      const existingResult = await client.query<ExistingReceiptRow>(
        `SELECT id, verified_at
         FROM pi_telemetry_packets
         WHERE node_id = $1 AND epoch_seq = $2 AND receipt_hash = $3
           AND key_id = $4 AND issued_at = $5 AND prev_receipt_hash = $6
           AND signature = $7 AND receipt_version = $8
           AND accepted = TRUE AND crypto_status = 'verified'
           AND owner_id IS NOT DISTINCT FROM $9`,
        [
          nodeStorageId,
          receipt.epochSeq,
          verification.receiptHash,
          key.key_id,
          receipt.issuedAt,
          receipt.prevReceiptHash,
          receipt.signature,
          receipt.formatVersion,
          ownerId,
        ],
      );
      const existing = existingResult.rows[0];
      if (existing) {
        await client.query("COMMIT");
        return {
          id: existing.id,
          receiptHash: verification.receiptHash,
          verifiedAt: new Date(existing.verified_at).toISOString(),
          ownerId,
        };
      }
      if (previousSequence === null) {
        throw new ReceiptConflictError("initial_receipt_must_reference_genesis");
      }
      throw new ReceiptConflictError("receipt_sequence_or_chain_reference_conflict");
    }

    type PacketRow = { id: number };
    const packetResult = await client.query<PacketRow>(
      `INSERT INTO pi_telemetry_packets (
         node_id, epoch_seq, payload, crta_hash, verified, accepted, receipt_version,
         key_id, issued_at, prev_receipt_hash, signature, receipt_hash, crypto_status,
         verified_at, owner_id, deployment_id
       )
       VALUES ($1, $2, $3, $4, TRUE, TRUE, $5, $6, $7, $8, $9, $10, 'verified', $11, $12, $13)
       RETURNING id`,
      [
        nodeStorageId,
        receipt.epochSeq,
        JSON.stringify(receipt.payload),
        verification.receiptHash,
        receipt.formatVersion,
        key.key_id,
        receipt.issuedAt,
        receipt.prevReceiptHash,
        receipt.signature,
        verification.receiptHash,
        now,
        ownerId,
        deploymentId,
      ],
    );
    await client.query(
      `UPDATE pi_telemetry_nodes
       SET last_seen = $4,
           status = $5,
           ip_address = COALESCE($6, ip_address),
           last_verified_seq = $2,
           last_verified_receipt_hash = $3,
           last_verified_at = $4
       WHERE node_id = $1`,
      [
        nodeStorageId,
        receipt.epochSeq,
        verification.receiptHash,
        now,
        isFreshSignedIssueTime(issuedAtMs, now.getTime()) ? "online" : "stale",
        ipAddress ?? req.ip ?? null,
      ],
    );
    await client.query("COMMIT");

    return {
      id: packetResult.rows[0].id,
      receiptHash: verification.receiptHash,
      verifiedAt: now.toISOString(),
      ownerId,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// ── POST /api/telemetry/ingest ────────────────────────────────────────────────
router.post("/telemetry/ingest", async (req: Request, res: Response) => {
  const body = isRecord(req.body) ? req.body : {};
  const hasSignedFields = hasSignedReceiptFields(body);
  if (isProductionRequest(req) && !hasSignedFields) {
    res.status(403).json({ error: "signed_enrollment_required" });
    return;
  }
  const nodeId = typeof body.nodeId === "string" ? body.nodeId : "";
  const role = typeof body.role === "string" ? body.role : "field";
  const label = typeof body.label === "string" ? body.label : undefined;
  const epochSeq = typeof body.epochSeq === "number" ? body.epochSeq : undefined;
  const payload = isRecord(body.payload) ? body.payload : {};
  const prevCrtaHash = typeof body.prevCrtaHash === "string" ? body.prevCrtaHash : undefined;
  const ipAddress = typeof body.ipAddress === "string" ? body.ipAddress : undefined;

  if (!nodeId || epochSeq === undefined) {
    res.status(400).json({ error: "nodeId and epochSeq are required" });
    return;
  }

  try {
    if (hasSignedFields) {
      const signedReceipt = signedReceiptFromBody(body);
      if (!signedReceipt) {
        res.status(400).json({ error: "invalid_signed_receipt_shape" });
        return;
      }
      if (Object.hasOwn(payload, "nucleusTelemetry") &&
          (process.platform !== "darwin" || process.arch !== "arm64")) {
        res.status(409).json({ error: "native_mac_hub_decoder_required" });
        return;
      }
      let nucleus;
      try { nucleus = decodePiNucleusTelemetry(payload); }
      catch {
        res.status(400).json({ error: "invalid_pi1_nc2_telemetry" });
        return;
      }

      await ensurePiTelemetryTables();
      const verified = await registerVerifiedTelemetryReceipt(req, signedReceipt, role, label, ipAddress);
      const receipt = {
        id: verified.id,
        nodeId,
        role,
        epochSeq,
        crtaHash: verified.receiptHash,
        receivedAt: verified.verifiedAt,
        payload,
        accepted: true,
        ...(nucleus ? { nucleusCompression: { ...nucleus.observation, encoderNodeId: nodeId } } : {}),
        verification: {
          status: "verified",
          method: "Ed25519",
          keyId: signedReceipt.keyId,
          receiptHash: verified.receiptHash,
          verifiedAt: verified.verifiedAt,
        },
      };
      broadcast({ type: "packet", ...receipt }, verified.ownerId);
      const [{ getEffectivePipelineMode }, { signHubAck }, { pcm4CodebookRegistry }] = await Promise.all([
        import("./nucleus-pipeline-control.js"),
        import("../lib/hubAckSigner.js"),
        import("../services/pcm4CodebookRegistry.js"),
      ]);
      const [desiredPipelineMode, codebookSyncBundle] = await Promise.all([
        getEffectivePipelineMode(verified.ownerId, nodeId),
        pcm4CodebookRegistry.activeSyncBundle().catch(() => null),
      ]);
      const activeCodebookHint = codebookSyncBundle
        ? {
            activeDigest: codebookSyncBundle.active?.artifactDigest ?? null,
            codebookId: codebookSyncBundle.active?.codebookId ?? null,
            state: codebookSyncBundle.active?.state ?? null,
            revokedDigests: codebookSyncBundle.revokedDigests,
          }
        : null;
      const hubAck = signHubAck({
        nodeId,
        epochSeq,
        receiptHash: verified.receiptHash,
        accepted: true,
        verifiedAt: verified.verifiedAt,
        desiredPipelineMode: desiredPipelineMode
          ? {
              mode: desiredPipelineMode.mode,
              source: desiredPipelineMode.source,
              receiptHash: desiredPipelineMode.receiptHash,
              updatedAt: desiredPipelineMode.updatedAt,
            }
          : null,
        nucleusRestoredSha256: nucleus?.observation?.restoredSha256 ?? null,
      });
      res.json({
        ok: true,
        receipt,
        ...(desiredPipelineMode ? { desiredPipelineMode } : {}),
        ...(activeCodebookHint ? { activeCodebookHint } : {}),
        hubAck,
      });
      if (nucleus?.observation) {
        void import("../lib/pi2VerigateForwarder.js")
          .then(({ forwardNucleusEnvelopeToPi2Verigate }) =>
            forwardNucleusEnvelopeToPi2Verigate({
              nodeId,
              profile: nucleus.observation.profile,
              originalSha256: nucleus.observation.originalSha256,
              restoredSha256: nucleus.observation.restoredSha256,
              originalLength: nucleus.observation.originalBytes,
              restoredLength: nucleus.observation.originalBytes,
              signedPayload: receiptSigningPayload(signedReceipt),
              signatureBase64: signedReceipt.signature,
            })
          )
          .catch(() => {});
      }
      return;
    }

    await ensurePiTelemetryTables();
    const payloadStr = JSON.stringify(payload);
    const crtaHash = deriveCrta(nodeId, epochSeq, payloadStr, prevCrtaHash ?? "GENESIS");
    const now = new Date();

    // Upsert node
    const nodeLabel = label ?? `${role === "relay" ? "Relay" : "Field"} Node — ${nodeId.slice(-6)}`;
    await pool.query(
      `INSERT INTO pi_telemetry_nodes (node_id, role, label, last_seen, status, ip_address)
       VALUES ($1, $2, $3, $4, 'online', $5)
       ON CONFLICT (node_id) DO UPDATE SET
         last_seen  = EXCLUDED.last_seen,
         status     = 'online',
         ip_address = COALESCE(EXCLUDED.ip_address, pi_telemetry_nodes.ip_address),
         label      = COALESCE(EXCLUDED.label, pi_telemetry_nodes.label)`,
      [nodeId, role, nodeLabel, now, ipAddress ?? req.ip]
    );

    // Insert packet
    type PacketRow = { id: number };
    const { rows } = await pool.query<PacketRow>(
      `INSERT INTO pi_telemetry_packets (
         node_id, epoch_seq, payload, crta_hash, verified, accepted, crypto_status, crypto_error
       ) VALUES ($1, $2, $3, $4, FALSE, TRUE, 'legacy', 'legacy_receipt_not_independently_verifiable')
       RETURNING id`,
      [nodeId, epochSeq, payloadStr, crtaHash]
    );

    const receipt = {
      id: rows[0].id,
      nodeId,
      role,
      epochSeq,
      crtaHash,
      receivedAt: now.toISOString(),
      payload,
      accepted: true,
      verification: {
        status: "legacy",
        reason: "legacy_receipt_not_independently_verifiable",
      },
    };

    // Legacy receipts are ownerless, so never fan them out to customer SSE
    // subscribers. Signed receipts are broadcast only to their verified owner.
    res.setHeader("X-Telemetry-Compatibility", "legacy-unsigned-development-only");

    res.json({ ok: true, receipt });
  } catch (err) {
    if (err instanceof ReceiptConflictError || (err as Error & { code?: string }).code === "23505") {
      res.status(409).json({ error: err instanceof Error ? err.message : "receipt_conflict" });
      return;
    }
    const status = (err as Error & { status?: number }).status;
    if (status && status >= 400 && status < 500) {
      res.status(status).json({ error: (err as Error).message });
      return;
    }
    logRouteError(req, err, "pi telemetry ingest failed");
    res.status(500).json({ error: "ingest_failed" });
  }
});

// ── POST /api/telemetry/edge-heartbeat ────────────────────────────────────────
// Mac Mini Edge Server registration beacon. This is operational presence
// evidence only; it does not claim that the codec or AI workload is healthy.
router.post("/telemetry/edge-heartbeat", async (req: Request, res: Response) => {
  if (!validEdgeApiKey(req)) {
    res.status(401).json({ error: "valid_edge_api_key_required" });
    return;
  }

  const body = isRecord(req.body) ? req.body : {};
  const nodeId = typeof body.nodeId === "string" ? body.nodeId.trim() : "";
  const edgePort = typeof body.edgePort === "string" || typeof body.edgePort === "number"
    ? Number(body.edgePort)
    : NaN;
  if (!/^[A-Za-z0-9._:-]{2,128}$/.test(nodeId) || !Number.isInteger(edgePort) || edgePort < 1 || edgePort > 65535) {
    res.status(400).json({ error: "valid_node_id_and_edge_port_required" });
    return;
  }

  try {
    await ensurePiTelemetryTables();
    const now = new Date();
    const label = `Edge AI Server — unpaired — ${nodeId.slice(-12)}`;
    const ipAddress = req.ip ?? null;
    const result = await pool.query(
      `INSERT INTO pi_telemetry_nodes (node_id, role, label, last_seen, status, ip_address)
       VALUES ($1, 'edge', $2, $3, 'online', $4)
       ON CONFLICT (node_id) DO UPDATE SET
         role = 'edge',
         label = EXCLUDED.label,
         last_seen = EXCLUDED.last_seen,
          status = 'online',
          ip_address = COALESCE(EXCLUDED.ip_address, pi_telemetry_nodes.ip_address)
        WHERE pi_telemetry_nodes.owner_id IS NULL
        RETURNING node_id`,
      [nodeId, label, now, ipAddress],
    );
    if (!result.rows.length) {
      res.status(409).json({ error: "owner_bound_edge_identity_collision" });
      return;
    }
    broadcast({
      type: "node-heartbeat",
      nodeId,
      role: "edge",
      label,
      status: "online",
      edgePort,
      pairingStatus: "unpaired",
      lastSeen: now.toISOString(),
      ipAddress,
    });
    res.json({
      ok: true,
      node: {
        nodeId,
        role: "edge",
        label,
        status: "online",
        edgePort,
        pairingStatus: "unpaired",
        lastSeen: now.toISOString(),
        ipAddress,
      },
    });
  } catch (error) {
    logRouteError(req, error, "edge heartbeat failed");
    res.status(500).json({ error: "edge_heartbeat_failed" });
  }
});

// Owner-authorized one-time pairing: the ticket is returned only over the
// authenticated Hub session and its hash alone is retained in the database.
router.post("/telemetry/edge/pairing-tickets", requirePiTelemetryOwner, async (req: Request, res: Response) => {
  const body = isRecord(req.body) ? req.body : {};
  const nodeId = typeof body.nodeId === "string" ? body.nodeId.trim() : "";
  if (Object.keys(body).length !== 1 || !Object.prototype.hasOwnProperty.call(body, "nodeId") ||
      !/^[A-Za-z0-9._:-]{2,128}$/.test(nodeId)) {
    res.status(400).json({ error: "valid_node_id_required" });
    return;
  }
  try {
    await ensurePiTelemetryTables();
    const ownerId = (req as any).piTelemetryOwnerId as string;
    const existingIdentity = await pool.query(
      "SELECT owner_id FROM edge_node_identities WHERE node_id=$1",
      [nodeId],
    );
    if (existingIdentity.rows.length) {
      res.status(existingIdentity.rows[0].owner_id === ownerId ? 409 : 403)
        .json({ error: existingIdentity.rows[0].owner_id === ownerId ? "edge_identity_already_enrolled" : "node_not_owned_by_session" });
      return;
    }
    const existingNode = await pool.query(
      "SELECT owner_id FROM pi_telemetry_nodes WHERE node_id=$1",
      [nodeId],
    );
    if (existingNode.rows.length) {
      res.status(409).json({ error: "node_id_unavailable_for_pairing" });
      return;
    }
    const token = crypto.randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + 5 * 60_000);
    await pool.query(
      `INSERT INTO edge_pairing_tickets(token_hash, owner_id, node_id, expires_at)
       VALUES($1, $2, $3, $4)`,
      [crypto.createHash("sha256").update(token).digest("hex"), ownerId, nodeId, expiresAt],
    );
    res.setHeader("Cache-Control", "private, no-store");
    res.status(201).json({ nodeId, pairingCredential: token, expiresAt: expiresAt.toISOString() });
  } catch (error) {
    logRouteError(req, error, "Edge pairing ticket issuance failed");
    res.status(503).json({ error: "edge_pairing_ticket_unavailable" });
  }
});

router.post("/telemetry/edge/enroll", async (req: Request, res: Response) => {
  const body = isRecord(req.body) ? req.body : {};
  const nodeId = typeof body.nodeId === "string" ? body.nodeId.trim() : "";
  const credential = typeof body.pairingCredential === "string" ? body.pairingCredential : "";
  const publicKeyPem = typeof body.publicKeyPem === "string" ? body.publicKeyPem : "";
  const enrollmentFields = ["nodeId", "pairingCredential", "publicKeyPem"];
  if (Object.keys(body).length !== enrollmentFields.length ||
      enrollmentFields.some(field => !Object.prototype.hasOwnProperty.call(body, field)) ||
      !/^[A-Za-z0-9._:-]{2,128}$/.test(nodeId) || credential.length < 32 || credential.length > 512) {
    res.status(400).json({ error: "invalid_edge_enrollment_request" });
    return;
  }
  let publicKey: crypto.KeyObject;
  try {
    publicKey = crypto.createPublicKey(publicKeyPem);
    if (publicKey.asymmetricKeyType !== "ed25519") throw new Error("wrong_key_type");
  } catch {
    res.status(400).json({ error: "valid_ed25519_public_key_required" });
    return;
  }
  try {
    await ensurePiTelemetryTables();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const tokenHash = crypto.createHash("sha256").update(credential).digest("hex");
      const ticket = await client.query(
        `SELECT id, owner_id, node_id FROM edge_pairing_tickets
         WHERE token_hash=$1 AND expires_at>NOW() AND consumed_at IS NULL FOR UPDATE`,
        [tokenHash],
      );
      if (!ticket.rows.length || ticket.rows[0].node_id !== nodeId) {
        await client.query("ROLLBACK");
        res.status(403).json({ error: "valid_unconsumed_pairing_credential_required" });
        return;
      }
      const { owner_id: ownerId } = ticket.rows[0];
      const fingerprint = crypto.createHash("sha256")
        .update(publicKey.export({ type: "spki", format: "der" })).digest("hex");
      const existing = await client.query(
        "SELECT owner_id, public_key_pem FROM edge_node_identities WHERE node_id=$1 FOR UPDATE",
        [nodeId],
      );
      if (existing.rows.length) {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "edge_identity_already_enrolled_repair_required" });
        return;
      }
      const occupied = await client.query(
        "SELECT owner_id FROM pi_telemetry_nodes WHERE node_id=$1 FOR UPDATE",
        [nodeId],
      );
      if (occupied.rows.length && occupied.rows[0].owner_id !== ownerId) {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "node_id_owned_by_another_identity" });
        return;
      }
      await client.query(
        `INSERT INTO edge_node_identities(node_id, owner_id, public_key_pem, key_fingerprint)
         VALUES($1, $2, $3, $4)`,
        [nodeId, ownerId, publicKeyPem, fingerprint],
      );
      await client.query(
        `INSERT INTO pi_telemetry_nodes(node_id, owner_id, role, label, status)
         VALUES($1, $2, 'edge', $3, 'unknown')
         ON CONFLICT(node_id) DO NOTHING`,
        [nodeId, ownerId, `Mac Mini Edge — ${nodeId.slice(-12)}`],
      );
      await client.query(
        "UPDATE edge_pairing_tickets SET consumed_at=NOW() WHERE id=$1 AND consumed_at IS NULL",
        [ticket.rows[0].id],
      );
      await client.query("COMMIT");
      res.status(201).json({ ok: true, nodeId, keyFingerprint: fingerprint });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      res.status(409).json({ error: "edge_identity_collision" });
      return;
    }
    logRouteError(req, error, "Edge enrollment failed");
    res.status(503).json({ error: "edge_enrollment_unavailable" });
  }
});

// Canonical signature bytes are UTF-8 JSON.stringify({nodeId,sequence,timestamp,nonce})
// in exactly that property order; the wire object contains only these four fields
// plus signature. The enrolled Ed25519 key is the sole authority.
router.post("/telemetry/edge/signed-heartbeat", async (req: Request, res: Response) => {
  const body = isRecord(req.body) ? req.body : {};
  const nodeId = typeof body.nodeId === "string" ? body.nodeId : "";
  const sequence = body.sequence;
  const timestamp = typeof body.timestamp === "string" ? body.timestamp : "";
  const nonce = typeof body.nonce === "string" ? body.nonce : "";
  const signature = typeof body.signature === "string" ? body.signature : "";
  const expectedFields = ["nodeId", "sequence", "timestamp", "nonce", "signature"];
  if (Object.keys(body).length !== expectedFields.length ||
      expectedFields.some(field => !Object.prototype.hasOwnProperty.call(body, field)) ||
      !/^[A-Za-z0-9._:-]{2,128}$/.test(nodeId) || !Number.isSafeInteger(sequence) ||
      (sequence as number) < 1 || !Number.isFinite(Date.parse(timestamp)) ||
      Math.abs(Date.now() - Date.parse(timestamp)) > 120_000 ||
      !/^[A-Za-z0-9_-]{16,128}$/.test(nonce) || !/^[A-Za-z0-9+/=]{80,256}$/.test(signature)) {
    res.status(400).json({ error: "invalid_signed_edge_heartbeat" });
    return;
  }
  try {
    await ensurePiTelemetryTables();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const identity = await client.query(
        `SELECT owner_id, public_key_pem, last_sequence FROM edge_node_identities
         WHERE node_id=$1 FOR UPDATE`,
        [nodeId],
      );
      if (!identity.rows.length) {
        await client.query("ROLLBACK");
        res.status(403).json({ error: "enrolled_edge_identity_required" });
        return;
      }
      const row = identity.rows[0];
      const canonicalBytes = Buffer.from(JSON.stringify({ nodeId, sequence, timestamp, nonce }), "utf8");
      let verified = false;
      try {
        verified = crypto.verify(null, canonicalBytes, crypto.createPublicKey(row.public_key_pem), Buffer.from(signature, "base64"));
      } catch {
        verified = false;
      }
      if (!verified) {
        await client.query("ROLLBACK");
        res.status(401).json({ error: "edge_signature_invalid" });
        return;
      }
      if (Number(sequence) <= Number(row.last_sequence)) {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "edge_heartbeat_replay" });
        return;
      }
      const ownerNode = await client.query(
        `UPDATE pi_telemetry_nodes SET role='edge', last_seen=NOW(), status='online',
             ip_address=COALESCE($3, ip_address)
         WHERE node_id=$1 AND owner_id=$2
         RETURNING node_id, label`,
        [nodeId, row.owner_id, req.ip ?? null],
      );
      if (!ownerNode.rows.length) {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "edge_owner_binding_mismatch" });
        return;
      }
      await client.query(
        "UPDATE edge_node_identities SET last_sequence=$2, last_seen_at=NOW() WHERE node_id=$1 AND owner_id=$3",
        [nodeId, sequence, row.owner_id],
      );
      await client.query("COMMIT");
      const now = new Date().toISOString();
      broadcast({ type: "node-heartbeat", nodeId, role: "edge", label: ownerNode.rows[0].label, status: "online", lastSeen: now }, row.owner_id);
      res.json({ ok: true, nodeId, status: "online", lastSeen: now });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    logRouteError(req, error, "Signed Edge heartbeat failed");
    res.status(503).json({ error: "signed_edge_heartbeat_unavailable" });
  }
});

// ── PI2 one-time enrollment — issues no reusable device credential ───────────
router.post("/telemetry/pi2/bootstrap-tokens", requirePiOperatorAdmin, async (req: Request, res: Response) => {
  const nodeId = typeof req.body?.nodeId === "string" ? req.body.nodeId.trim() : "";
  if (!/^[A-Za-z0-9._:-]{2,128}$/.test(nodeId)) {
    res.status(400).json({ error: "invalid_node_id" });
    return;
  }
  const ownerId = piTelemetryOwnerId(req);
  if (!ownerId) {
    res.status(403).json({ error: "stable_pi_fleet_owner_identity_required" });
    return;
  }
  const deploymentId = process.env.PI_TELEMETRY_DEPLOYMENT_ID?.trim() || null;
  if (deploymentId && !/^[A-Za-z0-9._:-]{2,128}$/.test(deploymentId)) {
    res.status(503).json({ error: "pi_telemetry_deployment_identity_invalid" });
    return;
  }
  const tokenId = crypto.randomUUID();
  const secret = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
  try {
    await ensurePiTelemetryTables();
    const inserted = await pool.query<{ created_at: Date | string }>(
      `INSERT INTO pi_telemetry_bootstrap_tokens
         (token_id, node_id, token_hash, expires_at, owner_id, deployment_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING created_at`,
      [tokenId, nodeId, crypto.createHash("sha256").update(secret).digest("hex"), expiresAt, ownerId, deploymentId],
    );
    const issuedAt = new Date(inserted.rows[0].created_at).toISOString();
    res.status(201).json({
      ticketId: tokenId,
      nodeId,
      enrollmentToken: `${tokenId}.${secret}`,
      issuedAt,
      expiresAt: expiresAt.toISOString(),
      oneTime: true,
    });
  } catch (error) {
    logRouteError(req, error, "PI2 bootstrap token issuance failed");
    res.status(500).json({ error: "pi2_bootstrap_token_issuance_failed" });
  }
});

router.get(
  "/telemetry/pi2/bootstrap-tokens/:ticketId/status",
  requirePiOperatorAdmin,
  async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "private, no-store");
    const ownerId = piTelemetryOwnerId(req);
    if (!ownerId) {
      res.status(403).json({ error: "stable_pi_fleet_owner_identity_required" });
      return;
    }
    const ticketId = Array.isArray(req.params.ticketId) ? req.params.ticketId[0] : req.params.ticketId;
    if (!ticketId || ticketId.length > 128) {
      res.status(400).json({ error: "invalid_pi2_bootstrap_ticket_id" });
      return;
    }
    try {
      await ensurePiTelemetryTables();
      const result = await pool.query<{
        created_at: Date | string;
        node_id: string;
        expires_at: Date | string;
        consumed_at: Date | string | null;
        enrolled_key_id: string | null;
        enrolled_public_key_id: string | null;
      }>(
        `SELECT t.created_at, t.node_id, t.expires_at, t.consumed_at, t.enrolled_key_id,
                k.public_key_id AS enrolled_public_key_id
         FROM pi_telemetry_bootstrap_tokens t
         LEFT JOIN pi_telemetry_node_keys k ON k.key_id = t.enrolled_key_id
         WHERE t.token_id = $1 AND t.owner_id = $2`,
        [ticketId, ownerId],
      );
      const row = result.rows[0];
      if (!row) {
        res.status(404).json({ error: "pi2_bootstrap_ticket_not_found" });
        return;
      }
      res.json({
        ticketId,
        issuedAt: new Date(row.created_at).toISOString(),
        nodeId: row.node_id,
        expiresAt: new Date(row.expires_at).toISOString(),
        consumedAt: row.consumed_at ? new Date(row.consumed_at).toISOString() : null,
        enrolledKeyId: row.enrolled_public_key_id ?? row.enrolled_key_id ?? null,
      });
    } catch (error) {
      logRouteError(req, error, "PI2 bootstrap ticket status lookup failed");
      res.status(500).json({ error: "pi2_bootstrap_ticket_status_failed" });
    }
  },
);

router.post("/telemetry/pi2/enroll", async (req: Request, res: Response) => {
  const body = isRecord(req.body) ? req.body : {};
  const parsedRegistration = parseNodeKeyRegistration(body);
  const registration = parsedRegistration &&
    typeof body.nodeId === "string" &&
    body.nodeId === parsedRegistration.nodeId &&
    typeof body.keyId === "string" &&
    body.keyId === parsedRegistration.keyId &&
    typeof body.publicKeyPem === "string"
    ? { ...parsedRegistration, publicKeyPem: body.publicKeyPem }
    : null;
  const token = bearerToken(req);
  const [tokenId, secret, extra] = token?.split(".") ?? [];
  if (!registration || !tokenId || !secret || extra) {
    res.status(400).json({ error: "invalid_pi2_enrollment_request" });
    return;
  }
  const tokenHash = crypto.createHash("sha256").update(secret).digest("hex");
  const client = await pool.connect();
  try {
    await ensurePiTelemetryTables();
    await client.query("BEGIN");
    const tokenResult = await client.query<{
      node_id: string;
      owner_id: string | null;
      deployment_id: string | null;
      token_hash: string;
      expires_at: Date | string;
      consumed_at: Date | string | null;
      enrolled_key_id: string | null;
    }>(
      `SELECT node_id, owner_id, deployment_id, token_hash, expires_at, consumed_at, enrolled_key_id
       FROM pi_telemetry_bootstrap_tokens WHERE token_id = $1 FOR UPDATE`,
      [tokenId],
    );
    const row = tokenResult.rows[0];
    const hashMatches = row
      && row.token_hash.length === tokenHash.length
      && crypto.timingSafeEqual(Buffer.from(row.token_hash), Buffer.from(tokenHash));
    if (!row || !hashMatches || row.node_id !== registration.nodeId) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "invalid_or_expired_pi2_enrollment_token" });
      return;
    }
    if (!row.owner_id) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "legacy_unscoped_ticket_requires_reissue" });
      return;
    }
    const storageNodeId = scopedNodeId(row.owner_id, row.node_id);

    // A consumed ticket may only recover a lost response for the exact same
    // active key. It cannot authorize key replacement or key rotation.
    if (row.consumed_at) {
      const existingResult = row.enrolled_key_id
        ? await client.query<{
          key_id: string; node_id: string; public_node_id: string | null;
          public_key_id: string | null; public_key_pem: string; owner_id: string | null; status: string;
        }>(
          `SELECT key_id, node_id, public_node_id, public_key_id, public_key_pem, owner_id, status
           FROM pi_telemetry_node_keys WHERE key_id = $1 FOR UPDATE`,
          [row.enrolled_key_id],
        )
        : { rows: [] };
      const existing = existingResult.rows[0];
      if (
        !existing ||
        existing.status !== "active" ||
        existing.owner_id !== row.owner_id ||
        existing.public_key_id !== registration.keyId ||
        existing.public_node_id !== registration.nodeId ||
        existing.node_id !== storageNodeId ||
        existing.public_key_pem !== registration.publicKeyPem
      ) {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "pi2_enrollment_retry_key_mismatch" });
        return;
      }
      await client.query("COMMIT");
      res.status(200).json({
        key: { keyId: registration.keyId, nodeId: registration.nodeId, algorithm: "Ed25519", status: "active" },
      });
      return;
    }

    if (new Date(row.expires_at).getTime() <= Date.now()) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "invalid_or_expired_pi2_enrollment_token" });
      return;
    }

    // A replacement ticket can recover a lost response only for the same
    // owner-bound identity and byte-for-byte identical public key.
    const existingResult = await client.query<{
      key_id: string; node_id: string; public_node_id: string | null;
      public_key_id: string | null; public_key_pem: string; owner_id: string | null; status: string;
    }>(
      `SELECT key_id, node_id, public_node_id, public_key_id, public_key_pem, owner_id, status
       FROM pi_telemetry_node_keys
       WHERE owner_id = $1 AND public_node_id = $2 AND public_key_id = $3
       FOR UPDATE`,
      [row.owner_id, registration.nodeId, registration.keyId],
    );
    const existing = existingResult.rows[0];
    if (existing) {
      if (
        existing.status !== "active" ||
        existing.node_id !== storageNodeId ||
        existing.public_key_pem !== registration.publicKeyPem
      ) {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "pi2_enrollment_retry_key_mismatch" });
        return;
      }
      await client.query(
        `UPDATE pi_telemetry_bootstrap_tokens
         SET consumed_at = NOW(), enrolled_key_id = $2
         WHERE token_id = $1 AND consumed_at IS NULL`,
        [tokenId, existing.key_id],
      );
      await client.query("COMMIT");
      res.status(200).json({
        key: { keyId: registration.keyId, nodeId: registration.nodeId, algorithm: "Ed25519", status: "active" },
      });
      return;
    }

    const fingerprint = signingKeyFingerprint(registration.publicKeyPem);
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [fingerprint]);
    const boundKeys = await client.query<{ owner_id: string | null; public_key_pem: string }>(
      `SELECT owner_id, public_key_pem FROM pi_telemetry_node_keys FOR UPDATE`,
    );
    if (boundKeys.rows.some((candidate) => {
      try {
        return candidate.owner_id !== row.owner_id &&
          signingKeyFingerprint(candidate.public_key_pem) === fingerprint;
      } catch {
        return false;
      }
    })) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "pi2_signing_key_already_bound_to_another_scope" });
      return;
    }

    const storedKeyId = `scoped-key:${crypto.randomUUID()}`;
    await client.query(
      `INSERT INTO pi_telemetry_node_keys
         (key_id, node_id, public_key_pem, algorithm, status, public_node_id, public_key_id, owner_id, deployment_id)
       VALUES ($1, $2, $3, 'Ed25519', 'active', $4, $5, $6, $7)`,
      [
        storedKeyId,
        storageNodeId,
        registration.publicKeyPem,
        registration.nodeId,
        registration.keyId,
        row.owner_id,
        row.deployment_id,
      ],
    );
    await client.query(
      `UPDATE pi_telemetry_bootstrap_tokens
       SET consumed_at = NOW(), enrolled_key_id = $2
       WHERE token_id = $1 AND consumed_at IS NULL`,
      [tokenId, storedKeyId],
    );
    await client.query("COMMIT");
    res.status(201).json({ key: { keyId: registration.keyId, nodeId: registration.nodeId, algorithm: "Ed25519", status: "active" } });
  } catch (error) {
    await client.query("ROLLBACK");
    if ((error as Error & { code?: string }).code === "23505") {
      res.status(409).json({ error: "node_key_id_already_registered" });
      return;
    }
    logRouteError(req, error, "PI2 enrollment failed");
    res.status(500).json({ error: "pi2_enrollment_failed" });
  } finally {
    client.release();
  }
});

// ── Node signing-key registry (operator-administered only) ───────────────────
// A node can never attach or replace its own key during ingest. Operators enroll
// a public Ed25519 key first, then the node proves possession on every v1 receipt.
router.post("/telemetry/node-keys", requirePiGlobalOperatorAdmin, async (req: Request, res: Response) => {
  const body = isRecord(req.body) ? req.body : {};
  const registration = parseNodeKeyRegistration(body);
  if (!registration) {
    res.status(400).json({ error: "invalid_node_key_registration" });
    return;
  }

  const client = await pool.connect();
  try {
    await ensurePiTelemetryTables();
    await client.query("BEGIN");
    const fingerprint = signingKeyFingerprint(registration.publicKeyPem);
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [fingerprint]);
    const boundKeys = await client.query<{ public_key_pem: string }>(
      `SELECT public_key_pem FROM pi_telemetry_node_keys FOR UPDATE`,
    );
    if (boundKeys.rows.some((candidate) => {
      try {
        return signingKeyFingerprint(candidate.public_key_pem) === fingerprint;
      } catch {
        return false;
      }
    })) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "signing_key_already_registered" });
      return;
    }
    await client.query(
      `INSERT INTO pi_telemetry_node_keys (key_id, node_id, public_key_pem, algorithm, status)
       VALUES ($1, $2, $3, 'Ed25519', 'active')`,
      [registration.keyId, registration.nodeId, registration.publicKeyPem],
    );
    await client.query("COMMIT");
    res.status(201).json({
      key: { keyId: registration.keyId, nodeId: registration.nodeId, algorithm: "Ed25519", status: "active" },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    if ((error as Error & { code?: string }).code === "23505") {
      res.status(409).json({ error: "node_key_id_already_registered" });
      return;
    }
    logRouteError(req, error, "telemetry node-key registration failed");
    res.status(500).json({ error: "node_key_registration_failed" });
  } finally {
    client.release();
  }
});

router.post("/telemetry/node-keys/:keyId/revoke", requirePiGlobalOperatorAdmin, async (req: Request, res: Response) => {
  const keyId = Array.isArray(req.params.keyId) ? req.params.keyId[0] : req.params.keyId;
  if (!keyId || !/^[A-Za-z0-9._:-]{4,136}$/.test(keyId)) {
    res.status(400).json({ error: "invalid_key_id" });
    return;
  }

  try {
    await ensurePiTelemetryTables();
    const result = await pool.query(
      `UPDATE pi_telemetry_node_keys
       SET status = 'revoked', revoked_at = NOW()
       WHERE (key_id = $1 OR public_key_id = $1) AND status = 'active'`,
      [keyId],
    );
    if (!result.rowCount) {
      res.status(404).json({ error: "active_node_key_not_found" });
      return;
    }
    res.json({ key: { keyId, status: "revoked" } });
  } catch (error) {
    logRouteError(req, error, "telemetry node-key revocation failed");
    res.status(500).json({ error: "node_key_revocation_failed" });
  }
});

router.post("/telemetry/my-node-keys/:nodeId/:keyId/revoke", requirePiTelemetryOwner, async (req: Request, res: Response) => {
  const nodeId = Array.isArray(req.params.nodeId) ? req.params.nodeId[0] : req.params.nodeId;
  const keyId = Array.isArray(req.params.keyId) ? req.params.keyId[0] : req.params.keyId;
  const ownerId = (req as any).piTelemetryOwnerId as string;
  if (!nodeId || !/^[A-Za-z0-9._:-]{2,128}$/.test(nodeId) ||
      !keyId || !/^[A-Za-z0-9._:-]{4,136}$/.test(keyId)) {
    res.status(400).json({ error: "invalid_node_or_key_id" });
    return;
  }

  try {
    await ensurePiTelemetryTables();
    const result = await pool.query(
      `UPDATE pi_telemetry_node_keys
       SET status = 'revoked', revoked_at = NOW()
       WHERE owner_id = $1 AND public_node_id = $2 AND public_key_id = $3 AND status = 'active'`,
      [ownerId, nodeId, keyId],
    );
    if (!result.rowCount) {
      res.status(404).json({ error: "active_owned_node_key_not_found" });
      return;
    }
    res.json({ key: { nodeId, keyId, status: "revoked" } });
  } catch (error) {
    logRouteError(req, error, "owned telemetry node-key revocation failed");
    res.status(500).json({ error: "owned_node_key_revocation_failed" });
  }
});

// Expose only active Ed25519 node IDs, with role hints sourced from the
// latest independently verified receipt signed by that same key. This is
// used for safe operator prefill; registry labels and legacy heartbeats are
// deliberately not treated as signed identity.
async function sendNodeIdentities(
  req: Request,
  res: Response,
  ownerId: string | null,
): Promise<void> {
  try {
    await ensurePiTelemetryTables();
    const { rows } = await pool.query<{
      node_id: string;
      role: string | null;
      last_verified_at: string | null;
    }>(
      `
      SELECT DISTINCT ON (k.node_id)
        COALESCE(k.public_node_id, k.node_id) AS node_id,
        CASE WHEN p.payload->>'role' IN ('sovereign', 'pentest')
          THEN p.payload->>'role' ELSE NULL END AS role,
        p.verified_at AS last_verified_at
      FROM pi_telemetry_node_keys k
      LEFT JOIN LATERAL (
        SELECT payload, verified_at
        FROM pi_telemetry_packets
        WHERE node_id = k.node_id AND key_id = k.key_id
          AND owner_id IS NOT DISTINCT FROM k.owner_id
          AND crypto_status = 'verified'
        ORDER BY received_at DESC
        LIMIT 1
      ) p ON TRUE
      WHERE k.status = 'active' AND k.algorithm = 'Ed25519'
        AND ($1::text IS NULL OR k.owner_id = $1)
      ORDER BY k.node_id, p.verified_at DESC NULLS LAST, k.created_at DESC
      `,
      [ownerId],
    );
    res.setHeader("Cache-Control", "private, no-store");
    res.json({
      identities: rows.map(row => ({
        nodeId: row.node_id,
        role: row.role,
        lastVerifiedAt: row.last_verified_at,
      })),
    });
  } catch (error) {
    logRouteError(req, error, "signed Pi identity query failed");
    res.status(500).json({ error: "signed_node_identities_unavailable" });
  }
}

router.get("/telemetry/node-identities/mine", requirePiTelemetryOwner, async (req: Request, res: Response) => {
  await sendNodeIdentities(req, res, (req as any).piTelemetryOwnerId as string);
});

router.get("/telemetry/node-identities/global", requirePiGlobalOperatorAdmin, async (req: Request, res: Response) => {
  await sendNodeIdentities(req, res, null);
});

router.get("/telemetry/node-identities", requirePiGlobalOperatorAdmin, async (req: Request, res: Response) => {
  await sendNodeIdentities(req, res, null);
});

const SIGNED_FLEET_FRESHNESS_SECONDS = SIGNED_FLEET_FRESHNESS_MS / 1000;
const SIGNED_FLEET_PAYLOAD_FIELDS = [
  "health",
  "role",
  "label",
  "hostname",
  "uptime",
  "cpuTempC",
  "temperatureC",
  "memoryPercent",
  "diskPercent",
] as const;

function boundedSignedFleetValue(value: unknown, field: string): string | number | boolean | undefined {
  if (typeof value === "string") return value.trim().slice(0, 120);
  if (typeof value === "boolean") return value;
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > 1_000_000_000) return undefined;
  if ((field === "memoryPercent" || field === "diskPercent") && (value < 0 || value > 100)) return undefined;
  if ((field === "cpuTempC" || field === "temperatureC") && (value < -100 || value > 300)) return undefined;
  return value;
}

/** Expose only bounded health facts from a signed receipt, never the raw payload. */
export function signedFleetHealthFacts(payload: Record<string, unknown> | null): Record<string, unknown> {
  const safePayload: Record<string, unknown> = {};
  if (!payload) return safePayload;
  try {
    const nucleus = decodePiNucleusTelemetry(payload);
    if (nucleus) {
      payload = nucleus.payload;
      safePayload.nucleusCompression = { ...nucleus.observation,
        observationBasis: "recomputed-from-retained-signed-payload" };
    }
  } catch { safePayload.nucleusCompression = { status: "invalid-retained-compressed-payload" }; }
  for (const field of SIGNED_FLEET_PAYLOAD_FIELDS) {
    const value = payload[field];
    if (field === "health" && isRecord(value)) {
      const health: Record<string, string | number | boolean> = {};
      for (const healthField of SIGNED_FLEET_PAYLOAD_FIELDS) {
        if (healthField === "health") continue;
        const bounded = boundedSignedFleetValue(value[healthField], healthField);
        if (bounded !== undefined) health[healthField] = bounded;
      }
      if (Object.keys(health).length > 0) safePayload.health = health;
      continue;
    }
    const bounded = boundedSignedFleetValue(value, field);
    if (bounded !== undefined) safePayload[field] = bounded;
  }
  return safePayload;
}

export function signedFleetStatus(
  receivedAt: string | Date | null,
  capturedAt: Date,
  issuedAt: string | Date | null = receivedAt,
): "online" | "stale" | "enrolled" {
  if (receivedAt === null) return "enrolled";
  const receivedAtMs = receivedAt instanceof Date ? receivedAt.getTime() : new Date(receivedAt).getTime();
  const issuedAtMs = issuedAt === null
    ? Number.NaN
    : issuedAt instanceof Date
      ? issuedAt.getTime()
      : new Date(issuedAt).getTime();
  return isFreshSignedIssueTime(receivedAtMs, capturedAt.getTime()) &&
    isFreshSignedIssueTime(issuedAtMs, capturedAt.getTime())
    ? "online"
    : "stale";
}

function isLocalHubDatabaseConfigured(): boolean {
  const isLocalHost = (host: string): boolean => {
    const normalized = host.trim().toLowerCase().replace(/^\[|\]$/g, "");
    if (normalized === "localhost" || normalized === "::1" || normalized.startsWith("/")) return true;
    const ipv4 = normalized.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    return Boolean(ipv4 && Number(ipv4[1]) === 127 && ipv4.slice(1).every((octet) => Number(octet) <= 255));
  };
  const connectionString = process.env.DATABASE_URL?.trim();
  if (connectionString) {
    try {
      const url = new URL(connectionString);
      const host = url.searchParams.get("host") ?? url.hostname;
      return isLocalHost(host);
    } catch {
      return false;
    }
  }
  const pgHost = process.env.PGHOST?.trim();
  return Boolean(pgHost && isLocalHost(pgHost));
}

export function localInventoryHubId(): string | null {
  const id = process.env.GP_LOCAL_HUB_ID?.trim();
  return process.platform === "darwin" && isLocalHubDatabaseConfigured() &&
    id && /^[A-Za-z0-9._:-]{2,128}$/.test(id) ? id : null;
}

// Read existing accepted records; no polling of Pis, schema changes, or
// fallback to a global fleet, legacy heartbeats, relay, or neighbor addresses.
export async function readLocalPiInventory(ownerId: string, hubId: string) {
  const { rows } = await pool.query<Omit<PiInventoryRow, "role"> & { payload: Record<string, unknown> | null }>(
    `SELECT k.public_node_id AS node_id, k.public_key_id AS key_id,
       p.receipt_hash, p.issued_at, p.received_at, p.verified_at, p.payload
     FROM pi_telemetry_node_keys k
     LEFT JOIN LATERAL (
       SELECT receipt_hash, issued_at, received_at, verified_at, payload
       FROM pi_telemetry_packets
       WHERE owner_id = k.owner_id AND node_id = k.node_id AND key_id = k.key_id
         AND accepted = TRUE AND crypto_status = 'verified'
       ORDER BY issued_at DESC NULLS LAST, received_at DESC, id DESC LIMIT 1
     ) p ON TRUE
     WHERE k.owner_id = $1 AND k.public_node_id = ANY($2::text[])
       AND k.status = 'active' AND k.algorithm = 'Ed25519'
     LIMIT 5`,
    [ownerId, PI_TARGETS.map(target => target.nodeId)],
  );
  // Limit overflow indicates ambiguous keys, not permission to choose one.
  if (rows.length === 5) throw new Error("Ambiguous fleet enrollment.");
  return projectPiInventory(rows.map(row => ({
    ...row, role: signedFleetHealthFacts(row.payload).role,
  })), hubId, Date.now(), SIGNED_FLEET_FRESHNESS_MS);
}

async function sendSignedFleet(
  req: Request,
  res: Response,
  ownerId: string | null,
  hubId?: string,
): Promise<void> {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    await ensurePiTelemetryTables();
    type FleetRow = {
      node_id: string;
      key_id: string;
      owner_id: string | null;
      verified_at: string | Date | null;
      received_at: string | Date | null;
      issued_at: string | Date | null;
      receipt_hash: string | null;
      epoch_seq: string | null;
      payload: Record<string, unknown> | null;
    };
    const { rows } = await pool.query<FleetRow>(
      `SELECT DISTINCT ON (k.node_id)
        COALESCE(k.public_node_id, k.node_id) AS node_id,
        COALESCE(k.public_key_id, k.key_id) AS key_id,
        k.owner_id,
        p.verified_at,
        p.received_at,
        p.issued_at,
        p.receipt_hash,
        p.epoch_seq,
        p.payload
      FROM pi_telemetry_node_keys k
      LEFT JOIN LATERAL (
        SELECT verified_at, received_at, issued_at, receipt_hash, epoch_seq, payload
        FROM pi_telemetry_packets
        WHERE node_id = k.node_id
          AND key_id = k.key_id
          AND owner_id IS NOT DISTINCT FROM k.owner_id
          AND accepted = TRUE
          AND crypto_status = 'verified'
        ORDER BY received_at DESC, id DESC
        LIMIT 1
      ) p ON TRUE
      WHERE k.status = 'active' AND k.algorithm = 'Ed25519'
        AND ($1::text IS NULL OR k.owner_id = $1)
      ORDER BY k.node_id, p.received_at DESC NULLS LAST, k.created_at DESC, k.key_id
    `,
      [ownerId],
    );
    // Retain owner-visible revocations without treating a revoked credential as
    // live identity. A replacement active key for the same node takes precedence.
    const revoked = ownerId === null ? [] : (await pool.query<{ node_id: string; key_id: string }>(
      `SELECT DISTINCT ON (k.node_id)
         COALESCE(k.public_node_id, k.node_id) AS node_id,
         COALESCE(k.public_key_id, k.key_id) AS key_id
       FROM pi_telemetry_node_keys k
       WHERE k.owner_id = $1 AND k.algorithm = 'Ed25519' AND k.status = 'revoked'
         AND NOT EXISTS (SELECT 1 FROM pi_telemetry_node_keys a
           WHERE a.node_id = k.node_id AND a.owner_id = k.owner_id
             AND a.algorithm = 'Ed25519' AND a.status = 'active')
       ORDER BY k.node_id, k.created_at DESC`,
      [ownerId],
    )).rows;
    const capturedAt = new Date();
    res.json({
      nodes: rows.map((row) => {
        const payload = signedFleetHealthFacts(row.payload);
        return {
          nodeId: row.node_id,
          role: typeof payload.role === "string" ? payload.role : null,
          keyId: row.key_id,
          lastVerifiedAt: row.verified_at === null ? null : new Date(row.verified_at).toISOString(),
          lastReceivedAt: row.received_at === null ? null : new Date(row.received_at).toISOString(),
          lastIssuedAt: row.issued_at === null ? null : new Date(row.issued_at).toISOString(),
          receiptHash: row.receipt_hash,
          epochSeq: row.epoch_seq === null ? null : Number(row.epoch_seq),
          payload,
          status: signedFleetStatus(row.received_at, capturedAt, row.issued_at),
          ...(ownerId === null
            ? {
              ownerId: row.owner_id,
              ownership: row.owner_id === null ? "legacy-unscoped" : "scoped",
            }
            : {}),
        };
      }).concat(revoked.map(row => ({
        nodeId: row.node_id, keyId: row.key_id, role: null,
        lastVerifiedAt: null, lastReceivedAt: null, lastIssuedAt: null,
        receiptHash: null, epochSeq: null, payload: {}, status: "revoked",
      }))),
      freshnessSeconds: SIGNED_FLEET_FRESHNESS_SECONDS,
      capturedAt: capturedAt.toISOString(),
      ...(hubId
        ? {
          hub: {
            hubId,
            observedAt: capturedAt.toISOString(),
            source: "local_hub_verified_receipt_database",
          },
          evidenceClass: "hub_accepted_signed_telemetry",
          lanAdjacencyVerified: false,
          physicalLocationVerified: false,
        }
        : {}),
    });
  } catch (error) {
    logRouteError(req, error, "signed Pi fleet query failed");
    res.status(500).json({ error: "signed_fleet_unavailable" });
  }
}

// User access always passes a stable owner scope and excludes null-owner
// legacy records. The root route is reserved for a super-admin global view.
router.get("/telemetry/signed-fleet/mine", requirePiTelemetryOwner, async (req: Request, res: Response): Promise<void> => {
  await sendSignedFleet(req, res, (req as any).piTelemetryOwnerId as string);
});

router.get("/telemetry/alerts/mine", requirePiTelemetryOwner, async (req: Request, res: Response): Promise<void> => {
  res.setHeader("Cache-Control", "private, no-store");
  const ownerId = (req as any).piTelemetryOwnerId as string;
  let client: Awaited<ReturnType<typeof pool.connect>> | null = null;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    transactionStarted = true;
    const { rows } = await client.query<PiTelemetryIncidentAlert>(
      `SELECT id, node_id AS "nodeId", key_id AS "keyId", status,
              opened_at AS "openedAt", last_verified_at AS "lastVerifiedAt",
              recovered_at AS "recoveredAt", reason
       FROM pi_telemetry_incidents
       WHERE owner_id = $1
       ORDER BY CASE WHEN status = 'open' THEN 0 ELSE 1 END,
                opened_at DESC, id DESC
       LIMIT 100`,
      [ownerId],
    );
    const metadata = await client.query<{
      captured_at: Date | string;
      evaluated_at: Date | string | null;
      total: number;
      open_total: number;
    }>(
      `SELECT clock_timestamp() AS captured_at, count(*)::int AS total,
               count(*) FILTER (WHERE status = 'open')::int AS open_total,
              (SELECT last_success_at FROM pi_telemetry_incident_monitor_state
               WHERE singleton = TRUE) AS evaluated_at
       FROM pi_telemetry_incidents WHERE owner_id = $1`,
      [ownerId],
    );
    const total = Number(metadata.rows[0]?.total ?? 0);
    const openTotal = Number(metadata.rows[0]?.open_total ?? 0);
    await client.query("COMMIT");
    transactionStarted = false;
    res.json({
      ok: true,
      capturedAt: new Date(metadata.rows[0]!.captured_at).toISOString(),
      evaluatedAt: metadata.rows[0]!.evaluated_at === null
        ? null : new Date(metadata.rows[0]!.evaluated_at).toISOString(),
      alerts: rows.map((row) => ({
        ...row,
        id: Number(row.id),
        openedAt: new Date(row.openedAt).toISOString(),
        lastVerifiedAt: row.lastVerifiedAt === null
          ? null
          : new Date(row.lastVerifiedAt).toISOString(),
        recoveredAt: row.recoveredAt === null
          ? null
          : new Date(row.recoveredAt).toISOString(),
      })),
      source: "hub_verified_signed_receipts",
      freshnessSeconds: PI_TELEMETRY_FRESHNESS_SECONDS,
      total,
      openTotal,
      truncated: total > rows.length,
    });
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Preserve the original snapshot/query failure.
      }
    }
    logRouteError(req, error, "signed Pi telemetry alert query failed");
    res.status(500).json({ error: "signed_telemetry_alerts_unavailable" });
  } finally {
    client?.release();
  }
});

router.get(
  "/telemetry/hub-local/signed-fleet/mine",
  requirePiTelemetryOwner,
  async (req: Request, res: Response): Promise<void> => {
    if (process.platform !== "darwin") {
      res.status(409).json({ error: "mac_hub_required" });
      return;
    }
    if (!isLocalHubDatabaseConfigured()) {
      res.status(503).json({ error: "local_hub_database_required" });
      return;
    }
    const hubId = process.env.GP_LOCAL_HUB_ID?.trim();
    if (!hubId || !/^[A-Za-z0-9._:-]{2,128}$/.test(hubId)) {
      res.status(503).json({ error: "local_hub_identity_unavailable" });
      return;
    }
    await sendSignedFleet(req, res, (req as any).piTelemetryOwnerId as string, hubId);
  },
);

router.get("/telemetry/signed-fleet/global", requirePiGlobalOperatorAdmin, async (req: Request, res: Response): Promise<void> => {
  await sendSignedFleet(req, res, null);
});

router.get("/telemetry/signed-fleet", requirePiGlobalOperatorAdmin, async (req: Request, res: Response): Promise<void> => {
  await sendSignedFleet(req, res, null);
});

// ── GET /api/telemetry/stream (SSE) ──────────────────────────────────────────
function openTelemetryStream(req: Request, res: Response, ownerId: string | null): void {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "private, no-store, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const clientId = crypto.randomUUID();
  sseClients.push({ id: clientId, res, ownerId });

  // Send heartbeat every 15 s
  const hb = setInterval(() => {
    try { res.write(`: heartbeat\n\n`); } catch { clearInterval(hb); }
  }, 15_000);

  // Send connected event
  res.write(`data: ${JSON.stringify({ type: "connected", clientId })}\n\n`);

  req.on("close", () => {
    clearInterval(hb);
    const idx = sseClients.findIndex(c => c.id === clientId);
    if (idx !== -1) sseClients.splice(idx, 1);
  });
}

router.get("/telemetry/stream", requireTelemetryReadAccess, (req: Request, res: Response) => {
  openTelemetryStream(req, res, (req as any).piTelemetryOwnerId as string);
});

router.get("/telemetry/stream/global", requirePiGlobalOperatorAdmin, (req: Request, res: Response) => {
  openTelemetryStream(req, res, null);
});

// ── GET /api/telemetry/nodes ──────────────────────────────────────────────────
router.get("/telemetry/nodes", requireTelemetryReadAccess, async (req: Request, res: Response) => {
  try {
    await ensurePiTelemetryTables();

    // Edge beacons run every 60 s. Use a grace interval so scheduler or network
    // jitter does not flap a healthy server offline at the exact boundary.
    const ownerId = (req as any).piTelemetryOwnerId as string;
    await pool.query(
      `UPDATE pi_telemetry_nodes SET status = 'offline'
       WHERE owner_id = $1 AND last_seen < NOW() - INTERVAL '150 seconds' AND status = 'online'`,
      [ownerId],
    );

    type NodeRow = { id: number; node_id: string; role: string; label: string; last_seen: string | null; status: string; ip_address: string | null; registered_at: string };
    const { rows } = await pool.query<NodeRow>(
      `SELECT n.id, COALESCE(k.public_node_id, n.node_id) AS node_id,
              n.role, n.label, n.last_seen, n.status, n.ip_address, n.registered_at
       FROM pi_telemetry_nodes n
       LEFT JOIN LATERAL (
         SELECT public_node_id FROM pi_telemetry_node_keys
         WHERE node_id = n.node_id AND owner_id = n.owner_id AND status = 'active'
         ORDER BY created_at DESC LIMIT 1
       ) k ON TRUE
       WHERE n.owner_id = $1
         AND (n.role <> 'edge' OR EXISTS (
           SELECT 1 FROM edge_node_identities e
           WHERE e.node_id=n.node_id AND e.owner_id=n.owner_id
         ))
       ORDER BY n.registered_at ASC`,
      [ownerId],
    );

    // Always include the hub (API server itself)
    const hub = {
      node_id: "hub-server",
      role: "hub",
      label: "Operations Hub",
      status: "online",
      last_seen: new Date().toISOString(),
      ip_address: os.hostname(),
      registered_at: new Date().toISOString(),
    };

    res.json({ nodes: [...rows, hub], subscribers: sseClients.length });
  } catch (err) {
    logRouteError(req, err, "pi telemetry nodes query failed");
    res.status(500).json({ error: "nodes_query_failed" });
  }
});

// ── GET /api/telemetry/packets ────────────────────────────────────────────────
router.get("/telemetry/packets", requireTelemetryReadAccess, async (req: Request, res: Response) => {
  const rawLimit = req.query.limit;
  const limit = rawLimit === undefined ? 50 : parseBoundedPositiveInteger(rawLimit, 200);
  if (limit === null) {
    res.status(400).json({ error: "invalid_packets_limit", detail: "limit must be an integer from 1 to 200" });
    return;
  }
  const rawCursor = req.query.cursor;
  const cursor = rawCursor === undefined ? null : parseBoundedPositiveInteger(rawCursor, Number.MAX_SAFE_INTEGER);
  if (rawCursor !== undefined && cursor === null) {
    res.status(400).json({ error: "invalid_packets_cursor", detail: "cursor must be a positive integer" });
    return;
  }
  const rawNodeId = req.query.nodeId;
  const nodeId = typeof rawNodeId === "string" ? rawNodeId : undefined;
  const ownerId = (req as any).piTelemetryOwnerId as string;

  try {
    await ensurePiTelemetryTables();

    type PacketRow = {
      id: number;
      node_id: string;
      epoch_seq: string;
      payload: Record<string, unknown>;
      crta_hash: string;
      verified: boolean;
      accepted: boolean;
      receipt_version: number | null;
      key_id: string | null;
      receipt_hash: string | null;
      crypto_status: "verified" | "legacy" | "failed";
      crypto_error: string | null;
      verified_at: string | null;
      received_at: string;
    };
    const { rows } = await pool.query<PacketRow>(
      `SELECT p.id, COALESCE(k.public_node_id, p.node_id) AS node_id, p.epoch_seq,
              p.payload, p.crta_hash, p.verified, p.accepted, p.receipt_version,
              COALESCE(k.public_key_id, p.key_id) AS key_id, p.receipt_hash,
              p.crypto_status, p.crypto_error, p.verified_at, p.received_at
       FROM pi_telemetry_packets p
       LEFT JOIN pi_telemetry_node_keys k ON k.key_id = p.key_id AND k.owner_id = p.owner_id
       WHERE p.owner_id = $1 AND ($2::text IS NULL OR COALESCE(k.public_node_id, p.node_id) = $2)
         AND ($3::bigint IS NULL OR p.id < $3)
       ORDER BY p.id DESC LIMIT $4`,
      [ownerId, nodeId ?? null, cursor, limit],
    );
    res.json({
      packets: rows,
      nextCursor: rows.length === limit ? String(rows[rows.length - 1]!.id) : null,
    });
  } catch (err) {
    logRouteError(req, err, "pi telemetry packets query failed");
    res.status(500).json({ error: "packets_query_failed" });
  }
});

// An authenticated workspace can export the signed payload and public key to
// reproduce the Ed25519 check and receipt hash with an independent verifier.
router.get("/telemetry/receipts/:id/proof", requireTelemetryReadAccess, async (req: Request, res: Response) => {
  const ownerId = (req as any).piTelemetryOwnerId as string;
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id < 1) {
    res.status(400).json({ error: "invalid_receipt_id" });
    return;
  }

  try {
    await ensurePiTelemetryTables();
    type ProofRow = {
      id: number;
      node_id: string;
      epoch_seq: string;
      payload: Record<string, unknown>;
      receipt_version: number | null;
      key_id: string | null;
      issued_at: string | null;
      prev_receipt_hash: string | null;
      signature: string | null;
      receipt_hash: string | null;
      crypto_status: string;
      verified_at: string | null;
      public_key_pem: string | null;
    };
    const result = await pool.query<ProofRow>(
      `SELECT p.id, COALESCE(k.public_node_id, p.node_id) AS node_id, p.epoch_seq,
              p.payload, p.receipt_version, COALESCE(k.public_key_id, p.key_id) AS key_id, p.issued_at,
              p.prev_receipt_hash, p.signature, p.receipt_hash, p.crypto_status, p.verified_at,
              k.public_key_pem
       FROM pi_telemetry_packets p
       LEFT JOIN pi_telemetry_node_keys k ON k.key_id = p.key_id AND k.owner_id = p.owner_id
       WHERE p.id = $1 AND p.owner_id = $2`,
      [id, ownerId],
    );
    const row = result.rows[0];
    if (!row) {
      res.status(404).json({ error: "receipt_not_found" });
      return;
    }
    if (row.crypto_status !== "verified" || !row.key_id || !row.issued_at || !row.prev_receipt_hash || !row.signature || !row.public_key_pem) {
      res.status(409).json({
        error: "receipt_not_independently_verifiable",
        verification: { status: row.crypto_status },
      });
      return;
    }

    const receipt: SignedTelemetryReceipt = {
      formatVersion: row.receipt_version ?? 1,
      nodeId: row.node_id,
      keyId: row.key_id,
      algorithm: "Ed25519",
      epochSeq: Number(row.epoch_seq),
      issuedAt: row.issued_at,
      payload: row.payload,
      prevReceiptHash: row.prev_receipt_hash,
      signature: row.signature,
    };
    const verification = verifySignedTelemetryReceipt(receipt, row.public_key_pem);
    res.json({
      receipt,
      publicKeyPem: row.public_key_pem,
      canonicalPayload: receiptSigningPayload(receipt),
      receiptHash: row.receipt_hash,
      verification: {
        status: verification.ok ? "verified" : "invalid",
        reason: verification.reason,
        recomputedReceiptHash: verification.receiptHash,
        verifiedAt: row.verified_at,
      },
    });
  } catch (error) {
    logRouteError(req, error, "telemetry receipt proof query failed");
    res.status(500).json({ error: "receipt_proof_query_failed" });
  }
});

// ── GET /api/telemetry/status ─────────────────────────────────────────────────
router.get("/telemetry/status", requireTelemetryReadAccess, async (req: Request, res: Response) => {
  const ownerId = (req as any).piTelemetryOwnerId as string;
  try {
    await ensurePiTelemetryTables();

    type CountRow = { total: string };
    const [nodesRes, packetsRes] = await Promise.all([
      pool.query<CountRow>(`SELECT COUNT(*) AS total FROM pi_telemetry_nodes WHERE owner_id = $1`, [ownerId]),
      pool.query<CountRow>(`SELECT COUNT(*) AS total FROM pi_telemetry_packets WHERE owner_id = $1`, [ownerId]),
    ]);

    res.json({
      nodes: Number(nodesRes.rows[0].total),
      packets: Number(packetsRes.rows[0].total),
      sseSubscribers: sseClients.filter((client) => client.ownerId === ownerId).length,
      serverTime: new Date().toISOString(),
    });
  } catch (error) {
    logRouteError(req, error, "pi telemetry status query failed");
    res.status(500).json({ error: "status_query_failed" });
  }
});

// ── GET /api/telemetry/install-script ─────────────────────────────────────────
router.get("/telemetry/install-script", (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  if (isProductionRequest(req)) {
    res.status(410).json({
      error: "signed_enrollment_required",
      message: "Legacy install scripts are development-only; use signed enrollment.",
    });
    return;
  }
  res.setHeader("X-Installer-Compatibility", "development-only-legacy");
  const role = (req.query.role as string) ?? "field";
  const hubUrl = (req.query.hubUrl as string) ?? "https://your-hub-server.com";
  const relayUrl = (req.query.relayUrl as string) ?? "http://pi-relay-ip:8421";
  const nodeId = `${role}-${Date.now().toString(36)}`;

  const isField = role === "field";
  const upstream = isField ? relayUrl : hubUrl;
  const port = isField ? "8420" : "8421";
  const serviceFile = isField ? "pi-field-agent" : "pi-relay-agent";

  const script = `#!/usr/bin/env bash
# ═════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ Pi Cubed — ${isField ? "Field Agent (Pi #1)" : "Relay Gateway (Pi #2)"}
#  FAM-PCT · GP-#${isField ? "1264" : "1265"} · CRTA Chain Sovereignty
#
#  Role     : ${isField ? "field  — generates signed telemetry from OT/IT sensors" : "relay  — verifies + forwards packets; local cache on disconnect"}
#  Node ID  : ${nodeId}
#  Upstream : ${upstream}
#  Port     : ${port}
#
#  Usage    : curl -fsSL <download-url> | bash
#           : or: bash install-${role}-agent.sh [--hub-url URL] [--port PORT]
# ═════════════════════════════════════════════════════════════════════════════
set -euo pipefail

RED='\\033[0;31m'; GRN='\\033[0;32m'; YEL='\\033[1;33m'
CYN='\\033[0;36m'; BLD='\\033[1m'; RST='\\033[0m'

ok()   { echo -e "\${GRN}[PASS]\${RST} \$*"; }
fail() { echo -e "\${RED}[FAIL]\${RST} \$*"; exit 1; }
info() { echo -e "\${CYN}[INFO]\${RST} \$*"; }
warn() { echo -e "\${YEL}[WARN]\${RST} \$*"; }
sep()  { echo -e "\${BLD}─────────────────────────────────────────────────────\${RST}"; }

sep
info "Guardian Posse™ Pi Cubed — ${isField ? "Field Agent" : "Relay Gateway"} Installer"
info "Node ID : ${nodeId}"
info "Role    : ${role}"
sep

# ── Parse args ────────────────────────────────────────────────────────────────
HUB_URL="${upstream}"
NODE_PORT="${port}"
NODE_ID="${nodeId}"
for arg in "\$@"; do
  case \$arg in
    --hub-url=*)   HUB_URL="\${arg#*=}" ;;
    --relay-url=*) HUB_URL="\${arg#*=}" ;;
    --port=*)      NODE_PORT="\${arg#*=}" ;;
    --node-id=*)   NODE_ID="\${arg#*=}" ;;
  esac
done

# ── 1. Platform check ─────────────────────────────────────────────────────────
OS="\$(uname -s)"; ARCH="\$(uname -m)"
[[ "\$OS" != "Linux" ]] && fail "Linux required (got \$OS)"
[[ "\$ARCH" != "aarch64" && "\$ARCH" != "x86_64" ]] && warn "Unexpected arch \$ARCH — proceeding anyway"
ok "Platform: \$OS / \$ARCH"

# ── 2. System packages ────────────────────────────────────────────────────────
info "Installing system packages..."
sudo apt-get update -qq
sudo apt-get install -y -qq curl jq openssl coreutils
ok "System packages ready"

# ── 3. Node.js 20 ─────────────────────────────────────────────────────────────
if ! command -v node &>/dev/null || ! node -e 'process.exit(parseInt(process.versions.node)>=20?0:1)' 2>/dev/null; then
  info "Installing Node.js 20..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - > /dev/null 2>&1
  sudo apt-get install -y -qq nodejs
fi
ok "Node.js \$(node --version)"

# ── 4. UFW firewall ───────────────────────────────────────────────────────────
info "Configuring firewall..."
sudo ufw default deny incoming > /dev/null 2>&1 || true
sudo ufw default allow outgoing > /dev/null 2>&1 || true
sudo ufw allow 22/tcp comment 'SSH' > /dev/null 2>&1 || true
sudo ufw allow "\${NODE_PORT}/tcp" comment 'Pi Cubed Agent' > /dev/null 2>&1 || true
sudo ufw --force enable > /dev/null 2>&1 || true
ok "Firewall: 22 (SSH) + \${NODE_PORT} (agent)"

# ── 5. Generate node key ──────────────────────────────────────────────────────
info "Generating node signing key..."
sudo mkdir -p /etc/pi-cubed
NODE_KEY="\$(openssl rand -hex 32)"
sudo tee /etc/pi-cubed/node.key > /dev/null <<KEY
\${NODE_KEY}
KEY
sudo chmod 600 /etc/pi-cubed/node.key
ok "Node key written to /etc/pi-cubed/node.key"

# ── 6. Write agent config ─────────────────────────────────────────────────────
info "Writing agent config..."
sudo tee /etc/pi-cubed/agent.env > /dev/null <<ENV
NODE_ID=\${NODE_ID}
NODE_ROLE=${role}
UPSTREAM_URL=\${HUB_URL}
AGENT_PORT=\${NODE_PORT}
INTERVAL_SECONDS=${isField ? "10" : "2"}
LOG_LEVEL=info
ENV
ok "Config: /etc/pi-cubed/agent.env"

# ── 7. Write agent script ─────────────────────────────────────────────────────
info "Writing agent loop..."
sudo mkdir -p /opt/pi-cubed
sudo tee /opt/pi-cubed/agent.sh > /dev/null <<'AGENTEOF'
#!/usr/bin/env bash
# Pi Cubed ${isField ? "Field Agent" : "Relay Gateway"} — main loop
set -euo pipefail
source /etc/pi-cubed/agent.env
NODE_KEY="\$(cat /etc/pi-cubed/node.key)"
EPOCH_SEQ=0
PREV_HASH="GENESIS"

sign_payload() {
  local payload="\$1" seq="\$2"
  echo -n "\${NODE_ID}:\${seq}:\${payload}:\${PREV_HASH}" | openssl dgst -sha256 -hmac "\${NODE_KEY}" | awk '{print \$2}'
}

${isField ? `
read_sensors() {
  local cpu_temp="N/A"
  [[ -f /sys/class/thermal/thermal_zone0/temp ]] && \\
    cpu_temp="\$(awk '{printf "%.1f", \$1/1000}' /sys/class/thermal/thermal_zone0/temp)"
  local mem_free="\$(awk '/MemFree/{print \$2}' /proc/meminfo)"
  local mem_total="\$(awk '/MemTotal/{print \$2}' /proc/meminfo)"
  local disk_free="\$(df -BM / | awk 'NR==2{gsub("M","",\$4); print \$4}')"
  local uptime_s="\$(awk '{print int(\$1)}' /proc/uptime)"
  local load_1="\$(uptime | awk -F'[: ,]+' '{for(i=1;i<=NF;i++) if(\$i=="average:") print \$(i+1)}')"
  echo "{\\"cpu_temp_c\\":\\"\${cpu_temp}\\",\\"mem_free_kb\\":\${mem_free},\\"mem_total_kb\\":\${mem_total},\\"disk_free_mb\\":\${disk_free},\\"uptime_s\\":\${uptime_s},\\"load_1m\\":\\"\${load_1:-0}\\"}"
}` : `
relay_cache=()
cache_max=100

store_in_cache() {
  relay_cache+=("\$1")
  while [[ \${#relay_cache[@]} -gt cache_max ]]; do
    relay_cache=("\${relay_cache[@]:1}")
  done
}

flush_cache() {
  for pkt in "\${relay_cache[@]}"; do
    curl -sf -X POST "\${UPSTREAM_URL}/api/telemetry/ingest" \\
      -H "Content-Type: application/json" -d "\$pkt" > /dev/null 2>&1 || true
  done
  relay_cache=()
}`}

while true; do
  EPOCH_SEQ=\$((EPOCH_SEQ + 1))
  TIMESTAMP="\$(date -u +%Y-%m-%dT%H:%M:%SZ)"

  ${isField ? `SENSOR_DATA="\$(read_sensors)"
  PACKET="\$(jq -nc --argjson s "\${SENSOR_DATA}" \\
    --arg nid "\${NODE_ID}" --arg role "field" \\
    --arg ts "\${TIMESTAMP}" --argjson seq "\${EPOCH_SEQ}" \\
    '{"nodeId":\$nid,"role":\$role,"epochSeq":\$seq,"payload":\$s,"timestamp":\$ts}')"` : `
  RELAY_STATUS="\$(jq -nc --arg nid "\${NODE_ID}" --arg role "relay" \\
    --arg ts "\${TIMESTAMP}" --argjson seq "\${EPOCH_SEQ}" \\
    --argjson cache_depth "\${#relay_cache[@]}" \\
    '{"nodeId":\$nid,"role":\$role,"epochSeq":\$seq,"payload":{"relay_heartbeat":true,"cache_depth":\$cache_depth},"timestamp":\$ts}')"
  PACKET="\$RELAY_STATUS"`}

  CRTA="\$(sign_payload "\${PACKET}" "\${EPOCH_SEQ}")"
  PAYLOAD_WITH_CRTA="\$(echo "\$PACKET" | jq --arg h "\$CRTA" --arg ph "\$PREV_HASH" '. + {"crtaHash":\$h,"prevCrtaHash":\$ph}')"

  if curl -sf -X POST "\${UPSTREAM_URL}/api/telemetry/ingest" \\
      -H "Content-Type: application/json" \\
      -d "\${PAYLOAD_WITH_CRTA}" > /dev/null 2>&1; then
    PREV_HASH="\$CRTA"
    ${isField ? "" : "flush_cache"}
  else
    echo "[WARN] \$(date) upstream unreachable — ${isField ? "will retry" : "caching packet"}"
    ${isField ? "" : 'store_in_cache "$PAYLOAD_WITH_CRTA"'}
  fi

  sleep "\${INTERVAL_SECONDS}"
done
AGENTEOF

sudo chmod +x /opt/pi-cubed/agent.sh
ok "Agent script: /opt/pi-cubed/agent.sh"

# ── 8. Systemd service ────────────────────────────────────────────────────────
info "Installing systemd service: ${serviceFile}..."
sudo tee /etc/systemd/system/${serviceFile}.service > /dev/null <<SERVICE
[Unit]
Description=Guardian Posse Pi Cubed — ${isField ? "Field Agent" : "Relay Gateway"}
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
EnvironmentFile=/etc/pi-cubed/agent.env
ExecStart=/usr/bin/bash /opt/pi-cubed/agent.sh
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
SERVICE

sudo systemctl daemon-reload
sudo systemctl enable --now ${serviceFile}
ok "Service ${serviceFile} enabled and started"

# ── 9. Health check ───────────────────────────────────────────────────────────
sep
sleep 3
if sudo systemctl is-active --quiet ${serviceFile}; then
  ok "Service is running"
else
  warn "Service may not have started yet — check: journalctl -u ${serviceFile} -f"
fi

sep
echo ""
ok "Pi Cubed ${isField ? "Field Agent" : "Relay Gateway"} installed successfully!"
echo ""
echo -e "  Node ID    : \${NODE_ID}"
echo -e "  Role       : ${role}"
echo -e "  Upstream   : \${HUB_URL}"
echo -e "  Interval   : ${isField ? "10" : "2"}s"
echo ""
echo -e "  Logs       : journalctl -u ${serviceFile} -f"
echo -e "  Config     : /etc/pi-cubed/agent.env"
echo -e "  Key        : /etc/pi-cubed/node.key"
echo -e "  Dashboard  : \${HUB_URL/api/guardian-qs}/pi-telemetry"
sep
`;

  res.setHeader("Content-Type", "text/x-shellscript");
  res.setHeader("Content-Disposition", `attachment; filename="install-${role}-agent.sh"`);
  res.send(script);
});

// ── SovereignPi receipt types ─────────────────────────────────────────────────
const SOVEREIGN_PI_RECEIPT_TYPES = [
  "FPEH-CR", // FPE-HARVEST-Pi  — GP-#1847
  "GHUB-CR", // GP-HUB-Pi Pro   — GP-#1848
  "MNTX-CR", // MINT-Pi          — GP-#1849
  "PTEX-CR", // PenTest-Pi Elite — GP-#1850
  "PCMS-CR", // PCM-SIGNAL-Pi   — GP-#1851
  "PQPI-CR", // PostQuantum-Pi  — GP-#1852
  "CCPI-CR", // CMMC-Pi         — GP-#1853
] as const;

type SovereignReceiptType = typeof SOVEREIGN_PI_RECEIPT_TYPES[number];

const SOVEREIGN_PI_META: Record<SovereignReceiptType, { label: string; gpRef: string }> = {
  "FPEH-CR": { label: "FPE-HARVEST-Pi",  gpRef: "GP-#1847" },
  "GHUB-CR": { label: "GP-HUB-Pi Pro",   gpRef: "GP-#1848" },
  "MNTX-CR": { label: "MINT-Pi",         gpRef: "GP-#1849" },
  "PTEX-CR": { label: "PenTest-Pi Elite", gpRef: "GP-#1850" },
  "PCMS-CR": { label: "PCM-SIGNAL-Pi",   gpRef: "GP-#1851" },
  "PQPI-CR": { label: "PostQuantum-Pi",  gpRef: "GP-#1852" },
  "CCPI-CR": { label: "CMMC-Pi",         gpRef: "GP-#1853" },
};

// ── GET /api/pi-telemetry/heartbeat — reachability probe ─────────────────────
// Shell installers probe this with curl to check hub reachability before
// running ARCS self-certification.  Returns 200 immediately; no auth required.
router.get("/pi-telemetry/heartbeat", (_req: Request, res: Response) => {
  res.json({ ok: true, status: "hub-reachable" });
});

// ── POST /api/pi-telemetry/heartbeat ──────────────────────────────────────────
// SovereignPi agents POST their CRTA-signed heartbeats here.
// Accepts both the legacy agent format { nodeId, type, receipt } and the
// structured format { nodeId, receiptType, epochSeq, payload }.
// `type` and `receiptType` are equivalent; epochSeq is derived from the
// receipt timestamp when not provided.
router.post("/pi-telemetry/heartbeat", async (req: Request, res: Response) => {
  // Defence-in-depth: explicitly validate the Bearer token even though the
  // middleware bypass already gates this route.  Rejects any request that
  // arrives without a valid KOJIE_API_KEY or PENTEST_API_KEY token so forged
  // receipts cannot poison the compliance view via misconfigured routing.
  const bearer    = req.headers["authorization"]?.replace(/^Bearer\s+/i, "") ?? "";
  const kojieKey  = process.env.KOJIE_API_KEY  ?? "";
  const pentestKey = process.env.PENTEST_API_KEY ?? "";
  if (!bearer || !(
    (kojieKey   && bearer === kojieKey)  ||
    (pentestKey && bearer === pentestKey)
  )) {
    res.status(401).json({ error: "Valid Bearer token required (KOJIE_API_KEY or PENTEST_API_KEY)" });
    return;
  }

  const body = req.body as Record<string, unknown>;

  // Normalise: agents post { nodeId, type, receipt } — map to canonical fields
  const nodeId = (body.nodeId as string | undefined) ?? "";
  const receiptType = (body.receiptType as string | undefined)
    ?? (body.type as string | undefined)
    ?? "";
  // epochSeq: accept explicit value or derive from receipt.ts / Date.now()
  const receiptTs = ((body.receipt as Record<string, unknown> | undefined)?.ts as string | undefined);
  const epochSeq = (body.epochSeq as number | undefined)
    ?? (receiptTs ? new Date(receiptTs).getTime() : Date.now());
  // payload: structured field or flatten the receipt object
  const payload: Record<string, unknown> = (body.payload as Record<string, unknown> | undefined)
    ?? (body.receipt as Record<string, unknown> | undefined)
    ?? {};
  const prevCrtaHash = body.prevCrtaHash as string | undefined;
  const ipAddress = body.ipAddress as string | undefined;

  if (!nodeId || !receiptType) {
    res.status(400).json({ error: "nodeId and receiptType (or type) are required" });
    return;
  }

  const isSovereign = (SOVEREIGN_PI_RECEIPT_TYPES as readonly string[]).includes(receiptType);

  try {
    await ensurePiTelemetryTables();

    const payloadWithType: Record<string, unknown> = { ...payload, receiptType };
    const payloadStr = JSON.stringify(payloadWithType);
    const crtaHash = deriveCrta(nodeId, epochSeq, payloadStr, prevCrtaHash ?? "GENESIS");
    const now = new Date();

    const meta = isSovereign ? SOVEREIGN_PI_META[receiptType as SovereignReceiptType] : null;
    const nodeLabel = meta?.label ?? `SovereignPi — ${nodeId.slice(-8)}`;
    const role = isSovereign ? "sovereign-pi" : "field";

    // Upsert node
    await pool.query(
      `INSERT INTO pi_telemetry_nodes (node_id, role, label, last_seen, status, ip_address)
       VALUES ($1, $2, $3, $4, 'online', $5)
       ON CONFLICT (node_id) DO UPDATE SET
         last_seen  = EXCLUDED.last_seen,
         status     = 'online',
         ip_address = COALESCE(EXCLUDED.ip_address, pi_telemetry_nodes.ip_address),
         label      = COALESCE(EXCLUDED.label, pi_telemetry_nodes.label)`,
      [nodeId, role, nodeLabel, now, ipAddress ?? req.ip]
    );

    // Mirror into demo-live node registry so the booth dashboard shows this Pi
    // as LIVE without requiring a separate /demo-live/pi-announce call.
    registerDemoPiNode(nodeId, nodeLabel, role, ipAddress ?? req.ip ?? "unknown");

    // Insert packet
    type PacketRow = { id: number };
    const { rows } = await pool.query<PacketRow>(
      `INSERT INTO pi_telemetry_packets (
         node_id, epoch_seq, payload, crta_hash, verified, accepted, crypto_status, crypto_error
       )
       VALUES (
         $1, $2, $3, $4, FALSE, TRUE, 'legacy', 'shared_bearer_authenticated_not_node_signature_verified'
       )
       RETURNING id`,
      [nodeId, epochSeq, payloadStr, crtaHash]
    );

    const receipt = {
      id: rows[0].id,
      nodeId,
      receiptType,
      epochSeq,
      crtaHash,
      receivedAt: now.toISOString(),
      payload: payloadWithType,
    };

    broadcast({ type: "sovereign-heartbeat", ...receipt });

    res.json({ ok: true, receipt });
  } catch (err) {
    console.error("[pi-telemetry] heartbeat error:", err);
    res.status(500).json({ error: "Heartbeat failed" });
  }
});

// ── GET /api/pi-telemetry/sovereignpi-fleet ────────────────────────────────────
// Returns the latest receipt per SovereignPi node type with staleness flag.
// A node is considered stale if its last heartbeat was >5 minutes ago.
router.get("/pi-telemetry/sovereignpi-fleet", requireTelemetryReadAccess, async (req: Request, res: Response) => {
  const ownerId = (req as any).piTelemetryOwnerId as string;
  try {
    await ensurePiTelemetryTables();

    // For each SovereignPi receipt type, get the most recent packet
    type FleetRow = {
      node_id: string;
      receipt_type: string;
      crta_hash: string;
      received_at: string;
    };

    const receiptTypeList = SOVEREIGN_PI_RECEIPT_TYPES.join("','");

    const { rows } = await pool.query<FleetRow>(`
      SELECT DISTINCT ON (payload->>'receiptType')
        p.node_id,
        payload->>'receiptType' AS receipt_type,
        p.crta_hash,
        p.received_at
      FROM pi_telemetry_packets p
      WHERE p.accepted = TRUE
        AND p.owner_id = $1
        AND payload->>'receiptType' IN ('${receiptTypeList}')
      ORDER BY payload->>'receiptType', p.received_at DESC
    `, [ownerId]);

    const STALE_MS = 150_000; // supports the 30/60 s agents plus normal delivery jitter
    const now = Date.now();

    // Build a map of found types for easy lookup
    const foundMap = new Map<string, FleetRow>();
    for (const row of rows) {
      foundMap.set(row.receipt_type, row);
    }

    // Return an entry for every SovereignPi type — even those not yet seen
    const fleet = SOVEREIGN_PI_RECEIPT_TYPES.map((type) => {
      const row = foundMap.get(type);
      const meta = SOVEREIGN_PI_META[type];
      if (!row) {
        return {
          receiptType: type,
          label: meta.label,
          gpRef: meta.gpRef,
          nodeId: null,
          crtaHash: null,
          lastSeen: null,
          stale: true,
          neverSeen: true,
        };
      }
      const ageMs = now - new Date(row.received_at).getTime();
      return {
        receiptType: type,
        label: meta.label,
        gpRef: meta.gpRef,
        nodeId: row.node_id,
        crtaHash: row.crta_hash,
        lastSeen: row.received_at,
        stale: ageMs > STALE_MS,
        neverSeen: false,
        ageMs,
      };
    });

    const liveCount  = fleet.filter(f => !f.stale).length;
    const staleCount = fleet.filter(f => f.stale && !f.neverSeen).length;
    const unseenCount = fleet.filter(f => f.neverSeen).length;

    res.json({
      ok: true,
      fleet,
      summary: { total: fleet.length, live: liveCount, stale: staleCount, unseen: unseenCount },
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[pi-telemetry] sovereignpi-fleet error:", err);
    res.status(500).json({ error: "Fleet query failed" });
  }
});

router.get("/telemetry/verigate-pi2/posture", requirePiOperatorAdmin, async (_req: Request, res: Response) => {
  const { fetchPi2VerigatePosture } = await import("../lib/pi2VerigateForwarder.js");
  const result = await fetchPi2VerigatePosture();
  res.json(result);
});

export default router;

