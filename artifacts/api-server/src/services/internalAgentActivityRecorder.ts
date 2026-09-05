/**
 * Server-side producer for application activity.  This deliberately calls the
 * ledger append primitive directly: it is not an HTTP client and does not own a
 * second event writer.
 */
import { createHash } from "node:crypto";
import { pool } from "@workspace/db";
import { appendLedgerEvent, canonicalJson } from "./agentActivityLedger.js";

const digest = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
const content = (value?: string | null) => value == null ? {} : {
  sha256: digest(value), bytes: Buffer.byteLength(value, "utf8"),
};
const uuidFor = (value: string) => {
  const hex = digest(value);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};
let coverageReady: Promise<void> | undefined;
function ensureCoverage() {
  coverageReady ??= pool.query(`CREATE TABLE IF NOT EXISTS ai_ledger_coverage (
    id BIGSERIAL PRIMARY KEY,tenant_id TEXT NOT NULL,project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,
    source_id TEXT NOT NULL,route TEXT NOT NULL,invocation_count BIGINT NOT NULL DEFAULT 0,scoped_invocation_count BIGINT NOT NULL DEFAULT 0,
    event_count BIGINT NOT NULL DEFAULT 0,failed_event_count BIGINT NOT NULL DEFAULT 0,last_invocation_at TIMESTAMPTZ,last_event_at TIMESTAMPTZ,last_error_code TEXT,
    UNIQUE(tenant_id,project_id,source_id,route))`).then(() => undefined).catch(error => { coverageReady = undefined; throw error; });
  return coverageReady;
}

export type InternalActivityEvent = {
  occurredAt: string;
  actionType: "RUN_STARTED" | "PROMPT_SUBMITTED" | "POLICY_DECISION" | "TOOL_CALLED" | "OUTPUT_PRODUCED" | "ERROR" | "RUN_COMPLETED";
  status: "SUCCESS" | "FAILURE" | "DENIED" | "UNKNOWN";
  policyDecision?: string;
  errorCode?: string;
  latencyMs?: number;
  prompt?: string;
  input?: string;
  output?: string;
  result?: string;
};

export type InternalActivityRecord = {
  projectId: number;
  actor: string;
  route: string;
  toolRef: "tool:sc-command-propose" | "tool:sc-command-execute";
  /** Fresh UUID allocated at the HTTP boundary; retries supply this same ID. */
  operationId: string;
  runId: string;
  correlationId: string;
  startedAt: string;
  events: InternalActivityEvent[];
};

async function coverage(input: Pick<InternalActivityRecord, "projectId"|"route">, invocations: number, events: number, failedEvents = 0, failureCode?: string) {
  await ensureCoverage();
  const tenantId = `project:${input.projectId}`;
  await pool.query(`INSERT INTO ai_ledger_coverage
    (tenant_id,project_id,source_id,route,invocation_count,scoped_invocation_count,event_count,failed_event_count,last_invocation_at,last_event_at,last_error_code)
    VALUES($1,$2,'internal',$3,$4,$4,$5,$6,now(),CASE WHEN $5>0 THEN now() ELSE NULL END,$7)
    ON CONFLICT(tenant_id,project_id,source_id,route) DO UPDATE SET
      invocation_count=ai_ledger_coverage.invocation_count+EXCLUDED.invocation_count,
      scoped_invocation_count=ai_ledger_coverage.scoped_invocation_count+EXCLUDED.scoped_invocation_count,
      event_count=ai_ledger_coverage.event_count+EXCLUDED.event_count,
      failed_event_count=ai_ledger_coverage.failed_event_count+EXCLUDED.failed_event_count,
      last_invocation_at=now(),last_event_at=CASE WHEN EXCLUDED.event_count>0 THEN now() ELSE ai_ledger_coverage.last_event_at END,
      last_error_code=CASE WHEN EXCLUDED.last_error_code IS NULL THEN ai_ledger_coverage.last_error_code ELSE EXCLUDED.last_error_code END`,
    [tenantId, input.projectId, input.route, invocations, events, failedEvents, failureCode ?? null]);
}

/** Call once, immediately after a scoped project authorization succeeds. */
export async function recordInternalActivityInvocation(input: Pick<InternalActivityRecord, "projectId"|"route">) {
  try { await coverage(input, 1, 0); } catch { /* instrumentation cannot alter product behavior */ }
}

/** Best-effort event append: a failure here must never alter product behavior. */
export async function recordInternalAgentActivity(input: InternalActivityRecord): Promise<{ runId: string; correlationId: string; fault?: string }> {
  const runId = input.runId;
  const correlationId = input.correlationId;
  let writes = 0;
  let failedEvents = 0;
  try {
    for (let index = 0; index < input.events.length; index++) {
      const item = input.events[index];
      const prompt = content(item.prompt), inputHash = content(item.input), output = content(item.output), result = content(item.result);
      const event = {
        eventId: uuidFor(`event:${input.operationId}:${item.actionType}:${index}`), runId, actionId: uuidFor(`action:${input.operationId}:${item.actionType}:${index}`), correlationId,
        occurredAt: item.occurredAt, tenantId: `project:${input.projectId}`, projectId: input.projectId,
        sourceId: "internal", vendor: "spiderclaw", product: "sc-command-agent", initiatingUserId: input.actor,
        actionType: item.actionType, policyDecision: item.policyDecision ?? null, toolRef: input.toolRef,
        promptSha256: prompt.sha256 ?? null, promptBytes: prompt.bytes ?? null,
        inputSha256: inputHash.sha256 ?? null, inputBytes: inputHash.bytes ?? null,
        outputSha256: output.sha256 ?? null, outputBytes: output.bytes ?? null,
        resultSha256: result.sha256 ?? null, resultBytes: result.bytes ?? null,
        status: item.status, latencyMs: item.latencyMs ?? null, errorCode: item.errorCode ?? null,
        observability: "INTERNAL_OBSERVED", coverageLimitations: ["PARTIAL_COVERAGE"],
      };
      const outcome = await appendLedgerEvent({ event, canonicalPreimage: canonicalJson(event) });
      if (!outcome.idempotent) writes++;
      if (item.status === "FAILURE" && !outcome.idempotent) failedEvents++;
    }
    await coverage(input, 0, writes, failedEvents);
    return { runId, correlationId };
  } catch (error) {
    const fault = String((error as { code?: string; message?: string }).code ?? "LEDGER_WRITE_FAILED").toUpperCase().replace(/[^A-Z0-9_:-]/g, "_").slice(0, 48);
    try { await coverage(input, 0, writes, failedEvents + 1, fault); } catch { /* no change to business response */ }
    return { runId, correlationId, fault };
  }
}

/** Records an unscoped call as an explicitly non-durable coverage limitation. */
export const unscopedCoverage = (route: string) => ({ route, status: "SCOPE_REQUIRED" as const, limitation: "SCOPE_REQUIRED" });