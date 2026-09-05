import { createHash } from "node:crypto";
import { pool } from "@workspace/db";

export const SHA256_HEX = /^[a-f0-9]{64}$/;
export const GOVERNED_EVENT_CLASSES = [
  "usage.completed", "usage.failed", "correction.submitted", "correction.accepted",
  "correction.rejected", "approval.reviewed", "outcome.recorded", "outcome.verified",
  "training.certification.issued",
] as const;
export type GovernedEventClass = typeof GOVERNED_EVENT_CLASSES[number];
export const GOVERNED_OUTCOMES = ["success", "failure", "accepted", "rejected", "verified", "unverified"] as const;
export type GovernedOutcome = typeof GOVERNED_OUTCOMES[number];
export const NUMERIC_BUCKETS = ["zero", "one", "two-to-ten", "eleven-to-one-hundred", "over-one-hundred"] as const;
export type NumericBucket = typeof NUMERIC_BUCKETS[number];

export type GovernedTrainingEventInput = {
  eventClass: GovernedEventClass;
  tenantId: string;
  actorId: string;
  idempotencyKey: string;
  toolId: string;
  toolVersion: string;
  runHash: string;
  inputHash: string;
  outputHash?: string | null;
  contextHash?: string | null;
  correlationHash?: string | null;
  parentEventHash?: string | null;
  outcome?: GovernedOutcome | null;
  inputSizeBucket?: NumericBucket | null;
  outputSizeBucket?: NumericBucket | null;
};
export type GovernedTrainingEvent = Omit<GovernedTrainingEventInput, "tenantId" | "actorId"> & {
  eventHash: string; tenantHash: string; actorHash: string; previousEventHash: string | null;
};

type Queryable = { query: (sql: string, values?: unknown[]) => Promise<{ rows: any[] }> };
let ledgerReady: Promise<void> | undefined;

/** Runtime bootstrap mirrors the legacy bridge tables and keeps this ledger independent of migrations. */
export function ensureGovernedTrainingLedger(): Promise<void> {
  return ledgerReady ??= pool.query(`
    CREATE TABLE IF NOT EXISTS governed_training_event_ledger (
      event_hash TEXT PRIMARY KEY, event_class TEXT NOT NULL,
      tenant_hash TEXT NOT NULL, actor_hash TEXT NOT NULL, idempotency_key TEXT NOT NULL,
      previous_event_hash TEXT, payload_json JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(tenant_hash, actor_hash, idempotency_key)
    );
    CREATE OR REPLACE FUNCTION governed_training_event_ledger_append_only() RETURNS trigger AS $$
    BEGIN RAISE EXCEPTION 'governed_training_event_ledger is append-only'; END; $$ LANGUAGE plpgsql;
    DROP TRIGGER IF EXISTS governed_training_event_ledger_no_mutation ON governed_training_event_ledger;
    CREATE TRIGGER governed_training_event_ledger_no_mutation BEFORE UPDATE OR DELETE
      ON governed_training_event_ledger FOR EACH ROW EXECUTE FUNCTION governed_training_event_ledger_append_only();
  `).then(() => undefined);
}

export type UsageEvidence = {
  evidenceId: string;
  submittedBy: string;
  toolId: string;
  runHash: string;
  inputHash: string;
  outputHash: string | null;
  contextHash: string | null;
  occurredAt: string | null;
  evidenceHash: string;
};

export function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value as Record<string, unknown>).sort().map((key) =>
    `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(",")}}`;
}

export function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function domainHash(domain: string, value: string): string {
  return sha256(`${domain}\x00${value}`);
}

function validHash(value: string | null | undefined): boolean {
  return value == null || SHA256_HEX.test(value);
}

/** Shared bridge validation for server-side integrations and their regression tests. */
export function assertValidGovernedTrainingEvent(input: GovernedTrainingEventInput): void {
  if (!GOVERNED_EVENT_CLASSES.includes(input.eventClass) || !GOVERNED_OUTCOMES.includes(input.outcome ?? "success") ||
      ![input.inputSizeBucket, input.outputSizeBucket].every(v => v == null || NUMERIC_BUCKETS.includes(v)) ||
      ![input.runHash, input.inputHash, input.outputHash, input.contextHash, input.correlationHash, input.parentEventHash].every(validHash) ||
      !/^[A-Za-z0-9._:/-]{1,128}$/.test(input.toolId) || !/^[A-Za-z0-9._:/-]{1,64}$/.test(input.toolVersion) ||
      !SHA256_HEX.test(input.idempotencyKey) || !input.tenantId || !input.actorId) {
    throw new Error("Invalid governed training event");
  }
}

