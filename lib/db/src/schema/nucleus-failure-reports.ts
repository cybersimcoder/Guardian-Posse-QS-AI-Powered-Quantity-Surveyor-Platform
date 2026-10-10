import { pgTable, text, uuid, timestamp, jsonb, primaryKey } from "drizzle-orm/pg-core";

/** Operational metadata only; never raw telemetry, tokens or PCM approval. */
export const nucleusFailureReports = pgTable("nucleus_failure_reports", {
  ownerKey: text("owner_key").notNull(),
  id: uuid("id").notNull(),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  document: jsonb("document").notNull(),
}, table => [primaryKey({ columns: [table.ownerKey, table.id] })]);
