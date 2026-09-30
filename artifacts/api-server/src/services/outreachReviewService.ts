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

/**
 * Atomically claim an AI-found draft for sending only when the exact content
 * being sent has a current, approved human review from an owner-scoped review
 * request. This only changes the message to `sending`; approval itself never
 * dispatches email.
 */
export async function claimReviewedMessage(
  messageId: number,
  subject: string,
  bodyMd: string,
  ownerEmail: string,
): Promise<any | null> {
  await ensureOutreachReviewTable();
  const subjectHash = draftHash(subject);
  const bodyHash = draftHash(bodyMd);
  return db.transaction(async (tx) => {
    const found = await tx.execute(sql`
      SELECT m.* FROM recruiter_messages m
      INNER JOIN recruiting_contacts c ON c.id = m.contact_id
        AND lower(c.owner_email) = lower(${ownerEmail})
      INNER JOIN recruiter_sequences s ON s.id = m.sequence_id
        AND lower(s.created_by) = lower(${ownerEmail})
      WHERE m.id = ${messageId} AND m.status = 'draft'
      FOR UPDATE OF m
    `);
    const message = ((found as any).rows ?? found as any)[0];
    if (!message || message.subject !== subject || message.body_md !== bodyMd) return null;

    const approved = await tx.execute(sql`
      SELECT 1 FROM recruiter_outreach_reviews
      WHERE message_id = ${messageId} AND status = 'approved'
        AND lower(requester_email) = lower(${ownerEmail})
        AND subject_hash = ${subjectHash} AND body_hash = ${bodyHash}
      LIMIT 1
    `);
    if (!(((approved as any).rows ?? approved as any).length)) return null;

    const updated = await tx.execute(sql`
      UPDATE recruiter_messages SET status = 'sending'
      WHERE id = ${messageId} AND status = 'draft' RETURNING *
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
    // A pending or approved review is active only while its captured content
    // still matches the current draft. Retire stale decisions before allowing
    // a new request for the changed content.
    await tx.execute(sql`
      UPDATE recruiter_outreach_reviews
      SET status = 'rejected', decision_note = 'Draft changed; review is stale.',
          decided_at = NOW(), decided_by = ${requester}
      WHERE message_id = ${messageId} AND status IN ('pending', 'approved')
        AND (subject_hash <> ${draftHash(draft.subject)} OR body_hash <> ${draftHash(draft.body_md)})
    `);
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