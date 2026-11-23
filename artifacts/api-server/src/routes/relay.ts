/**
 * Guardian Posse Relay — Inbound Callback Routes
 *
 * Endpoints that gpcybersecurity.com / guardianposse.com call back on kojie.works:
 *   POST /api/qs/agent-result         — receive analysis results from platform agents → persists to qs_measurements
 *   POST /api/qs/reanalyze            — re-trigger analysis for a measurement → updates job status
 *   GET  /api/qs/measurements         — pull measurements for Project Controls dashboard → real DB query
 *   GET  /relay/status                — current relay health (used by Settings page)
 *   GET  /relay/api/status            — ZeroClaw fleet-health probe format
 *   GET  /relay/identity              — IDENTITY.json compatible (ZeroClaw Step 1 assertion)
 *   POST /relay/admin/provision       — admin-authenticated: force fleet-provision + persist credentials
 *   POST /relay/zapier/activate       — HMAC-signed: gpcybersecurity.com Zapier pushes relay credentials
 */

import { createHash } from "node:crypto";
import { heartbeatRecovery } from "../lib/relayHeartbeatV1.js";
import { Router, type NextFunction, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { db } from "@workspace/db";
import {
  auditLogsTable,
  measurementsTable,
  analysisJobsTable,
  photosTable,
  intelNotesTable,
  projectsTable,
  bartrbarnGovernanceReceiptsTable,
} from "@workspace/db/schema";
import { eq, and, gte, desc, inArray, sql } from "drizzle-orm";
import { relayState, relayPersistence, forceProvision, activateWithCredentials, isRelayTransportConnected } from "../lib/guardianPosseRelay.js";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import { verifyRelayCallback, type VerifiedRelayCallback } from "../lib/relayCallbackAuth.js";
import {
  GP_READ_CONTRACT_VERSION,
  GP_LEGACY_SERVICES,
  GP_READ_SERVICES,
  GP_V2_ONLY_SERVICES,
  isGpReadSigningKeyConfigured,
  readGpService,
  type GpReadService,
} from "../services/gpRelayReadClient.js";

const router = Router();

type RelayRequest = Request & { relayRawBody?: Buffer; relayCallback?: VerifiedRelayCallback };

class RelayRequestError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

async function recordRelayDecision(
  req: RelayRequest,
  decision: "accepted" | "rejected",
  detail: Record<string, unknown>,
): Promise<void> {
  const callback = req.relayCallback;
  await db.insert(auditLogsTable).values({
    eventType: `relay_callback_${decision}`,
    userEmail: callback ? `service:${callback.service}:${callback.keyId}` : "service:unverified-relay",
    ipAddress: req.ip ?? null,
    userAgent: String(req.headers["user-agent"] ?? "").slice(0, 512) || null,
    method: req.method,
    path: (req.originalUrl || req.path).slice(0, 512),
    statusCode: decision === "accepted" ? 202 : 403,
    metadata: {
      relayService: callback?.service ?? null,
      keyId: callback?.keyId ?? null,
      bodyDigest: callback?.bodyDigest ?? null,
      nonceHash: callback ? createHash("sha256").update(callback.nonce).digest("hex") : null,
      decision,
      ...detail,
    },
  });
}

async function claimRelayNonce(callback: VerifiedRelayCallback): Promise<boolean> {
  const nonceHash = createHash("sha256").update(callback.nonce).digest("hex");
  await db.execute(sql`DELETE FROM relay_callback_nonces WHERE expires_at < NOW()`);
  const claimed = await db.execute(sql`
    INSERT INTO relay_callback_nonces (key_id, nonce_sha256, request_path, body_sha256, expires_at)
    VALUES (
      ${callback.keyId},
      ${nonceHash},
      ${callback.canonicalPath},
      ${callback.bodyDigest},
      NOW() + INTERVAL '10 minutes'
    )
    ON CONFLICT (key_id, nonce_sha256) DO NOTHING
    RETURNING nonce_sha256
  `);
  return Boolean(claimed.rows?.length);
}

const relayCallbackLimiter = rateLimit({
  windowMs: 60_000,
  max: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "relay_callback_rate_limited" },
  keyGenerator: req => req.ip || req.socket.remoteAddress || "unknown",
  validate: { keyGeneratorIpFallback: false },
});

