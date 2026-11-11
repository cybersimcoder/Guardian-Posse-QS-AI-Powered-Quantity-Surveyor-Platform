import { pgTable, serial, text, integer, jsonb, timestamp, uniqueIndex, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { recruitingContactsTable } from "./recruiting";

export const recruitingPocketImportsTable = pgTable("recruiting_pocket_imports", {
  id: serial("id").primaryKey(),
  ownerKey: text("owner_key").notNull(),
  contactId: integer("contact_id").notNull().references(() => recruitingContactsTable.id),
  sourceUrl: text("source_url").notNull(),
  sourceSha256: text("source_sha256").notNull(),
  objectPath: text("object_path").notNull(),
  sourceMimeType: text("source_mime_type").notNull(),
  title: text("title").notNull(),
  recordedDate: text("recorded_date"),
  duration: text("duration"),
  sections: jsonb("sections").notNull(),
  warnings: jsonb("warnings").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
  importedAt: timestamp("imported_at", { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  sourceUnique: uniqueIndex("recruiting_pocket_source_unique").on(t.ownerKey, t.contactId, t.sourceSha256),
  candidateIndex: index("recruiting_pocket_candidate_index").on(t.ownerKey, t.contactId, t.importedAt),
}));
export const insertRecruitingPocketImportSchema = createInsertSchema(recruitingPocketImportsTable).omit({ id: true, importedAt: true });
export type RecruitingPocketImport = typeof recruitingPocketImportsTable.$inferSelect;
