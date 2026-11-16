import { randomUUID } from "node:crypto";
import { db, auditLogsTable } from "@workspace/db";
import { ensureAuditEvidenceSchema } from "./auditEvidenceSchema.js";
import { recordAuditEventInTransaction } from "./auditTrailReceipt.js";
import { canonicalEvidenceJson, evidenceSha256 } from "./evidencePackageIntegrity.js";
import { observeAuditDelivery } from "./auditCollectionHealth.js";
export interface ApiOperationEvidence {
  userEmail: string | null; ipAddress: string | null; userAgent: string | null;
  method: string; path: string; statusCode: number | null; latencyMs: number;
}
export interface ApiOperationObservation extends ApiOperationEvidence {
  requestId: string; startedAt: Date; terminalAt: Date; completion: "completed" | "interrupted";
}
export async function recordApiOperationInTransaction(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0], input: ApiOperationObservation,
) {
  const path = input.path.split("?")[0]!.split("#")[0]!;
  const { requestId, completion } = input;
  const outcome = completion === "interrupted" ? "partial" : input.statusCode! < 400 ? "success" : "failure";
  const audit = { schema: "gp.api-audit.v3", requestId, method: input.method, resource: path,
    statusCode: input.statusCode, latencyMs: input.latencyMs, outcome, completion,
    startedAt: input.startedAt.toISOString(), terminalAt: input.terminalAt.toISOString() };
  const metadata = { requestId, collection: completion === "completed" ? "api-response-completed" : "api-response-interrupted",
    bodyCollected: false, headersCollected: false, audit, receiptPreimage: audit };
  const [event] = await tx.insert(auditLogsTable).values({
    userEmail: input.userEmail, ipAddress: input.ipAddress, userAgent: input.userAgent,
    method: input.method, path, statusCode: input.statusCode, latencyMs: input.latencyMs,
    eventType: "api_request", metadata,
  }).returning({ id: auditLogsTable.id, metadata: auditLogsTable.metadata });
  if (!event) throw new Error("API operation audit event was not stored");
  let receiptKeyed: boolean | null = null;
  // Anonymous requests remain operational logs, never account-bound receipts.
  if (input.userEmail && !input.userEmail.startsWith("unverified:")) {
    const receipt = await recordAuditEventInTransaction(tx, {
      eventType: "data_access", actor: input.userEmail.toLowerCase(), resourceId: `api-audit:${event.id}`,
      actionSummaryHash: evidenceSha256(canonicalEvidenceJson(audit)), outcome,
    });
    if (!receipt) throw new Error("API operation audit receipt was not stored");
    receiptKeyed = receipt.keyed;
  }
  const stored = event.metadata as { integrity?: { keyed?: unknown } } | null;
  return { id: event.id, keyed: stored?.integrity?.keyed === true, receiptKeyed };
}
export async function recordCompletedApiOperation(input: ApiOperationEvidence & { statusCode: number }) {
  const now = new Date();
  return recordApiOperation({
    ...input, requestId: randomUUID(), completion: "completed", startedAt: now, terminalAt: now,
  });
}
export async function recordApiOperation(input: ApiOperationObservation) {
  const result = await observeAuditDelivery(input.requestId, async () => {
    await ensureAuditEvidenceSchema();
    return db.transaction(tx => recordApiOperationInTransaction(tx, input));
  });
  return result!.id;
}