async function requireSignedRelayCallback(req: RelayRequest, res: Response, next: NextFunction): Promise<void> {
  const rawBody = req.relayRawBody ?? (req.method === "GET" ? Buffer.alloc(0) : undefined);
  const verification = verifyRelayCallback(req, rawBody);
  if (!verification.ok) {
    await recordRelayDecision(req, "rejected", { reason: verification.error }).catch(() => undefined);
    res.status(verification.error === "relay_callback_auth_unconfigured" ? 503 : 401).json({ error: verification.error });
    return;
  }
  req.relayCallback = verification.value;
  try {
    if (!await claimRelayNonce(verification.value)) {
      await recordRelayDecision(req, "rejected", { reason: "relay_callback_replayed" }).catch(() => undefined);
      res.status(409).json({ error: "relay_callback_replayed" });
      return;
    }
    await recordRelayDecision(req, "accepted", { reason: "signature_verified" });
    next();
  } catch (error) {
    console.error("[Relay] Callback authentication/audit infrastructure unavailable:", error);
    res.status(503).json({ error: "relay_callback_auth_unavailable" });
  }
}

function requireBodyScope(body: Record<string, unknown>): { projectId: number; tenantId: string } {
  const projectId = body.project_id;
  const tenantId = body.tenant_id;
  if (!Number.isSafeInteger(projectId) || (projectId as number) <= 0 || typeof tenantId !== "string" || tenantId.length < 3 || tenantId.length > 320) {
    throw new RelayRequestError(400, "relay_project_tenant_scope_required");
  }
  return { projectId: projectId as number, tenantId: tenantId.trim().toLowerCase() };
}

async function projectScope(projectId: number): Promise<{ projectId: number; tenantId: string } | null> {
  const [project] = await db.select({ id: projectsTable.id, ownerEmail: projectsTable.ownerEmail })
    .from(projectsTable).where(eq(projectsTable.id, projectId)).limit(1);
  if (!project?.ownerEmail) return null;
  return { projectId: project.id, tenantId: project.ownerEmail.trim().toLowerCase() };
}

async function requireProjectScope(req: RelayRequest, supplied: { projectId: number; tenantId: string }, actualProjectId: number): Promise<void> {
  const actual = await projectScope(actualProjectId);
  const callback = req.relayCallback!;
  const authorizedTenant = callback.allowedTenants.includes(actual?.tenantId ?? "");
  const authorizedProject = callback.allowedProjectIds.includes(actualProjectId);
  if (!actual || actual.projectId !== supplied.projectId || actual.tenantId !== supplied.tenantId || (!authorizedTenant && !authorizedProject)) {
    await recordRelayDecision(req, "rejected", {
      reason: "relay_project_tenant_scope_denied",
      suppliedProjectId: supplied.projectId,
      actualProjectId,
    }).catch(() => undefined);
    throw new RelayRequestError(403, "relay_project_tenant_scope_denied");
  }
}

const RELAY_CAPABILITIES = [
  "vision_analysis", "consensus_engine", "photo_processing",
  "measurement_reporting", "marssim_compliance", "nuclear_decommissioning",
  "baseline_management", "approval_workflow", "compliance_scanning",
  "intelligence_reporting", "verigate_attestation",
] as const;

const BARTRBARN_EVENT_STATES = {
  "valuation.attested": "researched",
  "listing.created": "listed",
  "offer.created": "offered",
  "offer.countered": "countered",
  "offer.dual_accepted": "dual_accepted",
  "condition.confirmed": "condition_confirmed",
  "trade.completed": "completed",
  "trade.disputed": "disputed",
  "trade.cancelled": "cancelled",
  "trade.expired": "expired",
  "trade.withdrawn": "withdrawn",
} as const;

