import { z } from "zod/v4";

export const crmOpportunityInput = z.object({
  title: z.string().trim().min(1).max(300),
  value: z.number().finite().min(0).max(1e12),
  stage: z.enum(["qualified", "proposal", "negotiation"]).default("qualified"),
  probability: z.number().finite().min(0).max(100).default(50),
  closeDate: z.iso.date(),
  description: z.string().max(20000).optional(),
}).strict();
export const opportunityEligibleStages = new Set(["qualified", "proposal", "negotiation", "closed_won"]);
