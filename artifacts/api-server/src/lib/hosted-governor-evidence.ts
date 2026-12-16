import { and, desc, eq, sql } from "drizzle-orm";
import { auditLogsTable, guardianGovernorReceiptsTable } from "@workspace/db";
import { appendGovernorReceipt, canonical, governorReceiptPreimage, sha256, type GovernorReceiptInput } from "./guardian-governor.js";
import { buildGovernanceEnvelope } from "./governance-action.js";
import { signAuditRecord, verifyAuditRecord, GENESIS_PREV_MAC, AUDIT_INTEGRITY_ALGS } from "./audit-integrity.js";
import { assertVerifiedCodecBinding, type VerifiedCodecBinding } from "../hosted/codec-artifact-binding.js";

const stream = "agent-actions";
const schema = "gp.hosted-governor-evidence.v1";
export class HostedEvidenceUnavailable extends Error {
  constructor() { super("HOSTED_GOVERNOR_EVIDENCE_UNAVAILABLE"); }
}
const fail = () => { throw new HostedEvidenceUnavailable(); };
type CryptoBoundary = { sign: typeof signAuditRecord; verify: typeof verifyAuditRecord };
const productionCrypto: CryptoBoundary = { sign: signAuditRecord, verify: verifyAuditRecord };
function normalizedSql(value: string): string {
  return (value.match(/'(?:[^']|'')*'|::[A-Za-z]+|[A-Za-z_][A-Za-z_0-9]*|->>|->|[^\s]/g) ?? [])
    .filter(token => !["(", ")", "::text"].includes(token))
    .map(token => token.startsWith("'") ? token : token.toLowerCase()).join("");
}
/** Read-only catalog prerequisite. No CREATE INDEX, migrations or global pool. */
async function requireIndex(tx: any) {
  const result = await tx.execute(sql`
    SELECT pg_get_expr(indexprs, indrelid) AS expression,
           pg_get_expr(indpred, indrelid) AS predicate
      FROM pg_index
     WHERE indexrelid = to_regclass('qs_audit_logs_governance_request_uidx')
       AND indrelid = 'qs_audit_logs'::regclass
       AND indisunique AND indisvalid AND indisready AND indnkeyatts = 1`);
  const rows = result.rows ?? result;
  if (rows.length !== 1 ||
      normalizedSql(rows[0].expression ?? "") !== normalizedSql("metadata -> 'governance' ->> 'requestId'") ||
      normalizedSql(rows[0].predicate ?? "") !== normalizedSql(
        "(metadata -> 'chain' ->> 'stream' = 'agent-actions') AND (metadata -> 'governance' ->> 'requestId' IS NOT NULL)")) fail();
}
function auditRecord(row: any) {
  return {
    eventType: row.eventType, userEmail: row.userEmail ?? null, ipAddress: row.ipAddress ?? null,
    method: row.method ?? null, path: row.path ?? null, statusCode: row.statusCode ?? null,
    metadata: row.metadata,
  };
}
async function requireValid(record: any, integrity: any, crypto: CryptoBoundary) {
  const macShapes: Record<string, RegExp> = {
    "HMAC-SHA256": /^[0-9a-f]{64}$/, "HMAC-SHA384": /^1:[0-9a-f]{96}$/, "HMAC-SHA512": /^2:[0-9a-f]{128}$/,
  };
  if (!integrity || !macShapes[integrity.alg]?.test(integrity.mac ?? "") ||
      !/^(?:[0-9a-f]{64}|1:[0-9a-f]{96}|2:[0-9a-f]{128})$/.test(integrity.prevMac ?? "")) fail();
  const result = await crypto.verify(record, integrity);
  if (!integrity?.keyed || !integrity.mac || typeof integrity.prevMac !== "string" ||
      !(AUDIT_INTEGRITY_ALGS as readonly string[]).includes(integrity.alg) || !integrity.keyId ||
      !result.keyed || !result.valid ||
      (result.pqc?.present && (!result.pqc.valid || (result as { trust?: { pqc?: { trusted?: boolean } } }).trust?.pqc?.trusted === false)) ||
      (process.env.AUDIT_REQUIRE_PQC === "1" && (!result.pqc?.present || !result.pqc.valid))) fail();
}
function requestId(receipt: any) { return `guardian-hosted:v1:${receipt.projectId}:receipt:${receipt.id}`; }
type ArtifactIdentity = Pick<VerifiedCodecBinding, "manifestDigest" | "fingerprint">;
function primaryBinding(receipt: any, binding: ArtifactIdentity) {
  return {
    schema, artifactDigest: binding.manifestDigest, codecFingerprint: binding.fingerprint,
    projectId: receipt.projectId, receiptId: receipt.id, receiptHash: receipt.receiptHash,
    predecessorHash: receipt.predecessorHash, sequence: receipt.sequence,
    proposalId: receipt.proposalId ?? null, eventType: receipt.eventType, outcome: receipt.outcome,
    agentId: receipt.agentId ?? null, toolId: receipt.toolId ?? null, action: receipt.action ?? null,
    payloadHash: receipt.payloadHash ?? null, policyDigest: receipt.policyDigest ?? null,
    policyVersion: receipt.policyVersion ?? null, actor: receipt.actor,
    detailDigest: sha256(canonical(receipt.detail)),
  };
}
async function projectionRows(tx: any, id: string) {
  return tx.select().from(auditLogsTable)
    .where(sql`${auditLogsTable.metadata} -> 'chain' ->> 'stream' = ${stream}
      AND ${auditLogsTable.metadata} -> 'governance' ->> 'requestId' = ${id}`).limit(2);
}
async function verifyProjection(tx: any, receipt: any, binding: ArtifactIdentity, crypto: CryptoBoundary) {
  const rows = await projectionRows(tx, requestId(receipt));
  if (rows.length !== 1) fail();
  const row = rows[0], envelope = row.metadata?.governance;
  if (envelope?.requestId !== requestId(receipt) || envelope.schema !== "governance-action/v1" ||
      canonical(envelope.context?.hostedGovernor) !== canonical(primaryBinding(receipt, binding))) fail();
  await requireValid(auditRecord(row), row.metadata?.integrity, crypto);
  return row;
}
function requirePrimaryHash(receipt: any) {
  const preimage = governorReceiptPreimage({
    projectId: receipt.projectId, sequence: receipt.sequence, eventType: receipt.eventType, outcome: receipt.outcome,
    proposalId: receipt.proposalId, agentId: receipt.agentId, toolId: receipt.toolId,
    action: receipt.action, payloadHash: receipt.payloadHash, policyVersion: receipt.policyVersion,
    policyDigest: receipt.policyDigest, actor: receipt.actor, detail: receipt.detail,
    predecessorHash: receipt.predecessorHash,
  });
  if (sha256(preimage) !== receipt.receiptHash) fail();
}
/** Must be called inside the mutation's transaction, in project/proposal/stream
 * lock order. Throws on unsigned evidence; never invokes best-effort writers. */
