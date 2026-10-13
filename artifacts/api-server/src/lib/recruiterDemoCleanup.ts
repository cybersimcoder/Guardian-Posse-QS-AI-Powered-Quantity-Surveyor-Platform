import { createHash } from "node:crypto";
import type { pool } from "@workspace/db";
import approvedRows from "./recruiterDemoArchivePlan.json";
import previewRows from "./recruiterPreviewArchivePlan.json";
import partnerJobs from "./recruiterPartnerJobClosurePlan.json";

type Client = Pick<Awaited<ReturnType<typeof pool.connect>>, "query">;

/** Preview and native installations are outside the approved cleanup scope. */
export function isPublishedRecruiterRuntime(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === "production" && env.REPLIT_DEPLOYMENT === "1";
}

/** Only the explicitly approved Replit preview, never a native installation. */
export function isPreviewRecruiterRuntime(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === "development" && Boolean(env.REPLIT_DEV_DOMAIN);
}

export function automaticRecruiterDemosDisabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return isPublishedRecruiterRuntime(env) || isPreviewRecruiterRuntime(env);
}

export const approvedDemoArchiveDigest = createHash("sha256")
  .update(JSON.stringify(approvedRows)).digest("hex");

// This is an approved record update, not a schema migration. Revision matching
// prevents a later boot from undoing a subsequent operator edit or restoration.
export const archiveApprovedDemoScoutsSql = `
  UPDATE recruiter_sequences AS scout
  SET status = 'archived', updated_at = CURRENT_TIMESTAMP
  FROM jsonb_to_recordset($1::jsonb)
    AS approved(id integer, "createdBy" text, "updatedAt" text)
  WHERE scout.id = approved.id
    AND scout.created_by = approved."createdBy"
    AND scout.created_by LIKE 'boot-seed%'
    AND scout.updated_at = approved."updatedAt"::timestamp
    AND scout.status IN ('active', 'paused')
  RETURNING scout.id
`;

export async function archiveApprovedProductionDemoScouts(
  client: Client, env: NodeJS.ProcessEnv = process.env,
): Promise<{ skipped: boolean; archivedIds: number[]; remainingIds: number[] }> {
  if (!automaticRecruiterDemosDisabled(env)) {
    return { skipped: true, archivedIds: [], remainingIds: [] };
  }
  const rows = isPublishedRecruiterRuntime(env) ? approvedRows : previewRows;
  const archived = await client.query<{ id: number }>(
    archiveApprovedDemoScoutsSql, [JSON.stringify(rows)],
  );
  const remaining = await client.query<{ id: number }>(
    `SELECT id FROM recruiter_sequences
     WHERE id = ANY($1::integer[]) AND status <> 'archived' ORDER BY id`,
    [rows.map(row => row.id)],
  );
  return {
    skipped: false,
    archivedIds: archived.rows.map(row => row.id),
    remainingIds: remaining.rows.map(row => row.id),
  };
}

/** Retire exact reviewed partner postings without deleting application history. */
export async function closeApprovedPartnerJobs(
  client: Client, env: NodeJS.ProcessEnv = process.env,
): Promise<{ skipped: boolean; closedIds: number[]; remainingIds: number[] }> {
  if (!automaticRecruiterDemosDisabled(env)) {
    return { skipped: true, closedIds: [], remainingIds: [] };
  }
  const rows = isPublishedRecruiterRuntime(env) ? partnerJobs.production : partnerJobs.development;
  const closed = await client.query<{ id: number }>(`
    UPDATE recruiting_jobs AS job SET status='closed', updated_at=CURRENT_TIMESTAMP
    FROM jsonb_to_recordset($1::jsonb) AS approved(id integer, "updatedAt" text)
    WHERE job.id=approved.id AND lower(job.company_name)='virtuocfo'
      AND job.updated_at=approved."updatedAt"::timestamp AND job.status <> 'closed'
    RETURNING job.id
  `, [JSON.stringify(rows)]);
  const remaining = await client.query<{ id: number }>(
    "SELECT id FROM recruiting_jobs WHERE id=ANY($1::integer[]) AND status <> 'closed' ORDER BY id",
    [rows.map(row => row.id)],
  );
  return { skipped: false, closedIds: closed.rows.map(row => row.id), remainingIds: remaining.rows.map(row => row.id) };
}
