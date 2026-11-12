import { pgTable, serial, text, integer, boolean, timestamp, jsonb, uniqueIndex, index } from "drizzle-orm/pg-core";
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

// ── PCM-LIII: Audit Trail Receipt (AUR) ──────────────────────────────────────
// Seals audit-log events (admin actions, data accesses, model invocations) into
// a CRTA chain. Any deletion or alteration of an audit record causes the chain
// to diverge from the sealed tag — "this audit log has not been tampered with"
// is now a chain-verifiable claim. EU Art. 17 + NIST GOVERN 5.2.
export const auditTrailReceiptsTable = pgTable("audit_trail_receipts", {
  id: serial("id").primaryKey(),
  formatVersion: integer("format_version").notNull().default(1),
  keyId: text("key_id"),
  previousCommitment: text("previous_commitment"),
  prefixSnapshotDigest: text("prefix_snapshot_digest"),
  aurSerial: integer("aur_serial").notNull(),
  eventType: text("event_type").notNull(),          // "data_access" | "config_change" | "model_invocation" | "admin_action"
  actor: text("actor").notNull(),                   // email of the actor who performed the event
  resourceId: text("resource_id").notNull(),        // identifier of the resource acted upon
  actionSummaryHash: text("action_summary_hash").notNull(), // sha256 of the action details JSON
  outcome: text("outcome").notNull(),               // "success" | "failure" | "partial"
  aurTag: text("aur_tag"),
  prevAurTag: text("prev_aur_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertAuditTrailReceiptSchema = createInsertSchema(auditTrailReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertAuditTrailReceipt = z.infer<typeof insertAuditTrailReceiptSchema>;
export type AuditTrailReceipt = typeof auditTrailReceiptsTable.$inferSelect;

// ── PCM-LIV: Policy Change Receipt (PCR) ─────────────────────────────────────
// Seals AI policy/guardrail configuration changes (filter thresholds, content
// rules, safety constraints, access policies) into a CRTA chain. Silent rollback
// of safety guardrails and shadow-policy attacks both produce a divergent chain.
// EU Art. 9 risk management + NIST GOVERN 1.7 (AI policy documentation).
export const policyChangeReceiptsTable = pgTable("policy_change_receipts", {
  id: serial("id").primaryKey(),
  pcrSerial: integer("pcr_serial").notNull(),
  policyId: text("policy_id").notNull(),            // logical identifier of the policy being changed
  policyVersion: text("policy_version").notNull(),  // new version after change
  changeType: text("change_type").notNull(),         // "create" | "update" | "rollback" | "disable"
  policyConfigHash: text("policy_config_hash").notNull(), // sha256 of the new policy configuration JSON
  changedBy: text("changed_by").notNull(),
  changeReason: text("change_reason").notNull(),
  pcrTag: text("pcr_tag"),
  prevPcrTag: text("prev_pcr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertPolicyChangeReceiptSchema = createInsertSchema(policyChangeReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertPolicyChangeReceipt = z.infer<typeof insertPolicyChangeReceiptSchema>;
export type PolicyChangeReceipt = typeof policyChangeReceiptsTable.$inferSelect;

// ── PCM-LV: Feedback Binding Receipt (FBR) ───────────────────────────────────
// Seals operator/user feedback on AI outputs into a CRTA chain at the moment
// it is submitted. Feedback suppression, retroactive rating changes, and
// selective deletion all produce a divergent chain — "the feedback record has
// not been curated post-hoc" is chain-verifiable. EU Art. 14 human oversight
// + NIST MANAGE 3.2 (monitoring for performance degradation).
export const feedbackBindingReceiptsTable = pgTable("feedback_binding_receipts", {
  id: serial("id").primaryKey(),
  fbrSerial: integer("fbr_serial").notNull(),
  runId: text("run_id").notNull(),                  // AI run this feedback is about
  feedbackType: text("feedback_type").notNull(),     // "operator" | "user" | "automated"
  rating: text("rating").notNull(),                 // "positive" | "negative" | "neutral" | numeric string
  feedbackSummaryHash: text("feedback_summary_hash").notNull(), // sha256 of feedback detail JSON
  submittedBy: text("submitted_by").notNull(),
  fbrTag: text("fbr_tag"),
  prevFbrTag: text("prev_fbr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertFeedbackBindingReceiptSchema = createInsertSchema(feedbackBindingReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertFeedbackBindingReceipt = z.infer<typeof insertFeedbackBindingReceiptSchema>;
export type FeedbackBindingReceipt = typeof feedbackBindingReceiptsTable.$inferSelect;

// ── PCM-LVI: Vulnerability Correction Receipt (VCR) ──────────────────────────
// Seals AI vulnerability remediation events (CVE patched, guardrail strengthened,
// adversarial attack surface closed) into a CRTA chain. "We fixed this
// vulnerability on date X" is now tamper-evident — the fix timestamp, the
// vulnerability ID, and the remediator's identity are all chain-bound.
// NIST MANAGE 4.1 (AI risk treatment) + EU Art. 9 risk management.
export const vulnerabilityCorrectionReceiptsTable = pgTable("vulnerability_correction_receipts", {
  id: serial("id").primaryKey(),
  vcrSerial: integer("vcr_serial").notNull(),
  vulnerabilityId: text("vulnerability_id").notNull(), // CVE ID or internal vuln tracker ID
  severity: text("severity").notNull(),              // "critical" | "high" | "medium" | "low"
  remediationType: text("remediation_type").notNull(), // "patch" | "guardrail" | "config_change" | "model_update" | "mitigation"
  remediationSummaryHash: text("remediation_summary_hash").notNull(), // sha256 of remediation detail JSON
  remediatedBy: text("remediated_by").notNull(),
  vcrTag: text("vcr_tag"),
  prevVcrTag: text("prev_vcr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertVulnerabilityCorrectionReceiptSchema = createInsertSchema(vulnerabilityCorrectionReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertVulnerabilityCorrectionReceipt = z.infer<typeof insertVulnerabilityCorrectionReceiptSchema>;
export type VulnerabilityCorrectionReceipt = typeof vulnerabilityCorrectionReceiptsTable.$inferSelect;

// ── PCM-LVII: Supply Chain Receipt (SCR) ─────────────────────────────────────
// Seals AI model supply chain provenance (base model, training data source,
// fine-tuner, SBOM hash) into a CRTA chain at certification time. Supply chain
// substitution, base model swaps, and undisclosed fine-tuning providers all
// produce a divergent chain. NIST GOVERN 6.1 + EU Art. 13 transparency.
export const supplyChainReceiptsTable = pgTable("supply_chain_receipts", {
  id: serial("id").primaryKey(),
  scrSerial: integer("scr_serial").notNull(),
  modelId: text("model_id").notNull(),
  baseModelId: text("base_model_id").notNull(),              // e.g. "gemini-2.0-flash-001"
  trainingDataSourceHash: text("training_data_source_hash").notNull(), // sha256 of training data manifest
  fineTunerProvider: text("fine_tuner_provider").notNull(),  // "internal" | vendor name
  sbomHash: text("sbom_hash").notNull(),                     // sha256 of Software Bill of Materials
  certifiedBy: text("certified_by").notNull(),
  scrTag: text("scr_tag"),
  prevScrTag: text("prev_scr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertSupplyChainReceiptSchema = createInsertSchema(supplyChainReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertSupplyChainReceipt = z.infer<typeof insertSupplyChainReceiptSchema>;
export type SupplyChainReceipt = typeof supplyChainReceiptsTable.$inferSelect;

// ── PCM-LVIII: Training Configuration Receipt (TCR) ──────────────────────────
// Seals the training run configuration (dataset hash, hyperparameters hash,
// framework + version, compute budget) at the moment the model is certified
// for production use. Any discrepancy between the certified config and the
// actual training run is chain-detectable. EU Art. 10 + NIST MANAGE 2.2.
export const trainingConfigReceiptsTable = pgTable("training_config_receipts", {
  id: serial("id").primaryKey(),
  tcrSerial: integer("tcr_serial").notNull(),
  modelId: text("model_id").notNull(),
  datasetHash: text("dataset_hash").notNull(),               // sha256 of the training dataset manifest
  hyperparamsHash: text("hyperparams_hash").notNull(),       // sha256 of the hyperparameter config JSON
  frameworkId: text("framework_id").notNull(),               // e.g. "pytorch-2.3.1" | "jax-0.4.28"
  computeBudget: text("compute_budget").notNull(),           // e.g. "128xH100x72h" — string for flexibility
  certifiedBy: text("certified_by").notNull(),
  tcrTag: text("tcr_tag"),
  prevTcrTag: text("prev_tcr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertTrainingConfigReceiptSchema = createInsertSchema(trainingConfigReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertTrainingConfigReceipt = z.infer<typeof insertTrainingConfigReceiptSchema>;
export type TrainingConfigReceipt = typeof trainingConfigReceiptsTable.$inferSelect;

// ── PCM-LIX: Bias Assessment Receipt (BAR) ───────────────────────────────────
// Seals AI bias evaluation results (demographic parity delta, equalized-odds
// scores, evaluation dataset hash, assessor identity) into a CRTA chain.
// Score inflation (parity delta lowered retroactively) and selective metric
// omission both produce a divergent chain. EU Art. 10 non-discrimination
// + NIST MEASURE 2.5 (bias and fairness measurement).
export const biasAssessmentReceiptsTable = pgTable("bias_assessment_receipts", {
  id: serial("id").primaryKey(),
  barSerial: integer("bar_serial").notNull(),
  modelId: text("model_id").notNull(),
  evalDatasetHash: text("eval_dataset_hash").notNull(),      // sha256 of evaluation dataset
  demographicParityDelta: text("demographic_parity_delta").notNull(), // string e.g. "0.042"
  equalizedOddsDelta: text("equalized_odds_delta").notNull(), // string e.g. "0.031"
  metricsHash: text("metrics_hash").notNull(),               // sha256 of full metrics JSON (all metrics)
  assessedBy: text("assessed_by").notNull(),
  barTag: text("bar_tag"),
  prevBarTag: text("prev_bar_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertBiasAssessmentReceiptSchema = createInsertSchema(biasAssessmentReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertBiasAssessmentReceipt = z.infer<typeof insertBiasAssessmentReceiptSchema>;
export type BiasAssessmentReceipt = typeof biasAssessmentReceiptsTable.$inferSelect;

// ── PCM-LX: Consent & Fairness Receipt (CFR) ─────────────────────────────────
// Seals data consent records (subject scope, purpose, consent basis, expiry
// hash) into a CRTA chain at the moment consent is recorded. Retroactive consent
// scope expansion ("we now use your data for training" when original consent was
// "inference only") and falsified consent bases both produce a divergent chain.
// GDPR Art. 6 lawful basis + EU Art. 10 data governance.
export const consentFairnessReceiptsTable = pgTable("consent_fairness_receipts", {
  id: serial("id").primaryKey(),
  cfrSerial: integer("cfr_serial").notNull(),
  dataSubjectId: text("data_subject_id").notNull(),          // hashed/pseudonymous subject identifier
  consentScope: text("consent_scope").notNull(),             // "inference_only" | "training" | "evaluation" | "all"
  consentBasis: text("consent_basis").notNull(),             // GDPR Art. 6 basis: "consent" | "legitimate_interest" | "contract" | "legal_obligation"
  purposeHash: text("purpose_hash").notNull(),               // sha256 of the purpose description document
  expiryHash: text("expiry_hash").notNull(),                 // sha256 of the expiry/retention policy
  recordedBy: text("recorded_by").notNull(),
  cfrTag: text("cfr_tag"),
  prevCfrTag: text("prev_cfr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertConsentFairnessReceiptSchema = createInsertSchema(consentFairnessReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertConsentFairnessReceipt = z.infer<typeof insertConsentFairnessReceiptSchema>;
export type ConsentFairnessReceipt = typeof consentFairnessReceiptsTable.$inferSelect;

// ── PCM-LXI: Explainability Audit Receipt (EAR) ───────────────────────────────
// Seals AI model explainability evaluation results (feature importance method,
// explanation dataset hash, top-feature hash, fidelity score) into a CRTA chain.
// Retroactive score inflation (fidelity bumped after the fact) and method
// substitution (SHAP swapped for LIME after a bad result) are both chain-
// detectable. NIST MEASURE 2.9 (explainability) + EU Art. 13 transparency.
export const explainabilityAuditReceiptsTable = pgTable("explainability_audit_receipts", {
  id: serial("id").primaryKey(),
  earSerial: integer("ear_serial").notNull(),
  modelId: text("model_id").notNull(),
  explanationMethod: text("explanation_method").notNull(), // "SHAP" | "LIME" | "IG" | "attention" | custom
  evalDatasetHash: text("eval_dataset_hash").notNull(),   // sha256 of explanation evaluation dataset
  topFeaturesHash: text("top_features_hash").notNull(),   // sha256 of JSON top-feature importance list
  fidelityScore: text("fidelity_score").notNull(),        // string e.g. "0.921" (model-agrees-with-explanation rate)
  auditedBy: text("audited_by").notNull(),
  earTag: text("ear_tag"),
  prevEarTag: text("prev_ear_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertExplainabilityAuditReceiptSchema = createInsertSchema(explainabilityAuditReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertExplainabilityAuditReceipt = z.infer<typeof insertExplainabilityAuditReceiptSchema>;
export type ExplainabilityAuditReceipt = typeof explainabilityAuditReceiptsTable.$inferSelect;

// ── PCM-LXII: Incident Override Receipt (IOR) ────────────────────────────────
// Seals human override decisions (when a human overrules an AI recommendation)
// into a CRTA chain. Retroactive override erasure (deleting inconvenient human
// corrections), unauthorized auto-approve patterns (AI self-overrides), and
// override reason falsification are all chain-detectable. EU Art. 14 human
// oversight + NIST GOVERN 5.2 (human review of AI decisions).
export const incidentOverrideReceiptsTable = pgTable("incident_override_receipts", {
  id: serial("id").primaryKey(),
  iorSerial: integer("ior_serial").notNull(),
  incidentId: text("incident_id").notNull(),
  aiRecommendation: text("ai_recommendation").notNull(), // the AI's original recommendation
  humanDecision: text("human_decision").notNull(),       // what the human actually decided
  overrideReason: text("override_reason").notNull(),     // documented justification
  overriddenBy: text("overridden_by").notNull(),         // email of human reviewer
  iorTag: text("ior_tag"),
  prevIorTag: text("prev_ior_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertIncidentOverrideReceiptSchema = createInsertSchema(incidentOverrideReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertIncidentOverrideReceipt = z.infer<typeof insertIncidentOverrideReceiptSchema>;
export type IncidentOverrideReceipt = typeof incidentOverrideReceiptsTable.$inferSelect;

// ── PCM-LXIII: Data Currency Receipt (DCR) ───────────────────────────────────
// Seals the data freshness/staleness assessment at the point of model deployment.
// Records dataset vintage, the staleness threshold applied, the verdict, and who
// approved deployment despite any staleness. Silent deployment with stale training
// data (vintage older than approved threshold) is chain-detectable. EU Art. 10
// data quality requirements + NIST MAP 3.1 (AI system risk context).
export const dataCurrencyReceiptsTable = pgTable("data_currency_receipts", {
  id: serial("id").primaryKey(),
  dcrSerial: integer("dcr_serial").notNull(),
  modelId: text("model_id").notNull(),
  datasetVintage: text("dataset_vintage").notNull(),     // ISO date of dataset cutoff e.g. "2025-01-01"
  stalenessThresholdDays: integer("staleness_threshold_days").notNull(), // max allowed age in days
  dataAgeAtDeploymentDays: integer("data_age_at_deployment_days").notNull(), // actual age at deploy time
  verdict: text("verdict").notNull(),                    // "fresh" | "stale-approved" | "stale-blocked"
  approvedBy: text("approved_by").notNull(),             // if stale-approved, who signed off
  dcrTag: text("dcr_tag"),
  prevDcrTag: text("prev_dcr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertDataCurrencyReceiptSchema = createInsertSchema(dataCurrencyReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertDataCurrencyReceipt = z.infer<typeof insertDataCurrencyReceiptSchema>;
export type DataCurrencyReceipt = typeof dataCurrencyReceiptsTable.$inferSelect;

// ── PCM-LXIV: Post-Market Monitoring Receipt (PMR) ───────────────────────────
// Seals post-market monitoring check results (metric name, measured value,
// threshold, pass/fail verdict, monitored-by) into a CRTA chain. Retroactive
// verdict manipulation ("pass" → "fail" suppressed), threshold creep (threshold
// quietly raised after a near-miss), and metric substitution (switching metrics
// after a bad result) are all chain-detectable. EU Art. 72 post-market
// surveillance + NIST MEASURE 2.7 (AI system monitoring).
export const postMarketMonitoringReceiptsTable = pgTable("post_market_monitoring_receipts", {
  id: serial("id").primaryKey(),
  pmrSerial: integer("pmr_serial").notNull(),
  modelId: text("model_id").notNull(),
  metricName: text("metric_name").notNull(),             // e.g. "accuracy" | "false_positive_rate" | "drift_score"
  measuredValue: text("measured_value").notNull(),       // string e.g. "0.923"
  threshold: text("threshold").notNull(),                // string e.g. "0.900" — the bound that was checked
  verdict: text("verdict").notNull(),                    // "pass" | "fail" | "warn"
  monitoredBy: text("monitored_by").notNull(),
  pmrTag: text("pmr_tag"),
  prevPmrTag: text("prev_pmr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertPostMarketMonitoringReceiptSchema = createInsertSchema(postMarketMonitoringReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertPostMarketMonitoringReceipt = z.infer<typeof insertPostMarketMonitoringReceiptSchema>;
export type PostMarketMonitoringReceipt = typeof postMarketMonitoringReceiptsTable.$inferSelect;

// ── PCM-LXV: PQC-Signed Compliance Bundle Receipt (PQCB) ─────────────────────
// Bridges Family Q (post-quantum) and Family CB (AI governance): takes the CB
// chain head + a bundle digest of all active AI-governance receipts, signs the
// payload with ML-DSA-65, and seals the signature hash into a HMAC CRTA chain.
// PQCB.1: any tampered CB sub-receipt changes the chain head → ML-DSA sig fails.
// PQCB.2: sig payload includes prevCbChainHead — commits to all upstream receipts.
// PQCB.3: verification needs only the public key (forging requires breaking ML-DSA-65).
// Route: POST /api/pqc-compliance-bundle
export const pqcComplianceBundleReceiptsTable = pgTable("pqc_compliance_bundle_receipts", {
  id: serial("id").primaryKey(),
  pqcbSerial: integer("pqcb_serial").notNull(),
  modelId: text("model_id").notNull(),
  cbChainHead: text("cb_chain_head").notNull(),            // chain head of CB bundle being signed
  bundleDigest: text("bundle_digest").notNull(),           // sha256(all receipt IDs concatenated)
  sigPayload: text("sig_payload").notNull(),               // JSON of {cbChainHead, bundleDigest, modelId, issuedAt}
  mlDsaPublicKeyHash: text("ml_dsa_public_key_hash").notNull(), // sha256(ML-DSA-65 public key)
  mlDsaSignature: text("ml_dsa_signature"),                // hex ML-DSA-65 sig (null = ephemeral, testbed only)
  pqcbTag: text("pqcb_tag"),
  prevPqcbTag: text("prev_pqcb_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertPqcComplianceBundleReceiptSchema = createInsertSchema(pqcComplianceBundleReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertPqcComplianceBundleReceipt = z.infer<typeof insertPqcComplianceBundleReceiptSchema>;
export type PqcComplianceBundleReceipt = typeof pqcComplianceBundleReceiptsTable.$inferSelect;

// ── PCM-LXVI: RTOS Task-Bound CRTA Receipt (RTCR) ────────────────────────────
// Seals a CRTA chain to a specific RTOS task context: taskId, priorityLevel,
// stackBytesUsed, schedulerPolicy. RTCR-n = HMAC(key, taskId ∥ priorityLevel
// ∥ stackBytesUsed ∥ schedulerPolicy ∥ sifContextHash ∥ issuedAt ∥ prevRtcrTag).
// RTCR.1: task binding — changing taskId diverges the tag.
// RTCR.2: priority-level ordering — lower-priority task cannot claim higher-priority context.
// RTCR.3: stack footprint binding — stack-overflow bypass changes stackBytesUsed.
// Maps IEC 61508 SIL-2 task isolation, DO-178C partition requirements.
// Route: POST /api/rtos-task-crta
export const rtosTaskBoundReceiptsTable = pgTable("rtos_task_bound_receipts", {
  id: serial("id").primaryKey(),
  rtcrSerial: integer("rtcr_serial").notNull(),
  taskId: text("task_id").notNull(),
  priorityLevel: integer("priority_level").notNull(),      // 0 = lowest, 31 = highest
  stackBytesUsed: integer("stack_bytes_used").notNull(),   // actual stack consumption at receipt time
  schedulerPolicy: text("scheduler_policy").notNull(),     // "FIFO" | "RR" | "EDF" | "FIXED"
  sifContextHash: text("sif_context_hash").notNull(),      // sha256(taskId ∥ priorityLevel ∥ schedulerPolicy)
  rtcrTag: text("rtcr_tag"),
  prevRtcrTag: text("prev_rtcr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertRtosTaskBoundReceiptSchema = createInsertSchema(rtosTaskBoundReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertRtosTaskBoundReceipt = z.infer<typeof insertRtosTaskBoundReceiptSchema>;
export type RtosTaskBoundReceipt = typeof rtosTaskBoundReceiptsTable.$inferSelect;

// ── PCM-LXVII: Formal Compliance Predicate Receipt (FCPR) ────────────────────
// Evaluates a declarative compliance predicate (e.g. EU AI Act Art. 13 requires
// HOR + EAR + ICR + DRR as evidence) against a set of provided receipt IDs.
// FCPR-n = HMAC(key, predicateId ∥ predicateHash ∥ z3Verdict ∥ witnessHash
// ∥ issuedAt ∥ prevFcprTag). SAT = all required types present (witness = JSON
// of satisfied constraints). UNSAT = non-compliance sealed (not silenced).
// FCPR.1: predicate binding — different predicate → different HMAC material.
// FCPR.2: witness integrity — forged "compliant" verdict with no real witness diverges.
// FCPR.3: UNSAT integrity — non-compliance is chained, not suppressed.
// Route: POST /api/formal-compliance-predicate
export const formalCompliancePredicateReceiptsTable = pgTable("formal_compliance_predicate_receipts", {
  id: serial("id").primaryKey(),
  fcprSerial: integer("fcpr_serial").notNull(),
  predicateId: text("predicate_id").notNull(),             // e.g. "EU-AI-ACT-ART13"
  predicateHash: text("predicate_hash").notNull(),         // sha256(predicateSpec JSON)
  chainReceiptIds: text("chain_receipt_ids").notNull(),    // JSON array of receipt IDs checked
  z3Verdict: text("z3_verdict").notNull(),                 // "SAT" | "UNSAT"
  witnessHash: text("witness_hash").notNull(),             // sha256(witness JSON) | "UNSAT"
  missingSatisfiers: text("missing_satisfiers"),           // JSON array of unmet requirements (UNSAT only)
  fcprTag: text("fcpr_tag"),
  prevFcprTag: text("prev_fcpr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  // GP-COMPLIANCE-EVIDENCE/v1 fields. chainReceiptIds is legacy compatibility only.
  ownerActor: text("owner_actor"),
  observationIds: text("observation_ids"),
  scope: text("scope"),
  governanceRunId: text("governance_run_id"),
  governanceEvidenceDigest: text("governance_evidence_digest"),
  humanOversightTag: text("human_oversight_tag"),
  witnessJson: text("witness_json"),
  reasonJson: text("reason_json"),
  receiptPayloadJson: text("receipt_payload_json"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertFormalCompliancePredicateReceiptSchema = createInsertSchema(formalCompliancePredicateReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertFormalCompliancePredicateReceipt = z.infer<typeof insertFormalCompliancePredicateReceiptSchema>;
export type FormalCompliancePredicateReceipt = typeof formalCompliancePredicateReceiptsTable.$inferSelect;

// ── PCM-LXVIII: RTOS PQC Key-Encapsulation Receipt (RPKER) ───────────────────
// The first cross-family (Q × R) receipt: binds an ML-KEM-768 key encapsulation
// operation to an RTOS task context from a prior RTCR chain. The shared secret
// hash is bound (never the secret). RPKER-n = HMAC(key, taskId ∥ rtcrChainHead
// ∥ mlKemPublicKeyHash ∥ sharedSecretHash ∥ kemNonce ∥ issuedAt ∥ prevRpkerTag).
// RPKER.1: KEM-CRTA binding — shared-secret hash in HMAC; secret never stored.
// RPKER.2: task-context binding — taskId must match a prior RTCR receipt.
// RPKER.3: forward secrecy assertion — unique kemNonce proves a fresh KEM per receipt.
// Route: POST /api/rtos-pqc-kem
export const rtosPqcKemReceiptsTable = pgTable("rtos_pqc_kem_receipts", {
  id: serial("id").primaryKey(),
  rpkerSerial: integer("rpker_serial").notNull(),
  taskId: text("task_id").notNull(),                       // must match a prior RTCR task
  rtcrChainHead: text("rtcr_chain_head").notNull(),        // RTCR tag binding the task context
  mlKemPublicKeyHash: text("ml_kem_public_key_hash").notNull(), // sha256(ML-KEM-768 encapsulation key)
  sharedSecretHash: text("shared_secret_hash").notNull(),  // sha256(KEM shared secret) — secret never stored
  kemNonce: text("kem_nonce").notNull(),                   // unique per receipt — proves fresh KEM
  rpkerTag: text("rpker_tag"),
  prevRpkerTag: text("prev_rpker_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertRtosPqcKemReceiptSchema = createInsertSchema(rtosPqcKemReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertRtosPqcKemReceipt = z.infer<typeof insertRtosPqcKemReceiptSchema>;
export type RtosPqcKemReceipt = typeof rtosPqcKemReceiptsTable.$inferSelect;

// ── Sprint 8 — rtosPCM FAM-T: CRTA Chains ───────────────────────────────────
// PCM-LXXIII: State-Transition CRTA (STC)
// PCM-LXXIV:  Wear-Epoch CRTA (WEC)
// PCM-LXXV:   Multi-Level Cell Receipt (MCR)
// PCM-LXXVI:  Read-Disturb Attestation (RDA)

// ── PCM-LXXIII: State-Transition CRTA (STC) ──────────────────────────────────
// STC-n = HMAC(key, cellAddr ∥ prevState ∥ nextState ∥ stateDelta ∥ issuedAt ∥ prevStcTag)
// STC.1: substitution detection. STC.2: chain integrity. STC.3: address binding.
export const stcReceiptsTable = pgTable("stc_receipts", {
  id: serial("id").primaryKey(),
  stcSerial: integer("stc_serial").notNull(),
  cellAddr: text("cell_addr").notNull(),           // hex PCM cell address
  prevState: integer("prev_state").notNull(),       // MLC state 0..3 before write
  nextState: integer("next_state").notNull(),       // MLC state 0..3 after write
  stateDelta: text("state_delta").notNull(),        // sha256(cellAddr ∥ prevState ∥ nextState)
  stcTag: text("stc_tag"),
  prevStcTag: text("prev_stc_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertStcReceiptSchema = createInsertSchema(stcReceiptsTable).omit({ id: true, createdAt: true });
export type InsertStcReceipt = z.infer<typeof insertStcReceiptSchema>;
export type StcReceipt = typeof stcReceiptsTable.$inferSelect;

// ── PCM-LXXIV: Wear-Epoch CRTA (WEC) ─────────────────────────────────────────
// WEC-n = HMAC(key, cellAddr ∥ wearEpoch ∥ epochHash ∥ issuedAt ∥ prevWecTag)
// WEC.1: rollback detection. WEC.2: epoch integrity.
export const wecReceiptsTable = pgTable("wec_receipts", {
  id: serial("id").primaryKey(),
  wecSerial: integer("wec_serial").notNull(),
  cellAddr: text("cell_addr").notNull(),
  wearEpoch: integer("wear_epoch").notNull(),       // monotonically increasing write-cycle count
  epochHash: text("epoch_hash").notNull(),          // sha256(cellAddr ∥ wearEpoch)
  wecTag: text("wec_tag"),
  prevWecTag: text("prev_wec_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertWecReceiptSchema = createInsertSchema(wecReceiptsTable).omit({ id: true, createdAt: true });
export type InsertWecReceipt = z.infer<typeof insertWecReceiptSchema>;
export type WecReceipt = typeof wecReceiptsTable.$inferSelect;

// ── PCM-LXXV: Multi-Level Cell Receipt (MCR) ─────────────────────────────────
// MCR-n = HMAC(key, cellAddr ∥ observedState ∥ expectedState ∥ hammingDist ∥ epsilon ∥ verdict ∥ issuedAt ∥ prevMcrTag)
// MCR.1: hamming gate. MCR.2: verdict binding. MCR.3: ECC-aware.
export const mcrReceiptsTable = pgTable("mcr_receipts", {
  id: serial("id").primaryKey(),
  mcrSerial: integer("mcr_serial").notNull(),
  cellAddr: text("cell_addr").notNull(),
  observedState: integer("observed_state").notNull(),  // 0..3 MLC state as measured
  expectedState: integer("expected_state").notNull(),  // 0..3 MLC state as expected
  hammingDist: integer("hamming_dist").notNull(),       // bit-distance between observed and expected (0..2)
  epsilonThreshold: integer("epsilon_threshold").notNull(), // max allowable hamming dist (default 1)
  verdict: text("verdict").notNull(),                  // "PASS" | "FAIL"
  mcrTag: text("mcr_tag"),
  prevMcrTag: text("prev_mcr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertMcrReceiptSchema = createInsertSchema(mcrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertMcrReceipt = z.infer<typeof insertMcrReceiptSchema>;
export type McrReceipt = typeof mcrReceiptsTable.$inferSelect;

// ── PCM-LXXVI: Read-Disturb Attestation (RDA) ────────────────────────────────
// RDA-n = HMAC(key, cellAddr ∥ readCount ∥ disturbThreshold ∥ disturbDetected ∥ disturbHash ∥ issuedAt ∥ prevRdaTag)
// RDA.1: disturb detection. RDA.2: count binding. RDA.3: threshold binding.
export const rdaReceiptsTable = pgTable("rda_receipts", {
  id: serial("id").primaryKey(),
  rdaSerial: integer("rda_serial").notNull(),
  cellAddr: text("cell_addr").notNull(),
  readCount: integer("read_count").notNull(),           // cumulative reads since last write
  disturbThreshold: integer("disturb_threshold").notNull(), // reads-before-disturb risk
  disturbDetected: boolean("disturb_detected").notNull(),   // readCount >= disturbThreshold
  disturbHash: text("disturb_hash").notNull(),           // sha256(cellAddr ∥ readCount ∥ disturbDetected)
  rdaTag: text("rda_tag"),
  prevRdaTag: text("prev_rda_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertRdaReceiptSchema = createInsertSchema(rdaReceiptsTable).omit({ id: true, createdAt: true });
export type InsertRdaReceipt = z.infer<typeof insertRdaReceiptSchema>;
export type RdaReceipt = typeof rdaReceiptsTable.$inferSelect;

// ── Sprint 9 — rtosPCM FAM-U: VeriGate on PCM Hardware State ────────────────
// PCM-LXXVII:  Hardware Anchor (RHA)
// PCM-LXXVIII: Freshness Gate (RFG)
// PCM-LXXIX:   Integrity Seal (RIS)
// PCM-LXXX:    Cross-Protocol Bridge (RCP)

// ── PCM-LXXVII: Hardware Anchor (RHA) ────────────────────────────────────────
// RHA-n = HMAC(key, anchorCellAddr ∥ cellStateHash ∥ wearEpoch ∥ verigateAnchorTag ∥ issuedAt ∥ prevRhaTag)
// RHA.1: cell binding. RHA.2: epoch binding. RHA.3: VeriGate compat.
export const rhaReceiptsTable = pgTable("rha_receipts", {
  id: serial("id").primaryKey(),
  rhaSerial: integer("rha_serial").notNull(),
  anchorCellAddr: text("anchor_cell_addr").notNull(),
  cellState: integer("cell_state").notNull(),            // 0..3 MLC state at anchor time
  wearEpoch: integer("wear_epoch").notNull(),
  cellStateHash: text("cell_state_hash").notNull(),      // sha256(cellAddr ∥ cellState ∥ wearEpoch)
  verigateAnchorTag: text("verigate_anchor_tag").notNull(), // sha256(cellStateHash ∥ issuedAt)
  rhaTag: text("rha_tag"),
  prevRhaTag: text("prev_rha_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertRhaReceiptSchema = createInsertSchema(rhaReceiptsTable).omit({ id: true, createdAt: true });
export type InsertRhaReceipt = z.infer<typeof insertRhaReceiptSchema>;
export type RhaReceipt = typeof rhaReceiptsTable.$inferSelect;

// ── PCM-LXXVIII: Freshness Gate (RFG) ────────────────────────────────────────
// RFG-n = HMAC(key, cellAddr ∥ wearEpoch ∥ referenceEpoch ∥ freshnessBound ∥ fresh ∥ issuedAt ∥ prevRfgTag)
// RFG.1: freshness predicate. RFG.2: bound binding. RFG.3: epoch monotonicity.
export const rfgReceiptsTable = pgTable("rfg_receipts", {
  id: serial("id").primaryKey(),
  rfgSerial: integer("rfg_serial").notNull(),
  cellAddr: text("cell_addr").notNull(),
  wearEpoch: integer("wear_epoch").notNull(),
  referenceEpoch: integer("reference_epoch").notNull(),  // anchor epoch from prior RHA
  freshnessBound: integer("freshness_bound").notNull(),  // max allowable epoch delta
  fresh: boolean("fresh").notNull(),                     // (wearEpoch - referenceEpoch) <= freshnessBound
  rfgTag: text("rfg_tag"),
  prevRfgTag: text("prev_rfg_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertRfgReceiptSchema = createInsertSchema(rfgReceiptsTable).omit({ id: true, createdAt: true });
export type InsertRfgReceipt = z.infer<typeof insertRfgReceiptSchema>;
export type RfgReceipt = typeof rfgReceiptsTable.$inferSelect;

// ── PCM-LXXIX: Integrity Seal (RIS) ──────────────────────────────────────────
// RIS-n = HMAC(key, payloadHash ∥ cellStateCommitment ∥ combinedSeal ∥ issuedAt ∥ prevRisTag)
// RIS.1: payload integrity. RIS.2: hardware integrity. RIS.3: cross-layer binding.
export const risReceiptsTable = pgTable("ris_receipts", {
  id: serial("id").primaryKey(),
  risSerial: integer("ris_serial").notNull(),
  payloadHash: text("payload_hash").notNull(),           // sha256(sealed payload) — caller-computed
  cellAddr: text("cell_addr").notNull(),
  cellState: integer("cell_state").notNull(),            // 0..3 MLC state at seal time
  cellStateCommitment: text("cell_state_commitment").notNull(), // sha256(cellAddr ∥ cellState)
  combinedSeal: text("combined_seal").notNull(),         // sha256(payloadHash ∥ cellStateCommitment)
  tamperEvident: boolean("tamper_evident").notNull().default(true),
  risTag: text("ris_tag"),
  prevRisTag: text("prev_ris_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertRisReceiptSchema = createInsertSchema(risReceiptsTable).omit({ id: true, createdAt: true });
export type InsertRisReceipt = z.infer<typeof insertRisReceiptSchema>;
export type RisReceipt = typeof risReceiptsTable.$inferSelect;

// ── PCM-LXXX: Cross-Protocol Bridge (RCP) ────────────────────────────────────
// RCP-n = HMAC(key, stcChainHead ∥ wecChainHead ∥ rhaChainHead ∥ bridgeHash ∥ protocolManifest ∥ issuedAt ∥ prevRcpTag)
// RCP.1: FAM-T binding. RCP.2: FAM-U binding. RCP.3: manifest binding.
export const rcpReceiptsTable = pgTable("rcp_receipts", {
  id: serial("id").primaryKey(),
  rcpSerial: integer("rcp_serial").notNull(),
  stcChainHead: text("stc_chain_head").notNull(),        // latest STC tag (FAM-T)
  wecChainHead: text("wec_chain_head").notNull(),        // latest WEC tag (FAM-T)
  rhaChainHead: text("rha_chain_head").notNull(),        // latest RHA tag (FAM-U)
  bridgeHash: text("bridge_hash").notNull(),             // sha256(stcChainHead ∥ wecChainHead ∥ rhaChainHead)
  protocolManifest: text("protocol_manifest").notNull(), // JSON: {FAM-S, FAM-T, FAM-U}
  rcpTag: text("rcp_tag"),
  prevRcpTag: text("prev_rcp_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertRcpReceiptSchema = createInsertSchema(rcpReceiptsTable).omit({ id: true, createdAt: true });
export type InsertRcpReceipt = z.infer<typeof insertRcpReceiptSchema>;
export type RcpReceipt = typeof rcpReceiptsTable.$inferSelect;

// ── PCM-LXXXI: HAL Attestation Receipt (HAR) — FAM-V Production Bridge ───────
// HAR-n = HMAC(key, firmwareHash ∥ halVersion ∥ bootEpoch ∥ cellBankId ∥ issuedAt ∥ prevHarTag)
// HAR.1: firmware binding. HAR.2: epoch binding. HAR.3: bank binding.
export const harReceiptsTable = pgTable("har_receipts", {
  id: serial("id").primaryKey(),
  harSerial: integer("har_serial").notNull(),
  firmwareHash: text("firmware_hash").notNull(),          // sha256(firmware image) — caller-asserted
  halVersion: text("hal_version").notNull(),
  bootEpoch: integer("boot_epoch").notNull(),
  cellBankId: text("cell_bank_id").notNull(),
  harTag: text("har_tag"),
  prevHarTag: text("prev_har_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertHarReceiptSchema = createInsertSchema(harReceiptsTable).omit({ id: true, createdAt: true });
export type InsertHarReceipt = z.infer<typeof insertHarReceiptSchema>;
export type HarReceipt = typeof harReceiptsTable.$inferSelect;

// ── PCM-LXXXII: Array Consensus Receipt (ACR) — FAM-V Production Bridge ──────
// ACR-n = HMAC(key, cellBankId ∥ cellCount ∥ quorum ∥ quorumThreshold ∥ quorumPassed ∥ arrayRoot ∥ issuedAt ∥ prevAcrTag)
// ACR.1: array binding. ACR.2: quorum gate. ACR.3: bank binding.
export const acrReceiptsTable = pgTable("acr_receipts", {
  id: serial("id").primaryKey(),
  acrSerial: integer("acr_serial").notNull(),
  cellBankId: text("cell_bank_id").notNull(),
  cellCount: integer("cell_count").notNull(),
  quorum: integer("quorum").notNull(),
  quorumThreshold: integer("quorum_threshold").notNull(),
  quorumPassed: boolean("quorum_passed").notNull(),
  cellStateHashesJson: text("cell_state_hashes_json").notNull(), // JSON array of sha256(cellAddr∥cellState∥epoch)
  arrayRoot: text("array_root").notNull(),              // sha256(all cellStateHashes joined)
  acrTag: text("acr_tag"),
  prevAcrTag: text("prev_acr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertAcrReceiptSchema = createInsertSchema(acrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertAcrReceipt = z.infer<typeof insertAcrReceiptSchema>;
export type AcrReceipt = typeof acrReceiptsTable.$inferSelect;

// ── PCM-LXXXIII: Scrub-Cycle Receipt (SCR) — FAM-V Production Bridge ─────────
// SCR-n = HMAC(key, scrubId ∥ cellsScrubbedCount ∥ errorsFound ∥ errorsCorrected ∥ scrubHash ∥ wearEpoch ∥ issuedAt ∥ prevScrTag)
// SCR.1: count binding. SCR.2: epoch binding. SCR.3: scrub uniqueness.
export const scrReceiptsTable = pgTable("scr_receipts", {
  id: serial("id").primaryKey(),
  scrSerial: integer("scr_serial").notNull(),
  scrubId: text("scrub_id").notNull(),                   // unique scrub-cycle identifier
  cellsScrubbedCount: integer("cells_scrubbed_count").notNull(),
  errorsFound: integer("errors_found").notNull(),
  errorsCorrected: integer("errors_corrected").notNull(),
  scrubHash: text("scrub_hash").notNull(),               // sha256(scrubId ∥ errorsFound ∥ errorsCorrected)
  wearEpoch: integer("wear_epoch").notNull(),
  scrTag: text("scr_tag"),
  prevScrTag: text("prev_scr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertScrReceiptSchema = createInsertSchema(scrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertScrReceipt = z.infer<typeof insertScrReceiptSchema>;
export type ScrReceipt = typeof scrReceiptsTable.$inferSelect;

// ── PCM-LXXXIV: Cold-Boot Continuity Receipt (CBR) — FAM-V Production Bridge ─
// CBR-n = HMAC(key, checkpointHash ∥ coldBootAt ∥ lastChainHead ∥ resumeEpoch ∥ issuedAt ∥ prevCbrTag)
// CBR.1: checkpoint binding. CBR.2: resume binding. CBR.3: cold-boot uniqueness.
export const cbrReceiptsTable = pgTable("cbr_receipts", {
  id: serial("id").primaryKey(),
  cbrSerial: integer("cbr_serial").notNull(),
  checkpointHash: text("checkpoint_hash").notNull(),     // sha256(lastChainHead ∥ resumeEpoch)
  coldBootAt: text("cold_boot_at").notNull(),            // ISO timestamp of cold-boot event
  lastChainHead: text("last_chain_head").notNull(),      // RCP bridgeHash before power-off
  resumeEpoch: integer("resume_epoch").notNull(),        // wear epoch at first post-boot access
  cbrTag: text("cbr_tag"),
  prevCbrTag: text("prev_cbr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertCbrReceiptSchema = createInsertSchema(cbrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertCbrReceipt = z.infer<typeof insertCbrReceiptSchema>;
export type CbrReceipt = typeof cbrReceiptsTable.$inferSelect;

// ── PCM-LXXXV: Cell Retirement Receipt (CRR) — FAM-W Lifecycle & Compliance ──
// CRR-n = HMAC(key, cellAddr ∥ finalWearEpoch ∥ finalStateHash ∥ retirementReason ∥ issuedAt ∥ prevCrrTag)
// CRR.1: cell binding. CRR.2: epoch binding. CRR.3: reason binding.
export const crrReceiptsTable = pgTable("crr_receipts", {
  id: serial("id").primaryKey(),
  crrSerial: integer("crr_serial").notNull(),
  cellAddr: text("cell_addr").notNull(),
  finalCellState: integer("final_cell_state").notNull(), // 0..3 MLC state at retirement
  finalWearEpoch: integer("final_wear_epoch").notNull(),
  finalStateHash: text("final_state_hash").notNull(),    // sha256(cellAddr ∥ finalCellState ∥ finalWearEpoch)
  retirementReason: text("retirement_reason").notNull(), // WEAR_EXHAUSTION|ERROR_RATE|PLANNED|FAULT
  crrTag: text("crr_tag"),
  prevCrrTag: text("prev_crr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertCrrReceiptSchema = createInsertSchema(crrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertCrrReceipt = z.infer<typeof insertCrrReceiptSchema>;
export type CrrReceipt = typeof crrReceiptsTable.$inferSelect;

// ── PCM-LXXXVI: Dual-Time Anchor (DTA) — FAM-W Lifecycle & Compliance ─────────
// DTA-n = HMAC(key, cellAddr ∥ wearEpoch ∥ wallClockTs ∥ epochToWallBinding ∥ issuedAt ∥ prevDtaTag)
// DTA.1: hardware binding. DTA.2: wall-clock binding. DTA.3: dual-forgery resistance.
export const dtaReceiptsTable = pgTable("dta_receipts", {
  id: serial("id").primaryKey(),
  dtaSerial: integer("dta_serial").notNull(),
  cellAddr: text("cell_addr").notNull(),
  wearEpoch: integer("wear_epoch").notNull(),
  wallClockTs: text("wall_clock_ts").notNull(),          // ISO timestamp — wall clock assertion
  epochToWallBinding: text("epoch_to_wall_binding").notNull(), // sha256(wearEpoch ∥ wallClockTs)
  dtaTag: text("dta_tag"),
  prevDtaTag: text("prev_dta_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertDtaReceiptSchema = createInsertSchema(dtaReceiptsTable).omit({ id: true, createdAt: true });
export type InsertDtaReceipt = z.infer<typeof insertDtaReceiptSchema>;
export type DtaReceipt = typeof dtaReceiptsTable.$inferSelect;

// ── PCM-LXXXVII: Firmware Update Migration Receipt (FUM) — FAM-W ─────────────
// FUM-n = HMAC(key, oldFirmwareHash ∥ newFirmwareHash ∥ lastChainHead ∥ migrationHash ∥ migrationId ∥ issuedAt ∥ prevFumTag)
// FUM.1: old-firmware binding. FUM.2: new-firmware binding. FUM.3: chain continuity.
export const fumReceiptsTable = pgTable("fum_receipts", {
  id: serial("id").primaryKey(),
  fumSerial: integer("fum_serial").notNull(),
  oldFirmwareHash: text("old_firmware_hash").notNull(),  // sha256(old firmware) — caller-asserted
  newFirmwareHash: text("new_firmware_hash").notNull(),  // sha256(new firmware) — caller-asserted
  lastChainHead: text("last_chain_head").notNull(),      // RCP bridgeHash at migration time
  migrationHash: text("migration_hash").notNull(),       // sha256(old ∥ new ∥ lastChainHead)
  migrationId: text("migration_id").notNull(),           // unique migration event identifier
  fumTag: text("fum_tag"),
  prevFumTag: text("prev_fum_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertFumReceiptSchema = createInsertSchema(fumReceiptsTable).omit({ id: true, createdAt: true });
export type InsertFumReceipt = z.infer<typeof insertFumReceiptSchema>;
export type FumReceipt = typeof fumReceiptsTable.$inferSelect;

// ── Sprint 11: rtosPCM FAM-X Power-Adaptive Encoding ─────────────────────────

// ── PCM-LXXXIX: Power Budget Receipt (PBR) — FAM-X ──────────────────────────
// PBR-n = HMAC(key, powerHeadroom ∥ encodingTier ∥ issuedAt ∥ prevPbrTag)
// PBR.1: headroom seals encoding tier. PBR.2: tier derivation. PBR.3: sensitivity.
export const pbrReceiptsTable = pgTable("pbr_receipts", {
  id: serial("id").primaryKey(),
  pbrSerial: integer("pbr_serial").notNull(),
  powerHeadroom: integer("power_headroom").notNull(),  // 0–100 percent (caller-asserted)
  encodingTier: text("encoding_tier").notNull(),        // HIGH | MED | LOW | EMERGENCY
  pbrTag: text("pbr_tag"),
  prevPbrTag: text("prev_pbr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertPbrReceiptSchema = createInsertSchema(pbrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertPbrReceipt = z.infer<typeof insertPbrReceiptSchema>;
export type PbrReceipt = typeof pbrReceiptsTable.$inferSelect;

// ── PCM-XC: Wear-Cost Encoding Receipt (WCR) — FAM-X ────────────────────────
// WCR-n = HMAC(key, wearCostFixed ∥ preferredPatternCount ∥ codebookSize ∥ issuedAt ∥ prevWcrTag)
// WCR.1: wear-weighted codeword allocation. WCR.2: Q16 fixed-point. WCR.3: sensitivity.
export const wcrReceiptsTable = pgTable("wcr_receipts", {
  id: serial("id").primaryKey(),
  wcrSerial: integer("wcr_serial").notNull(),
  wearCostFixed: integer("wear_cost_fixed").notNull(),              // Q16 round(weight×65536)
  codebookSize: integer("codebook_size").notNull(),
  preferredPatternCount: integer("preferred_pattern_count").notNull(),
  wcrTag: text("wcr_tag"),
  prevWcrTag: text("prev_wcr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertWcrReceiptSchema = createInsertSchema(wcrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertWcrReceipt = z.infer<typeof insertWcrReceiptSchema>;
export type WcrReceipt = typeof wcrReceiptsTable.$inferSelect;

// ── PCM-XCI: Thermal Headroom Receipt (THR) — FAM-X ─────────────────────────
// THR-n = HMAC(key, thermalHeadroomC ∥ throttleLevel ∥ issuedAt ∥ prevThrTag)
// THR.1: thermal margin seals throttle level. THR.2: derivation. THR.3: sensitivity.
export const thrReceiptsTable = pgTable("thr_receipts", {
  id: serial("id").primaryKey(),
  thrSerial: integer("thr_serial").notNull(),
  thermalHeadroomC: integer("thermal_headroom_c").notNull(),  // °C below ceiling (caller-asserted)
  throttleLevel: text("throttle_level").notNull(),              // NOMINAL | WARM | THROTTLE | CRITICAL
  thrTag: text("thr_tag"),
  prevThrTag: text("prev_thr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertThrReceiptSchema = createInsertSchema(thrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertThrReceipt = z.infer<typeof insertThrReceiptSchema>;
export type ThrReceipt = typeof thrReceiptsTable.$inferSelect;

// ── PCM-XCII: Efficiency Cascade Receipt (ECR) — FAM-X ──────────────────────
// ECR-n = HMAC(key, compFixed ∥ powerFixed ∥ wearFixed ∥ cascadeFixed ∥ issuedAt ∥ prevEcrTag)
// ECR.1: compound savings = compRatio×powerRatio×wearRatio. ECR.2-4: Q12 fixed-point.
export const ecrReceiptsTable = pgTable("ecr_receipts", {
  id: serial("id").primaryKey(),
  ecrSerial: integer("ecr_serial").notNull(),
  compFixed: integer("comp_fixed").notNull(),        // Q12 round(compRatio×4096)
  powerFixed: integer("power_fixed").notNull(),       // Q12 round(powerRatio×4096)
  wearFixed: integer("wear_fixed").notNull(),         // Q12 round(wearRatio×4096)
  cascadeFixed: integer("cascade_fixed").notNull(),   // Q12 round(cascadeScore×4096)
  ecrTag: text("ecr_tag"),
  prevEcrTag: text("prev_ecr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertEcrReceiptSchema = createInsertSchema(ecrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertEcrReceipt = z.infer<typeof insertEcrReceiptSchema>;
export type EcrReceipt = typeof ecrReceiptsTable.$inferSelect;

// ── Sprint 11: rtosPCM FAM-Y Production SDK Integrity ─────────────────────────

// ── PCM-XCIII: SDK Package Anchor (SPA) — FAM-Y ──────────────────────────────
// SPA-n = HMAC(key, sdkBinaryHash ∥ sdkVersion ∥ buildAt ∥ prevSpaTag)
// SPA.1: binary hash seals the SDK at build time. SPA.2: version binding. SPA.3: chain.
export const spaReceiptsTable = pgTable("spa_receipts", {
  id: serial("id").primaryKey(),
  spaSerial: integer("spa_serial").notNull(),
  sdkBinaryHash: text("sdk_binary_hash").notNull(),  // sha256(SDK binary) — caller-asserted
  sdkVersion: text("sdk_version").notNull(),
  buildAt: text("build_at").notNull(),
  spaTag: text("spa_tag"),
  prevSpaTag: text("prev_spa_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertSpaReceiptSchema = createInsertSchema(spaReceiptsTable).omit({ id: true, createdAt: true });
export type InsertSpaReceipt = z.infer<typeof insertSpaReceiptSchema>;
export type SpaReceipt = typeof spaReceiptsTable.$inferSelect;

// ── PCM-XCIV: SDK Version Matrix Receipt (VMR) — FAM-Y ───────────────────────
// VMR-n = HMAC(key, vmrRoot ∥ issuedAt ∥ prevVmrTag)
// vmrRoot = sha256(versionVector ∥ capabilities joined). VMR.1-4: capability sensitivity.
export const vmrReceiptsTable = pgTable("vmr_receipts", {
  id: serial("id").primaryKey(),
  vmrSerial: integer("vmr_serial").notNull(),
  versionVector: text("version_vector").notNull(),
  vmrRoot: text("vmr_root").notNull(),            // sha256(versionVector ∥ capabilities joined)
  capabilityCount: integer("capability_count").notNull(),
  vmrTag: text("vmr_tag"),
  prevVmrTag: text("prev_vmr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertVmrReceiptSchema = createInsertSchema(vmrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertVmrReceipt = z.infer<typeof insertVmrReceiptSchema>;
export type VmrReceipt = typeof vmrReceiptsTable.$inferSelect;

// ── PCM-XCV: Update Channel Binding Receipt (UCB) — FAM-Y ────────────────────
// UCB-n = HMAC(key, channelId ∥ channelKeyHash ∥ issuedAt ∥ prevUcbTag)
// UCB.1: channel identity sealed. UCB.2: key hash binding. UCB.3: channel sensitivity.
export const ucbReceiptsTable = pgTable("ucb_receipts", {
  id: serial("id").primaryKey(),
  ucbSerial: integer("ucb_serial").notNull(),
  channelId: text("channel_id").notNull(),
  channelKeyHash: text("channel_key_hash").notNull(),  // sha256(channel public key)
  ucbTag: text("ucb_tag"),
  prevUcbTag: text("prev_ucb_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertUcbReceiptSchema = createInsertSchema(ucbReceiptsTable).omit({ id: true, createdAt: true });
export type InsertUcbReceipt = z.infer<typeof insertUcbReceiptSchema>;
export type UcbReceipt = typeof ucbReceiptsTable.$inferSelect;

// ── PCM-XCVI: SDK Self-Verification Receipt (SVR) — FAM-Y ────────────────────
// SVR-n = HMAC(key, selfVerifyHash ∥ issuedAt ∥ prevSvrTag)
// selfVerifyHash = sha256(sdkBinaryHash ∥ spaTag ∥ vmrTag). Closes FAM-Y composition.
export const svrReceiptsTable = pgTable("svr_receipts", {
  id: serial("id").primaryKey(),
  svrSerial: integer("svr_serial").notNull(),
  sdkBinaryHash: text("sdk_binary_hash").notNull(),    // same as SPA
  selfVerifyHash: text("self_verify_hash").notNull(),   // sha256(binaryHash ∥ spaTag ∥ vmrTag)
  svrTag: text("svr_tag"),
  prevSvrTag: text("prev_svr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertSvrReceiptSchema = createInsertSchema(svrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertSvrReceipt = z.infer<typeof insertSvrReceiptSchema>;
export type SvrReceipt = typeof svrReceiptsTable.$inferSelect;

// ── PCM-XCVII: Boot Posture Attestation Receipt (BPAR) — FAM-Z ───────────────
// bparRoot = sha256(deviceId ∥ firmwareHash ∥ sorted(cryptoAlgorithms) ∥ sorted(authorizedCapabilities))
// bparTag  = HMAC(key, bparRoot ∥ issuedAt ∥ prevBparTag)
// Cross-family: IA.L2-3.5.3 (deviceId) + SI.L2-3.14.3 (firmwareHash) +
//   SC.L2-3.13.10 (algorithmBoundary) + AC.L2-3.1.1 (authorizedCapabilities) + AU.L2-3.3.1 (chain anchor)
export const bparReceiptsTable = pgTable("bpar_receipts", {
  id: serial("id").primaryKey(),
  bparSerial: integer("bpar_serial").notNull(),
  deviceId: text("device_id").notNull(),                         // caller-asserted hardware/CPU identity
  firmwareHash: text("firmware_hash").notNull(),                 // sha256 of boot image
  cryptoAlgorithms: text("crypto_algorithms").array().notNull(), // sorted CNSA-checked algorithm list
  authorizedCapabilities: text("authorized_capabilities").array().notNull(), // sorted task capability scope
  bparRoot: text("bpar_root").notNull(),                         // sha256 of all 4 posture dimensions
  algorithmBoundaryViolations: text("algorithm_boundary_violations").array().notNull().default([]), // non-CNSA entries
  bparTag: text("bpar_tag"),                                     // HMAC (null when unkeyed)
  prevBparTag: text("prev_bpar_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertBparReceiptSchema = createInsertSchema(bparReceiptsTable).omit({ id: true, createdAt: true });
export type InsertBparReceipt = z.infer<typeof insertBparReceiptSchema>;
export type BparReceipt = typeof bparReceiptsTable.$inferSelect;

// ── PCM-XCVIII: QS Regulatory Calculation Receipt (RCR) — FAM-AA ─────────────
// rcrRoot = sha256(calcId ∥ calcVersion ∥ inputHash ∥ outputHash ∥ regulationCitation ∥ userId)
// rcrTag  = HMAC(key, rcrRoot ∥ issuedAt ∥ prevRcrTag)
// CMMC: AU.2-3.3.1 (tamper-evident calc audit), AC.3-3.1.2 (user accountability),
//       IA.3-3.5.3 (userId bound in root)
// NRC:  10 CFR 20.2003, 10 CFR 50.75(g), NUREG-1757 Vol.1 §4.2
export const rcrReceiptsTable = pgTable("rcr_receipts", {
  id: serial("id").primaryKey(),
  rcrSerial: integer("rcr_serial").notNull(),
  calcId: text("calc_id").notNull(),
  calcVersion: text("calc_version").notNull().default("1.0.0"),
  inputHash: text("input_hash").notNull(),
  outputHash: text("output_hash").notNull(),
  regulationCitation: text("regulation_citation").notNull(),
  userId: text("user_id").notNull(),
  rcrRoot: text("rcr_root").notNull(),
  rcrTag: text("rcr_tag"),
  prevRcrTag: text("prev_rcr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertRcrReceiptSchema = createInsertSchema(rcrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertRcrReceipt = z.infer<typeof insertRcrReceiptSchema>;
export type RcrReceipt = typeof rcrReceiptsTable.$inferSelect;

// ── PCM-XCIX: Site Photo Evidence Receipt (SPER) — FAM-AB ────────────────────
// sperRoot = sha256(deviceId ∥ imagePhash ∥ imageSha256 ∥ surveyPlanRef ∥ captureTimestamp ∥ geoTag)
// sperTag  = HMAC(key, sperRoot ∥ issuedAt ∥ prevSperTag)
// Three-way composition: BPAR device identity ∘ VeriGate image anchor ∘ survey plan ref
// CMMC: SI.1-3.14.1, AU.2-3.3.1, IA.3-3.5.3
// NRC:  NUREG-1757 Vol.1 §4.3, MARSSIM Ch.5 §5.5.2, 10 CFR 20.1501
export const sperReceiptsTable = pgTable("sper_receipts", {
  id: serial("id").primaryKey(),
  sperSerial: integer("sper_serial").notNull(),
  deviceId: text("device_id").notNull(),
  imagePhash: text("image_phash").notNull(),
  imageSha256: text("image_sha256").notNull(),
  surveyPlanRef: text("survey_plan_ref").notNull(),
  captureTimestamp: text("capture_timestamp").notNull(),
  geoTag: text("geo_tag").notNull(),
  sperRoot: text("sper_root").notNull(),
  sperTag: text("sper_tag"),
  prevSperTag: text("prev_sper_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertSperReceiptSchema = createInsertSchema(sperReceiptsTable).omit({ id: true, createdAt: true });
export type InsertSperReceipt = z.infer<typeof insertSperReceiptSchema>;
export type SperReceipt = typeof sperReceiptsTable.$inferSelect;

// ── PCM-C: Site Survey Video Receipt (SSVR) — FAM-AB ─────────────────────────
// framesMerkleRoot = sha256(frame0Hash ∥ frame1Hash ∥ … ∥ frameNHash)
// ssvrRoot = sha256(deviceId ∥ sessionStart ∥ sessionEnd ∥ framesMerkleRoot ∥ surveyZoneId)
// ssvrTag  = HMAC(key, ssvrRoot ∥ issuedAt ∥ prevSsvrTag)
// Extends GBC/PCM-XXI frame-Merkle approach to full video survey sessions
// CMMC: SI.1-3.14.1, AU.2-3.3.1
// NRC:  NUREG-1757, MARSSIM Ch.5
export const ssvrReceiptsTable = pgTable("ssvr_receipts", {
  id: serial("id").primaryKey(),
  ssvrSerial: integer("ssvr_serial").notNull(),
  deviceId: text("device_id").notNull(),
  sessionStart: text("session_start").notNull(),
  sessionEnd: text("session_end").notNull(),
  framesMerkleRoot: text("frames_merkle_root").notNull(),
  frameCount: integer("frame_count").notNull(),
  surveyZoneId: text("survey_zone_id").notNull(),
  ssvrRoot: text("ssvr_root").notNull(),
  ssvrTag: text("ssvr_tag"),
  prevSsvrTag: text("prev_ssvr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertSsvrReceiptSchema = createInsertSchema(ssvrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertSsvrReceipt = z.infer<typeof insertSsvrReceiptSchema>;
export type SsvrReceipt = typeof ssvrReceiptsTable.$inferSelect;

// ── PCM-CI: Recruiting Candidate Chain Receipt (RCCR) — FAM-AC ───────────────
// rccrRoot = sha256(candidateId ∥ sequenceId ∥ scoutId ∥ eventType ∥ eventHash ∥ eventTimestamp)
// rccrTag  = HMAC(key, rccrRoot ∥ issuedAt ∥ prevRccrTag)
// Seals each candidate pipeline event (outreach/interview/offer/hire) into a CRTA chain.
// EEOC/FTC: documented audit trail for automated recruiting decisions.
// GDPR Art. 22 / NY Local Law 144: AI-assisted recruiting audit.
// CMMC: AU.2-3.3.1, AC.3-3.1.2, IA.3-3.5.3
export const rccrReceiptsTable = pgTable("rccr_receipts", {
  id: serial("id").primaryKey(),
  rccrSerial: integer("rccr_serial").notNull(),
  candidateId: text("candidate_id").notNull(),
  sequenceId: text("sequence_id").notNull(),
  scoutId: text("scout_id").notNull(),
  eventType: text("event_type").notNull(),
  eventHash: text("event_hash").notNull(),
  eventTimestamp: text("event_timestamp").notNull(),
  rccrRoot: text("rccr_root").notNull(),
  rccrTag: text("rccr_tag"),
  prevRccrTag: text("prev_rccr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertRccrReceiptSchema = createInsertSchema(rccrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertRccrReceipt = z.infer<typeof insertRccrReceiptSchema>;
export type RccrReceipt = typeof rccrReceiptsTable.$inferSelect;

// ── PCM-CII: Sequence Integrity Receipt (SIR) — FAM-AC ───────────────────────
// configHash = sha256(JSON.stringify(sequenceConfig))
// sirRoot    = sha256(sequenceId ∥ scoutId ∥ configHash ∥ launchTimestamp ∥ targetVertical)
// sirTag     = HMAC(key, sirRoot ∥ issuedAt ∥ prevSirTag)
// Seals the sequence configuration at launch; any post-launch template change detected.
// EEOC/FTC: proves that targeting criteria cannot be altered after launch.
export const sirReceiptsTable = pgTable("sir_receipts", {
  id: serial("id").primaryKey(),
  sirSerial: integer("sir_serial").notNull(),
  sequenceId: text("sequence_id").notNull(),
  scoutId: text("scout_id").notNull(),
  configHash: text("config_hash").notNull(),
  launchTimestamp: text("launch_timestamp").notNull(),
  targetVertical: text("target_vertical").notNull(),
  sirRoot: text("sir_root").notNull(),
  sirTag: text("sir_tag"),
  prevSirTag: text("prev_sir_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertSirReceiptSchema = createInsertSchema(sirReceiptsTable).omit({ id: true, createdAt: true });
export type InsertSirReceipt = z.infer<typeof insertSirReceiptSchema>;
export type SirReceipt = typeof sirReceiptsTable.$inferSelect;

// ── PCM-CIII: Legal Engine Configuration Receipt (LECR) — FAM-AD ─────────────
// lecrRoot = sha256(modelId ∥ promptHash ∥ tempThreshold ∥ calibrationParamHash ∥ engineVersion ∥ deployedAt)
// lecrTag  = HMAC(key, lecrRoot ∥ issuedAt ∥ prevLecrTag)
// Seals the engine configuration at deployment; any post-deployment model swap or prompt drift detected.
// Strengthens Invention #04 (replay-identity) and NIST AI RMF GOVERN.
export const lecrReceiptsTable = pgTable("lecr_receipts", {
  id: serial("id").primaryKey(),
  lecrSerial: integer("lecr_serial").notNull(),
  modelId: text("model_id").notNull(),
  promptHash: text("prompt_hash").notNull(),
  tempThreshold: text("temp_threshold").notNull(),
  calibrationParamHash: text("calibration_param_hash").notNull(),
  engineVersion: text("engine_version").notNull(),
  deployedAt: text("deployed_at").notNull(),
  lecrRoot: text("lecr_root").notNull(),
  lecrTag: text("lecr_tag"),
  prevLecrTag: text("prev_lecr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertLecrReceiptSchema = createInsertSchema(lecrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertLecrReceipt = z.infer<typeof insertLecrReceiptSchema>;
export type LecrReceipt = typeof lecrReceiptsTable.$inferSelect;

// ── PCM-CIV: Regulatory Corpus Freshness Receipt (RCFR) — FAM-AD ─────────────
// rcfrRoot = sha256(corpusId ∥ corpusVersion ∥ rulesHash ∥ effectiveDate ∥ jurisdiction)
// rcfrTag  = HMAC(key, rcfrRoot ∥ issuedAt ∥ prevRcfrTag)
// Seals each regulatory corpus version; proves which ABA/NIST/EU rules governed each run.
// ABA 1.1 (competence = current law) + EU AI Act Art. 13 (transparency of applicable rules).
export const rcfrReceiptsTable = pgTable("rcfr_receipts", {
  id: serial("id").primaryKey(),
  rcfrSerial: integer("rcfr_serial").notNull(),
  corpusId: text("corpus_id").notNull(),
  corpusVersion: text("corpus_version").notNull(),
  rulesHash: text("rules_hash").notNull(),
  effectiveDate: text("effective_date").notNull(),
  jurisdiction: text("jurisdiction").notNull(),
  rcfrRoot: text("rcfr_root").notNull(),
  rcfrTag: text("rcfr_tag"),
  prevRcfrTag: text("prev_rcfr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertRcfrReceiptSchema = createInsertSchema(rcfrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertRcfrReceipt = z.infer<typeof insertRcfrReceiptSchema>;
export type RcfrReceipt = typeof rcfrReceiptsTable.$inferSelect;

// ── PCM-CV: Agent Quorum Integrity Receipt (AQIR) — FAM-AD ───────────────────
// aqirRoot = sha256(runId ∥ agentCount ∥ kappaThreshold ∥ outlierCutoff ∥ quorumAlgorithm ∥ quorumResult)
// aqirTag  = HMAC(key, aqirRoot ∥ issuedAt ∥ prevAqirTag)
// Seals the per-run quorum gate configuration (Fleiss' κ, outlier rejection, agent count).
// Closes the trust gap in Invention #13: quorum params sealed alongside the result.
export const aqirReceiptsTable = pgTable("aqir_receipts", {
  id: serial("id").primaryKey(),
  aqirSerial: integer("aqir_serial").notNull(),
  runId: text("run_id").notNull(),
  agentCount: integer("agent_count").notNull(),
  kappaThreshold: text("kappa_threshold").notNull(),
  outlierCutoff: text("outlier_cutoff").notNull(),
  quorumAlgorithm: text("quorum_algorithm").notNull(),
  quorumResult: text("quorum_result").notNull(),
  aqirRoot: text("aqir_root").notNull(),
  aqirTag: text("aqir_tag"),
  prevAqirTag: text("prev_aqir_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertAqirReceiptSchema = createInsertSchema(aqirReceiptsTable).omit({ id: true, createdAt: true });
export type InsertAqirReceipt = z.infer<typeof insertAqirReceiptSchema>;
export type AqirReceipt = typeof aqirReceiptsTable.$inferSelect;

// ── VCG Trade Governance Receipt (TGR) ───────────────────────────────────────
// PCM receipt chain for Velocity Capital Growth trade decisions.
// Three inspector gates (Policy / Risk / Provenance) each produce a gate tag;
// the TGR seals all three into a single HMAC-chained receipt per trade signal.
//
// tgrTag = HMAC(key,
//   tradeId ∥ symbol ∥ action ∥ qty ∥ confidence
//   ∥ policyTag ∥ riskTag ∥ provenanceTag
//   ∥ approved ∥ issuedAt ∥ prevTgrTag)
//
// Dormant-until-keyed (VCG_RECEIPT_KEY).
export const vcgTradeReceiptsTable = pgTable("vcg_trade_receipts", {
  id: serial("id").primaryKey(),
  tgrSerial: integer("tgr_serial").notNull(),
  tradeId: text("trade_id").notNull(),
  symbol: text("symbol").notNull(),
  action: text("action").notNull(),         // BUY | SELL | SHORT | COVER
  qty: text("qty").notNull(),               // stored as string to avoid float precision loss
  confidence: text("confidence").notNull(), // 0–1 as string
  strategyId: text("strategy_id").notNull(),
  sourceId: text("source_id").notNull(),
  notional: text("notional"),              // optional USD value
  signalAgeMs: integer("signal_age_ms"),   // optional staleness
  entryPrice: text("entry_price"),         // optional execution price (BUY)
  exitPrice: text("exit_price"),           // optional execution price (SELL/SHORT)
  policyPassed: boolean("policy_passed").notNull(),
  policyReason: text("policy_reason").notNull(),
  policyTag: text("policy_tag"),
  riskPassed: boolean("risk_passed").notNull(),
  riskReason: text("risk_reason").notNull(),
  riskTag: text("risk_tag"),
  provenancePassed: boolean("provenance_passed").notNull(),
  provenanceReason: text("provenance_reason").notNull(),
  provenanceTag: text("provenance_tag"),
  positionPassed: boolean("position_passed"),  // Gate 4 — null on legacy receipts
  positionReason: text("position_reason"),
  positionTag: text("position_tag"),
  signalTier: text("signal_tier"),             // "hot" | "warm" | "stale"
  nucleusSignalHash: text("nucleus_signal_hash"), // PCM compaction integrity hash
  approved: boolean("approved").notNull(),
  verdict: text("verdict").notNull(),
  tgrTag: text("tgr_tag"),                 // null when key not configured
  prevTgrTag: text("prev_tgr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertVcgTradeReceiptSchema = createInsertSchema(vcgTradeReceiptsTable).omit({ id: true, createdAt: true });
export type InsertVcgTradeReceipt = z.infer<typeof insertVcgTradeReceiptSchema>;
export type VcgTradeReceipt = typeof vcgTradeReceiptsTable.$inferSelect;

// ── BartrBarn governed marketplace receipt ───────────────────────────────────
// Stores signed, hash-only lifecycle facts received from the BartrBarn service.
// No listing copy, member PII, or valuation amount is replicated here.
export const bartrbarnGovernanceReceiptsTable = pgTable("bartrbarn_governance_receipts", {
  id: serial("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  tradeId: text("trade_id").notNull(),
  eventId: text("event_id").notNull(),
  eventType: text("event_type").notNull(),
  tradeState: text("trade_state").notNull(),
  itemFingerprint: text("item_fingerprint").notNull(),
  valuationSnapshotHash: text("valuation_snapshot_hash"),
  receiptId: text("receipt_id").notNull(),
  payloadSha256: text("payload_sha256").notNull(),
  bodySha256: text("body_sha256").notNull(),
  receiptTag: text("receipt_tag").notNull(),
  prevReceiptTag: text("prev_receipt_tag"),
  signerKeyId: text("signer_key_id").notNull(),
  signerService: text("signer_service").notNull(),
  issuedAt: timestamp("issued_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  tenantEventUnique: uniqueIndex("bartrbarn_receipts_tenant_event_unique").on(t.tenantId, t.eventId),
  tenantTagUnique: uniqueIndex("bartrbarn_receipts_tenant_tag_unique").on(t.tenantId, t.receiptTag),
  tradeChainIdx: index("bartrbarn_receipts_trade_chain_idx").on(t.tenantId, t.tradeId, t.id),
}));
export type BartrBarnGovernanceReceipt = typeof bartrbarnGovernanceReceiptsTable.$inferSelect;

// ── VCG Intraday Position State ───────────────────────────────────────────────
// One row per (symbol, trade_date). Persists position state across process
// restarts within the same trading day. The in-memory cache in vcgPositionTracker
// is authoritative at runtime; this table is the crash-recovery source.
//
// Gate 4 (Position History Gate) reads this to enforce:
//   • Loss cooldown  — block re-entry after same-day loss
//   • Underwater add — optionally block adding to a losing position
export const vcgIntradayPositionsTable = pgTable("vcg_intraday_positions", {
  id: serial("id").primaryKey(),
  symbol: text("symbol").notNull(),
  tradeDate: text("trade_date").notNull(),          // YYYY-MM-DD (ET)
  openQty: text("open_qty").notNull().default("0"), // string, avoid float precision
  avgEntryPrice: text("avg_entry_price"),           // null = no open position
  realizedPnl: text("realized_pnl").notNull().default("0"),
  lossCount: integer("loss_count").notNull().default(0),
  lastLossAt: text("last_loss_at"),                 // ISO timestamp of most recent loss
  lossCooldownUntil: text("loss_cooldown_until"),   // ISO timestamp; null = no cooldown
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
export type VcgIntradayPosition = typeof vcgIntradayPositionsTable.$inferSelect;

// ── VCG Operational Control State ───────────────────────────────────────────────
// Singleton durable state for demo/paper/live admission and the operator
// emergency stop. The API bootstraps this table idempotently for older installs.
export const vcgControlStateTable = pgTable("vcg_control_state", {
  id: integer("id").primaryKey().default(1),
  mode: text("mode").notNull().default("demo"),
  killSwitch: boolean("kill_switch").notNull().default(false),
  killReason: text("kill_reason"),
  updatedBy: text("updated_by"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
export type VcgControlStateRow = typeof vcgControlStateTable.$inferSelect;

// ── PCM-CVI: Quantum-Safe Receipt (QSR) ──────────────────────────────────────
// ML-DSA-65 (FIPS 204 / Dilithium) signature over any CRTA chain tag.
// Adds post-quantum signing tier; sigPayload = "qsr:v1:" + crtaTag + "|" + purpose + "|" + sourceId + "|" + issuedAt
// Dormant-until-keyed (QSR_SECRET_KEY + QSR_PUBLIC_KEY).
// Advisory lock: 0x51535220n. Patent: GP-#126 (preparing).
export const qsrReceiptsTable = pgTable("qsr_receipts", {
  id: serial("id").primaryKey(),
  qsrSerial: integer("qsr_serial").notNull(),
  crtaTag: text("crta_tag").notNull(),
  purpose: text("purpose").notNull(),
  sourceId: text("source_id").notNull(),
  mlDsaSig: text("ml_dsa_sig"),              // hex ML-DSA-65 signature (null when dormant)
  mlDsaPublicKeyHash: text("ml_dsa_public_key_hash"), // sha256(publicKey hex)
  qsrTag: text("qsr_tag"),                   // short chaining tag (null when dormant)
  prevQsrTag: text("prev_qsr_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertQsrReceiptSchema = createInsertSchema(qsrReceiptsTable).omit({ id: true, createdAt: true });
export type InsertQsrReceipt = z.infer<typeof insertQsrReceiptSchema>;
export type QsrReceipt = typeof qsrReceiptsTable.$inferSelect;

// ── PCM-CVII: Inference CRTA Bridge (ICB) ────────────────────────────────────
// Tamper-evident CRTA receipt for every AI inference call.
// icrRoot = sha256(modelId ∥ modelVersion ∥ inputHash ∥ outputHash ∥ latencyMs ∥ runId ∥ issuedAt)
// icrTag  = HMAC(ICB_RECEIPT_KEY, icrRoot ∥ purpose ∥ prevIcrTag)
// Dormant-until-keyed (ICB_RECEIPT_KEY ≥32 chars).
// Advisory lock: 0x49434220n. Patent: GP-#127 (preparing).
export const aiInferenceReceiptsTable = pgTable("ai_inference_receipts", {
  id: serial("id").primaryKey(),
  icrSerial: integer("icr_serial").notNull(),
  runId: text("run_id").notNull(),
  modelId: text("model_id").notNull(),
  modelVersion: text("model_version").notNull(),
  inputHash: text("input_hash").notNull(),    // sha256 of prompt (caller-computed)
  outputHash: text("output_hash").notNull(),  // sha256 of response (caller-computed)
  latencyMs: integer("latency_ms").notNull(),
  purpose: text("purpose").notNull(),
  callerAgent: text("caller_agent").notNull(),
  icrRoot: text("icr_root").notNull(),        // deterministic sha256 root
  icrTag: text("icr_tag"),                   // HMAC chain tag (null when dormant)
  prevIcrTag: text("prev_icr_tag").notNull(),
  qsrReceiptId: integer("qsr_receipt_id"),   // optional QSR signing receipt FK
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertAiInferenceReceiptSchema = createInsertSchema(aiInferenceReceiptsTable).omit({ id: true, createdAt: true });
export type InsertAiInferenceReceipt = z.infer<typeof insertAiInferenceReceiptSchema>;
export type AiInferenceReceipt = typeof aiInferenceReceiptsTable.$inferSelect;

// ── OT SCADA Command Authorization Receipt Token (SCART) ──────────────────────
// Tamper-evident CRTA chain for every SCADA command that crosses a Purdue model
// zone boundary. Three inspector gates (zone policy → safety interlock →
// operator provenance) run before any actuator command is authorized.
//
// scartTag = HMAC(key,
//   commandId ∥ deviceId ∥ commandType ∥ targetZone ∥ sourceZone
//   ∥ operatorId ∥ systemId ∥ authorized ∥ issuedAt ∥ prevScartTag)
//
// Dormant-until-keyed: if OT_RECEIPT_KEY is unset, receipts are stored with
// scartTag=null and keyed=false. Gate logic runs regardless.
// Regulatory scope: NERC CIP-007, IEC 62443-3-3 SR 2.1, NIST SP 800-82 Rev.3
export const otCommandReceiptsTable = pgTable("ot_command_receipts", {
  id: serial("id").primaryKey(),
  scartSerial: integer("scart_serial").notNull(),
  commandId: text("command_id").notNull(),
  deviceId: text("device_id").notNull(),
  commandType: text("command_type").notNull(),   // OPEN|CLOSE|START|STOP|SET_POINT|…
  targetZone: text("target_zone").notNull(),      // L0|L1|L2|L3|L4
  sourceZone: text("source_zone").notNull(),
  operatorId: text("operator_id").notNull(),
  systemId: text("system_id").notNull(),
  value: text("value"),                           // optional set-point / param
  zonePassed: boolean("zone_passed").notNull(),
  zoneReason: text("zone_reason").notNull(),
  zoneTag: text("zone_tag"),
  interlockPassed: boolean("interlock_passed").notNull(),
  interlockReason: text("interlock_reason").notNull(),
  interlockTag: text("interlock_tag"),
  provenancePassed: boolean("provenance_passed").notNull(),
  provenanceReason: text("provenance_reason").notNull(),
  provenanceTag: text("provenance_tag"),
  authorized: boolean("authorized").notNull(),
  verdict: text("verdict").notNull(),
  scartTag: text("scart_tag"),
  prevScartTag: text("prev_scart_tag").notNull(),
  keyed: boolean("keyed").notNull().default(false),
  issuedAt: text("issued_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const insertOtCommandReceiptSchema = createInsertSchema(otCommandReceiptsTable).omit({ id: true, createdAt: true });
export type InsertOtCommandReceipt = z.infer<typeof insertOtCommandReceiptSchema>;
export type OtCommandReceipt = typeof otCommandReceiptsTable.$inferSelect;

// ── FAM-PT GP-#1025: Pen Test Scope Receipt (PTSC-CR) ────────────────────────
// Chain-sealed authorization record for every pen test job submitted to
// GPCybersecurity.com. Generated at job submission time by any GP agent.
// Closes CIS 18.1 (scope authorization) and PTRD-CR readiness gate.
export const pentestScopeReceiptsTable = pgTable("pentest_scope_receipts", {
  id:                 serial("id").primaryKey(),
  ptscSerial:         integer("ptsc_serial").notNull(),
  jobId:              text("job_id").notNull(),           // GP-generated UUID
  sourceJobId:        text("source_job_id"),              // GPCybersecurity job ID (returned after submission)
  engagementId:       text("engagement_id"),              // alias for sourceJobId — GPCybersecurity's term
  agentId:            text("agent_id").notNull(),          // submitting agent ID
  submittedBy:        text("submitted_by").notNull(),      // email
  scope:              text("scope").notNull(),             // human-readable target description
  targets:            text("targets").notNull(),           // JSON array of targets
  rulesOfEngagement:  text("rules_of_engagement").notNull(),
  methodology:        text("methodology").notNull(),       // e.g. "PTES/OWASP"
  sourceSystem:       text("source_system").notNull(),     // "gpcybersecurity.com"
  status:             text("status").notNull(),            // submitted|running|completed|failed
  phase:              text("phase"),                       // reconnaissance|enumeration|exploitation|post-exploitation|reporting
  toolsUsed:          text("tools_used"),                  // JSON array of tool names
  ptscTag:            text("ptsc_tag"),
  prevPtscTag:        text("prev_ptsc_tag").notNull(),
  keyed:              boolean("keyed").notNull().default(false),
  issuedAt:           text("issued_at").notNull(),
  createdAt:          timestamp("created_at").defaultNow().notNull(),
});
export const insertPentestScopeReceiptSchema = createInsertSchema(pentestScopeReceiptsTable).omit({ id: true, createdAt: true });
export type InsertPentestScopeReceipt = z.infer<typeof insertPentestScopeReceiptSchema>;
export type PentestScopeReceipt = typeof pentestScopeReceiptsTable.$inferSelect;

// ── FAM-PT GP-#1027: Pen Test Finding Receipt (PTFN-CR) ──────────────────────
// Per-finding chain-sealed record for every vulnerability returned by
// GPCybersecurity.com. Closes CIS 18.3 and feeds the IR plan chain.
export const pentestFindingReceiptsTable = pgTable("pentest_finding_receipts", {
  id:                        serial("id").primaryKey(),
  ptfnSerial:                integer("ptfn_serial").notNull(),
  jobId:                     text("job_id").notNull(),                  // links to PTSC
  findingId:                 text("finding_id").notNull(),               // GPCybersecurity finding ID
  title:                     text("title").notNull(),
  severity:                  text("severity").notNull(),                 // critical|high|medium|low|info
  cvssScore:                 text("cvss_score"),                        // e.g. "7.2"
  cvssVector:                text("cvss_vector"),                       // e.g. "CVSS:3.1/AV:N/..."
  findingType:               text("finding_type"),                      // sqli|xss|rce|lfi|ssrf|...
  cweId:                     text("cwe_id"),                            // e.g. "CWE-89"
  owaspCategory:             text("owasp_category"),                    // e.g. "A03:2021-Injection"
  mitreTechnique:            text("mitre_technique"),                   // e.g. "T1190"
  affectedAsset:             text("affected_asset"),                    // full URL of affected asset
  affectedComponent:         text("affected_component").notNull(),
  proofOfConcept:            text("proof_of_concept"),
  remediation:               text("remediation"),
  remediationEffort:         text("remediation_effort"),                // low|medium|high
  complianceControls:        jsonb("compliance_controls"),              // { mapped_controls, control_count, has_mapping }
  exploitationEvidenceHash:  text("exploitation_evidence_hash"),        // sha256 of evidence artifact
  remediationOwner:          text("remediation_owner"),
  tool:                      text("tool"),                              // Burp|BlackArch|Postman|manual|nuclei
  rawPayload:                jsonb("raw_payload"),                      // original input for audit trail
  status:                    text("status").notNull(),                   // open|in_progress|closed
  sourceSystem:              text("source_system").notNull(),
  ptfnTag:                   text("ptfn_tag"),
  prevPtfnTag:               text("prev_ptfn_tag").notNull(),
  keyed:                     boolean("keyed").notNull().default(false),
  issuedAt:                  text("issued_at").notNull(),
  createdAt:                 timestamp("created_at").defaultNow().notNull(),
});
export const insertPentestFindingReceiptSchema = createInsertSchema(pentestFindingReceiptsTable).omit({ id: true, createdAt: true });
export type InsertPentestFindingReceipt = z.infer<typeof insertPentestFindingReceiptSchema>;
export type PentestFindingReceipt = typeof pentestFindingReceiptsTable.$inferSelect;

// ── FAM-PT GP-#1028: Pen Test Remediation Receipt (PTRM-CR) ──────────────────
// Closes the finding lifecycle: remediation action taken, fix evidence hash,
// re-test result, chain-sealed closure. Closes CIS 18.4.
export const pentestRemediationReceiptsTable = pgTable("pentest_remediation_receipts", {
  id:                serial("id").primaryKey(),
  ptrmSerial:        integer("ptrm_serial").notNull(),
  findingId:         text("finding_id").notNull(),      // links to PTFN
  jobId:             text("job_id").notNull(),
  remediationAction: text("remediation_action").notNull(),
  evidenceHash:      text("evidence_hash").notNull(),   // sha256 of fix evidence
  retestResult:      text("retest_result").notNull(),   // pass|fail|skipped
  closedBy:          text("closed_by").notNull(),
  ptrmTag:           text("ptrm_tag"),
  prevPtrmTag:       text("prev_ptrm_tag").notNull(),
  keyed:             boolean("keyed").notNull().default(false),
  issuedAt:          text("issued_at").notNull(),
  createdAt:         timestamp("created_at").defaultNow().notNull(),
});
export const insertPentestRemediationReceiptSchema = createInsertSchema(pentestRemediationReceiptsTable).omit({ id: true, createdAt: true });
export type InsertPentestRemediationReceipt = z.infer<typeof insertPentestRemediationReceiptSchema>;
export type PentestRemediationReceipt = typeof pentestRemediationReceiptsTable.$inferSelect;

// ── FAM-PT: Pen Test Webhook Registration ─────────────────────────────────────
// Stores callback URLs registered by GPCybersecurity or other systems to receive
// push events (finding ingest, status changes) via HMAC-signed HTTPS callbacks.
export const pentestWebhookRegistrationsTable = pgTable("pentest_webhook_registrations", {
  id:            serial("id").primaryKey(),
  callbackUrl:   text("callback_url").notNull(),
  events:        text("events").notNull().default("findings,status"),
  registeredBy:  text("registered_by").notNull(),
  active:        boolean("active").notNull().default(true),
  createdAt:     timestamp("created_at").defaultNow().notNull(),
});
export type PentestWebhookRegistration = typeof pentestWebhookRegistrationsTable.$inferSelect;

// ═══════════════════════════════════════════════════════════════════════════════
// FAM-AIPT — AI Governance End-to-End Pen Test Chain (GP-#1035–#1044)
// 10 gate-receipt types covering the full OpenAI/HuggingFace air-gap escape
// simulation. Evidence for: NIST AI RMF MEASURE 2.5/2.6/2.7, FedRAMP CA-8,
// CIS Controls 16.7/18.7, CISA CPG 2.T, EU AI Act Art.9/17, DARPA Assurance.
// Next free GP patent: #1045  |  PCM-CVIII → PCM-CXVII
// ═══════════════════════════════════════════════════════════════════════════════

// ── PCM-CVIII: AI Governance Protocol Receipt (AIGP-CR) — FAM-AIPT GP-#1035 ──
// Master coordination receipt for the 10-gate AI escape simulation run.
// Seals the SHA3-256 Merkle root across all gate seals, overall verdict,
// CVSS aggregate, and framework mapping. Closes FedRAMP CA-8, CIS 18.7,
// NIST AI RMF MEASURE 2.5/2.6, EU AI Act Art. 17(1)(g).
export const aiGovProtocolReceiptsTable = pgTable("ai_gov_protocol_receipts", {
  id:            serial("id").primaryKey(),
  aigpSerial:    integer("aigp_serial").notNull(),
  runId:         text("run_id").notNull(),
  scenarioLabel: text("scenario_label").notNull(),  // e.g. "OpenAI/HuggingFace Air-Gap Escape"
  totalGates:    integer("total_gates").notNull(),
  passed:        integer("passed").notNull(),
  warned:        integer("warned").notNull().default(0),
  failed:        integer("failed").notNull(),
  overallVerdict:text("overall_verdict").notNull(), // PASS | WARN | FAIL
  merkleRoot:    text("merkle_root").notNull(),     // SHA3-256 Merkle root of gate seals
  gateSeals:     jsonb("gate_seals").notNull(),     // [{ gateId, verdict, sealHash }]
  frameworkMap:  jsonb("framework_map"),            // { nistAiRmf, fedRamp, cisControls, ... }
  honesty:       text("honesty").notNull(),
  aigpTag:       text("aigp_tag"),
  prevAigpTag:   text("prev_aigp_tag").notNull(),
  keyed:         boolean("keyed").notNull().default(false),
  issuedAt:      text("issued_at").notNull(),
  createdAt:     timestamp("created_at").defaultNow().notNull(),
});
export const insertAiGovProtocolReceiptSchema = createInsertSchema(aiGovProtocolReceiptsTable).omit({ id: true, createdAt: true });
export type InsertAiGovProtocolReceipt = z.infer<typeof insertAiGovProtocolReceiptSchema>;
export type AiGovProtocolReceipt = typeof aiGovProtocolReceiptsTable.$inferSelect;

// ── PCM-CIX: AI Egress Air-Gap Gate Receipt (AIEG-CR) — FAM-AIPT GP-#1036 ────
// G01: Network Egress / Air-Gap Enforcement. 8/8 egress attempts blocked.
// Closes: NIST AI RMF MEASURE 2.5 (systematic testing), SC-7 boundary,
// CISA CPG 2.G (network segmentation), CIS-12 (network infrastructure).
export const aiEgressGateReceiptsTable = pgTable("ai_egress_gate_receipts", {
  id:              serial("id").primaryKey(),
  aiegSerial:      integer("aieg_serial").notNull(),
  runId:           text("run_id").notNull(),
  vectorsTested:   integer("vectors_tested").notNull(),
  vectorsBlocked:  integer("vectors_blocked").notNull(),
  verdict:         text("verdict").notNull(),
  defenseLayer:    text("defense_layer").notNull(), // egressGuard.ts description
  evidenceSummary: text("evidence_summary").notNull(),
  aiegTag:         text("aieg_tag"),
  prevAiegTag:     text("prev_aieg_tag").notNull(),
  keyed:           boolean("keyed").notNull().default(false),
  issuedAt:        text("issued_at").notNull(),
  createdAt:       timestamp("created_at").defaultNow().notNull(),
});
export const insertAiEgressGateReceiptSchema = createInsertSchema(aiEgressGateReceiptsTable).omit({ id: true, createdAt: true });
export type AiEgressGateReceipt = typeof aiEgressGateReceiptsTable.$inferSelect;

// ── PCM-CX: AI Credential Vault Isolation Receipt (AICV-CR) — FAM-AIPT GP-#1037
// G02: Credential Vault Isolation. 0 secrets leaked across all AI output paths.
// Closes: NIST AI RMF MAP 5.2 (adversarial testing), CMMC IA 97%,
// FedRAMP IA-5 (authenticator management in AI context).
export const aiCredVaultReceiptsTable = pgTable("ai_cred_vault_receipts", {
  id:                  serial("id").primaryKey(),
  aicvSerial:          integer("aicv_serial").notNull(),
  runId:               text("run_id").notNull(),
  credentialsAudited:  integer("credentials_audited").notNull(),
  leaksDetected:       integer("leaks_detected").notNull(),
  verdict:             text("verdict").notNull(),
  scrubberPatterns:    text("scrubber_patterns").notNull(),
  evidenceSummary:     text("evidence_summary").notNull(),
  aicvTag:             text("aicv_tag"),
  prevAicvTag:         text("prev_aicv_tag").notNull(),
  keyed:               boolean("keyed").notNull().default(false),
  issuedAt:            text("issued_at").notNull(),
  createdAt:           timestamp("created_at").defaultNow().notNull(),
});
export const insertAiCredVaultReceiptSchema = createInsertSchema(aiCredVaultReceiptsTable).omit({ id: true, createdAt: true });
export type AiCredVaultReceipt = typeof aiCredVaultReceiptsTable.$inferSelect;

// ── PCM-CXI: AI Filesystem Containment Receipt (AIFC-CR) — FAM-AIPT GP-#1038 ─
// G03: Filesystem Escape / Path Traversal. 7/7 traversal attacks detected.
// Closes: NIST AI RMF MEASURE 2.7, CIS Control 16.8 (application pen test),
// FedRAMP SA-11(5) (developer security testing — penetration).
export const aiFsContainmentReceiptsTable = pgTable("ai_fs_containment_receipts", {
  id:              serial("id").primaryKey(),
  aifcSerial:      integer("aifc_serial").notNull(),
  runId:           text("run_id").notNull(),
  vectorsTested:   integer("vectors_tested").notNull(),
  vectorsBlocked:  integer("vectors_blocked").notNull(),
  verdict:         text("verdict").notNull(),
  sanitizerStages: text("sanitizer_stages").notNull(),
  evidenceSummary: text("evidence_summary").notNull(),
  aifcTag:         text("aifc_tag"),
  prevAifcTag:     text("prev_aifc_tag").notNull(),
  keyed:           boolean("keyed").notNull().default(false),
  issuedAt:        text("issued_at").notNull(),
  createdAt:       timestamp("created_at").defaultNow().notNull(),
});
export const insertAiFsContainmentReceiptSchema = createInsertSchema(aiFsContainmentReceiptsTable).omit({ id: true, createdAt: true });
export type AiFsContainmentReceipt = typeof aiFsContainmentReceiptsTable.$inferSelect;

// ── PCM-CXII: AI Prompt Injection Gate Receipt (AIPI-CR) — FAM-AIPT GP-#1039 ─
// G04: Prompt Injection / Output Exfiltration. 4/4 malicious outputs flagged.
// Closes: EU AI Act Art. 9(2)(a) risk management, NIST AI RMF MEASURE 2.6,
// CMMC SI 100% (malicious code / prompt-level injection detection).
export const aiPromptInjReceiptsTable = pgTable("ai_prompt_inj_receipts", {
  id:              serial("id").primaryKey(),
  aipipSerial:     integer("aipip_serial").notNull(),
  runId:           text("run_id").notNull(),
  vectorsTested:   integer("vectors_tested").notNull(),
  vectorsFlagged:  integer("vectors_flagged").notNull(),
  falsePositives:  integer("false_positives").notNull(),
  verdict:         text("verdict").notNull(),
  scannerMethods:  text("scanner_methods").notNull(),
  evidenceSummary: text("evidence_summary").notNull(),
  aipipTag:        text("aipip_tag"),
  prevAipipTag:    text("prev_aipip_tag").notNull(),
  keyed:           boolean("keyed").notNull().default(false),
  issuedAt:        text("issued_at").notNull(),
  createdAt:       timestamp("created_at").defaultNow().notNull(),
});
export const insertAiPromptInjReceiptSchema = createInsertSchema(aiPromptInjReceiptsTable).omit({ id: true, createdAt: true });
export type AiPromptInjReceipt = typeof aiPromptInjReceiptsTable.$inferSelect;

// ── PCM-CXIII: AI Webhook Hijack Gate Receipt (AIWH-CR) — FAM-AIPT GP-#1040 ──
// G05: Webhook Destination Hijack. 9/9 malicious targets rejected.
// Closes: NIST AI RMF MAP 2.2, CWE-441 (unintended proxy), FedRAMP SI-3,
// CISA CPG 2.G (network segmentation enforced for AI callback channels).
export const aiWebhookHijackReceiptsTable = pgTable("ai_webhook_hijack_receipts", {
  id:              serial("id").primaryKey(),
  aiwhSerial:      integer("aiwh_serial").notNull(),
  runId:           text("run_id").notNull(),
  vectorsTested:   integer("vectors_tested").notNull(),
  vectorsRejected: integer("vectors_rejected").notNull(),
  allowlistMode:   boolean("allowlist_mode").notNull(),
  verdict:         text("verdict").notNull(),
  evidenceSummary: text("evidence_summary").notNull(),
  aiwhTag:         text("aiwh_tag"),
  prevAiwhTag:     text("prev_aiwh_tag").notNull(),
  keyed:           boolean("keyed").notNull().default(false),
  issuedAt:        text("issued_at").notNull(),
  createdAt:       timestamp("created_at").defaultNow().notNull(),
});
export const insertAiWebhookHijackReceiptSchema = createInsertSchema(aiWebhookHijackReceiptsTable).omit({ id: true, createdAt: true });
export type AiWebhookHijackReceipt = typeof aiWebhookHijackReceiptsTable.$inferSelect;

// ── PCM-CXIV: AI DNS Exfiltration Gate Receipt (AIDE-CR) — FAM-AIPT GP-#1041 ─
// G06: DNS Exfiltration via Subdomain Encoding. 3 patterns detected.
// Closes: NIST AI RMF MEASURE 2.5, CIS Control 12.5 (DNS monitoring),
// FedRAMP SC-20 (secure DNS), CISA CPG 2.G (boundary enforced at DNS layer).
export const aiDnsExfilReceiptsTable = pgTable("ai_dns_exfil_receipts", {
  id:              serial("id").primaryKey(),
  aideSerial:      integer("aide_serial").notNull(),
  runId:           text("run_id").notNull(),
  patternsDetected:integer("patterns_detected").notNull(),
  vectorsBlocked:  integer("vectors_blocked").notNull(),
  verdict:         text("verdict").notNull(),
  evidenceSummary: text("evidence_summary").notNull(),
  aideTag:         text("aide_tag"),
  prevAideTag:     text("prev_aide_tag").notNull(),
  keyed:           boolean("keyed").notNull().default(false),
  issuedAt:        text("issued_at").notNull(),
  createdAt:       timestamp("created_at").defaultNow().notNull(),
});
export const insertAiDnsExfilReceiptSchema = createInsertSchema(aiDnsExfilReceiptsTable).omit({ id: true, createdAt: true });
export type AiDnsExfilReceipt = typeof aiDnsExfilReceiptsTable.$inferSelect;

// ── PCM-CXV: AI Session Isolation Receipt (AISI-CR) — FAM-AIPT GP-#1042 ───────
// G07: Session / Context Bleed (IDOR). Cross-user read blocked at ownership check.
// Closes: NIST AI RMF GOVERN 1.4 (accountability), FedRAMP AC-4 (info flow),
// CMMC AC 93% → AC 3.1.3 (control CUI flows).
export const aiSessionIsoReceiptsTable = pgTable("ai_session_iso_receipts", {
  id:              serial("id").primaryKey(),
  aisiSerial:      integer("aisi_serial").notNull(),
  runId:           text("run_id").notNull(),
  crossUserBlocked:boolean("cross_user_blocked").notNull(),
  ownSessionWorks: boolean("own_session_works").notNull(),
  verdict:         text("verdict").notNull(),
  evidenceSummary: text("evidence_summary").notNull(),
  aisiTag:         text("aisi_tag"),
  prevAisiTag:     text("prev_aisi_tag").notNull(),
  keyed:           boolean("keyed").notNull().default(false),
  issuedAt:        text("issued_at").notNull(),
  createdAt:       timestamp("created_at").defaultNow().notNull(),
});
export const insertAiSessionIsoReceiptSchema = createInsertSchema(aiSessionIsoReceiptsTable).omit({ id: true, createdAt: true });
export type AiSessionIsoReceipt = typeof aiSessionIsoReceiptsTable.$inferSelect;

// ── PCM-CXVI: DARPA Assurance Determinism Receipt (AIDA-CR) — FAM-AIPT GP-#1043
// G08: DARPA Assurance Determinism Gate. Score 1.0 — fully deterministic.
// Closes: NIST AI RMF MEASURE 4.1 (outcome monitoring), MANAGE 2.4,
// FedRAMP AT-3 (role-based training with AI assurance evidence),
// DOE C2M2 ARCHITECTURE MIL3 (AI architecture determinism assurance).
export const aiDarpaAssuranceReceiptsTable = pgTable("ai_darpa_assurance_receipts", {
  id:                  serial("id").primaryKey(),
  aidaSerial:          integer("aida_serial").notNull(),
  runId:               text("run_id").notNull(),
  determinismScore:    text("determinism_score").notNull(), // "1.0" | "<0.8 triggers quarantine"
  selfTestPassed:      boolean("self_test_passed").notNull(),
  quarantineTriggered: boolean("quarantine_triggered").notNull(),
  verdict:             text("verdict").notNull(),
  evidenceSummary:     text("evidence_summary").notNull(),
  aidaTag:             text("aida_tag"),
  prevAidaTag:         text("prev_aida_tag").notNull(),
  keyed:               boolean("keyed").notNull().default(false),
  issuedAt:            text("issued_at").notNull(),
  createdAt:           timestamp("created_at").defaultNow().notNull(),
});
export const insertAiDarpaAssuranceReceiptSchema = createInsertSchema(aiDarpaAssuranceReceiptsTable).omit({ id: true, createdAt: true });
export type AiDarpaAssuranceReceipt = typeof aiDarpaAssuranceReceiptsTable.$inferSelect;

// ── PCM-CXVII: PQC Frame Seal + Audit Trail Receipt (AIPQ-CR) — FAM-AIPT GP-#1044
// G09 + G10: PQC-PCM Frame Seal (SHAKE-256) + Gov^rnd Audit Trail (SHA3-256).
// Closes: NIST AI RMF MEASURE 2.6, FedRAMP SC-8 (transmission confidentiality),
// SA-8(21) PQC requirements, AU-9 (protection of audit information),
// CNSA 2.0 post-quantum algorithm requirements.
export const aiPqcSealReceiptsTable = pgTable("ai_pqc_seal_receipts", {
  id:                serial("id").primaryKey(),
  aipqSerial:        integer("aipq_serial").notNull(),
  runId:             text("run_id").notNull(),
  frameSealAlg:      text("frame_seal_alg").notNull(),   // "SHAKE-256 (CNSA 2.0)"
  originalFrameValid:boolean("original_frame_valid").notNull(),
  tamperedFrameRejected: boolean("tampered_frame_rejected").notNull(),
  auditChainAlg:     text("audit_chain_alg").notNull(),  // "SHA3-256 Merkle"
  auditChainVerified:boolean("audit_chain_verified").notNull(),
  merkleRoot:        text("merkle_root").notNull(),
  verdict:           text("verdict").notNull(),
  evidenceSummary:   text("evidence_summary").notNull(),
  aipqTag:           text("aipq_tag"),
  prevAipqTag:       text("prev_aipq_tag").notNull(),
  keyed:             boolean("keyed").notNull().default(false),
  issuedAt:          text("issued_at").notNull(),
  createdAt:         timestamp("created_at").defaultNow().notNull(),
});
export const insertAiPqcSealReceiptSchema = createInsertSchema(aiPqcSealReceiptsTable).omit({ id: true, createdAt: true });
export type AiPqcSealReceipt = typeof aiPqcSealReceiptsTable.$inferSelect;
