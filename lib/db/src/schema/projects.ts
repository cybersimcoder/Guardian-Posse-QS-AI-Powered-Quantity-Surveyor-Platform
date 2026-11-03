import { pgTable, integer, text, timestamp, doublePrecision, boolean, date, jsonb, serial, varchar, uniqueIndex, check, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { crmContacts } from "./crm";

export const usersTable = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const projectsTable = pgTable("qs_projects", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  address: text("address"),
  clientName: text("client_name"),
  status: text("status").notNull().default("active"),
  overallCompletion: integer("overall_completion").notNull().default(0),
  ownerEmail: text("owner_email"),
  contractValue: doublePrecision("contract_value"),
  paymentTranches: jsonb("payment_tranches"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const auditLogsTable = pgTable("qs_audit_logs", {
  id: serial("id").primaryKey(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  eventType: text("event_type").notNull(),
  userEmail: text("user_email"),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  method: text("method"),
  path: text("path"),
  statusCode: integer("status_code"),
  latencyMs: integer("latency_ms"),
  metadata: jsonb("metadata"),
});

// Durable, single-use replay ledger for signed relay callbacks. This belongs in
// the Drizzle schema so `pnpm --filter @workspace/db run push` provisions it
// before the API runs under a least-privileged DML-only database role.
export const relayCallbackNoncesTable = pgTable("relay_callback_nonces", {
  keyId: text("key_id").notNull(),
  nonceSha256: text("nonce_sha256").notNull(),
  requestPath: text("request_path").notNull(),
  bodySha256: text("body_sha256").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  nonceKeyUnique: uniqueIndex("relay_callback_nonces_key_nonce_unique").on(t.keyId, t.nonceSha256),
  expiryIndex: index("relay_callback_nonces_expiry_idx").on(t.expiresAt),
}));

export const insertProjectSchema = createInsertSchema(projectsTable).omit({ id: true, createdAt: true });
export type InsertProject = z.infer<typeof insertProjectSchema>;
export type Project = typeof projectsTable.$inferSelect;

// ── Project Calculator Pins ─────────────────────────────────────────────────
// User pins specific calculators (from the mirrored kojie-tools /calc/* route
// space) to a guardian-qs project, surfacing them on the project dashboard.
// `calcPath` stores the route relative to /calc — e.g. "/dcgl-calculator".
export const projectCalcPinsTable = pgTable("qs_project_calc_pins", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  calcPath: text("calc_path").notNull(),
  label: text("label"),
  sortOrder: integer("sort_order").notNull().default(0),
  pinnedBy: text("pinned_by"),
  pinnedAt: timestamp("pinned_at").defaultNow().notNull(),
}, (t) => ({
  uniqProjectCalc: uniqueIndex("qs_project_calc_pins_unique").on(t.projectId, t.calcPath),
}));
export type ProjectCalcPin = typeof projectCalcPinsTable.$inferSelect;
export type InsertProjectCalcPin = typeof projectCalcPinsTable.$inferInsert;

// ── Kojie Tools Gate Pairs ──────────────────────────────────────────────────
// Records every unique (username, email) combination that has accessed the
// kojie-tools free calculators. The combo is the access credential — the same
// email with a different username is treated as a new identity and gets its
// own welcome email. Both lower-cased fields enforce case-insensitive
// uniqueness; display fields preserve the user's original casing.
export const kojieGatePairsTable = pgTable("kojie_gate_pairs", {
  id: serial("id").primaryKey(),
  usernameLower: text("username_lower").notNull(),
  emailLower: text("email_lower").notNull(),
  usernameDisplay: text("username_display").notNull(),
  emailDisplay: text("email_display").notNull(),
  welcomeSentAt: timestamp("welcome_sent_at"),
  welcomeError: text("welcome_error"),
  claimedAt: timestamp("claimed_at").defaultNow().notNull(),
  lastSeenAt: timestamp("last_seen_at").defaultNow().notNull(),
  ipHash: text("ip_hash"),
  userAgent: text("user_agent"),
  referrer: text("referrer"),
  utmSource: text("utm_source"),
}, (t) => ({
  uniqUserEmail: uniqueIndex("kojie_gate_pairs_unique").on(t.usernameLower, t.emailLower),
}));
export type KojieGatePair = typeof kojieGatePairsTable.$inferSelect;
export type InsertKojieGatePair = typeof kojieGatePairsTable.$inferInsert;

// ── Calculator Workflow Kits ────────────────────────────────────────────────
// A "workflow" (kit) is a named, curated collection of calculators from the
// mirrored /calc/* route space — e.g. "Decommissioning Survey", "Data Center
// Sizing", "PQC Migration". v1 ships curated kits only (sortOrder reserved for
// v2 step-by-step progression). Seeds are inserted idempotently at boot.
export const calcWorkflowsTable = pgTable("qs_calc_workflows", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  discipline: text("discipline").notNull().default(""),
  isSeed: boolean("is_seed").notNull().default(false),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  uniqSlug: uniqueIndex("qs_calc_workflows_slug_unique").on(t.slug),
}));
export type CalcWorkflow = typeof calcWorkflowsTable.$inferSelect;

// Ordered calculator steps inside a workflow. `sortOrder` is unique per
// workflow so the UI can render a stable horizontal chip row, and so the
// v2 progression layer can land without restructuring the table.
export const calcWorkflowStepsTable = pgTable("qs_calc_workflow_steps", {
  id: serial("id").primaryKey(),
  workflowId: integer("workflow_id").notNull().references(() => calcWorkflowsTable.id, { onDelete: "cascade" }),
  calcPath: text("calc_path").notNull(),
  label: text("label"),
  notes: text("notes"),
  sortOrder: integer("sort_order").notNull().default(0),
}, (t) => ({
  uniqWorkflowOrder: uniqueIndex("qs_calc_workflow_steps_order_unique").on(t.workflowId, t.sortOrder),
}));
export type CalcWorkflowStep = typeof calcWorkflowStepsTable.$inferSelect;

// Attachment between a project and a workflow kit. Multiple kits per project
// supported; same kit cannot be attached twice to the same project.
export const projectWorkflowsTable = pgTable("qs_project_workflows", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  workflowId: integer("workflow_id").notNull().references(() => calcWorkflowsTable.id, { onDelete: "cascade" }),
  attachedBy: text("attached_by"),
  attachedAt: timestamp("attached_at").defaultNow().notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
}, (t) => ({
  uniqProjectWorkflow: uniqueIndex("qs_project_workflows_unique").on(t.projectId, t.workflowId),
}));
export type ProjectWorkflow = typeof projectWorkflowsTable.$inferSelect;

// ── Calculator Phase Tags ───────────────────────────────────────────────────
// Maps a mirrored /calc/* path to one or more project phase_types (the same
// string values stored in qs_project_phases.phase_type — e.g. "characterization",
// "decontamination", "fss", "license_termination", "regulatory", plus generic
// "planning"|"design"|"construction"|"commissioning"|"operations"|"closeout").
// `weight` is 0-100; higher = stronger recommendation for that phase. Seeded
// at boot for high-confidence calcs; remains user-editable per (calcPath,
// phaseType) combo via the API. Untagged calcs simply never appear in
// phase-relevant recommendations — silent, not faked.
export const calcPhaseTagsTable = pgTable("qs_calc_phase_tags", {
  id: serial("id").primaryKey(),
  calcPath: text("calc_path").notNull(),
  phaseType: text("phase_type").notNull(),
  weight: integer("weight").notNull().default(50),
  isSeed: boolean("is_seed").notNull().default(false),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  uniqCalcPhase: uniqueIndex("qs_calc_phase_tags_unique").on(t.calcPath, t.phaseType),
}));
export type CalcPhaseTag = typeof calcPhaseTagsTable.$inferSelect;

export const photoSetsTable = pgTable("qs_photo_sets", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id),
  source: text("source").notNull().default("manual"),
  building: text("building"),
  wing: text("wing"),
  floor: text("floor"),
  area: text("area"),
  photoType: text("photo_type").notNull().default("standard"),
  photoCount: integer("photo_count").notNull().default(0),
  captureDate: date("capture_date"),
  processingStatus: text("processing_status").notNull().default("queued"),
  uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
});

export const insertPhotoSetSchema = createInsertSchema(photoSetsTable).omit({ id: true, uploadedAt: true });
export type InsertPhotoSet = z.infer<typeof insertPhotoSetSchema>;
export type PhotoSet = typeof photoSetsTable.$inferSelect;

export const photosTable = pgTable("qs_photos", {
  id: serial("id").primaryKey(),
  photoSetId: integer("photo_set_id").references(() => photoSetsTable.id),
  projectId: integer("project_id").notNull().references(() => projectsTable.id),
  fileUrl: text("file_url").notNull(),
  objectPath: text("object_path"),
  originalFilename: text("original_filename"),
  thumbnailUrl: text("thumbnail_url"),
  isPanorama: boolean("is_panorama").notNull().default(false),
  photoCategory: text("photo_category").default("standard"),
  parentPanoId: integer("parent_pano_id"),
  segmentIndex: integer("segment_index"),
  gpsLat: doublePrecision("gps_lat"),
  gpsLng: doublePrecision("gps_lng"),
  analysisStatus: text("analysis_status").notNull().default("pending"),
  analysisResults: jsonb("analysis_results"),
  building: text("building"),
  wing: text("wing"),
  captureDate: date("capture_date"),
  uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
});

export const insertPhotoSchema = createInsertSchema(photosTable).omit({ id: true, uploadedAt: true });
export type InsertPhoto = z.infer<typeof insertPhotoSchema>;
export type Photo = typeof photosTable.$inferSelect;

export const measurementsTable = pgTable("qs_measurements", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id),
  photoId: integer("photo_id").references(() => photosTable.id),
  questionId: integer("question_id"),
  category: text("category").notNull(),
  itemType: text("item_type").notNull(),
  measuredValue: doublePrecision("measured_value").notNull(),
  unit: text("unit").notNull(),
  consensusConfidence: doublePrecision("consensus_confidence"),
  agentResults: jsonb("agent_results"),
  consensusMethod: text("consensus_method"),
  sovereign144Hash: text("sovereign_144_hash"),
  verified: boolean("verified").notNull().default(false),
  flaggedForReview: boolean("flagged_for_review").notNull().default(false),
  humanOverrideValue: doublePrecision("human_override_value"),
  humanOverrideBy: text("human_override_by"),
  measuredAt: timestamp("measured_at").defaultNow().notNull(),
});

export const insertMeasurementSchema = createInsertSchema(measurementsTable).omit({ id: true, measuredAt: true });
export type InsertMeasurement = z.infer<typeof insertMeasurementSchema>;
export type Measurement = typeof measurementsTable.$inferSelect;

export const questionsTable = pgTable("qs_questions", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id),
  questionText: text("question_text").notNull(),
  parsedIntent: jsonb("parsed_intent"),
  status: text("status").notNull().default("submitted"),
  answerText: text("answer_text"),
  answerValue: doublePrecision("answer_value"),
  answerUnit: text("answer_unit"),
  confidence: doublePrecision("confidence"),
  photoEvidence: jsonb("photo_evidence"),
  agentBreakdown: jsonb("agent_breakdown"),
  consensusStats: jsonb("consensus_stats"),
  askedAt: timestamp("asked_at").defaultNow().notNull(),
  answeredAt: timestamp("answered_at"),
});

export const insertQuestionSchema = createInsertSchema(questionsTable).omit({ id: true, askedAt: true });
export type InsertQuestion = z.infer<typeof insertQuestionSchema>;
export type Question = typeof questionsTable.$inferSelect;

