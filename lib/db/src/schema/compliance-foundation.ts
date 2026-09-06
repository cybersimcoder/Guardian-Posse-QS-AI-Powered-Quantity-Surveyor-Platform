/**
 * Shared compliance evidence foundation.
 *
 * This is deliberately a metadata and custody layer, not another document
 * repository.  Evidence bytes remain in their system of record (for example
 * AI Governance Evidence or Guardian QS); this schema records immutable
 * references, hashes, reviews, and decisions needed to broker them.
 */
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { projectsTable } from "./projects";

export const catalogAvailability = pgEnum("compliance_catalog_availability", ["AVAILABLE", "PARTIAL", "ABSENT"]);
export const applicabilityStatus = pgEnum("compliance_applicability_status", ["APPLICABLE", "NOT_APPLICABLE", "PENDING"]);
export const evidenceStatus = pgEnum("compliance_evidence_status", ["MISSING", "COLLECTED", "ACCEPTED", "REJECTED", "STALE", "NOT_APPLICABLE"]);
export const verificationOutcome = pgEnum("compliance_verification_outcome", ["PASS", "FAIL", "INCONCLUSIVE"]);
export const reviewDecision = pgEnum("compliance_review_decision", ["ACCEPTED", "REJECTED"]);
export const poamStatus = pgEnum("compliance_poam_status", ["OPEN", "IN_PROGRESS", "CLOSED", "CANCELLED"]);

/** Authoritative/source-owned catalog metadata.  ABSENT and PARTIAL are claims boundaries, not compliance states. */
export const complianceFrameworkVersionsTable = pgTable("compliance_framework_versions", {
  id: serial("id").primaryKey(),
  frameworkKey: text("framework_key").notNull(),
  frameworkName: text("framework_name").notNull(),
  version: text("version").notNull(),
  publisher: text("publisher").notNull(),
  sourceUri: text("source_uri").notNull(),
  sourceReference: text("source_reference").notNull(),
  sourceSha256: text("source_sha256"),
  importedBy: text("imported_by"),
  reverifiedBy: text("reverified_by"),
  approvedBy: text("approved_by"),
  lastReverifiedAt: timestamp("last_reverified_at", { withTimezone: true }),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  availability: catalogAvailability("availability").notNull().default("AVAILABLE"),
  authoritativeLocalSource: boolean("authoritative_local_source").notNull().default(false),
  importedAt: timestamp("imported_at", { withTimezone: true }).defaultNow().notNull(),
  retiredAt: timestamp("retired_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  frameworkVersionUnique: uniqueIndex("compliance_framework_version_unique").on(t.frameworkKey, t.version),
  availabilityIndex: index("compliance_framework_availability_idx").on(t.availability),
}));

/** Private immutable publisher artifacts backing an authoritative catalog.  These
 * are source custody records, explicitly not submitted compliance evidence. */
export const complianceFrameworkSourceObjectsTable = pgTable("compliance_framework_source_objects", {
  id: serial("id").primaryKey(),
  frameworkVersionId: integer("framework_version_id").notNull().references(() => complianceFrameworkVersionsTable.id, { onDelete: "cascade" }),
  sourceKey: text("source_key").notNull(),
  sourceUri: text("source_uri").notNull(),
  objectPath: text("object_path").notNull(),
  objectGeneration: text("object_generation").notNull(),
  byteSize: integer("byte_size").notNull(),
  contentType: text("content_type").notNull(),
  sha256: text("sha256").notNull(),
  importedBy: text("imported_by").notNull(),
  importedAt: timestamp("imported_at", { withTimezone: true }).defaultNow().notNull(),
  reverifiedBy: text("reverified_by"),
  lastReverifiedAt: timestamp("last_reverified_at", { withTimezone: true }),
}, (t) => ({
  sourceObjectUnique: uniqueIndex("compliance_framework_source_object_unique").on(t.frameworkVersionId, t.sourceKey),
  sourceObjectHash: check("compliance_framework_source_object_sha256", sql`${t.sha256} ~ '^[a-f0-9]{64}$'`),
  sourceObjectGeneration: check("compliance_framework_source_object_generation", sql`${t.objectGeneration} ~ '^[0-9]+$'`),
}));

