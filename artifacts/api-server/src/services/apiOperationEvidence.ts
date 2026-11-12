import { randomUUID } from "node:crypto";
import { db, auditLogsTable } from "@workspace/db";
import { ensureAuditEvidenceSchema } from "./auditEvidenceSchema.js";
import { recordAuditEventInTransaction } from "./auditTrailReceipt.js";
import { canonicalEvidenceJson, evidenceSha256 } from "./evidencePackageIntegrity.js";
export async function recordCompletedApiOperation(input: {
  userEmail: string | null; ipAddress: string | null; userAgent: string | null;
  method: string; path: string; statusCode: number; latencyMs: number;
}) {
  await ensureAuditEvidenceSchema();
  const requestId = randomUUID();
  const path = input.path.split("?")[0]!.split("#")[0]!;
  const metadata = { requestId, collection: "api-response-completed", bodyCollected: false, headersCollected: false };
  await db.transaction(async tx => {
    const [event] = await tx.insert(auditLogsTable).values({ ...input, path, eventType: "api_request", metadata }).returning({ id: auditLogsTable.id });
    if (!event) throw new Error("API completion audit event was not stored");
    // Anonymous requests remain operational logs; never adopt an unproven actor into an account receipt.
    if (input.userEmail && !input.userEmail.startsWith("unverified:")) {
      await recordAuditEventInTransaction(tx, { eventType: "data_access", actor: input.userEmail.toLowerCase(),
        resourceId: `api-audit:${event.id}`,
        actionSummaryHash: evidenceSha256(canonicalEvidenceJson({ auditEventId: event.id, requestId,
          method: input.method, path, statusCode: input.statusCode, latencyMs: input.latencyMs })),
        outcome: input.statusCode < 400 ? "success" : "failure" });
    }
  });
}
