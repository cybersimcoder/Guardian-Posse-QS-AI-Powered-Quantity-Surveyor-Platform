import { pgTable, serial, text, integer, jsonb, timestamp, date, index, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { recruitingContactsTable, recruitingResumesTable } from "./recruiting";

export const recruitingStaffedEmployeesTable = pgTable("recruiting_staffed_employees", {
  id: serial("id").primaryKey(),
  ownerKey: text("owner_key").notNull(),
  contactId: integer("contact_id").notNull().references(() => recruitingContactsTable.id),
  clientName: text("client_name").notNull().default(""),
  roleTitle: text("role_title").notNull().default(""),
  location: text("location").notNull().default(""),
  startDate: date("start_date", { mode: "string" }),
  endDate: date("end_date", { mode: "string" }),
  status: text("status").notNull().default("needs_review"),
  notes: text("notes").notNull().default(""),
  preferredResumeId: integer("preferred_resume_id").references(() => recruitingResumesTable.id, { onDelete: "set null" }),
  version: integer("version").notNull().default(1),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  ownerIndex: index("recruiting_staffed_owner_index").on(t.ownerKey, t.updatedAt),
  personIndex: index("recruiting_staffed_person_index").on(t.ownerKey, t.contactId),
  statusCheck: check("recruiting_staffed_status_check", sql`${t.status} IN ('active','available','ended','needs_review')`),
  dateCheck: check("recruiting_staffed_dates_check", sql`${t.endDate} IS NULL OR ${t.startDate} IS NULL OR ${t.endDate} >= ${t.startDate}`),
}));
export const recruitingStaffedEventsTable = pgTable("recruiting_staffed_events", {
  id: serial("id").primaryKey(),
  employeeId: integer("employee_id").notNull().references(() => recruitingStaffedEmployeesTable.id),
  ownerKey: text("owner_key").notNull(),
  kind: text("kind").notNull(),
  before: jsonb("before"),
  after: jsonb("after").notNull(),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  historyIndex: index("recruiting_staffed_history_index").on(t.ownerKey, t.employeeId, t.id),
}));
export const insertStaffedEmployeeSchema = createInsertSchema(recruitingStaffedEmployeesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type StaffedEmployeeRow = typeof recruitingStaffedEmployeesTable.$inferSelect;
