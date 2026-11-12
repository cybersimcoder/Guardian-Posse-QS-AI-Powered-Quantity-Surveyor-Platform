import { z } from "zod/v4";

const id = z.number().int().positive().max(2147483647);
export const crmActivityInput = z.object({
  contactId: id.optional(),
  dealId: id.optional(),
  type: z.enum(["call", "email", "meeting", "note", "proposal", "demo", "follow_up"]),
  subject: z.string().trim().min(1).max(300),
  body: z.string().max(20000).optional(),
  outcome: z.string().trim().max(2000).optional(),
}).strict();

const queryNumber = (min: number, max: number) => z.string().regex(/^\d+$/)
  .transform(Number).pipe(z.number().int().min(min).max(max)).optional();
export const crmActivityQuery = z.object({
  contactId: queryNumber(1, 2147483647),
  dealId: queryNumber(1, 2147483647),
  limit: queryNumber(1, 500),
  offset: queryNumber(0, 2147483647),
});
