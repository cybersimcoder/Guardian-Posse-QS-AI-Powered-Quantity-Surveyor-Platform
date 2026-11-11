import { pgTable, text, uuid, jsonb, timestamp, primaryKey, index, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
export const publicLandingObservationsTable = pgTable("public_landing_observations", {
  environment: text("environment").notNull(),
  id: uuid("id").notNull(),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
  event: jsonb("event").notNull(),
}, table => [primaryKey({ name: "public_landing_observations_pkey", columns: [table.environment, table.id] }),
  index("public_landing_observations_window").on(table.environment, table.occurredAt.desc()),
  check("public_landing_observations_environment_check", sql`${table.environment} IN ('sandbox','platform')`)]);
export const insertPublicLandingObservationSchema = createInsertSchema(publicLandingObservationsTable);
export type PublicLandingObservation = typeof publicLandingObservationsTable.$inferSelect;
