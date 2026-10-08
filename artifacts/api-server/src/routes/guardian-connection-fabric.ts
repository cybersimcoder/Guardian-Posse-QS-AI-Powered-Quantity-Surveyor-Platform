import { Router } from "express";
import rateLimit from "express-rate-limit";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod/v4";
import { randomUUID, verify } from "node:crypto";
import { db } from "@workspace/db";
import { complianceBrokerProposalsTable, complianceSubmittedEvidenceReferencesTable, guardianAckQueryNoncesTable, guardianAcksTable, guardianAuditEventsTable, guardianConnectionsTable, guardianEnvelopesTable, guardianPartnerKeysTable, nuclearPilotSystemsTable, projectsTable } from "@workspace/db/schema";
import { requireAuth } from "../middleware/security.js";
import { GUARDIAN_FABRIC_PROTOCOL, appendGuardianAudit, receiveEnvelope, sha256 } from "../services/guardianConnectionFabric.js";
import { canonicalJson } from "../services/guardianConnectionFabric.js";
import { ensureGuardianFabricReady } from "../services/guardianFabricBootstrap.js";
import { discoverGuardianFabric, pollSignedReceipt, submitSignedEnvelope, type DiscoveredGuardianFabric } from "../lib/guardianFabric.js";

const router = Router();
router.use("/guardian-fabric", async (_req, res, next) => {
  try { await ensureGuardianFabricReady(); next(); }
  catch { res.status(503).json({ error: "guardian_fabric_store_unavailable" }); }
});
const inboundLimiter = rateLimit({ windowMs: 60_000, max: 30, standardHeaders: "draft-7", legacyHeaders: false, message: { error: "guardian_fabric_rate_limited" } });
const enrolment = z.object({ projectId: z.number().int().positive(), partnerId: z.string().min(1).max(128), keyId: z.string().min(1).max(128), publicKeyPem: z.string().min(64).max(8192), expiresAt: z.string().datetime().optional(), pilotId: z.string().min(1).max(128) }).strict();
const scope = z.object({ pilotId: z.string().min(1).max(128) }).strict();
const pinSchema = scope.extend({ manifestDigest: z.string().regex(/^[a-f0-9]{64}$/), keyFingerprint: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
const ackWire = z.object({ messageId: z.string().uuid(), envelopeCanonicalSha256: z.string().regex(/^[a-f0-9]{64}$/), sender: z.string().min(1).max(128), recipient: z.string().min(1).max(128), disposition: z.enum(["RECEIVED", "REJECTED", "ACCEPTED_FOR_REVIEW"]), reason: z.string().min(1).max(512).optional(), issuedAt: z.string().datetime(), keyId: z.string().min(1).max(128), signature: z.string().min(32).max(4096) }).strict();

function acknowledgementState(disposition: string) {
  return disposition === "REJECTED" ? "REJECTED" : disposition === "ACCEPTED_FOR_REVIEW" ? "ACKNOWLEDGED_REVIEW" : "ACKNOWLEDGED_RECEIVED";
}

export type GuardianFabricDerivedStatus = "DISCOVERED" | "ENROLLED" | "CONNECTED" | "DEGRADED" | "STALE" | "REVOKED" | "INCOMPATIBLE";
/** Pure fact-based status projection; ACK_PENDING is intentionally never connected. */
export function deriveGuardianFabricStatus(input: {
  connection: any; key?: any; pendingCount: number; unknownCount: number; now?: Date;
}): { state: GuardianFabricDerivedStatus; reason: string; nextOperatorAction: string } {
  const now = input.now ?? new Date();
  const c = input.connection, key = input.key;
  const keyUsable = !!key && key.active && !key.revokedAt && (!key.expiresAt || key.expiresAt.getTime() > now.getTime());
  const pinMatches = !!c?.pinnedManifestDigest && c.manifestDigest === c.pinnedManifestDigest &&
    !!c.pinnedKeyFingerprint && key?.fingerprint === c.pinnedKeyFingerprint && c.keyId === key?.keyId;
  if (c?.state === "REVOKED" || (c?.keyId && !keyUsable)) return { state: "REVOKED", reason: "pinned_or_active_key_revoked_or_expired", nextOperatorAction: "enrol and pin a current partner key" };
  if (c?.state === "INCOMPATIBLE" || /HTTP 404|incompatible|recipient_mismatch/i.test(c?.discoveryError ?? ""))
    return { state: "INCOMPATIBLE", reason: c?.discoveryError ?? "discovery contract incompatible", nextOperatorAction: "correct the partner discovery contract" };
  if (c?.discoveryError) return { state: "DEGRADED", reason: c.discoveryError, nextOperatorAction: "repeat discovery and inspect transport configuration" };
  if (!c?.manifestDigest) return { state: "DISCOVERED", reason: "no verified discovery manifest", nextOperatorAction: "run partner discovery" };
  if (!pinMatches) return { state: "ENROLLED", reason: "discovery observed but manifest/key pin is incomplete or mismatched", nextOperatorAction: "pin the observed manifest and enrolled key" };
  if (input.unknownCount) return { state: "DEGRADED", reason: "one or more submissions have unknown outcomes", nextOperatorAction: "poll signed acknowledgements before retrying" };
  if (input.pendingCount) return { state: "ENROLLED", reason: "signed exchange is awaiting a verified acknowledgement", nextOperatorAction: "await or poll the signed acknowledgement" };
  const last = c.lastAckAt ?? c.lastSignedExchangeAt;
  if (last && now.getTime() - last.getTime() > 24 * 60 * 60_000)
    return { state: "STALE", reason: "last verified signed exchange is older than 24 hours", nextOperatorAction: "poll or dispatch a newly approved envelope" };
  if (last) return { state: "CONNECTED", reason: "pinned contract has a recent verified signed exchange", nextOperatorAction: "no action required" };
  return { state: "ENROLLED", reason: "pinned contract has no verified signed exchange", nextOperatorAction: "approve, sign, and queue an envelope" };
}
function ackPreimage(ack: z.infer<typeof ackWire>) {
  const { signature: _signature, ...unsigned } = ack; return canonicalJson(unsigned);
}

async function ownedProject(req: any, projectId: number) {
  const [project] = await db.select({ ownerEmail: projectsTable.ownerEmail }).from(projectsTable).where(eq(projectsTable.id, projectId)).limit(1);
  return !!project && (req.verifiedIsAdmin === true || project.ownerEmail === req.verifiedEmail);
}

/** Public signed protocol boundary: no browser/relay credentials, no command execution. */
router.post("/guardian-fabric/v1/envelopes", inboundLimiter, async (req: any, res): Promise<void> => {
  try {
    const result = await receiveEnvelope(req.body, process.env.GUARDIAN_FABRIC_RECIPIENT ?? "guardian-posse");
    res.status(result.httpStatus).json({ protocolVersion: GUARDIAN_FABRIC_PROTOCOL, messageId: result.messageId, status: result.status, detail: "No unsigned semantic acknowledgement is emitted; poll after offline operator signing." });
  } catch (error) {
    req.log?.warn({ error: error instanceof Error ? error.message : "invalid_envelope" }, "Guardian Fabric envelope rejected");
    res.status(400).json({ error: error instanceof Error ? error.message : "invalid_envelope" });
  }
});

router.post("/guardian-fabric/v1/partners/keys", requireAuth, async (req: any, res): Promise<void> => {
  const parsed = enrolment.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.issues.map(i => i.message).join("; ") }); return; }
  if (!(await ownedProject(req, parsed.data.projectId))) { res.status(403).json({ error: "authoritative_project_owner_required" }); return; }
  const tenantId = `project:${parsed.data.projectId}`;
  try {
    const [key] = await db.insert(guardianPartnerKeysTable).values({
      tenantId, partnerId: parsed.data.partnerId, keyId: parsed.data.keyId, publicKeyPem: parsed.data.publicKeyPem,
      fingerprint: sha256(parsed.data.publicKeyPem), expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null, enrolledBy: req.verifiedEmail,
    }).returning();
    await db.insert(guardianConnectionsTable).values({ tenantId, projectId: parsed.data.projectId, pilotId: parsed.data.pilotId, partnerId: parsed.data.partnerId, state: "ENROLLED", keyId: parsed.data.keyId })
      .onConflictDoUpdate({ target: [guardianConnectionsTable.tenantId, guardianConnectionsTable.projectId, guardianConnectionsTable.pilotId, guardianConnectionsTable.partnerId], set: { state: "ENROLLED", keyId: parsed.data.keyId, updatedAt: new Date() } });
    res.status(201).json({ partnerId: key.partnerId, keyId: key.keyId, fingerprint: key.fingerprint, state: "ENROLLED" });
  } catch (error: any) {
    res.status(error?.code === "23505" ? 409 : 400).json({ error: error?.code === "23505" ? "partner_key_exists" : "partner_key_enrolment_failed" });
  }
});

