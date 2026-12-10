import { pool } from "@workspace/db";
import type { AgentActivityEntry, AgentActivityFeed } from "@workspace/api-zod";
import { RequestGovernedCloudConsultationResponse } from "@workspace/api-zod";
import type { ApiAuditActor } from "./apiOperationEvidence.js";

const allowedHours = new Set([1, 24, 168, 720]);
const timestamp = (value: unknown): string | null => {
  if (!(typeof value === "string" || value instanceof Date)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
};
const duration = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
const object = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

/** Templates, not free-text AI: never echo prompts, command text, network addresses or errors. */
export function agentActionLabel(route: string): { agent: AgentActivityEntry["agent"]; label: string } {
  if (route.includes("/local/network-inventory") || route === "sc-jill/networking/inventory")
    return { agent: "Jill", label: "Local Hub network inventory" };
  if (/(?:^|\/)(?:sc-jill|jill)(?:\/|$)/i.test(route)) return { agent: "Jill", label: "networking and security guidance" };
  if (/^sc-jacob\/cloud\//.test(route)) return { agent: "Jacob",
    label: route.includes("calculator") ? "cloud calculator interpretation" : route.endsWith("/cmmc") ? "cloud CMMC evidence guidance" : "cloud assistance" };
  if (/lsoa|jacob-cmmc/i.test(route)) return { agent: "Jacob", label: /chat/.test(route) ? "desktop conversation" : /action/.test(route) ? "desktop action" : "desktop or evidence workflow" };
  if (/cmmc|coach/i.test(route)) return { agent: "Jacob", label: "CMMC evidence assistance" };
  if (/firewall/i.test(route)) return { agent: "SpiderClaw", label: "firewall review" };
  if (/command.*propose/.test(route)) return { agent: "SpiderClaw", label: "command proposal" };
  if (/command.*execute/.test(route)) return { agent: "SpiderClaw", label: "command execution request" };
  if (/briefing/.test(route)) return { agent: "SpiderClaw", label: "daily briefing" };
  if (/embedding/.test(route)) return { agent: "SpiderClaw", label: "document indexing" };
  if (/rag/.test(route)) return { agent: "SpiderClaw", label: "document question or retrieval" };
  if (/relay.*chat/.test(route)) return { agent: "SpiderClaw", label: "assistant conversation" };
  return { agent: "SpiderClaw", label: "agent workflow" };
}

export function readableRequest(row: Record<string, unknown>): AgentActivityEntry {
  const audit = object(object(row.metadata).audit);
  const route = String(row.path ?? "");
  const { agent, label } = agentActionLabel(route);
  const code = typeof row.status_code === "number" ? row.status_code : null;
  const completed = audit.completion === "completed";
  const denied = completed && (code === 401 || code === 403);
  const failed = completed && code !== null && code >= 400;
  const outcome = denied ? "denied" : failed ? "failed" : completed && code !== null && code < 400 ? "response-recorded" : "unknown";
  return {
    id: `request:${row.id}`, source: "api-request", agent,
    occurredAt: timestamp(audit.startedAt), recordedAt: timestamp(row.created_at),
    title: `${agent}: ${label}`,
    summary: denied ? "Access policy denied this request."
      : failed ? `The API returned an error${code === null ? "" : ` (HTTP ${code})`}. Review the linked request before retrying.`
      : outcome === "response-recorded" ? `The API completed its response${code === null ? "" : ` (HTTP ${code})`}.`
      : "The connection ended before a final response was recorded. Review the linked request before retrying.",
    outcome, evidenceRef: `api-audit:${row.id}`, verification: "not-checked",
    durationMs: duration(row.latency_ms), governanceLinked: false,
  };
}

export function readableInference(row: Record<string, unknown>): AgentActivityEntry {
  const execution = RequestGovernedCloudConsultationResponse.shape.trace.strict().safeParse(row.execution);
  const { agent, label } = agentActionLabel(String(row.route ?? ""));
  const failed = row.outcome === "failed";
  const model = row.source_kind === "model";
  const deterministic = row.source_kind === "deterministic";
  const tool = row.source_kind === "tool";
  const succeeded = row.outcome === "succeeded";
  const denied = row.outcome === "denied";
  return {
    id: `inference:${row.id}`, source: "inference", agent,
    occurredAt: timestamp(row.created_at), recordedAt: timestamp(row.created_at),
    title: `${agent}: ${label}`,
    summary: tool && denied ? "Command policy denied the execution request."
      : tool && failed ? "The read-only command recorded an error or an interrupted completion. Review its linked result."
      : tool && succeeded ? "The local tool returned its recorded result."
      : failed ? "The model attempt recorded a failure. Review its linked result before retrying."
      : model && succeeded ? "The model response was recorded with prompt and response fingerprints."
      : deterministic && succeeded ? "Reference guidance was generated and recorded."
      : "An activity observation was retained. Review its origin and outcome in the linked record.",
    outcome: denied ? "denied" : failed ? "failed" : succeeded && (model || deterministic || tool) ? "output-recorded" : "unknown",
    evidenceRef: `inference-audit:${row.id}`, verification: "not-checked",
    durationMs: duration(row.duration_ms),
    governanceLinked: row.governance_row_id !== null && row.governance_row_id !== undefined,
    ...(execution.success ? { execution: execution.data } : {}),
  };
}

export async function readAgentActivity(input: {
  actor: string; apiActor: ApiAuditActor; hours: number; limit: number; now?: Date;
}): Promise<AgentActivityFeed> {
  if (!input.actor || !input.apiActor.subject || !allowedHours.has(input.hours) ||
      !Number.isSafeInteger(input.limit) || input.limit < 1 || input.limit > 200)
    throw new Error("INVALID_ACTIVITY_SCOPE");
  const now = input.now ?? new Date(), from = new Date(now.getTime() - input.hours * 3_600_000).toISOString();
  const to = now.toISOString(), bound = input.limit + 1;
  // Each read is independent: a missing inference table must not hide retained API observations.
  const [requests, inferences] = await Promise.allSettled([
    pool.query(`SELECT id,created_at,path,status_code,latency_ms,metadata
      FROM qs_audit_logs
      WHERE event_type='api_request'
        AND metadata->'audit'->'actor'->>'kind'=$1
        AND metadata->'audit'->'actor'->>'source'=$2
        AND metadata->'audit'->'actor'->>'subject'=$3
        AND created_at >= $4::timestamptz AND created_at <= $5::timestamptz
        AND path ~ '^(/api-server)?(/api)?/(spiderclaw|lsoa|jacob-cmmc|local/network-inventory)(/|$)'
        AND (method IN ('POST','PUT','PATCH','DELETE') OR path ~ '/(agent/firewall|local/network-inventory)$')
      ORDER BY created_at DESC,id DESC LIMIT $6`,
    [input.apiActor.kind, input.apiActor.source, input.apiActor.subject, from, to, bound]),
    // Older installations have the original table without receipt/source columns.
    // Read optional fields without DDL or promoting their unclassified history.
    pool.query(`SELECT id,created_at,route,to_jsonb(a)->>'source_kind' AS source_kind,duration_ms,
        to_jsonb(a)->>'governance_row_id' AS governance_row_id,
         to_jsonb(a)->'receipt'->>'outcome' AS outcome,
         to_jsonb(a)->'receipt'->'execution' AS execution
      FROM sc_inference_audit a
      WHERE user_label=$1 AND created_at >= $2::timestamptz AND created_at <= $3::timestamptz
        AND (route ~ '^(sc-|cmmc-coach/|jill/|lsoa/)' OR route='sc-rag')
      ORDER BY created_at DESC,id DESC LIMIT $4`, [input.actor, from, to, bound]),
  ]);
  const requestRows = requests.status === "fulfilled" ? requests.value.rows : [];
  const inferenceRows = inferences.status === "fulfilled" ? inferences.value.rows : [];
  const entries = [...requestRows.map(readableRequest), ...inferenceRows.map(readableInference)]
    .sort((a, b) => (b.recordedAt ?? "").localeCompare(a.recordedAt ?? "") || b.id.localeCompare(a.id));
  return {
    checkedAt: to, from, scope: "Your verified session on this API host",
    entries: entries.slice(0, input.limit),
    hasMore: entries.length > input.limit || requestRows.length === bound || inferenceRows.length === bound,
    sources: [
      { id: "api-request", label: "Agent requests and action endpoints",
        state: requests.status === "fulfilled" ? "available" : "unavailable",
        detail: requests.status === "fulfilled" ? "Reading retained request lifecycle records, restricted to this account type and subject."
          : "Request history could not be read. Do not interpret this as no activity." },
      { id: "inference", label: "Model, reference-answer and tool-result records",
        state: inferences.status === "fulfilled" ? "available" : "unavailable",
        detail: inferences.status === "fulfilled" ? "Reading retained, attributed execution records; raw prompts and outputs are not returned."
          : "Inference history could not be read. Storage may not yet be initialized or may be unavailable." },
    ],
    limitations: [
      "This is a bounded read of retained records, not proof that every AI action was captured. Empty history means no matching retained records.",
      "API responses, model outputs and tool effects are different observations. Related entries are not separate execution counts.",
      "Agent names identify workflow families, not independently verified agent identities or proof of human initiation.",
      "Only this server and this authenticated account type are included. Native desktop-only work, remote Hubs and Pi activity require their own connected evidence.",
      "Older or unattributed system records are not adopted into your account. Hidden provider reasoning and unreported downstream actions are not observable.",
      "Evidence references and governance links are not signature, chain, receiver-admission or compliance verification.",
    ],
  };
}
