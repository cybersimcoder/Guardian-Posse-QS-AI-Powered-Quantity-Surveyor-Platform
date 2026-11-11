import { sql } from "drizzle-orm";
import { pgTable, text, timestamp, index, uniqueIndex, check } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import type { z } from "zod/v4";

/** Human attestations only; these records never authorize or own device evidence. */
export const observerBindingRequestsTable = pgTable("observer_binding_requests", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  reviewerId: text("reviewer_id").notNull(),
  canonicalScope: text("canonical_scope").notNull(),
  scopeDigest: text("scope_digest").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ownerAttestedAt: timestamp("owner_attested_at", { withTimezone: true }),
  reviewDecision: text("review_decision"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
}, t => [
  index("observer_binding_requests_owner").on(t.ownerId, t.createdAt),
  index("observer_binding_requests_reviewer").on(t.reviewerId, t.createdAt),
  check("observer_binding_requests_distinct_actors", sql`${t.ownerId} <> ${t.reviewerId}`),
  check("observer_binding_requests_valid_window", sql`${t.expiresAt} > ${t.createdAt}`),
  check("observer_binding_requests_valid_decision", sql`${t.reviewDecision} IN ('APPROVE','REJECT')`),
  check("observer_binding_requests_review_timestamp", sql`(${t.reviewDecision} IS NULL) = (${t.reviewedAt} IS NULL)`),
]);
export const observerBindingReviewEventsTable = pgTable("observer_binding_review_events", {
  id: text("id").primaryKey(),
  requestId: text("request_id").notNull().references(() => observerBindingRequestsTable.id),
  actorId: text("actor_id").notNull(),
  action: text("action").notNull(),
  scopeDigest: text("scope_digest").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex("observer_binding_review_events_request_action").on(t.requestId, t.action),
  check("observer_binding_review_events_valid_action", sql`${t.action} IN ('REQUESTED','OWNER_ATTESTED','APPROVE','REJECT','WITHDRAW')`),
]);
export const insertObserverBindingRequestSchema = createInsertSchema(observerBindingRequestsTable);
export type ObserverBindingRequestRecord = typeof observerBindingRequestsTable.$inferSelect;
export type InsertObserverBindingRequest = z.infer<typeof insertObserverBindingRequestSchema>;
export const insertObserverBindingReviewEventSchema = createInsertSchema(observerBindingReviewEventsTable);
export type ObserverBindingReviewEventRecord = typeof observerBindingReviewEventsTable.$inferSelect;
