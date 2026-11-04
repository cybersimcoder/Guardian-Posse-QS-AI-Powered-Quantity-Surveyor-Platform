import { pgTable, text, integer, bigint, timestamp, jsonb, uniqueIndex, index, type AnyPgColumn } from "drizzle-orm/pg-core";

export const pfGovernanceAssetsTable = pgTable("gp_pf_assets", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  purpose: text("purpose").notNull().default(""),
  projectId: text("project_id").references((): AnyPgColumn => pfGovernanceAssetsTable.id),
  sourceKind: text("source_kind").notNull(),
  sourceId: integer("source_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  index("gp_pf_assets_owner_idx").on(t.ownerId),
  uniqueIndex("gp_pf_assets_source_idx").on(t.ownerId, t.sourceKind, t.sourceId),
]);
export const pfGovernanceVersionsTable = pgTable("gp_pf_versions", {
  id: text("id").primaryKey(),
  assetId: text("asset_id").notNull().references(() => pfGovernanceAssetsTable.id),
  number: integer("number").notNull(),
  sha256: text("sha256").notNull(),
  byteSize: bigint("byte_size", { mode: "number" }).notNull(),
  basis: text("basis").notNull(),
  capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
  projectSnapshot: jsonb("project_snapshot").$type<Record<string, unknown> | null>(),
}, t => [uniqueIndex("gp_pf_versions_sequence_idx").on(t.assetId, t.number)]);
export const pfGovernanceEventsTable = pgTable("gp_pf_events", {
  id: text("id").primaryKey(),
  assetId: text("asset_id").notNull().references(() => pfGovernanceAssetsTable.id),
  sequence: integer("sequence").notNull(),
  versionId: text("version_id").notNull().references(() => pfGovernanceVersionsTable.id),
  type: text("type").notNull(),
  capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
  previousHash: text("previous_hash").notNull(),
  hash: text("hash").notNull(),
  preimage: jsonb("preimage").$type<Record<string, unknown>>().notNull(),
}, t => [uniqueIndex("gp_pf_events_sequence_idx").on(t.assetId, t.sequence)]);
