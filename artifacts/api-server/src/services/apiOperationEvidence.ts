import { randomUUID } from "node:crypto";
import { db } from "@workspace/db";
import { ensureAuditEvidenceSchema } from "./auditEvidenceSchema.js";
import { recordAuditEventInTransaction } from "./auditTrailReceipt.js";
import { canonicalEvidenceJson, evidenceSha256 } from "./evidencePackageIntegrity.js";
import { appendChainedAuditInTransaction } from "../lib/audit-chain.js";
import { observeAuditDelivery } from "./auditCollectionHealth.js";
import { API_AUDIT_RETENTION_POLICY } from "./apiAuditRetention.js";
import type { ApiAuditActor } from "@workspace/db";
export type { ApiAuditActor } from "@workspace/db";
export interface ApiOperationEvidence {
  userEmail: string | null; ipAddress: string | null; userAgent: string | null;
  method: string; path: string; statusCode: number | null; latencyMs: number;
  actor?: ApiAuditActor | null;
}
export interface ApiOperationObservation extends ApiOperationEvidence {
  requestId: string; startedAt: Date; terminalAt: Date; completion: "completed" | "interrupted";
}
export async function recordApiOperationInTransaction(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0], input: ApiOperationObservation,
) {
  const { requestId, completion } = input;
  const originalPath = input.path.split("?")[0]!.split("#")[0]!;
  const path = originalPath.slice(0, 2048).replace(/[\x00-\x1f\x7f]/g, "");
  const verifiedAccount = !!input.userEmail && !input.userEmail.startsWith("unverified:");
  const actor: ApiAuditActor = input.actor ?? {
    kind: verifiedAccount ? "authenticated-account" : input.userEmail ? "unverified-claim" : "anonymous",
    subject: verifiedAccount ? input.userEmail!.toLowerCase() : null,
    source: verifiedAccount ? "verified-account" : "none", humanIdentityEstablished: false,
  };
  const outcome = completion === "interrupted" ? "partial" : input.statusCode! < 400 ? "success" : "failure";
  const details = {
    schema: "gp.api-audit.v3", requestId, actor, completion,
    startedAt: input.startedAt.toISOString(), terminalAt: input.terminalAt.toISOString(),
    completedAt: completion === "completed" ? input.terminalAt.toISOString() : null,
    eventClass: input.statusCode === 401 || input.statusCode === 403 ? "access-denied"
      : input.statusCode !== null && input.statusCode >= 500 ? "server-error" : input.method === "DELETE" ? "delete"
      : ["POST", "PUT", "PATCH"].includes(input.method) ? "write" : "read",
    method: input.method, resource: path, statusCode: input.statusCode, outcome,
    latencyMs: input.latencyMs, pathTruncated: originalPath.length > 2048,
    sourceAddress: input.ipAddress, sourceAddressBasis: "direct-socket-peer",
    clockBasis: "host-system-clock-not-attested", responseCompleted: completion === "completed",
    outcomeBasis: "http-response-status-not-business-effect-verification",
    retention: API_AUDIT_RETENTION_POLICY,
  };
  const metadata = { requestId, collection: completion === "completed" ? "api-response-completed" : "api-response-interrupted", bodyCollected: false,
    headersCollected: false, audit: details, receiptPreimage: details };
    const event = await appendChainedAuditInTransaction(tx, {
      stream: verifiedAccount ? `api-account:${evidenceSha256(input.userEmail!.trim().toLowerCase())}` : "api-unattributed",
      eventType: "api_request", userEmail: input.userEmail, ipAddress: input.ipAddress,
      method: input.method, path, statusCode: input.statusCode, latencyMs: input.latencyMs,
      userAgent: null, metadata,
    });
    // Anonymous requests remain operational logs; never adopt an unproven actor into an account receipt.
    let receiptKeyed: boolean | null = null;
    if (verifiedAccount) {
      const receipt = await recordAuditEventInTransaction(tx, { eventType: "data_access", actor: input.userEmail!.toLowerCase(),
        resourceId: `api-audit:${event.id}`,
        actionSummaryHash: evidenceSha256(canonicalEvidenceJson(details)), outcome });
      if (!receipt) throw new Error("API completion receipt was not stored");
      receiptKeyed = receipt.keyed;
    }
    return { id: event.id, keyed: event.integrity.keyed, receiptKeyed };
}
async function recordObservation(input: ApiOperationObservation) {
  const result = await observeAuditDelivery(input.requestId, async () => {
    await ensureAuditEvidenceSchema();
    return db.transaction(tx => recordApiOperationInTransaction(tx, input));
  });
  if (!result) throw new Error("API operation acknowledgement missing");
  return result;
}
export async function recordApiOperation(input: ApiOperationObservation) {
  return (await recordObservation(input)).id;
}
/** Preserve existing completion callers while using the shared interruption-aware writer. */
export async function recordCompletedApiOperation(input: ApiOperationEvidence & {
  statusCode: number; requestId?: string; startedAt?: string; completedAt?: string;
}) {
  const requestId = input.requestId ?? randomUUID();
  const result = await recordObservation({
    ...input, requestId, completion: "completed",
    startedAt: input.startedAt ? new Date(input.startedAt) : new Date(),
    terminalAt: input.completedAt ? new Date(input.completedAt) : new Date(),
  });
  return { auditEventId: result.id, requestId, keyed: result.keyed, receiptKeyed: result.receiptKeyed };
}
