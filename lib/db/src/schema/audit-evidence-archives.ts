import { pgTable, text, integer, timestamp, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

/** File content is retained in dedicated private storage, not a JSONB blob. */
export const auditEvidenceArchivesTable = pgTable("gp_audit_evidence_archives", {
  id: text("id").primaryKey(),
  ownerEmail: text("owner_email").notNull(),
  sha256: text("sha256").notNull(),
  bytes: integer("bytes").notNull(),
  storageMode: text("storage_mode").notNull(),
  objectPath: text("object_path").notNull(),
  objectGeneration: text("object_generation"),
  sourceCount: integer("source_count").notNull(),
  status: text("status").notNull(),
  auditEventId: integer("audit_event_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, t => [index("gp_audit_archive_owner_created_idx").on(t.ownerEmail, t.createdAt)]);
export const insertAuditEvidenceArchiveSchema = createInsertSchema(auditEvidenceArchivesTable).omit({ createdAt: true });
export type InsertAuditEvidenceArchive = z.infer<typeof insertAuditEvidenceArchiveSchema>;
export type AuditEvidenceArchive = typeof auditEvidenceArchivesTable.$inferSelect;
