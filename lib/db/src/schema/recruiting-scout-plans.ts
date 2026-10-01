import { index, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const recruitingScoutPrioritiesTable = pgTable("recruiting_scout_priorities", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerEmail: text("owner_email").notNull(),
  scoutId: integer("scout_id").notNull(),
  contactId: integer("contact_id").notNull(),
  evidenceHash: text("evidence_hash").notNull(),
  custodyHash: text("custody_hash").notNull(),
  sourcesJson: jsonb("sources_json").notNull().default([]),
  decision: text("decision"),
  decisionActor: text("decision_actor"),
  decisionAt: timestamp("decision_at", { withTimezone: true }),
  decisionEvidenceHash: text("decision_evidence_hash"),
  decisionCustodyHash: text("decision_custody_hash"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  ownerScoutContactUnique: uniqueIndex("recruiting_scout_priorities_owner_scout_contact_uq")
    .on(table.ownerEmail, table.scoutId, table.contactId),
  ownerIdx: index("recruiting_scout_priorities_owner_idx").on(table.ownerEmail),
}));

export const recruitingCandidatePlansTable = pgTable("recruiting_candidate_plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerEmail: text("owner_email").notNull(),
  priorityId: uuid("priority_id").notNull().references(() => recruitingScoutPrioritiesTable.id, { onDelete: "cascade" }),
  scoutId: integer("scout_id").notNull(),
  contactId: integer("contact_id").notNull(),
  generation: integer("generation").notNull(),
  revision: integer("revision").notNull().default(1),
  // Kept as a revision alias during the UI contract transition.
  version: integer("version").notNull().default(1),
  status: text("status").notNull().default("proposed"),
  rationale: text("rationale").notNull(),
  planJson: jsonb("plan_json").notNull(),
  promptVersion: text("prompt_version").notNull(),
  evidenceHash: text("evidence_hash").notNull(),
  custodyHash: text("custody_hash").notNull(),
  provider: text("provider").notNull(),
  model: text("model").notNull(),
  decision: text("decision"),
  decisionActor: text("decision_actor"),
  decisionAt: timestamp("decision_at", { withTimezone: true }),
  decisionRevision: integer("decision_revision"),
  decisionVersion: integer("decision_version"),
  decisionEvidenceHash: text("decision_evidence_hash"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  ownerCandidateIdx: index("recruiting_candidate_plans_owner_candidate_idx").on(table.ownerEmail, table.contactId, table.scoutId),
  priorityIdx: index("recruiting_candidate_plans_priority_idx").on(table.priorityId),
  priorityGenerationUnique: uniqueIndex("recruiting_candidate_plans_priority_generation_uq")
    .on(table.ownerEmail, table.priorityId, table.generation),
}));

export const recruitingPipelineStageEventsTable = pgTable("recruiting_pipeline_stage_events", {
  id: serial("id").primaryKey(),
  ownerEmail: text("owner_email").notNull(),
  contactId: integer("contact_id").notNull(),
  pipelineId: integer("pipeline_id").notNull(),
  fromStage: text("from_stage"),
  toStage: text("to_stage").notNull(),
  actor: text("actor").notNull(),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  sourceRef: text("source_ref"),
}, (table) => ({
  ownerContactTimeIdx: index("recruiting_pipeline_stage_events_owner_contact_time_idx")
    .on(table.ownerEmail, table.contactId, table.occurredAt),
}));