export async function appendHostedGovernorReceipt(
  tx: any, input: GovernorReceiptInput, binding: VerifiedCodecBinding,
  crypto: CryptoBoundary = productionCrypto,
) {
  assertVerifiedCodecBinding(binding);
  if (!input.actor || input.actor.startsWith("unverified:")) fail();
  if ((process.env.AUDIT_KEY_AUTHORITY && process.env.AUDIT_KEY_AUTHORITY !== "local") ||
      process.env.EPHEMERAL_DATABASE_TESTS || process.env.GOVERNANCE_TEST_SIGNING_KEY) fail();
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${input.projectId})`);
  await requireIndex(tx);
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${stream}, 0))`);
  const [primaryHead] = await tx.select().from(guardianGovernorReceiptsTable)
    .where(eq(guardianGovernorReceiptsTable.projectId, input.projectId))
    .orderBy(desc(guardianGovernorReceiptsTable.sequence)).limit(1);
  if (primaryHead) {
    requirePrimaryHash(primaryHead);
    const historical = primaryHead.detail?.hostedArtifact;
    if (historical?.schema !== binding.schema || !/^[a-f0-9]{64}$/.test(historical.manifestDigest ?? "") ||
        !/^[a-f0-9]{64}$/.test(historical.fingerprint ?? "")) fail();
    // Authenticate historical linkage, never promote its artifact to the
    // active codec binding or authorize an old job under the new release.
    await verifyProjection(tx, primaryHead, historical, crypto);
  }
  const receipt = await appendGovernorReceipt(tx, {
    ...input, detail: { ...input.detail, hostedArtifact: {
      schema: binding.schema, manifestDigest: binding.manifestDigest, fingerprint: binding.fingerprint,
    } },
  });
  const prior = await projectionRows(tx, requestId(receipt));
  if (prior.length) {
    // A receipt id cannot be rebound. Only an identical, authenticated record
    // is reusable; no requestId-only success or replacement of the old actor.
    const verified = await verifyProjection(tx, receipt, binding, crypto);
    return { ...receipt, hostedProjectionRowId: verified.id };
  }
  const [head] = await tx.select().from(auditLogsTable)
    .where(sql`${auditLogsTable.metadata} -> 'chain' ->> 'stream' = ${stream}`)
    .orderBy(desc(auditLogsTable.id)).limit(1);
  if (head) await requireValid(auditRecord(head), head.metadata?.integrity, crypto);
  const prevMac = head?.metadata?.integrity?.mac ?? GENESIS_PREV_MAC;
  const isApproval = input.eventType === "approval.create";
  const admission = input.eventType === "execution.admission";
  const execution = input.eventType === "execution";
  const required = isApproval || input.detail?.approvalRequired === true;
  const approver = isApproval ? input.actor : input.detail?.approver;
  const satisfied = isApproval || (typeof approver === "string" && !!approver && !approver.startsWith("unverified:"));
  if (required && (admission || input.outcome === "executed") && !satisfied) fail();
  const outcome = ["requested", "allowed", "denied", "executed", "failed"].includes(input.outcome) ?
    input.outcome as "requested" | "allowed" | "denied" | "executed" | "failed" : "denied";
  const envelope = buildGovernanceEnvelope({
    actionId: input.proposalId ?? `receipt:${receipt.id}`, requestId: requestId(receipt),
    agent: input.agentId ?? "registry", actor: input.actor,
    actionType: input.action ?? input.eventType, target: `guardian://${input.projectId}/${input.toolId ?? "registry"}`,
    phase: isApproval || admission ? "authorization" : execution ? "execution" : "request",
    decision: outcome === "requested" ? "pending" : ["allowed", "executed"].includes(outcome) ? "allowed" : "denied",
    outcome, approvalRequired: required, approvalSatisfied: satisfied,
    approver: typeof approver === "string" ? approver : null,
    receiptIds: [String(receipt.id)], evidenceHashes: [receipt.receiptHash, binding.manifestDigest],
    payloadHashes: { ...(input.payloadHash ? { payload: input.payloadHash } : {}), artifact: binding.manifestDigest },
    context: { hostedGovernor: primaryBinding(receipt, binding) },
  });
  // Shared envelope bounds must never silently change a hosted identity.
  if (envelope.actor !== input.actor ||
      (typeof approver === "string" && envelope.approvalBoundary.approver !== approver)) fail();
  const record = {
    eventType: `agent_action.${envelope.phase}`, userEmail: input.actor, ipAddress: null,
    method: "AGENT", path: envelope.target, statusCode: outcome === "denied" ? 403 : outcome === "failed" ? 500 : 200,
    metadata: { governance: envelope, chain: { stream, schemaVersion: 1 } },
  };
  const integrity = await crypto.sign(record, undefined, { prevMac });
  await requireValid(record, integrity, crypto);
  const [row] = await tx.insert(auditLogsTable).values({
    ...record, latencyMs: 0, metadata: { ...record.metadata, integrity },
  }).returning();
  if (!row?.id) fail();
  // Read back through the same transaction: the durable row is not considered
  // verified merely because insert().returning() produced a truthy identifier.
  const stored = await verifyProjection(tx, receipt, binding, crypto);
  if (stored.id !== row.id) fail();
  return { ...receipt, hostedProjectionRowId: row.id };
}

