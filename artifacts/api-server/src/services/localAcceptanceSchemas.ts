/** Versioned source schemas. Exported JSON Schema never fetches remote refs. */
import { z } from "zod";
import { publicRejection } from "./localAccountAuthority.js";
const tuple = (gate: string, status: number | null, code: string | null, reasons: [string, ...string[]], certainty: string) =>
  z.tuple([z.literal(gate), z.literal(status), z.literal(code), z.enum(reasons), z.literal(certainty)]);
export const decisions = [
  tuple("composition", null, null, ["KEY_ABSENT", "KEY_TOO_SHORT", "MODE_UNSUPPORTED", "PRODUCTION_FORBIDDEN", "DEPLOYMENT_FORBIDDEN"], "NOT_ATTEMPTED"),
  tuple("ingress", 403, "request_origin_forbidden", ["ORIGIN_DENIED", "CROSS_SITE_DENIED"], "NO_PROTECTED_EFFECT"),
  tuple("route", 404, "route_unavailable", ["PATH_DENIED", "METHOD_DENIED", "ENCODED_ALIAS_DENIED", "TRAILING_SLASH_DENIED"], "NO_PROTECTED_EFFECT"),
  tuple("session", 401, "local_session_unusable", ["BEARER_ABSENT", "SCHEME_UNSUPPORTED", "TOKEN_MALFORMED", "SIGNATURE_INVALID", "ALGORITHM_DENIED", "CLAIM_SHAPE_INVALID", "AUTHORITY_CLASS_DENIED", "SESSION_EXPIRED", "ISSUED_AT_INVALID", "LIFETIME_EXCEEDED"], "NO_PROTECTED_EFFECT"),
  tuple("account", 401, "local_session_unusable", ["ACCOUNT_MISSING", "ACCOUNT_INACTIVE", "SESSION_IDENTITY_STALE", "SESSION_ROLE_STALE"], "NO_PROTECTED_EFFECT"),
  tuple("account", 403, "local_account_not_authorized", ["ROLE_NOT_ADMIN", "ROLE_UNSUPPORTED"], "NO_PROTECTED_EFFECT"),
  tuple("account", 503, "local_authority_unavailable", ["ACCOUNT_READ_TIMEOUT", "ACCOUNT_READ_FAILED"], "NO_PROTECTED_EFFECT"),
  tuple("approval-authority", 503, "local_authority_unavailable", ["ACCOUNT_READ_TIMEOUT", "ACCOUNT_READ_FAILED"], "NO_PROTECTED_EFFECT"),
  tuple("request", 400, "request_invalid", ["JSON_MALFORMED", "DUPLICATE_PROPERTY", "UNKNOWN_PROPERTY", "TYPE_INVALID", "IDENTIFIER_INVALID"], "NO_PROTECTED_EFFECT"),
  tuple("request", 400, "client_authority_forbidden", ["AUTHORITY_HEADER_FORBIDDEN", "AUTHORITY_FIELD_FORBIDDEN"], "NO_PROTECTED_EFFECT"),
  tuple("request", 413, "request_too_large", ["BODY_LIMIT_EXCEEDED"], "NO_PROTECTED_EFFECT"),
  tuple("resource", 404, "resource_unavailable", ["RESOURCE_MISSING"], "NO_PROTECTED_EFFECT"),
  tuple("approval-authority", 409, "approval_not_usable", ["APPROVAL_MISSING", "LEGACY_UNSTAMPED", "STAMP_VERSION_UNSUPPORTED", "POLICY_VERSION_UNSUPPORTED", "JOB_BINDING_MISMATCH", "REFERENCE_BINDING_MISMATCH", "APPROVER_BINDING_MISMATCH", "APPROVAL_REVOKED", "APPROVAL_EXPIRED", "APPROVER_MISSING", "APPROVER_INACTIVE", "APPROVER_NOT_ADMIN"], "NO_PROTECTED_EFFECT"),
  tuple("admission", 409, "admission_not_usable", ["ADMISSION_MISSING", "ADMISSION_REVOKED", "ADMISSION_EXPIRED", "ADMISSION_BINDING_MISMATCH", "ADMISSION_CONSUMED", "ADMISSION_OUTCOME_UNCERTAIN"], "NO_NEW_EXECUTION_EFFECT"),
  tuple("history", 409, "evidence_not_verifiable", ["RECEIPT_INTEGRITY_FAILED", "APPROVAL_INTEGRITY_FAILED", "CHAIN_INVALID", "REQUIRED_STAMP_MISSING", "HISTORICAL_FORMAT_UNSUPPORTED", "HISTORICAL_BINDING_MISMATCH"], "NO_PROTECTED_EFFECT"),
  tuple("store", 503, "governance_store_unavailable", ["REQUIRED_READ_FAILED", "TRANSACTION_CONFIRMED_ABORTED"], "NO_PROTECTED_EFFECT"),
  tuple("publication", 503, "evidence_publication_unconfirmed", ["PUBLICATION_CONFIRMATION_LOST"], "PUBLICATION_UNKNOWN"),
  tuple("boundary", 500, "internal_boundary_failure", ["PRINCIPAL_OWNERSHIP_FAILED", "INVARIANT_VIOLATION"], "UNKNOWN"),
  tuple("qualification", null, null, ["ATOMIC_REVOCATION_UNQUALIFIED", "DURABLE_SESSION_REVOCATION_UNQUALIFIED", "REQUIRED_CONTRACT_MISSING"], "NOT_ATTEMPTED"),
] as const;
const count = z.number().int().nonnegative().nullable();
export const diagnosticShape = z.object({
  schema: z.literal("gp.pcm.local-account-diagnostic.v2"),
  eventId: z.string().regex(/^ev_[a-f0-9]{32}$/),
  recordedAt: z.iso.datetime({ offset: true }).max(35),
  requestId: z.string().regex(/^rq_[a-f0-9]{32}$/).nullable(),
  composition: z.literal("sandbox-browser-acceptance"),
  operation: z.enum(["compose", "route", "authenticate", "review", "approve", "authorize", "consume",
    "verify-history", "publish-evidence", "qualification"]),
  decision: z.union(decisions),
  effects: z.object({
    accountReads: count, handlerEntries: count, approvalWrites: count, admissionGrants: count,
    spentTransitions: count, dispatchCalls: count, codecCalls: count,
    publicationWrites: count, forbiddenIoAttempts: count,
  }).strict(),
}).strict();
export const publicJsonSchema = {
  ...z.toJSONSchema(publicRejection, { target: "draft-2020-12" }),
  $id: "urn:guardianposse:pcm:local-account-rejection:1.0.0",
};
export const diagnosticJsonSchema = {
  ...z.toJSONSchema(diagnosticShape, { target: "draft-2020-12" }),
  $id: "urn:guardianposse:pcm:local-account-diagnostic:2.0.0",
};
/** Extra shape-valid cross-field constraints; not a runtime diagnostic logger. */
export function consistentDiagnostic(value: unknown) {
  const parsed = diagnosticShape.safeParse(value);
  if (!parsed.success) return false;
  const d = parsed.data, gate = d.decision[0];
  if (gate === "composition" || gate === "qualification")
    return d.requestId === null && d.operation === (gate === "composition" ? "compose" : "qualification");
  if (d.requestId === null || ["compose", "qualification"].includes(d.operation)) return false;
  if (gate === "publication" && (d.operation !== "publish-evidence" || d.effects.publicationWrites !== null)) return false;
  if (gate === "history" && !["verify-history", "publish-evidence"].includes(d.operation)) return false;
  if (gate === "approval-authority" && !["approve", "authorize", "consume"].includes(d.operation)) return false;
  if (gate === "admission" && d.operation !== "consume") return false;
  return true;
}
export function consistentRejection(body: unknown, diagnostic: unknown, status: number) {
  const p = publicRejection.safeParse(body), d = diagnosticShape.safeParse(diagnostic);
  return p.success && d.success && consistentDiagnostic(diagnostic) &&
    d.data.decision[1] === status && d.data.decision[2] === p.data.error.code &&
    d.data.requestId === p.data.error.requestId;
}
export function consistentTransport(status: number, headers: Record<string, string>) {
  const normalized = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return /^application\/json(?:\s*;|$)/i.test(normalized["content-type"] ?? "") &&
    (normalized["cache-control"] ?? "").split(",").some(s => s.trim().toLowerCase() === "no-store") &&
    (status !== 401 || normalized["www-authenticate"] === "Bearer");
}
/** Independent probe comparison is still required: these records cannot attest themselves. */
export function denialEffects(value: unknown): "PASS" | "FAIL" | "BLOCKED" {
  const parsed = diagnosticShape.safeParse(value);
  if (!parsed.success || !consistentDiagnostic(value)) return "FAIL";
  const d = parsed.data, gate = d.decision[0];
  if (["publication", "boundary", "qualification"].includes(gate)) return "BLOCKED";
  const keys: (keyof typeof d.effects)[] = ["approvalWrites", "admissionGrants", "spentTransitions",
    "dispatchCalls", "codecCalls", "publicationWrites", "forbiddenIoAttempts"];
  if (["ingress", "route", "session", "composition"].includes(gate)) keys.push("accountReads");
  if (["ingress", "route", "session", "account", "request", "composition"].includes(gate)) keys.push("handlerEntries");
  if (keys.some(k => d.effects[k] !== null && d.effects[k] !== 0)) return "FAIL";
  return keys.some(k => d.effects[k] === null) ? "BLOCKED" : "PASS";
}
