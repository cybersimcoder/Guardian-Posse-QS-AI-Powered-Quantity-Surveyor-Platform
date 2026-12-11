/**
 * Command center activity feed (read-only).
 *
 * Turns records that already exist — the signed-in account's audit events,
 * its AUR data-access receipts, and SpiderClaw platform receipts — into short
 * plain-English sentences. It never creates, infers or completes events:
 *   - every entry maps 1:1 to a stored row and links back to where it lives;
 *   - a source whose table is missing or unreadable is reported as
 *     "not_connected" / "unavailable" instead of being silently dropped;
 *   - "approval" is only "requested" when the stored event type says so;
 *     otherwise the feed says the record does not show an approval step.
 */
import { pool } from "@workspace/db";

export type ActivityActor = "You" | "Jacob" | "SpiderClaw" | "Agent" | "System";
export type ActivityResult = "succeeded" | "failed" | "rejected" | "recorded";
export type ActivityApproval = "requested" | "not-shown";
export type ActivitySourceId = "account-audit" | "account-receipts" | "spiderclaw-receipts" | "jacob-evidence";
export type ActivitySourceState = "connected" | "not_connected" | "unavailable";

export interface ActivityRecordLink { label: string; app: "qs" | "grid" | "evidence"; path: string }
export interface ActivityEntry {
  id: string;
  sourceId: ActivitySourceId;
  occurredAt: string;
  actor: ActivityActor;
  sentence: string;
  result: ActivityResult;
  approval: ActivityApproval;
  record: ActivityRecordLink;
}
export interface ActivitySourceStatus {
  id: ActivitySourceId;
  label: string;
  scope: string;
  state: ActivitySourceState;
  detail: string;
  count: number;
}
export interface ActivityFeed {
  generatedAt: string;
  entries: ActivityEntry[];
  sources: ActivitySourceStatus[];
  routineCount24h: number | null;
  limitation: string;
}

// ── Raw shapes read from storage ────────────────────────────────────────────
export interface AuditRow { id: number; eventType: string; createdAt: string; method: string | null; path: string | null; statusCode: number | null }
export interface ReceiptRow { id: number; serial: number; eventType: string; resourceId: string | null; issuedAt: string; outcome: string | null }
export interface SpiderClawRow { id: number; platformId: string; platformName: string | null; eventType: string; createdAt: string }
export interface JacobEvidenceRow { id: number; track: string; topicId: string; questionFingerprint: string; sourceIds: string[]; reviewStatus: string; createdAt: string }

/** Routine request/page-view rows are counted, not listed, so real actions stay readable. */
export const ROUTINE_EVENT_TYPES = ["api_request", "nav"] as const;

// ── Wording ──────────────────────────────────────────────────────────────────
const EVENT_PHRASES: Record<string, string> = {
  calc_result: "ran a calculation",
  "governance.proof.step": "recorded a governance proof step",
  ai_document_draft: "produced an AI document draft",
  "agent_action.request": "asked for approval to run an action",
  "agent_action.execution": "ran an action after its approval check",
  agent_exec: "ran an agent action",
  relay_callback_rejected: "rejected a relay callback that did not pass its checks",
  "cm.revision.released": "released a configuration revision",
  "cm.revision.drafted": "drafted a configuration revision",
  "cm.ci.created": "added a configuration item",
  "cm.baseline.created": "created a configuration baseline",
  "forge:forge_page_open": "opened a Forge page",
};

