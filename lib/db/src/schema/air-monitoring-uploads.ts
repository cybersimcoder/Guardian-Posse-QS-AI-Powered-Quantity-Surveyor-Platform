import { pgTable, text, integer, timestamp, jsonb, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { projectsTable } from "./projects";

/** Source bytes live in dedicated private storage, never in this table. */
export const airMonitoringUploadsTable = pgTable("qs_air_monitoring_uploads", {
  id: text("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id),
  uploadedBy: text("uploaded_by").notNull(),
  filename: text("filename").notNull(),
  bytes: integer("bytes").notNull(),
  sha256: text("sha256").notNull(),
  storageMode: text("storage_mode").notNull(),
  stagingPath: text("staging_path"),
  objectPath: text("object_path"),
  objectGeneration: text("object_generation"),
  state: text("state").notNull().default("pending"),
  draft: jsonb("draft"),
  cleanupStartedAt: timestamp("cleanup_started_at", { withTimezone: true }),
  cleanupCompletedAt: timestamp("cleanup_completed_at", { withTimezone: true }),
  cleanupObjectIdentity: text("cleanup_object_identity"),
  cleanupErrorCode: text("cleanup_error_code"),
  cleanupAttempts: integer("cleanup_attempts").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, t => [index("qs_air_uploads_project_created_idx").on(t.projectId, t.createdAt)]);
export const insertAirMonitoringUploadSchema = createInsertSchema(airMonitoringUploadsTable).omit({ createdAt: true });
export type InsertAirMonitoringUpload = z.infer<typeof insertAirMonitoringUploadSchema>;
export type AirMonitoringUpload = typeof airMonitoringUploadsTable.$inferSelect;
