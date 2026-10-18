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
