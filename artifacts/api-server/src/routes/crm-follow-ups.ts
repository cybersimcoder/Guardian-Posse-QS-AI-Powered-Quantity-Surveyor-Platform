import { Router } from "express";
import { db, crmFollowUps, crmActivities, crmMeetings } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { crmFollowUpPlanInput, crmFollowUpCreateInput, crmFollowUpChangeInput } from "../services/crmFollowUpInput.js";
import { createFollowUp, followUpViews, previewFollowUp } from "../services/crmFollowUps.js";
import { crmReviewVersion } from "../services/crmReviewIntegrity.js";
import { crmJourneyId, CrmJourneyError } from "../services/crmJourneyRelationships.js";
import { appendCrmAuditLogInTransaction } from "../services/crmAuditLog.js";
import { getUserEmail } from "../middleware/security.js";

export const crmFollowUpsRouter = Router();
function error(res: import("express").Response, err: unknown) {
  if (err instanceof CrmJourneyError) return res.status(err.status).json({ error: err.message });
  console.error("[CRM] follow-up operation failed");
  return res.status(500).json({ error: "Follow-up operation failed. No partial changes were saved." });
}
crmFollowUpsRouter.get("/follow-ups/anchors", async (req, res) => {
  try {
    const contactId = crmJourneyId(req.query.contactId);
    const [activities, meetings] = await Promise.all([
      db.select().from(crmActivities).where(eq(crmActivities.contactId, contactId)).orderBy(desc(crmActivities.createdAt)).limit(500),
      db.select().from(crmMeetings).where(eq(crmMeetings.contactId, contactId)).orderBy(desc(crmMeetings.heldAt)).limit(500),
    ]);
    return res.json([
      ...activities.filter(a => ["email", "call"].includes(a.type)).map(a => ({
        id: a.id, type: "activity", label: `${a.type}: ${a.subject} (logged time; confirm actual occurrence)`, recordedAt: a.createdAt.toISOString(),
      })),
      ...meetings.filter(m => new Date(m.heldAt).getTime() <= Date.now()).map(m => ({
        id: m.id, type: "meeting", label: m.title, recordedAt: new Date(m.heldAt).toISOString(),
      })),
    ]);
  } catch (err) { return error(res, err); }
});
crmFollowUpsRouter.get("/follow-ups", async (req, res) => {
  try {
    const contactId = req.query.contactId === undefined ? null : crmJourneyId(req.query.contactId);
    const rows = await db.select().from(crmFollowUps).where(contactId ? eq(crmFollowUps.contactId, contactId) : undefined)
      .orderBy(desc(crmFollowUps.createdAt), desc(crmFollowUps.id)).limit(500);
    return res.json(await followUpViews(rows));
  } catch (err) { return error(res, err); }
});
crmFollowUpsRouter.post("/follow-ups/preview", async (req, res) => {
  const parsed = crmFollowUpPlanInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Confirm actual outreach or a start date, target contact, time zone and reminder timing." });
  try { return res.json(await db.transaction(tx => previewFollowUp(tx, parsed.data))); }
  catch (err) { return error(res, err); }
});
crmFollowUpsRouter.post("/follow-ups", async (req, res) => {
  const parsed = crmFollowUpCreateInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Preview the confirmed plan first, then approve it with a request key." });
  try { return res.status(201).json(await createFollowUp(parsed.data, getUserEmail(req) ?? "unknown")); }
  catch (err) { return error(res, err); }
});
crmFollowUpsRouter.patch("/follow-ups/:id", async (req, res) => {
  const parsed = crmFollowUpChangeInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Supply a valid action and current reminder version; confirm a reply or replacement anchor where required." });
  try {
    const id = crmJourneyId(req.params.id), input = parsed.data;
    const row = await db.transaction(async tx => {
      const [current] = await tx.select().from(crmFollowUps).where(eq(crmFollowUps.id, id)).for("update");
      if (!current) throw new CrmJourneyError(404, "Reminder not found.");
      if (crmReviewVersion(current) !== input.expectedVersion) throw new CrmJourneyError(409, "Reminder changed. Refresh before acting.");
      if (current.status !== "open") throw new CrmJourneyError(409, "This reminder is already complete or cancelled.");
      let changes: Partial<typeof crmFollowUps.$inferInsert> = { updatedAt: new Date() };
      if (input.action === "reanchor") {
        if (input.plan!.contactId !== current.contactId) throw new CrmJourneyError(409, "A reminder cannot be moved to another contact.");
        const preview = await previewFollowUp(tx, input.plan!);
        if (preview.previewVersion !== input.previewVersion) throw new CrmJourneyError(409, "Replacement anchor changed since preview. Preview it again.");
        changes = { ...changes, plan: input.plan, dueAt: new Date(preview.dueAt), sourceVersion: preview.sourceVersion,
          holdUntil: preview.holdUntil ? new Date(preview.holdUntil) : null, replyAt: null, replyNote: null };
      } else if (input.action === "release_hold") {
        const plan = crmFollowUpPlanInput.parse(current.plan);
        if (!plan.companyHold) throw new CrmJourneyError(409, "This reminder has no company hold.");
        const at = new Date(input.replyAt!);
        if (at.getTime() > Date.now() || at < new Date(plan.companyHold.leadOutreachAt))
          throw new CrmJourneyError(400, "Confirm a reply after the lead outreach and no later than now.");
        changes.replyAt = at; changes.replyNote = input.replyNote!;
      } else {
        if (input.action === "complete") {
          const preview = await previewFollowUp(tx, crmFollowUpPlanInput.parse(current.plan));
          if (preview.sourceVersion !== current.sourceVersion || (current.holdUntil && !current.replyAt && current.holdUntil.getTime() > Date.now()))
            throw new CrmJourneyError(409, "Resolve the source or company hold before completing this reminder.");
        }
        changes.status = input.action === "complete" ? "completed" : "cancelled";
      }
      const [updated] = await tx.update(crmFollowUps).set(changes).where(eq(crmFollowUps.id, id)).returning();
      await appendCrmAuditLogInTransaction(tx, `follow_up.${input.action}`, "follow_up", id, {
        before: current, after: updated, humanReplyAttestation: input.action === "release_hold",
        outboundMessagesSent: 0,
      }, getUserEmail(req) ?? "unknown");
      return updated;
    });
    return res.json((await followUpViews([row]))[0]);
  } catch (err) { return error(res, err); }
});
