import { pgTable, text, timestamp, bigint, integer, primaryKey, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { sql } from "drizzle-orm";

export const observerDelegationsTable = pgTable("observer_delegations", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  nodeId: text("node_id").notNull(),
  publicNodeId: text("public_node_id").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  scope: text("scope").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
export const insertObserverDelegationSchema = createInsertSchema(observerDelegationsTable).omit({ createdAt: true });
export type InsertObserverDelegation = z.infer<typeof insertObserverDelegationSchema>;

export const observerStreamHeadsTable = pgTable("observer_stream_heads", {
  ownerId: text("owner_id").notNull(),
  nodeId: text("node_id").notNull(),
  sequence: bigint("sequence", { mode: "bigint" }).notNull().default(sql`0`),
  hash: text("hash").notNull(),
}, t => [primaryKey({ columns: [t.ownerId, t.nodeId] })]);
export const insertObserverStreamHeadSchema = createInsertSchema(observerStreamHeadsTable);
export type InsertObserverStreamHead = z.infer<typeof insertObserverStreamHeadSchema>;

export const observerReceiptExportsTable = pgTable("observer_receipt_exports", {
  ownerId: text("owner_id").notNull(),
  nodeId: text("node_id").notNull(),
  sequence: bigint("sequence", { mode: "bigint" }).notNull(),
  sourceRowId: integer("source_row_id").notNull(),
  canonicalEntry: text("canonical_entry").notNull(),
  hash: text("hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, t => [
  primaryKey({ columns: [t.ownerId, t.nodeId, t.sequence] }),
  uniqueIndex("observer_receipt_exports_source_unique").on(t.ownerId, t.nodeId, t.sourceRowId),
]);
export const insertObserverReceiptExportSchema = createInsertSchema(observerReceiptExportsTable).omit({ createdAt: true });
export type InsertObserverReceiptExport = z.infer<typeof insertObserverReceiptExportSchema>;

export const observerRevisionSourcesTable = pgTable("observer_revision_sources", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  nodeId: text("node_id").notNull(),
  publicNodeId: text("public_node_id").notNull(),
  streamId: text("stream_id").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  closeReason: text("close_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  sequence: bigint("sequence", { mode: "bigint" }).notNull().default(sql`0`),
  hash: text("hash").notNull(),
}, t => [uniqueIndex("observer_revision_sources_active_unique").on(t.ownerId, t.nodeId).where(sql`${t.closedAt} IS NULL`)]);
export const insertObserverRevisionSourceSchema = createInsertSchema(observerRevisionSourcesTable);
export type InsertObserverRevisionSource = z.infer<typeof insertObserverRevisionSourceSchema>;

export const observerRevisionEventsTable = pgTable("observer_revision_events", {
  captureId: text("capture_id").notNull(),
  sequence: bigint("sequence", { mode: "bigint" }).notNull(),
  canonicalEntry: text("canonical_entry").notNull(),
  hash: text("hash").notNull(),
}, t => [primaryKey({ columns: [t.captureId, t.sequence] })]);
export const insertObserverRevisionEventSchema = createInsertSchema(observerRevisionEventsTable);
export type InsertObserverRevisionEvent = z.infer<typeof insertObserverRevisionEventSchema>;
