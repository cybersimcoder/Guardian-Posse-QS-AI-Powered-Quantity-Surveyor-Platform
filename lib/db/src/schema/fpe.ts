import {
  pgTable,
  serial,
  text,
  integer,
  real,
  timestamp,
  jsonb,
  boolean,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { projectsTable } from "./projects";

// ── Forward Plan Engine ────────────────────────────────────────────────────────

export const fpeProjects = pgTable("fpe_projects", {
  id: serial("id").primaryKey(),
  // FPE uses the same owner/admin access convention as QS projects. Existing
  // unowned records remain admin-only until an administrator assigns an owner.
  ownerEmail: text("owner_email"),
  name: text("name").notNull(),
  description: text("description"),
  dataDate: text("data_date"),          // ISO date string; schedule cutoff
  status: text("status").notNull().default("active"), // active | completed | archived
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const fpeUploadedFiles = pgTable("fpe_uploaded_files", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => fpeProjects.id, { onDelete: "cascade" }),
  filename: text("filename").notNull(),
  fileType: text("file_type").notNull(), // xer | p6xml | csv_schedule | csv_cost | excel | json | wbs
  parseStatus: text("parse_status").notNull().default("pending"), // pending | success | failed
  activitiesImported: integer("activities_imported"),
  parseError: text("parse_error"),
  parsedAt: timestamp("parsed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const fpeActivities = pgTable("fpe_activities", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => fpeProjects.id, { onDelete: "cascade" }),
  activityId: text("activity_id").notNull(),       // Original P6 activity ID
  wbsCode: text("wbs_code"),
  activityName: text("activity_name").notNull(),
  subproject: text("subproject"),
  plannedStart: text("planned_start"),             // ISO date strings
  plannedFinish: text("planned_finish"),
  actualStart: text("actual_start"),
  actualFinish: text("actual_finish"),
  originalDuration: real("original_duration"),     // days
  remainingDuration: real("remaining_duration"),
  percentComplete: real("percent_complete"),
  budgetedCost: real("budgeted_cost"),
  earnedValue: real("earned_value"),
  actualCost: real("actual_cost"),
  // PERT three-point estimates (set by user or inferred from duration)
  optimisticDuration: real("optimistic_duration"),
  mostLikelyDuration: real("most_likely_duration"),
  pessimisticDuration: real("pessimistic_duration"),
  riskLevel: text("risk_level"),                   // low | medium | high | critical
  predecessors: jsonb("predecessors").notNull().default([]),  // string[]
  successors: jsonb("successors").notNull().default([]),      // string[]
  totalFloat: real("total_float"),                 // days; negative = behind
  isCritical: boolean("is_critical").notNull().default(false),
  // Harvest provenance: 'manual' | 'harvested' | null
  dataSource: text("data_source"),
  // Pi node that submitted the harvest (null = manual entry)
  piNodeId: text("pi_node_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const fpeSimulations = pgTable("fpe_simulations", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => fpeProjects.id, { onDelete: "cascade" }),
  runCount: integer("run_count").notNull().default(10000),
  distributionType: text("distribution_type").notNull().default("pert_beta"),
  correlationFactor: real("correlation_factor").notNull().default(0.3),
  // Finish date percentiles (ISO date strings)
  p10FinishDate: text("p10_finish_date"),
  p50FinishDate: text("p50_finish_date"),
  p80FinishDate: text("p80_finish_date"),
  p90FinishDate: text("p90_finish_date"),
  // Cost percentiles
  p10TotalCost: real("p10_total_cost"),
  p50TotalCost: real("p50_total_cost"),
  p80TotalCost: real("p80_total_cost"),
  p90TotalCost: real("p90_total_cost"),
  meanDurationDays: real("mean_duration_days"),
  stdDevDays: real("std_dev_days"),
  // JSON blobs for charts
  completionDistribution: jsonb("completion_distribution").notNull().default([]),
  costDistribution: jsonb("cost_distribution").notNull().default([]),
  sCurveData: jsonb("s_curve_data").notNull().default([]),
  tornadoData: jsonb("tornado_data").notNull().default([]),
  runDurationMs: integer("run_duration_ms"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ── Regulation Training Packs ─────────────────────────────────────────────────
// A pack is a named bundle of regulation corpus entries for a specific domain.
// Installing a pack activates its corpus entries for AI Governer governance scans.
export const fpeRegulationPacks = pgTable("fpe_regulation_packs", {
  id: serial("id").primaryKey(),
  packId: text("pack_id").notNull().unique(),         // e.g. "doe-evms", "nrc-nuclear"
  domain: text("domain").notNull(),                   // nuclear-dd | doe | ot | cmmc | nrc
  name: text("name").notNull(),
  description: text("description"),
  version: text("version").notNull().default("1.0.0"),
  modelRecommended: text("model_recommended"),        // ollama model for this domain
  isInstalled: boolean("is_installed").notNull().default(false),
  installedAt: timestamp("installed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ── Regulation Corpus Entries ─────────────────────────────────────────────────
// Actual regulation text chunks stored locally. Loaded into the AI Governer
// prompt at scan time so the model can cite specific sections accurately.
export const fpeRegulationCorpus = pgTable("fpe_regulation_corpus", {
  id: serial("id").primaryKey(),
  packId: text("pack_id").notNull(),                  // FK to fpe_regulation_packs.pack_id
  framework: text("framework").notNull(),              // DOE-STD-7101 | ANSI-EIA-748 | NRC-IP-88100 etc.
  section: text("section").notNull(),                 // e.g. "C.1.2" or "Guideline 1"
  title: text("title").notNull(),
  content: text("content").notNull(),                 // The actual regulation text (200-600 words)
  domain: text("domain").notNull(),                   // nuclear-dd | doe | ot | cmmc | nrc
  keywords: jsonb("keywords").notNull().default([]),  // string[] — for keyword retrieval
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  index("fpe_regulation_corpus_pack_idx").on(t.packId),
  index("fpe_regulation_corpus_domain_idx").on(t.domain),
]);

// ── SovereignPi Node Registry ─────────────────────────────────────────────────
// Registered Pi nodes — first-boot registration, fleet listing, heartbeat.
export const fpePiNodes = pgTable("fpe_pi_nodes", {
  id: serial("id").primaryKey(),
  nodeId: text("node_id").notNull().unique(),         // UUID from /etc/machine-id
  // C2 authority is fail-closed: legacy nodes remain unscoped until a global
  // administrator explicitly assigns this immutable governance scope.
  projectId: integer("project_id").references(() => projectsTable.id, { onDelete: "set null" }),
  projectScopedAt: timestamp("project_scoped_at", { withTimezone: true }),
  projectScopedBy: text("project_scoped_by"),
  hostname: text("hostname"),
  tier: text("tier").notNull().default("home"),       // home | enterprise | ot | nuclear
  installedPackIds: jsonb("installed_pack_ids").notNull().default([]),  // string[]
  arcsId: text("arcs_id"),                            // ARCS certification ID
  firstBootAt: timestamp("first_boot_at").notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  osVersion: text("os_version"),
  crtaReceipt: text("crta_receipt"),                  // sealed registration receipt
  orchestrationCredentialHash: text("orchestration_credential_hash"),
  orchestrationCredentialCiphertext: text("orchestration_credential_ciphertext"),
  orchestrationCredentialVersion: integer("orchestration_credential_version").notNull().default(1),
  lastCommandSequence: integer("last_command_sequence").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  index("fpe_pi_nodes_last_seen_idx").on(t.lastSeenAt),
  index("fpe_pi_nodes_tier_idx").on(t.tier),
  index("fpe_pi_nodes_project_idx").on(t.projectId),
]);

// Compact, outbound-poll command channel for DHCP/NAT-connected Pis.
export const fpePiCommands = pgTable("fpe_pi_commands", {
  id: serial("id").primaryKey(),
  commandId: text("command_id").notNull().unique(),
  nodeId: text("node_id").notNull(),
  sequence: integer("sequence").notNull(),
  operation: text("operation").notNull(),
  parameters: jsonb("parameters").notNull().default({}),
  status: text("status").notNull().default("pending"),
  requestedBy: text("requested_by").notNull(),
  approvalReference: text("approval_reference").notNull(),
  proposalHash: text("proposal_hash"),
  commandHash: text("command_hash").notNull(),
  issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  leaseToken: text("lease_token"),
  leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
  acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
  resultSummary: text("result_summary"),
  resultHash: text("result_hash"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("fpe_pi_commands_node_status_idx").on(t.nodeId, t.status),
  index("fpe_pi_commands_expiry_idx").on(t.expiresAt),
  uniqueIndex("fpe_pi_commands_node_sequence_unique_idx").on(t.nodeId, t.sequence),
]);

// ── Governed FPE-HARVEST-Pi demo controls ────────────────────────────────────
// These records deliberately describe operator-approved *demo* state only. They
// are not a remote command channel and cannot mutate schedule, cost, OT, or
// plant-control data.
export const fpeHarvestDemoActions = pgTable("fpe_harvest_demo_actions", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => fpeProjects.id, { onDelete: "cascade" }),
  nodeId: text("node_id").notNull(),
  action: text("action").notNull(), // start_collection | pause_collection | request_sanitized_snapshot | run_governance_analysis
  status: text("status").notNull().default("pending"), // pending | approved | denied | expired
  requestedBy: text("requested_by").notNull(),
  requestReason: text("request_reason").notNull(),
  requestReceipt: text("request_receipt").notNull(),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  decidedBy: text("decided_by"),
  decision: text("decision"), // approved | denied
  decisionReason: text("decision_reason"),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  decisionReceipt: text("decision_receipt"),
}, (t) => [
  index("fpe_harvest_demo_actions_project_idx").on(t.projectId, t.requestedAt),
  index("fpe_harvest_demo_actions_node_idx").on(t.nodeId, t.status),
]);

// The payload contract is intentionally sanitized and advisory-only. Raw sensor
// data remains in the separately governed telemetry plane and is never copied
// into this project-controls evidence record.
export const fpeHarvestDemoSnapshots = pgTable("fpe_harvest_demo_snapshots", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => fpeProjects.id, { onDelete: "cascade" }),
  nodeId: text("node_id").notNull(),
  actionId: integer("action_id").notNull().references(() => fpeHarvestDemoActions.id, { onDelete: "cascade" }),
  sanitizedPayload: jsonb("sanitized_payload").notNull(),
  payloadHash: text("payload_hash").notNull(),
  receipt: text("receipt").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("fpe_harvest_demo_snapshots_project_idx").on(t.projectId, t.createdAt),
  index("fpe_harvest_demo_snapshots_action_idx").on(t.actionId),
]);
