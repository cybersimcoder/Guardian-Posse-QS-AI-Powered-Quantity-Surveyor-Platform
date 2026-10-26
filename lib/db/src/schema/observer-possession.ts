import { sql } from "drizzle-orm";
import { check, integer, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { observerBindingRequestsTable } from "./observer-binding-requests";

export const observerPossessionChallengesTable = pgTable("observer_possession_challenges", {
  id: text("id").primaryKey(),
  requestId: text("request_id").notNull().references(() => observerBindingRequestsTable.id),
  attempt: integer("attempt").notNull(),
  canonicalChallenge: text("canonical_challenge").notNull(),
  challengeSha256: text("challenge_sha256").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  proofDigest: text("proof_digest"),
  publicKeyDerBase64: text("public_key_der_base64"),
  signatureBase64url: text("signature_base64url"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
}, t => [
  uniqueIndex("observer_possession_challenges_request_attempt").on(t.requestId, t.attempt),
  check("observer_possession_challenges_bounded_attempt", sql`${t.attempt} BETWEEN 1 AND 3`),
  check("observer_possession_challenges_valid_window", sql`${t.expiresAt} > ${t.createdAt} AND ${t.expiresAt} <= ${t.createdAt} + INTERVAL '15 minutes'`),
  check("observer_possession_challenges_complete_proof", sql`(
    ${t.proofDigest} IS NULL AND ${t.publicKeyDerBase64} IS NULL AND ${t.signatureBase64url} IS NULL AND ${t.verifiedAt} IS NULL
  ) OR (
    ${t.proofDigest} IS NOT NULL AND ${t.publicKeyDerBase64} IS NOT NULL AND ${t.signatureBase64url} IS NOT NULL AND ${t.verifiedAt} IS NOT NULL
  )`),
]);
export const insertObserverPossessionChallengeSchema = createInsertSchema(observerPossessionChallengesTable);
export type ObserverPossessionChallengeRecord = typeof observerPossessionChallengesTable.$inferSelect;
