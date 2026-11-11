import { pgTable, serial, text, integer, timestamp, jsonb, boolean, uniqueIndex, index, customType } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// Postgres bytea ↔ Node Buffer. Used for storing pre-generated TTS audio
// for outbound voice calls so Twilio can fetch the MP3 from our endpoint
// even if the api-server is restarted between dial and audio fetch.
const bytea = customType<{ data: Buffer; default: false }>({
  dataType() { return "bytea"; },
});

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
  // ── Multi-channel compliance gate (Phase 1: email-only enforcement) ──
  // The qualification rule for Kojie Talent Scout is: a contact is NOT a
  // qualified lead unless they have a valid email. Phone is optional/
  // nice-to-have. SMS is opt-in only (TCPA prior express written consent).
  //
  //  email_status:   'unknown' (legacy default) | 'valid' (syntax + MX +
  //                  confidence pass) | 'invalid_syntax' | 'invalid_domain'
  //                  | 'low_confidence' | 'bounced' | 'unsubscribed'
  //  phone_e164:     E.164-normalized phone (e.g. "+12025550123") so we
  //                  can dedupe / lookup / consent-check uniformly.
  //  phone_status:   'unknown' | 'valid' | 'invalid' | 'unknown_carrier'
  //  sms_consent_at: NULL means NO consent on record → SMS path closed.
  //                  Non-null timestamp = recruiter captured prior express
  //                  written consent (TCPA). Required before any SMS send.
  //  voice_consent_at: same shape, governs phone-agent calls.
  //  dnc_listed:     true after a DNC scrub flagged the number. Phase 3.
  //  data_country:   ISO-3166 alpha-2; drives which regulatory regime
  //                  applies (US|CA|GB|EU|...). Defaults to US per the
  //                  Phase 1 US-only scope. Inferred from phone country
  //                  code or LinkedIn location at ingestion time.
  emailStatus: text("email_status").notNull().default("unknown"),
  emailValidatedAt: timestamp("email_validated_at"),
  phoneE164: text("phone_e164"),
  phoneStatus: text("phone_status").notNull().default("unknown"),
  smsConsentAt: timestamp("sms_consent_at"),
  voiceConsentAt: timestamp("voice_consent_at"),
  dncListed: boolean("dnc_listed").notNull().default(false),
  dataCountry: text("data_country").notNull().default("US"),
  enrichmentRaw: jsonb("enrichment_raw"),
  ownerEmail: text("owner_email"),
  // Sovereign144 / LL144 §5-301 self-reported demographics. Optional —
  // shape governed by the deploying employer's category vocabulary, not
  // by us. Missing/null is treated as "prefer_not_to_say" by the bias
  // audit. See `services/biasAudit.ts`.
  selfReportedDemographicsJson: jsonb("self_reported_demographics_json"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ── Suppressions (CAN-SPAM / TCPA opt-out + bounce ledger) ─────────────────
// Append-only ledger of "do not contact" records. Every outbound send path
// (email, sms, voice) MUST consult this table before hitting the wire.
//
// Why a dedicated table instead of a flag on recruiting_contacts:
//   1. A suppression can exist for an email/phone we've never enriched into
//      a contact row (e.g. a Gmail bounce webhook arriving for an external
//      forwarder). Keying on the address itself makes the lookup channel-
//      first, contact-second.
//   2. Append-only history preserves the audit trail an auditor (or a
//      plaintiff's lawyer in a TCPA suit) will ask for.
//   3. Channel scoping ("email" | "sms" | "voice" | "all") lets a recruiter
//      remove a contact from one channel without nuking the others. A
//      person who replies "STOP" to an SMS hasn't opted out of email.
//
// Uniqueness is enforced via *partial* indexes (created in createIndexes.ts)
// so the same address can hold one row per (lower(address), channel) without
// rejecting independent (email, sms) suppressions for the same person.
export const recruitingSuppressionsTable = pgTable("recruiting_suppressions", {
  id: serial("id").primaryKey(),
  // Exactly one of email/phone is non-null on any given row. The route
  // layer validates this; the DB partial indexes assume it.
  email: text("email"),
  phone: text("phone"),
  channel: text("channel").notNull(),    // email | sms | voice | all
  reason: text("reason").notNull(),      // unsubscribe | bounce | complaint | manual | dnc | stop-keyword
  source: text("source").notNull().default("manual"), // unsubscribe-link | gmail-bounce | twilio-stop | manual | dnc-scrub
  notes: text("notes"),
  // Who/what suppressed this. For unsubscribe-link: 'self'; for recruiter
  // manual add: the recruiter's email; for webhooks: the provider name.
  createdBy: text("created_by"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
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
  // Optional employer label for first-party postings. NULL → render as the
  // platform brand ("Kojie.works"); set (e.g. "VirtuoCFO") for partner roles
  // the platform hosts on a partner's behalf so the public board shows the
  // real hiring company, not the platform.
  companyName: text("company_name"),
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

// ── Federal contract leads (USASpending.gov / SAM.gov) ─────────────────────
// Distinct from aggregated_jobs: these are CONTRACT AWARDS, not job postings.
// Strategic value for nuclear D&D recruiting: a company that just won a
// DOE-EM / NNSA decommissioning prime contract is about to staff up — this
// table is the "who's hiring next" signal that feeds straight back into the
// per-company Greenhouse/Lever/Workday slugs we already aggregate.
//
// Unique key is (source, awardId) so we can re-pull idempotently across
// keyword/agency searches without dup'ing rows. Source is currently always
// "usaspending"; "samgov" reserved for the upcoming-solicitations layer.
export const recruitingContractLeadsTable = pgTable("recruiting_contract_leads", {
  id: serial("id").primaryKey(),
  source: text("source").notNull(),                  // usaspending|samgov
  awardId: text("award_id").notNull(),               // USASpending's generated_internal_id
  recipientName: text("recipient_name").notNull(),   // the company we'd want to target
  recipientUei: text("recipient_uei"),               // SAM Unique Entity ID (12 chars)
  awardingAgency: text("awarding_agency"),           // e.g. "Department of Energy"
  awardingSubAgency: text("awarding_sub_agency"),    // e.g. "Office of Environmental Management"
  awardAmount: text("award_amount"),                 // stored as text — values exceed int4 ($B contracts)
  awardType: text("award_type"),                     // A|B|C|D contract type codes
  naicsCode: text("naics_code"),
  description: text("description"),                  // brief contract description
  actionDate: timestamp("action_date"),              // when the award was made
  popStartDate: timestamp("pop_start_date"),         // period of performance
  popEndDate: timestamp("pop_end_date"),
  // Free-text "search" used to discover this lead (e.g. "decommissioning",
  // "environmental management"). Lets the UI filter to leads from a
  // particular sourcing pass.
  searchKeyword: text("search_keyword"),
  raw: jsonb("raw"),
  fetchedAt: timestamp("fetched_at").defaultNow().notNull(),
}, (t) => ({
  sourceAwardUnique: uniqueIndex("recruiting_contract_leads_source_award_unique")
    .on(t.source, t.awardId),
  recipientIdx: index("recruiting_contract_leads_recipient_idx").on(t.recipientName),
}));

// ── Mood Boards (per-owner BDM intel briefs on a target company) ───────────
// A persistent "everything the LLM knows about this account" page for the
// BDM/AE about to walk into a meeting. Generated on-demand from a Gemini
// synthesis + Hunter domain-search + raw homepage fetch. Keyed by owner so
// each operator gets their own private brief; unique on (ownerKey, lower(
// companyName)) so re-running for the same company refreshes the existing
// row instead of duplicating.
export const recruitingMoodBoardsTable = pgTable("recruiting_mood_boards", {
  id: serial("id").primaryKey(),
  ownerKey: text("owner_key").notNull(),               // verified email OR guest:<uuid>
  companyName: text("company_name").notNull(),
  companyNameKey: text("company_name_key").notNull(),  // lower(trim(companyName)) for uniqueness
  domain: text("domain"),                              // e.g. "smartgridintegrations.com"
  homepageUrl: text("homepage_url"),                   // canonical https URL
  contactId: integer("contact_id").references(() => recruitingContactsTable.id), // optional bridge
  status: text("status").notNull().default("ready"),   // generating|ready|error
  errorMessage: text("error_message"),
  summary: text("summary"),                            // markdown — Gemini synthesis
  bdmAngle: text("bdm_angle"),                         // markdown — "how to win this account"
  decisionMakers: jsonb("decision_makers"),            // [{ name, title, email, linkedin, confidence }]
  pointsOfInterest: jsonb("points_of_interest"),       // [{ label, value, source }]
  websiteIntel: jsonb("website_intel"),                // { title, description, headings, techStack? }
  tags: jsonb("tags"),                                 // string[] — industry, region, focus areas
  raw: jsonb("raw"),                                   // full upstream payloads for debug/replay
  generatedAt: timestamp("generated_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => ({
  ownerCompanyUnique: uniqueIndex("recruiting_mood_boards_owner_company_unique")
    .on(t.ownerKey, t.companyNameKey),
  ownerIdx: index("recruiting_mood_boards_owner_idx").on(t.ownerKey),
}));

// ── Resumes (per scout) — parsed candidate intelligence layer ───────────────
// Uploaded once per (owner, scout, candidate) — the parsed JSON drives
// contact enrichment, scorecard fit, BDM angle grounding, and outbound
// call/email draft generation. We persist the raw extracted text so we
// can re-prompt the LLM with new instructions without re-uploading.
export const recruitingResumesTable = pgTable("recruiting_resumes", {
  id: serial("id").primaryKey(),
  ownerKey: text("owner_key").notNull(),
  scoutId: integer("scout_id")
    .references(() => recruiterSequencesTable.id, { onDelete: "cascade" }),
  contactId: integer("contact_id")
    .references(() => recruitingContactsTable.id, { onDelete: "set null" }),
  filename: text("filename").notNull(),
  objectPath: text("object_path"),
  objectSha256: text("object_sha256"),
  receivedApplicationId: integer("received_application_id"),
  mimeType: text("mime_type"),
  extractedText: text("extracted_text"),                 // raw text post-extraction (capped)
  parsed: jsonb("parsed"),                               // structured JSON from Gemini
  fitScore: integer("fit_score"),                        // 0..100 vs scout.tagsJson
  fitBreakdown: jsonb("fit_breakdown"),                  // {matched:[], missing:[], extra:[]}
  outboundDraft: jsonb("outbound_draft"),                // { email:{subject,body}, callOpener }
  // Discriminator for candidate-side self-applications written by
  // /recruiting/me/resume/apply/:scoutId (TRUE) vs recruiter-side
  // candidate uploads written by /recruiting/scouts/:id/resume (FALSE).
  // Backed by a partial unique index (owner_key, scout_id) WHERE
  // is_self_apply, which is the DB-enforced one-self-application-per-
  // (owner, scout) invariant. Using a dedicated column rather than
  // `contact_id IS NULL` because contact_id legitimately overlaps in
  // legacy data and because backfill heuristics over IS NULL would
  // mutate live self-apply rows on each restart.
  isSelfApply: boolean("is_self_apply").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => ({
  ownerScoutIdx: index("recruiting_resumes_owner_scout_idx").on(t.ownerKey, t.scoutId),
  scoutIdx: index("recruiting_resumes_scout_idx").on(t.scoutId),
  receivedApplicationUnique: uniqueIndex("recruiting_resumes_received_application_unique").on(t.ownerKey, t.receivedApplicationId),
}));

// ── User Resume (persistent, per-account "primary resume") ─────────────────
// One row per ownerKey. Stores the most recent resume the signed-in operator
// uploaded as their OWN resume (distinct from the per-scout candidate
// uploads in recruiting_resumes above). Re-used to fit-score against any
// scout without re-uploading. ownerKey is unique — a new upload overwrites.
export const recruitingUserResumesTable = pgTable("recruiting_user_resumes", {
  ownerKey: text("owner_key").primaryKey(),
  filename: text("filename").notNull(),
  mimeType: text("mime_type"),
  sizeBytes: integer("size_bytes"),
  extractedText: text("extracted_text"),                 // raw text post-extraction (capped)
  parsed: jsonb("parsed"),                               // structured JSON from Gemini
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ── Candidate job-board submissions (audit log) ───────────────────────────
// Records every "Submit my resume for this position" click from the public
// candidate Match page. Used for: (1) idempotency — same owner submitting
// to the same posting twice gets a friendly "already sent" instead of a
// duplicate email; (2) recruiter audit — the in-app inbox shows which
// candidates pushed themselves toward which roles; (3) abuse throttling
// — caps per ownerKey per day so a hostile guest can't spam the GMAIL_
// outbound channel.
//
// Source/externalId mirror recruiting_aggregated_jobs (same canonical
// keys per board) so we can later JOIN to enrich a stored submission
// with the cached posting body without re-fetching.
export const recruitingJobApplicationsTable = pgTable("recruiting_job_applications", {
  id: serial("id").primaryKey(),
  ownerKey: text("owner_key").notNull(),                  // email or guest:<uuid>
  source: text("source").notNull(),                       // usajobs|adzuna|jooble
  externalId: text("external_id").notNull(),              // upstream stable id
  jobTitle: text("job_title").notNull(),
  companyName: text("company_name"),
  location: text("location"),
  applyUrl: text("apply_url").notNull(),
  fitScore: integer("fit_score"),                         // 0..100 at submit time
  resumeFilename: text("resume_filename").notNull(),
  // Explicitly retained parsed evidence for this exact application. Never use
  // the account's mutable primary resume as a substitute at read time.
  resumeSnapshot: jsonb("resume_snapshot"),
  candidateEmail: text("candidate_email"),                // parsed from resume
  candidateName: text("candidate_name"),
  status: text("status").notNull().default("queued"),     // queued|emailed|failed
  emailMessageId: text("email_message_id"),               // Gmail RFC2822 id
  emailError: text("email_error"),
  notes: text("notes"),                                   // optional candidate note
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  ownerJobUnique: uniqueIndex("recruiting_job_applications_owner_job_unique")
    .on(t.ownerKey, t.source, t.externalId),
  ownerIdx: index("recruiting_job_applications_owner_idx").on(t.ownerKey),
  createdAtIdx: index("recruiting_job_applications_created_idx").on(t.createdAt),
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

// ── Saved jobs (per-owner bookmark on an aggregated posting) ───────────────
// Lets a signed-in user or anonymous session bookmark any aggregated job
// so it surfaces in the Saved tab on the Job Board. Owner is the same
// `ownerOf(req)` string used elsewhere (verified email or `guest:<uuid>`),
// so anonymous bookmarks survive across reloads via X-Recruiting-Session
// without bleeding between visitors. Unique on (owner, aggJobId) so a
// repeat POST is idempotent (ON CONFLICT DO NOTHING on the route).
export const recruitingSavedJobsTable = pgTable("recruiting_saved_jobs", {
  id: serial("id").primaryKey(),
  ownerKey: text("owner_key").notNull(),
  aggJobId: integer("agg_job_id").notNull().references(() => recruitingAggregatedJobsTable.id, { onDelete: "cascade" }),
  notes: text("notes"),
  savedAt: timestamp("saved_at").defaultNow().notNull(),
}, (t) => ({
  ownerJobUnique: uniqueIndex("recruiting_saved_jobs_owner_job_unique").on(t.ownerKey, t.aggJobId),
  ownerIdx: index("recruiting_saved_jobs_owner_idx").on(t.ownerKey),
}));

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

export const insertRecruitingSuppressionSchema = createInsertSchema(recruitingSuppressionsTable)
  .omit({ id: true, createdAt: true });
export type InsertRecruitingSuppression = z.infer<typeof insertRecruitingSuppressionSchema>;
export type RecruitingSuppression = typeof recruitingSuppressionsTable.$inferSelect;

// ═════════════════════════════════════════════════════════════════════════════
//  Talent Scout — Agent Loop
//  Layered ON TOP of recruiting_contacts/_companies. Admin-gated only.
// ═════════════════════════════════════════════════════════════════════════════

// ── Orgs (workspace boundary for sequences/messages/feedback) ───────────────
export const recruiterOrgsTable = pgTable("recruiter_orgs", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  ownerEmail: text("owner_email").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const recruiterOrgMembersTable = pgTable("recruiter_org_members", {
  id: serial("id").primaryKey(),
  orgId: integer("org_id").notNull().references(() => recruiterOrgsTable.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: text("role").notNull().default("member"), // admin|member
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  orgEmailUnique: uniqueIndex("recruiter_org_members_org_email_unique").on(t.orgId, t.email),
}));

// ── Scouts (sequences) — saved sourcing brief for the agent ─────────────────
export const recruiterSequencesTable = pgTable("recruiter_sequences", {
  id: serial("id").primaryKey(),
  orgId: integer("org_id").references(() => recruiterOrgsTable.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  roleTitle: text("role_title").notNull(),
  brief: text("brief").notNull(),
  requirements: text("requirements"),
  // Professional vertical the scout belongs to (e.g. "nuclear", "medical",
  // "legal", "engineering"). Used to group/filter the Scouts page so a
  // multi-vertical Talent Scout deployment can keep nuclear-D&D scouts
  // separate from medical or legal scouts. Legacy rows backfill to
  // "nuclear" via the migration in createIndexes.ts. Free-form (not an
  // enum) so deploying recruiters can spin up new verticals without a
  // schema change. Indexed for the Scouts page group-by.
  vertical: text("vertical").default("nuclear").notNull(),
  // Tag→weight map learned from feedback. {} on create.
  weightsJson: jsonb("weights_json").$type<Record<string, number>>().default({}).notNull(),
  // Source tags extracted from brief+requirements at create/update time.
  tagsJson: jsonb("tags_json").$type<string[]>().default([]).notNull(),
  // Gilbert BEM rubric layer (Phase 1):
  //   bemClassificationJson  : { tag → cell-code } cached at write time.
  //   bemCellWeightsJson     : { K|C|M|I|T|E → weight } operator-tunable.
  // Both default to {} on legacy rows; the route layer fills them from
  // defaults on next update. Backwards compatible by construction.
  bemClassificationJson: jsonb("bem_classification_json").$type<Record<string, string>>().default({}).notNull(),
  bemCellWeightsJson: jsonb("bem_cell_weights_json").$type<Record<string, number>>().default({}).notNull(),
  // ExPerT Task C — Performance Description: work relationships and
  // performance conditions captured as a structured blob. Accomplishments
  // get their own normalized table (`recruiter_accomplishments`) because
  // they're queried/joined per-qualification.
  performanceDescriptionJson: jsonb("performance_description_json")
    .$type<{
      workRelationships?: {
        supervisors?: string;
        subordinates?: string;
        customers?: string;
      };
      conditions?: {
        careerPath?: string;
        workNature?: string;
        schedule?: string;
        tools?: string;
        environment?: string;
        security?: "low" | "medium" | "high" | "";
        salary?: "below" | "average" | "above" | "";
        benefits?: "below" | "average" | "above" | "";
      };
    }>()
    .default({})
    .notNull(),
  status: text("status").notNull().default("active"), // active|paused|archived
  // Sovereign144 / Platt calibration of raw score → P(reply). Refit on
  // demand from historic sent/replied pairs. Null until first calibration.
  calibrationJson: jsonb("calibration_json").$type<{
    A: number;
    B: number;
    n: number;
    positives: number;
    scoreMin: number;
    scoreMax: number;
    trustworthy: boolean;
    trainLogLoss: number;
    fittedAt: string;
  } | null>(),
  // Phase-2 bidirectional AI dialog flag. When true, the dialog route
  // dispatches outbound calls with TwiML <Connect><Stream> wiring the
  // candidate through ElevenLabs Conversational AI. When false (default
  // for legacy rows), only the Phase-1 recorded-opener + <Record> flow
  // is available — even if a UI button is wired, the API will 400.
  useVoiceDialog: boolean("use_voice_dialog").notNull().default(false),
  // Optional per-sequence override for the ElevenLabs ConvAI agent ID.
  // Falls back to process.env.ELEVENLABS_AGENT_ID when null. Lets one
  // workspace run multiple recruiter personas (e.g. nuclear-D&D vs
  // medical) with different system prompts and voices.
  voiceAgentId: text("voice_agent_id"),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => ({
  orgIdx: index("recruiter_sequences_org_idx").on(t.orgId),
  createdByIdx: index("recruiter_sequences_created_by_idx").on(t.createdBy),
}));

export const recruiterSequenceStepsTable = pgTable("recruiter_sequence_steps", {
  id: serial("id").primaryKey(),
  sequenceId: integer("sequence_id").notNull().references(() => recruiterSequencesTable.id, { onDelete: "cascade" }),
  orderIdx: integer("order_idx").notNull(),
  kind: text("kind").notNull(),                  // search|outreach|wait
  configJson: jsonb("config_json").$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  seqIdx: index("recruiter_sequence_steps_seq_idx").on(t.sequenceId),
}));

// ── Agent runs (one per "run now" press) ────────────────────────────────────
export const recruiterAgentRunsTable = pgTable("recruiter_agent_runs", {
  id: serial("id").primaryKey(),
  sequenceId: integer("sequence_id").notNull().references(() => recruiterSequencesTable.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("queued"), // queued|running|completed|failed
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  candidatesFound: integer("candidates_found").default(0).notNull(),
  draftsCreated: integer("drafts_created").default(0).notNull(),
  summaryJson: jsonb("summary_json").$type<Record<string, unknown>>(),
  error: text("error"),
  triggeredBy: text("triggered_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  seqIdx: index("recruiter_agent_runs_seq_idx").on(t.sequenceId),
}));

// ── Messages (drafts → approved → sent) ─────────────────────────────────────
export const recruiterMessagesTable = pgTable("recruiter_messages", {
  id: serial("id").primaryKey(),
  sequenceId: integer("sequence_id").notNull().references(() => recruiterSequencesTable.id, { onDelete: "cascade" }),
  contactId: integer("contact_id").notNull().references(() => recruitingContactsTable.id, { onDelete: "cascade" }),
  runId: integer("run_id").references(() => recruiterAgentRunsTable.id, { onDelete: "set null" }),
  channel: text("channel").notNull().default("email"),  // email only for now
  subject: text("subject").notNull(),
  bodyMd: text("body_md").notNull(),
  bodyHtml: text("body_html"),
  status: text("status").notNull().default("draft"),    // draft|approved|sent|failed|bounced|replied
  candidateScore: integer("candidate_score"),           // *100 for integer storage
  approvedBy: text("approved_by"),
  approvedAt: timestamp("approved_at"),
  sentAt: timestamp("sent_at"),
  resendMessageId: text("resend_message_id"),
  failureReason: text("failure_reason"),
  // RFC 2822 In-Reply-To header value for inbound rows (status='inbound'),
  // matched against an earlier outbound's resend_message_id so we can flip
  // the original draft's status to 'replied' and advance the pipeline.
  inReplyToId: text("in_reply_to_id"),
  // Gmail IMAP UID for inbound messages — used as a dedup key so the
  // poller never imports the same inbox message twice.
  gmailUid: text("gmail_uid"),
  // ExPerT must-gate (recruiter-selection): when a candidate fails one or
  // more 'must' qualifications, the run handler writes the draft as
  // status='rejected' with the failing qualification IDs + their output
  // nouns here so the inbox can surface WHY without re-running the gate.
  missingMustsJson: jsonb("missing_musts_json").$type<{ id: number; outputNoun: string }[]>(),
  // Follow-up sequencer: when followupSequencer.ts auto-drafts a nudge for a
  // sent message that hasn't received a reply after 3 business days, the new
  // draft's followup_of_id points at the parent sent row. Lets us:
  //   • Idempotency — skip generating a 2nd follow-up if one already exists.
  //   • UI threading — show "follow-up of msg #N" in the inbox.
  //   • Stop generating once the parent flips to 'replied'.
  followupOfId: integer("followup_of_id"),
  // ── Reply triage (inbound only) ──────────────────────────────────────────
  // Filled by services/llmReplyTriage.ts either on-demand (UI button) or
  // best-effort right after recruiterMailScheduler.ts ingests an inbound
  // row. We never block the inbound insert on the LLM — if triage fails
  // these stay null and the UI shows an "Untriaged" pill + retry button.
  //   intentLabel    — one of interested | not_interested | out_of_office |
  //                    referral | question | other
  //   intentConfidence — 0..100 (model's self-rated certainty)
  //   intentRationale — one-sentence WHY (auditable, shown on hover)
  //   suggestedReplyMd — markdown draft the recruiter can edit + send
  //   triagedAt      — when the triage ran; null = never triaged
  intentLabel: text("intent_label"),
  intentConfidence: integer("intent_confidence"),
  intentRationale: text("intent_rationale"),
  suggestedReplyMd: text("suggested_reply_md"),
  triagedAt: timestamp("triaged_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  seqIdx: index("recruiter_messages_seq_idx").on(t.sequenceId),
  contactIdx: index("recruiter_messages_contact_idx").on(t.contactId),
  statusIdx: index("recruiter_messages_status_idx").on(t.status),
}));

// ── Feedback (signal that drives weight updates) ────────────────────────────
export const recruiterFeedbackTable = pgTable("recruiter_feedback", {
  id: serial("id").primaryKey(),
  sequenceId: integer("sequence_id").notNull().references(() => recruiterSequencesTable.id, { onDelete: "cascade" }),
  contactId: integer("contact_id").notNull().references(() => recruitingContactsTable.id, { onDelete: "cascade" }),
  runId: integer("run_id").references(() => recruiterAgentRunsTable.id, { onDelete: "set null" }),
  signal: text("signal").notNull(),                     // accept|reject|skip|reply
  reason: text("reason"),
  // Snapshot of the per-tag deltas applied for this signal — auditable.
  weightDeltaJson: jsonb("weight_delta_json").$type<Record<string, number>>().default({}).notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  seqIdx: index("recruiter_feedback_seq_idx").on(t.sequenceId),
  contactIdx: index("recruiter_feedback_contact_idx").on(t.contactId),
}));

// ── Insert schemas + types ─────────────────────────────────────────────────
export const insertRecruiterOrgSchema = createInsertSchema(recruiterOrgsTable)
  .omit({ id: true, createdAt: true });
export type InsertRecruiterOrg = z.infer<typeof insertRecruiterOrgSchema>;
export type RecruiterOrg = typeof recruiterOrgsTable.$inferSelect;

export const insertRecruiterSequenceSchema = createInsertSchema(recruiterSequencesTable)
  .omit({
    id: true, createdAt: true, updatedAt: true,
    weightsJson: true, tagsJson: true,
    bemClassificationJson: true, bemCellWeightsJson: true,
    performanceDescriptionJson: true,
  });
export type InsertRecruiterSequence = z.infer<typeof insertRecruiterSequenceSchema>;
export type RecruiterSequence = typeof recruiterSequencesTable.$inferSelect;

export const insertRecruiterAgentRunSchema = createInsertSchema(recruiterAgentRunsTable)
  .omit({ id: true, createdAt: true });
export type InsertRecruiterAgentRun = z.infer<typeof insertRecruiterAgentRunSchema>;
export type RecruiterAgentRun = typeof recruiterAgentRunsTable.$inferSelect;

export const insertRecruiterMessageSchema = createInsertSchema(recruiterMessagesTable)
  .omit({ id: true, createdAt: true });
export type InsertRecruiterMessage = z.infer<typeof insertRecruiterMessageSchema>;
export type RecruiterMessage = typeof recruiterMessagesTable.$inferSelect;

export const insertRecruiterFeedbackSchema = createInsertSchema(recruiterFeedbackTable)
  .omit({ id: true, createdAt: true });
export type InsertRecruiterFeedback = z.infer<typeof insertRecruiterFeedbackSchema>;
export type RecruiterFeedback = typeof recruiterFeedbackTable.$inferSelect;

// ═════════════════════════════════════════════════════════════════════════════
//  ExPerT Selection Layer — Tasks C, D, F.9-10, H
//
//  Adds first-class Performance Description (Accomplishments) + Selection
//  Criteria (Must/Desired qualifications) + Structured Interview Kit
//  (questions, sessions, responses). Layered ON TOP of recruiter_sequences.
//  Everything here is admin-gated through the same /recruiter router prefix.
// ═════════════════════════════════════════════════════════════════════════════

// ── Major Accomplishments produced by the targeted job (ExPerT Task C) ─────
export const recruiterAccomplishmentsTable = pgTable("recruiter_accomplishments", {
  id: serial("id").primaryKey(),
  sequenceId: integer("sequence_id").notNull().references(() => recruiterSequencesTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),                        // output noun (e.g. "Accurate turbine diagnoses")
  timePct: integer("time_pct"),                        // estimated % time spent producing
  // ExPerT criteria categories: cost_materials, cost_supervision, cost_labor,
  // accuracy, novelty, class, timeliness, rate, volume
  criteriaCategoriesJson: jsonb("criteria_categories_json").$type<string[]>().default([]).notNull(),
  criteriaText: text("criteria_text"),                 // free-form per-output standards
  orderIdx: integer("order_idx").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => ({
  seqIdx: index("recruiter_accomplishments_seq_idx").on(t.sequenceId),
}));

// ── Selection Criteria — Must vs Desired qualifications (ExPerT Task D) ────
export const recruiterQualificationsTable = pgTable("recruiter_qualifications", {
  id: serial("id").primaryKey(),
  sequenceId: integer("sequence_id").notNull().references(() => recruiterSequencesTable.id, { onDelete: "cascade" }),
  accomplishmentId: integer("accomplishment_id").references(() => recruiterAccomplishmentsTable.id, { onDelete: "set null" }),
  kind: text("kind").notNull(),                        // "must" | "desired"
  outputNoun: text("output_noun").notNull(),           // what the candidate must produce
  proficiency: text("proficiency"),                    // entry-level standard
  bemCell: text("bem_cell"),                           // K|C|M|I|T|E (nullable for legacy/unknown)
  // Detection pattern for the must-gate. Comma-separated lowercase tag list:
  // a candidate's profile-tag set must contain AT LEAST ONE of these for a
  // 'must' qualification to count as satisfied. For 'desired' quals this is
  // optional metadata; scoring uses the interview rating instead.
  signalPattern: text("signal_pattern"),
  // Operator-elicited weight from the forced-choice matrix (Task H.1).
  // Defaults to 1; range typically 1..N where N = qual count + 1.
  weight: integer("weight").notNull().default(1),
  orderIdx: integer("order_idx").default(0).notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => ({
  seqIdx: index("recruiter_qualifications_seq_idx").on(t.sequenceId),
  accomplishmentIdx: index("recruiter_qualifications_accomplishment_idx").on(t.accomplishmentId),
}));

// ── Interview question bank tied to a qualification (ExPerT Task F.10) ─────
export const recruiterInterviewQuestionsTable = pgTable("recruiter_interview_questions", {
  id: serial("id").primaryKey(),
  qualificationId: integer("qualification_id").notNull().references(() => recruiterQualificationsTable.id, { onDelete: "cascade" }),
  prompt: text("prompt").notNull(),
  // Behaviorally-anchored rating scale. Stored as [{score, anchor}] where
  // score is 1..5 and anchor is the observable behavior that earns that score.
  ratingAnchorsJson: jsonb("rating_anchors_json")
    .$type<{ score: number; anchor: string }[]>()
    .default([])
    .notNull(),
  orderIdx: integer("order_idx").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  qualIdx: index("recruiter_interview_questions_qual_idx").on(t.qualificationId),
}));

// ── Interview sessions — one per (contact, sequence) interview event ───────
export const recruiterInterviewSessionsTable = pgTable("recruiter_interview_sessions", {
  id: serial("id").primaryKey(),
  sequenceId: integer("sequence_id").notNull().references(() => recruiterSequencesTable.id, { onDelete: "cascade" }),
  contactId: integer("contact_id").notNull().references(() => recruitingContactsTable.id, { onDelete: "cascade" }),
  messageId: integer("message_id").references(() => recruiterMessagesTable.id, { onDelete: "set null" }),
  interviewerEmail: text("interviewer_email").notNull(),
  status: text("status").notNull().default("in_progress"), // in_progress|completed
  // ExPerT Task F.7 four-bucket recommendation
  recommendation: text("recommendation"),                  // top|possible|reject|other_position
  // Deterministic final score: Σ (qualification.weight × response.rating)
  // stored ×100 for integer fidelity. Null until finalize.
  finalScore: integer("final_score"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
}, (t) => ({
  seqIdx: index("recruiter_interview_sessions_seq_idx").on(t.sequenceId),
  contactIdx: index("recruiter_interview_sessions_contact_idx").on(t.contactId),
  msgIdx: index("recruiter_interview_sessions_msg_idx").on(t.messageId),
}));

// ── Captured per-question ratings ──────────────────────────────────────────
export const recruiterInterviewResponsesTable = pgTable("recruiter_interview_responses", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").notNull().references(() => recruiterInterviewSessionsTable.id, { onDelete: "cascade" }),
  questionId: integer("question_id").notNull().references(() => recruiterInterviewQuestionsTable.id, { onDelete: "cascade" }),
  rating: integer("rating").notNull(),                      // 1..5
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  sessionQuestionUnique: uniqueIndex("recruiter_interview_responses_sq_unique").on(t.sessionId, t.questionId),
  sessionIdx: index("recruiter_interview_responses_session_idx").on(t.sessionId),
}));

// ── Insert schemas + types for the selection layer ─────────────────────────
export const insertRecruiterAccomplishmentSchema = createInsertSchema(recruiterAccomplishmentsTable)
  .omit({ id: true, createdAt: true, updatedAt: true });
export type InsertRecruiterAccomplishment = z.infer<typeof insertRecruiterAccomplishmentSchema>;
export type RecruiterAccomplishment = typeof recruiterAccomplishmentsTable.$inferSelect;

export const insertRecruiterQualificationSchema = createInsertSchema(recruiterQualificationsTable)
  .omit({ id: true, createdAt: true, updatedAt: true });
export type InsertRecruiterQualification = z.infer<typeof insertRecruiterQualificationSchema>;
export type RecruiterQualification = typeof recruiterQualificationsTable.$inferSelect;

export const insertRecruiterInterviewQuestionSchema = createInsertSchema(recruiterInterviewQuestionsTable)
  .omit({ id: true, createdAt: true });
export type InsertRecruiterInterviewQuestion = z.infer<typeof insertRecruiterInterviewQuestionSchema>;
export type RecruiterInterviewQuestion = typeof recruiterInterviewQuestionsTable.$inferSelect;

export const insertRecruiterInterviewSessionSchema = createInsertSchema(recruiterInterviewSessionsTable)
  .omit({ id: true, createdAt: true, completedAt: true, finalScore: true });
export type InsertRecruiterInterviewSession = z.infer<typeof insertRecruiterInterviewSessionSchema>;
export type RecruiterInterviewSession = typeof recruiterInterviewSessionsTable.$inferSelect;

export const insertRecruiterInterviewResponseSchema = createInsertSchema(recruiterInterviewResponsesTable)
  .omit({ id: true, createdAt: true });
export type InsertRecruiterInterviewResponse = z.infer<typeof insertRecruiterInterviewResponseSchema>;
export type RecruiterInterviewResponse = typeof recruiterInterviewResponsesTable.$inferSelect;

// ── Outbound voice calls (Twilio + ElevenLabs) ──────────────────────────────
// One row per dialing attempt. `openerAudio` holds the pre-generated MP3
// bytes so Twilio can fetch them from our public TwiML endpoint even after
// an api-server restart between dial and audio fetch.
export const recruiterCallsTable = pgTable("recruiter_calls", {
  id: serial("id").primaryKey(),
  contactId: integer("contact_id").references(() => recruitingContactsTable.id),
  sequenceId: integer("sequence_id"),
  twilioCallSid: text("twilio_call_sid"),
  direction: text("direction").notNull().default("outbound"),
  status: text("status").notNull().default("queued"),
  // queued|initiated|ringing|in-progress|completed|busy|failed|no-answer|canceled
  fromNumber: text("from_number"),
  toNumber: text("to_number").notNull(),
  startedAt: timestamp("started_at"),
  answeredAt: timestamp("answered_at"),
  endedAt: timestamp("ended_at"),
  durationSec: integer("duration_sec"),
  recordingUrl: text("recording_url"),
  recordingSid: text("recording_sid"),
  transcript: jsonb("transcript"),
  aiSummary: text("ai_summary"),
  openerScript: text("opener_script").notNull(),
  openerAudio: bytea("opener_audio"),
  voiceId: text("voice_id"),
  voiceProvider: text("voice_provider"), // elevenlabs|twilio-say|elevenlabs-convai
  // ElevenLabs ConvAI agent ID snapshotted at dispatch time. Stored on
  // the call row (not just the sequence) so that an audit of "what
  // agent answered this call" is stable even if the sequence is later
  // edited to use a different agent. Null for Phase-1 recorded-opener
  // calls.
  voiceAgentId: text("voice_agent_id"),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  callSidUnique: uniqueIndex("recruiter_calls_twilio_sid_unique")
    .on(t.twilioCallSid),
  contactIdx: index("recruiter_calls_contact_idx").on(t.contactId),
  createdByIdx: index("recruiter_calls_created_by_idx").on(t.createdBy),
}));

export type RecruiterCall = typeof recruiterCallsTable.$inferSelect;

// ── Hunter per-user credit usage ─────────────────────────────────────────────
// Tracks Hunter API calls per owner per calendar month. One row per
// (ownerKey, periodMonth) pair. `ownerKey` matches the same key the routes
// scope contacts/pipeline by — either a verified email (lowercased) or
// `guest:<uuid>`. `creditsUsed` is incremented on every successful Hunter
// response (find-email, domain-search, bulk-reveal=N per unique domain,
// mood-board enrichment, recruiter-agent reveal fallback). Quota caps live
// in code (artifacts/api-server/src/lib/hunterQuota.ts) so they can be
// tuned without a migration.
export const recruiterHunterUsageTable = pgTable("recruiter_hunter_usage", {
  id: serial("id").primaryKey(),
  ownerKey: text("owner_key").notNull(),
  periodMonth: text("period_month").notNull(), // "YYYY-MM" UTC
  creditsUsed: integer("credits_used").notNull().default(0),
  lastUsedAt: timestamp("last_used_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  ownerPeriodUnique: uniqueIndex("recruiter_hunter_usage_owner_period_unique")
    .on(t.ownerKey, t.periodMonth),
  ownerIdx: index("recruiter_hunter_usage_owner_idx").on(t.ownerKey),
}));

export type RecruiterHunterUsage = typeof recruiterHunterUsageTable.$inferSelect;
