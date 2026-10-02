import { db, crmAuditLog } from "@workspace/db";
import { desc, sql } from "drizzle-orm";
import { hashCrmAuditEntry } from "../lib/crmAuditIntegrity.js";

const CRM_AUDIT_LOCK_KEY = 0x43524d41n; // "CRMA"

export async function appendCrmAuditLogInTransaction(
  tx: any,
  action: string,
  entityType: string,
  entityId: number,
  payload: object,
  actorLabel: string,
): Promise<void> {
  // Serialize the shared head read and insert across API processes. Callers
  // include their resource mutation in this same transaction where atomicity
  // is required.
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${CRM_AUDIT_LOCK_KEY})`);
  const [lastEntry] = await tx
    .select({ sha256Hash: crmAuditLog.sha256Hash })
    .from(crmAuditLog)
    .orderBy(desc(crmAuditLog.id))
    .limit(1);
  const [lastPosition] = await tx
    .select({ chainPosition: crmAuditLog.chainPosition })
    .from(crmAuditLog)
    .orderBy(desc(crmAuditLog.chainPosition))
    .limit(1);

  const prevHash = lastEntry?.sha256Hash ?? null;
  const chainPosition = (lastPosition?.chainPosition ?? -1) + 1;
  const sha256Hash = hashCrmAuditEntry({
    action,
    entityType,
    entityId,
    actorLabel,
    payload,
    prevHash,
    chainPosition,
  });

  await tx.insert(crmAuditLog).values({
    action,
    entityType,
    entityId,
    actorLabel,
    payload,
    sha256Hash,
    prevHash,
    chainPosition,
  });
}

export async function appendCrmAuditLog(
  action: string,
  entityType: string,
  entityId: number,
  payload: object,
  actorLabel: string,
): Promise<void> {
  await db.transaction(tx =>
    appendCrmAuditLogInTransaction(tx, action, entityType, entityId, payload, actorLabel),
  );
}