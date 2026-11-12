import { pgTable, text, uuid, jsonb, timestamp, primaryKey } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
export const rtosTimingReceiptsTable = pgTable("rtos_timing_receipts", {
  environment: text("environment").notNull(),
  sourceId: text("source_id").notNull(),
  runId: uuid("run_id").notNull(),
  receipt: jsonb("receipt").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [primaryKey({ name: "rtos_timing_receipts_pkey", columns: [table.environment, table.sourceId, table.runId] })]);
export const insertRtosTimingReceiptSchema = createInsertSchema(rtosTimingReceiptsTable);
export type RtosTimingReceipt = typeof rtosTimingReceiptsTable.$inferSelect;
