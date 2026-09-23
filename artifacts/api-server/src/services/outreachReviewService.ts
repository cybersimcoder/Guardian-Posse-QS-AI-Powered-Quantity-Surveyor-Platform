import { createHash } from "node:crypto";
import { db, auditLogsTable } from "@workspace/db";
import { sql } from "drizzle-orm";

export type ReviewStatus = "pending" | "approved" | "rejected";

let bootstrap: Promise<void> | undefined;
export function ensureOutreachReviewTable(): Promise<void> {
  bootstrap ??= (async () => {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS recruiter_outreach_reviews (
        id SERIAL PRIMARY KEY,
        message_id INTEGER NOT NULL REFERENCES recruiter_messages(id) ON DELETE CASCADE,
        requester_email TEXT NOT NULL,
        reviewer_email TEXT NOT NULL,
        subject_hash TEXT NOT NULL,
        body_hash TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
        decision_note TEXT,
        requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        decided_at TIMESTAMPTZ,
        decided_by TEXT
      )
    `);
    await db.execute(sql`
      CREATE UNIQUE INDEX IF NOT EXISTS recruiter_outreach_reviews_active_idx
      ON recruiter_outreach_reviews(message_id) WHERE status = 'pending' OR status = 'approved'
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS recruiter_outreach_reviews_reviewer_idx
      ON recruiter_outreach_reviews(reviewer_email, status)
    `);
  })().catch((error) => { bootstrap = undefined; throw error; });
  return bootstrap;
}

export function draftHash(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

export async function auditReview(eventType: string, email: string, metadata: Record<string, unknown>) {
  await db.insert(auditLogsTable).values({
    eventType, userEmail: email, method: "API", path: "/recruiting/outreach-reviews",
    metadata,
  });
}

export async function claimLegacyMessage(messageId: number): Promise<any | null> {
  await ensureOutreachReviewTable();
  return db.transaction(async (tx) => {
    const r = await tx.execute(sql`
      SELECT m.* FROM recruiter_messages m WHERE m.id = ${messageId} FOR UPDATE
    `);
    const row = ((r as any).rows ?? r as any)[0];
    if (!row || row.status !== "draft") return null;
    const review = await tx.execute(sql`SELECT 1 FROM recruiter_outreach_reviews WHERE message_id = ${messageId} LIMIT 1`);
    if (((review as any).rows ?? review as any).length) return null;
    const updated = await tx.execute(sql`
      UPDATE recruiter_messages SET status = 'sending' WHERE id = ${messageId} AND status = 'draft' RETURNING *
    `);
    return ((updated as any).rows ?? updated as any)[0] ?? null;
  });
}

export async function requestReviewLocked(messageId: number, requester: string, reviewer: string): Promise<any | null> {
  await ensureOutreachReviewTable();
  return db.transaction(async (tx) => {
    const found = await tx.execute(sql`
      SELECT m.id, m.subject, m.body_md FROM recruiter_messages m
      INNER JOIN recruiting_contacts c ON c.id = m.contact_id AND c.owner_email = ${requester}
      INNER JOIN recruiter_sequences s ON s.id = m.sequence_id AND s.created_by = ${requester}
      WHERE m.id = ${messageId} AND m.status = 'draft' FOR UPDATE OF m
    `);
    const draft = ((found as any).rows ?? found as any)[0];
    if (!draft) return null;
    const inserted = await tx.execute(sql`
      INSERT INTO recruiter_outreach_reviews
        (message_id, requester_email, reviewer_email, subject_hash, body_hash)
      VALUES (${messageId}, ${requester}, ${reviewer}, ${draftHash(draft.subject)}, ${draftHash(draft.body_md)})
      ON CONFLICT (message_id) WHERE status = 'pending' OR status = 'approved' DO NOTHING
      RETURNING id, message_id, status, reviewer_email, requested_at
    `);
    const row = ((inserted as any).rows ?? inserted as any)[0];
    if (!row) return { duplicate: true };
    await tx.insert(auditLogsTable).values({
      eventType: "outreach_review_requested", userEmail: requester, method: "API",
      path: "/recruiting/outreach-reviews", metadata: { reviewId: row.id, messageId, reviewerEmail: reviewer },
    });
    return row;
  });
}

export async function hasActiveReview(messageId: number): Promise<boolean> {
  await ensureOutreachReviewTable();
  const result = await db.execute<{ exists: boolean }>(sql`
    SELECT EXISTS (SELECT 1 FROM recruiter_outreach_reviews
      WHERE message_id = ${messageId} AND status IN ('pending','approved')) AS exists
  `);
  const rows = (result as any).rows ?? result as any;
  return !!rows[0]?.exists;
}

/** Legacy sending is deliberately disabled once a review has ever existed. */
export async function hasReviewHistory(messageId: number): Promise<boolean> {
  await ensureOutreachReviewTable();
  const result = await db.execute<{ exists: boolean }>(sql`
    SELECT EXISTS (SELECT 1 FROM recruiter_outreach_reviews WHERE message_id = ${messageId}) AS exists
  `);
  const rows = (result as any).rows ?? result as any;
  return !!rows[0]?.exists;
}