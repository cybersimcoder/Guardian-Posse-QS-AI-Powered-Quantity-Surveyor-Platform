import { desc, eq, sql } from "drizzle-orm";
import { complianceAuditLineageTable } from "@workspace/db/schema";
import { canonical, domainHash, sha256 } from "./governedTrainingBridge.js";

/** One lock domain for every writer to a tenant's canonical compliance chain. */
export const COMPLIANCE_LINEAGE_LOCK_SALT = 0x434f4d50;

export async function lockComplianceAuditTenant(tx: any, tenantId: string) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${tenantId}, ${COMPLIANCE_LINEAGE_LOCK_SALT}))`);
}

export async function appendComplianceAuditLineage(tx: any, input: {
  tenantId: string; eventType: string; actorId: string; entityType: string;
  entityId: string; payload: unknown;
}) {
  await lockComplianceAuditTenant(tx, input.tenantId);
  const [previous] = await tx.select({ eventSha256: complianceAuditLineageTable.eventSha256 })
    .from(complianceAuditLineageTable).where(eq(complianceAuditLineageTable.tenantId, input.tenantId))
    .orderBy(desc(complianceAuditLineageTable.id)).limit(1);
  const payloadSha256 = sha256(canonical(input.payload));
  const eventSha256 = domainHash("compliance-audit-lineage/v1", canonical({
    tenantId: input.tenantId, eventType: input.eventType, entityType: input.entityType,
    entityId: input.entityId, payloadSha256, previous: previous?.eventSha256 ?? null,
  }));
  const [row] = await tx.insert(complianceAuditLineageTable).values({
    tenantId: input.tenantId, eventType: input.eventType, actorId: input.actorId,
    entityType: input.entityType, entityId: input.entityId, payloadSha256,
    previousEventSha256: previous?.eventSha256 ?? null, eventSha256,
  }).onConflictDoNothing().returning();
  return row;
}