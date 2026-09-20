import { pgTable, serial, text, timestamp, integer, jsonb, index, foreignKey } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

/** Durable, metadata-only qualification evidence. Object bytes remain in object storage. */
export const mintLayer3EvidenceTable = pgTable("mint_layer3_evidence", {
  id: serial("id").primaryKey(),
  gateId: text("gate_id").notNull(),
  product: text("product").notNull(),
  manifestVersion: text("manifest_version").notNull(),
  releaseDigest: text("release_digest").notNull(),
  hardwareProfileDigest: text("hardware_profile_digest").notNull(),
  evidenceType: text("evidence_type").notNull(),
  objectStoragePath: text("object_storage_path").notNull(),
  sha256: text("sha256").notNull(),
  issuerIdentity: text("issuer_identity").notNull(),
  observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  pilotDurationDays: integer("pilot_duration_days"),
  status: text("status").notNull().default("pending"),
  reviewerIdentity: text("reviewer_identity"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  decisionReason: text("decision_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  /** Snapshot of creation inputs, retained as immutable custody data. */
  creationData: jsonb("creation_data").notNull(),
}, (table) => [
  index("mint_layer3_evidence_binding_idx").on(
    table.gateId, table.manifestVersion, table.releaseDigest, table.hardwareProfileDigest,
  ),
  index("mint_layer3_evidence_status_idx").on(table.status),
]);

export const mintLayer3EvidenceReviewHistoryTable = pgTable("mint_layer3_evidence_review_history", {
  id: serial("id").primaryKey(),
  evidenceId: integer("evidence_id").notNull(),
  action: text("action").notNull(),
  reviewerIdentity: text("reviewer_identity").notNull(),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  immutableData: jsonb("immutable_data").notNull(),
}, (table) => [
  index("mint_layer3_evidence_review_evidence_idx").on(table.evidenceId, table.createdAt),
  foreignKey({
    columns: [table.evidenceId],
    foreignColumns: [mintLayer3EvidenceTable.id],
    name: "mint_layer3_evidence_review_evidence_fk",
  }).onDelete("restrict"),
]);

export const insertMintLayer3EvidenceSchema = createInsertSchema(mintLayer3EvidenceTable).omit({
  id: true, createdAt: true, status: true, reviewerIdentity: true, reviewedAt: true, decisionReason: true,
});
export type InsertMintLayer3Evidence = z.infer<typeof insertMintLayer3EvidenceSchema>;
export type MintLayer3EvidenceRecord = typeof mintLayer3EvidenceTable.$inferSelect;
export type MintLayer3EvidenceReview = typeof mintLayer3EvidenceReviewHistoryTable.$inferSelect;