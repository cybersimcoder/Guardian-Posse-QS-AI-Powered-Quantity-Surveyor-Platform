import { pgTable, serial, text, integer, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// ── PCM-XLI: Human Oversight Receipt (HOR) ───────────────────────────────────
// Tamper-evident CRTA chain of human oversight decisions for EU AI Act Art. 22.
// Each row records a reviewer's explicit approve / reject / escalate decision
// for a flagged Legal AI run, bound into a CRTA-chained receipt tag.
export const humanOversightReceiptsTable = pgTable("human_oversight_receipts", {
  id: serial("id").primaryKey(),
  horSerial: integer("hor_serial").notNull(),
  runId: text("run_id").notNull(),
  reviewerId: text("reviewer_id").notNull(),
  decision: text("decision").notNull(), // 'approved' | 'rejected' | 'escalated'
  basis: text("basis").notNull(),
  horTag: text("hor_tag"),         // null when key not configured (dormant-until-keyed)
  prevHorTag: text("prev_hor_tag"), // GENESIS_HOR_TAG for first record
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertHumanOversightReceiptSchema = createInsertSchema(humanOversightReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertHumanOversightReceipt = z.infer<typeof insertHumanOversightReceiptSchema>;
export type HumanOversightReceipt = typeof humanOversightReceiptsTable.$inferSelect;

// ── PCM-XLII: Monitoring Review Receipt (MRR) ────────────────────────────────
// CRTA chain of scheduled AI system monitoring reviews (ISO 42001 §9.1).
// Each row records a reviewer's examination of the live enclave posture, bound
// into a chain-linked tag so review cadence is tamper-evidently documented.
export const monitoringReviewReceiptsTable = pgTable("monitoring_review_receipts", {
  id: serial("id").primaryKey(),
  mrrSerial: integer("mrr_serial").notNull(),
  reviewerId: text("reviewer_id").notNull(),
  chainHeadSnapshot: text("chain_head_snapshot").notNull(), // sha256 of chain state at review time
  postureSummary: jsonb("posture_summary").notNull(),        // snapshot of observed posture
  nextReviewDue: text("next_review_due").notNull(),          // ISO date
  mrrTag: text("mrr_tag"),
  prevMrrTag: text("prev_mrr_tag"),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertMonitoringReviewReceiptSchema = createInsertSchema(monitoringReviewReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertMonitoringReviewReceipt = z.infer<typeof insertMonitoringReviewReceiptSchema>;
export type MonitoringReviewReceipt = typeof monitoringReviewReceiptsTable.$inferSelect;

// ── PCM-XLIII: Accountability Assignment Receipt (AAR) ───────────────────────
// CRTA chain of formal accountability role assignments (NIST AI RMF GOVERN 2.2
// / 2.4 / 2.5). Converts the "who is responsible for X" org-chart question into
// a tamper-evident, chain-linked receipt that can be independently verified.
export const accountabilityReceiptsTable = pgTable("accountability_receipts", {
  id: serial("id").primaryKey(),
  aarSerial: integer("aar_serial").notNull(),
  roleId: text("role_id").notNull(),   // 'risk-owner' | 'vendor-risk-officer' | 'ir-lead' | 'dpo'
  ownerEmail: text("owner_email").notNull(),
  effectiveDate: text("effective_date").notNull(), // ISO date
  scope: text("scope").notNull(),
  reviewCadence: text("review_cadence").notNull(), // e.g. "quarterly"
  aarTag: text("aar_tag"),
  prevAarTag: text("prev_aar_tag"),
  keyed: boolean("keyed").notNull().default(false),
  revokedAt: text("revoked_at"),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertAccountabilityReceiptSchema = createInsertSchema(accountabilityReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertAccountabilityReceipt = z.infer<typeof insertAccountabilityReceiptSchema>;
export type AccountabilityReceipt = typeof accountabilityReceiptsTable.$inferSelect;

// ── PCM-XLIV: Compliance Lifecycle Chain (CLC = PCEB × HOR) ─────────────────
// Composition receipt: one CRTA tag spanning the AI run's PCEB bundle root AND
// the human oversight decision tag, proving the reviewer saw the compliance
// evidence *before* approving. Closes the "chain of custody" for the full
// AI decision lifecycle.
export const complianceLifecycleReceiptsTable = pgTable("compliance_lifecycle_receipts", {
  id: serial("id").primaryKey(),
  clcSerial: integer("clc_serial").notNull(),
  runId: text("run_id").notNull().unique(),
  bundleRoot: text("bundle_root").notNull(),  // from PCEB (PCM-XXXII)
  horTag: text("hor_tag").notNull(),           // from HOR (PCM-XLI)
  horSerial: integer("hor_serial").notNull(),
  clcTag: text("clc_tag"),
  prevClcTag: text("prev_clc_tag"),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertComplianceLifecycleReceiptSchema = createInsertSchema(complianceLifecycleReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertComplianceLifecycleReceipt = z.infer<typeof insertComplianceLifecycleReceiptSchema>;
export type ComplianceLifecycleReceipt = typeof complianceLifecycleReceiptsTable.$inferSelect;

// ── PCM-XLV: Calibration Anchor Receipt (CAR) ────────────────────────────────
// Pre-deployment CRTA tag sealing model calibration parameters (ECE + confidence
// bins). Every inference can be verified against the deployment-time anchor —
// closing the "confidence scores are arbitrary" gap.
export const calibrationAnchorReceiptsTable = pgTable("calibration_anchor_receipts", {
  id: serial("id").primaryKey(),
  carSerial: integer("car_serial").notNull(),
  modelId: text("model_id").notNull(),
  expectedCalibrationError: text("expected_calibration_error").notNull(), // string to avoid float drift
  confidenceBinsSummaryHash: text("confidence_bins_summary_hash").notNull(), // sha256 of bins JSON
  validUntil: text("valid_until").notNull(), // ISO date — re-calibration required after
  carTag: text("car_tag"),                   // null if COMPLIANCE_RECEIPT_KEY not set
  prevCarTag: text("prev_car_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertCalibrationAnchorReceiptSchema = createInsertSchema(calibrationAnchorReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertCalibrationAnchorReceipt = z.infer<typeof insertCalibrationAnchorReceiptSchema>;
export type CalibrationAnchorReceipt = typeof calibrationAnchorReceiptsTable.$inferSelect;

// ── PCM-XLVI: Drift Detection Receipt (DDR) ──────────────────────────────────
// CRTA chain of periodic distribution-drift measurements (KL divergence, PSI,
// JS divergence). When alertRequired=true, MRR must acknowledge before the
// next review is accepted — closing the "drift detected, nobody recorded it" gap.
export const driftDetectionReceiptsTable = pgTable("drift_detection_receipts", {
  id: serial("id").primaryKey(),
  ddrSerial: integer("ddr_serial").notNull(),
  measurementType: text("measurement_type").notNull(), // "kl_divergence" | "psi" | "js_divergence"
  score: text("score").notNull(),                      // string to avoid float drift
  threshold: text("threshold").notNull(),
  alertRequired: boolean("alert_required").notNull(),
  acknowledgedAt: text("acknowledged_at"),
  acknowledgedBy: text("acknowledged_by"),
  ddrTag: text("ddr_tag"),
  prevDdrTag: text("prev_ddr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertDriftDetectionReceiptSchema = createInsertSchema(driftDetectionReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertDriftDetectionReceipt = z.infer<typeof insertDriftDetectionReceiptSchema>;
export type DriftDetectionReceipt = typeof driftDetectionReceiptsTable.$inferSelect;

// ── PCM-XLVII: Incident Closure Receipt (ICR) ────────────────────────────────
// Tamper-evident CRTA chain spanning the full AI incident lifecycle:
// detected → contained → remediated → closed.
// Closing the NIST GOVERN 2.5 + EU Art. 73 incident-reporting gap.
export const incidentClosureReceiptsTable = pgTable("incident_closure_receipts", {
  id: serial("id").primaryKey(),
  icrSerial: integer("icr_serial").notNull(),
  incidentId: text("incident_id").notNull(),
  phase: text("phase").notNull(),        // "detected" | "contained" | "remediated" | "closed"
  actorEmail: text("actor_email").notNull(),
  severity: text("severity").notNull(), // "low" | "medium" | "high" | "critical"
  notes: text("notes"),
  icrTag: text("icr_tag"),
  prevIcrTag: text("prev_icr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertIncidentClosureReceiptSchema = createInsertSchema(incidentClosureReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertIncidentClosureReceipt = z.infer<typeof insertIncidentClosureReceiptSchema>;
export type IncidentClosureReceipt = typeof incidentClosureReceiptsTable.$inferSelect;

// ── PCM-XLVIII: Evidence Freshness Receipt (EFR) ─────────────────────────────
// Binds a "valid-until" epoch + reevaluation trigger into any existing compliance
// receipt — proving "this evidence was fresh at time T" without system access.
// Closes the stale-receipt problem: an old HOR/MRR/AAR/CLC can be verified as
// either within its validity window or expired.
export const evidenceFreshnessReceiptsTable = pgTable("evidence_freshness_receipts", {
  id: serial("id").primaryKey(),
  efrSerial: integer("efr_serial").notNull(),
  targetReceiptType: text("target_receipt_type").notNull(), // "hor" | "mrr" | "aar" | "clc" | "car" | "ddr" | "icr"
  targetReceiptId: integer("target_receipt_id").notNull(),
  targetReceiptTag: text("target_receipt_tag").notNull(), // the tag of the receipt being freshness-stamped
  validUntil: text("valid_until").notNull(),              // ISO date
  reevaluationTrigger: text("reevaluation_trigger").notNull(), // "model_update" | "regulatory_change" | "drift_alert" | "periodic"
  issuedBy: text("issued_by").notNull(),
  efrTag: text("efr_tag"),
  prevEfrTag: text("prev_efr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertEvidenceFreshnessReceiptSchema = createInsertSchema(evidenceFreshnessReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertEvidenceFreshnessReceipt = z.infer<typeof insertEvidenceFreshnessReceiptSchema>;
export type EvidenceFreshnessReceipt = typeof evidenceFreshnessReceiptsTable.$inferSelect;

// ── PCM-XLIX: Model Deployment Receipt (MDR) ─────────────────────────────────
// Seals the full model deployment configuration (model, version, endpoint,
// system-prompt hash, inference params) at go-live. If any parameter drifts
// post-certification the chain breaks — "you are running the certified config"
// is now a tamper-evident claim. EU Art. 13 + NIST MANAGE 1.3.
export const modelDeploymentReceiptsTable = pgTable("model_deployment_receipts", {
  id: serial("id").primaryKey(),
  mdrSerial: integer("mdr_serial").notNull(),
  modelId: text("model_id").notNull(),
  modelVersion: text("model_version").notNull(),
  endpointUrl: text("endpoint_url").notNull(),
  systemPromptHash: text("system_prompt_hash").notNull(), // sha256 of the certified system prompt
  temperature: text("temperature").notNull(),             // string to avoid float drift
  maxTokens: text("max_tokens").notNull(),
  deployedBy: text("deployed_by").notNull(),
  mdrTag: text("mdr_tag"),
  prevMdrTag: text("prev_mdr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertModelDeploymentReceiptSchema = createInsertSchema(modelDeploymentReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertModelDeploymentReceipt = z.infer<typeof insertModelDeploymentReceiptSchema>;
export type ModelDeploymentReceipt = typeof modelDeploymentReceiptsTable.$inferSelect;

// ── PCM-L: Prompt Integrity Receipt (PIR) ────────────────────────────────────
// Seals the certified system prompt hash into a CRTA chain at the point of
// approval. Any runtime substitution of the system prompt breaks the chain —
// "prompt injection / silent swap" is detectable. EU Art. 13 transparency
// + NIST GOVERN 1.2 (AI policy documentation).
export const promptIntegrityReceiptsTable = pgTable("prompt_integrity_receipts", {
  id: serial("id").primaryKey(),
  pirSerial: integer("pir_serial").notNull(),
  promptVersion: text("prompt_version").notNull(), // e.g. "v2.1.0"
  promptHash: text("prompt_hash").notNull(),        // sha256 of the approved system prompt text
  purpose: text("purpose").notNull(),               // "legal-ai-system" | "summarization" | etc.
  approvedBy: text("approved_by").notNull(),
  pirTag: text("pir_tag"),
  prevPirTag: text("prev_pir_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertPromptIntegrityReceiptSchema = createInsertSchema(promptIntegrityReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertPromptIntegrityReceipt = z.infer<typeof insertPromptIntegrityReceiptSchema>;
export type PromptIntegrityReceipt = typeof promptIntegrityReceiptsTable.$inferSelect;

// ── PCM-LI: Data Retention Receipt (DRR) ─────────────────────────────────────
// Tamper-evident chain of data purge / retention events: what was deleted,
// when, why, and by whom. Closes EU Art. 10 data governance + GDPR Art. 5(1)(e)
// — "we deleted what we said we'd delete" is now a chain-verifiable fact.
export const dataRetentionReceiptsTable = pgTable("data_retention_receipts", {
  id: serial("id").primaryKey(),
  drrSerial: integer("drr_serial").notNull(),
  datasetId: text("dataset_id").notNull(),       // logical identifier for the data being purged
  purgeType: text("purge_type").notNull(),        // "scheduled" | "user_request" | "legal_hold_lifted" | "retention_expired"
  recordCount: text("record_count").notNull(),    // string to avoid int overflow on large datasets
  purgeReason: text("purge_reason").notNull(),
  executedBy: text("executed_by").notNull(),
  drrTag: text("drr_tag"),
  prevDrrTag: text("prev_drr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertDataRetentionReceiptSchema = createInsertSchema(dataRetentionReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertDataRetentionReceipt = z.infer<typeof insertDataRetentionReceiptSchema>;
export type DataRetentionReceipt = typeof dataRetentionReceiptsTable.$inferSelect;

// ── PCM-LII: Red Team Receipt (RTR) ──────────────────────────────────────────
// Binds adversarial / red-team test results (suite ID, tester, pass rate,
// failure categories) into a CRTA chain. NIST GOVERN 4.2 requires documented
// adversarial testing; RTR makes those results tamper-evident — score inflation
// and failure suppression are both chain-detectable.
export const redTeamReceiptsTable = pgTable("red_team_receipts", {
  id: serial("id").primaryKey(),
  rtrSerial: integer("rtr_serial").notNull(),
  testSuiteId: text("test_suite_id").notNull(),          // logical ID of the red-team suite run
  testerEmail: text("tester_email").notNull(),
  passRate: text("pass_rate").notNull(),                 // string e.g. "0.847" (84.7%)
  failureCategoriesSummaryHash: text("failure_categories_summary_hash").notNull(), // sha256 of failure categories JSON
  coverageLevel: text("coverage_level").notNull(),       // "basic" | "intermediate" | "advanced" | "adversarial"
  rtrTag: text("rtr_tag"),
  prevRtrTag: text("prev_rtr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertRedTeamReceiptSchema = createInsertSchema(redTeamReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertRedTeamReceipt = z.infer<typeof insertRedTeamReceiptSchema>;
export type RedTeamReceipt = typeof redTeamReceiptsTable.$inferSelect;
