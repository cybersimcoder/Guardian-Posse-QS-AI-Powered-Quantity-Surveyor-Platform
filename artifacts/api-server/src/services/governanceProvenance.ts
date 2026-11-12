import { and, desc, eq, sql } from "drizzle-orm";
import { db, cmmcEvidenceArtifactsTable as artifacts,
  governanceReportWorkspacesTable as workspaces, governanceReportRevisionsTable as revisions,
  guardianGovernorReceiptsTable as receipts, otcomplyProjectBindingsTable as bindings } from "@workspace/db";
import type { GovernanceSourceChain, GovernanceSourceRecord } from "@workspace/api-zod";

const LIMIT = 100;
const hashPattern = /^[a-f0-9]{64}$/i;
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

/** Only server-retained identifiers and exact digests are projected, never provider payloads or storage paths. */
export function artifactSourceRecord(
  row: typeof artifacts.$inferSelect, boundClientId: string | null,
): GovernanceSourceRecord {
  const delivery = object(row.otcomplyDelivery);
  const retainedHandoff = delivery.provider === "otcomply" && !!boundClientId
    && delivery.clientId === boundClientId && delivery.localSha256 === row.sha256
    && typeof delivery.recordId === "string" && delivery.recordId.length > 0
    && typeof delivery.responseHash === "string" && hashPattern.test(delivery.responseHash)
    && typeof delivery.providerHash === "string"
    && delivery.providerHash.toLowerCase() === row.sha256.toLowerCase()
    && typeof delivery.status === "string"
    && ["draft", "stored", "uploaded", "received", "accepted", "complete", "completed", "processed", "queued"].includes(delivery.status.toLowerCase());
  const origin = row.sourceType === "otcomply" && row.sourceRecordId ? "otcomply_recorded" : "uploaded";
  return {
    id: row.id, kind: "evidence_artifact", source: origin === "otcomply_recorded" ? "OTComply" : "Guardian Posse evidence hub",
    label: row.originalFilename, sha256: row.sha256, recordedAt: row.createdAt.toISOString(),
    origin, custody: retainedHandoff ? "otcomply_handoff_recorded" : row.otcomplyDelivery ? "handoff_unconfirmed" : "gp_retained",
    ...(row.sourceRecordId ? { sourceRecordId: row.sourceRecordId } : {}),
    // A foreign/unbound delivery never reveals its tenant or provider identifiers.
    ...(retainedHandoff ? { deliveryStatus: String(delivery.status ?? "recorded") } : {}),
  };
}

/** Observation of existing custody records; it never installs authority, rewrites history, or invokes a provider. */
export async function readGovernanceProvenance(input: {
  projectId: number; projectName: string; ownerEmail: string; sha256?: string;
}): Promise<GovernanceSourceChain> {
  const result: GovernanceSourceChain = {
    projectId: input.projectId, projectName: input.projectName, status: "available",
    scope: "Owner-scoped retained source records. Digest matches establish a recorded association, not an independent signature or an inferred AI/human author.",
    items: [], sourceErrors: [], truncated: false, otcomplyBinding: "not_configured",
  };
  // Savepoints isolate optional historical schemas without hiding other working sources.
  return db.transaction(async tx => {
    async function read<T>(name: string, work: () => Promise<T>): Promise<T | null> {
      await tx.execute(sql.raw(`SAVEPOINT provenance_${name}`));
      try {
        const value = await work();
        await tx.execute(sql.raw(`RELEASE SAVEPOINT provenance_${name}`));
        return value;
      } catch {
        await tx.execute(sql.raw(`ROLLBACK TO SAVEPOINT provenance_${name}`));
        await tx.execute(sql.raw(`RELEASE SAVEPOINT provenance_${name}`));
        result.sourceErrors.push(name);
        return null;
      }
    }
    const binding = await read("otcomply_binding", () => tx.select({ clientId: bindings.clientId }).from(bindings)
      .where(eq(bindings.projectId, input.projectId)).limit(1));
    result.otcomplyBinding = binding === null ? "unavailable" : binding.length ? "configured" : "not_configured";

    const documents = await read("gp_reports", () => tx.select({
      id: revisions.id, revision: revisions.revisionNumber, snapshot: revisions.inputSnapshot,
      sha256: revisions.htmlSha256, recordedBy: revisions.createdBy, recordedAt: revisions.createdAt,
      title: workspaces.title,
    }).from(revisions).innerJoin(workspaces, eq(revisions.workspaceId, workspaces.id)).where(and(
      eq(workspaces.ownerEmail, input.ownerEmail),
      // Scope to the immutable revision, never a workspace's mutable current project.
      sql`${revisions.inputSnapshot}->>'projectId' = ${String(input.projectId)}`,
      input.sha256 ? eq(revisions.htmlSha256, input.sha256) : undefined,
    )).orderBy(desc(revisions.createdAt), desc(revisions.id)).limit(LIMIT + 1));
    if (documents) {
      result.truncated ||= documents.length > LIMIT;
      result.items.push(...documents.slice(0, LIMIT).map(row => {
        const layout = object(row.snapshot).documentLayout;
        const generated = layout === "governance-printable-v1" || layout === "cmmc-collaboration-v1";
        return {
          id: row.id, kind: "report_revision" as const, source: "Guardian Posse report generator",
          label: row.title, sha256: row.sha256, recordedAt: row.recordedAt.toISOString(),
          recordedBy: row.recordedBy, revision: row.revision,
          origin: generated ? "gp_generated" as const : "gp_recorded" as const, custody: "gp_retained" as const,
        };
      }));
    }
    const evidence = await read("evidence_hub", () => tx.select().from(artifacts).where(and(
      eq(artifacts.ownerEmail, input.ownerEmail), eq(artifacts.projectId, input.projectId),
      input.sha256 ? eq(artifacts.sha256, input.sha256) : undefined,
    )).orderBy(desc(artifacts.createdAt), desc(artifacts.id)).limit(LIMIT + 1));
    if (evidence) {
      result.truncated ||= evidence.length > LIMIT;
      result.items.push(...evidence.slice(0, LIMIT).map(row => artifactSourceRecord(row, binding?.[0]?.clientId ?? null)));
    }
    // A Governor payload digest is NOT a document-byte digest. Do not mix these in file matching.
    if (!input.sha256) {
      const actions = await read("governor", () => tx.select({
        id: receipts.id, eventType: receipts.eventType, sha256: receipts.receiptHash,
        actor: receipts.actor, createdAt: receipts.createdAt,
      }).from(receipts).where(eq(receipts.projectId, input.projectId))
        .orderBy(desc(receipts.sequence)).limit(LIMIT + 1));
      if (actions) {
        result.truncated ||= actions.length > LIMIT;
        result.items.push(...actions.slice(0, LIMIT).map(row => ({
          id: String(row.id), kind: "governor_receipt" as const, source: "Guardian Posse AI Governor",
          label: row.eventType, sha256: row.sha256, recordedAt: row.createdAt.toISOString(),
          recordedBy: row.actor, origin: "gp_recorded" as const, custody: "governor_recorded" as const,
        })));
      }
    }
    result.items.sort((a, b) => b.recordedAt.localeCompare(a.recordedAt) || a.id.localeCompare(b.id));
    const expectedSources = input.sha256 ? 3 : 4;
    result.status = result.sourceErrors.length === expectedSources ? "unavailable"
      : result.sourceErrors.length ? "partial" : "available";
    return result;
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}