/** Verify current artifact, exact primary receipt bytes and its keyed projection.
 * Legacy/incomplete receipts are blocked, not retroactively signed/adopted. */
export async function verifyHostedGovernorReceipt(
  tx: any, binding: VerifiedCodecBinding,
  expected: { projectId: number; proposalId: string; payloadHash: string; policyDigest: string;
    policyVersion: number; eventType: string; agentId: string; toolId: string; action: string;
    leaseId: string; leaseExpiresAt: string; approvalRequired: boolean; receiptId?: number },
  crypto: CryptoBoundary = productionCrypto,
) {
  assertVerifiedCodecBinding(binding);
  const conditions = [
    eq(guardianGovernorReceiptsTable.projectId, expected.projectId),
    eq(guardianGovernorReceiptsTable.proposalId, expected.proposalId),
    eq(guardianGovernorReceiptsTable.eventType, expected.eventType),
    eq(guardianGovernorReceiptsTable.outcome, expected.eventType === "approval.create" ? "allowed" : "requested"),
  ];
  if (expected.receiptId !== undefined) conditions.push(eq(guardianGovernorReceiptsTable.id, expected.receiptId));
  const rows = await tx.select().from(guardianGovernorReceiptsTable).where(and(...conditions))
    .orderBy(desc(guardianGovernorReceiptsTable.sequence)).limit(2);
  const receipt = rows[0];
  if (rows.length !== 1 || !receipt || receipt.projectId !== expected.projectId ||
      receipt.proposalId !== expected.proposalId || receipt.eventType !== expected.eventType ||
      receipt.outcome !== (expected.eventType === "approval.create" ? "allowed" : "requested") ||
      (expected.receiptId !== undefined && receipt.id !== expected.receiptId) ||
      receipt.agentId !== expected.agentId || receipt.toolId !== expected.toolId ||
      receipt.action !== expected.action || receipt.detail?.leaseId !== expected.leaseId ||
      (expected.eventType === "proposal.create" && receipt.detail?.approvalRequired !== expected.approvalRequired) ||
      (expected.eventType === "approval.create" && receipt.detail?.leaseExpiresAt !== expected.leaseExpiresAt) ||
      receipt.payloadHash !== expected.payloadHash ||
      receipt.policyDigest !== expected.policyDigest || receipt.policyVersion !== expected.policyVersion ||
      receipt.detail?.hostedArtifact?.manifestDigest !== binding.manifestDigest ||
      receipt.detail?.hostedArtifact?.fingerprint !== binding.fingerprint ||
      typeof receipt.actor !== "string" || !receipt.actor || receipt.actor.startsWith("unverified:")) fail();
  const expiry = new Date(receipt.detail?.leaseExpiresAt);
  if (!Number.isFinite(expiry.getTime()) || expiry.toISOString() !== receipt.detail?.leaseExpiresAt) fail();
  requirePrimaryHash(receipt);
  await verifyProjection(tx, receipt, binding, crypto);
  return receipt;
}