const BARTRBARN_TRANSITIONS: Record<string, readonly string[]> = {
  __genesis__: ["researched", "listed"],
  researched: ["researched", "listed", "withdrawn"],
  listed: ["listed", "offered", "withdrawn", "expired"],
  offered: ["offered", "countered", "dual_accepted", "withdrawn", "expired", "disputed"],
  countered: ["countered", "dual_accepted", "withdrawn", "expired", "disputed"],
  dual_accepted: ["condition_confirmed", "disputed", "cancelled"],
  condition_confirmed: ["completed", "disputed", "cancelled"],
  disputed: ["condition_confirmed", "completed", "cancelled"],
  completed: [],
  cancelled: [],
  expired: [],
  withdrawn: [],
};

const SAFE_ID = /^[A-Za-z0-9._:-]{1,160}$/;
const SHA256_HEX = /^[a-f0-9]{64}$/;

export function bartrBarnPayloadHash(input: {
  tenantId: string;
  tradeId: string;
  eventId: string;
  eventType: string;
  tradeState: string;
  itemFingerprint: string;
  valuationSnapshotHash: string | null;
  receiptId: string;
  issuedAt: string;
  prevReceiptTag: string | null;
}): string {
  const canonical = JSON.stringify({
    tenant_id: input.tenantId,
    trade_id: input.tradeId,
    event_id: input.eventId,
    event_type: input.eventType,
    trade_state: input.tradeState,
    item_fingerprint: input.itemFingerprint,
    valuation_snapshot_hash: input.valuationSnapshotHash,
    receipt_id: input.receiptId,
    issued_at: input.issuedAt,
    prev_receipt_tag: input.prevReceiptTag,
  });
  return createHash("sha256").update(canonical).digest("hex");
}

export function bartrBarnReceiptTag(payloadSha256: string, prevReceiptTag: string | null): string {
  return createHash("sha256")
    .update(`BARTRBARN-RECEIPT-v1\0${payloadSha256}\0${prevReceiptTag ?? ""}`)
    .digest("hex");
}

// Non-sensitive process liveness for load balancers. Detailed relay state is
// authenticated below so anonymous callers cannot enumerate fleet posture.
router.get("/relay/health", (_req, res) => res.json({ ok: true }));

router.get("/relay/bartrbarn/contract", (_req, res) => {
  res.json({
    version: "bartrbarn-receipt-v1",
    signing: "relay-callback-hmac-sha256",
    payloadHash: "sha256(canonical lifecycle fields)",
    receiptTag: "sha256(BARTRBARN-RECEIPT-v1\\0payload_sha256\\0prev_receipt_tag)",
    eventStates: BARTRBARN_EVENT_STATES,
    evidenceEffect: "governance_evidence_only",
    complianceEffect: "none",
  });
});

