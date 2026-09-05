import { pool } from "@workspace/db";
import {
  canonical,
  domainHash,
  emitGovernedTrainingEvent,
  sha256,
  type GovernedEventClass,
  type GovernedOutcome,
  type NumericBucket,
} from "./governedTrainingBridge.js";

type LegalEventAction = "verification" | "replay" | "audit-pack-export";
type EmissionFailureKind = "ledger_unavailable" | "event_rejected";

let failuresReady: Promise<void> | undefined;

function bucket(value: number): NumericBucket {
  if (value <= 0) return "zero";
  if (value === 1) return "one";
  if (value <= 10) return "two-to-ten";
  if (value <= 100) return "eleven-to-one-hundred";
  return "over-one-hundred";
}

/** Digest-shaped before it reaches the bridge; never use route text as a key. */
export function legalGovernedIdempotencyKey(input: {
  action: LegalEventAction;
  runId: string;
  eventClass: GovernedEventClass;
  outcome: GovernedOutcome;
  failureKind?: EmissionFailureKind;
}): string {
  return domainHash("verified-legal-ai/governed-idempotency/v1", canonical(input));
}

export function legalRunHashes(input: {
  runId: string;
  inputHash: string;
  outputHash: string;
  source: "ai" | "curated";
  verdict: "verified" | "caveated" | "abstained";
  citationCount: number;
}) {
  return {
    runHash: domainHash("verified-legal-ai/run/v1", input.runId),
    inputHash: input.inputHash,
    outputHash: input.outputHash,
    // This contains only bounded, server-derived classifications. In
    // particular it never includes the question, response, citations, or user data.
    contextHash: sha256(canonical({
      schema: "verified-legal-ai/governed-context/v1",
      source: input.source,
      verdict: input.verdict,
      citationCountBucket: bucket(input.citationCount),
    })),
    citationCountBucket: bucket(input.citationCount),
  };
}

function failureKind(error: unknown): EmissionFailureKind {
  return String(error).includes("Invalid governed training event") ? "event_rejected" : "ledger_unavailable";
}

function ensureFailureLedger(): Promise<void> {
  return failuresReady ??= pool.query(`
    CREATE TABLE IF NOT EXISTS legal_verify_governed_emission_failures (
      failure_hash TEXT PRIMARY KEY,
      action TEXT NOT NULL CHECK (action IN ('verification', 'replay', 'audit-pack-export')),
      failure_kind TEXT NOT NULL CHECK (failure_kind IN ('ledger_unavailable', 'event_rejected')),
      actor_hash TEXT NOT NULL, run_hash TEXT NOT NULL, input_hash TEXT NOT NULL,
      output_hash TEXT, context_hash TEXT, idempotency_key TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    ALTER TABLE legal_verify_governed_emission_failures
      ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
    CREATE OR REPLACE FUNCTION legal_verify_governed_emission_failures_append_only() RETURNS trigger AS $$
    BEGIN RAISE EXCEPTION 'legal_verify_governed_emission_failures is append-only'; END; $$ LANGUAGE plpgsql;
    DROP TRIGGER IF EXISTS legal_verify_governed_emission_failures_no_mutation
      ON legal_verify_governed_emission_failures;
    CREATE TRIGGER legal_verify_governed_emission_failures_no_mutation BEFORE UPDATE OR DELETE
      ON legal_verify_governed_emission_failures FOR EACH ROW
      EXECUTE FUNCTION legal_verify_governed_emission_failures_append_only();
  `).then(() => undefined);
}

async function recordFailure(input: {
  action: LegalEventAction; failureKind: EmissionFailureKind; actorId: string;
  runHash: string; inputHash: string; outputHash?: string | null; contextHash?: string | null;
}) {
  await ensureFailureLedger();
  const actorHash = domainHash("governed-training/actor/v1", input.actorId);
  const idempotencyKey = legalGovernedIdempotencyKey({
    action: input.action, runId: input.runHash, eventClass: "usage.failed",
    outcome: "failure", failureKind: input.failureKind,
  });
  const failureHash = domainHash("verified-legal-ai/governed-emission-failure/v1", canonical({
    action: input.action, failureKind: input.failureKind, actorHash, runHash: input.runHash,
    inputHash: input.inputHash, outputHash: input.outputHash ?? null, contextHash: input.contextHash ?? null, idempotencyKey,
  }));
  await pool.query(
    `INSERT INTO legal_verify_governed_emission_failures
      (failure_hash,action,failure_kind,actor_hash,run_hash,input_hash,output_hash,context_hash,idempotency_key)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (failure_hash) DO NOTHING`,
    [failureHash, input.action, input.failureKind, actorHash, input.runHash, input.inputHash, input.outputHash ?? null, input.contextHash ?? null, idempotencyKey],
  );
}

/**
 * A governed-event outage cannot roll back an already-completed legal action.
 * The attempted emission is separately append-audited using hash-only fields.
 */
export async function emitLegalRunEvent(input: {
  action: LegalEventAction;
  actorId: string;
  runId: string;
  inputHash: string;
  outputHash: string;
  source: "ai" | "curated";
  verdict: "verified" | "caveated" | "abstained";
  citationCount: number;
  eventClass: GovernedEventClass;
  outcome: GovernedOutcome;
  toolVersion: string;
  correlationHash?: string | null;
}) {
  const hashes = legalRunHashes(input);
  try {
    await emitGovernedTrainingEvent({
      eventClass: input.eventClass,
      tenantId: input.actorId,
      actorId: input.actorId,
      idempotencyKey: legalGovernedIdempotencyKey(input),
      toolId: "verified-legal-ai",
      toolVersion: input.toolVersion,
      runHash: hashes.runHash,
      inputHash: hashes.inputHash,
      outputHash: hashes.outputHash,
      contextHash: hashes.contextHash,
      correlationHash: input.correlationHash ?? null,
      outcome: input.outcome,
      inputSizeBucket: "one",
      outputSizeBucket: hashes.citationCountBucket,
    });
    return true;
  } catch (error) {
    // Do not leak an implementation error or an input value into this record.
    try {
      await recordFailure({ action: input.action, failureKind: failureKind(error), actorId: input.actorId, ...hashes });
    } catch {
      // The primary action remains successful even if both append-only stores are unavailable.
    }
    return false;
  }
}