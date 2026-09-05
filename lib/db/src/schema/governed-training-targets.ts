import { boolean, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
export const governedTrainingTargetKeysTable = pgTable("governed_training_target_keys", {
  targetId: text("target_id").primaryKey(), publicKeyPem: text("public_key_pem").notNull(), keyFingerprint: text("key_fingerprint").notNull(),
  pinnedBy: text("pinned_by").notNull(), pinnedAt: timestamp("pinned_at", { withTimezone: true }).defaultNow().notNull(), revokedAt: timestamp("revoked_at", { withTimezone: true }),
});
export const governedTrainingTargetChallengesTable = pgTable("governed_training_target_challenges", {
  challengeHash: text("challenge_hash").primaryKey(), targetId: text("target_id").notNull(), expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }), createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
export const governedTrainingTargetReceiptsTable = pgTable("governed_training_target_capability_receipts", {
  receiptHash: text("receipt_hash").primaryKey(), targetId: text("target_id").notNull(), receiptVersion: integer("receipt_version").notNull(),
  payload: jsonb("payload").notNull(), canonicalBytes: text("canonical_bytes").notNull(), signature: text("signature").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(), revoked: boolean("revoked").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});