router.post("/guardian-fabric/v1/projects/:projectId/connections/:partnerId/discover", requireAuth, async (req: any, res): Promise<void> => {
  const projectId = Number(req.params.projectId), parsed = scope.safeParse(req.body);
  if (!parsed.success || !Number.isSafeInteger(projectId) || !(await ownedProject(req, projectId))) { res.status(403).json({ error: "authoritative_project_owner_required" }); return; }
  const tenantId = `project:${projectId}`, partnerId = String(req.params.partnerId), now = new Date();
  try {
    const found = await discoverGuardianFabric({ logger: req.log });
    if (found.manifest.recipientId !== partnerId) throw new Error("manifest_recipient_mismatch");
    const [key] = await db.select().from(guardianPartnerKeysTable).where(and(eq(guardianPartnerKeysTable.tenantId, tenantId), eq(guardianPartnerKeysTable.partnerId, partnerId), eq(guardianPartnerKeysTable.active, true))).limit(1);
    const state = key ? "DISCOVERED" : "DISCOVERED";
    await db.insert(guardianConnectionsTable).values({ tenantId, projectId, pilotId: parsed.data.pilotId, partnerId, state, manifestDigest: found.canonicalDigest, manifest: found.manifest, discoveryError: null, lastDiscoveryAt: now })
      .onConflictDoUpdate({ target: [guardianConnectionsTable.tenantId, guardianConnectionsTable.projectId, guardianConnectionsTable.pilotId, guardianConnectionsTable.partnerId], set: { state, manifestDigest: found.canonicalDigest, manifest: found.manifest, discoveryError: null, lastDiscoveryAt: now, updatedAt: now } });
    res.json({ partnerId, pilotId: parsed.data.pilotId, state, manifestDigest: found.canonicalDigest, discoveredAt: now.toISOString() });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "discovery_failed";
    // A missing currently-published manifest is an observed, non-exceptional incompatible state.
    const state = /HTTP 404|incompatible|recipient_mismatch/.test(reason) ? "INCOMPATIBLE" : "DEGRADED";
    await db.insert(guardianConnectionsTable).values({ tenantId, projectId, pilotId: parsed.data.pilotId, partnerId, state, discoveryError: reason, lastDiscoveryAt: now })
      .onConflictDoUpdate({ target: [guardianConnectionsTable.tenantId, guardianConnectionsTable.projectId, guardianConnectionsTable.pilotId, guardianConnectionsTable.partnerId], set: { state, discoveryError: reason, lastDiscoveryAt: now, updatedAt: now } });
    req.log?.warn({ projectId, partnerId, error: reason }, "Guardian Fabric discovery did not establish a usable contract");
    res.json({ partnerId, pilotId: parsed.data.pilotId, state, error: reason });
  }
});

router.post("/guardian-fabric/v1/projects/:projectId/connections/:partnerId/pin", requireAuth, async (req: any, res): Promise<void> => {
  const projectId = Number(req.params.projectId), parsed = pinSchema.safeParse(req.body);
  if (!parsed.success || !Number.isSafeInteger(projectId) || !(await ownedProject(req, projectId))) { res.status(403).json({ error: "authoritative_project_owner_required" }); return; }
  const tenantId = `project:${projectId}`, partnerId = String(req.params.partnerId);
  const [connection] = await db.select().from(guardianConnectionsTable).where(and(eq(guardianConnectionsTable.tenantId, tenantId), eq(guardianConnectionsTable.projectId, projectId), eq(guardianConnectionsTable.pilotId, parsed.data.pilotId), eq(guardianConnectionsTable.partnerId, partnerId))).limit(1);
  const [key] = await db.select().from(guardianPartnerKeysTable).where(and(eq(guardianPartnerKeysTable.tenantId, tenantId), eq(guardianPartnerKeysTable.partnerId, partnerId), eq(guardianPartnerKeysTable.fingerprint, parsed.data.keyFingerprint), eq(guardianPartnerKeysTable.active, true))).limit(1);
  if (!connection || connection.manifestDigest !== parsed.data.manifestDigest || !key) { res.status(409).json({ error: "pin_values_do_not_match_observed_discovery_and_enrolled_key" }); return; }
  await db.update(guardianConnectionsTable).set({ state: "ENROLLED", pinnedManifestDigest: parsed.data.manifestDigest, pinnedKeyFingerprint: parsed.data.keyFingerprint, keyId: key.keyId, updatedAt: new Date() }).where(eq(guardianConnectionsTable.id, connection.id));
  res.json({ partnerId, state: "ENROLLED", manifestDigest: parsed.data.manifestDigest, keyFingerprint: key.fingerprint });
});

