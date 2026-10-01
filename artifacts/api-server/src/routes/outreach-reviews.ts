import { Router } from "express";
import { db, recruiterMessagesTable, auditLogsTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import { requireAuth } from "../middleware/security.js";
import { draftHash, ensureOutreachReviewTable, requestReviewLocked } from "../services/outreachReviewService.js";

const router = Router();
const emailRE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const rowsOf = (result: any): any[] => result?.rows ?? result;
const owner = (req: any) => String(req.verifiedEmail ?? "").trim().toLowerCase();
const withCurrentFlag = (rows: any[]) => rows.map((row) => ({
  ...row,
  is_current: draftHash(row.subject) === row.subject_hash && draftHash(row.bodyMd) === row.body_hash,
}));

router.use("/recruiting/outreach-reviews", requireAuth);

// Own drafts and review requests. Bodies are only selected after both ownership joins.
router.get("/recruiting/outreach-reviews", async (req, res): Promise<void> => {
  const email = owner(req);
  await ensureOutreachReviewTable();
  const result = await db.execute(sql`
    SELECT r.id, r.message_id, r.requester_email, r.reviewer_email, r.status,
           r.subject_hash, r.body_hash, r.decision_note, r.requested_at, r.decided_at,
           m.subject, m.body_md AS "bodyMd", c.full_name AS "candidateName"
    FROM recruiter_outreach_reviews r
    INNER JOIN recruiter_messages m ON m.id = r.message_id
    INNER JOIN recruiting_contacts c ON c.id = m.contact_id AND c.owner_email = ${email}
    INNER JOIN recruiter_sequences s ON s.id = m.sequence_id AND s.created_by = ${email}
    WHERE r.requester_email = ${email}
    ORDER BY r.requested_at DESC
  `);
  const drafts = await db.execute(sql`
    SELECT m.id AS "messageId", m.subject, m.body_md AS "bodyMd",
           c.full_name AS "candidateName", m.status AS "draftStatus"
    FROM recruiter_messages m
    INNER JOIN recruiting_contacts c ON c.id = m.contact_id AND c.owner_email = ${email}
    INNER JOIN recruiter_sequences s ON s.id = m.sequence_id AND s.created_by = ${email}
    WHERE m.status = 'draft'
    ORDER BY m.created_at DESC
  `);
  res.json({ reviews: withCurrentFlag(rowsOf(result)), drafts: rowsOf(drafts) });
});

// Admin reviewer queue deliberately requires reviewer_email equality in SQL.
router.get("/recruiting/outreach-reviews/queue", async (req, res): Promise<void> => {
  if ((req as any).verifiedIsAdmin !== true) { res.status(403).json({ error: "Admin access required." }); return; }
  const email = owner(req);
  await ensureOutreachReviewTable();
  const result = await db.execute(sql`
    SELECT r.id, r.message_id, r.requester_email, r.reviewer_email, r.status,
           r.subject_hash, r.body_hash, r.decision_note, r.requested_at, r.decided_at,
           m.subject, m.body_md AS "bodyMd", c.full_name AS "candidateName"
    FROM recruiter_outreach_reviews r
    INNER JOIN recruiter_messages m ON m.id = r.message_id
    INNER JOIN recruiting_contacts c ON c.id = m.contact_id
    INNER JOIN recruiter_sequences s ON s.id = m.sequence_id
    WHERE r.reviewer_email = ${email} AND r.status IN ('pending', 'approved')
    ORDER BY r.requested_at ASC
  `);
  res.json({ reviews: withCurrentFlag(rowsOf(result)) });
});

router.post("/recruiting/outreach-reviews/request-review", async (req, res): Promise<void> => {
  const requester = owner(req);
  const messageId = Number(req.body?.messageId);
  const reviewerEmail = typeof req.body?.reviewerEmail === "string" ? req.body.reviewerEmail.trim().toLowerCase() : "";
  if (!Number.isInteger(messageId) || !emailRE.test(reviewerEmail) || reviewerEmail === requester) {
    res.status(400).json({ error: "messageId and a different valid reviewerEmail are required." }); return;
  }
  await ensureOutreachReviewTable();
  const inserted = await requestReviewLocked(messageId, requester, reviewerEmail);
  if (!inserted) { res.status(404).json({ error: "Owned draft not found." }); return; }
  if ((inserted as any).duplicate) { res.status(409).json({ error: "An active review already exists." }); return; }
  res.status(201).json({ review: inserted });
});

router.post("/recruiting/outreach-reviews/:id/decision", async (req, res): Promise<void> => {
  if ((req as any).verifiedIsAdmin !== true) { res.status(403).json({ error: "Admin access required." }); return; }
  const reviewId = Number(req.params.id);
  const decision = req.body?.decision;
  const note = typeof req.body?.note === "string" ? req.body.note : null;
  if (!Number.isInteger(reviewId) || !["approve", "reject"].includes(decision)) {
    res.status(400).json({ error: "decision must be approve or reject." }); return;
  }
  const reviewer = owner(req);
  await ensureOutreachReviewTable();
  const status = decision === "approve" ? "approved" : "rejected";
  // Lock the review and message together so a draft edit cannot land between
  // hash verification and the state transition.
  const final = await db.transaction(async (tx) => {
    const current = rowsOf(await tx.execute(sql`
      SELECT r.subject_hash, r.body_hash, m.subject, m.body_md, r.message_id
      FROM recruiter_outreach_reviews r INNER JOIN recruiter_messages m ON m.id = r.message_id
      WHERE r.id = ${reviewId} AND r.reviewer_email = ${reviewer} AND r.status = 'pending'
      FOR UPDATE OF r, m
    `))[0];
    if (!current || draftHash(current.subject) !== current.subject_hash
        || draftHash(current.body_md) !== current.body_hash) return null;
    const decided = rowsOf(await tx.execute(sql`
      UPDATE recruiter_outreach_reviews SET status = ${status}, decision_note = ${note},
        decided_at = NOW(), decided_by = ${reviewer}
      WHERE id = ${reviewId} AND reviewer_email = ${reviewer} AND status = 'pending'
        AND subject_hash = ${current.subject_hash} AND body_hash = ${current.body_hash}
      RETURNING id, message_id, status, decided_at
    `))[0] ?? null;
    if (decided) {
      await tx.insert(auditLogsTable).values({
        eventType: `outreach_review_${decision}d`, userEmail: reviewer, method: "API",
        path: "/recruiting/outreach-reviews", metadata: { reviewId, messageId: decided.message_id },
      });
    }
    return decided;
  });
  if (!final) { res.status(409).json({ error: "Review changed; retry." }); return; }
  res.json({ review: final });
});

// Keep database/bootstrap failures explicit and scoped to this API; never leave
// a rejected route promise to produce an HTML/default error response.
router.use((_error: unknown, _req: any, res: any, _next: any): void => {
  res.status(503).json({
    error: "outreach_review_unavailable",
    detail: "Review service unavailable; retry later.",
  });
});

export default router;