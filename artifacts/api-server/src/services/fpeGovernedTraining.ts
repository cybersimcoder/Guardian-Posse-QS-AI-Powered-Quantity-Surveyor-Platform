import { canonical, domainHash, sha256, type GovernedTrainingEventInput, type NumericBucket } from "./governedTrainingBridge.js";
import { pool } from "@workspace/db";

type SimulationEvidence = {
  projectId: number;
  simulationId: number;
  runCount: number;
  distributionType: "pert_beta" | "triangular";
  activityCount: number;
  durationDays: number;
};

function bucket(value: number): NumericBucket {
  if (value === 0) return "zero";
  if (value === 1) return "one";
  if (value <= 10) return "two-to-ten";
  if (value <= 100) return "eleven-to-one-hundred";
  return "over-one-hundred";
}

function idempotencyKey(event: string, identity: unknown): string {
  return domainHash(
    "forward-plan-engine/idempotency/v1",
    canonical({ schema: "fpe.governed-idempotency.v1", event, identity }),
  );
}

let emissionFailureAuditReady: Promise<void> | undefined;

/** Append-only, content-free audit trail for a ledger append that could not be completed. */
export async function recordFpeEmissionFailure(event: GovernedTrainingEventInput): Promise<void> {
  emissionFailureAuditReady ??= pool.query(`
    CREATE TABLE IF NOT EXISTS fpe_governed_training_emission_failures (
      id BIGSERIAL PRIMARY KEY,
      occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      event_class TEXT NOT NULL,
      tool_id TEXT NOT NULL,
      idempotency_hash TEXT NOT NULL,
      failure_class TEXT NOT NULL
    );
  `).then(() => undefined);
  await emissionFailureAuditReady;
  await pool.query(
    `INSERT INTO fpe_governed_training_emission_failures(event_class, tool_id, idempotency_hash, failure_class)
     VALUES($1, $2, $3, $4)`,
    [event.eventClass, event.toolId, sha256(event.idempotencyKey), "emitter_error"],
  );
}

/** Builds the hash-only ledger event for a persisted simulation; no customer data enters this boundary. */
export function simulationCompletedEvent(
  evidence: SimulationEvidence,
  tenantId: string,
  actorId: string,
): GovernedTrainingEventInput {
  const input = {
    schema: "fpe.governed-simulation-input.v1",
    projectId: evidence.projectId,
    distributionType: evidence.distributionType,
    runCount: bucket(evidence.runCount),
    activityCount: bucket(evidence.activityCount),
  };
  const output = {
    schema: "fpe.governed-simulation-output.v1",
    durationDays: bucket(Math.round(evidence.durationDays)),
  };
  return {
    eventClass: "usage.completed",
    tenantId,
    actorId,
    idempotencyKey: idempotencyKey("simulation.completed", evidence.simulationId),
    toolId: "forward-plan-engine.simulation",
    toolVersion: "v1",
    runHash: sha256(canonical({ schema: "fpe.governed-run.v1", simulationId: evidence.simulationId })),
    inputHash: sha256(canonical(input)),
    outputHash: sha256(canonical(output)),
    contextHash: sha256(canonical({ schema: "fpe.governed-context.v1", projectId: evidence.projectId })),
    outcome: "success",
    inputSizeBucket: bucket(evidence.activityCount),
    outputSizeBucket: "one",
  };
}

/** Failure evidence deliberately records only the bounded internal failure class. */
export function simulationFailedEvent(
  projectId: number,
  tenantId: string,
  actorId: string,
  failureAttemptId: string,
): GovernedTrainingEventInput {
  return {
    eventClass: "usage.failed",
    tenantId,
    actorId,
    idempotencyKey: idempotencyKey("simulation.failed", failureAttemptId),
    toolId: "forward-plan-engine.simulation",
    toolVersion: "v1",
    runHash: sha256(canonical({ schema: "fpe.governed-run.v1", projectId, state: "failed" })),
    inputHash: sha256(canonical({ schema: "fpe.governed-simulation-input.v1", projectId })),
    outputHash: sha256(canonical({ schema: "fpe.governed-simulation-output.v1", failure: "internal" })),
    contextHash: sha256(canonical({ schema: "fpe.governed-context.v1", projectId })),
    outcome: "failure",
    inputSizeBucket: "one",
    outputSizeBucket: "one",
  };
}

export function activityEstimateChangedEvent(
  projectId: number,
  activityId: number,
  changedEstimateCount: number,
  tenantId: string,
  actorId: string,
  updatedAt: Date,
): GovernedTrainingEventInput {
  const change = {
    schema: "fpe.governed-estimate-change.v1",
    projectId,
    activityId,
    changedEstimateCount: bucket(changedEstimateCount),
  };
  return {
    eventClass: "correction.submitted",
    tenantId,
    actorId,
    idempotencyKey: idempotencyKey("activity.estimate.changed", { activityId, updatedAt: updatedAt.toISOString() }),
    toolId: "forward-plan-engine.activity-estimate",
    toolVersion: "v1",
    runHash: sha256(canonical({ schema: "fpe.governed-run.v1", activityId, updatedAt: updatedAt.toISOString() })),
    inputHash: sha256(canonical(change)),
    outputHash: sha256(canonical({ schema: "fpe.governed-estimate-output.v1", persisted: true })),
    contextHash: sha256(canonical({ schema: "fpe.governed-context.v1", projectId })),
    outcome: "success",
    inputSizeBucket: bucket(changedEstimateCount),
    outputSizeBucket: "one",
  };
}

/** Records that an authenticated user persisted an actual-cost outcome; it makes no verification claim. */
export function activityOutcomeRecordedEvent(
  projectId: number,
  activityId: number,
  hasBudgetedCost: boolean,
  tenantId: string,
  actorId: string,
  updatedAt: Date,
): GovernedTrainingEventInput {
  const availability = {
    schema: "fpe.governed-actual-cost-outcome.v1",
    projectId,
    activityId,
    actualCostPresent: true,
    budgetedCostPresent: hasBudgetedCost,
  };
  return {
    eventClass: "outcome.recorded",
    tenantId,
    actorId,
    idempotencyKey: idempotencyKey("activity.outcome.recorded", { activityId, updatedAt: updatedAt.toISOString() }),
    toolId: "forward-plan-engine.activity-outcome",
    toolVersion: "v1",
    runHash: sha256(canonical({ schema: "fpe.governed-run.v1", activityId, updatedAt: updatedAt.toISOString() })),
    inputHash: sha256(canonical(availability)),
    outputHash: sha256(canonical({ schema: "fpe.governed-actual-cost-output.v1", persisted: true })),
    contextHash: sha256(canonical({ schema: "fpe.governed-context.v1", projectId })),
    outcome: "success",
    inputSizeBucket: "one",
    outputSizeBucket: "one",
  };
}