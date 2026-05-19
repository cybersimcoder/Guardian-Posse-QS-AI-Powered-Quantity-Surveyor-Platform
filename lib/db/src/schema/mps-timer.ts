import { pgTable, serial, text, integer, timestamp, boolean, date, uniqueIndex } from "drizzle-orm/pg-core";

// ── MPS Time Tracker ─────────────────────────────────────────────────────────
// Standalone app: own users, own employees, own projects, own time entries.
// All tables prefixed `mps_` to avoid colliding with kojie-platform tables.

// Local mirror of the Clerk user — `id` holds the Clerk userId (e.g. `user_…`).
// passwordHash is kept nullable for legacy/seed rows but is no longer used:
// authentication is owned by Clerk, this table just stores app-level role +
// the link to mps_employees.
export const mpsUsersTable = pgTable("mps_users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  passwordHash: text("password_hash"),
  name: text("name").notNull(),
  role: text("role").notNull().default("employee"), // 'admin' | 'employee'
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  uniqEmail: uniqueIndex("mps_users_email_unique").on(t.email),
}));
export type MpsUser = typeof mpsUsersTable.$inferSelect;
export type InsertMpsUser = typeof mpsUsersTable.$inferInsert;

export const mpsEmployeesTable = pgTable("mps_employees", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => mpsUsersTable.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  email: text("email").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  uniqEmail: uniqueIndex("mps_employees_email_unique").on(t.email),
}));
export type MpsEmployee = typeof mpsEmployeesTable.$inferSelect;
export type InsertMpsEmployee = typeof mpsEmployeesTable.$inferInsert;

export const mpsProjectsTable = pgTable("mps_projects", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  completed: boolean("completed").notNull().default(false),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  uniqName: uniqueIndex("mps_projects_name_unique").on(t.name),
}));
export type MpsProject = typeof mpsProjectsTable.$inferSelect;
export type InsertMpsProject = typeof mpsProjectsTable.$inferInsert;

export const mpsTimeEntriesTable = pgTable("mps_time_entries", {
  id: serial("id").primaryKey(),
  employeeId: text("employee_id").notNull().references(() => mpsEmployeesTable.id, { onDelete: "cascade" }),
  projectId: integer("project_id").notNull().references(() => mpsProjectsTable.id, { onDelete: "cascade" }),
  // High-precision timing — stored as UTC timestamps. Math is done in seconds
  // on the server to avoid any floating-point drift from millisecond arithmetic
  // serialized through JSON.
  startTime: timestamp("start_time").notNull(),
  endTime: timestamp("end_time"),
  // Accumulated paid break (excluded from duration). When a timer is paused
  // mid-session, breakStartTime is set; on resume/stop the elapsed delta is
  // added to breakSeconds and breakStartTime cleared.
  breakSeconds: integer("break_seconds").notNull().default(0),
  breakStartTime: timestamp("break_start_time"),
  // Persisted on stop so reports don't recompute every fetch. Always equals
  // floor((endTime - startTime) / 1000) - breakSeconds, clamped at 0.
  durationSeconds: integer("duration_seconds"),
  notes: text("notes"),
  isActive: boolean("is_active").notNull().default(true),
  // Local calendar date the entry belongs to (employee's local day). Stored
  // separately because a session that crosses midnight UTC still belongs to
  // the day it was started in local time, and reports filter by day.
  date: date("date").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
export type MpsTimeEntry = typeof mpsTimeEntriesTable.$inferSelect;
export type InsertMpsTimeEntry = typeof mpsTimeEntriesTable.$inferInsert;
