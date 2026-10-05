import { pgTable, serial, text, integer, jsonb, boolean, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// Immutable personal upload versions; the existing primary table remains a
// compatibility view of the operator-selected version.
export const recruitingPersonalResumeVersionsTable = pgTable("recruiting_personal_resume_versions", {
  id: serial("id").primaryKey(),
  ownerKey: text("owner_key").notNull(),
  origin: text("origin").notNull(),
  filename: text("filename").notNull(),
  mimeType: text("mime_type"),
  sizeBytes: integer("size_bytes"),
  extractedText: text("extracted_text"),
  parsed: jsonb("parsed"),
  objectPath: text("object_path"),
  objectSha256: text("object_sha256"),
  primary: boolean("is_primary").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  originUnique: uniqueIndex("recruiting_personal_resume_origin_unique").on(t.ownerKey, t.origin),
  primaryUnique: uniqueIndex("recruiting_personal_resume_primary_unique").on(t.ownerKey).where(sql`${t.primary} = TRUE`),
}));

// Operator-attested tracking, not proof of an external employer submission.
export const recruitingCandidateApplicationsTable = pgTable("recruiting_candidate_applications", {
  id: serial("id").primaryKey(),
  ownerKey: text("owner_key").notNull(),
  candidateKey: text("candidate_key").notNull(),
  jobId: integer("job_id").notNull(),
  jobTitle: text("job_title").notNull(),
  companyName: text("company_name"),
  resumeKey: text("resume_key").notNull(),
  resumeFilename: text("resume_filename").notNull(),
  status: text("status").notNull(),
  notes: text("notes").notNull().default(""),
  appliedAt: timestamp("applied_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  candidateJobUnique: uniqueIndex("recruiting_candidate_application_job_unique").on(t.ownerKey, t.candidateKey, t.jobId),
}));