router.get("/guardian-fabric/v1/projects/:projectId/status", requireAuth, async (req: any, res): Promise<void> => {
  const projectId = Number(req.params.projectId);
  if (!Number.isSafeInteger(projectId) || !(await ownedProject(req, projectId))) { res.status(403).json({ error: "authoritative_project_owner_required" }); return; }
  const tenantId = `project:${projectId}`;
  const connections = await db.select().from(guardianConnectionsTable).where(and(eq(guardianConnectionsTable.projectId, projectId), eq(guardianConnectionsTable.tenantId, tenantId)));
  const envelopes = await db.select().from(guardianEnvelopesTable).where(and(eq(guardianEnvelopesTable.projectId, projectId), eq(guardianEnvelopesTable.tenantId, tenantId)));
  const keys = await db.select().from(guardianPartnerKeysTable).where(eq(guardianPartnerKeysTable.tenantId, tenantId));
  const status = connections.map(connection => {
    const scoped = envelopes.filter(e => e.pilotId === connection.pilotId &&
      (e.direction === "OUTBOUND" ? e.recipient === connection.partnerId : e.sender === connection.partnerId));
    const pending = scoped.filter(e => ["QUEUED", "ACK_PENDING", "SUBMITTED"].includes(e.state));
    const unknown = scoped.filter(e => e.state === "SUBMITTED_UNKNOWN");
    const backlog = [...pending, ...unknown].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const key = keys.find(k => k.partnerId === connection.partnerId && k.keyId === connection.keyId);
    const derived = deriveGuardianFabricStatus({ connection, key, pendingCount: pending.length, unknownCount: unknown.length });
    const oldest = backlog[0]?.createdAt ?? null;
    return {
      projectId, pilotId: connection.pilotId, partnerId: connection.partnerId, state: derived.state, reason: derived.reason,
      mode: connection.mode, manifestDigest: connection.manifestDigest, pinnedManifestDigest: connection.pinnedManifestDigest,
      manifestPinnedMatch: !!connection.pinnedManifestDigest && connection.manifestDigest === connection.pinnedManifestDigest,
      activeKeyId: key?.active && !key.revokedAt && (!key.expiresAt || key.expiresAt > new Date()) ? key.keyId : null,
      activeKeyFingerprint: key?.active && !key.revokedAt && (!key.expiresAt || key.expiresAt > new Date()) ? key.fingerprint : null,
      lastDiscoveryAt: connection.lastDiscoveryAt, lastSignedExchangeAt: connection.lastSignedExchangeAt, lastVerifiedAckAt: connection.lastAckAt,
      pendingInboxCount: pending.filter(e => e.direction === "INBOUND").length, pendingOutboxCount: pending.filter(e => e.direction === "OUTBOUND").length,
      submittedUnknownCount: unknown.length, oldestBacklogAt: oldest, oldestBacklogAgeMs: oldest ? Date.now() - oldest.getTime() : null,
      nextOperatorAction: derived.nextOperatorAction,
    };
  });
  res.json({ protocolVersion: GUARDIAN_FABRIC_PROTOCOL, status });
});

/** Project an operator-acknowledged inbound reference only. This does not verify,
 * accept, score, certify, or otherwise turn partner material into compliance truth. */
router.post("/guardian-fabric/v1/inbox/:messageId/project-evidence", requireAuth, async (req: any, res): Promise<void> => {
  const messageId = String(req.params.messageId);
  const [row] = await db.select().from(guardianEnvelopesTable).where(and(
    eq(guardianEnvelopesTable.messageId, messageId), eq(guardianEnvelopesTable.direction, "INBOUND"),
  )).limit(1);
  if (!row) { res.status(404).json({ error: "inbound_envelope_not_found" }); return; }
  if (!(await ownedProject(req, row.projectId))) { res.status(403).json({ error: "authoritative_project_owner_required" }); return; }
  const now = new Date();
  if (row.tenantId !== `project:${row.projectId}` || row.state !== "ACKNOWLEDGED_REVIEW" || row.expiresAt <= now || row.revokedAt) {
    res.status(409).json({ error: "acknowledged_review_nonexpired_unrevoked_inbound_required" }); return;
  }
  const [pilot] = await db.select().from(nuclearPilotSystemsTable).where(and(
    eq(nuclearPilotSystemsTable.id, Number(row.pilotId)), eq(nuclearPilotSystemsTable.projectId, row.projectId),
    eq(nuclearPilotSystemsTable.tenantId, row.tenantId), eq(nuclearPilotSystemsTable.active, true),
  )).limit(1);
  const [key] = await db.select().from(guardianPartnerKeysTable).where(and(
    eq(guardianPartnerKeysTable.tenantId, row.tenantId), eq(guardianPartnerKeysTable.partnerId, row.sender),
    eq(guardianPartnerKeysTable.keyId, row.keyId), eq(guardianPartnerKeysTable.active, true),
  )).limit(1);
  if (!pilot || String(pilot.id) !== row.pilotId || !key || key.revokedAt || (key.expiresAt && key.expiresAt <= now)) {
    res.status(409).json({ error: "exact_project_pilot_and_active_source_key_required" }); return;
  }
  const projectionId = `gcf_${sha256(`${row.tenantId}:${row.pilotId}:${row.sender}:${row.messageId}:${row.payloadSha256}`).slice(0, 48)}`;
  try {
    const projected = await db.transaction(async tx => {
      const [current] = await tx.select().from(guardianEnvelopesTable).where(and(
        eq(guardianEnvelopesTable.id, row.id), eq(guardianEnvelopesTable.tenantId, row.tenantId),
        eq(guardianEnvelopesTable.projectId, row.projectId), eq(guardianEnvelopesTable.pilotId, row.pilotId),
        eq(guardianEnvelopesTable.direction, "INBOUND"),
      )).limit(1);
      if (!current || current.state !== "ACKNOWLEDGED_REVIEW" || current.evidenceProjectionId) return current?.evidenceProjectionId ?? null;
      const [evidence] = await tx.insert(complianceSubmittedEvidenceReferencesTable).values({
        tenantId: row.tenantId, pilotSystemId: pilot.id, requiredEvidenceTypeId: null, sourceSystem: "guardian-fabric-v1",
        externalReference: `guardian-fabric:${row.messageId}`, assetUri: `guardian-fabric://${row.sender}/${row.payloadReference}`,
        sha256: row.payloadSha256, signature: row.signature, signatureAlgorithm: "Ed25519", observedAt: row.issuedAt,
        sourceVerificationStatus: "COLLECTED", submittedBy: req.verifiedEmail,
      }).onConflictDoNothing().returning({ id: complianceSubmittedEvidenceReferencesTable.id });
      const evidenceId = evidence?.id ?? (await tx.select({ id: complianceSubmittedEvidenceReferencesTable.id })
        .from(complianceSubmittedEvidenceReferencesTable).where(and(eq(complianceSubmittedEvidenceReferencesTable.tenantId, row.tenantId),
          eq(complianceSubmittedEvidenceReferencesTable.sourceSystem, "guardian-fabric-v1"),
          eq(complianceSubmittedEvidenceReferencesTable.externalReference, `guardian-fabric:${row.messageId}`),
          eq(complianceSubmittedEvidenceReferencesTable.sha256, row.payloadSha256))).limit(1))[0]?.id;
      await tx.insert(complianceBrokerProposalsTable).values({
        proposalId: projectionId, tenantId: row.tenantId, pilotSystemId: pilot.id, projectId: row.projectId, requirementId: null,
        controlCandidate: "guardian-fabric-candidate", systemKey: pilot.systemName, assetReference: row.payloadReference,
        sourceClass: "guardian-fabric-v1", sourceRecord: row.messageId, proposedBy: req.verifiedEmail,
        evidenceReferenceId: evidenceId ?? null, state: "PENDING",
      }).onConflictDoNothing();
      const changed = await tx.update(guardianEnvelopesTable).set({ evidenceProjectionId: projectionId, updatedAt: now }).where(and(
        eq(guardianEnvelopesTable.id, row.id), isNull(guardianEnvelopesTable.evidenceProjectionId),
        eq(guardianEnvelopesTable.state, "ACKNOWLEDGED_REVIEW"),
      )).returning();
      if (changed.length) await appendGuardianAudit(tx, row.tenantId, req.verifiedEmail, "inbound.evidence_projected", row.messageId,
        { projectionId, pilotId: row.pilotId, payloadSha256: row.payloadSha256, payloadReference: row.payloadReference });
      return changed[0]?.evidenceProjectionId ?? (await tx.select({ evidenceProjectionId: guardianEnvelopesTable.evidenceProjectionId })
        .from(guardianEnvelopesTable).where(eq(guardianEnvelopesTable.id, row.id)).limit(1))[0]?.evidenceProjectionId ?? null;
    });
    res.status(200).json({ messageId, projectionId: projected, state: "COLLECTED", proposed: true, verification: false, accepted: false, certification: false });
  } catch (error) {
    res.status(409).json({ error: error instanceof Error ? error.message : "evidence_projection_failed" });
  }
});