/** A requirement/control is catalog text, never evidence and never an implementation claim. */
export const complianceRequirementsTable = pgTable("compliance_requirements", {
  id: serial("id").primaryKey(),
  frameworkVersionId: integer("framework_version_id").notNull().references(() => complianceFrameworkVersionsTable.id, { onDelete: "cascade" }),
  controlKey: text("control_key").notNull(),
  title: text("title").notNull(),
  requirementText: text("requirement_text").notNull(),
  sourceLocator: text("source_locator").notNull(),
  sourceExcerpt: text("source_excerpt"),
  catalogDepth: catalogAvailability("catalog_depth").notNull().default("AVAILABLE"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  requirementUnique: uniqueIndex("compliance_requirement_unique").on(t.frameworkVersionId, t.controlKey),
  frameworkIndex: index("compliance_requirement_framework_idx").on(t.frameworkVersionId),
}));

export const complianceAssessmentObjectivesTable = pgTable("compliance_assessment_objectives", {
  id: serial("id").primaryKey(),
  requirementId: integer("requirement_id").notNull().references(() => complianceRequirementsTable.id, { onDelete: "cascade" }),
  objectiveKey: text("objective_key").notNull(),
  objectiveText: text("objective_text").notNull(),
  assessmentMethods: jsonb("assessment_methods").notNull().$type<string[]>(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  objectiveUnique: uniqueIndex("compliance_assessment_objective_unique").on(t.requirementId, t.objectiveKey),
}));

/** Bounded Guardian QS operational system registered for a nuclear pilot. */
export const nuclearPilotSystemsTable = pgTable("nuclear_pilot_systems", {
  id: serial("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  systemName: text("system_name").notNull(),
  systemBoundary: text("system_boundary").notNull(),
  operationalWorkspace: text("operational_workspace").notNull().default("guardian-qs"),
  active: boolean("active").notNull().default(true),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  pilotTenantProjectUnique: uniqueIndex("nuclear_pilot_tenant_project_unique").on(t.tenantId, t.projectId),
  pilotTenantIndex: index("nuclear_pilot_tenant_idx").on(t.tenantId),
}));

