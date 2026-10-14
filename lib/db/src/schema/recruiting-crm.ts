import { pgTable, serial, integer, text, timestamp, jsonb, uniqueIndex, index, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { crmContacts } from "./crm";

// Source identity deliberately has no cascading FK: archiving/removing a
// recruiting source must not silently delete the shared relationship history.
export const crmCandidateBridges = pgTable("crm_candidate_bridges", {
  id: serial("id").primaryKey(),
  sourceOwnerEmail: text("source_owner_email").notNull(),
  sourceContactId: integer("source_contact_id").notNull(),
  crmContactId: integer("crm_contact_id").notNull().references(() => crmContacts.id),
  lifecycleStage: text("lifecycle_stage").notNull().default("active"),
  nextFollowUpAt: timestamp("next_follow_up_at", { withTimezone: true }),
  sharedBy: text("shared_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  sourceUnique: uniqueIndex("crm_candidate_bridge_source_unique").on(t.sourceOwnerEmail, t.sourceContactId),
  contactUnique: uniqueIndex("crm_candidate_bridge_contact_unique").on(t.crmContactId),
  stageCheck: check("crm_candidate_bridge_stage_check",
    sql`${t.lifecycleStage} IN ('active','placed','on_assignment','available','alumni','archived')`),
}));

export const crmCandidateEvents = pgTable("crm_candidate_events", {
  id: serial("id").primaryKey(),
  bridgeId: integer("bridge_id").notNull().references(() => crmCandidateBridges.id),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  notes: text("notes"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).defaultNow().notNull(),
  sourceType: text("source_type").notNull(),
  sourceId: text("source_id"),
  sourceVersion: text("source_version"),
  actorEmail: text("actor_email"),
  details: jsonb("details").notNull().default({}),
}, t => ({
  sourceUnique: uniqueIndex("crm_candidate_event_source_unique").on(t.bridgeId, t.sourceType, t.sourceId, t.sourceVersion),
  historyIndex: index("crm_candidate_event_history_index").on(t.bridgeId, t.id),
}));
