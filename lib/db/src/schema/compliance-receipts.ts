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