/** Applicability has an explicit rationale even for N/A; no implicit exclusions. */
export const complianceApplicabilityDecisionsTable = pgTable("compliance_applicability_decisions", {
  id: serial("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  pilotSystemId: integer("pilot_system_id").notNull().references(() => nuclearPilotSystemsTable.id, { onDelete: "cascade" }),
  requirementId: integer("requirement_id").notNull().references(() => complianceRequirementsTable.id),
  decision: applicabilityStatus("decision").notNull(),
  rationale: text("rationale").notNull(),
  decidedBy: text("decided_by").notNull(),
  decidedAt: timestamp("decided_at", { withTimezone: true }).defaultNow().notNull(),
  supersedesId: integer("supersedes_id"),
}, (t) => ({
  applicabilityUnique: uniqueIndex("compliance_applicability_unique").on(t.tenantId, t.pilotSystemId, t.requirementId),
  pilotIndex: index("compliance_applicability_pilot_idx").on(t.tenantId, t.pilotSystemId),
  rationaleRequiredForNa: check("compliance_na_rationale_required", sql`${t.decision} <> 'NOT_APPLICABLE' OR length(trim(${t.rationale})) > 0`),
}));

export const complianceImplementationStatementsTable = pgTable("compliance_implementation_statements", {
  id: serial("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  applicabilityDecisionId: integer("applicability_decision_id").notNull().references(() => complianceApplicabilityDecisionsTable.id, { onDelete: "cascade" }),
  statement: text("statement").notNull(),
  ownerActorId: text("owner_actor_id").notNull(),
  statedBy: text("stated_by").notNull(),
  statedAt: timestamp("stated_at", { withTimezone: true }).defaultNow().notNull(),
  supersededAt: timestamp("superseded_at", { withTimezone: true }),
}, (t) => ({
  statementTenantIndex: index("compliance_statement_tenant_idx").on(t.tenantId),
}));

export const complianceRequiredEvidenceTypesTable = pgTable("compliance_required_evidence_types", {
  id: serial("id").primaryKey(),
  requirementId: integer("requirement_id").notNull().references(() => complianceRequirementsTable.id, { onDelete: "cascade" }),
  evidenceType: text("evidence_type").notNull(),
  description: text("description").notNull(),
  cadenceDays: integer("cadence_days"),
  requiredForAcceptance: boolean("required_for_acceptance").notNull().default(true),
}, (t) => ({
  requiredEvidenceUnique: uniqueIndex("compliance_required_evidence_unique").on(t.requirementId, t.evidenceType),
}));

/**
 * An evidence reference has no payload/body column.  `assetUri` points to the
 * source system; its hash and signature make the brokered reference auditable.
 */
export const complianceSubmittedEvidenceReferencesTable = pgTable("compliance_submitted_evidence_references", {
  id: serial("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  pilotSystemId: integer("pilot_system_id").notNull().references(() => nuclearPilotSystemsTable.id, { onDelete: "cascade" }),
  requiredEvidenceTypeId: integer("required_evidence_type_id").references(() => complianceRequiredEvidenceTypesTable.id),
  sourceSystem: text("source_system").notNull(),
  externalReference: text("external_reference").notNull(),
  assetUri: text("asset_uri").notNull(),
  sha256: text("sha256").notNull(),
  signature: text("signature"),
  signatureAlgorithm: text("signature_algorithm"),
  observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
  lastReverifiedAt: timestamp("last_reverified_at", { withTimezone: true }),
  sourceVerificationStatus: text("source_verification_status").notNull().default("VERIFIED"),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  submittedBy: text("submitted_by").notNull(),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  evidenceTenantIndex: index("compliance_evidence_tenant_idx").on(t.tenantId, t.pilotSystemId),
  evidenceReferenceUnique: uniqueIndex("compliance_evidence_reference_unique").on(t.tenantId, t.sourceSystem, t.externalReference, t.sha256),
  hashFormat: check("compliance_evidence_sha256_format", sql`${t.sha256} ~ '^[a-f0-9]{64}$'`),
}));

/** Durable server-side copy of a broker proposal's stable identifiers.  It
 * intentionally excludes the caller's envelope; reviews reload this state and
 * re-verify the source before making a decision. */
export const complianceBrokerProposalsTable = pgTable("compliance_broker_proposals", {
  id: serial("id").primaryKey(),
  proposalId: text("proposal_id").notNull(),
  tenantId: text("tenant_id").notNull(),
  pilotSystemId: integer("pilot_system_id").references(() => nuclearPilotSystemsTable.id, { onDelete: "cascade" }),
  projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  requirementId: integer("requirement_id").references(() => complianceRequirementsTable.id),
  controlCandidate: text("control_candidate").notNull(),
  systemKey: text("system_key").notNull(),
  assetReference: text("asset_reference").notNull(),
  sourceClass: text("source_class").notNull(),
  sourceRecord: text("source_record").notNull(),
  proposedBy: text("proposed_by").notNull(),
  evidenceReferenceId: integer("evidence_reference_id").references(() => complianceSubmittedEvidenceReferencesTable.id),
  state: text("state").notNull().default("PENDING"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
}, (t) => ({
  proposalUnique: uniqueIndex("compliance_broker_proposal_unique").on(t.tenantId, t.proposalId),
  proposalTenantIndex: index("compliance_broker_proposal_tenant_idx").on(t.tenantId, t.projectId),
}));

export const complianceVerificationResultsTable = pgTable("compliance_verification_results", {
  id: serial("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  applicabilityDecisionId: integer("applicability_decision_id").notNull().references(() => complianceApplicabilityDecisionsTable.id, { onDelete: "cascade" }),
  evidenceReferenceId: integer("evidence_reference_id").references(() => complianceSubmittedEvidenceReferencesTable.id),
  outcome: verificationOutcome("outcome").notNull(),
  verifierActorId: text("verifier_actor_id").notNull(),
  verificationMethod: text("verification_method").notNull(),
  findings: text("findings").notNull(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }).defaultNow().notNull(),
  validUntil: timestamp("valid_until", { withTimezone: true }),
}, (t) => ({
  verificationTenantIndex: index("compliance_verification_tenant_idx").on(t.tenantId, t.applicabilityDecisionId),
}));

/** A verification is not acceptance.  An independent reviewer records acceptance separately. */
export const complianceIndependentReviewsTable = pgTable("compliance_independent_reviews", {
  id: serial("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  verificationResultId: integer("verification_result_id").notNull().references(() => complianceVerificationResultsTable.id, { onDelete: "cascade" }),
  reviewerActorId: text("reviewer_actor_id").notNull(),
  verifierActorId: text("verifier_actor_id").notNull(),
  decision: reviewDecision("decision").notNull(),
  rationale: text("rationale").notNull(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  independentReviewUnique: uniqueIndex("compliance_independent_review_unique").on(t.verificationResultId),
  reviewerMustDiffer: check("compliance_independent_reviewer_required", sql`${t.reviewerActorId} <> ${t.verifierActorId}`),
}));

/** Current displayed status is a projection; it must be supported by the review and verification records above. */
export const complianceRequirementStatusesTable = pgTable("compliance_requirement_statuses", {
  id: serial("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  applicabilityDecisionId: integer("applicability_decision_id").notNull().references(() => complianceApplicabilityDecisionsTable.id, { onDelete: "cascade" }),
  status: evidenceStatus("status").notNull().default("MISSING"),
  rationale: text("rationale").notNull(),
  independentReviewId: integer("independent_review_id").references(() => complianceIndependentReviewsTable.id),
  freshnessDueAt: timestamp("freshness_due_at", { withTimezone: true }),
  calculatedAt: timestamp("calculated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  currentStatusUnique: uniqueIndex("compliance_requirement_status_unique").on(t.tenantId, t.applicabilityDecisionId),
  statusTenantIndex: index("compliance_requirement_status_tenant_idx").on(t.tenantId),
  acceptanceReviewRequired: check("compliance_status_acceptance_requires_review", sql`${t.status} <> 'ACCEPTED' OR ${t.independentReviewId} IS NOT NULL`),
  naRationaleRequired: check("compliance_status_na_rationale_required", sql`${t.status} <> 'NOT_APPLICABLE' OR length(trim(${t.rationale})) > 0`),
}));

export const compliancePoamItemsTable = pgTable("compliance_poam_items", {
  id: serial("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  applicabilityDecisionId: integer("applicability_decision_id").notNull().references(() => complianceApplicabilityDecisionsTable.id, { onDelete: "cascade" }),
  ownerActorId: text("owner_actor_id").notNull(),
  dueDate: date("due_date").notNull(),
  status: poamStatus("status").notNull().default("OPEN"),
  description: text("description").notNull(),
  closureEvidenceReferenceId: integer("closure_evidence_reference_id").references(() => complianceSubmittedEvidenceReferencesTable.id),
  closedBy: text("closed_by"),
  closedAt: timestamp("closed_at", { withTimezone: true }),
}, (t) => ({
  poamTenantIndex: index("compliance_poam_tenant_idx").on(t.tenantId, t.applicabilityDecisionId),
  closureEvidenceRequired: check("compliance_poam_closure_evidence_required", sql`${t.status} <> 'CLOSED' OR ${t.closureEvidenceReferenceId} IS NOT NULL`),
}));

/** Semantic alignment only.  A mapping/label cannot be used as submitted evidence. */
export const complianceCrossFrameworkMappingsTable = pgTable("compliance_cross_framework_mappings", {
  id: serial("id").primaryKey(),
  sourceRequirementId: integer("source_requirement_id").notNull().references(() => complianceRequirementsTable.id, { onDelete: "cascade" }),
  targetRequirementId: integer("target_requirement_id").notNull().references(() => complianceRequirementsTable.id, { onDelete: "cascade" }),
  mappingType: text("mapping_type").notNull(),
  rationale: text("rationale").notNull(),
  sourceUri: text("source_uri").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  mappingUnique: uniqueIndex("compliance_cross_framework_mapping_unique").on(t.sourceRequirementId, t.targetRequirementId, t.mappingType),
}));

/** Append-only lineage events and export manifests; services only insert rows. */
export const complianceAuditLineageTable = pgTable("compliance_audit_lineage", {
  id: serial("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  eventType: text("event_type").notNull(),
  actorId: text("actor_id").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  payloadSha256: text("payload_sha256").notNull(),
  previousEventSha256: text("previous_event_sha256"),
  eventSha256: text("event_sha256").notNull(),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  lineageEventUnique: uniqueIndex("compliance_lineage_event_unique").on(t.eventSha256),
  lineageTenantIndex: index("compliance_lineage_tenant_idx").on(t.tenantId, t.occurredAt),
}));

export const complianceExportLineageTable = pgTable("compliance_export_lineage", {
  id: serial("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  pilotSystemId: integer("pilot_system_id").notNull().references(() => nuclearPilotSystemsTable.id),
  exportedBy: text("exported_by").notNull(),
  format: text("format").notNull(),
  manifestSha256: text("manifest_sha256").notNull(),
  lineageHeadSha256: text("lineage_head_sha256").notNull(),
  exportedAt: timestamp("exported_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertNuclearPilotSystemSchema = createInsertSchema(nuclearPilotSystemsTable).omit({ id: true, createdAt: true, updatedAt: true });
export const insertComplianceApplicabilityDecisionSchema = createInsertSchema(complianceApplicabilityDecisionsTable).omit({ id: true, decidedAt: true });
export const insertComplianceEvidenceReferenceSchema = createInsertSchema(complianceSubmittedEvidenceReferencesTable).omit({ id: true, submittedAt: true });
export type NuclearPilotSystem = typeof nuclearPilotSystemsTable.$inferSelect;
export type ComplianceRequirementStatus = typeof complianceRequirementStatusesTable.$inferSelect;
export type InsertNuclearPilotSystem = z.infer<typeof insertNuclearPilotSystemSchema>;