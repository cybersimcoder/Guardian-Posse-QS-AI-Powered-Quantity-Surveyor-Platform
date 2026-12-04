import { pool } from "@workspace/db";
import type { AgentActivityEntry, AgentActivityFeed } from "@workspace/api-zod";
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
  if (/(?:^|\/)(?:sc-jill|jill)(?:\/|$)/i.test(route)) return { agent: "Jill", label: "networking and security guidance" };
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
    summary: denied ? "The API refused this session's request. This record does not establish whether an earlier action ran."
      : failed ? `The API returned an error${code === null ? "" : ` (HTTP ${code})`}. Any underlying action outcome remains unconfirmed here.`
      : outcome === "response-recorded" ? `The API finished responding to this session${code === null ? "" : ` (HTTP ${code})`}. A response is not proof that a tool executed or a device changed.`
      : "The request did not have a confirmed completed response. It may have run; do not automatically retry it.",
    outcome, evidenceRef: `api-audit:${row.id}`, verification: "not-checked",
    durationMs: duration(row.latency_ms), governanceLinked: false,
  };
}

export function readableInference(row: Record<string, unknown>): AgentActivityEntry {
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
    summary: tool && denied ? "The command policy recorded a denial before command execution. This observation is not independent verification."
      : tool && failed ? "A read-only command attempt recorded an error or an unconfirmed completion. Its output is not shown here."
      : tool && succeeded ? "The executor recorded a read-only command finishing with exit code zero. This is not proof of a device change or compliance."
      : failed ? "The model attempt was recorded as failed. A missing reply does not prove that the provider did no work."
      : model && succeeded ? "A model response was retained as hash-only evidence. This is not a tool-execution or compliance determination."
      : deterministic && succeeded ? "A deterministic reference answer was recorded. No model inference is claimed for this entry."
      : "An observation was retained, but its origin or terminal outcome is not classified. No successful model call is inferred.",
    outcome: denied ? "denied" : failed ? "failed" : succeeded && (model || deterministic || tool) ? "output-recorded" : "unknown",
    evidenceRef: `inference-audit:${row.id}`, verification: "not-checked",
    durationMs: duration(row.duration_ms),
    governanceLinked: row.governance_row_id !== null && row.governance_row_id !== undefined,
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
        AND path ~ '^(/api-server)?(/api)?/(spiderclaw|lsoa|jacob-cmmc)(/|$)'
        AND (method IN ('POST','PUT','PATCH','DELETE') OR path ~ '/agent/firewall$')
      ORDER BY created_at DESC,id DESC LIMIT $6`,
    [input.apiActor.kind, input.apiActor.source, input.apiActor.subject, from, to, bound]),
    // Older installations have the original table without receipt/source columns.
    // Read optional fields without DDL or promoting their unclassified history.
    pool.query(`SELECT id,created_at,route,to_jsonb(a)->>'source_kind' AS source_kind,duration_ms,
        to_jsonb(a)->>'governance_row_id' AS governance_row_id,
        to_jsonb(a)->'receipt'->>'outcome' AS outcome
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
