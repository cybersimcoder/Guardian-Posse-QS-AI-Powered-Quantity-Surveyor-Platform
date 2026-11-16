import { pgTable, serial, integer, text, timestamp, jsonb, boolean, uniqueIndex, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { projectsTable } from "./projects";

export const guardianAgentsTable = pgTable("guardian_governor_agents", {
  id: serial("id").primaryKey(), projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "restrict" }),
  agentId: text("agent_id").notNull(), status: text("status").notNull().default("active"), metadata: jsonb("metadata"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(), revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (t) => ({ scopeId: uniqueIndex("guardian_agent_scope_id").on(t.projectId, t.agentId) }));
export const guardianToolsTable = pgTable("guardian_governor_tools", {
  id: serial("id").primaryKey(), projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "restrict" }),
  toolId: text("tool_id").notNull(), actionScopes: text("action_scopes").array().notNull(), status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(), revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (t) => ({ scopeId: uniqueIndex("guardian_tool_scope_id").on(t.projectId, t.toolId) }));
export const guardianPoliciesTable = pgTable("guardian_governor_policies", {
  id: serial("id").primaryKey(), projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "restrict" }),
  version: integer("version").notNull(), digest: text("digest").notNull(), document: jsonb("document").notNull(), enabled: boolean("enabled").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ scopeVersion: uniqueIndex("guardian_policy_scope_version").on(t.projectId, t.version), projectIdx: index("guardian_policy_project_idx").on(t.projectId) }));
export const guardianProposalsTable = pgTable("guardian_governor_proposals", {
  id: serial("id").primaryKey(), projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "restrict" }),
  proposalId: text("proposal_id").notNull(), agentId: text("agent_id").notNull(), toolId: text("tool_id").notNull(), action: text("action").notNull(),
  payload: jsonb("payload").notNull(), payloadHash: text("payload_hash").notNull(), policyDigest: text("policy_digest").notNull(), policyVersion: integer("policy_version").notNull(),
  approvalRequired: boolean("approval_required").notNull(), state: text("state").notNull().default("pending"), resultJson: jsonb("result_json"),
  executionReceiptId: integer("execution_receipt_id"), executionReceiptHash: text("execution_receipt_hash"), executingAt: timestamp("executing_at", { withTimezone: true }),
  leaseId: text("lease_id").notNull(), leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ proposalUnique: uniqueIndex("guardian_proposal_scope_id").on(t.projectId, t.proposalId), projectIdx: index("guardian_proposal_project_idx").on(t.projectId) }));
export const guardianApprovalsTable = pgTable("guardian_governor_approvals", {
  id: serial("id").primaryKey(), projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "restrict" }),
  proposalId: text("proposal_id").notNull(), agentId: text("agent_id").notNull(), toolId: text("tool_id").notNull(), action: text("action").notNull(),
  payloadHash: text("payload_hash").notNull(), policyDigest: text("policy_digest").notNull(), policyVersion: integer("policy_version").notNull(), receiptId: integer("receipt_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ proposalUnique: uniqueIndex("guardian_approval_proposal").on(t.projectId, t.proposalId) }));
/**
 * First-class Governor evidence.  Unlike the legacy audit projection this row is
 * written in the mutation transaction, so a successful state change can never
 * commit without its corresponding receipt.
 */
export const guardianGovernorReceiptsTable = pgTable("guardian_governor_receipts", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "restrict" }),
  sequence: integer("sequence").notNull(),
  eventType: text("event_type").notNull(),
  outcome: text("outcome").notNull(),
  proposalId: text("proposal_id"),
  agentId: text("agent_id"),
  toolId: text("tool_id"),
  action: text("action"),
  payloadHash: text("payload_hash"),
  policyVersion: integer("policy_version"),
  policyDigest: text("policy_digest"),
  actor: text("actor").notNull(),
  detail: jsonb("detail").notNull(),
  predecessorHash: text("predecessor_hash").notNull(),
  receiptHash: text("receipt_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  projectSequence: uniqueIndex("guardian_receipt_project_sequence").on(t.projectId, t.sequence),
  projectReceipt: uniqueIndex("guardian_receipt_project_hash").on(t.projectId, t.receiptHash),
  projectIdx: index("guardian_receipt_project_idx").on(t.projectId),
}));
export const insertGuardianAgentSchema = createInsertSchema(guardianAgentsTable).omit({ id: true, createdAt: true });
export type GuardianAgent = typeof guardianAgentsTable.$inferSelect;
export type GuardianTool = typeof guardianToolsTable.$inferSelect;
export type GuardianPolicy = typeof guardianPoliciesTable.$inferSelect;
export type GuardianApproval = typeof guardianApprovalsTable.$inferSelect;
export type GuardianProposal = typeof guardianProposalsTable.$inferSelect;
export type GuardianGovernorReceipt = typeof guardianGovernorReceiptsTable.$inferSelect;
export type InsertGuardianAgent = z.infer<typeof insertGuardianAgentSchema>;