import { sql } from "drizzle-orm";

/** Counts and drilldowns must use the same owner joins and status predicates. */
export function personalFunnelScope(owner: string) {
  return sql`WITH own_jobs AS (
    SELECT * FROM recruiting_jobs
    WHERE lower(posted_by) = ${owner} AND posted_by NOT LIKE 'boot-seed%'
  ), own_scouts AS (
    SELECT * FROM recruiter_sequences
    WHERE lower(created_by) = ${owner} AND created_by NOT LIKE 'boot-seed%'
  ), own_messages AS (
    SELECT m.* FROM recruiter_messages m
    JOIN own_scouts s ON s.id = m.sequence_id
    JOIN recruiting_contacts c ON c.id = m.contact_id
    WHERE lower(c.owner_email) = ${owner}
  )`;
}

export const personalFunnelViews = {
  pendingModeration: { from: sql`own_jobs`, where: sql`moderation_status = 'pending'`, kind: "job" },
  approvedJobs: { from: sql`own_jobs`, where: sql`moderation_status = 'approved' AND status IN ('open', 'published')`, kind: "job" },
  activeScouts: { from: sql`own_scouts`, where: sql`status = 'active'`, kind: "scout" },
  inboxPending: { from: sql`own_messages`, where: sql`status = 'draft'`, kind: "message" },
  inboxSent: { from: sql`own_messages`, where: sql`status IN ('sent', 'replied') AND sent_at IS NOT NULL`, kind: "message" },
  inboxReplies: { from: sql`own_messages`, where: sql`status = 'inbound'`, kind: "message" },
} as const;
