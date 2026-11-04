import { z } from "zod/v4";
const id = z.number().int().positive().max(2147483647);
const instant = z.iso.datetime({ offset: true });
const version = z.string().regex(/^[a-f0-9]{64}$/);
export const crmFollowUpPlanInput = z.object({
  contactId: id, title: z.string().trim().min(1).max(300),
  notes: z.string().max(12000),
  anchorType: z.enum(["activity", "meeting", "confirmed_start"]),
  anchorId: id.nullable(),
  anchorAt: instant, confirmed: z.literal(true),
  delayBusinessDays: z.number().int().min(0).max(60),
  timezone: z.string().min(1).max(100),
  localTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  companyHold: z.object({
    leadContactId: id, leadOutreachAt: instant, confirmed: z.literal(true),
  }).strict().nullable(),
}).strict().refine(p => p.anchorType === "confirmed_start" ? p.anchorId === null : p.anchorId !== null,
  "Select a real source record or an explicitly confirmed start.");
export type FollowUpPlan = z.infer<typeof crmFollowUpPlanInput>;
export const crmFollowUpCreateInput = crmFollowUpPlanInput.safeExtend({
  idempotencyKey: z.uuid(), previewVersion: version,
});
export const crmFollowUpChangeInput = z.object({
  action: z.enum(["complete", "cancel", "reanchor", "release_hold"]),
  expectedVersion: version,
  plan: crmFollowUpPlanInput.optional(),
  previewVersion: version.optional(),
  replyAt: instant.optional(), replyNote: z.string().trim().min(1).max(2000).optional(),
  replyConfirmed: z.literal(true).optional(),
}).strict().refine(v => v.action === "reanchor" ? !!v.plan && !!v.previewVersion && !v.replyAt && !v.replyNote && !v.replyConfirmed
  : v.action === "release_hold" ? !!v.replyAt && !!v.replyNote && v.replyConfirmed === true && !v.plan && !v.previewVersion
  : !v.plan && !v.replyAt && !v.replyNote && !v.replyConfirmed && !v.previewVersion, "Supply only the confirmation appropriate to this action.");
