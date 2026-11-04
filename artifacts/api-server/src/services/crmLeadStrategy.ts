import { z } from "zod/v4";

const note = z.string().trim().max(12000);
/** Operator metadata, not certification, buying authority or a completed action. */
export const crmLeadStrategyInput = z.object({
  priority: z.enum(["A", "B", "C", "unrated"]),
  priorityRationale: note,
  relationshipType: z.enum(["unclassified", "buyer", "channel_partner", "technical_champion", "adviser", "guidance_contact", "other"]),
  engagementStrategy: note,
  followUpPlan: note,
  companyCoordinationNotes: note,
  verificationFlags: z.array(z.string().trim().min(1).max(2000)).max(50),
  source: z.string().trim().max(3000),
}).strict();
export type CrmLeadStrategy = z.infer<typeof crmLeadStrategyInput>;

export const crmStrategySourceEntryInput = z.object({
  id: z.string().min(1).max(100),
  rank: z.number().int().min(1).max(47).nullable(),
  name: z.string().min(1).max(1000),
  company: z.string().max(2000),
  title: z.string().max(2000),
  email: z.string().email().max(320).nullable(),
  disposition: z.enum(["included", "excluded"]),
  exclusionReason: z.string().max(4000),
  proposedStrategy: crmLeadStrategyInput,
}).strict();
export type CrmStrategySourceEntry = z.infer<typeof crmStrategySourceEntryInput>;

type MatchContact = {
  id: number; firstName: string; lastName: string; email: string | null;
};
const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
/** Match suggestions only. Names never establish identity or perform a merge. */
export function reviewStrategyEntries<T extends MatchContact>(entries: CrmStrategySourceEntry[], contacts: T[]) {
  return entries.map(entry => {
    const emailMatches = entry.email
      ? contacts.filter(c => c.email && normalize(c.email) === normalize(entry.email!)) : [];
    const nameMatches = contacts.filter(c => normalize(`${c.firstName} ${c.lastName}`) === normalize(entry.name));
    const candidates = emailMatches.length ? emailMatches : nameMatches;
    const matchStatus = candidates.length > 1 ? "ambiguous" : emailMatches.length === 1
      ? "matched" : nameMatches.length === 1 ? "suggested" : "unmatched";
    return { ...entry, matchStatus, candidates };
  });
}
