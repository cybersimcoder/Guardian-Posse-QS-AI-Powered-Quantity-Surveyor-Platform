import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * CUI Exchange records are intentionally metadata-only.  Ciphertext and
 * wrapped data keys belong to the enclave's private vault; these tables are
 * the durable, tenant-scoped control-plane mirror for deployments that
 * provision the Drizzle schema.
 */
export const cuiDocumentsTable = pgTable("cui_documents", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  ownerEmail: text("owner_email").notNull(),
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  lifecycle: text("lifecycle").notNull(),
  purpose: text("purpose").notNull(),
  policyVersion: text("policy_version").notNull(),
  sourceSha256: text("source_sha256").notNull(),
  compressedSha256: text("compressed_sha256").notNull(),
  ciphertextSha256: text("ciphertext_sha256").notNull(),
  manifest: jsonb("manifest").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  tenantIdx: index("cui_documents_tenant_idx").on(t.tenantId),
  ownerIdx: index("cui_documents_owner_idx").on(t.ownerEmail),
}));

export const cuiDocumentVersionsTable = pgTable("cui_document_versions", {
  id: text("id").primaryKey(),
  documentId: text("document_id").notNull(),
  tenantId: text("tenant_id").notNull(),
  version: integer("version").notNull(),
  sourceSha256: text("source_sha256").notNull(),
  compressedSha256: text("compressed_sha256").notNull(),
  ciphertextSha256: text("ciphertext_sha256").notNull(),
  codecFingerprint: text("codec_fingerprint").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  documentVersionUnique: uniqueIndex("cui_document_versions_unique").on(t.documentId, t.version),
}));

export const cuiPoliciesTable = pgTable("cui_policies", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  version: text("version").notNull(),
  status: text("status").notNull(),
  controls: jsonb("controls").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const cuiKeyEnvelopesTable = pgTable("cui_key_envelopes", {
  id: text("id").primaryKey(),
  documentId: text("document_id").notNull(),
  tenantId: text("tenant_id").notNull(),
  kekVersion: text("kek_version").notNull(),
  algorithm: text("algorithm").notNull(),
  envelope: jsonb("envelope").notNull(),
  rotatedAt: timestamp("rotated_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const cuiRecipientsTable = pgTable("cui_recipients", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  principalEmail: text("principal_email").notNull(),
  displayName: text("display_name").notNull(),
  certificateFingerprint: text("certificate_fingerprint").notNull(),
  encryptionPublicKeyPem: text("encryption_public_key_pem").notNull(),
  encryptionKeyFingerprint: text("encryption_key_fingerprint").notNull(),
  allowedPurposes: text("allowed_purposes").array().notNull(),
  active: boolean("active").notNull().default(true),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const cuiTransfersTable = pgTable("cui_transfers", {
  id: text("id").primaryKey(),
  documentId: text("document_id").notNull(),
  tenantId: text("tenant_id").notNull(),
  recipientId: text("recipient_id").notNull(),
  purpose: text("purpose").notNull(),
  lifecycle: text("lifecycle").notNull(),
  envelopeDigest: text("envelope_digest").notNull(),
  nonceHash: text("nonce_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdBy: text("created_by").notNull(),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  transportCiphertextSha256: text("transport_ciphertext_sha256").notNull(),
  wrappedTransferKey: text("wrapped_transfer_key").notNull(),
  recipientKeyFingerprint: text("recipient_key_fingerprint").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  transferDocIdx: index("cui_transfers_document_idx").on(t.documentId),
  transferRecipientIdx: index("cui_transfers_recipient_idx").on(t.recipientId),
}));

export const cuiReviewsTable = pgTable("cui_reviews", {
  id: text("id").primaryKey(),
  documentId: text("document_id").notNull(),
  tenantId: text("tenant_id").notNull(),
  reviewerEmail: text("reviewer_email").notNull(),
  decision: text("decision").notNull(),
  rationale: text("rationale").notNull(),
  policyVersion: text("policy_version").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const cuiTombstonesTable = pgTable("cui_tombstones", {
  id: text("id").primaryKey(),
  documentId: text("document_id").notNull(),
  tenantId: text("tenant_id").notNull(),
  sourceSha256: text("source_sha256").notNull(),
  ciphertextSha256: text("ciphertext_sha256").notNull(),
  destroyedBy: text("destroyed_by").notNull(),
  destructionReceipt: text("destruction_receipt").notNull(),
  destroyedAt: timestamp("destroyed_at", { withTimezone: true }).defaultNow().notNull(),
});

export type CuiDocument = typeof cuiDocumentsTable.$inferSelect;
export type CuiRecipient = typeof cuiRecipientsTable.$inferSelect;
export type CuiTransfer = typeof cuiTransfersTable.$inferSelect;