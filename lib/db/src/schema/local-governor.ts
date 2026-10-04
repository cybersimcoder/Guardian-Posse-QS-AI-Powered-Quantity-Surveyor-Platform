import { pgTable, serial, integer, uuid, text, timestamp, jsonb, uniqueIndex, index } from "drizzle-orm/pg-core";
import { platformUsersTable } from "./platform-users";

/** Separate namespace: these IDs never identify qs_projects/Clerk projects. */
export const localGovernorProjectsTable = pgTable("guardian_local_projects", {
  id: serial("id").primaryKey(),
  ownerUserId: uuid("owner_user_id").notNull().references(() => platformUsersTable.id),
  name: text("name").notNull(),
  requestId: uuid("request_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  requestUnique: uniqueIndex("guardian_local_project_request_unique").on(t.ownerUserId, t.requestId),
  ownerIndex: index("guardian_local_project_owner_idx").on(t.ownerUserId),
}));
export const localGovernorReceiptsTable = pgTable("guardian_local_governor_receipts", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => localGovernorProjectsTable.id),
  sequence: integer("sequence").notNull(),
  receipt: jsonb("receipt").notNull(),
  preimage: text("preimage").notNull(),
}, t => ({
  streamSequence: uniqueIndex("guardian_local_receipt_sequence_unique").on(t.projectId, t.sequence),
}));