export const boqItemsTable = pgTable("qs_boq_items", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id),
  itemCode: text("item_code"),
  description: text("description").notNull(),
  unit: text("unit").notNull(),
  plannedQuantity: doublePrecision("planned_quantity").notNull(),
  measuredQuantity: doublePrecision("measured_quantity").notNull().default(0),
  approvedQuantity: doublePrecision("approved_quantity").notNull().default(0),
  unitRate: doublePrecision("unit_rate"),
  variance: doublePrecision("variance"),
  completionPct: doublePrecision("completion_pct").notNull().default(0),
  trade: text("trade"),
});

export const insertBoqItemSchema = createInsertSchema(boqItemsTable).omit({ id: true });
export type InsertBoqItem = z.infer<typeof insertBoqItemSchema>;
export type BoqItem = typeof boqItemsTable.$inferSelect;

export const progressClaimsTable = pgTable("qs_progress_claims", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id),
  claimNumber: integer("claim_number").notNull(),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  totalValue: doublePrecision("total_value").notNull(),
  status: text("status").notNull().default("draft"),
  lineItems: jsonb("line_items"),
  sovereign144Hash: text("sovereign_144_hash"),
  generatedAt: timestamp("generated_at").defaultNow().notNull(),
});

export const insertProgressClaimSchema = createInsertSchema(progressClaimsTable).omit({ id: true, generatedAt: true });
export type InsertProgressClaim = z.infer<typeof insertProgressClaimSchema>;
export type ProgressClaim = typeof progressClaimsTable.$inferSelect;

