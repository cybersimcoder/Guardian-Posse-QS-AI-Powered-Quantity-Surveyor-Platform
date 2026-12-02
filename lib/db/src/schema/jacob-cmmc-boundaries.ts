import { pgTable, integer, text, jsonb, timestamp, primaryKey } from "drizzle-orm/pg-core";
import { projectsTable } from "./projects";

// Provision through the normal development/publish or offline schema setup.
// Request handlers require DML only and never create or repair their own table.
export const jacobCmmcBoundariesTable = pgTable("jacob_cmmc_boundaries", {
  projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  accountScope: text("account_scope").notNull(),
  state: jsonb("state").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [
  primaryKey({ name: "jacob_cmmc_boundaries_pkey", columns: [table.projectId, table.accountScope] }),
]);
