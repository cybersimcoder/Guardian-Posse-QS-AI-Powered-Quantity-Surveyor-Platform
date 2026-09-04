import {
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/** Hashed machine credentials. `tokenSha256` is deliberately the only token material persisted. */
export const geospatialGovernanceServiceClientsTable = pgTable("geospatial_governance_service_clients", {
  clientId: uuid("client_id").primaryKey(),
  name: text("name").notNull(),
  tenantId: text("tenant_id").notNull(),
  tokenSha256: text("token_sha256").notNull(),
  keyId: text("key_id").notNull(),
  allowedProjectIds: jsonb("allowed_project_ids").notNull(),
  scopes: jsonb("scopes").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  rotatedAt: timestamp("rotated_at", { withTimezone: true }),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  keyIdUnique: uniqueIndex("geospatial_governance_clients_key_id_uq").on(t.keyId),
  tenantIndex: index("geospatial_governance_clients_tenant_idx").on(t.tenantId),
}));

/** A nonce is consumed before processing, so signature replay races fail atomically. */
export const geospatialGovernanceUsedNoncesTable = pgTable("geospatial_governance_used_nonces", {
  keyId: text("key_id").notNull(),
  nonce: text("nonce").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  pk: primaryKey({ columns: [t.keyId, t.nonce], name: "geospatial_governance_used_nonces_pk" }),
  expiryIndex: index("geospatial_governance_used_nonces_expiry_idx").on(t.expiresAt),
}));

/** Metadata-only event envelope: no geometry or binary body is retained. */
export const geospatialGovernanceEventsTable = pgTable("geospatial_governance_events", {
  eventId: uuid("event_id").primaryKey(),
  clientId: uuid("client_id").notNull().references(() => geospatialGovernanceServiceClientsTable.clientId),
  tenantId: text("tenant_id").notNull(),
  projectId: text("project_id").notNull(),
  eventType: text("event_type").notNull(),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
  payloadSha256: text("payload_sha256").notNull(),
  envelope: jsonb("envelope").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  tenantClientEventUnique: uniqueIndex("geospatial_governance_events_tenant_client_event_uq").on(t.tenantId, t.clientId, t.eventId),
  tenantProjectReceivedIndex: index("geospatial_governance_events_tenant_project_received_idx").on(t.tenantId, t.projectId, t.receivedAt),
}));

/** Append-only receipt chain, serialized by an advisory lock in the ingestion route. */
export const geospatialGovernanceReceiptsTable = pgTable("geospatial_governance_receipts", {
  receiptId: uuid("receipt_id").primaryKey(),
  eventId: uuid("event_id").notNull().references(() => geospatialGovernanceEventsTable.eventId),
  tenantId: text("tenant_id").notNull(),
  projectId: text("project_id").notNull(),
  subjectKey: text("subject_key").notNull(),
  payloadSha256: text("payload_sha256").notNull(),
  predecessorHash: text("predecessor_hash"),
  hash: text("hash").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  eventUnique: uniqueIndex("geospatial_governance_receipts_event_uq").on(t.eventId),
  chainIndex: index("geospatial_governance_receipts_chain_idx").on(t.tenantId, t.projectId, t.subjectKey, t.receivedAt),
}));

/** Immutable codec integrity request metadata; source and compressed payload bytes are never persisted. */
export const geospatialGovernanceCodecReceiptsTable = pgTable("geospatial_governance_codec_receipts", {
  receiptId: uuid("receipt_id").primaryKey(),
  clientId: uuid("client_id").notNull().references(() => geospatialGovernanceServiceClientsTable.clientId),
  requestId: uuid("request_id").notNull(),
  tenantId: text("tenant_id").notNull(),
  projectId: text("project_id").notNull(),
  requestSha256: text("request_sha256").notNull(),
  sourceSha256: text("source_sha256").notNull(),
  compressedSha256: text("compressed_sha256").notNull(),
  decodedSha256: text("decoded_sha256").notNull(),
  metadata: jsonb("metadata").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  requestUnique: uniqueIndex("geospatial_governance_codec_request_uq").on(t.tenantId, t.clientId, t.requestId),
  tenantProjectIndex: index("geospatial_governance_codec_tenant_project_idx").on(t.tenantId, t.projectId, t.receivedAt),
}));

/** SpiderClaw's metadata-only CPWEAEO delivery claim; never a content transport or compliance decision. */
export const geospatialGovernanceDeliveriesTable = pgTable("geospatial_governance_deliveries", {
  deliveryId: uuid("delivery_id").primaryKey(),
  eventId: uuid("event_id").notNull().references(() => geospatialGovernanceEventsTable.eventId),
  receiptId: uuid("receipt_id").notNull().references(() => geospatialGovernanceReceiptsTable.receiptId),
  clientId: uuid("client_id").notNull().references(() => geospatialGovernanceServiceClientsTable.clientId),
  tenantId: text("tenant_id").notNull(),
  projectId: text("project_id").notNull(),
  idempotencyKey: text("idempotency_key").notNull(),
  requestSha256: text("request_sha256").notNull(),
  receiptHash: text("receipt_hash").notNull(),
  codecReceiptId: uuid("codec_receipt_id").references(() => geospatialGovernanceCodecReceiptsTable.receiptId),
  codecReceiptHash: text("codec_receipt_hash"),
  governanceActionRowId: integer("governance_action_row_id"),
  status: text("status").notNull().default("ACCEPTED"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  tenantClientIdempotencyUnique: uniqueIndex("geospatial_governance_deliveries_tenant_client_idempotency_uq").on(t.tenantId, t.clientId, t.idempotencyKey),
  tenantProjectDeliveryUnique: uniqueIndex("geospatial_governance_deliveries_tenant_project_delivery_uq").on(t.tenantId, t.projectId, t.deliveryId),
  statusIndex: index("geospatial_governance_deliveries_status_idx").on(t.tenantId, t.projectId, t.status, t.acceptedAt),
}));

export const frameworkNativeSourcesTable = pgTable("framework_native_sources", {
  sourceId: text("source_id").primaryKey(),
  status: text("status").notNull().default("CONNECTED_NO_EVIDENCE"),
  score: integer("score"),
  /** Only an explicitly operator-managed positive denominator permits a score. */
  catalogDenominator: integer("catalog_denominator").notNull().default(0),
  checkedAt: timestamp("checked_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Operator-provided references and digests only; uploaded evidence itself is never stored here. */
export const frameworkNativeSourceEvidenceTable = pgTable("framework_native_source_evidence", {
  id: uuid("id").primaryKey(),
  sourceId: text("source_id").notNull().references(() => frameworkNativeSourcesTable.sourceId),
  controlId: text("control_id").notNull(),
  requirementReference: text("requirement_reference").notNull(),
  evidenceId: text("evidence_id").notNull(),
  evidenceHash: text("evidence_hash").notNull(),
  sourceRoute: text("source_route").notNull(),
  capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
  reviewState: text("review_state").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  sourceIndex: index("framework_native_source_evidence_source_idx").on(t.sourceId),
  sourceEvidenceUnique: uniqueIndex("framework_native_source_evidence_uq").on(t.sourceId, t.evidenceId),
}));