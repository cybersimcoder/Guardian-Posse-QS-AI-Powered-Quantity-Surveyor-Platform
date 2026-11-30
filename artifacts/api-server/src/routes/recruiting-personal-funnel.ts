import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { GetMyRecruitingFunnelResponse, GetMyRecruitingFunnelRecordsParams, GetMyRecruitingFunnelRecordsResponse } from "@workspace/api-zod";
import { requireAuth } from "../middleware/security.js";
import { personalFunnelScope, personalFunnelViews } from "../lib/recruitingPersonalFunnel.js";

const router = Router();

router.use("/recruiting/my-funnel", (_req, res, next) => {
  // Also prevent caching denied and failed responses.
  res.setHeader("Cache-Control", "private, no-store");
  res.vary("Authorization");
  next();
}, requireAuth, (req, res, next) => {
  // Deliberately NOT ownerOf/getUserEmail: their guest/claimed-email fallbacks
  // are part of other contracts, not authority to read this private funnel.
  const email = (req as typeof req & { verifiedEmail?: string }).verifiedEmail;
  const owner = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!owner || owner.startsWith("boot-seed") || owner.startsWith("guest:") || owner.startsWith("unverified:")) {
    res.status(401).json({ error: "verified_account_required" });
    return;
  }
  res.locals.funnelOwner = owner;
  next();
});

router.get("/recruiting/my-funnel", async (_req, res) => {
  const owner = res.locals.funnelOwner as string;
  try {
    // A single statement gives all six counts the same database snapshot.
    // Boot demos use boot-seed* ownership, never reassigned by this read path.
    const counts = Object.entries(personalFunnelViews).map(([key, view]) =>
      sql`(SELECT count(*)::int FROM ${view.from} WHERE ${view.where}) AS ${sql.identifier(key)}`);
    const result = await db.execute(sql`${personalFunnelScope(owner)} SELECT ${sql.join(counts, sql`, `)}`);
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

router.get("/recruiting/my-funnel/:view", async (req, res): Promise<void> => {
  const parsed = GetMyRecruitingFunnelRecordsParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_funnel_view" });
    return;
  }
  const view = personalFunnelViews[parsed.data.view];
  const columns = view.kind === "job"
    ? sql`title, moderation_status AS "moderationStatus", NULL::int AS "scoutId",
        NULL::int AS "contactId", description AS body, NULL::text AS "sentAt", NULL::text AS "approvedBy"`
    : view.kind === "scout"
      ? sql`name AS title, NULL::text AS "moderationStatus", id AS "scoutId",
          NULL::int AS "contactId", brief AS body, NULL::text AS "sentAt", NULL::text AS "approvedBy"`
      : sql`subject AS title, NULL::text AS "moderationStatus", sequence_id AS "scoutId",
          contact_id AS "contactId", body_md AS body, sent_at::text AS "sentAt", approved_by AS "approvedBy"`;
  try {
    const result = await db.execute(sql`${personalFunnelScope(res.locals.funnelOwner)}
      SELECT id, ${view.kind}::text AS kind, status, ${columns}
      FROM ${view.from} WHERE ${view.where} ORDER BY id DESC`);
    const records = (result as { rows?: unknown[] }).rows ?? result;
    if (!Array.isArray(records)) throw new Error("Invalid record result");
    res.json(GetMyRecruitingFunnelRecordsResponse.parse({
      scope: "personal", capturedAt: new Date(), view: parsed.data.view,
      total: records.length, records,
    }));
  } catch {
    res.status(503).json({ error: "recruiting_funnel_records_unavailable" });
  }
});

export default router;
