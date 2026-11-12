import { pgTable, text, jsonb, timestamp, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
export const radiologicalEvidenceRunsTable = pgTable("gp_radiological_evidence_runs", {
  id: text("id").primaryKey(),
  ownerEmail: text("owner_email").notNull(),
  run: jsonb("run").notNull(),
  digest: text("digest").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, t => [index("gp_rad_evidence_owner_created_idx").on(t.ownerEmail, t.createdAt)]);
export const insertRadiologicalEvidenceRunSchema = createInsertSchema(radiologicalEvidenceRunsTable);
export type RadiologicalEvidenceRunRow = typeof radiologicalEvidenceRunsTable.$inferSelect;
