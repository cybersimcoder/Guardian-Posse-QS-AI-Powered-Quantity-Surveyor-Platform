import { pgTable, text, integer, bigserial, jsonb, timestamp, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
export const auditClockObservationsTable = pgTable("gp_audit_clock_observations", {
  id: text("id").primaryKey(), ownerEmail: text("owner_email").notNull(),
  sequence: bigserial("sequence", { mode: "number" }).unique(),
  digest: text("digest").notNull(), observation: jsonb("observation").notNull(),
  auditEventId: integer("audit_event_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, t => [index("gp_audit_clock_owner_created_idx").on(t.ownerEmail, t.createdAt)]);
export const insertAuditClockObservationSchema = createInsertSchema(auditClockObservationsTable).omit({ createdAt: true });
export type InsertAuditClockObservation = z.infer<typeof insertAuditClockObservationSchema>;
export type AuditClockObservationRow = typeof auditClockObservationsTable.$inferSelect;
