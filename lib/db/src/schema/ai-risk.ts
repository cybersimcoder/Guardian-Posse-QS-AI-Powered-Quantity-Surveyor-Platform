import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const aiRiskRegisterTable = pgTable("ai_risk_register", {
  id: serial("id").primaryKey(),
  riskId: text("risk_id").notNull(),
  category: text("category").notNull(),
  description: text("description").notNull(),
  businessImpact: text("business_impact"),
  likelihood: integer("likelihood").notNull().default(3),
  impact: integer("impact").notNull().default(3),
  existingControls: text("existing_controls"),
  controlEffectiveness: text("control_effectiveness").notNull().default("Medium"),
  residualLikelihood: integer("residual_likelihood").notNull().default(2),
  residualImpact: integer("residual_impact").notNull().default(2),
  riskOwner: text("risk_owner"),
  riskTreatment: text("risk_treatment").notNull().default("Mitigate"),
  reviewFrequency: text("review_frequency").notNull().default("Quarterly"),
  supportingEvidence: text("supporting_evidence"),
  deploymentContext: text("deployment_context"),
  status: text("status").notNull().default("Open"),
  lastReviewedAt: timestamp("last_reviewed_at"),
  ownerEmail: text("owner_email").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertAiRiskSchema = createInsertSchema(aiRiskRegisterTable).omit({
  id: true, createdAt: true, updatedAt: true,
});
export type InsertAiRisk = z.infer<typeof insertAiRiskSchema>;
export type AiRisk = typeof aiRiskRegisterTable.$inferSelect;
