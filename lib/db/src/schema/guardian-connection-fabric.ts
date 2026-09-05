/**
 * Guardian Connection Fabric is a deliberately separate, reference-only
 * protocol store.  It contains public keys and signed protocol metadata only;
 * private signing material is never represented by this schema.
 */
import { boolean, index, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { projectsTable } from "./projects";

export const guardianPartnerKeysTable = pgTable("guardian_partner_keys", {
  id: serial("id").primaryKey(), tenantId: text("tenant_id").notNull(),
  partnerId: text("partner_id").notNull(), keyId: text("key_id").notNull(),
  publicKeyPem: text("public_key_pem").notNull(), fingerprint: text("fingerprint").notNull(),
  active: boolean("active").notNull().default(true), revokedAt: timestamp("revoked_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }), enrolledBy: text("enrolled_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => ({ keyUnique: uniqueIndex("guardian_partner_key_unique").on(t.tenantId, t.partnerId, t.keyId), partnerIndex: index("guardian_partner_key_partner_idx").on(t.partnerId, t.keyId) }));

export const guardianConnectionsTable = pgTable("guardian_connections", {
  id: serial("id").primaryKey(), tenantId: text("tenant_id").notNull(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  pilotId: text("pilot_id").notNull(), partnerId: text("partner_id").notNull(),
  state: text("state").notNull().default("DISCOVERED"), mode: text("mode").notNull().default("POLL"),
  pinnedManifestDigest: text("pinned_manifest_digest"), pinnedKeyFingerprint: text("pinned_key_fingerprint"),
  discoveryError: text("discovery_error"),
  lastDiscoveryAt: timestamp("last_discovery_at", { withTimezone: true }), lastSignedExchangeAt: timestamp("last_signed_exchange_at", { withTimezone: true }),
  lastAckAt: timestamp("last_ack_at", { withTimezone: true }), backlogCount: integer("backlog_count").notNull().default(0),
  pollingDelayMs: integer("polling_delay_ms"), keyId: text("key_id"), manifestDigest: text("manifest_digest"),
  manifest: jsonb("manifest"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(), updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => ({ connectionUnique: uniqueIndex("guardian_connection_scope_unique").on(t.tenantId, t.projectId, t.pilotId, t.partnerId), tenantIndex: index("guardian_connection_tenant_idx").on(t.tenantId, t.projectId) }));

export const guardianEnvelopesTable = pgTable("guardian_envelopes", {
  id: serial("id").primaryKey(), tenantId: text("tenant_id").notNull(), projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  pilotId: text("pilot_id").notNull(), direction: text("direction").notNull(), sender: text("sender").notNull(), recipient: text("recipient").notNull(),
  keyId: text("key_id").notNull(), messageId: text("message_id").notNull(), sequence: text("sequence").notNull(),
  purpose: text("purpose").notNull(), classification: text("classification").notNull(), payloadSha256: text("payload_sha256").notNull(),
  payloadByteCount: integer("payload_byte_count").notNull(), payloadReference: text("payload_reference").notNull(), manifestDigest: text("manifest_digest").notNull(),
  previousReceiptHash: text("previous_receipt_hash"), issuedAt: timestamp("issued_at", { withTimezone: true }).notNull(), expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  nonce: text("nonce").notNull(), signature: text("signature").notNull(), canonicalSha256: text("canonical_sha256").notNull(),
  canonicalPreimage: text("canonical_preimage").notNull().default(""), approvedBy: text("approved_by"), approvedAt: timestamp("approved_at", { withTimezone: true }),
  signedBy: text("signed_by"), signedAt: timestamp("signed_at", { withTimezone: true }), submittedAt: timestamp("submitted_at", { withTimezone: true }),
  submissionAttempts: integer("submission_attempts").notNull().default(0), submissionError: text("submission_error"),
  rejectedAt: timestamp("rejected_at", { withTimezone: true }), rejectionReason: text("rejection_reason"), expiredAt: timestamp("expired_at", { withTimezone: true }), revokedAt: timestamp("revoked_at", { withTimezone: true }),
  state: text("state").notNull(), originalMessageId: text("original_message_id"), leaseToken: text("lease_token"), leaseUntil: timestamp("lease_until", { withTimezone: true }),
  receivedAt: timestamp("received_at", { withTimezone: true }), evidenceProjectionId: text("evidence_projection_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(), updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => ({
  senderMessageUnique: uniqueIndex("guardian_envelope_sender_message_unique").on(t.sender, t.keyId, t.messageId),
  senderSequenceUnique: uniqueIndex("guardian_envelope_sender_sequence_unique").on(t.sender, t.keyId, t.sequence),
  tenantIndex: index("guardian_envelope_tenant_idx").on(t.tenantId, t.projectId, t.pilotId),
}));

export const guardianAcksTable = pgTable("guardian_acks", {
  id: serial("id").primaryKey(), envelopeMessageId: text("envelope_message_id").notNull(), sender: text("sender").notNull(), recipient: text("recipient").notNull(),
  keyId: text("key_id").notNull(), disposition: text("disposition").notNull(), issuedAt: timestamp("issued_at", { withTimezone: true }).notNull(),
  signature: text("signature").notNull(), canonicalSha256: text("canonical_sha256").notNull(), envelopeCanonicalSha256: text("envelope_canonical_sha256").notNull().default(""),
  state: text("state").notNull().default("DRAFT"), preimage: text("preimage").notNull().default(""), reason: text("reason"),
  draftedBy: text("drafted_by"), signedBy: text("signed_by"), signedAt: timestamp("signed_at", { withTimezone: true }), publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => ({ ackUnique: uniqueIndex("guardian_ack_envelope_sender_unique").on(t.envelopeMessageId, t.sender, t.keyId) }));

export const guardianAuditEventsTable = pgTable("guardian_audit_events", {
  id: serial("id").primaryKey(), tenantId: text("tenant_id").notNull(), eventType: text("event_type").notNull(), actorId: text("actor_id").notNull(),
  entityId: text("entity_id").notNull(), payloadSha256: text("payload_sha256").notNull(), previousEventSha256: text("previous_event_sha256"),
  eventSha256: text("event_sha256").notNull(), metadata: jsonb("metadata").notNull(), occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
}, t => ({ hashUnique: uniqueIndex("guardian_audit_event_hash_unique").on(t.eventSha256), tenantIndex: index("guardian_audit_tenant_idx").on(t.tenantId, t.occurredAt) }));

/** Durable replay protection for the public signed acknowledgement query. */
export const guardianAckQueryNoncesTable = pgTable("guardian_ack_query_nonces", {
  id: serial("id").primaryKey(), tenantId: text("tenant_id").notNull(), sender: text("sender").notNull(),
  keyId: text("key_id").notNull(), nonce: text("nonce").notNull(), messageId: text("message_id").notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }).notNull().defaultNow(),
}, t => ({ nonceUnique: uniqueIndex("guardian_ack_query_nonce_unique").on(t.tenantId, t.sender, t.keyId, t.nonce) }));

export const insertGuardianPartnerKeySchema = createInsertSchema(guardianPartnerKeysTable).omit({ id: true, createdAt: true });
export type GuardianEnvelope = typeof guardianEnvelopesTable.$inferSelect;
export type InsertGuardianPartnerKey = z.infer<typeof insertGuardianPartnerKeySchema>;