router.get("/guardian-fabric/v1/projects/:projectId/audit", requireAuth, async (req: any, res): Promise<void> => {
  const projectId = Number(req.params.projectId);
  if (!Number.isSafeInteger(projectId) || !(await ownedProject(req, projectId))) { res.status(403).json({ error: "authoritative_project_owner_required" }); return; }
  const tenantId = `project:${projectId}`;
  const envelopes = await db.select().from(guardianEnvelopesTable).where(eq(guardianEnvelopesTable.tenantId, tenantId));
  const events = await db.select().from(guardianAuditEventsTable).where(eq(guardianAuditEventsTable.tenantId, tenantId)).orderBy(guardianAuditEventsTable.id);
  let previous: string | null = null, continuityValid = true;
  for (const event of events) { if (event.previousEventSha256 !== previous) continuityValid = false; previous = event.eventSha256; }
  res.json({ envelopes: envelopes.map(({ signature: _signature, ...metadata }) => metadata), events, continuity: { valid: continuityValid, head: previous }, referenceOnly: true });
});

const draftSchema = z.object({ projectId: z.number().int().positive(), pilotId: z.string().min(1).max(128), recipient: z.string().min(1).max(128), purpose: z.string().min(1).max(128), classification: z.enum(["PUBLIC", "INTERNAL", "CUI"]), payload: z.object({ sha256: z.string().regex(/^[a-f0-9]{64}$/), byteCount: z.number().int().min(0).max(1_048_576), reference: z.string().min(1).max(512) }).strict(), manifestDigest: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
router.post("/guardian-fabric/v1/outbox/drafts", requireAuth, async (req: any, res): Promise<void> => {
  const parsed = draftSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "invalid_reference_only_draft" }); return; }
  const v = parsed.data;
  if (!(await ownedProject(req, v.projectId))) { res.status(403).json({ error: "authoritative_project_owner_required" }); return; }
  const sender = process.env.GUARDIAN_FABRIC_RECIPIENT ?? "guardian-posse";
  const messageId = randomUUID();
  const [row] = await db.insert(guardianEnvelopesTable).values({
    tenantId: `project:${v.projectId}`, projectId: v.projectId, pilotId: v.pilotId, direction: "OUTBOUND", sender, recipient: v.recipient, keyId: "LOCAL_UNASSIGNED",
    messageId, sequence: `draft-${messageId}`, purpose: v.purpose, classification: v.classification, payloadSha256: v.payload.sha256, payloadByteCount: v.payload.byteCount,
    payloadReference: v.payload.reference, manifestDigest: v.manifestDigest, previousReceiptHash: null, issuedAt: new Date(), expiresAt: new Date(Date.now() + 24 * 60 * 60_000), nonce: randomUUID(),
    signature: "", canonicalSha256: "", canonicalPreimage: "", state: "DRAFT",
  }).returning();
  res.status(201).json({ messageId: row.messageId, state: row.state });
});

