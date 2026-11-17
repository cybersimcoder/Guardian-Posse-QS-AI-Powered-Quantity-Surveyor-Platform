/**
 * Common, redacted governance envelope for agent actions.
 *
 * This is deliberately an envelope on the canonical qs_audit_logs hash chain,
 * not a second audit store. Specialized stores (LSOA detail rows, VeriGate
 * receipts, relay nonces, etc.) remain the source of their own detail.
 */

import { createHash } from "node:crypto";
import { pool } from "@workspace/db";
import {
  appendChainedAudit, appendChainedAuditInTransaction, loadAndVerifyChain,
  type AuditTransaction, type ChainedAuditInput,
} from "./audit-chain.js";
import { verifyAuditRecord, type AuditIntegrity } from "./audit-integrity.js";

export const GOVERNANCE_STREAM = "agent-actions";
export const GOVERNANCE_SCHEMA = "governance-action/v1";

export const GOVERNANCE_OUTCOMES = [
  "requested",
  "allowed",
  "denied",
  "executed",
  "failed",
  "timed_out",
  "interrupted",
] as const;
export type GovernanceOutcome = (typeof GOVERNANCE_OUTCOMES)[number];

export const GOVERNANCE_DECISIONS = ["pending", "allowed", "denied"] as const;
export type GovernanceDecision = (typeof GOVERNANCE_DECISIONS)[number];

export const GOVERNANCE_PHASES = ["request", "authorization", "execution", "evidence"] as const;
export type GovernancePhase = (typeof GOVERNANCE_PHASES)[number];

export interface GovernanceActionEnvelope {
  schema: typeof GOVERNANCE_SCHEMA;
  actionId: string;
  requestId: string;
  replayOf: string | null;
  replayReferences: string[];
  agent: string;
  actor: string;
  actionType: string;
  target: string;
  phase: GovernancePhase;
  decision: GovernanceDecision;
  outcome: GovernanceOutcome;
  requestedAt: string;
  decidedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  evidenceHashes: string[];
  receiptIds: string[];
  approvalBoundary: {
    required: boolean;
    satisfied: boolean;
    approver: string | null;
  };
  payloadHashes: Record<string, string>;
  context?: Record<string, unknown>;
}

export interface GovernanceActionInput {
  actionId: string;
  requestId?: string;
  replayOf?: string | null;
  replayReferences?: string[];
  agent: string;
  actor: string;
  actionType: string;
  target: string;
  phase: GovernancePhase;
  decision: GovernanceDecision;
  outcome: GovernanceOutcome;
  requestedAt?: string;
  decidedAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  evidenceHashes?: string[];
  receiptIds?: string[];
  approvalRequired?: boolean;
  approvalSatisfied?: boolean;
  approver?: string | null;
  payloadHashes?: Record<string, string>;
  context?: Record<string, unknown>;
}

export interface GovernanceActionRecord {
  rowId: number;
  recordedAt: string;
  envelope: GovernanceActionEnvelope;
  integrity: {
    keyed: boolean;
    valid: boolean | null;
    alg: string | null;
    mac: string | null;
    prevMac: string | null;
  };
}

const SENSITIVE_KEY = /(secret|token|password|passwd|api[_-]?key|authorization|cookie|private[_-]?key|credential|command|prompt|instruction|payload|body|content)/i;
const SENSITIVE_VALUE = /^(?:Bearer\s+[A-Za-z0-9._~+/-]+=*|(?:sk|pk|ghp|github_pat)_[A-Za-z0-9_-]{16,})$/i;
const VALID_DIGEST = /^(?:[a-f0-9]{64}|[a-f0-9]{96}|[a-f0-9]{128})$/i;
let idempotencyIndexReady: Promise<void> | null = null;

function governanceTestSigningKey(): string | undefined {
  if (process.env.EPHEMERAL_DATABASE_TESTS !== "1") return undefined;
  return process.env.GOVERNANCE_TEST_SIGNING_KEY || undefined;
}

