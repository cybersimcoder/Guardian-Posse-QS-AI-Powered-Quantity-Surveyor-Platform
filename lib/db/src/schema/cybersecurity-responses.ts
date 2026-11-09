import { pgTable, text, uuid, jsonb, primaryKey, unique, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";

export const cybersecurityResponseRecordsTable = pgTable("cybersecurity_response_records", {
  environment: text("environment").notNull(),
  id: uuid("id").notNull(),
  observationId: uuid("observation_id").notNull(),
  ownerEmail: text("owner_email").notNull(),
  reviewerEmail: text("reviewer_email").notNull(),
  record: jsonb("record").notNull(),
}, t => [
  primaryKey({ columns: [t.environment, t.id] }),
  unique().on(t.environment, t.observationId),
  check("cybersecurity_response_records_check", sql`${t.ownerEmail} <> ${t.reviewerEmail}`),
]);
export const publicCybersecurityResponsesTable = pgTable("public_cybersecurity_responses", {
  environment: text("environment").notNull(),
  observationId: uuid("observation_id").notNull(),
  metadata: jsonb("metadata").notNull(),
}, t => [primaryKey({ columns: [t.environment, t.observationId] })]);
export const insertCybersecurityResponseSchema = createInsertSchema(cybersecurityResponseRecordsTable);
export const insertPublicCybersecurityResponseSchema = createInsertSchema(publicCybersecurityResponsesTable);
export type CybersecurityResponseRow = typeof cybersecurityResponseRecordsTable.$inferSelect;
export type PublicCybersecurityResponseRow = typeof publicCybersecurityResponsesTable.$inferSelect;
