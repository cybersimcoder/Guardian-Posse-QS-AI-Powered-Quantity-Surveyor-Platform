import { randomUUID } from "node:crypto";
import { db } from "@workspace/db";
import { ensureAuditEvidenceSchema } from "./auditEvidenceSchema.js";
import { recordAuditEventInTransaction } from "./auditTrailReceipt.js";
import { canonicalEvidenceJson, evidenceSha256 } from "./evidencePackageIntegrity.js";
import { appendChainedAuditInTransaction } from "../lib/audit-chain.js";
import { auditCollectionCommitted, auditCollectionFailed, beginAuditCollection } from "./auditCollectionHealth.js";
import { API_AUDIT_RETENTION_POLICY } from "./apiAuditRetention.js";
export interface ApiAuditActor {
  kind: "authenticated-account" | "installation-operator" | "anonymous" | "unverified-claim";
  subject: string | null;
  source: "platform-session" | "verified-account" | "none";
  humanIdentityEstablished: false;
}
export async function recordCompletedApiOperation(input: {
  userEmail: string | null; ipAddress: string | null; userAgent: string | null;
  method: string; path: string; statusCode: number; latencyMs: number;
  requestId?: string; startedAt?: string; completedAt?: string; actor?: ApiAuditActor;
}) {
  const requestId = input.requestId ?? randomUUID();
  beginAuditCollection();
  try {
  await ensureAuditEvidenceSchema();
  const originalPath = input.path.split("?")[0]!.split("#")[0]!;
  const path = originalPath.slice(0, 2048).replace(/[\x00-\x1f\x7f]/g, "");
  const verifiedAccount = !!input.userEmail && !input.userEmail.startsWith("unverified:");
  const actor: ApiAuditActor = input.actor ?? {
    kind: verifiedAccount ? "authenticated-account" : input.userEmail ? "unverified-claim" : "anonymous",
    subject: verifiedAccount ? input.userEmail!.toLowerCase() : null,
    source: verifiedAccount ? "verified-account" : "none", humanIdentityEstablished: false,
  };
  const outcome = input.statusCode < 400 ? "success" : "failure";
  const details = {
    schema: "gp.api-audit.v2", requestId, actor,
    startedAt: input.startedAt ?? null, completedAt: input.completedAt ?? new Date().toISOString(),
    eventClass: input.statusCode === 401 || input.statusCode === 403 ? "access-denied"
      : input.statusCode >= 500 ? "server-error" : input.method === "DELETE" ? "delete"
      : ["POST", "PUT", "PATCH"].includes(input.method) ? "write" : "read",
    method: input.method, resource: path, statusCode: input.statusCode, outcome,
    latencyMs: input.latencyMs, pathTruncated: originalPath.length > 2048,
    sourceAddress: input.ipAddress, sourceAddressBasis: "direct-socket-peer",
    clockBasis: "host-system-clock-not-attested", responseCompleted: true,
    outcomeBasis: "http-response-status-not-business-effect-verification",
    retention: API_AUDIT_RETENTION_POLICY,
  };
  const metadata = { requestId, collection: "api-response-completed", bodyCollected: false,
    headersCollected: false, audit: details, receiptPreimage: details };
  const collected = await db.transaction(async tx => {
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
    return { ...event, receiptKeyed };
  });
  auditCollectionCommitted(collected.integrity.keyed, collected.receiptKeyed);
  return { auditEventId: collected.id, requestId, keyed: collected.integrity.keyed, receiptKeyed: collected.receiptKeyed };
  } catch (error) {
    auditCollectionFailed(requestId);
    throw error;
  }
}
