import { pgTable, text, jsonb, primaryKey } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
export const rtosTimingSourcesTable = pgTable("rtos_timing_sources", {
  environment: text("environment").notNull(),
  sourceId: text("source_id").notNull(),
  authorityKeyId: text("authority_key_id").notNull(),
  authorityPublicKey: text("authority_public_key").notNull(),
  approval: jsonb("approval").notNull(),
}, table => [primaryKey({ name: "rtos_timing_sources_pkey", columns: [table.environment, table.sourceId] })]);
export const insertRtosTimingSourceSchema = createInsertSchema(rtosTimingSourcesTable);
export type RtosTimingSource = typeof rtosTimingSourcesTable.$inferSelect;
