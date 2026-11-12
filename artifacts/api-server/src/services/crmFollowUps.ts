import { db, crmContacts, crmActivities, crmMeetings, crmFollowUps } from "@workspace/db";
import { eq, inArray, sql } from "drizzle-orm";
import { crmFollowUpPlanInput, crmFollowUpCreateInput, type FollowUpPlan } from "./crmFollowUpInput.js";
import { crmReviewVersion } from "./crmReviewIntegrity.js";
import { followUpDueAt } from "./crmFollowUpTime.js";
import { CrmJourneyError } from "./crmJourneyRelationships.js";
import { appendCrmAuditLogInTransaction } from "./crmAuditLog.js";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Reminder = typeof crmFollowUps.$inferSelect;
function past(value: string, label: string, now = Date.now()) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.getTime() > now) throw new CrmJourneyError(400, `${label} must be an actual, confirmed time, not a future booking.`);
  return date;
}
export async function previewFollowUp(tx: Tx, plan: FollowUpPlan) {
  const anchor = past(plan.anchorAt, "Outreach/start time");
  const [contact] = await tx.select().from(crmContacts).where(eq(crmContacts.id, plan.contactId)).for("share");
  if (!contact) throw new CrmJourneyError(404, "Contact not found.");
  let sourceVersion = crmReviewVersion({ basis: "explicit_human_confirmed_start", contactId: plan.contactId, anchorAt: plan.anchorAt });
  if (plan.anchorType !== "confirmed_start") {
    const [record] = plan.anchorType === "activity"
      ? await tx.select().from(crmActivities).where(eq(crmActivities.id, plan.anchorId!)).for("share")
      : await tx.select().from(crmMeetings).where(eq(crmMeetings.id, plan.anchorId!)).for("share");
    if (!record || record.contactId !== plan.contactId) throw new CrmJourneyError(409, "Source record does not belong to this contact.");
    if ("type" in record && !["email", "call"].includes(record.type))
      throw new CrmJourneyError(400, "Notes, drafts and task records cannot establish completed outreach. Choose email/call, a held meeting, or confirm a start date.");
    if ("heldAt" in record && new Date(record.heldAt).getTime() > Date.now())
      throw new CrmJourneyError(400, "A future meeting cannot anchor a reminder.");
    sourceVersion = crmReviewVersion(record);
  }
  let holdUntil: Date | null = null;
  if (plan.companyHold) {
    if (plan.companyHold.leadContactId === plan.contactId) throw new CrmJourneyError(400, "The company lead must be a different contact.");
    const [lead] = await tx.select({ id: crmContacts.id }).from(crmContacts).where(eq(crmContacts.id, plan.companyHold.leadContactId)).for("share");
    if (!lead) throw new CrmJourneyError(404, "Company lead contact not found.");
    const start = past(plan.companyHold.leadOutreachAt, "Confirmed lead outreach time");
    // Explicit relationship attestation, not fuzzy company-name identity matching.
    holdUntil = new Date(start.getTime() + 14 * 86400000);
  }
  const dueAt = followUpDueAt(anchor, plan.delayBusinessDays, plan.timezone, plan.localTime);
  const base = { plan, dueAt: dueAt.toISOString(), holdUntil: holdUntil?.toISOString() ?? null, sourceVersion, calendar: "weekdays_only" as const };
  return { ...base, previewVersion: crmReviewVersion(base) };
}

/** Batch revalidation: no N+1 queries, no sending or state mutation on reads. */
export async function followUpViews(rows: Reminder[], now = new Date()) {
  const plans = rows.map(row => crmFollowUpPlanInput.parse(row.plan));
  const activityIds = plans.filter(p => p.anchorType === "activity").map(p => p.anchorId!);
  const meetingIds = plans.filter(p => p.anchorType === "meeting").map(p => p.anchorId!);
  const leadIds = plans.flatMap(p => p.companyHold ? [p.companyHold.leadContactId] : []);
  const [activities, meetings, leads] = await Promise.all([
    activityIds.length ? db.select().from(crmActivities).where(inArray(crmActivities.id, activityIds)) : [],
    meetingIds.length ? db.select().from(crmMeetings).where(inArray(crmMeetings.id, meetingIds)) : [],
    leadIds.length ? db.select({ id: crmContacts.id }).from(crmContacts).where(inArray(crmContacts.id, leadIds)) : Promise.resolve<{ id: number }[]>([]),
  ]);
  return rows.map((row, index) => {
    const plan = plans[index];
    const source = plan.anchorType === "activity" ? activities.find(a => a.id === plan.anchorId)
      : meetings.find(m => m.id === plan.anchorId);
    const blocked = (plan.anchorType !== "confirmed_start" && (!source || source.contactId !== row.contactId || crmReviewVersion(source) !== row.sourceVersion))
      || (plan.companyHold !== null && !leads.some(l => l.id === plan.companyHold!.leadContactId));
    const effectiveStatus = row.status !== "open" ? row.status : blocked ? "blocked_source_changed"
      : row.holdUntil && !row.replyAt && row.holdUntil > now ? "held_company"
      : row.dueAt <= now ? "due" : "scheduled";
    const { requestHash: _requestHash, requestKey: _requestKey, ...publicRow } = row;
    return { ...publicRow, plan, version: crmReviewVersion(row), effectiveStatus };
  });
}
export async function createFollowUp(input: unknown, actor: string) {
  // Route has already parsed; parsing here keeps direct callers equally bounded.
  const parsed = crmFollowUpCreateInput.parse(input);
  const requestHash = crmReviewVersion(parsed);
  const row = await db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('crm-follow-up-request'), hashtext(${parsed.idempotencyKey}))`);
    const [retry] = await tx.select().from(crmFollowUps).where(eq(crmFollowUps.requestKey, parsed.idempotencyKey));
    if (retry) {
      if (retry.actor !== actor || retry.requestHash !== requestHash) throw new CrmJourneyError(409, "This request key belongs to a different reminder approval.");
      return retry;
    }
    const { idempotencyKey, previewVersion, ...plan } = parsed;
    const preview = await previewFollowUp(tx, plan);
    if (preview.previewVersion !== previewVersion) throw new CrmJourneyError(409, "The source or plan changed. Preview and confirm the reminder again.");
    const [created] = await tx.insert(crmFollowUps).values({
      contactId: plan.contactId, actor, requestKey: idempotencyKey, requestHash, plan,
      dueAt: new Date(preview.dueAt), holdUntil: preview.holdUntil ? new Date(preview.holdUntil) : null,
      sourceVersion: preview.sourceVersion,
    }).returning();
    await appendCrmAuditLogInTransaction(tx, "follow_up.created", "follow_up", created.id, {
      plan, previewVersion, dueAt: preview.dueAt, basis: "explicit_operator_attestation", outboundMessagesSent: 0,
    }, actor);
    return created;
  });
  return (await followUpViews([row]))[0];
}