router.post("/guardian-fabric/v1/outbox/:messageId/approve", requireAuth, async (req: any, res): Promise<void> => {
  const [draft] = await db.select().from(guardianEnvelopesTable).where(eq(guardianEnvelopesTable.messageId, String(req.params.messageId))).limit(1);
  if (!draft) { res.status(404).json({ error: "draft_not_found" }); return; }
  if (!(await ownedProject(req, draft.projectId))) { res.status(403).json({ error: "authoritative_project_owner_required" }); return; }
  if (draft.state !== "DRAFT") { res.status(409).json({ error: "human_approval_requires_draft_state" }); return; }
  const [localKey] = await db.select().from(guardianPartnerKeysTable).where(and(eq(guardianPartnerKeysTable.tenantId, draft.tenantId), eq(guardianPartnerKeysTable.partnerId, draft.sender), eq(guardianPartnerKeysTable.active, true))).limit(1);
  if (!localKey) { res.status(409).json({ error: "enrolled_local_public_key_required" }); return; }
  const now = new Date(), expires = new Date(now.getTime() + 15 * 60_000);
  let sequence = "", bytes = "", updated: any[] = [];
  await db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${draft.tenantId}:${draft.sender}:${localKey.keyId}`}, 0x47434631))`);
    const [maximum] = await tx.select({ max: sql<string>`max(CASE WHEN ${guardianEnvelopesTable.sequence} ~ '^[0-9]+$' THEN ${guardianEnvelopesTable.sequence}::numeric ELSE 0 END)` }).from(guardianEnvelopesTable).where(and(eq(guardianEnvelopesTable.tenantId, draft.tenantId), eq(guardianEnvelopesTable.sender, draft.sender), eq(guardianEnvelopesTable.keyId, localKey.keyId)));
    sequence = String(BigInt(maximum?.max ?? "0") + 1n);
    const unsigned = { protocolVersion: GUARDIAN_FABRIC_PROTOCOL, schema: "https://guardianposse.com/schema/guardian-connection-fabric/envelope/v1", messageId: draft.messageId, sender: draft.sender, recipient: draft.recipient, keyId: localKey.keyId, tenant: draft.tenantId, project: draft.projectId, pilot: draft.pilotId, purpose: draft.purpose, classification: draft.classification, payload: { sha256: draft.payloadSha256, byteCount: draft.payloadByteCount, reference: draft.payloadReference }, manifestDigest: draft.manifestDigest, sequence, previousReceiptHash: draft.previousReceiptHash, issuedAt: now.toISOString(), expiresAt: expires.toISOString(), nonce: draft.nonce };
    bytes = canonicalJson(unsigned);
    updated = await tx.update(guardianEnvelopesTable).set({ state: "HUMAN_APPROVED", keyId: localKey.keyId, sequence, issuedAt: now, expiresAt: expires, approvedBy: req.verifiedEmail, approvedAt: now, canonicalPreimage: bytes, canonicalSha256: sha256(bytes), updatedAt: now }).where(and(eq(guardianEnvelopesTable.id, draft.id), eq(guardianEnvelopesTable.state, "DRAFT"))).returning();
  });
  if (!updated.length) { res.status(409).json({ error: "approval_transition_conflict" }); return; }
  res.json({ messageId: draft.messageId, state: "HUMAN_APPROVED", canonicalPreimage: bytes, canonicalSha256: sha256(bytes), expiresAt: expires.toISOString() });
});

const attachSignature = z.object({ signature: z.string().min(32).max(4096) }).strict();
router.post("/guardian-fabric/v1/outbox/:messageId/signature", requireAuth, async (req: any, res): Promise<void> => {
  const parsed = attachSignature.safeParse(req.body);
  const [row] = await db.select().from(guardianEnvelopesTable).where(eq(guardianEnvelopesTable.messageId, String(req.params.messageId))).limit(1);
  if (!parsed.success || !row) { res.status(400).json({ error: "signature_or_envelope_invalid" }); return; }
  if (!(await ownedProject(req, row.projectId))) { res.status(403).json({ error: "authoritative_project_owner_required" }); return; }
  if (row.state !== "HUMAN_APPROVED" || !row.canonicalPreimage || Date.now() >= row.expiresAt.getTime()) { res.status(409).json({ error: "signature_requires_current_human_approval" }); return; }
  const [key] = await db.select().from(guardianPartnerKeysTable).where(and(eq(guardianPartnerKeysTable.tenantId, row.tenantId), eq(guardianPartnerKeysTable.partnerId, row.sender), eq(guardianPartnerKeysTable.keyId, row.keyId), eq(guardianPartnerKeysTable.active, true))).limit(1);
  if (!key || !verify(null, Buffer.from(row.canonicalPreimage), key.publicKeyPem, Buffer.from(parsed.data.signature, "base64url"))) { res.status(400).json({ error: "detached_signature_not_valid_for_enrolled_local_key" }); return; }
  const changed = await db.update(guardianEnvelopesTable).set({ state: "SIGNED", signature: parsed.data.signature, signedBy: req.verifiedEmail, signedAt: new Date(), updatedAt: new Date() }).where(and(eq(guardianEnvelopesTable.id, row.id), eq(guardianEnvelopesTable.state, "HUMAN_APPROVED"))).returning();
  if (!changed.length) { res.status(409).json({ error: "sign_transition_conflict" }); return; }
  res.json({ messageId: row.messageId, state: "SIGNED" });
});
router.post("/guardian-fabric/v1/outbox/:messageId/queue", requireAuth, async (req: any, res): Promise<void> => {
  const [row] = await db.select().from(guardianEnvelopesTable).where(eq(guardianEnvelopesTable.messageId, String(req.params.messageId))).limit(1);
  if (!row) { res.status(404).json({ error: "envelope_not_found" }); return; }
  if (!(await ownedProject(req, row.projectId))) { res.status(403).json({ error: "authoritative_project_owner_required" }); return; }
  const changed = await db.update(guardianEnvelopesTable).set({ state: "QUEUED", updatedAt: new Date() }).where(and(eq(guardianEnvelopesTable.id, row.id), eq(guardianEnvelopesTable.state, "SIGNED"))).returning();
  if (!changed.length) { res.status(409).json({ error: "queue_requires_signed_state" }); return; }
  res.json({ messageId: row.messageId, state: "QUEUED" });
});