router.post("/relay/bartrbarn/receipt", relayCallbackLimiter, requireSignedRelayCallback, async (req: RelayRequest, res) => {
  const callback = req.relayCallback!;
  if (callback.service !== "bartrbarn") {
    return res.status(403).json({ error: "bartrbarn_signer_required" });
  }
  const body = req.body as Record<string, unknown>;
  const tenantId = typeof body.tenant_id === "string" ? body.tenant_id.trim().toLowerCase() : "";
  const tradeId = typeof body.trade_id === "string" ? body.trade_id.trim() : "";
  const eventId = typeof body.event_id === "string" ? body.event_id.trim() : "";
  const eventType = typeof body.event_type === "string" ? body.event_type.trim() : "";
  const tradeState = BARTRBARN_EVENT_STATES[eventType as keyof typeof BARTRBARN_EVENT_STATES];
  const itemFingerprint = typeof body.item_fingerprint === "string" ? body.item_fingerprint.toLowerCase() : "";
  const valuationSnapshotHash = body.valuation_snapshot_hash == null
    ? null
    : typeof body.valuation_snapshot_hash === "string" ? body.valuation_snapshot_hash.toLowerCase() : "";
  const receiptId = typeof body.receipt_id === "string" ? body.receipt_id.trim() : "";
  const payloadSha256 = typeof body.payload_sha256 === "string" ? body.payload_sha256.toLowerCase() : "";
  const receiptTag = typeof body.receipt_tag === "string" ? body.receipt_tag.toLowerCase() : "";
  const prevReceiptTag = body.prev_receipt_tag == null || body.prev_receipt_tag === ""
    ? null
    : typeof body.prev_receipt_tag === "string" ? body.prev_receipt_tag.toLowerCase() : "";
  const issuedAtText = typeof body.issued_at === "string" ? body.issued_at : "";
  const issuedAt = new Date(issuedAtText);

  if (!tenantId || !callback.allowedTenants.includes(tenantId)) {
    return res.status(403).json({ error: "bartrbarn_tenant_scope_denied" });
  }
  if (!SAFE_ID.test(tradeId) || !SAFE_ID.test(eventId) || !SAFE_ID.test(receiptId) || !tradeState) {
    return res.status(400).json({ error: "bartrbarn_receipt_fields_invalid" });
  }
  if (!SHA256_HEX.test(itemFingerprint) || (valuationSnapshotHash !== null && !SHA256_HEX.test(valuationSnapshotHash))
      || !SHA256_HEX.test(payloadSha256) || !SHA256_HEX.test(receiptTag)
      || (prevReceiptTag !== null && !SHA256_HEX.test(prevReceiptTag))) {
    return res.status(400).json({ error: "bartrbarn_receipt_hash_invalid" });
  }
  if (Number.isNaN(issuedAt.getTime()) || Math.abs(Date.now() - issuedAt.getTime()) > 10 * 60_000) {
    return res.status(400).json({ error: "bartrbarn_receipt_timestamp_stale" });
  }

  const expectedPayloadHash = bartrBarnPayloadHash({
    tenantId, tradeId, eventId, eventType, tradeState, itemFingerprint,
    valuationSnapshotHash, receiptId, issuedAt: issuedAtText, prevReceiptTag,
  });
  if (payloadSha256 !== expectedPayloadHash || receiptTag !== bartrBarnReceiptTag(payloadSha256, prevReceiptTag)) {
    return res.status(400).json({ error: "bartrbarn_receipt_integrity_invalid" });
  }

  try {
    const result = await db.transaction(async tx => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext(${tradeId}))`);
      const [existing] = await tx.select().from(bartrbarnGovernanceReceiptsTable)
        .where(and(
          eq(bartrbarnGovernanceReceiptsTable.tenantId, tenantId),
          eq(bartrbarnGovernanceReceiptsTable.eventId, eventId),
        )).limit(1);
      if (existing) {
        if (existing.bodySha256 !== callback.bodyDigest) throw new RelayRequestError(409, "bartrbarn_event_identity_conflict");
        return { receipt: existing, duplicate: true };
      }
      const [head] = await tx.select().from(bartrbarnGovernanceReceiptsTable)
        .where(and(
          eq(bartrbarnGovernanceReceiptsTable.tenantId, tenantId),
          eq(bartrbarnGovernanceReceiptsTable.tradeId, tradeId),
        )).orderBy(desc(bartrbarnGovernanceReceiptsTable.id)).limit(1);
      if ((head?.receiptTag ?? null) !== prevReceiptTag) {
        throw new RelayRequestError(409, "bartrbarn_receipt_chain_mismatch");
      }
      const allowed = BARTRBARN_TRANSITIONS[head?.tradeState ?? "__genesis__"] ?? [];
      if (!allowed.includes(tradeState)) {
        throw new RelayRequestError(409, "bartrbarn_trade_state_transition_denied");
      }
      const [inserted] = await tx.insert(bartrbarnGovernanceReceiptsTable).values({
        tenantId, tradeId, eventId, eventType, tradeState, itemFingerprint,
        valuationSnapshotHash, receiptId, payloadSha256,
        bodySha256: callback.bodyDigest, receiptTag, prevReceiptTag,
        signerKeyId: callback.keyId, signerService: callback.service, issuedAt,
      }).returning();
      return { receipt: inserted, duplicate: false };
    });
    return res.status(result.duplicate ? 200 : 201).json({
      ok: true,
      duplicate: result.duplicate,
      receipt: {
        id: result.receipt.id,
        tenantId: result.receipt.tenantId,
        tradeId: result.receipt.tradeId,
        eventId: result.receipt.eventId,
        eventType: result.receipt.eventType,
        tradeState: result.receipt.tradeState,
        receiptTag: result.receipt.receiptTag,
        issuedAt: result.receipt.issuedAt,
      },
      evidenceEffect: "governance_evidence_only",
      complianceEffect: "none",
    });
  } catch (error) {
    if (error instanceof RelayRequestError) return res.status(error.status).json({ error: error.code });
    console.error("[Relay] BartrBarn receipt error:", error);
    return res.status(503).json({ error: "bartrbarn_receipt_store_unavailable" });
  }
});

// ── Relay status — for the Settings / Kojie Core pane ────────────────────────
router.get("/relay/status", requireAuth, (_req, res) => {
  res.json({
    online:          isRelayTransportConnected(),
    persistence:     relayPersistence,
    recovery:        heartbeatRecovery,
    registered:      relayState.registered,
    relayId:         relayState.relayId ?? null,
    lastCheckin:     relayState.lastCheckin?.toISOString() ?? null,
    activeJobs:      relayState.activeJobs,
    errors:          relayState.errors,
    evidencePushed:  relayState.evidencePushed,
    evidenceFailed:  relayState.evidenceFailed,
    lastEvidenceAt:  relayState.lastEvidenceAt?.toISOString() ?? null,
    platform:        "guardianposse.com",
    capabilities:    RELAY_CAPABILITIES,
  });
});

// ── ZeroClaw fleet-health probe: GET /relay/api/status ───────────────────────
// ZeroClaw's fleet oversight reads this path to confirm the local relay is live.
// Returns the shape ZeroClaw Step 6 ("relay oversight dashboard") expects.
router.get("/relay/api/status", requireAuth, (_req, res) => {
  const lastSeenMs = relayState.lastCheckin
    ? Date.now() - relayState.lastCheckin.getTime()
    : null;
  res.json({
    relay_id:             relayState.relayId ?? null,
    status:               isRelayTransportConnected() ? "active" : "offline",
    is_connected:         isRelayTransportConnected(),
    persistence:          relayPersistence,
    recovery:             heartbeatRecovery,
    registered:           relayState.registered,
    last_seen_seconds_ago: lastSeenMs !== null ? Math.round(lastSeenMs / 1000) : null,
    active_jobs:          relayState.activeJobs,
    errors:               relayState.errors,
    evidence_pushed:      relayState.evidencePushed,
    evidence_failed:      relayState.evidenceFailed,
    last_evidence_at:     relayState.lastEvidenceAt?.toISOString() ?? null,
    platform:             "kojie.works",
    home_domain:          "kojie.works",
    capabilities_active:  RELAY_CAPABILITIES,
    uptime_s:             Math.round(process.uptime()),
    timestamp:            new Date().toISOString(),
  });
});

// ── ZeroClaw identity assertion: GET /relay/identity ─────────────────────────
// ZeroClaw Step 1: assert identity.version == "2.0.0" and
//   identity.relay_id matches env GP_RELAY_ID.
// The platform also reads this to populate its own static/zeroclaw/IDENTITY.json.
// Served at /relay/identity (mounted at /api, accessible as /api/relay/identity).
router.get("/relay/identity", requireAuth, (_req, res) => {
  res.json({
    identity: {
      version:     "2.0.0",
      relay_id:    relayState.relayId ?? process.env.GP_RELAY_ID ?? null,
      relay_name:  "kojie.works QS Relay",
      platform:    "quantity_surveyor",
      home_domain: "kojie.works",
      capabilities: RELAY_CAPABILITIES,
      protocol:    "zeroclaw-v2",
    },
    relay_status: relayState.online ? "active" : "offline",
    registered:   relayState.registered,
    verified_at:  new Date().toISOString(),
  });
});

// ── Signed inbound callbacks and data reads ───────────────────────────────────
// Canonical signing contract: METHOD, exact /api path (including query string),
// SHA-256(raw JSON bytes), timestamp, nonce, and key ID—one newline per field.
// Every request also carries project_id + tenant_id (the project owner email).
router.post("/qs/agent-result", relayCallbackLimiter, requireSignedRelayCallback, async (req: RelayRequest, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const taskId = body.task_id;
    const results = body.results;
    const scope = requireBodyScope(body);
    if (typeof taskId !== "string" || taskId.length < 1 || taskId.length > 160 || !results || typeof results !== "object" || Array.isArray(results)) {
      return res.status(400).json({ error: "invalid_agent_result" });
    }
    const confidence = body.confidence;
    if (confidence !== undefined && (!Number.isFinite(confidence) || Number(confidence) < 0 || Number(confidence) > 1)) {
      return res.status(400).json({ error: "invalid_confidence" });
    }
    const [job] = await db.select().from(analysisJobsTable).where(eq(analysisJobsTable.jobId, taskId)).limit(1);
    if (!job) return res.status(404).json({ error: "relay_job_not_found" });
    const [photo] = await db.select({ projectId: photosTable.projectId }).from(photosTable).where(eq(photosTable.id, job.photoId)).limit(1);
    if (!photo) return res.status(422).json({ error: "relay_job_project_unresolved" });
    await requireProjectScope(req, scope, photo.projectId);
    const result = results as Record<string, unknown>;
    const measuredValue = Number(result.measuredValue ?? result.value);
    const unit = result.unit ?? "ea";
    const category = result.category ?? job.category;
    const itemType = result.itemType ?? job.targetItem;
    if (!Number.isFinite(measuredValue) || typeof unit !== "string" || unit.length > 32 || !unit ||
      typeof category !== "string" || category.length > 120 || !category || typeof itemType !== "string" || itemType.length > 240 || !itemType) {
      return res.status(400).json({ error: "invalid_measurement_result" });
    }
    const consensusConfidence = confidence === undefined ? null : Number(confidence);
    const agentResults = result.agentBreakdown && typeof result.agentBreakdown === "object"
      ? result.agentBreakdown : { upstreamService: req.relayCallback!.service, agentId: body.agent_id ?? null };
    const consensusMethod = typeof result.consensusMethod === "string" && result.consensusMethod.length <= 120
      ? result.consensusMethod : "agent_consensus";
    const sovereign144Hash = typeof result.sovereign144Hash === "string" && result.sovereign144Hash.length <= 256
      ? result.sovereign144Hash : null;
    const measurement = await db.transaction(async tx => {
      const [claimed] = await tx.update(analysisJobsTable).set({
        status: "completed", agentResults,
        consensusResult: { measuredValue, unit, confidence: consensusConfidence, method: consensusMethod },
        completedAt: new Date(),
      }).where(and(eq(analysisJobsTable.jobId, taskId), inArray(analysisJobsTable.status, ["queued", "processing", "dispatched", "in_progress"])))
        .returning({ jobId: analysisJobsTable.jobId });
      if (!claimed) throw new RelayRequestError(409, "relay_job_not_accepting_result");
      const [saved] = await tx.insert(measurementsTable).values({
        projectId: photo.projectId, photoId: job.photoId, category, itemType, measuredValue, unit,
        consensusConfidence, agentResults, consensusMethod, sovereign144Hash, verified: false,
        flaggedForReview: consensusConfidence !== null && consensusConfidence < 0.7,
      }).returning();
      return saved;
    });
    await db.insert(intelNotesTable).values({
      projectId: photo.projectId, title: `Signed relay analysis: ${itemType}`.slice(0, 200),
      body: `Signed ${req.relayCallback!.service} callback completed analysis job ${taskId}.`,
      noteType: consensusConfidence !== null && consensusConfidence < 0.7 ? "risk" : "observation",
      industry: "nuclear-dd", tags: ["relay", "signed-callback", "auto-generated"],
      linkedVendors: [], linkedDocs: [], isPrivate: true,
      rationale: "A signed relay callback produced an unverified measurement; normal project review remains required.",
      confidence: consensusConfidence !== null && consensusConfidence < 0.7 ? "low" : "medium",
      predictedImpact: null, dataSource: "Signed Guardian Posse relay callback",
    }).catch(() => undefined);
    return res.json({ ok: true, received: taskId, measurementId: measurement.id });
  } catch (error) {
    if (error instanceof RelayRequestError) return res.status(error.status).json({ error: error.code });
    console.error("[Relay] agent-result error:", error);
    return res.status(500).json({ error: "relay_callback_processing_failed" });
  }
});

router.post("/qs/reanalyze", relayCallbackLimiter, requireSignedRelayCallback, async (req: RelayRequest, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const scope = requireBodyScope(body);
    const measurementId = body.measurement_id;
    if (!Number.isSafeInteger(measurementId) || (measurementId as number) <= 0 || typeof body.reason !== "string" || body.reason.length < 1 || body.reason.length > 1000) {
      return res.status(400).json({ error: "invalid_reanalysis_request" });
    }
    const [measurement] = await db.select({ id: measurementsTable.id, projectId: measurementsTable.projectId, photoId: measurementsTable.photoId })
      .from(measurementsTable).where(eq(measurementsTable.id, measurementId as number)).limit(1);
    if (!measurement) return res.status(404).json({ error: "measurement_not_found" });
    await requireProjectScope(req, scope, measurement.projectId);
    await db.transaction(async tx => {
      if (measurement.photoId) {
        await tx.update(analysisJobsTable).set({ status: "queued", completedAt: null })
          .where(and(eq(analysisJobsTable.photoId, measurement.photoId), eq(analysisJobsTable.status, "completed")));
      }
      await tx.update(measurementsTable).set({ flaggedForReview: true })
        .where(and(eq(measurementsTable.id, measurement.id), eq(measurementsTable.projectId, scope.projectId)));
    });
    return res.json({ ok: true, queued: measurement.id });
  } catch (error) {
    if (error instanceof RelayRequestError) return res.status(error.status).json({ error: error.code });
    console.error("[Relay] reanalyze error:", error);
    return res.status(500).json({ error: "relay_callback_processing_failed" });
  }
});

router.get("/qs/measurements", relayCallbackLimiter, requireSignedRelayCallback, async (req: RelayRequest, res) => {
  try {
    const projectId = Number(req.query.project_id);
    const tenantId = typeof req.query.tenant_id === "string" ? req.query.tenant_id.trim().toLowerCase() : "";
    if (!Number.isSafeInteger(projectId) || projectId <= 0 || !tenantId) return res.status(400).json({ error: "relay_project_tenant_scope_required" });
    await requireProjectScope(req, { projectId, tenantId }, projectId);
    const since = typeof req.query.since === "string" ? new Date(req.query.since) : null;
    if (req.query.since && (!since || Number.isNaN(since.getTime()))) return res.status(400).json({ error: "invalid_since" });
    const conditions = [eq(measurementsTable.projectId, projectId)];
    if (since) conditions.push(gte(measurementsTable.measuredAt, since));
    const rows = await db.select({
      id: measurementsTable.id, projectId: measurementsTable.projectId, photoId: measurementsTable.photoId,
      category: measurementsTable.category, itemType: measurementsTable.itemType, measuredValue: measurementsTable.measuredValue,
      unit: measurementsTable.unit, consensusConfidence: measurementsTable.consensusConfidence,
      verified: measurementsTable.verified, flaggedForReview: measurementsTable.flaggedForReview, measuredAt: measurementsTable.measuredAt,
    }).from(measurementsTable).where(and(...conditions)).orderBy(desc(measurementsTable.measuredAt)).limit(500);
    return res.json({ project_id: projectId, since: since?.toISOString() ?? null, count: rows.length, measurements: rows });
  } catch (error) {
    if (error instanceof RelayRequestError) return res.status(error.status).json({ error: error.code });
    console.error("[Relay] measurements error:", error);
    return res.status(500).json({ error: "relay_measurements_unavailable" });
  }
});

// ── Admin: force relay fleet-provision ───────────────────────────────────────
// POST /api/relay/admin/provision
// Admin-authenticated. Calls fleet-provision on gpcybersecurity.com, persists
// the returned relay_id + jwt_secret to .env.offline, and starts the heartbeat.
// Use this from the Guardian QS Settings → Kojie Core "Auto-Connect" button
// the first time you set up the relay, or any time the relay_id goes stale.
router.post("/relay/admin/provision", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const result = await forceProvision();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ ok: false, relayId: null, message: err?.message ?? "Unknown error" });
  }
});

// ── Signed credential push from gpcybersecurity.com ───────────────────────────
// Zapier must use the same signed callback envelope as the QS write endpoints.
// The historical static Bearer token is intentionally not accepted.
router.post("/relay/zapier/activate", relayCallbackLimiter, requireSignedRelayCallback, async (req: RelayRequest, res) => {
  if (req.relayCallback?.service !== "gpcybersecurity") {
    return res.status(403).json({ error: "relay_service_not_permitted" });
  }
  const { relay_id, jwt_secret } = req.body ?? {};
  if (!relay_id || typeof relay_id !== "string" || relay_id.length > 160) {
    return res.status(400).json({ error: "relay_id (string) required" });
  }
  if (!jwt_secret || typeof jwt_secret !== "string" || jwt_secret.length < 32 || jwt_secret.length > 4096) {
    return res.status(400).json({ error: "jwt_secret (string) required" });
  }
  const result = await activateWithCredentials(relay_id, jwt_secret);
  res.status(result.ok ? 200 : 409).json({ ...result, relay_id });
});

// ── GP read-only relay. Shared-key authenticated observations are not
// asymmetric receipts, evidence signatures, or compliance attestations.
const gpServiceCatalog = [
  { id: "manifest", label: "Relay manifest", category: "platform" },
  { id: "governance", label: "Governance", category: "governance" },
  { id: "ot-intelligence", label: "OT intelligence", category: "intelligence" },
  { id: "pcm-telemetry", label: "PCM telemetry", category: "telemetry" },
  { id: "portfolio", label: "Portfolio", category: "portfolio" },
  { id: "security-overview", label: "Security overview", category: "security" },
  { id: "security-alerts", label: "Security alerts", category: "security" },
  { id: "security-capabilities", label: "Security capabilities", category: "security" },
  { id: "compliance-posture", label: "Compliance posture", category: "compliance" },
  { id: "threat-intelligence", label: "Threat intelligence", category: "intelligence" },
] as const;

const gpNoStore = (_req: Request, res: Response, next: NextFunction) => {
  res.set("Cache-Control", "no-store");
  next();
};

router.get("/relay/gp/services", gpNoStore, requireAuth, requireAdmin, (_req, res) => {
  const readKeyConfigured = isGpReadSigningKeyConfigured();
  const v2OptedIn = process.env.GP_RELAY_READ_PROTOCOL === GP_READ_CONTRACT_VERSION;
  const relayIdConfigured = Boolean(process.env.GP_RELAY_ID?.trim());
  res.json({
    contractVersion: GP_READ_CONTRACT_VERSION,
    protocol: v2OptedIn ? GP_READ_CONTRACT_VERSION : "legacy-hmac",
    readOnly: true,
    services: gpServiceCatalog.map(service => ({
      ...service,
      path: `/relay/gp/${service.id}`,
      protocol: GP_LEGACY_SERVICES.includes(service.id as (typeof GP_LEGACY_SERVICES)[number])
        ? "legacy-hmac"
        : GP_READ_CONTRACT_VERSION,
      capabilityState: GP_V2_ONLY_SERVICES.includes(service.id as (typeof GP_V2_ONLY_SERVICES)[number])
        ? !v2OptedIn
          ? "receiver_deployment_required"
          : readKeyConfigured && relayIdConfigured
            ? "gp_readonly_v2_configured"
            : "configuration_required"
        : GP_LEGACY_SERVICES.includes(service.id as (typeof GP_LEGACY_SERVICES)[number])
          ? readKeyConfigured ? "legacy_read_configured" : "key_missing"
          : "receiver_deployment_required",
    })),
  });
});

for (const service of GP_READ_SERVICES) {
  router.get(
    `/relay/gp/${service}`,
    gpNoStore,
    requireAuth,
    requireAdmin,
    async (_req, res) => {
      const result = await readGpService(service as GpReadService);
      res.status(result.status).json(result.body);
    },
  );
}

export default router;