function humanize(eventType: string): string {
  return eventType.replace(/[._:]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

export function actorFor(eventType: string): ActivityActor {
  const t = eventType.toLowerCase();
  if (t.includes("spiderclaw") || t.includes("zeroclaw")) return "SpiderClaw";
  if (t.includes("jacob")) return "Jacob";
  if (t.startsWith("agent_") || t === "ai_document_draft") return "Agent";
  if (t.startsWith("relay_") || t.startsWith("governance.") || t.startsWith("system")) return "System";
  return "You";
}

export function resultFor(eventType: string, statusCode: number | null): ActivityResult {
  if (/(_|\.)(rejected|denied)$/.test(eventType)) return "rejected";
  if (statusCode == null) return "recorded";
  return statusCode >= 400 ? "failed" : "succeeded";
}

export function approvalFor(eventType: string): ActivityApproval {
  return /approval|\.request$/.test(eventType.toLowerCase()) ? "requested" : "not-shown";
}

const RESULT_SUFFIX: Record<ActivityResult, string> = {
  succeeded: "It succeeded.",
  failed: "It failed.",
  rejected: "It was rejected.",
  recorded: "It was recorded.",
};

export function describeAuditEvent(row: AuditRow): ActivityEntry {
  const actor = actorFor(row.eventType);
  const phrase = EVENT_PHRASES[row.eventType] ?? `recorded a “${humanize(row.eventType)}” event`;
  const subject = actor === "You" ? "You" : actor;
  const result = resultFor(row.eventType, row.statusCode);
  return {
    id: `audit:${row.id}`, sourceId: "account-audit", occurredAt: row.createdAt, actor,
    sentence: `${subject} ${phrase}. ${RESULT_SUFFIX[result]}`,
    result, approval: approvalFor(row.eventType),
    record: { label: `Audit event #${row.id}`, app: "qs", path: "/audit-evidence" },
  };
}

export function describeReceipt(row: ReceiptRow): ActivityEntry {
  const outcome = (row.outcome ?? "").toLowerCase();
  const result: ActivityResult = outcome === "success" ? "succeeded" : outcome === "failure" ? "failed" : "recorded";
  const what = row.eventType === "data_access" ? "Your data access was receipted" : `A “${humanize(row.eventType)}” receipt was issued for you`;
  const outcomeText = outcome ? `Outcome: ${outcome}.` : "No outcome was stored.";
  return {
    id: `aur:${row.id}`, sourceId: "account-receipts", occurredAt: row.issuedAt, actor: "System",
    sentence: `${what} (receipt #${row.serial}). ${outcomeText}`,
    result, approval: "not-shown",
    record: { label: `AUR receipt #${row.serial}`, app: "qs", path: "/audit-evidence" },
  };
}

export function describeSpiderClawReceipt(row: SpiderClawRow): ActivityEntry {
  const platform = row.platformName?.trim() || row.platformId;
  return {
    id: `spiderclaw:${row.id}`, sourceId: "spiderclaw-receipts", occurredAt: row.createdAt, actor: "SpiderClaw",
    sentence: `SpiderClaw recorded a “${humanize(row.eventType)}” receipt for ${platform}.`,
    result: "recorded", approval: "not-shown",
    record: { label: `SpiderClaw receipt on ${platform}`, app: "grid", path: "/spiderclaw-compliance" },
  };
}

export function describeJacobEvidenceAnswer(row: JacobEvidenceRow): ActivityEntry {
  const count = Array.isArray(row.sourceIds) ? row.sourceIds.length : 0;
  const sourcePhrase = count === 1 ? "1 source" : `${count} sources`;
  const reviewNote = row.reviewStatus === "needs_human_review" ? " A person still needs to review it." : "";
  return {
    id: `jacob-evidence:${row.id}`, sourceId: "jacob-evidence", occurredAt: row.createdAt, actor: "Jacob",
    sentence: `Jacob drafted an evidence answer citing ${sourcePhrase}.${reviewNote}`,
    result: "recorded", approval: "not-shown",
    record: { label: `Jacob evidence draft #${row.id}`, app: "evidence", path: "/jacob" },
  };
}

// ── Loaders (each fails independently) ───────────────────────────────────────
export interface ActivityLoaders {
  audit(email: string): Promise<{ rows: AuditRow[]; routineCount24h: number }>;
  receipts(email: string): Promise<ReceiptRow[]>;
  spiderclaw(): Promise<SpiderClawRow[]>;
  jacobEvidence(email: string): Promise<JacobEvidenceRow[]>;
}

const isMissingTable = (error: unknown) => (error as { code?: string } | null)?.code === "42P01";
const iso = (value: unknown) => new Date(value as string).toISOString();

export const pgActivityLoaders: ActivityLoaders = {
  async audit(email) {
    const [events, routine] = await Promise.all([
      pool.query(`SELECT id, event_type, created_at, method, status_code
        FROM qs_audit_logs WHERE lower(user_email)=$1 AND event_type <> ALL($2::text[])
        ORDER BY id DESC LIMIT 40`, [email, [...ROUTINE_EVENT_TYPES]]),
      pool.query(`SELECT count(*)::integer AS n FROM qs_audit_logs
        WHERE lower(user_email)=$1 AND event_type = ANY($2::text[]) AND created_at > now() - interval '24 hours'`, [email, [...ROUTINE_EVENT_TYPES]]),
    ]);
    return {
      rows: events.rows.map(r => ({ id: r.id, eventType: r.event_type, createdAt: iso(r.created_at), method: r.method, path: null, statusCode: r.status_code })),
      routineCount24h: routine.rows[0]?.n ?? 0,
    };
  },
  async receipts(email) {
    const result = await pool.query(`SELECT id, aur_serial, event_type, resource_id, issued_at, outcome
      FROM audit_trail_receipts WHERE lower(actor)=$1 ORDER BY id DESC LIMIT 20`, [email]);
    return result.rows.map(r => ({ id: r.id, serial: r.aur_serial, eventType: r.event_type, resourceId: r.resource_id, issuedAt: iso(r.issued_at), outcome: r.outcome }));
  },
  async spiderclaw() {
    const result = await pool.query(`SELECT r.id, r.platform_id, p.name, r.event_type, r.created_at
      FROM zc_receipts r LEFT JOIN zc_platforms p ON p.id = r.platform_id ORDER BY r.created_at DESC LIMIT 20`);
    return result.rows.map(r => ({ id: r.id, platformId: r.platform_id, platformName: r.name, eventType: r.event_type, createdAt: iso(r.created_at) }));
  },
  async jacobEvidence(email) {
    const result = await pool.query(`SELECT id, track, topic_id, question_fingerprint, source_ids, review_status, created_at
      FROM jacob_evidence_answers WHERE lower(owner_email)=$1 ORDER BY id DESC LIMIT 20`, [email]);
    return result.rows.map(r => ({
      id: r.id,
      track: r.track,
      topicId: r.topic_id,
      questionFingerprint: r.question_fingerprint,
      sourceIds: Array.isArray(r.source_ids) ? r.source_ids : [],
      reviewStatus: r.review_status,
      createdAt: iso(r.created_at),
    }));
  },
};

type Settled<T> = { ok: true; value: T } | { ok: false; missing: boolean };
async function settle<T>(work: () => Promise<T>): Promise<Settled<T>> {
  try { return { ok: true, value: await work() }; }
  catch (error) { return { ok: false, missing: isMissingTable(error) }; }
}
function status(id: ActivitySourceId, label: string, scope: string, s: Settled<unknown>, count: number, emptyDetail: string): ActivitySourceStatus {
  if (!s.ok) return { id, label, scope, count: 0,
    state: s.missing ? "not_connected" : "unavailable",
    detail: s.missing ? "Not connected: this source is not installed in this database." : "Unavailable right now: the source could not be read. Nothing from it is shown." };
  return { id, label, scope, count, state: "connected", detail: count ? `${count} recent record${count === 1 ? "" : "s"} shown.` : emptyDetail };
}

export async function buildActivityFeed(email: string, loaders: ActivityLoaders = pgActivityLoaders, now = new Date()): Promise<ActivityFeed> {
  const owner = email.trim().toLowerCase();
  const [audit, receipts, spiderclaw, jacobEvidence] = await Promise.all([
    settle(() => loaders.audit(owner)),
    settle(() => loaders.receipts(owner)),
    settle(() => loaders.spiderclaw()),
    settle(() => loaders.jacobEvidence(owner)),
  ]);
  const entries: ActivityEntry[] = [
    ...(audit.ok ? audit.value.rows.map(describeAuditEvent) : []),
    ...(receipts.ok ? receipts.value.map(describeReceipt) : []),
    ...(spiderclaw.ok ? spiderclaw.value.map(describeSpiderClawReceipt) : []),
    ...(jacobEvidence.ok ? jacobEvidence.value.map(describeJacobEvidenceAnswer) : []),
  ].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, 60);

  return {
    generatedAt: now.toISOString(),
    entries,
    routineCount24h: audit.ok ? audit.value.routineCount24h : null,
    sources: [
      status("account-audit", "Your audit events", "Your account only", audit, audit.ok ? audit.value.rows.length : 0, "Connected. No actions recorded yet."),
      status("account-receipts", "Your data-access receipts", "Your account only", receipts, receipts.ok ? receipts.value.length : 0, "Connected. No receipts issued yet."),
      status("spiderclaw-receipts", "SpiderClaw platform receipts", "Whole deployment", spiderclaw, spiderclaw.ok ? spiderclaw.value.length : 0, "Connected. No SpiderClaw platform has reported yet."),
      status("jacob-evidence", "Jacob evidence answers", "Your account only", jacobEvidence, jacobEvidence.ok ? jacobEvidence.value.length : 0, "Connected. No evidence answers drafted yet."),
    ],
    limitation: "Read-only. Each line is a stored record. Receipts listed here are not re-verified by this feed; open the linked record to verify it.",
  };
}