async function outboundForActor(req: any, messageId: string) {
  const [row] = await db.select().from(guardianEnvelopesTable).where(and(eq(guardianEnvelopesTable.messageId, messageId), eq(guardianEnvelopesTable.direction, "OUTBOUND"))).limit(1);
  return row && await ownedProject(req, row.projectId) ? row : null;
}
async function verifiedPartnerAck(ack: any, row: any, key: any) {
  const parsed = ackWire.safeParse(ack);
  return parsed.success && parsed.data.messageId === row.messageId && parsed.data.envelopeCanonicalSha256 === row.canonicalSha256 &&
    parsed.data.sender === row.recipient && parsed.data.recipient === row.sender && parsed.data.keyId === key.keyId &&
    verify(null, Buffer.from(ackPreimage(parsed.data)), key.publicKeyPem, Buffer.from(parsed.data.signature, "base64url"));
}
async function applyRemoteAck(row: any, ack: any, actor: string) {
  const parsed = ackWire.parse(ack), now = new Date();
  await db.transaction(async tx => {
    await tx.insert(guardianAcksTable).values({ envelopeMessageId: row.messageId, sender: parsed.sender, recipient: parsed.recipient, keyId: parsed.keyId, disposition: parsed.disposition, issuedAt: new Date(parsed.issuedAt), signature: parsed.signature, canonicalSha256: sha256(ackPreimage(parsed)), envelopeCanonicalSha256: row.canonicalSha256, preimage: ackPreimage(parsed), state: "PUBLISHED", publishedAt: now });
    await tx.update(guardianEnvelopesTable).set({ state: acknowledgementState(parsed.disposition), submissionError: null, updatedAt: now }).where(eq(guardianEnvelopesTable.id, row.id));
    await tx.update(guardianConnectionsTable).set({ lastAckAt: now, lastSignedExchangeAt: now, updatedAt: now }).where(and(eq(guardianConnectionsTable.tenantId, row.tenantId), eq(guardianConnectionsTable.partnerId, row.recipient), eq(guardianConnectionsTable.pilotId, row.pilotId)));
    await appendGuardianAudit(tx, row.tenantId, actor, "outbound.acknowledged", row.messageId, { disposition: parsed.disposition, canonicalSha256: row.canonicalSha256 });
  });
}
async function remoteContract(row: any) {
  const [connection] = await db.select().from(guardianConnectionsTable).where(and(eq(guardianConnectionsTable.tenantId, row.tenantId), eq(guardianConnectionsTable.partnerId, row.recipient), eq(guardianConnectionsTable.pilotId, row.pilotId))).limit(1);
  if (!connection || connection.state !== "ENROLLED" || connection.pinnedManifestDigest !== row.manifestDigest || connection.manifestDigest !== connection.pinnedManifestDigest || !connection.manifest || !connection.keyId) throw new Error("pinned_discovery_contract_required");
  const [key] = await db.select().from(guardianPartnerKeysTable).where(and(eq(guardianPartnerKeysTable.tenantId, row.tenantId), eq(guardianPartnerKeysTable.partnerId, row.recipient), eq(guardianPartnerKeysTable.keyId, connection.keyId), eq(guardianPartnerKeysTable.fingerprint, connection.pinnedKeyFingerprint!), eq(guardianPartnerKeysTable.active, true))).limit(1);
  if (!key) throw new Error("pinned_active_partner_key_required");
  return { discovered: { manifest: connection.manifest, canonicalDigest: connection.manifestDigest } as DiscoveredGuardianFabric, key, connection };
}
router.post("/guardian-fabric/v1/outbox/:messageId/dispatch", requireAuth, async (req: any, res): Promise<void> => {
  const row = await outboundForActor(req, String(req.params.messageId));
  if (!row) { res.status(404).json({ error: "outbound_envelope_not_found_or_not_authorized" }); return; }
  if (row.state !== "QUEUED") { res.status(409).json({ error: "dispatch_requires_queued_state" }); return; }
  const lease = randomUUID(), now = new Date();
  const leased = await db.update(guardianEnvelopesTable).set({ leaseToken: lease, leaseUntil: new Date(now.getTime() + 60_000), state: "ACK_PENDING", submissionAttempts: sql`${guardianEnvelopesTable.submissionAttempts} + 1`, updatedAt: now }).where(and(eq(guardianEnvelopesTable.id, row.id), eq(guardianEnvelopesTable.state, "QUEUED"))).returning();
  if (!leased.length) { res.status(409).json({ error: "dispatch_lease_conflict" }); return; }
  const current = leased[0];
  try {
    if (sha256(current.canonicalPreimage) !== current.canonicalSha256) throw new Error("stored_preimage_hash_mismatch");
    const unsigned = JSON.parse(current.canonicalPreimage);
    const bytes = Buffer.from(canonicalJson({ ...unsigned, signature: current.signature }));
    const { discovered, key } = await remoteContract(current);
    const result = await submitSignedEnvelope(discovered, { messageId: current.messageId, bytes }, { verifyAcknowledgement: ack => verifiedPartnerAck(ack, current, key), logger: req.log });
    if (result.status === "ACKNOWLEDGED") { await applyRemoteAck(current, result.acknowledgement, req.verifiedEmail); res.json({ messageId: current.messageId, state: "ACKNOWLEDGED" }); return; }
    const state = result.status === "ACK_PENDING" ? "SUBMITTED" : "SUBMITTED_UNKNOWN";
    await db.update(guardianEnvelopesTable).set({ state, submittedAt: new Date(), submissionError: result.reason, leaseToken: null, leaseUntil: null, updatedAt: new Date() }).where(and(eq(guardianEnvelopesTable.id, current.id), eq(guardianEnvelopesTable.leaseToken, lease)));
    if (result.status === "ACK_PENDING") await db.update(guardianConnectionsTable).set({ lastSignedExchangeAt: new Date(), updatedAt: new Date() }).where(and(
      eq(guardianConnectionsTable.tenantId, current.tenantId), eq(guardianConnectionsTable.partnerId, current.recipient), eq(guardianConnectionsTable.pilotId, current.pilotId),
    ));
    res.status(result.status === "ACK_PENDING" ? 202 : 202).json({ messageId: current.messageId, state, detail: result.reason });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "dispatch_failed";
    await db.update(guardianEnvelopesTable).set({ state: "SUBMITTED_UNKNOWN", submissionError: detail, leaseToken: null, leaseUntil: null, updatedAt: new Date() }).where(and(eq(guardianEnvelopesTable.id, current.id), eq(guardianEnvelopesTable.leaseToken, lease)));
    res.status(202).json({ messageId: current.messageId, state: "SUBMITTED_UNKNOWN", detail });
  }
});
router.post("/guardian-fabric/v1/outbox/:messageId/poll-ack", requireAuth, async (req: any, res): Promise<void> => {
  const row = await outboundForActor(req, String(req.params.messageId));
  if (!row) { res.status(404).json({ error: "outbound_envelope_not_found_or_not_authorized" }); return; }
  if (!["SUBMITTED", "SUBMITTED_UNKNOWN", "ACK_PENDING"].includes(row.state)) { res.status(409).json({ error: "poll_requires_submitted_state" }); return; }
  try {
    const { discovered, key } = await remoteContract(row);
    const bytes = Buffer.from(canonicalJson({ ...JSON.parse(row.canonicalPreimage), signature: row.signature }));
    const result = await pollSignedReceipt(discovered, { messageId: row.messageId, bytes }, { verifyAcknowledgement: ack => verifiedPartnerAck(ack, row, key), logger: req.log });
    if (result.status === "ACKNOWLEDGED") { await applyRemoteAck(row, result.acknowledgement, req.verifiedEmail); res.json({ messageId: row.messageId, state: "ACKNOWLEDGED" }); return; }
    const state = result.status === "ACK_PENDING" ? "SUBMITTED" : "SUBMITTED_UNKNOWN";
    await db.update(guardianEnvelopesTable).set({ state, submissionError: result.reason, updatedAt: new Date() }).where(eq(guardianEnvelopesTable.id, row.id));
    res.status(202).json({ messageId: row.messageId, state, detail: result.reason });
  } catch (error) { res.status(409).json({ error: error instanceof Error ? error.message : "poll_failed" }); }
});

