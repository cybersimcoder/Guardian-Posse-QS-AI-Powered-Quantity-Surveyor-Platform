import { z } from "zod/v4";
import { and, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { crmContacts } from "@workspace/db";
import { crmContactAssigneeInput } from "./crmContactAssignees.js";
import { crmLeadStrategyInput } from "./crmLeadStrategy.js";

const stages = ["prospect", "qualified", "proposal", "negotiation", "closed_won", "closed_lost"] as const;
const postures = ["none", "l1", "l2", "l3"] as const;
const optionalText = (max: number) => z.string().trim().max(max).transform(value => value || null).optional();
export const crmContactUpdateInput = z.object({
  assignedTo: crmContactAssigneeInput,
  firstName: z.string().trim().min(1).max(200).optional(),
  lastName: z.string().trim().max(200).optional(),
  email: z.string().trim().max(320).refine(value => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "Email format is invalid")
    .transform(value => value || null).optional(),
  phone: optionalText(200),
  company: optionalText(1000),
  title: optionalText(1000),
  stage: z.enum(stages).optional(),
  cmmcPosture: z.enum(postures).optional(),
  tags: z.array(z.string().trim().min(1).max(200)).max(50).transform(tags => [...new Set(tags)]).optional(),
  notes: z.string().max(100000).transform(value => value || null).optional(),
  leadStrategy: crmLeadStrategyInput.nullable().optional(),
}).strict().refine(value => Object.keys(value).length > 0, "Supply at least one editable field");

export const crmContactSearchInput = z.object({
  search: z.string().trim().max(500).optional(),
  stage: z.enum(stages).optional(),
  cmmcPosture: z.enum(postures).optional(),
  company: z.string().trim().max(500).optional(),
  tag: z.string().trim().max(200).optional(),
});
const pattern = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;
export function crmContactSearchWhere(query: z.infer<typeof crmContactSearchInput>) {
  const conditions: Array<SQL | undefined> = [];
  if (query.stage) conditions.push(eq(crmContacts.stage, query.stage));
  if (query.cmmcPosture) conditions.push(eq(crmContacts.cmmcPosture, query.cmmcPosture));
  if (query.company) conditions.push(ilike(crmContacts.company, pattern(query.company)));
  const tagsLike = (value: string) => sql`EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(COALESCE(${crmContacts.tags}, '[]'::jsonb)) AS tag(value)
    WHERE tag.value ILIKE ${pattern(value)})`;
  if (query.tag) conditions.push(tagsLike(query.tag));
  if (query.search) {
    const search = pattern(query.search);
    conditions.push(or(
      ilike(crmContacts.firstName, search), ilike(crmContacts.lastName, search),
      sql`concat_ws(' ', ${crmContacts.firstName}, ${crmContacts.lastName}) ILIKE ${search}`,
      ilike(crmContacts.company, search), ilike(crmContacts.email, search),
      ilike(crmContacts.phone, search), ilike(crmContacts.title, search), tagsLike(query.search),
    ));
  }
  return and(...conditions);
}