/** Server-side append-only emitter. It never accepts bodies, prompts, emails, IPs, or metadata. */
export async function emitGovernedTrainingEvent(input: GovernedTrainingEventInput, client?: Queryable): Promise<GovernedTrainingEvent> {
  assertValidGovernedTrainingEvent(input);
  await ensureGovernedTrainingLedger();
  if (!client) {
    const owned = await pool.connect();
    try {
      await owned.query("BEGIN");
      const event = await emitGovernedTrainingEvent(input, owned);
      await owned.query("COMMIT");
      return event;
    } catch (error) {
      await owned.query("ROLLBACK");
      throw error;
    } finally { owned.release(); }
  }
  const q = client;
  const tenantHash = domainHash("governed-training/tenant/v1", input.tenantId);
  const actorHash = domainHash("governed-training/actor/v1", input.actorId);
  const payload = {
    eventClass: input.eventClass, tenantHash, actorHash, idempotencyKey: input.idempotencyKey,
    toolId: input.toolId, toolVersion: input.toolVersion, runHash: input.runHash, inputHash: input.inputHash,
    outputHash: input.outputHash ?? null, contextHash: input.contextHash ?? null, correlationHash: input.correlationHash ?? null,
    parentEventHash: input.parentEventHash ?? null, outcome: input.outcome ?? null,
    inputSizeBucket: input.inputSizeBucket ?? null, outputSizeBucket: input.outputSizeBucket ?? null,
  };
  const prior = await q.query(`SELECT event_hash, payload_json, previous_event_hash FROM governed_training_event_ledger WHERE tenant_hash=$1 AND actor_hash=$2 AND idempotency_key=$3`, [tenantHash, actorHash, input.idempotencyKey]);
  if (prior.rows[0]) {
    const priorPayload = prior.rows[0].payload_json;
    if (canonical(priorPayload) !== canonical(payload)) throw new Error("Idempotency key was already used for a different event");
    return { ...(priorPayload as Omit<GovernedTrainingEvent, "eventHash" | "previousEventHash">), eventHash: prior.rows[0].event_hash, previousEventHash: prior.rows[0].previous_event_hash };
  }
  // Caller may supply a transaction client; advisory lock serializes the global hash chain.
  await q.query("SELECT pg_advisory_xact_lock($1)", [0x47544c45]);
  // A concurrent writer can have committed while this call waited for the
  // lock, so idempotency must be checked again while the lock is held.
  const lockedPrior = await q.query(`SELECT event_hash, payload_json, previous_event_hash FROM governed_training_event_ledger WHERE tenant_hash=$1 AND actor_hash=$2 AND idempotency_key=$3`, [tenantHash, actorHash, input.idempotencyKey]);
  if (lockedPrior.rows[0]) {
    if (canonical(lockedPrior.rows[0].payload_json) !== canonical(payload)) throw new Error("Idempotency key was already used for a different event");
    return { ...(lockedPrior.rows[0].payload_json as Omit<GovernedTrainingEvent, "eventHash" | "previousEventHash">), eventHash: lockedPrior.rows[0].event_hash, previousEventHash: lockedPrior.rows[0].previous_event_hash };
  }
  const latest = await q.query(`SELECT event_hash FROM governed_training_event_ledger ORDER BY created_at DESC, event_hash DESC LIMIT 1`);
  // The chain link is always the current ledger tip. parentEventHash is a
  // separate causal relation and never permits a caller to fork the ledger.
  const previousEventHash = latest.rows[0]?.event_hash ?? null;
  const eventHash = domainHash("governed-training/event/v1", canonical({ ...payload, previousEventHash }));
  await q.query(`INSERT INTO governed_training_event_ledger(event_hash,event_class,tenant_hash,actor_hash,idempotency_key,previous_event_hash,payload_json) VALUES($1,$2,$3,$4,$5,$6,$7)`,
    [eventHash, input.eventClass, tenantHash, actorHash, input.idempotencyKey, previousEventHash, JSON.stringify(payload)]);
  return { ...payload, eventHash, previousEventHash };
}

/** Hashes only: this deliberately has no fields for prompts, outputs, or tool payloads. */
export function evidenceHash(input: Omit<UsageEvidence, "evidenceId" | "evidenceHash">): string {
  return sha256(canonical({
    submittedBy: input.submittedBy,
    toolId: input.toolId,
    runHash: input.runHash,
    inputHash: input.inputHash,
    outputHash: input.outputHash,
    contextHash: input.contextHash,
    occurredAt: input.occurredAt,
  }));
}

export function candidateIdFor(evidenceHashValue: string): string {
  return `gtc_${evidenceHashValue.slice(0, 32)}`;
}

export function datasetManifest(candidateId: string, evidence: UsageEvidence, version = 1) {
  const manifest = {
    schema: "governed-training.dataset-manifest.v1",
    version,
    candidateId,
    status: "approved-for-training",
    custody: "hash-only",
    evidence: {
      evidenceHash: evidence.evidenceHash,
      runHash: evidence.runHash,
      inputHash: evidence.inputHash,
      outputHash: evidence.outputHash,
      contextHash: evidence.contextHash,
      toolId: evidence.toolId,
    },
    statement: "This manifest approves a candidate for a later training step. It does not train, modify, or certify any model.",
  };
  return { manifest, manifestSha256: sha256(canonical(manifest)) };
}

export function approvalReceipt(input: {
  receiptId: string;
  candidateId: string;
  manifestId: string;
  manifestSha256: string;
  approvedBy: string;
  approvedAt: string;
}) {
  const receipt = {
    schema: "governed-training.approval-receipt.v1",
    ...input,
    status: "approved-for-training",
    statement: "Approval is not training and has not altered a model. Training Configuration Receipt certification is a separate later step.",
  };
  return { receipt, receiptSha256: sha256(canonical(receipt)) };
}