const ackDraftSchema = z.object({ disposition: z.enum(["RECEIVED", "REJECTED", "ACCEPTED_FOR_REVIEW"]), reason: z.string().min(1).max(512).optional() }).strict();
router.post("/guardian-fabric/v1/inbox/:messageId/ack-draft", requireAuth, async (req: any, res): Promise<void> => {
  const body = ackDraftSchema.safeParse(req.body);
  const [row] = await db.select().from(guardianEnvelopesTable).where(and(eq(guardianEnvelopesTable.messageId, String(req.params.messageId)), eq(guardianEnvelopesTable.direction, "INBOUND"))).limit(1);
  if (!body.success || !row || !(await ownedProject(req, row.projectId))) { res.status(400).json({ error: "invalid_ack_draft_or_authorization" }); return; }
  if (row.state !== "ACK_PENDING") { res.status(409).json({ error: "ack_draft_requires_ack_pending" }); return; }
  const [local] = await db.select().from(guardianPartnerKeysTable).where(and(eq(guardianPartnerKeysTable.tenantId, row.tenantId), eq(guardianPartnerKeysTable.partnerId, row.recipient), eq(guardianPartnerKeysTable.active, true))).limit(1);
  if (!local) { res.status(409).json({ error: "enrolled_local_public_key_required" }); return; }
  const unsigned = { messageId: row.messageId, envelopeCanonicalSha256: row.canonicalSha256, sender: row.recipient, recipient: row.sender, disposition: body.data.disposition, ...(body.data.reason ? { reason: body.data.reason } : {}), issuedAt: new Date().toISOString(), keyId: local.keyId };
  const preimage = canonicalJson(unsigned);
  await db.insert(guardianAcksTable).values({ envelopeMessageId: row.messageId, sender: row.recipient, recipient: row.sender, keyId: local.keyId, disposition: body.data.disposition, issuedAt: new Date(unsigned.issuedAt), signature: "", canonicalSha256: sha256(preimage), envelopeCanonicalSha256: row.canonicalSha256, preimage, reason: body.data.reason ?? null, draftedBy: req.verifiedEmail, state: "DRAFT" })
    .onConflictDoUpdate({ target: [guardianAcksTable.envelopeMessageId, guardianAcksTable.sender, guardianAcksTable.keyId], set: { disposition: body.data.disposition, issuedAt: new Date(unsigned.issuedAt), canonicalSha256: sha256(preimage), preimage, reason: body.data.reason ?? null, draftedBy: req.verifiedEmail, signature: "", state: "DRAFT" } });
  res.status(201).json({ messageId: row.messageId, state: "DRAFT", canonicalPreimage: preimage, canonicalSha256: sha256(preimage) });
});
router.post("/guardian-fabric/v1/inbox/:messageId/ack-signature", requireAuth, async (req: any, res): Promise<void> => {
  const parsed = attachSignature.safeParse(req.body);
  const [row] = await db.select().from(guardianEnvelopesTable).where(and(eq(guardianEnvelopesTable.messageId, String(req.params.messageId)), eq(guardianEnvelopesTable.direction, "INBOUND"))).limit(1);
  if (!parsed.success || !row || !(await ownedProject(req, row.projectId))) { res.status(400).json({ error: "signature_or_authorization_invalid" }); return; }
  const [ack] = await db.select().from(guardianAcksTable).where(and(eq(guardianAcksTable.envelopeMessageId, row.messageId), eq(guardianAcksTable.state, "DRAFT"))).limit(1);
  const [key] = ack ? await db.select().from(guardianPartnerKeysTable).where(and(eq(guardianPartnerKeysTable.tenantId, row.tenantId), eq(guardianPartnerKeysTable.partnerId, row.recipient), eq(guardianPartnerKeysTable.keyId, ack.keyId), eq(guardianPartnerKeysTable.active, true))).limit(1) : [];
  if (!ack || !key || !verify(null, Buffer.from(ack.preimage), key.publicKeyPem, Buffer.from(parsed.data.signature, "base64url"))) { res.status(400).json({ error: "detached_signature_not_valid_for_enrolled_local_key" }); return; }
  const now = new Date();
  await db.transaction(async tx => { await tx.update(guardianAcksTable).set({ signature: parsed.data.signature, state: "PUBLISHED", signedBy: req.verifiedEmail, signedAt: now, publishedAt: now }).where(and(eq(guardianAcksTable.id, ack.id), eq(guardianAcksTable.state, "DRAFT"))); await tx.update(guardianEnvelopesTable).set({ state: acknowledgementState(ack.disposition), updatedAt: now }).where(and(eq(guardianEnvelopesTable.id, row.id), eq(guardianEnvelopesTable.state, "ACK_PENDING"))); await appendGuardianAudit(tx, row.tenantId, req.verifiedEmail, "inbound.acknowledged", row.messageId, { disposition: ack.disposition }); });
  res.json({ messageId: row.messageId, state: acknowledgementState(ack.disposition) });
});
const ackQuery = z.object({ nonce: z.string().min(16).max(256), timestamp: z.string().datetime(), keyId: z.string().min(1).max(128), requester: z.string().min(1).max(128), messageId: z.string().uuid(), signature: z.string().min(32).max(4096) }).strict();
/** Deliberately POST-only: a UUID alone can never retrieve an acknowledgement. */
router.post("/guardian-fabric/v1/acknowledgements/:messageId/query", async (req: any, res): Promise<void> => {
  const parsed = ackQuery.safeParse(req.body), messageId = String(req.params.messageId);
  if (!parsed.success || parsed.data.messageId !== messageId || Math.abs(Date.now() - Date.parse(parsed.data.timestamp)) > 300_000) { res.status(400).json({ error: "invalid_signed_ack_query" }); return; }
  const [inbound] = await db.select().from(guardianEnvelopesTable).where(and(eq(guardianEnvelopesTable.messageId, messageId), eq(guardianEnvelopesTable.direction, "INBOUND"))).limit(1);
  if (!inbound || parsed.data.requester !== inbound.sender) { res.status(404).json({ error: "acknowledgement_not_found" }); return; }
  const [key] = await db.select().from(guardianPartnerKeysTable).where(and(eq(guardianPartnerKeysTable.tenantId, inbound.tenantId), eq(guardianPartnerKeysTable.partnerId, inbound.sender), eq(guardianPartnerKeysTable.keyId, parsed.data.keyId), eq(guardianPartnerKeysTable.active, true))).limit(1);
  const { signature, ...unsigned } = parsed.data;
  if (!key || !verify(null, Buffer.from(canonicalJson(unsigned)), key.publicKeyPem, Buffer.from(signature, "base64url"))) { res.status(400).json({ error: "invalid_signed_ack_query" }); return; }
  try {
    await db.insert(guardianAckQueryNoncesTable).values({ tenantId: inbound.tenantId, sender: inbound.sender, keyId: key.keyId, nonce: parsed.data.nonce, messageId });
  } catch (error: any) { if (error?.code === "23505") { res.status(409).json({ error: "ack_query_replay" }); return; } throw error; }
  const [ack] = await db.select().from(guardianAcksTable).where(and(eq(guardianAcksTable.envelopeMessageId, messageId), eq(guardianAcksTable.state, "PUBLISHED"))).limit(1);
  if (!ack) { res.status(202).json({ messageId, status: "ACK_PENDING" }); return; }
  res.json({ ...JSON.parse(ack.preimage), signature: ack.signature });
});