async function ensureGovernanceIdempotencyIndex(): Promise<void> {
  if (!idempotencyIndexReady) {
    const ready = pool.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS qs_audit_logs_governance_request_uidx
         ON qs_audit_logs ((metadata -> 'governance' ->> 'requestId'))
       WHERE metadata -> 'chain' ->> 'stream' = 'agent-actions'
         AND metadata -> 'governance' ->> 'requestId' IS NOT NULL`,
    ).then<void>(() => undefined).catch((error) => {
      if (idempotencyIndexReady === ready) idempotencyIndexReady = null;
      throw error;
    });
    idempotencyIndexReady = ready;
  }
  return idempotencyIndexReady!;
}

/** Hash raw input at the boundary; the raw value must never enter the ledger. */
export function hashGovernanceValue(value: unknown): string {
  const serialized = typeof value === "string" ? value : JSON.stringify(value ?? null);
  return createHash("sha256").update(serialized).digest("hex");
}

/**
 * Redact arbitrary structured input before it is used in an audit envelope.
 * This is exported as a small policy seam so callers and tests can prove that
 * secret-shaped fields never cross into the ledger.
 */
export function redactGovernancePayload(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactGovernancePayload);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, child]) => {
        if (/(?:hash|digest)(?:es)?$/i.test(key)) return [key, child];
        return [key, SENSITIVE_KEY.test(key) ? "[REDACTED]" : redactGovernancePayload(child)];
      }),
    );
  }
  if (typeof value === "string" && SENSITIVE_VALUE.test(value.trim())) return "[REDACTED]";
  return value;
}

function bounded(value: string, max = 180): string {
  return value.trim().slice(0, max);
}

export function buildGovernanceEnvelope(input: GovernanceActionInput): GovernanceActionEnvelope {
  const requestedAt = input.requestedAt ?? new Date().toISOString();
  const approvalRequired = input.approvalRequired === true;
  return {
    schema: GOVERNANCE_SCHEMA,
    actionId: bounded(input.actionId, 120),
    requestId: bounded(input.requestId ?? input.actionId, 160),
    replayOf: input.replayOf ? bounded(input.replayOf, 120) : null,
    replayReferences: (input.replayReferences ?? []).map((id) => bounded(id, 120)).slice(0, 20),
    agent: bounded(input.agent),
    actor: bounded(input.actor),
    actionType: bounded(input.actionType),
    target: bounded(input.target),
    phase: input.phase,
    decision: input.decision,
    outcome: input.outcome,
    requestedAt,
    decidedAt: input.decidedAt ?? null,
    startedAt: input.startedAt ?? null,
    completedAt: input.completedAt ?? null,
    evidenceHashes: (input.evidenceHashes ?? []).filter((hash) => VALID_DIGEST.test(hash)).slice(0, 32),
    receiptIds: (input.receiptIds ?? []).map((id) => bounded(id, 160)).slice(0, 32),
    approvalBoundary: {
      required: approvalRequired,
      satisfied: approvalRequired ? input.approvalSatisfied === true : true,
      approver: input.approver ? bounded(input.approver, 160) : null,
    },
    payloadHashes: Object.fromEntries(
      Object.entries(input.payloadHashes ?? {})
        .filter(([key, value]) => key && VALID_DIGEST.test(value))
        .slice(0, 32)
        .map(([key, value]) => [bounded(key, 80), bounded(value, 160)]),
    ),
    context: redactGovernancePayload(input.context ?? {}) as Record<string, unknown>,
  };
}

function envelopeFromMetadata(metadata: unknown): GovernanceActionEnvelope | null {
  const governance = (metadata as Record<string, unknown> | null)?.governance;
  if (!governance || typeof governance !== "object") return null;
  const envelope = governance as GovernanceActionEnvelope;
  return envelope.schema === GOVERNANCE_SCHEMA ? envelope : null;
}

function recordFromRow(row: {
  id: number;
  created_at: string;
  metadata: unknown;
}): GovernanceActionRecord | null {
  const envelope = envelopeFromMetadata(row.metadata);
  if (!envelope) return null;
  const metadata = row.metadata as Record<string, unknown>;
  const integrity = (metadata.integrity as Record<string, unknown> | undefined) ?? {};
  return {
    rowId: row.id,
    recordedAt: row.created_at,
    envelope,
    integrity: {
      keyed: integrity.keyed === true,
      valid: null,
      alg: typeof integrity.alg === "string" ? integrity.alg : null,
      mac: typeof integrity.mac === "string" ? integrity.mac : null,
      prevMac: typeof integrity.prevMac === "string" ? integrity.prevMac : null,
    },
  };
}

async function queryGovernanceRows(whereSql: string, params: unknown[], limit = 250): Promise<GovernanceActionRecord[]> {
  const result = await pool.query<{
    id: number;
    created_at: string;
    metadata: unknown;
  }>(
    `SELECT id, created_at, metadata
       FROM qs_audit_logs
      WHERE metadata -> 'chain' ->> 'stream' = $1
        AND metadata -> 'governance' IS NOT NULL
        ${whereSql}
      ORDER BY id DESC
      LIMIT $${params.length + 2}`,
    [GOVERNANCE_STREAM, ...params, Math.min(Math.max(limit, 1), 500)],
  );
  return result.rows.map(recordFromRow).filter((row): row is GovernanceActionRecord => row !== null);
}

export async function findGovernanceActionByRequestId(requestId: string): Promise<GovernanceActionRecord | null> {
  await ensureGovernanceIdempotencyIndex();
  const [record] = await queryGovernanceRows(
    `AND metadata -> 'governance' ->> 'requestId' = $2`,
    [requestId],
    1,
  );
  return record ?? null;
}

/** Authenticate the exact row returned, not only its membership in an earlier
 * stream check. Read-only: does not mint authority or repair an invalid record.
 */
export async function findAuthenticatedGovernanceActionByRequestId(requestId: string): Promise<GovernanceActionRecord | null> {
  const result = await pool.query<{
    id: number; created_at: string; event_type: string; user_email: string | null;
    ip_address: string | null; method: string | null; path: string | null;
    status_code: number | null; metadata: Record<string, unknown>;
  }>(`SELECT id,created_at,event_type,user_email,ip_address,method,path,status_code,metadata
       FROM qs_audit_logs
      WHERE metadata -> 'chain' ->> 'stream' = $1
        AND metadata -> 'governance' ->> 'requestId' = $2
      ORDER BY id DESC LIMIT 2`, [GOVERNANCE_STREAM, requestId]);
  if (result.rows.length !== 1) return null;
  const row = result.rows[0], parsed = recordFromRow(row);
  if (!parsed?.integrity.keyed) return null;
  const checked = await verifyAuditRecord({
    eventType: row.event_type, userEmail: row.user_email, ipAddress: row.ip_address,
    method: row.method, path: row.path, statusCode: row.status_code, metadata: row.metadata,
  }, row.metadata.integrity as AuditIntegrity, governanceTestSigningKey());
  if (checked.valid !== true) return null;
  parsed.integrity.valid = true;
  return parsed;
}

export async function findGovernanceActionEvent(
  actionId: string,
  phase: GovernancePhase,
): Promise<GovernanceActionRecord | null> {
  const [record] = await queryGovernanceRows(
    `AND metadata -> 'governance' ->> 'actionId' = $2
     AND metadata -> 'governance' ->> 'phase' = $3`,
    [actionId, phase],
    1,
  );
  return record ?? null;
}

export async function findPendingGovernanceAction(actionId: string): Promise<GovernanceActionRecord | null> {
  const [record] = await queryGovernanceRows(
    `AND metadata -> 'governance' ->> 'actionId' = $2
     AND metadata -> 'governance' ->> 'outcome' = 'requested'`,
    [actionId],
    1,
  );
  return record ?? null;
}

export async function validateGovernanceApproval(
  actionId: string,
  approvalReference: string,
  expectedPayloadHashes?: Record<string, string>,
): Promise<GovernanceActionRecord | null> {
  const approval = await findGovernanceActionByRequestId(approvalReference);
  if (!approval) return null;
  const envelope = approval.envelope;
  if (
    envelope.actionId !== actionId
    || envelope.phase !== "authorization"
    || envelope.decision !== "allowed"
    || envelope.outcome !== "allowed"
    || !envelope.approvalBoundary.required
    || !envelope.approvalBoundary.satisfied
    || !envelope.approvalBoundary.approver
  ) return null;
  if (expectedPayloadHashes) {
    const mismatch = Object.entries(expectedPayloadHashes).some(
      ([key, hash]) => envelope.payloadHashes[key] !== hash,
    );
    if (mismatch) return null;
  }
  return approval;
}

export async function getGovernanceActionByRowId(rowId: number): Promise<GovernanceActionRecord | null> {
  const [record] = await queryGovernanceRows(`AND id = $2`, [rowId], 1);
  return record ?? null;
}

function governanceAuditInput(envelope: GovernanceActionEnvelope): ChainedAuditInput {
  return {
    stream: GOVERNANCE_STREAM,
    eventType: `agent_action.${envelope.phase}`,
    userEmail: envelope.actor,
    method: "AGENT",
    path: envelope.target,
    statusCode: envelope.outcome === "denied"
      ? 403
      : envelope.outcome === "requested"
        ? 202
        : envelope.outcome === "failed" || envelope.outcome === "timed_out" || envelope.outcome === "interrupted"
          ? 500
          : 200,
    metadata: { governance: redactGovernancePayload(envelope) as Record<string, unknown> },
    signingKey: governanceTestSigningKey(),
  };
}

export async function appendGovernanceActionInTransaction(tx: AuditTransaction, input: GovernanceActionInput) {
  const envelope = buildGovernanceEnvelope(input);
  const rowId = (await appendChainedAuditInTransaction(tx, governanceAuditInput(envelope))).id;
  if (rowId === null) throw Error("AUDIT_APPEND_UNCONFIRMED");
  return { rowId, envelope };
}

export async function appendGovernanceAction(input: GovernanceActionInput): Promise<{
  rowId: number | null;
  envelope: GovernanceActionEnvelope;
  replayed: boolean;
}> {
  const envelope = buildGovernanceEnvelope(input);
  const prior = await findGovernanceActionByRequestId(envelope.requestId);
  if (prior) {
    return { rowId: prior.rowId, envelope: prior.envelope, replayed: true };
  }
  const rowId = await appendChainedAudit(governanceAuditInput(envelope));
  if (rowId === null) {
    const raceWinner = await findGovernanceActionByRequestId(envelope.requestId);
    if (raceWinner) {
      return { rowId: raceWinner.rowId, envelope: raceWinner.envelope, replayed: true };
    }
  }
  return { rowId, envelope, replayed: false };
}

export interface GovernanceActionFilters {
  agent?: string;
  action?: string;
  outcome?: GovernanceOutcome;
  from?: string;
  to?: string;
  receipt?: string;
  limit?: number;
}

export async function listGovernanceActions(filters: GovernanceActionFilters = {}): Promise<GovernanceActionRecord[]> {
  const clauses: string[] = [];
  const params: unknown[] = [];
  const add = (clause: string, value: unknown) => {
    params.push(value);
    clauses.push(clause.replace("?", `$${params.length + 1}`));
  };
  if (filters.agent) add(`AND metadata -> 'governance' ->> 'agent' ILIKE ?`, `%${filters.agent}%`);
  if (filters.action) add(`AND metadata -> 'governance' ->> 'actionType' ILIKE ?`, `%${filters.action}%`);
  if (filters.outcome) add(`AND metadata -> 'governance' ->> 'outcome' = ?`, filters.outcome);
  if (filters.from) add(`AND created_at >= ?::timestamptz`, filters.from);
  if (filters.to) add(`AND created_at <= ?::timestamptz`, filters.to);
  if (filters.receipt) {
    add(`AND (metadata -> 'governance')::text ILIKE ?`, `%${filters.receipt}%`);
  }
  return queryGovernanceRows(clauses.join("\n"), params, filters.limit);
}

export async function verifyGovernanceChain() {
  const verification = await loadAndVerifyChain(
    GOVERNANCE_STREAM,
    2000,
    200_000,
    { explicitKey: governanceTestSigningKey() },
  );
  return {
    ...verification,
    status: verification.valid ? "intact" : verification.truncated ? "incomplete" : "broken",
    operationalProof: "tamper-evident operational proof; not independent certification",
  };
}

export async function exportGovernanceActions(filters: GovernanceActionFilters = {}) {
  const actions = await listGovernanceActions({ ...filters, limit: 500 });
  const chain = await verifyGovernanceChain();
  return {
    exportFormat: "guardian-governance-actions-v1",
    exportedAt: new Date().toISOString(),
    filters,
    chain,
    actions,
    disclaimer: "This export is tamper-evident operational evidence, not independent compliance certification or legal advice.",
  };
}