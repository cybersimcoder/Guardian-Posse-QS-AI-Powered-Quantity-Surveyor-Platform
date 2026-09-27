import { integer, pgTable, serial, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";
import { projectsTable } from "./projects";

/**
 * An explicit OTComply destination for each project. A project may not inherit
 * a client from deployment-wide configuration because that would permit
 * cross-project evidence disclosure.
 */
export const otcomplyProjectBindingsTable = pgTable("otcomply_project_bindings", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  clientId: varchar("client_id", { length: 128 }).notNull(),
  updatedBy: text("updated_by").notNull(),
  // Set atomically when a handoff starts. Admin remaps use WHERE locked_at IS
  // NULL, so sender and remapper updates serialize on this row.
  lockedAt: timestamp("locked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  projectUnique: uniqueIndex("otcomply_project_bindings_project_unique").on(t.projectId),
}));