router.get("/guardian-fabric/v1/projects/:projectId/:box", requireAuth, async (req: any, res, next): Promise<void> => {
  const projectId = Number(req.params.projectId), box = String(req.params.box);
  if (box !== "inbox" && box !== "outbox") { next(); return; }
  const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 25))), offset = Math.max(0, Number(req.query.offset ?? 0));
  if ((box !== "inbox" && box !== "outbox") || !Number.isSafeInteger(projectId) || !Number.isSafeInteger(limit) || !Number.isSafeInteger(offset) || !(await ownedProject(req, projectId))) { res.status(403).json({ error: "authoritative_project_owner_required" }); return; }
  const direction = box === "inbox" ? "INBOUND" : "OUTBOUND";
  const rows = await db.select().from(guardianEnvelopesTable).where(and(eq(guardianEnvelopesTable.projectId, projectId), eq(guardianEnvelopesTable.direction, direction))).limit(limit).offset(offset);
  res.json({ items: rows.map(({ signature: _signature, canonicalPreimage: _preimage, ...item }) => item), limit, offset });
});
router.get("/guardian-fabric/v1/projects/:projectId/:box/:messageId", requireAuth, async (req: any, res, next): Promise<void> => {
  const projectId = Number(req.params.projectId), direction = String(req.params.box) === "inbox" ? "INBOUND" : "OUTBOUND";
  if (String(req.params.box) !== "inbox" && String(req.params.box) !== "outbox") { next(); return; }
  if ((String(req.params.box) !== "inbox" && String(req.params.box) !== "outbox") || !Number.isSafeInteger(projectId) || !(await ownedProject(req, projectId))) { res.status(403).json({ error: "authoritative_project_owner_required" }); return; }
  const [row] = await db.select().from(guardianEnvelopesTable).where(and(eq(guardianEnvelopesTable.projectId, projectId), eq(guardianEnvelopesTable.direction, direction), eq(guardianEnvelopesTable.messageId, String(req.params.messageId)))).limit(1);
  if (!row) { res.status(404).json({ error: "envelope_not_found" }); return; }
  const { signature: _signature, canonicalPreimage: _preimage, ...safe } = row; res.json(safe);
});
router.get("/guardian-fabric/v1/projects/:projectId/partners/keys", requireAuth, async (req: any, res): Promise<void> => {
  const projectId = Number(req.params.projectId);
  if (!Number.isSafeInteger(projectId) || !(await ownedProject(req, projectId))) { res.status(403).json({ error: "authoritative_project_owner_required" }); return; }
  const keys = await db.select({ partnerId: guardianPartnerKeysTable.partnerId, keyId: guardianPartnerKeysTable.keyId, fingerprint: guardianPartnerKeysTable.fingerprint, active: guardianPartnerKeysTable.active, revokedAt: guardianPartnerKeysTable.revokedAt, expiresAt: guardianPartnerKeysTable.expiresAt, createdAt: guardianPartnerKeysTable.createdAt }).from(guardianPartnerKeysTable).where(eq(guardianPartnerKeysTable.tenantId, `project:${projectId}`));
  res.json({ keys });
});
router.post("/guardian-fabric/v1/projects/:projectId/partners/:partnerId/keys/:keyId/revoke", requireAuth, async (req: any, res): Promise<void> => {
  const projectId = Number(req.params.projectId), partnerId = String(req.params.partnerId), keyId = String(req.params.keyId);
  if (!Number.isSafeInteger(projectId) || !(await ownedProject(req, projectId))) { res.status(403).json({ error: "authoritative_project_owner_required" }); return; }
  const now = new Date(), tenantId = `project:${projectId}`;
  await db.transaction(async tx => {
    await tx.update(guardianPartnerKeysTable).set({ active: false, revokedAt: now }).where(and(eq(guardianPartnerKeysTable.tenantId, tenantId), eq(guardianPartnerKeysTable.partnerId, partnerId), eq(guardianPartnerKeysTable.keyId, keyId)));
    await tx.update(guardianEnvelopesTable).set({ state: "REVOKED", revokedAt: now, updatedAt: now }).where(and(eq(guardianEnvelopesTable.tenantId, tenantId), eq(guardianEnvelopesTable.keyId, keyId), sql`${guardianEnvelopesTable.state} NOT IN ('ACKNOWLEDGED_RECEIVED','ACKNOWLEDGED_REVIEW','REJECTED','EXPIRED','REVOKED')`));
    await tx.update(guardianConnectionsTable).set({ state: "REVOKED", updatedAt: now }).where(and(eq(guardianConnectionsTable.tenantId, tenantId), eq(guardianConnectionsTable.partnerId, partnerId), eq(guardianConnectionsTable.keyId, keyId)));
  });
  res.json({ partnerId, keyId, state: "REVOKED" });
});
router.post("/guardian-fabric/v1/outbox/:messageId/replay", requireAuth, async (req: any, res): Promise<void> => {
  const [original] = await db.select().from(guardianEnvelopesTable).where(and(eq(guardianEnvelopesTable.messageId, String(req.params.messageId)), eq(guardianEnvelopesTable.direction, "OUTBOUND"))).limit(1);
  if (!original) { res.status(404).json({ error: "outbound_envelope_not_found" }); return; }
  if (!(await ownedProject(req, original.projectId))) { res.status(403).json({ error: "authoritative_project_owner_required" }); return; }
  const messageId = randomUUID(), now = new Date();
  const [replay] = await db.insert(guardianEnvelopesTable).values({
    tenantId: original.tenantId, projectId: original.projectId, pilotId: original.pilotId, direction: "OUTBOUND", sender: original.sender, recipient: original.recipient,
    keyId: "LOCAL_UNASSIGNED", messageId, sequence: `draft-${messageId}`, purpose: original.purpose, classification: original.classification,
    payloadSha256: original.payloadSha256, payloadByteCount: original.payloadByteCount, payloadReference: original.payloadReference, manifestDigest: original.manifestDigest,
    previousReceiptHash: original.previousReceiptHash, issuedAt: now, expiresAt: new Date(now.getTime() + 24 * 60 * 60_000), nonce: randomUUID(), signature: "", canonicalSha256: "", canonicalPreimage: "",
    state: "DRAFT", originalMessageId: original.messageId,
  }).returning();
  res.status(201).json({ messageId: replay.messageId, state: replay.state, replayOf: original.messageId, requiresFreshApproval: true });
});
export default router;