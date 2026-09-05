/**
 * Enterprise AI Agent Activity Ledger.
 *
 * This is intentionally independent from product-specific audit tables.  It
 * stores only commitments and opaque references: callers must never persist
 * prompt, document, input, output, or result content in this ledger.
 */
import {
  bigint, boolean, index, integer, jsonb, pgEnum, pgTable, serial, text,
  timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { projectsTable } from "./projects";

export const aiLedgerIngestionMode = pgEnum("ai_ledger_ingestion_mode", [
  "GATEWAY", "WEBHOOK", "AUDIT_EXPORT", "INTERNAL",
]);
export const aiLedgerActionType = pgEnum("ai_ledger_action_type", [
  "RUN_STARTED", "PROMPT_SUBMITTED", "DOCUMENT_ACCESSED", "TOOL_CALLED",
  "API_CALLED", "POLICY_DECISION", "APPROVAL_REQUESTED", "APPROVAL_GRANTED",
  "OUTPUT_PRODUCED", "ERROR", "RUN_COMPLETED",
]);
export const aiLedgerObservability = pgEnum("ai_ledger_observability", [
  "GATEWAY_OBSERVED", "VENDOR_REPORTED", "IMPORT_REPORTED",
  "INTERNAL_OBSERVED", "NOT_PROVIDED",
]);

/** Pinned, public-only signing identity for an enrolled activity source. */
export const aiLedgerSourcesTable = pgTable("ai_ledger_sources", {
  id: serial("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  projectId: integer("project_id").notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  sourceId: text("source_id").notNull(),
  vendor: text("vendor").notNull(),
  product: text("product").notNull(),
  ingestionMode: aiLedgerIngestionMode("ingestion_mode").notNull(),
  keyId: text("key_id").notNull(),
  /** Ed25519 SPKI PEM or base64 DER public material; never a private key. */
  publicKey: text("public_key").notNull(),
  publicKeyFingerprint: text("public_key_fingerprint").notNull(),
  active: boolean("active").notNull().default(true),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  enrolledBy: text("enrolled_by").notNull(),
  enrolledAt: timestamp("enrolled_at", { withTimezone: true }).notNull().defaultNow(),
}, t => ({
  sourceKeyUnique: uniqueIndex("ai_ledger_source_key_unique")
    .on(t.tenantId, t.projectId, t.sourceId, t.keyId),
  sourceLookup: index("ai_ledger_source_lookup_idx")
    .on(t.tenantId, t.projectId, t.sourceId),
}));

/**
 * Append-only, content-free event records.  `canonicalPreimage` is the
 * canonical metadata/commitment representation signed by a source and must
 * not contain original content.
 */
export const aiActionEventsTable = pgTable("ai_action_events", {
  id: serial("id").primaryKey(),
  eventId: uuid("event_id").notNull(),
  runId: uuid("run_id").notNull(),
  actionId: uuid("action_id").notNull(),
  correlationId: uuid("correlation_id"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  tenantId: text("tenant_id").notNull(),
  projectId: integer("project_id").notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  sourceId: text("source_id").notNull(),
  vendor: text("vendor").notNull(),
  product: text("product").notNull(),
  initiatingUserId: text("initiating_user_id"),
  initiatingAgentId: text("initiating_agent_id"),
  provider: text("provider"),
  model: text("model"),
  modelVersion: text("model_version"),
  actionType: aiLedgerActionType("action_type").notNull(),
  purpose: text("purpose"),
  classification: text("classification"),
  policyDecision: text("policy_decision"),
  policyMetadata: jsonb("policy_metadata"),
  approvalId: text("approval_id"),
  approvalMetadata: jsonb("approval_metadata"),
  targetRef: text("target_ref"),
  toolRef: text("tool_ref"),
  apiRef: text("api_ref"),
  documentRef: text("document_ref"),
  promptSha256: text("prompt_sha256"),
  promptBytes: bigint("prompt_bytes", { mode: "number" }),
  inputSha256: text("input_sha256"),
  inputBytes: bigint("input_bytes", { mode: "number" }),
  outputSha256: text("output_sha256"),
  outputBytes: bigint("output_bytes", { mode: "number" }),
  resultSha256: text("result_sha256"),
  resultBytes: bigint("result_bytes", { mode: "number" }),
  status: text("status"),
  latencyMs: integer("latency_ms"),
  errorCode: text("error_code"),
  observability: aiLedgerObservability("observability").notNull(),
  canonicalPreimage: text("canonical_preimage").notNull(),
  canonicalDigest: text("canonical_digest").notNull(),
  predecessorHash: text("predecessor_hash"),
  chainHash: text("chain_hash").notNull(),
  signature: text("signature"),
  keyId: text("key_id"),
  /** Explicit limitations/omissions supplied by the reporting source. */
  coverageLimitations: jsonb("coverage_limitations").notNull().default([]),
  streamSequence: bigint("stream_sequence", { mode: "number" }),
}, t => ({
  eventUnique: uniqueIndex("ai_action_events_event_unique").on(t.eventId),
  sourceEventUnique: uniqueIndex("ai_action_events_source_event_unique")
    .on(t.tenantId, t.projectId, t.sourceId, t.eventId),
  streamSequenceUnique: uniqueIndex("ai_action_events_stream_sequence_unique")
    .on(t.tenantId, t.projectId, t.sourceId, t.streamSequence),
  projectOccurred: index("ai_action_events_project_occurred_idx")
    .on(t.tenantId, t.projectId, t.occurredAt),
  runTimeline: index("ai_action_events_run_timeline_idx")
    .on(t.tenantId, t.projectId, t.runId, t.occurredAt),
  filters: index("ai_action_events_filter_idx")
    .on(t.tenantId, t.projectId, t.vendor, t.model, t.actionType, t.status),
}));

/** Durable nonce/replay ledger for unauthenticated signed ingestion. */
export const aiLedgerIngestNoncesTable = pgTable("ai_ledger_ingest_nonces", {
  id: serial("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  projectId: integer("project_id").notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  sourceId: text("source_id").notNull(),
  keyId: text("key_id").notNull(),
  nonceSha256: text("nonce_sha256").notNull(),
  requestSha256: text("request_sha256").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }).notNull().defaultNow(),
}, t => ({
  nonceUnique: uniqueIndex("ai_ledger_ingest_nonce_unique")
    .on(t.tenantId, t.projectId, t.sourceId, t.keyId, t.nonceSha256),
  expiryIndex: index("ai_ledger_ingest_nonce_expiry_idx").on(t.expiresAt),
}));

/** Content-free route coverage counters maintained independently of event append. */
export const aiLedgerCoverageTable = pgTable("ai_ledger_coverage", {
  id: serial("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  projectId: integer("project_id").notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  sourceId: text("source_id").notNull(),
  route: text("route").notNull(),
  invocationCount: bigint("invocation_count", { mode: "number" }).notNull().default(0),
  scopedInvocationCount: bigint("scoped_invocation_count", { mode: "number" }).notNull().default(0),
  eventCount: bigint("event_count", { mode: "number" }).notNull().default(0),
  failedEventCount: bigint("failed_event_count", { mode: "number" }).notNull().default(0),
  lastInvocationAt: timestamp("last_invocation_at", { withTimezone: true }),
  lastEventAt: timestamp("last_event_at", { withTimezone: true }),
  lastErrorCode: text("last_error_code"),
}, t => ({
  coverageUnique: uniqueIndex("ai_ledger_coverage_unique").on(t.tenantId, t.projectId, t.sourceId, t.route),
}));

export type AiLedgerSource = typeof aiLedgerSourcesTable.$inferSelect;
export type AiActionEvent = typeof aiActionEventsTable.$inferSelect;
export type AiLedgerCoverage = typeof aiLedgerCoverageTable.$inferSelect;