import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/** Durable, owner-scoped work area; immutable evidence is held in child tables. */
export const governanceReportWorkspacesTable = pgTable("governance_report_workspaces", {
  id: text("id").primaryKey(),
  ownerEmail: text("owner_email").notNull(),
  title: text("title").notNull(),
  reportType: text("report_type").notNull(),
  approvalState: text("approval_state").notNull().default("DRAFT"),
  documentInput: jsonb("document_input").notNull(),
  findings: jsonb("findings").notNull(),
  evidenceReferences: jsonb("evidence_references").notNull(),
  latestRevision: integer("latest_revision").notNull().default(0),
  archived: boolean("archived").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  ownerArchivedIdx: index("governance_report_workspaces_owner_archived_idx").on(t.ownerEmail, t.archived),
}));

export const governanceReportRevisionsTable = pgTable("governance_report_revisions", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull().references(() => governanceReportWorkspacesTable.id, { onDelete: "cascade" }),
  revisionNumber: integer("revision_number").notNull(),
  inputSnapshot: jsonb("input_snapshot").notNull(),
  htmlSha256: text("html_sha256").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  workspaceRevisionUnique: uniqueIndex("governance_report_revisions_workspace_number_uq").on(t.workspaceId, t.revisionNumber),
  workspaceIdx: index("governance_report_revisions_workspace_idx").on(t.workspaceId),
}));

export const governanceReportReviewsTable = pgTable("governance_report_reviews", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull().references(() => governanceReportWorkspacesTable.id, { onDelete: "cascade" }),
  decision: text("decision").notNull(),
  rationale: text("rationale").notNull(),
  actor: text("actor").notNull(),
  explicitHumanAttestation: boolean("explicit_human_attestation").notNull().default(false),
  approvalDate: timestamp("approval_date", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  workspaceIdx: index("governance_report_reviews_workspace_idx").on(t.workspaceId),
}));

export const governanceReportPostureImportsTable = pgTable("governance_report_posture_imports", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull().references(() => governanceReportWorkspacesTable.id, { onDelete: "cascade" }),
  framework: text("framework").notNull(),
  sourceRoute: text("source_route").notNull(),
  sourceHubId: text("source_hub_id"),
  capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
  sourceUpdatedAt: timestamp("source_updated_at", { withTimezone: true }),
  freshnessState: text("freshness_state").notNull(),
  payloadSha256: text("payload_sha256").notNull(),
  rawSnapshot: jsonb("raw_snapshot").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  workspaceIdx: index("governance_report_posture_imports_workspace_idx").on(t.workspaceId),
  payloadIdx: index("governance_report_posture_imports_payload_sha256_idx").on(t.payloadSha256),
}));