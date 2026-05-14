import { pgTable, serial, text, integer, timestamp, jsonb, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// ── Companies (pivot for contacts and external job sources) ─────────────────
export const recruitingCompaniesTable = pgTable("recruiting_companies", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  domain: text("domain"),
  industry: text("industry"),
  hqLocation: text("hq_location"),
  employeeCount: integer("employee_count"),
  linkedinUrl: text("linkedin_url"),
  website: text("website"),
  source: text("source").default("manual"), // manual|apollo|hunter|greenhouse|lever|workable
  externalId: text("external_id"),
  enrichmentRaw: jsonb("enrichment_raw"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => ({
  domainUnique: uniqueIndex("recruiting_companies_domain_unique").on(t.domain),
}));

// ── Contacts (people) ───────────────────────────────────────────────────────
export const recruitingContactsTable = pgTable("recruiting_contacts", {
  id: serial("id").primaryKey(),
  fullName: text("full_name").notNull(),
  firstName: text("first_name"),
  lastName: text("last_name"),
  title: text("title"),
  email: text("email"),
  phone: text("phone"),
  linkedinUrl: text("linkedin_url"),
  companyId: integer("company_id").references(() => recruitingCompaniesTable.id),
  companyName: text("company_name"),
  location: text("location"),
  source: text("source").default("manual"),
  externalId: text("external_id"),
  emailConfidence: integer("email_confidence"),
  enrichmentRaw: jsonb("enrichment_raw"),
  ownerEmail: text("owner_email"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ── Our own job postings ────────────────────────────────────────────────────
export const recruitingJobsTable = pgTable("recruiting_jobs", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  department: text("department"),
  location: text("location"),
  workType: text("work_type"),
  employmentType: text("employment_type"),
  description: text("description"),
  requirements: text("requirements"),
  compensationMin: integer("compensation_min"),
  compensationMax: integer("compensation_max"),
  status: text("status").notNull().default("draft"),
  applyUrl: text("apply_url"),
  postedBy: text("posted_by"),
  // Moderation — postings from anonymous kojie-tools visitors land as
  // `pending` and only show on the public board after an admin approves
  // them. `rejected` keeps a record so the same posting can't be re-pushed.
  moderationStatus: text("moderation_status").notNull().default("pending"),
  moderatedBy: text("moderated_by"),
  moderatedAt: timestamp("moderated_at"),
  moderationNote: text("moderation_note"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ── Cached aggregated jobs from external boards ─────────────────────────────
export const recruitingAggregatedJobsTable = pgTable("recruiting_aggregated_jobs", {
  id: serial("id").primaryKey(),
  source: text("source").notNull(),       // greenhouse|lever|workable
  boardToken: text("board_token").notNull(),
  externalId: text("external_id").notNull(),
  title: text("title").notNull(),
  department: text("department"),
  location: text("location"),
  workType: text("work_type"),
  applyUrl: text("apply_url").notNull(),
  description: text("description"),
  companyName: text("company_name"),
  raw: jsonb("raw"),
  fetchedAt: timestamp("fetched_at").defaultNow().notNull(),
  postedAt: timestamp("posted_at"),
}, (t) => ({
  sourceExternalUnique: uniqueIndex("recruiting_aggregated_jobs_source_ext_unique")
    .on(t.source, t.boardToken, t.externalId),
}));

// ── Pipeline (contact → stage assignment, optionally tied to a job) ─────────
export const recruitingPipelineTable = pgTable("recruiting_pipeline", {
  id: serial("id").primaryKey(),
  contactId: integer("contact_id").notNull().references(() => recruitingContactsTable.id),
  jobId: integer("job_id").references(() => recruitingJobsTable.id),
  stage: text("stage").notNull().default("new"),
  // new|contacted|qualified|interview|offer|hired|rejected
  ownerEmail: text("owner_email"),
  lastActivityAt: timestamp("last_activity_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ── Notes (polymorphic on contact|company|job) ──────────────────────────────
export const recruitingNotesTable = pgTable("recruiting_notes", {
  id: serial("id").primaryKey(),
  parentType: text("parent_type").notNull(), // contact|company|job
  parentId: integer("parent_id").notNull(),
  body: text("body").notNull(),
  authorEmail: text("author_email"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ── Insert schemas + types ─────────────────────────────────────────────────
export const insertRecruitingCompanySchema = createInsertSchema(recruitingCompaniesTable)
  .omit({ id: true, createdAt: true, updatedAt: true });
export type InsertRecruitingCompany = z.infer<typeof insertRecruitingCompanySchema>;
export type RecruitingCompany = typeof recruitingCompaniesTable.$inferSelect;

export const insertRecruitingContactSchema = createInsertSchema(recruitingContactsTable)
  .omit({ id: true, createdAt: true, updatedAt: true });
export type InsertRecruitingContact = z.infer<typeof insertRecruitingContactSchema>;
export type RecruitingContact = typeof recruitingContactsTable.$inferSelect;

export const insertRecruitingJobSchema = createInsertSchema(recruitingJobsTable)
  .omit({ id: true, createdAt: true, updatedAt: true });
export type InsertRecruitingJob = z.infer<typeof insertRecruitingJobSchema>;
export type RecruitingJob = typeof recruitingJobsTable.$inferSelect;

export const insertRecruitingAggregatedJobSchema = createInsertSchema(recruitingAggregatedJobsTable)
  .omit({ id: true, fetchedAt: true });
export type InsertRecruitingAggregatedJob = z.infer<typeof insertRecruitingAggregatedJobSchema>;
export type RecruitingAggregatedJob = typeof recruitingAggregatedJobsTable.$inferSelect;

export const insertRecruitingPipelineSchema = createInsertSchema(recruitingPipelineTable)
  .omit({ id: true, createdAt: true, lastActivityAt: true });
export type InsertRecruitingPipeline = z.infer<typeof insertRecruitingPipelineSchema>;
export type RecruitingPipeline = typeof recruitingPipelineTable.$inferSelect;

export const insertRecruitingNoteSchema = createInsertSchema(recruitingNotesTable)
  .omit({ id: true, createdAt: true });
export type InsertRecruitingNote = z.infer<typeof insertRecruitingNoteSchema>;
export type RecruitingNote = typeof recruitingNotesTable.$inferSelect;
