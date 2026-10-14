import { bigint, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { sql } from "drizzle-orm";

export const pcm4CodebookAuthoritiesTable = pgTable("pcm4_codebook_authorities", {
  scopeKey: text("scope_key").primaryKey(),
  revision: bigint("revision", { mode: "bigint" }).notNull().default(sql`0`),
  state: jsonb("state").notNull(),
  statePreimage: text("state_preimage").notNull(),
  legacyImport: jsonb("legacy_import"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const pcm4CodebookAuthorityEventsTable = pgTable("pcm4_codebook_authority_events", {
  scopeKey: text("scope_key").notNull().references(() => pcm4CodebookAuthoritiesTable.scopeKey),
  revision: bigint("revision", { mode: "bigint" }).notNull(),
  action: text("action").notNull(),
  beforeHash: text("before_hash").notNull(),
  afterHash: text("after_hash").notNull(),
  snapshot: jsonb("snapshot").notNull(),
  snapshotPreimage: text("snapshot_preimage").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [primaryKey({ columns: [table.scopeKey, table.revision] })]);
export const insertPcm4AuthoritySchema = createInsertSchema(pcm4CodebookAuthoritiesTable);
export type Pcm4AuthorityRow = typeof pcm4CodebookAuthoritiesTable.$inferSelect;
