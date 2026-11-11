import { pgTable, text, timestamp, primaryKey } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

// Display aliases and private annotations are separate from immutable submission
// snapshots. A removal tombstone also retains any pending original-file cleanup.
export const recruitingVaultMetadataTable = pgTable("recruiting_vault_metadata", {
  ownerKey: text("owner_key").notNull(),
  source: text("source").notNull(),
  sourceId: text("source_id").notNull(),
  filename: text("filename"),
  notes: text("notes").notNull().default(""),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns:[t.ownerKey,t.source,t.sourceId] })]);
export const insertRecruitingVaultMetadataSchema = createInsertSchema(recruitingVaultMetadataTable);
export type RecruitingVaultMetadata = typeof recruitingVaultMetadataTable.$inferSelect;
export const recruitingResumeObjectCleanupTable = pgTable("recruiting_resume_object_cleanup", {
  objectPath:text("object_path").primaryKey(),
  ownerKey:text("owner_key").notNull(),
  createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
});
