import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { GetMyRecruitingFunnelResponse } from "@workspace/api-zod";
import { requireAuth } from "../middleware/security.js";

const router = Router();

router.get("/recruiting/my-funnel", (_req, res, next) => {
  // Also prevent caching denied and failed responses.
  res.setHeader("Cache-Control", "private, no-store");
  res.vary("Authorization");
  next();
}, requireAuth, async (req, res) => {
  // Deliberately NOT ownerOf/getUserEmail: their guest/claimed-email fallbacks
  // are part of other contracts, not authority to read this private funnel.
  const email = (req as typeof req & { verifiedEmail?: string }).verifiedEmail;
  const owner = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!owner || owner.startsWith("boot-seed") || owner.startsWith("guest:") || owner.startsWith("unverified:")) {
    return res.status(401).json({ error: "verified_account_required" });
  }
  try {
    // A single statement gives all six counts the same database snapshot.
    // Boot demos use boot-seed* ownership, never reassigned by this read path.
    const result = await db.execute(sql`
      WITH own_jobs AS (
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
      )
      SELECT
        (SELECT count(*)::int FROM own_jobs WHERE moderation_status = 'pending') AS "pendingModeration",
        (SELECT count(*)::int FROM own_jobs WHERE moderation_status = 'approved'
          AND status IN ('open', 'published')) AS "approvedJobs",
        (SELECT count(*)::int FROM own_scouts WHERE status = 'active') AS "activeScouts",
        (SELECT count(*)::int FROM own_messages WHERE status = 'draft') AS "inboxPending",
        (SELECT count(*)::int FROM own_messages WHERE status IN ('sent', 'replied')
          AND sent_at IS NOT NULL) AS "inboxSent",
        (SELECT count(*)::int FROM own_messages WHERE status = 'inbound') AS "inboxReplies"
    `);
    const rows = (result as { rows?: unknown[] }).rows ?? result;
    const row = (rows as Record<string, unknown>[])[0];
    const snapshot = GetMyRecruitingFunnelResponse.parse({
      ...row, scope: "personal", capturedAt: new Date(),
    });
    return res.json(snapshot);
  } catch {
    return res.status(503).json({ error: "recruiting_funnel_unavailable" });
  }
});

export default router;
