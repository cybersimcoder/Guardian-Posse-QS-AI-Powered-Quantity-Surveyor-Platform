import {
  domainHash,
  emitGovernedTrainingEvent,
  type GovernedOutcome,
} from "./governedTrainingBridge.js";

/**
 * Hash-only outcome adapter for persisted CRM and recruiting actions.  Keep
 * this deliberately small: callers provide stable database identifiers and
 * bounded labels only, never customer or model content.
 */
export type PersistedOutcome = {
  tenantId: string;
  actorId: string;
  toolId: "guardian-crm" | "talent-scout";
  action: string;
  entityType: "opportunity" | "candidate" | "outreach";
  entityId: number;
  relatedId?: number | null;
  outcome: GovernedOutcome;
  contextBucket: string;
};

export const PERSISTED_OUTCOME_ACTIONS = [
  "opportunity.stage.won", "opportunity.stage.lost", "opportunity.stage.advanced",
  "candidate.shortlisted", "candidate.dismissed", "candidate.reject",
  "candidate.reply", "candidate.contacted", "candidate.interviewed",
  "candidate.hired", "candidate.rejected", "outreach.failed", "outreach.replied",
] as const;
export const PERSISTED_OUTCOME_BUCKETS = [
  "won", "lost", "advanced", "shortlisted", "dismissed", "reject", "reply",
  "contacted", "interviewed", "hired", "rejected", "send-failed", "replied",
] as const;

export function governedOutcomePayload(event: PersistedOutcome) {
  if (!Number.isSafeInteger(event.entityId) || event.entityId <= 0 ||
      (event.relatedId != null && (!Number.isSafeInteger(event.relatedId) || event.relatedId <= 0)) ||
      !PERSISTED_OUTCOME_ACTIONS.includes(event.action as typeof PERSISTED_OUTCOME_ACTIONS[number]) ||
      !PERSISTED_OUTCOME_BUCKETS.includes(event.contextBucket as typeof PERSISTED_OUTCOME_BUCKETS[number])) {
    throw new Error("Invalid governed persisted outcome");
  }
  const identity = `${event.toolId}|${event.entityType}|${event.entityId}`;
  const relation = event.relatedId == null ? "none" : String(event.relatedId);
  return {
    eventClass: "outcome.recorded" as const,
    tenantId: event.tenantId,
    actorId: event.actorId,
    // The primary write is the source of truth. This deterministic key makes
    // retries append at most one evidence event for that persisted outcome.
    idempotencyKey: domainHash("governed-outcome/idempotency/v1",
      `${identity}|${event.action}|${event.outcome}|${event.contextBucket}|${relation}`),
    toolId: event.toolId,
    toolVersion: "outcome-v1",
    runHash: domainHash("governed-outcome/run/v1", identity),
    inputHash: domainHash("governed-outcome/input/v1", `${event.action}|${event.contextBucket}`),
    outputHash: domainHash("governed-outcome/output/v1", event.outcome),
    contextHash: domainHash("governed-outcome/context/v1", event.contextBucket),
    correlationHash: event.relatedId == null ? null : domainHash("governed-outcome/relation/v1", `${event.entityType}|${relation}`),
    outcome: event.outcome,
    inputSizeBucket: "one" as const,
    outputSizeBucket: "one" as const,
  };
}

/** Best effort only: an evidence outage must never alter an already-persisted action. */
export async function emitPersistedOutcome(event: PersistedOutcome): Promise<void> {
  const payload = governedOutcomePayload(event);
  try {
    await emitGovernedTrainingEvent(payload);
  } catch (error) {
    // Hash-only structured audit record. Do not include the thrown message:
    // provider/database errors may contain sensitive connection detail.
    console.warn(JSON.stringify({
      type: "AUDIT",
      action: "governed_training.emission_failed",
      toolId: event.toolId,
      eventClass: payload.eventClass,
      runHash: payload.runHash,
      inputHash: payload.inputHash,
      outcome: event.outcome,
      failureHash: domainHash("governed-outcome/emission-failure/v1",
        error instanceof Error ? error.name : "unknown"),
    }));
  }
}