export const analysisJobsTable = pgTable("qs_analysis_jobs", {
  id: serial("id").primaryKey(),
  jobId: text("job_id").notNull().unique(),
  photoId: integer("photo_id").notNull().references(() => photosTable.id),
  status: text("status").notNull().default("queued"),
  targetItem: text("target_item").notNull(),
  category: text("category").notNull(),
  customPrompt: text("custom_prompt"),
  agentResults: jsonb("agent_results"),
  consensusResult: jsonb("consensus_result"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
});

export const insertAnalysisJobSchema = createInsertSchema(analysisJobsTable).omit({ id: true, createdAt: true });
export type InsertAnalysisJob = z.infer<typeof insertAnalysisJobSchema>;
export type AnalysisJob = typeof analysisJobsTable.$inferSelect;

export const leadsTable = pgTable("leads", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name"),
  company: text("company"),
  message: text("message"),
  source: text("source").notNull().default("website"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  // Enhanced lead capture fields
  role: text("role"),
  howFound: text("how_found"),
  utmSource: text("utm_source"),
  utmMedium: text("utm_medium"),
  utmCampaign: text("utm_campaign"),
  referrer: text("referrer"),
  leadScore: integer("lead_score").notNull().default(0),
  followupStage: text("followup_stage").notNull().default("new"),
  isQualified: boolean("is_qualified").notNull().default(false),
  magnetDownloaded: text("magnet_downloaded"),
  trialStartedAt: timestamp("trial_started_at"),
  contractValue: integer("contract_value"),
  crmContactId: integer("crm_contact_id").references(() => crmContacts.id),
});

export const insertLeadSchema = createInsertSchema(leadsTable).omit({ id: true, createdAt: true, crmContactId: true });
export type InsertLead = z.infer<typeof insertLeadSchema>;
export type Lead = typeof leadsTable.$inferSelect;

// ── User Session Tracking ─────────────────────────────────────────────────
export const userSessionsTable = pgTable("user_sessions", {
  id: serial("id").primaryKey(),
  email: text("email").notNull(),
  name: text("name"),
  eventType: text("event_type").notNull(), // "signup" | "signin" | "stripe_success" | "signin_fail"
  success: boolean("success").notNull().default(true),
  isAdmin: boolean("is_admin").notNull().default(false),
  hasSubscription: boolean("has_subscription").notNull().default(false),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  referrer: text("referrer"),
  utmSource: text("utm_source"),
  utmMedium: text("utm_medium"),
  utmCampaign: text("utm_campaign"),
  country: text("country"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type UserSession = typeof userSessionsTable.$inferSelect;

// ── OTP sign-in codes (DB-backed) ─────────────────────────────────────────
// One active code per email (PK), so a code minted on one autoscale instance
// is verifiable on any other. The plaintext code is never stored — only its
// sha256 hash. TTL, resend cooldown and the attempt lock are enforced in
// artifacts/api-server/src/routes/auth.ts; a boot-time CREATE TABLE IF NOT
// EXISTS mirror lives in artifacts/api-server/src/lib/createIndexes.ts so a
// freshly provisioned env has the table without a drizzle push.
export const otpCodesTable = pgTable("auth_otp", {
  email:      text("email").primaryKey(),
  codeHash:   text("code_hash").notNull(),
  expiresAt:  timestamp("expires_at").notNull(),
  attempts:   integer("attempts").notNull().default(0),
  lastSentAt: timestamp("last_sent_at").notNull().defaultNow(),
  createdAt:  timestamp("created_at").notNull().defaultNow(),
});

export type OtpCode = typeof otpCodesTable.$inferSelect;

export const siteBriefTable = pgTable("qs_site_brief", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").references(() => projectsTable.id, { onDelete: "cascade" }),
  // ── Core Identifiers ───────────────────────────────────────────────────────
  facilityName: text("facility_name"),
  licenseNumber: text("license_number"),
  docketNumber: text("docket_number"),
  licenseeName: text("licensee_name"),
  address: text("address"),
  state: text("state"),
  nrcRegion: text("nrc_region"),
  reactorType: text("reactor_type"),
  shutdownDate: text("shutdown_date"),
  // ── Radiological ──────────────────────────────────────────────────────────
  isotopes: jsonb("isotopes").$type<string[]>(),
  dcglValues: jsonb("dcgl_values").$type<Record<string, number>>(),
  dcglUnits: text("dcgl_units"),
  dcglMethodology: text("dcgl_methodology"),
  backgroundLevel: text("background_level"),
  // ── Decommissioning Program ───────────────────────────────────────────────
  phase: text("phase"),
  decommAlternative: text("decomm_alternative"),
  projectedTerminationDate: text("projected_termination_date"),
  dsarStatus: text("dsar_status"),
  // ── Financial ─────────────────────────────────────────────────────────────
  totalCostEstimate: text("total_cost_estimate"),
  contingencyPct: text("contingency_pct"),
  trustFundBalance: text("trust_fund_balance"),
  // ── Waste ─────────────────────────────────────────────────────────────────
  disposalFacility: text("disposal_facility"),
  wasteVolumeEstimate: text("waste_volume_estimate"),
  primaryWasteClass: text("primary_waste_class"),
  // ── Facility Details ──────────────────────────────────────────────────────
  hotRooms: jsonb("hot_rooms").$type<string[]>(),
  sqft: integer("sqft"),
  floors: integer("floors"),
  // ── Personnel ─────────────────────────────────────────────────────────────
  rpsName: text("rps_name"),
  rpManager: text("rp_manager"),
  rpSupervisor: text("rp_supervisor"),
  rso: text("rso"),
  siteVP: text("site_vp"),
  contactEmail: text("contact_email"),
  // ── Organizations ─────────────────────────────────────────────────────────
  clientOrg: text("client_org"),
  consultantOrg: text("consultant_org"),
  // ── Metadata ──────────────────────────────────────────────────────────────
  ncrCount: integer("ncr_count").default(0),
  answers: jsonb("answers").$type<Record<string, { answer: string; source: string }>>(),
  documentSources: jsonb("document_sources").$type<string[]>(),
  savedAt: timestamp("saved_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type SiteBrief = typeof siteBriefTable.$inferSelect;
export type InsertSiteBrief = typeof siteBriefTable.$inferInsert;

// ── Project Calendar Events ───────────────────────────────────────────────────
// Sources: document-extracted, manual, or auto-tagged regulatory dates.
// Auto-generated events (claims/NCR/photos) are derived at query-time, not stored here.
export const calendarEventsTable = pgTable("qs_calendar_events", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").references(() => projectsTable.id),
  title: text("title").notNull(),
  date: date("date").notNull(),
  endDate: date("end_date"),
  type: text("type").notNull().default("manual"), // manual | regulatory | milestone | document | survey
  notes: text("notes"),
  sourceDocument: text("source_document"),
  sourceDocumentId: text("source_document_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertCalendarEventSchema = createInsertSchema(calendarEventsTable).omit({ id: true, createdAt: true });
export type CalendarEvent = typeof calendarEventsTable.$inferSelect;
export type InsertCalendarEvent = typeof calendarEventsTable.$inferInsert;

export const communityRepliesTable = pgTable("community_replies", {
  id: serial("id").primaryKey(),
  postId: text("post_id").notNull(),
  authorName: text("author_name").notNull(),
  authorEmail: text("author_email").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type CommunityReply = typeof communityRepliesTable.$inferSelect;

export const platformSettingsTable = pgTable("platform_settings", {
  id:        serial("id").primaryKey(),
  userEmail: text("user_email").notNull(),
  key:       text("key").notNull(),
  value:     text("value"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
export type PlatformSetting = typeof platformSettingsTable.$inferSelect;

// ── Knowledge Bank (persistent document uploads) ──────────────────────────────
export const knowledgeBankTable = pgTable("knowledge_bank", {
  id: text("id").primaryKey(),
  filename: text("filename").notNull(),
  fileType: text("file_type").notNull(),
  sizeBytes: integer("size_bytes"),
  pages: integer("pages"),
  documentCategory: text("document_category").notNull().default("General Technical"),
  summary: text("summary"),
  extractedText: text("extracted_text"),
  keyFindings: jsonb("key_findings").$type<string[]>().default([]),
  context: jsonb("context").$type<Record<string, any>>(),
  sovereign144Hash: text("sovereign_144_hash"),
  uploadedBy: text("uploaded_by"),
  parsedAt: timestamp("parsed_at").defaultNow().notNull(),
});

export type KnowledgeBankEntry = typeof knowledgeBankTable.$inferSelect;
export type InsertKnowledgeBankEntry = typeof knowledgeBankTable.$inferInsert;

// ── Universal Data Atom Pipeline ──────────────────────────────────────────────
// The smallest typed radiological measurement unit produced by any input source.
// Any photo, document, scan, smear, or typed value is reduced to a DataAtom.
// Atoms carry full DCGL compliance math and traceability back to the source.
// Accepted atoms are promoted to fieldScansTable / fieldSmearsTable entries.
// This table is the single source of truth for the circular reporting loop:
//   input → parse-universal → DataAtom → DCGL math → accept → MARSSIM entry
//   → WRS test → FSS compliance → page-intelligence context → AI → next input
export const dataAtomsTable = pgTable("data_atoms", {
  id:           serial("id").primaryKey(),
  projectId:    integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),

  // ── Source traceability ─────────────────────────────────────────────────
  source:       text("source").notNull(),      // "photo" | "document" | "scan" | "smear" | "calc" | "manual"
  sourceId:     text("source_id"),             // stringified FK to originating row (photo ID, doc UUID, etc.)
  sourceLabel:  text("source_label"),          // "Photo #42 — Rm 2007" / "Survey Report 2026-01-20.pdf"

  // ── Atom type — the most specific classification of the measurement ─────
  atomType:     text("atom_type").notNull(),   // "scan_cpm" | "smear_c14" | "smear_h3" | "dose_rate_mrem" | "air_dac" | "net_cpm" | "background_cpm"

  // ── The measurement — reduced to its irreducible numeric form ───────────
  value:        doublePrecision("value").notNull(),
  unit:         text("unit").notNull(),        // "cpm" | "dpm/100cm²" | "mrem/hr" | "DAC-hr"
  isotope:      text("isotope"),               // "C-14" | "H-3" | null (for scan_cpm or dose_rate)

  // ── Location context ────────────────────────────────────────────────────
  location:     text("location"),              // free-form location from source: "Rm 2007 · Level 2"
  surveyUnit:   text("survey_unit"),           // formal MARSSIM survey unit ID: "SEL-2007-Aa1"
  floor:        text("floor"),                 // "2"
  room:         text("room"),                  // "2007"

  // ── Timestamp of the original measurement (not the atom creation time) ──
  measuredAt:   timestamp("measured_at"),

  // ── DCGL compliance math (computed at parse time, stored for instant UI) ─
  // dcglW: the site-specific DCGL_W applicable to this isotope/source type
  // dcglFraction = value / dcglW  (dimensionless; 1.0 = exactly at limit)
  // dcglStatus thresholds: below <0.5; approaching 0.5–1.0; exceeds >1.0; exceeds_emc >3.0
  dcglW:         doublePrecision("dcgl_w"),
  dcglFraction:  doublePrecision("dcgl_fraction"),
  dcglStatus:    text("dcgl_status"),          // "below" | "approaching" | "exceeds" | "exceeds_emc"

  // ── Confidence and chain-of-custody ────────────────────────────────────
  confidence:   doublePrecision("confidence").notNull().default(1.0),  // 0.0–1.0
  traceability: text("traceability"),          // source hash / photo URL / doc UUID

  // ── Acceptance workflow ─────────────────────────────────────────────────
  // Accepted atoms are promoted to a confirmed MARSSIM field scan or smear.
  accepted:     boolean("accepted").notNull().default(false),
  acceptedAt:   timestamp("accepted_at"),
  acceptedBy:   text("accepted_by"),
  promotedToId: integer("promoted_to_id"),     // ID in fieldScansTable or fieldSmearsTable

  notes:        text("notes"),
  createdAt:    timestamp("created_at").defaultNow().notNull(),
});

export type DataAtom = typeof dataAtomsTable.$inferSelect;
export type InsertDataAtom = typeof dataAtomsTable.$inferInsert;

// ── Saved Calculator Sessions ─────────────────────────────────────────────────
// Persists calculator inputs + outputs linked to a project.
// Created from Kojie Tools "Save to Project" button; displayed in Guardian QS project detail.
export const calcSessionsTable = pgTable("calc_sessions", {
  id:            serial("id").primaryKey(),
  projectId:     integer("project_id").references(() => projectsTable.id, { onDelete: "cascade" }),
  userEmail:     text("user_email"),
  tool:          text("tool").notNull(),          // e.g. "dcgl-calculator"
  toolLabel:     text("tool_label"),              // Human label, e.g. "DCGL Calculator"
  sessionLabel:  text("session_label"),           // User-provided label
  inputs:        jsonb("inputs").$type<Record<string, any>>().notNull().default({}),
  outputs:       jsonb("outputs").$type<Record<string, any>>().notNull().default({}),
  sovereignHash: text("sovereign_hash"),
  createdAt:     timestamp("created_at").defaultNow().notNull(),
});

export const insertCalcSessionSchema = createInsertSchema(calcSessionsTable).omit({ id: true, createdAt: true });
export type CalcSession = typeof calcSessionsTable.$inferSelect;
export type InsertCalcSession = typeof calcSessionsTable.$inferInsert;

// ── Database Intelligence ────────────────────────────────────────────────────
export const dbConnectionsTable = pgTable("db_connections", {
  id:                 serial("id").primaryKey(),
  name:               text("name").notNull(),
  dbType:             text("db_type").notNull(),           // 'mssql' | 'postgres' | 'mysql'
  host:               text("host").notNull(),
  port:               integer("port").notNull(),
  databaseName:       text("database_name").notNull(),
  username:           text("username").notNull(),
  passwordEncrypted:  text("password_encrypted").notNull(),
  options:            jsonb("options").$type<Record<string, any>>().default({}),
  ownerEmail:         text("owner_email").notNull(),
  notes:              text("notes"),
  createdAt:          timestamp("created_at").defaultNow().notNull(),
});

export const dbSavedQueriesTable = pgTable("db_saved_queries", {
  id:            serial("id").primaryKey(),
  connectionId:  integer("connection_id").notNull().references(() => dbConnectionsTable.id, { onDelete: "cascade" }),
  name:          text("name").notNull(),
  sql:           text("sql").notNull(),
  description:   text("description"),
  createdBy:     text("created_by").notNull(),
  createdAt:     timestamp("created_at").defaultNow().notNull(),
});

export type DbConnection = typeof dbConnectionsTable.$inferSelect;
export type DbSavedQuery = typeof dbSavedQueriesTable.$inferSelect;

export const riskRegisterTable = pgTable("qs_risk_register", {
  id:                 serial("id").primaryKey(),
  projectId:          integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  title:              text("title").notNull(),
  category:           text("category").notNull().default("schedule"),
  description:        text("description").notNull().default(""),
  probability:        integer("probability").notNull().default(3),
  impact:             integer("impact").notNull().default(3),
  residualProbability: integer("residual_probability"),
  residualImpact:     integer("residual_impact"),
  costImpact:         doublePrecision("cost_impact"),
  scheduleImpact:     integer("schedule_impact"),
  actions:            jsonb("actions").$type<Array<{ text: string; done: boolean; owner: string; dueDate: string }>>().default([]),
  owner:              text("owner").notNull().default(""),
  reviewDate:         text("review_date").notNull().default(""),
  status:             text("status").notNull().default("open"),
  trend:              text("trend").notNull().default("stable"),
  mitigation:         text("mitigation").notNull().default(""),
  createdAt:          timestamp("created_at").defaultNow().notNull(),
  updatedAt:          timestamp("updated_at").defaultNow().notNull(),
});

export type RiskItem = typeof riskRegisterTable.$inferSelect;

export const projectPhasesTable = pgTable("qs_project_phases", {
  id:            serial("id").primaryKey(),
  projectId:     integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  phaseName:     text("phase_name").notNull(),
  phaseType:     text("phase_type").notNull().default("custom"),
  color:         text("color").notNull().default("#f97316"),
  plannedStart:  date("planned_start").notNull(),
  plannedEnd:    date("planned_end").notNull(),
  actualStart:   date("actual_start"),
  actualEnd:     date("actual_end"),
  completionPct: integer("completion_pct").notNull().default(0),
  owner:         text("owner").notNull().default(""),
  description:   text("description").notNull().default(""),
  sortOrder:     integer("sort_order").notNull().default(0),
  createdAt:     timestamp("created_at").defaultNow().notNull(),
  updatedAt:     timestamp("updated_at").defaultNow().notNull(),
});

export type ProjectPhase = typeof projectPhasesTable.$inferSelect;

// ── Instrument Loop Datasheets ─────────────────────────────────────────────
export const loopDatasheetTable = pgTable("qs_loop_datasheets", {
  id:             serial("id").primaryKey(),
  projectId:      integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  instrumentTag:  text("instrument_tag").notNull(),
  instrumentType: text("instrument_type").notNull().default("Temperature"),
  manufacturer:   text("manufacturer").notNull().default(""),
  model:          text("model").notNull().default(""),
  location:       text("location").notNull().default(""),
  processFluid:   text("process_fluid").notNull().default(""),
  minRange:       text("min_range").notNull().default(""),
  maxRange:       text("max_range").notNull().default(""),
  units:          text("units").notNull().default(""),
  failState:      text("fail_state").notNull().default("Fail-Safe"),
  signal:         text("signal").notNull().default("4–20 mA"),
  notes:          text("notes").notNull().default(""),
  createdAt:      timestamp("created_at").defaultNow().notNull(),
});
export type LoopDatasheet = typeof loopDatasheetTable.$inferSelect;

// ── SCADA Tag Register ─────────────────────────────────────────────────────
export const tagRegisterTable = pgTable("qs_tag_register", {
  id:           serial("id").primaryKey(),
  projectId:    integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  tagName:      text("tag_name").notNull(),
  address:      text("address").notNull().default(""),
  dataType:     text("data_type").notNull().default("REAL"),
  unit:         text("unit").notNull().default(""),
  protocol:     text("protocol").notNull().default("Modbus"),
  updateRateMs: integer("update_rate_ms").notNull().default(1000),
  description:  text("description").notNull().default(""),
  notes:        text("notes").notNull().default(""),
  createdAt:    timestamp("created_at").defaultNow().notNull(),
});
export type TagRegisterItem = typeof tagRegisterTable.$inferSelect;

// ── Control Loop Performance Log ───────────────────────────────────────────
export const loopPerformanceTable = pgTable("qs_loop_performance", {
  id:             serial("id").primaryKey(),
  projectId:      integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  loopTag:        text("loop_tag").notNull(),
  controllerType: text("controller_type").notNull().default("PID"),
  kp:             doublePrecision("kp").notNull().default(0),
  ki:             doublePrecision("ki").notNull().default(0),
  kd:             doublePrecision("kd").notNull().default(0),
  overshootPct:   doublePrecision("overshoot_pct"),
  settleTimeSec:  doublePrecision("settle_time_sec"),
  setpoint:       doublePrecision("setpoint"),
  processVar:     doublePrecision("process_var"),
  tuningMethod:   text("tuning_method").notNull().default("Manual"),
  status:         text("status").notNull().default("active"),
  notes:          text("notes").notNull().default(""),
  tuneDate:       text("tune_date").notNull().default(""),
  createdAt:      timestamp("created_at").defaultNow().notNull(),
});
export type LoopPerformanceItem = typeof loopPerformanceTable.$inferSelect;

// ── Drive & Motor Asset Register ───────────────────────────────────────────
export const motorAssetTable = pgTable("qs_motor_assets", {
  id:           serial("id").primaryKey(),
  projectId:    integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  assetTag:     text("asset_tag").notNull(),
  description:  text("description").notNull().default(""),
  motorHp:      doublePrecision("motor_hp"),
  voltage:      text("voltage").notNull().default(""),
  frame:        text("frame").notNull().default(""),
  fla:          doublePrecision("fla"),
  ratedRpm:     integer("rated_rpm"),
  vfdMake:      text("vfd_make").notNull().default(""),
  vfdModel:     text("vfd_model").notNull().default(""),
  vfdKva:       doublePrecision("vfd_kva"),
  starterType:  text("starter_type").notNull().default("VFD"),
  location:     text("location").notNull().default(""),
  status:       text("status").notNull().default("active"),
  notes:        text("notes").notNull().default(""),
  createdAt:    timestamp("created_at").defaultNow().notNull(),
});
export type MotorAsset = typeof motorAssetTable.$inferSelect;

// ── EVM Period Snapshots ───────────────────────────────────────────────────
// Each row is one period's cumulative EVM reading (PV%, EV%, AC) for a project.
// Used to build the S-curve and compute SPI/CPI trends.
export const evmSnapshotsTable = pgTable("qs_evm_snapshots", {
  id:           serial("id").primaryKey(),
  projectId:    integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  periodLabel:  text("period_label").notNull(),           // e.g. "Week 12", "Q1-2025"
  periodDate:   date("period_date").notNull(),            // ISO date for x-axis ordering
  plannedPct:   doublePrecision("planned_pct").notNull(), // Cumulative PV as % of BAC
  earnedPct:    doublePrecision("earned_pct").notNull(),  // Cumulative EV as % of BAC
  actualCost:   doublePrecision("actual_cost").notNull(), // Cumulative AC ($)
  notes:        text("notes").notNull().default(""),
  createdAt:    timestamp("created_at").defaultNow().notNull(),
});
export type EvmSnapshot = typeof evmSnapshotsTable.$inferSelect;
export type InsertEvmSnapshot = typeof evmSnapshotsTable.$inferInsert;

// ── Change Control Log ─────────────────────────────────────────────────────
export const changeLogTable = pgTable("qs_change_log", {
  id:                  serial("id").primaryKey(),
  projectId:           integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  changeRef:           text("change_ref").notNull(),                   // CCN-001, PCO-002, etc.
  title:               text("title").notNull(),
  description:         text("description").notNull().default(""),
  requestedBy:         text("requested_by").notNull().default(""),
  status:              text("status").notNull().default("pending"),    // pending | approved | rejected | on-hold
  costImpact:          doublePrecision("cost_impact"),                 // +/- $
  scheduleImpactDays:  integer("schedule_impact_days"),               // +/- calendar days
  dateSubmitted:       date("date_submitted").notNull(),
  dateDecided:         date("date_decided"),
  notes:               text("notes").notNull().default(""),
  // ── Nuclear / DOE configuration-management fields ─────────────────────────
  // Per ASME NQA-1 Req.3 (Design Control), 10 CFR 50.59 (Changes/Tests/Exps),
  // and DOE O 413.3B (Critical Decision threshold tracking).
  designBasisImpact:    text("design_basis_impact").notNull().default("unknown"),  // none | indirect | direct | unknown
  licensingImpact:      text("licensing_impact").notNull().default("unknown"),     // none | tech-spec | license-amendment | unknown
  safetyClassification: text("safety_classification").notNull().default("unknown"),// non-safety | augmented | safety-related | safety-significant | unknown
  screeningStatus:      text("screening_status").notNull().default("not-required"),// not-required | required | in-progress | screened-out | proceed-under-50.59 | requires-license-amendment
  screeningAnswers:     jsonb("screening_answers").default({}),                    // { sq1..sq3, eq1..eq8, notes }
  screeningCompletedBy: text("screening_completed_by"),
  screeningCompletedAt: timestamp("screening_completed_at"),
  cdGateBreached:       boolean("cd_gate_breached").notNull().default(false),      // computed by API on PCO approval
  rebaselineApprovalId: integer("rebaseline_approval_id"),                          // FK to qs_approvals.id, nullable
  createdAt:           timestamp("created_at").defaultNow().notNull(),
});
export type ChangeLogItem = typeof changeLogTable.$inferSelect;
export type InsertChangeLogItem = typeof changeLogTable.$inferInsert;

// ── CMII Configuration Management Vault ──────────────────────────────────────
// Implements CMII (Vince Guess, 13 Principles): Configuration Identification,
// Change Management, Status Accounting, Audits, Releases, plus software CM
// (git-style commit/branch/tag history). Aligned with EIA-649C, ASME NQA-1
// Req.3, 10 CFR 50.59, and DOE O 413.3B for a defensible records-management
// plan and full configuration audit trail.

export const cmConfigItemsTable = pgTable("qs_cm_config_items", {
  id:               serial("id").primaryKey(),
  projectId:        integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  ciNumber:         text("ci_number").notNull(),                       // CI-DOC-001, CI-DWG-014
  ciType:           text("ci_type").notNull(),                          // document | drawing | photo | spec | procedure | software | firmware | hardware
  title:            text("title").notNull(),
  description:      text("description").notNull().default(""),
  classification:   text("classification").notNull().default("non-safety"), // non-safety | augmented | safety-related | safety-significant
  authorityLevel:   text("authority_level").notNull().default("project"),   // project | program | program-office | dept-of-energy
  currentRevId:     integer("current_rev_id"),                              // FK qs_cm_revisions.id (nullable until first revision)
  currentRevLabel:  text("current_rev_label").notNull().default("-"),
  status:           text("status").notNull().default("draft"),              // draft | in-review | released | superseded | obsolete
  ownerEmail:       text("owner_email"),
  tags:             jsonb("tags").default([]),
  createdAt:        timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  // Sweep 30: enforce unique CI number per project (closes deferred MEDIUM
  // from Sweep 28 architect review). Prevents two CIs with the same ciNumber
  // inside one project — a CMII Principle 1 (Configuration Identification)
  // hard requirement.
  ciProjectNumberUnique: uniqueIndex("qs_cm_config_items_project_ci_number_uniq")
    .on(t.projectId, t.ciNumber),
  // Sweep 30 follow-up: defense-in-depth enum CHECK constraints. API-layer
  // validation can be bypassed by direct SQL; the database itself must reject
  // out-of-vocabulary values to keep CMII status accounting trustworthy.
  ciTypeCheck: check(
    "qs_cm_config_items_ci_type_check",
    sql`${t.ciType} in ('document','drawing','photo','spec','procedure','software','firmware','hardware')`,
  ),
  ciClassificationCheck: check(
    "qs_cm_config_items_classification_check",
    sql`${t.classification} in ('non-safety','augmented','safety-related','safety-significant')`,
  ),
  ciStatusCheck: check(
    "qs_cm_config_items_status_check",
    sql`${t.status} in ('draft','in-review','released','superseded','obsolete')`,
  ),
}));
export type CmConfigItem = typeof cmConfigItemsTable.$inferSelect;

export const cmRevisionsTable = pgTable("qs_cm_revisions", {
  id:               serial("id").primaryKey(),
  ciId:             integer("ci_id").notNull().references(() => cmConfigItemsTable.id, { onDelete: "cascade" }),
  revLabel:         text("rev_label").notNull(),                            // A, B, C  /  1, 2, 3  /  1.0.0
  contentHash:      text("content_hash").notNull(),                         // sha256 of payload + metadata (immutable receipt)
  parentRevId:      integer("parent_rev_id"),
  message:          text("message").notNull().default(""),
  authorEmail:      text("author_email").notNull().default(""),
  authorName:       text("author_name").notNull().default(""),
  payload:          jsonb("payload").default({}),                           // {kind, value, mimeType, byteSize, objectKey?}
  changeRequestId:  integer("change_request_id"),                           // FK qs_change_log.id (drives the rev)
  baselineId:       integer("baseline_id"),                                 // FK qs_cm_baselines.id (when locked into a baseline)
  approvedBy:       text("approved_by"),
  approvedAt:       timestamp("approved_at"),
  status:           text("status").notNull().default("released"),           // draft | released | superseded
  createdAt:        timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  revStatusCheck: check(
    "qs_cm_revisions_status_check",
    sql`${t.status} in ('draft','released','superseded')`,
  ),
}));
export type CmRevision = typeof cmRevisionsTable.$inferSelect;

export const cmBaselinesTable = pgTable("qs_cm_baselines", {
  id:               serial("id").primaryKey(),
  projectId:        integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  baselineRef:      text("baseline_ref").notNull(),                         // FBL-001, ABL-001, PBL-001
  name:             text("name").notNull(),
  description:      text("description").notNull().default(""),
  baselineType:     text("baseline_type").notNull().default("functional"),  // functional | allocated | product | operational
  status:           text("status").notNull().default("proposed"),           // proposed | approved | superseded | recalled
  snapshot:         jsonb("snapshot").notNull().default([]),                // [{ciId, ciNumber, ciTitle, revId, revLabel, contentHash}]
  changeRequestId:  integer("change_request_id"),                           // FK qs_change_log.id (driving CR)
  approvedBy:       text("approved_by"),
  approvedAt:       timestamp("approved_at"),
  releasedAt:       timestamp("released_at"),
  createdBy:        text("created_by").notNull().default(""),
  notes:            text("notes").notNull().default(""),
  createdAt:        timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  // Sweep 30 follow-up: at most one APPROVED baseline per (project, type) at
  // any moment. Closes the architect-flagged baseline-approval race window —
  // CMII Principle 6 (Releases) requires exactly one current release per
  // baseline class. Older approved baselines must be transitioned to
  // 'superseded' before a new one can be approved, which the API enforces
  // explicitly via auto-supersession in the approve handler.
  baselineApprovedUnique: uniqueIndex("qs_cm_baselines_project_type_approved_uniq")
    .on(t.projectId, t.baselineType)
    .where(sql`status = 'approved'`),
  baselineTypeCheck: check(
    "qs_cm_baselines_type_check",
    sql`${t.baselineType} in ('functional','allocated','product','operational')`,
  ),
  baselineStatusCheck: check(
    "qs_cm_baselines_status_check",
    sql`${t.status} in ('proposed','approved','superseded','recalled')`,
  ),
}));
export type CmBaseline = typeof cmBaselinesTable.$inferSelect;

export const cmRepositoriesTable = pgTable("qs_cm_repositories", {
  id:               serial("id").primaryKey(),
  projectId:        integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  name:             text("name").notNull(),
  kind:             text("kind").notNull().default("software"),             // software | firmware | config | iac | data
  description:      text("description").notNull().default(""),
  defaultBranch:    text("default_branch").notNull().default("main"),
  headHash:         text("head_hash"),
  createdBy:        text("created_by").notNull().default(""),
  createdAt:        timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  repoKindCheck: check(
    "qs_cm_repositories_kind_check",
    sql`${t.kind} in ('software','firmware','config','iac','data')`,
  ),
}));
export type CmRepository = typeof cmRepositoriesTable.$inferSelect;

export const cmCommitsTable = pgTable("qs_cm_commits", {
  id:               serial("id").primaryKey(),
  repositoryId:     integer("repository_id").notNull().references(() => cmRepositoriesTable.id, { onDelete: "cascade" }),
  commitHash:       text("commit_hash").notNull(),                          // sha256 truncated to 40
  parentHashes:     jsonb("parent_hashes").default([]),                     // [] root, [h] normal, [h1,h2] merge
  branchName:       text("branch_name").notNull().default("main"),
  message:          text("message").notNull().default(""),
  authorEmail:      text("author_email").notNull().default(""),
  authorName:       text("author_name").notNull().default(""),
  treeJson:         jsonb("tree_json").default({}),                         // {"path/to/file": {hash, byteSize, mimeType, contentRef|inline}}
  changeRequestId:  integer("change_request_id"),
  baselineId:       integer("baseline_id"),
  signedOffBy:      text("signed_off_by"),                                  // CMII Principle 5: independent sign-off
  createdAt:        timestamp("created_at").defaultNow().notNull(),
});
export type CmCommit = typeof cmCommitsTable.$inferSelect;

export const cmBranchesTable = pgTable("qs_cm_branches", {
  id:               serial("id").primaryKey(),
  repositoryId:     integer("repository_id").notNull().references(() => cmRepositoriesTable.id, { onDelete: "cascade" }),
  name:             text("name").notNull(),
  headHash:         text("head_hash"),
  isProtected:      boolean("is_protected").notNull().default(false),
  createdBy:        text("created_by").notNull().default(""),
  createdAt:        timestamp("created_at").defaultNow().notNull(),
});
export type CmBranch = typeof cmBranchesTable.$inferSelect;

export const cmTagsTable = pgTable("qs_cm_tags", {
  id:               serial("id").primaryKey(),
  repositoryId:     integer("repository_id").notNull().references(() => cmRepositoriesTable.id, { onDelete: "cascade" }),
  name:             text("name").notNull(),                                 // v1.0.0, REL-001
  commitHash:       text("commit_hash").notNull(),
  message:          text("message").notNull().default(""),
  baselineId:       integer("baseline_id"),                                 // optional pin to a CMII baseline
  taggedBy:         text("tagged_by").notNull().default(""),
  createdAt:        timestamp("created_at").defaultNow().notNull(),
});
export type CmTag = typeof cmTagsTable.$inferSelect;

// ── Cybersecurity Findings ────────────────────────────────────────────────
export const cyberFindingTable = pgTable("qs_cyber_findings", {
  id:             serial("id").primaryKey(),
  projectId:      integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  findingRef:     varchar("finding_ref", { length: 50 }).notNull().default(""),
  title:          text("title").notNull(),
  category:       varchar("category", { length: 50 }).notNull().default("network"),
  severity:       varchar("severity", { length: 20 }).notNull().default("medium"),
  status:         varchar("status", { length: 30 }).notNull().default("open"),
  affectedSystem: text("affected_system").notNull().default(""),
  description:    text("description").notNull().default(""),
  recommendation: text("recommendation").notNull().default(""),
  framework:      varchar("framework", { length: 50 }).notNull().default(""),
  controlRef:     varchar("control_ref", { length: 100 }).notNull().default(""),
  createdAt:      timestamp("created_at").defaultNow().notNull(),
});
export type CyberFinding = typeof cyberFindingTable.$inferSelect;
export type InsertCyberFinding = typeof cyberFindingTable.$inferInsert;

// ── Compliance Check Assessments ─────────────────────────────────────────
export const complianceCheckTable = pgTable("qs_compliance_checks", {
  id:          serial("id").primaryKey(),
  projectId:   integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  framework:   varchar("framework", { length: 50 }).notNull(),
  controlId:   varchar("control_id", { length: 50 }).notNull(),
  status:      varchar("status", { length: 30 }).notNull().default("not-assessed"),
  evidence:    text("evidence").notNull().default(""),
  notes:       text("notes").notNull().default(""),
  assessedAt:  timestamp("assessed_at"),
  createdAt:   timestamp("created_at").defaultNow().notNull(),
});
export type ComplianceCheck = typeof complianceCheckTable.$inferSelect;
export type InsertComplianceCheck = typeof complianceCheckTable.$inferInsert;

// ── OEE Production Records ─────────────────────────────────────────────────
export const oeeRecordTable = pgTable("qs_oee_records", {
  id:                serial("id").primaryKey(),
  projectId:         integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  lineName:          text("line_name").notNull(),
  recordDate:        text("record_date").notNull(),
  shift:             text("shift").notNull().default("Day"),
  plannedTimeMin:    doublePrecision("planned_time_min").notNull(),
  availabilityPct:   doublePrecision("availability_pct").notNull(),
  performancePct:    doublePrecision("performance_pct").notNull(),
  qualityPct:        doublePrecision("quality_pct").notNull(),
  oeePct:            doublePrecision("oee_pct").notNull(),
  goodParts:         integer("good_parts"),
  rejectParts:       integer("reject_parts"),
  notes:             text("notes").notNull().default(""),
  createdAt:         timestamp("created_at").defaultNow().notNull(),
});
export type OeeRecord = typeof oeeRecordTable.$inferSelect;

// ── Supply Chain / Vendor Intelligence ───────────────────────────────────────

export const vendorContactsTable = pgTable("qs_vendor_contacts", {
  id:             serial("id").primaryKey(),
  projectId:      integer("project_id").notNull().references(() => projectsTable.id),
  name:           text("name").notNull(),
  category:       text("category").notNull().default("other"),
  riskLevel:      text("risk_level").notNull().default("medium"),
  riskReasons:    jsonb("risk_reasons").default([]),
  status:         text("status").notNull().default("active"),
  contactName:    text("contact_name"),
  contactEmail:   text("contact_email"),
  contactPhone:   text("contact_phone"),
  notes:          text("notes"),
  sourceDocument: text("source_document"),
  createdAt:      timestamp("created_at").defaultNow().notNull(),
  updatedAt:      timestamp("updated_at").defaultNow().notNull(),
});
export type VendorContact = typeof vendorContactsTable.$inferSelect;

export const supplyTodosTable = pgTable("qs_supply_todos", {
  id:                    serial("id").primaryKey(),
  projectId:             integer("project_id").notNull().references(() => projectsTable.id),
  vendorId:              integer("vendor_id"),
  baselineId:            integer("baseline_id"),
  title:                 text("title").notNull(),
  description:           text("description"),
  rationale:             text("rationale"),              // WHY this action is required
  predictedImpact:       text("predicted_impact"),       // what happens if not done
  dueDate:               date("due_date"),
  status:                text("status").notNull().default("open"),
  priority:              text("priority").notNull().default("medium"),
  calendarEventId:       integer("calendar_event_id"),
  approvalStatus:        text("approval_status").notNull().default("none"), // none | pending | approved | rejected
  approvalCalendarEventId: integer("approval_calendar_event_id"),
  assignedTo:            text("assigned_to"),
  gap:                   text("gap"),
  createdAt:             timestamp("created_at").defaultNow().notNull(),
  updatedAt:             timestamp("updated_at").defaultNow().notNull(),
});
export type SupplyTodo = typeof supplyTodosTable.$inferSelect;

// ── Intelligence Notebook (Intel Notes) ──────────────────────────────────────

export const intelNotesTable = pgTable("qs_intel_notes", {
  id:                      serial("id").primaryKey(),
  projectId:               integer("project_id").notNull().references(() => projectsTable.id),
  baselineId:              integer("baseline_id"),
  userEmail:               text("user_email"),
  title:                   text("title").notNull(),
  body:                    text("body").notNull(),
  noteType:                text("note_type").notNull().default("observation"),
  industry:                text("industry").default("nuclear-dd"),
  tags:                    jsonb("tags").default([]),
  linkedVendors:           jsonb("linked_vendors").default([]),
  linkedDocs:              jsonb("linked_docs").default([]),
  pinned:                  boolean("pinned").notNull().default(false),
  isPrivate:               boolean("is_private").notNull().default(false),
  // Reasoning & confidence — the "why"
  rationale:               text("rationale"),                   // why this note matters / was created
  confidence:              text("confidence").default("medium"), // high | medium | low
  predictedImpact:         text("predicted_impact"),            // future prediction / consequence
  dataSource:              text("data_source"),                 // which docs/photos this came from
  // Approval workflow
  approvalStatus:          text("approval_status").notNull().default("none"), // none | pending | approved | rejected
  approvalCalendarEventId: integer("approval_calendar_event_id"),
  approvedBy:              text("approved_by"),
  approvedAt:              timestamp("approved_at"),
  rejectedReason:          text("rejected_reason"),
  createdAt:               timestamp("created_at").defaultNow().notNull(),
  updatedAt:               timestamp("updated_at").defaultNow().notNull(),
});
export type IntelNote = typeof intelNotesTable.$inferSelect;

// ── Baselines (per-project schedule versions B0, B1, B2…) ────────────────────

export const baselinesTable = pgTable("qs_baselines", {
  id:          serial("id").primaryKey(),
  projectId:   integer("project_id").notNull().references(() => projectsTable.id),
  code:        text("code").notNull().default("B0"),           // B0, B1, B2 …
  name:        text("name").notNull(),                         // "Original Contract", "Owner Change #1"
  description: text("description"),
  status:      text("status").notNull().default("active"),     // draft | active | locked | superseded
  snapshotBac: doublePrecision("snapshot_bac"),                // BAC captured at baseline creation
  lockedAt:    timestamp("locked_at"),
  lockedBy:    text("locked_by"),
  createdAt:   timestamp("created_at").defaultNow().notNull(),
  updatedAt:   timestamp("updated_at").defaultNow().notNull(),
});
export type Baseline = typeof baselinesTable.$inferSelect;

// ── Human-in-the-Middle Approvals ────────────────────────────────────────────

export const approvalsTable = pgTable("qs_approvals", {
  id:                  serial("id").primaryKey(),
  projectId:           integer("project_id").notNull().references(() => projectsTable.id),
  entityType:          text("entity_type").notNull(),  // intel-note | supply-vendor | supply-todo | compliance-finding
  entityId:            integer("entity_id").notNull(),
  baselineId:          integer("baseline_id"),
  title:               text("title").notNull(),
  summary:             text("summary"),
  rationale:           text("rationale"),              // WHY approval is required
  riskIfNotApproved:   text("risk_if_not_approved"),
  status:              text("status").notNull().default("pending"), // pending | approved | rejected | expired
  requestedBy:         text("requested_by"),
  requestedAt:         timestamp("requested_at").defaultNow().notNull(),
  approvedBy:          text("approved_by"),
  approvedAt:          timestamp("approved_at"),
  rejectedReason:      text("rejected_reason"),
  calendarEventId:     integer("calendar_event_id"),
  dueDate:             date("due_date"),
  createdAt:           timestamp("created_at").defaultNow().notNull(),
});
export type Approval = typeof approvalsTable.$inferSelect;

// ── Compliance Scans (relay-dispatched, cybersecurity & regulatory) ───────────

export const complianceScansTable = pgTable("qs_compliance_scans", {
  id:             serial("id").primaryKey(),
  projectId:      integer("project_id").notNull().references(() => projectsTable.id),
  scanType:       text("scan_type").notNull().default("gp-cyber"), // gp-cyber | nrc | osha | custom
  baselineId:     integer("baseline_id"),
  status:         text("status").notNull().default("pending"),      // pending | running | completed | failed
  dispatchId:     text("dispatch_id"),                              // relay dispatch_id
  requestedBy:    text("requested_by"),
  findings:       jsonb("findings").default([]),
  riskScore:      integer("risk_score"),                            // 0–100
  passCount:      integer("pass_count").default(0),
  failCount:      integer("fail_count").default(0),
  warnCount:      integer("warn_count").default(0),
  summary:        text("summary"),
  relayResponse:  jsonb("relay_response"),
  completedAt:    timestamp("completed_at"),
  createdAt:      timestamp("created_at").defaultNow().notNull(),
});
export type ComplianceScan = typeof complianceScansTable.$inferSelect;

// ── Command Log (Notepad ↔ Calendar ↔ Agent communication hub) ───────────────

export const commandLogTable = pgTable("command_log", {
  id:                 serial("id").primaryKey(),
  projectId:          integer("project_id").references(() => projectsTable.id),
  authorEmail:        text("author_email").notNull().default("system"),
  direction:          text("direction").notNull().default("outbound"),  // outbound | inbound
  entryType:          text("entry_type").notNull().default("note"),     // note | task | agent-task | system-alert | webhook
  content:            text("content").notNull(),
  status:             text("status").notNull().default("active"),       // draft | active | scheduled | completed | acknowledged
  priority:           text("priority").default("normal"),               // low | normal | high | urgent
  scheduledFor:       timestamp("scheduled_for"),
  calendarEventId:    integer("calendar_event_id"),
  agentResponse:      text("agent_response"),
  agentRespondedAt:   timestamp("agent_responded_at"),
  webhookSource:      text("webhook_source"),
  webhookSignatureOk: boolean("webhook_signature_ok"),
  metadata:           jsonb("metadata").default({}),
  createdAt:          timestamp("created_at").defaultNow().notNull(),
  updatedAt:          timestamp("updated_at").defaultNow().notNull(),
});
export type CommandLogEntry = typeof commandLogTable.$inferSelect;

// ── Issue Log ─────────────────────────────────────────────────────────────────
// Formal escalation pathway for risks that have materialized into active issues.
// ISO 31000 / PMI PMBOK Issue Management discipline.
export const issueLogTable = pgTable("qs_issue_log", {
  id:                serial("id").primaryKey(),
  projectId:         integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  issueRef:          text("issue_ref").notNull(),                           // e.g. ISS-001
  title:             text("title").notNull(),
  description:       text("description").notNull().default(""),
  category:          text("category").notNull().default("schedule"),        // schedule | cost | safety | regulatory | technical | environmental | resource
  severity:          text("severity").notNull().default("medium"),          // low | medium | high | critical
  status:            text("status").notNull().default("open"),              // open | investigating | action_required | resolved | closed
  linkedRiskId:      text("linked_risk_id"),                               // UUID of originating risk register entry
  rootCause:         text("root_cause").notNull().default(""),
  correctiveAction:  text("corrective_action").notNull().default(""),
  owner:             text("owner").notNull().default(""),
  dueDate:           text("due_date").notNull().default(""),
  closedDate:        text("closed_date").notNull().default(""),
  closingEvidence:   text("closing_evidence").notNull().default(""),
  costImpact:        doublePrecision("cost_impact"),
  scheduleImpact:    integer("schedule_impact"),                            // calendar days
  raisedBy:          text("raised_by").notNull().default(""),
  createdAt:         timestamp("created_at").defaultNow().notNull(),
  updatedAt:         timestamp("updated_at").defaultNow().notNull(),
});
export type IssueItem = typeof issueLogTable.$inferSelect;

// ── Submittal Register ────────────────────────────────────────────────────────
// Tracks all formal project submittals — NRC, KDHE, engineering, safety docs.
// ISO 9001 / 10 CFR 50 Appendix B QA documentation discipline.
export const submittalsTable = pgTable("qs_submittals", {
  id:                serial("id").primaryKey(),
  projectId:         integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  submittalRef:      text("submittal_ref").notNull().default("SUB-001"),
  title:             text("title").notNull(),
  description:       text("description").notNull().default(""),
  category:          text("category").notNull().default("technical"),   // technical | safety | regulatory | environmental | quality | design
  status:            text("status").notNull().default("draft"),          // draft | submitted | under_review | approved | rejected | resubmit | superseded
  requiredDate:      text("required_date").notNull().default(""),
  submittedDate:     text("submitted_date").notNull().default(""),
  approvedDate:      text("approved_date").notNull().default(""),
  linkedClaimNumber: integer("linked_claim_number"),
  preparedBy:        text("prepared_by").notNull().default(""),
  reviewedBy:        text("reviewed_by").notNull().default(""),
  notes:             text("notes").notNull().default(""),
  createdAt:         timestamp("created_at").defaultNow().notNull(),
  updatedAt:         timestamp("updated_at").defaultNow().notNull(),
});
export type Submittal = typeof submittalsTable.$inferSelect;

// ── RFI Log ───────────────────────────────────────────────────────────────────
// Request for Information register — tracks questions directed to designers,
// clients, regulators, or other parties, with response tracking and PCO linkage.
export const rfisTable = pgTable("qs_rfis", {
  id:              serial("id").primaryKey(),
  projectId:       integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  rfiRef:          text("rfi_ref").notNull().default("RFI-001"),
  subject:         text("subject").notNull(),
  question:        text("question").notNull().default(""),
  category:        text("category").notNull().default("technical"),      // technical | regulatory | design | constructability | safety | environmental
  status:          text("status").notNull().default("open"),              // open | answered | closed | withdrawn | on_hold
  priority:        text("priority").notNull().default("normal"),         // low | normal | high | urgent
  directedTo:      text("directed_to").notNull().default(""),
  raisedBy:        text("raised_by").notNull().default(""),
  dateRaised:      text("date_raised").notNull().default(""),
  responseDue:     text("response_due").notNull().default(""),
  dateAnswered:    text("date_answered").notNull().default(""),
  response:        text("response").notNull().default(""),
  linkedPcoRef:    text("linked_pco_ref").notNull().default(""),
  costImpact:      doublePrecision("cost_impact"),
  scheduleImpact:  integer("schedule_impact"),                           // calendar days
  notes:           text("notes").notNull().default(""),
  createdAt:       timestamp("created_at").defaultNow().notNull(),
  updatedAt:       timestamp("updated_at").defaultNow().notNull(),
});
export type RFI = typeof rfisTable.$inferSelect;

// ─────────────────────────────────────────────────────────────────────────────
// CMMS SPINE — Work Orders, PM Schedules, Parts Inventory
// ─────────────────────────────────────────────────────────────────────────────
// Closes the gap with Indus Asset Suite / IBM Maximo / SAP PM. Models the
// classic CMMS triangle: WORK ORDERS (corrective + preventive + outage work),
// PM SCHEDULES (calendar/runtime/condition-based templates that auto-generate
// WOs), and PARTS INVENTORY (catalog + on-hand stock + audit-logged
// transactions). All FKs cascade from project so removing a project cleans
// the entire CMMS state for that site.

export const workOrdersTable = pgTable("qs_work_orders", {
  id:                serial("id").primaryKey(),
  projectId:         integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  woNumber:          text("wo_number").notNull(),                                  // human ref e.g. WO-00123
  title:             text("title").notNull(),
  description:       text("description").notNull().default(""),
  assetTag:          text("asset_tag").notNull().default(""),                      // free-text link to motor_assets.assetTag / tag_register
  workType:          text("work_type").notNull().default("corrective"),            // corrective | preventive | predictive | outage | safety
  status:            text("status").notNull().default("draft"),                    // draft | approved | scheduled | in-progress | on-hold | completed | cancelled
  priority:          text("priority").notNull().default("normal"),                 // low | normal | high | urgent | emergency
  criticality:       integer("criticality").notNull().default(3),                  // 1=critical … 4=non-critical (per AP-913)
  safetyClass:       text("safety_class").notNull().default("non-safety"),         // non-safety | augmented | safety-related | safety-significant
  lockoutRequired:   boolean("lockout_required").notNull().default(false),         // LOTO / clearance
  twoPersonRule:     boolean("two_person_rule").notNull().default(false),
  requestedBy:       text("requested_by").notNull().default(""),
  assignedTo:        text("assigned_to").notNull().default(""),
  plannedStart:      date("planned_start"),
  plannedFinish:     date("planned_finish"),
  actualStart:       timestamp("actual_start"),
  actualFinish:      timestamp("actual_finish"),
  estimatedHours:    doublePrecision("estimated_hours"),
  actualHours:       doublePrecision("actual_hours"),
  parentPmScheduleId: integer("parent_pm_schedule_id"),                            // FK to qs_pm_schedules.id, nullable; set when auto-generated
  notes:             text("notes").notNull().default(""),
  createdAt:         timestamp("created_at").defaultNow().notNull(),
  updatedAt:         timestamp("updated_at").defaultNow().notNull(),
});
export type WorkOrder = typeof workOrdersTable.$inferSelect;
export type InsertWorkOrder = typeof workOrdersTable.$inferInsert;

// Per-WO task instructions, ordered. Operator/tech checks them off as they
// execute the procedure. completedBy/completedAt give the audit trail.
export const woTasksTable = pgTable("qs_wo_tasks", {
  id:           serial("id").primaryKey(),
  woId:         integer("wo_id").notNull().references(() => workOrdersTable.id, { onDelete: "cascade" }),
  seq:          integer("seq").notNull().default(1),
  instruction:  text("instruction").notNull(),
  completed:    boolean("completed").notNull().default(false),
  completedBy:  text("completed_by"),
  completedAt:  timestamp("completed_at"),
  notes:        text("notes").notNull().default(""),
});

// Labor entries — actual hours charged by craft/technician. Sum drives
// workOrders.actualHours and feeds RCM / cost reporting.
export const woLaborTable = pgTable("qs_wo_labor", {
  id:          serial("id").primaryKey(),
  woId:        integer("wo_id").notNull().references(() => workOrdersTable.id, { onDelete: "cascade" }),
  craft:       text("craft").notNull().default(""),                                // mechanical | electrical | I&C | RP | etc.
  technician:  text("technician").notNull().default(""),
  hours:       doublePrecision("hours").notNull().default(0),
  laborDate:   date("labor_date").notNull(),
  notes:       text("notes").notNull().default(""),
  createdAt:   timestamp("created_at").defaultNow().notNull(),
});

// Parts requested/issued against a WO. Issuing a part inserts a corresponding
// row in qs_parts_transactions with txType='issue' under the same DB tx.
export const woPartsTable = pgTable("qs_wo_parts", {
  id:            serial("id").primaryKey(),
  woId:          integer("wo_id").notNull().references(() => workOrdersTable.id, { onDelete: "cascade" }),
  partId:        integer("part_id").notNull().references(() => partsCatalogTable.id, { onDelete: "restrict" }),
  qtyRequested:  doublePrecision("qty_requested").notNull().default(0),
  qtyIssued:     doublePrecision("qty_issued").notNull().default(0),
  issuedBy:      text("issued_by"),
  issuedAt:      timestamp("issued_at"),
  notes:         text("notes").notNull().default(""),
});

// PM Schedule — template that generates a draft WO when due. Frequency can
// be calendar-based (intervalDays), runtime-based (intervalHours of asset
// runtime, requires external runtime source), cycles, or condition-based.
// taskTemplate / partsTemplate are JSON arrays cloned into the generated WO.
export const pmSchedulesTable = pgTable("qs_pm_schedules", {
  id:                  serial("id").primaryKey(),
  projectId:           integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  code:                text("code").notNull(),                                     // PM-001
  title:               text("title").notNull(),
  assetTag:            text("asset_tag").notNull().default(""),
  workType:            text("work_type").notNull().default("preventive"),
  frequencyType:       text("frequency_type").notNull().default("calendar"),      // calendar | runtime | cycles | condition
  intervalDays:        integer("interval_days"),
  intervalHours:       integer("interval_hours"),
  intervalCycles:      integer("interval_cycles"),
  lastGeneratedDate:   date("last_generated_date"),
  nextDueDate:         date("next_due_date"),
  leadTimeDays:        integer("lead_time_days").notNull().default(7),
  taskTemplate:        jsonb("task_template").default([]),                         // [{seq, instruction}]
  partsTemplate:       jsonb("parts_template").default([]),                        // [{partId, qty}]
  criticality:         integer("criticality").notNull().default(3),
  active:              boolean("active").notNull().default(true),
  notes:               text("notes").notNull().default(""),
  createdAt:           timestamp("created_at").defaultNow().notNull(),
});
export type PmSchedule = typeof pmSchedulesTable.$inferSelect;

// Parts catalog — master record per part number. Inventory rows hang off
// this. Safety-related / QA level / hazmat flags drive procurement controls.
export const partsCatalogTable = pgTable("qs_parts_catalog", {
  id:              serial("id").primaryKey(),
  projectId:       integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  partNumber:      text("part_number").notNull(),
  description:     text("description").notNull().default(""),
  manufacturer:    text("manufacturer").notNull().default(""),
  mfrPartNumber:   text("mfr_part_number").notNull().default(""),
  category:        text("category").notNull().default("general"),                 // bearing | seal | electrical | I&C | consumable | etc.
  unitOfMeasure:   text("unit_of_measure").notNull().default("EA"),
  unitCost:        doublePrecision("unit_cost"),
  leadTimeDays:    integer("lead_time_days"),
  safetyRelated:   boolean("safety_related").notNull().default(false),
  qaLevel:         text("qa_level").notNull().default("commercial"),              // CGI | QL1 | QL2 | QL3 | commercial
  hazmat:          boolean("hazmat").notNull().default(false),
  notes:           text("notes").notNull().default(""),
  createdAt:       timestamp("created_at").defaultNow().notNull(),
});
export type Part = typeof partsCatalogTable.$inferSelect;

// One inventory row per (part, location). onHand is the source of truth for
// stock; mutations MUST go through qs_parts_transactions in the same DB tx.
export const partsInventoryTable = pgTable("qs_parts_inventory", {
  id:             serial("id").primaryKey(),
  partId:         integer("part_id").notNull().references(() => partsCatalogTable.id, { onDelete: "cascade" }),
  location:       text("location").notNull().default("MAIN"),                     // warehouse / storeroom code
  binLocation:    text("bin_location").notNull().default(""),
  onHand:         doublePrecision("on_hand").notNull().default(0),
  reserved:       doublePrecision("reserved").notNull().default(0),               // committed to open WOs
  minLevel:       doublePrecision("min_level"),
  maxLevel:       doublePrecision("max_level"),
  reorderPoint:   doublePrecision("reorder_point"),
  lastCountDate:  date("last_count_date"),
  updatedAt:      timestamp("updated_at").defaultNow().notNull(),
});

// Append-only audit log for every stock change. txType=issue/receive/return/
// adjust/count. Quantity is signed by convention: receive/return/positive-
// adjust > 0; issue/negative-adjust < 0; count is a snapshot delta.
export const partsTransactionsTable = pgTable("qs_parts_transactions", {
  id:           serial("id").primaryKey(),
  partId:       integer("part_id").notNull().references(() => partsCatalogTable.id, { onDelete: "cascade" }),
  inventoryId:  integer("inventory_id").references(() => partsInventoryTable.id, { onDelete: "set null" }),
  woId:         integer("wo_id").references(() => workOrdersTable.id, { onDelete: "set null" }),
  txType:       text("tx_type").notNull(),                                        // receive | issue | return | adjust | count
  quantity:     doublePrecision("quantity").notNull(),                            // signed
  performedBy:  text("performed_by").notNull().default(""),
  performedAt:  timestamp("performed_at").defaultNow().notNull(),
  notes:        text("notes").notNull().default(""),
});

// ── Schedule Intelligence (Primavera P6 snapshots, baselines, drilldown) ─────
// One row per uploaded XER. `isBaseline` lets users mark named baselines
// (BL1 As-Bid, BL2 Re-baseline, etc) for diff and Q&A. Per-activity rows live
// in qs_schedule_activities so the front-end can drill down to any task,
// search across thousands of activities, and the diff engine can match by
// task_code across snapshots without re-parsing the raw XER.
export const scheduleSnapshotsTable = pgTable("qs_schedule_snapshots", {
  id:               text("id").primaryKey(),
  label:            text("label").notNull().default(""),
  filename:         text("filename").notNull(),
  // Optional FK to qs_projects — snapshots uploaded from inside a project page
  // carry this so the in-project Schedule Intelligence card can filter to just
  // this project's schedules. NULL = "global" (legacy /schedule-snapshot uploads).
  projectId:        integer("project_id"),
  projectName:      text("project_name"),
  planStart:        text("plan_start"),
  planEnd:          text("plan_end"),
  isBaseline:       boolean("is_baseline").notNull().default(false),
  uploadedBy:       text("uploaded_by"),
  uploadedAt:       timestamp("uploaded_at").defaultNow().notNull(),
  sizeBytes:        integer("size_bytes"),
  activityCount:    integer("activity_count").notNull().default(0),
  summary:          jsonb("summary").$type<Record<string, any>>(),
  agents:           jsonb("agents").$type<any[]>().default([]),
  consensus:        jsonb("consensus").$type<Record<string, any>>(),
  wbsSummary:       jsonb("wbs_summary").$type<any[]>().default([]),
  resourceSummary:  jsonb("resource_summary").$type<any[]>().default([]),
  milestoneList:    jsonb("milestone_list").$type<any[]>().default([]),
  sovereign144Hash: text("sovereign_144_hash"),
});

export const scheduleActivitiesTable = pgTable("qs_schedule_activities", {
  id:                serial("id").primaryKey(),
  snapshotId:        text("snapshot_id").notNull().references(() => scheduleSnapshotsTable.id, { onDelete: "cascade" }),
  taskCode:          text("task_code").notNull(),
  taskName:          text("task_name").notNull().default(""),
  wbsId:             text("wbs_id"),
  wbsPath:           text("wbs_path"),
  taskType:          text("task_type"),
  status:            text("status"),
  pctComplete:       doublePrecision("pct_complete").notNull().default(0),
  durationDays:      doublePrecision("duration_days").notNull().default(0),
  startDate:         text("start_date"),
  endDate:           text("end_date"),
  baselineStartDate: text("baseline_start_date"),
  baselineEndDate:   text("baseline_end_date"),
  actualStartDate:   text("actual_start_date"),
  actualEndDate:     text("actual_end_date"),
  totalFloatHours:   doublePrecision("total_float_hours"),
  isCritical:        boolean("is_critical").notNull().default(false),
  calendarId:        text("calendar_id"),
  constraintType:    text("constraint_type"),
  constraintDate:    text("constraint_date"),
  predecessors:      jsonb("predecessors").$type<any[]>().default([]),
  successors:        jsonb("successors").$type<any[]>().default([]),
  resources:         jsonb("resources").$type<any[]>().default([]),
});

export type ScheduleSnapshot       = typeof scheduleSnapshotsTable.$inferSelect;
export type ScheduleActivity       = typeof scheduleActivitiesTable.$inferSelect;
export type InsertScheduleSnapshot = typeof scheduleSnapshotsTable.$inferInsert;

// ── Predictive Signals ────────────────────────────────────────────────────────
// Unified store for agent-generated forward-looking signals across schedule,
// cost (EVMS), and risk crystallization. Each row is one prediction the user
// can review, promote to an Intel Note, or dismiss.
//
// kind:        which agent produced it — "schedule_slip" | "cost_overrun" | "risk_crystallization"
// severity:    user-facing urgency — "high" | "medium" | "low"
// confidence:  signal reliability given input data quality — "high" | "medium" | "low"
// signal:      plain factual statement of what the data shows
// rationale:   how the agent reached the conclusion (LLM-polished prose)
// predictedImpact: what happens if no action is taken
// recommendedAction: optional suggested next step
// evidence:    jsonb references to source rows (activity codes, EVM period labels, risk IDs)
// dataSource:  human-readable list of inputs ("Schedule snapshot abc123 + 6 EVMS periods")
// status:      "active" | "promoted" | "dismissed"
// promotedIntelNoteId: when promoted, the resulting intel note's id (for back-traversal)
// sourceSnapshotId:   when produced from a schedule upload, the snapshot id that triggered it
export const predictiveSignalsTable = pgTable("qs_predictive_signals", {
  id:                   serial("id").primaryKey(),
  projectId:            integer("project_id").notNull(),
  kind:                 text("kind").notNull(),
  agentName:            text("agent_name").notNull(),
  severity:             text("severity").notNull().default("medium"),
  confidence:           text("confidence").notNull().default("medium"),
  title:                text("title").notNull(),
  signal:               text("signal").notNull(),
  rationale:            text("rationale").notNull().default(""),
  predictedImpact:      text("predicted_impact").notNull().default(""),
  recommendedAction:    text("recommended_action").notNull().default(""),
  evidence:             jsonb("evidence").$type<Record<string, any>>().default({}),
  dataSource:           text("data_source").notNull().default(""),
  status:               text("status").notNull().default("active"),
  promotedIntelNoteId:  integer("promoted_intel_note_id"),
  sourceSnapshotId:     text("source_snapshot_id"),
  createdBy:            text("created_by"),
  createdAt:            timestamp("created_at").defaultNow().notNull(),
  updatedAt:            timestamp("updated_at").defaultNow().notNull(),
});

export type PredictiveSignal       = typeof predictiveSignalsTable.$inferSelect;
export type InsertPredictiveSignal = typeof predictiveSignalsTable.$inferInsert;
export type InsertScheduleActivity = typeof scheduleActivitiesTable.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
//  Variation Agreement Request (VAR) ingestor — Phase A
//
//  qs_change_log already records "a change happened, here is one cost
//  number we typed in" plus 50.59 / DOE 413.3B screening. That's good
//  enough for a paper-trail, useless for defending a priced variation
//  to a contractor. The tables below add the build-up: labor (craft ×
//  hours × rate × OT × burden), materials, equipment / subcontract /
//  overhead / profit, plus a per-project rate card that supports BOTH
//  merit-shop and Davis-Bacon prevailing-wage rates (per-line toggle —
//  KCK Smith-East / KU Med pulls both depending on the funding source
//  of the underlying scope).
//
//  Workflow:
//    1. operator (or PDF ingest, Phase B) creates qs_variations row,
//       pulls rate-card rows into qs_variation_labor (rateCardId is
//       informational — the snapshot lives on the labor row itself
//       so retroactive rate-card edits don't silently rewrite priced
//       claims).
//    2. POST/PATCH on any line-item recomputes parent totals in the
//       same transaction (kept on the parent for cheap list reads).
//    3. On approval, the API writes a corresponding qs_change_log row
//       with cost_impact = totalCost, schedule_impact_days =
//       scheduleImpactDays, and stores the FK back on the VAR
//       (linkedChangeLogId). The existing reconcileCdGate() in
//       routes/evm.ts then re-evaluates DOE 413.3B threshold breach
//       and the rebaseline workflow.
// ─────────────────────────────────────────────────────────────────────────────

// Rate card — defined first because variationLaborTable references it.
export const laborRateCardTable = pgTable("qs_labor_rate_card", {
  id:               serial("id").primaryKey(),
  projectId:        integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  craft:            text("craft").notNull(),                              // electrician | pipefitter | carpenter | laborer | foreman | …
  rateType:         text("rate_type").notNull().default("merit"),         // merit | davis_bacon
  baseRate:         doublePrecision("base_rate").notNull().default(0),    // $/hr straight time
  burdenPct:        doublePrecision("burden_pct").notNull().default(0),   // % fringe + burden + OH applied on base
  fringePct:        doublePrecision("fringe_pct").notNull().default(0),   // Davis-Bacon fringe component (informational)
  effectiveDate:    date("effective_date").notNull(),
  wageDecisionRef:  text("wage_decision_ref").notNull().default(""),      // DOL Wage Decision ref for Davis-Bacon rows
  county:           text("county").notNull().default(""),                 // jurisdiction for Davis-Bacon
  notes:            text("notes").notNull().default(""),
  createdAt:        timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  rateCardKey: uniqueIndex("qs_labor_rate_card_key_uniq")
    .on(t.projectId, t.craft, t.rateType, t.effectiveDate),
  rateCardTypeCheck: check("qs_labor_rate_card_type_check",
    sql`${t.rateType} in ('merit','davis_bacon')`),
  rateCardProjectIdx: index("qs_labor_rate_card_project_idx").on(t.projectId),
}));
export type LaborRateCard       = typeof laborRateCardTable.$inferSelect;
export type InsertLaborRateCard = typeof laborRateCardTable.$inferInsert;

// VAR parent
export const variationsTable = pgTable("qs_variations", {
  id:                  serial("id").primaryKey(),
  projectId:           integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  varRef:              text("var_ref").notNull(),                          // VAR-001
  title:               text("title").notNull(),
  description:         text("description").notNull().default(""),
  contractorRef:       text("contractor_ref").notNull().default(""),       // contractor's own claim/PCO number
  submittedBy:         text("submitted_by").notNull().default(""),
  basisOfClaim:        text("basis_of_claim").notNull().default(""),       // change order | extra work | scope change | differing site condition | other
  status:              text("status").notNull().default("draft"),          // draft | submitted | under-review | approved | rejected | withdrawn
  // Snapshot of computed totals (kept on parent for cheap list reads — the
  // recompute helper in routes/variations.ts updates these whenever a child
  // line item is inserted/updated/deleted, inside the same transaction).
  totalLabor:          doublePrecision("total_labor").notNull().default(0),
  totalMaterials:      doublePrecision("total_materials").notNull().default(0),
  totalOther:          doublePrecision("total_other").notNull().default(0),
  totalCost:           doublePrecision("total_cost").notNull().default(0),
  scheduleImpactDays:  integer("schedule_impact_days").notNull().default(0),
  linkedChangeLogId:   integer("linked_change_log_id").references(() => changeLogTable.id, { onDelete: "set null" }),
  dateSubmitted:       date("date_submitted"),
  dateDecided:         date("date_decided"),
  decidedBy:           text("decided_by"),
  notes:               text("notes").notNull().default(""),
  createdAt:           timestamp("created_at").defaultNow().notNull(),
  updatedAt:           timestamp("updated_at").defaultNow().notNull(),
}, (t) => ({
  varProjectRefUnique: uniqueIndex("qs_variations_project_var_ref_uniq").on(t.projectId, t.varRef),
  varStatusCheck: check("qs_variations_status_check",
    sql`${t.status} in ('draft','submitted','under-review','approved','rejected','withdrawn')`),
  varProjectIdx: index("qs_variations_project_idx").on(t.projectId),
}));
export type Variation       = typeof variationsTable.$inferSelect;
export type InsertVariation = typeof variationsTable.$inferInsert;

// Labor lines — craft × hours × rate, with OT factor and burden override so
// each line is a self-contained snapshot of what was claimed, independent of
// later rate-card edits.
export const variationLaborTable = pgTable("qs_variation_labor", {
  id:           serial("id").primaryKey(),
  variationId:  integer("variation_id").notNull().references(() => variationsTable.id, { onDelete: "cascade" }),
  craft:        text("craft").notNull(),
  rateType:     text("rate_type").notNull().default("merit"),     // merit | davis_bacon (per-line toggle)
  rateCardId:   integer("rate_card_id").references(() => laborRateCardTable.id, { onDelete: "set null" }),
  hours:        doublePrecision("hours").notNull().default(0),
  baseRate:     doublePrecision("base_rate").notNull().default(0),    // $/hr snapshot
  burdenPct:    doublePrecision("burden_pct").notNull().default(0),   // % on base
  otFactor:     doublePrecision("ot_factor").notNull().default(1),    // 1.0 straight | 1.5 OT | 2.0 DT
  lineTotal:    doublePrecision("line_total").notNull().default(0),   // hours × baseRate × (1+burdenPct/100) × otFactor
  notes:        text("notes").notNull().default(""),
}, (t) => ({
  laborVariationIdx: index("qs_variation_labor_variation_idx").on(t.variationId),
  laborRateTypeCheck: check("qs_variation_labor_rate_type_check",
    sql`${t.rateType} in ('merit','davis_bacon')`),
}));
export type VariationLabor       = typeof variationLaborTable.$inferSelect;
export type InsertVariationLabor = typeof variationLaborTable.$inferInsert;

// Materials lines
export const variationMaterialsTable = pgTable("qs_variation_materials", {
  id:           serial("id").primaryKey(),
  variationId:  integer("variation_id").notNull().references(() => variationsTable.id, { onDelete: "cascade" }),
  description:  text("description").notNull(),
  qty:          doublePrecision("qty").notNull().default(0),
  unit:         text("unit").notNull().default("ea"),
  unitCost:     doublePrecision("unit_cost").notNull().default(0),
  markupPct:    doublePrecision("markup_pct").notNull().default(0),
  lineTotal:    doublePrecision("line_total").notNull().default(0),   // qty × unitCost × (1+markupPct/100)
  notes:        text("notes").notNull().default(""),
}, (t) => ({
  materialsVariationIdx: index("qs_variation_materials_variation_idx").on(t.variationId),
}));
export type VariationMaterial       = typeof variationMaterialsTable.$inferSelect;
export type InsertVariationMaterial = typeof variationMaterialsTable.$inferInsert;

// Equipment / subcontract / overhead / profit / other — single table with a
// `kind` enum so we don't need 4 near-identical tables. Markup is per-line
// so contractor profit on a subcontract pass-through can differ from OH on
// direct labor.
export const variationOtherTable = pgTable("qs_variation_other", {
  id:           serial("id").primaryKey(),
  variationId:  integer("variation_id").notNull().references(() => variationsTable.id, { onDelete: "cascade" }),
  kind:         text("kind").notNull(),                          // equipment | subcontract | overhead | profit | other
  description:  text("description").notNull(),
  qty:          doublePrecision("qty").notNull().default(1),
  unit:         text("unit").notNull().default("ls"),
  unitCost:     doublePrecision("unit_cost").notNull().default(0),
  markupPct:    doublePrecision("markup_pct").notNull().default(0),
  lineTotal:    doublePrecision("line_total").notNull().default(0),
  notes:        text("notes").notNull().default(""),
}, (t) => ({
  otherVariationIdx: index("qs_variation_other_variation_idx").on(t.variationId),
  otherKindCheck: check("qs_variation_other_kind_check",
    sql`${t.kind} in ('equipment','subcontract','overhead','profit','other')`),
}));
export type VariationOther       = typeof variationOtherTable.$inferSelect;
export type InsertVariationOther = typeof variationOtherTable.$inferInsert;

// ── CMMC Evidence Registry ────────────────────────────────────────────────────
//
// Two relational tables:
//   cmmc_evidence_artifacts — one row per uploaded or OTComply-sourced artifact
//   cmmc_evidence_links     — N:M between artifacts and CMMC L2 control IDs
//
// Private objectPath is NEVER returned to clients; downloads are gated by the
// /cmmc-hub/evidence/artifacts/:id/download route which enforces owner/admin
// isolation and emits Cache-Control: no-store.

export const cmmcEvidenceArtifactsTable = pgTable("cmmc_evidence_artifacts", {
  id:               text("id").primaryKey(),                     // UUID
  projectId:        integer("project_id").references(() => projectsTable.id, { onDelete: "set null" }),
  ownerEmail:       text("owner_email").notNull(),
  // Source
  sourceType:       text("source_type").notNull().default("manual"),  // manual | project | otcomply | verigate
  sourceRecordId:   text("source_record_id"),                         // parse ID / upload ID / OTComply record ID

  // File metadata
  originalFilename: text("original_filename").notNull(),
  mimeType:         text("mime_type").notNull(),
  sizeBytes:        integer("size_bytes").notNull().default(0),

  // Storage — objectPath is private (evidence/ prefix); never exposed to API consumers
  // Partial unique index on non-null objectPath prevents token/object replay.
  objectPath:       text("object_path"),                         // nullable; absent for OTComply-only captures
  objectGeneration: text("object_generation"),                   // immutable GCS generation for stored files

  // Integrity
  sha256:           text("sha256").notNull(),                    // hex digest
  description:      text("description").notNull().default(""),

  // Integrity receipt metadata (GP chain anchors)
  receiptId:        text("receipt_id"),
  receiptTag:       text("receipt_tag"),
  receiptPrevTag:   text("receipt_prev_tag"),
  receiptTs:        text("receipt_ts"),

  // Server-mediated OTComply delivery state. This contains identifiers,
  // hashes, status, and review labels only; never source bytes or credentials.
  otcomplyDelivery:  jsonb("otcomply_delivery"),

  // TIMESTAMPTZ — store with timezone for unambiguous ordering across DST
  createdAt:        timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt:        timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  artifactsOwnerIdx:      index("cmmc_ea_owner_idx").on(t.ownerEmail),
  artifactsProjectIdx:    index("cmmc_ea_project_idx").on(t.projectId),
  artifactsSourceIdx:     index("cmmc_ea_source_idx").on(t.sourceType, t.sourceRecordId),
  artifactsOtcomplySourceUniqueIdx: uniqueIndex("cmmc_ea_otcomply_tenant_source_unique")
    .on(t.ownerEmail, t.sourceType, t.sourceRecordId)
    .where(sql`source_type = 'otcomply' AND source_record_id IS NOT NULL`),
  artifactsCollectorSourceUniqueIdx: uniqueIndex("cmmc_ea_collector_tenant_source_unique")
    .on(t.ownerEmail, t.sourceType, t.sourceRecordId)
    .where(sql`source_type = 'collector' AND source_record_id IS NOT NULL`),
  artifactsVerigateSourceUniqueIdx: uniqueIndex("cmmc_ea_verigate_source_unique")
    .on(t.ownerEmail, t.sourceType, t.sourceRecordId)
    .where(sql`source_type = 'verigate' AND source_record_id IS NOT NULL`),
  // Partial unique on object_path WHERE object_path IS NOT NULL: prevents replay
  artifactsObjectPathIdx: uniqueIndex("cmmc_ea_object_path_unique")
    .on(t.objectPath)
    .where(sql`object_path IS NOT NULL`),
}));

export type CmmcEvidenceArtifact       = typeof cmmcEvidenceArtifactsTable.$inferSelect;
export type InsertCmmcEvidenceArtifact = typeof cmmcEvidenceArtifactsTable.$inferInsert;

export const cmmcEvidenceLinksTable = pgTable("cmmc_evidence_links", {
  id:           serial("id").primaryKey(),
  artifactId:   text("artifact_id").notNull().references(() => cmmcEvidenceArtifactsTable.id, { onDelete: "cascade" }),
  framework:    text("framework").notNull().default("cmmc-l2"),   // always cmmc-l2 for now
  controlId:    text("control_id").notNull(),                     // e.g. "AC.L2-3.1.1"

  // Mapping provenance
  mappingType:  text("mapping_type").notNull().default("manual"), // exact | manual | suggested
  confidence:   doublePrecision("confidence").notNull().default(1.0),
  proposedBy:   text("proposed_by").notNull(),                    // email of proposer

  // Review workflow
  state:        text("state").notNull().default("suggested"),     // suggested | accepted | rejected
  rationale:    text("rationale").notNull().default(""),
  reviewedBy:   text("reviewed_by"),
  reviewedAt:   timestamp("reviewed_at", { withTimezone: true }),

  createdAt:    timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  // Enforce unique (artifact, control) pair — supports concurrent upserts safely
  linksUniqueArtifactControl: uniqueIndex("cmmc_el_artifact_control_unique")
    .on(t.artifactId, t.controlId),
  linksControlIdx: index("cmmc_el_control_idx").on(t.controlId),
  linksStateIdx:   index("cmmc_el_state_idx").on(t.state),
}));

export type CmmcEvidenceLink       = typeof cmmcEvidenceLinksTable.$inferSelect;
export type InsertCmmcEvidenceLink = typeof cmmcEvidenceLinksTable.$inferInsert;

// Durable CMMC policy register. Policy lifecycle is deliberately independent
// from practice scoring: an approved document is documentation evidence, not
// proof that the linked practice is implemented or MET.
export const cmmcPolicyDocumentsTable = pgTable("cmmc_policy_documents", {
  id:              text("id").primaryKey(),
  ownerEmail:      text("owner_email").notNull(),
  projectId:       integer("project_id").references(() => projectsTable.id, { onDelete: "set null" }),
  scopeKey:        text("scope_key").notNull(),
  policyKey:       text("policy_key").notNull(),
  cmPlanRef:       text("cm_plan_ref").notNull(),
  title:           text("title").notNull(),
  version:         text("version").notNull().default("0.1"),
  content:         text("content").notNull(),
  controlIds:      text("control_ids").array().notNull(),
  contentSha256:   text("content_sha256").notNull(),
  status:          text("status").notNull().default("draft"),
  createdBy:       text("created_by").notNull(),
  submittedBy:     text("submitted_by"),
  submittedAt:     timestamp("submitted_at", { withTimezone: true }),
  reviewedBy:      text("reviewed_by"),
  reviewedAt:      timestamp("reviewed_at", { withTimezone: true }),
  reviewRationale: text("review_rationale"),
  createdAt:       timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt:       timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  policyScopeUnique: uniqueIndex("cmmc_policy_scope_policy_unique")
    .on(t.ownerEmail, t.scopeKey, t.policyKey),
  policyOwnerIdx: index("cmmc_policy_owner_idx").on(t.ownerEmail),
  policyProjectIdx: index("cmmc_policy_project_idx").on(t.projectId),
  policyStatusIdx: index("cmmc_policy_status_idx").on(t.status),
}));

export type CmmcPolicyDocument       = typeof cmmcPolicyDocumentsTable.$inferSelect;
export type InsertCmmcPolicyDocument = typeof cmmcPolicyDocumentsTable.$inferInsert;
