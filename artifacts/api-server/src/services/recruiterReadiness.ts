import { createHmac } from "node:crypto";
import { db, auditLogsTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import productionScouts from "../lib/recruiterDemoArchivePlan.json";
import previewScouts from "../lib/recruiterPreviewArchivePlan.json";
import partnerJobs from "../lib/recruiterPartnerJobClosurePlan.json";
import { isPublishedRecruiterRuntime, isPreviewRecruiterRuntime } from "../lib/recruiterDemoCleanup.js";
import { candidateMailboxCredentials } from "./candidateMailbox.js";
import { verifyCandidateMailboxAccess } from "./candidateMailboxVerification.js";

type Scope = "preview" | "published" | "native";
type CheckStatus = "passed" | "blocked" | "pending" | "not_applicable";
type AuthStatus = "not_configured" | "not_verified" | "verified" | "failed" | "stale";
const OBSERVATION_EVENT = "TALENT_MAIL_AUTH_OBSERVATION";
const AUTH_FRESHNESS_MS = 24 * 60 * 60 * 1000;
const lastCheckByActor = new Map<string, number>();
let checkInflight = false;

export function readinessScope(env: NodeJS.ProcessEnv = process.env): Scope {
  return isPublishedRecruiterRuntime(env) ? "published" : isPreviewRecruiterRuntime(env) ? "preview" : "native";
}

/** Internal only. A keyed binding invalidates observations after credential/key rotation. */
export function readinessCredentialBinding(env: NodeJS.ProcessEnv = process.env): string | null {
  const credentials = candidateMailboxCredentials(env);
  if (!credentials || !env.SESSION_SECRET) return null;
  return createHmac("sha256", env.SESSION_SECRET)
    .update(JSON.stringify(["talent-mail-access-v1", credentials.email, credentials.password])).digest("hex");
}

type AuthObservation = {
  version?: number; scope?: string; binding?: string; verified?: boolean; checkedAt?: string;
};
export function mailboxAuthenticationStatus(
  configured: boolean, binding: string | null, observation: AuthObservation | null, now = Date.now(),
): { authenticationStatus: AuthStatus; lastCheckedAt: string | null } {
  if (!configured) return { authenticationStatus: "not_configured", lastCheckedAt: null };
  if (!binding || observation?.version !== 1 || observation.binding !== binding) {
    return { authenticationStatus: "not_verified", lastCheckedAt: null };
  }
  const time = Date.parse(observation.checkedAt ?? "");
  if (!Number.isFinite(time) || time > now || typeof observation.verified !== "boolean") {
    return { authenticationStatus: "not_verified", lastCheckedAt: null };
  }
  return {
    authenticationStatus: now - time > AUTH_FRESHNESS_MS ? "stale" : observation.verified ? "verified" : "failed",
    lastCheckedAt: new Date(time).toISOString(),
  };
}

export function summarizeRetirement(ids: number[], rows: { id: number; status: string }[], terminal: string) {
  const found = new Map(rows.map(row => [row.id, row.status]));
  return {
    approved: ids.length,
    retired: ids.filter(id => found.get(id) === terminal).length,
    missing: ids.filter(id => !found.has(id)).length,
    remaining: ids.filter(id => found.has(id) && found.get(id) !== terminal).length,
  };
}

export async function getRecruiterReadiness() {
  const scope = readinessScope();
  const observedAt = new Date().toISOString();
  const scoutPlan = scope === "published" ? productionScouts : scope === "preview" ? previewScouts : [];
  const jobPlan = scope === "published" ? partnerJobs.production : scope === "preview" ? partnerJobs.development : [];
  const [scoutRows, jobRows, operatorRows, authRows] = await Promise.all([
    db.execute<{ id: number; status: string }>(sql`SELECT id,status FROM recruiter_sequences
      WHERE id IN (SELECT value::integer FROM jsonb_array_elements_text(${JSON.stringify(scoutPlan.map(row => row.id))}::jsonb))`),
    db.execute<{ id: number; status: string }>(sql`SELECT id,status FROM recruiting_jobs
      WHERE id IN (SELECT value::integer FROM jsonb_array_elements_text(${JSON.stringify(jobPlan.map(row => row.id))}::jsonb))`),
    db.execute<{ total: number }>(sql`SELECT count(*)::integer AS total FROM recruiter_sequences WHERE status='active' AND created_by NOT LIKE 'boot-seed%'`),
    db.execute<{ metadata: AuthObservation }>(sql`SELECT metadata FROM qs_audit_logs
      WHERE event_type=${OBSERVATION_EVENT} AND metadata->>'scope'=${scope}
      ORDER BY created_at DESC,id DESC LIMIT 1`),
  ]);
  const scouts = summarizeRetirement(scoutPlan.map(row => row.id), scoutRows.rows, "archived");
  const jobs = summarizeRetirement(jobPlan.map(row => row.id), jobRows.rows, "closed");
  const configured = candidateMailboxCredentials() !== null;
  const mailbox = { configured, ...mailboxAuthenticationStatus(
    configured, readinessCredentialBinding(), authRows.rows[0]?.metadata ?? null,
  ) };
  const cleanup = {
    approvedScouts: scouts.approved, archivedScouts: scouts.retired, missingScouts: scouts.missing,
    remainingScouts: scouts.remaining, approvedJobs: jobs.approved, closedJobs: jobs.retired,
    missingJobs: jobs.missing, remainingJobs: jobs.remaining,
    activeOperatorScouts: operatorRows.rows[0]?.total ?? 0,
  };
  const checks: Array<{
    id: string; title: string; status: CheckStatus; detail: string; nextStep: string;
    evidenceSource: string; checkedAt: string | null;
  }> = [
    {
      id: "runtime", title: "Published runtime", status: scope === "published" ? "passed" : "pending",
      detail: scope === "published" ? "Observed in the published application runtime." : `This is ${scope}, not a live acceptance check.`,
      nextStep: scope === "published" ? "Review the other tracked checks." : "Publish the updated build, then open this view on the live site.",
      evidenceSource: "Current server runtime scope", checkedAt: observedAt,
    },
    {
      id: "mailbox-configuration", title: "Dedicated recruiting mailbox",
      status: configured ? "passed" : "blocked",
      detail: configured ? "Dedicated credentials match the approved sender/receiver. Presence is not authentication." : "Dedicated credentials are missing or do not match the approved mailbox. Shared Gmail is not a fallback.",
      nextStep: configured ? "Verify mailbox access without sending email." : "Provide the dedicated TALENT_SCOUT_GMAIL_* secrets through the secure flow.",
      evidenceSource: "Server-side configuration checks; no credential values disclosed", checkedAt: observedAt,
    },
    {
      id: "mailbox-authentication", title: "SMTP and read-only IMAP access",
      status: mailbox.authenticationStatus === "verified" ? "passed" : ["failed", "not_configured"].includes(mailbox.authenticationStatus) ? "blocked" : "pending",
      detail: mailbox.authenticationStatus === "verified"
        ? "A credential-bound access check passed within the last 24 hours. No message was sent or downloaded."
        : `Access verification is ${mailbox.authenticationStatus.replaceAll("_", " ")}. Configuration alone cannot pass this check.`,
      nextStep: "Use Verify mailbox access after credentials are available. Authentication is not delivery acceptance.",
      evidenceSource: "Persisted operational observation; not a signed governance receipt", checkedAt: mailbox.lastCheckedAt,
    },
    {
      id: "approved-cleanup", title: "Reviewed demo and partner retirement",
      status: scope === "native" ? "not_applicable" : scouts.missing + jobs.missing > 0 ? "blocked" : scouts.remaining + jobs.remaining > 0 ? "pending" : "passed",
      detail: scope === "native" ? "Native installations are outside the approved cloud cleanup scope."
        : `${scouts.retired}/${scouts.approved} reviewed scouts archived; ${jobs.retired}/${jobs.approved} reviewed jobs closed. ${scouts.missing + jobs.missing} reviewed records missing.`,
      nextStep: scope === "native" ? "No reviewed cloud cleanup is authorized for this installation."
        : scouts.remaining + jobs.remaining + scouts.missing + jobs.missing > 0
        ? "Publish the updated build if needed. Preserve revision-mismatched or missing records for review; never force cleanup from this tracker."
        : "Retirement is observed in this scope; this does not prove all historical custody checks.",
      evidenceSource: "Fresh database readback against the exact reviewed snapshots", checkedAt: observedAt,
    },
  ];
  const summaryState = checks.some(check => check.status === "blocked") ? "blocked"
    : checks.some(check => check.status === "pending") ? "pending" : "observations_current";
  return {
    scope, observedAt, summaryState, checks, cleanup, mailbox,
    limitations: [
      "Only the tracked checks are covered. This view is not a complete production-readiness or compliance certificate.",
      "SMTP/IMAP access does not establish delivered outreach, end-to-end candidate reply tracking, or AI model acceptance.",
      "Preview observations never establish published acceptance. Operator/history preservation needs its separate custody checks.",
    ],
  };
}

export class ReadinessCheckError extends Error {
  constructor(public statusCode: number, message: string) { super(message); }
}

export async function checkRecruiterMailboxAccess(actor: string) {
  if (!candidateMailboxCredentials()) {
    throw new ReadinessCheckError(503, "Dedicated recruiting mailbox credentials are missing or identity-mismatched. No mailbox was contacted.");
  }
  const binding = readinessCredentialBinding();
  if (!binding) throw new ReadinessCheckError(503, "Observation binding is unavailable. No mailbox was contacted.");
  if (checkInflight) throw new ReadinessCheckError(409, "A mailbox access check is already running.");
  const now = Date.now();
  if (now - (lastCheckByActor.get(actor) ?? 0) < 15_000) {
    throw new ReadinessCheckError(429, "Wait 15 seconds before checking mailbox access again.");
  }
  lastCheckByActor.set(actor, now);
  checkInflight = true;
  try {
    let verified = false;
    try { await verifyCandidateMailboxAccess(); verified = true; } catch { /* Mask provider errors and secrets. */ }
    if (readinessCredentialBinding() !== binding) {
      throw new ReadinessCheckError(503, "Credentials changed during the check. The result was not accepted.");
    }
    await db.insert(auditLogsTable).values({
      eventType: OBSERVATION_EVENT, userEmail: actor,
      metadata: { version: 1, scope: readinessScope(), binding, verified, checkedAt: new Date().toISOString() },
    });
    if (!verified) throw new ReadinessCheckError(503, "Mailbox access failed. The masked failure was recorded; no email was sent.");
    return getRecruiterReadiness();
  } finally {
    checkInflight = false;
  }
}
