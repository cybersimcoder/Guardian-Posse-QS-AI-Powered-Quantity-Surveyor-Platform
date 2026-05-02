import { pgTable, integer, text, timestamp, doublePrecision, boolean, serial } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { projectsTable, photosTable } from "./projects";

export const marssimSurveysTable = pgTable("marssim_surveys", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id),
  surveyName: text("survey_name").notNull(),
  surveyType: text("survey_type").notNull().default("final_status"),
  siteDescription: text("site_description"),
  regulatoryFramework: text("regulatory_framework").notNull().default("epa_nirma"),
  releaseScenario: text("release_scenario").notNull().default("unrestricted"),
  dcglW: doublePrecision("dcgl_w"),
  dcglEmc: doublePrecision("dcgl_emc"),
  dcglUnit: text("dcgl_unit"),
  alphaValue: doublePrecision("alpha_value").notNull().default(0.05),
  betaValue: doublePrecision("beta_value").notNull().default(0.10),
  status: text("status").notNull().default("planning"),
  totalSurveyUnits: integer("total_survey_units").notNull().default(0),
  passingUnits: integer("passing_units").notNull().default(0),
  failingUnits: integer("failing_units").notNull().default(0),
  inconclusiveUnits: integer("inconclusive_units").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertMarssimSurveySchema = createInsertSchema(marssimSurveysTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertMarssimSurvey = z.infer<typeof insertMarssimSurveySchema>;
export type MarssimSurvey = typeof marssimSurveysTable.$inferSelect;

export const surveyUnitsTable = pgTable("marssim_survey_units", {
  id: serial("id").primaryKey(),
  surveyId: integer("survey_id").notNull().references(() => marssimSurveysTable.id),
  unitName: text("unit_name").notNull(),
  classification: text("classification").notNull().default("class_1"),
  unitType: text("unit_type").notNull().default("structure"),
  areaM2: doublePrecision("area_m2"),
  location: text("location"),
  minSampleCount: integer("min_sample_count").notNull().default(7),
  actualSampleCount: integer("actual_sample_count").notNull().default(0),
  scanCoverage: doublePrecision("scan_coverage"),
  status: text("status").notNull().default("planned"),
  testResult: text("test_result_json"),
  notes: text("notes"),
  isReferenceArea: boolean("is_reference_area").notNull().default(false),
  nuclideType: text("nuclide_type"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertSurveyUnitSchema = createInsertSchema(surveyUnitsTable).omit({ id: true, createdAt: true });
export type InsertSurveyUnit = z.infer<typeof insertSurveyUnitSchema>;
export type SurveyUnit = typeof surveyUnitsTable.$inferSelect;

export const radiationMeasurementsTable = pgTable("marssim_radiation_measurements", {
  id: serial("id").primaryKey(),
  surveyUnitId: integer("survey_unit_id").notNull().references(() => surveyUnitsTable.id),
  measurementType: text("measurement_type").notNull(),
  instrumentType: text("instrument_type"),
  value: doublePrecision("value").notNull(),
  unit: text("unit").notNull(),
  backgroundValue: doublePrecision("background_value"),
  netValue: doublePrecision("net_value"),
  locationX: doublePrecision("location_x"),
  locationY: doublePrecision("location_y"),
  depth: doublePrecision("depth"),
  scanOrSample: text("scan_or_sample").notNull().default("sample"),
  // Per-measurement radionuclide tag (e.g. "C-14", "H-3", "Co-60"). Nullable
  // for backward compatibility with rows seeded before Sweep 21 BATCH 5; new
  // POSTs are expected to populate this so multi-nuclide Sum-of-Fractions
  // (NUREG-1575 §4.4.2) can be computed correctly. When null, the SOF
  // computation falls back to the parent surveyUnit's `nuclideType` (treating
  // the row as belonging to the unit's primary nuclide).
  nuclideType: text("nuclide_type"),
  exceededDcglW: boolean("exceeded_dcgl_w").notNull().default(false),
  exceededDcglEmc: boolean("exceeded_dcgl_emc").notNull().default(false),
  photoId: integer("photo_id").references(() => photosTable.id),
  measuredAt: timestamp("measured_at").defaultNow().notNull(),
  measuredBy: text("measured_by"),
});

export const insertRadiationMeasurementSchema = createInsertSchema(radiationMeasurementsTable).omit({ id: true, measuredAt: true });
export type InsertRadiationMeasurement = z.infer<typeof insertRadiationMeasurementSchema>;
export type RadiationMeasurement = typeof radiationMeasurementsTable.$inferSelect;

export const stitchJobsTable = pgTable("stitch_jobs", {
  id: serial("id").primaryKey(),
  jobId: text("job_id").notNull().unique(),
  photoIds: text("photo_ids_json").notNull(),
  status: text("status").notNull().default("queued"),
  method: text("method").notNull().default("sequential"),
  resultPhotoId: integer("result_photo_id").references(() => photosTable.id),
  resultObjectPath: text("result_object_path"),
  overlapPct: doublePrecision("overlap_pct"),
  error: text("error"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
});

export const insertStitchJobSchema = createInsertSchema(stitchJobsTable).omit({ id: true, createdAt: true });
export type InsertStitchJob = z.infer<typeof insertStitchJobSchema>;
export type StitchJob = typeof stitchJobsTable.$inferSelect;

// ─── NCR (Non-Conformance Report) Auto-Triggered Events ───────────────────────
// Auto-created whenever a measurement exceeds DCGL_W or DCGL_EMC.
// The RP / QS must acknowledge and resolve each NCR.

export const ncrEventsTable = pgTable("marssim_ncr_events", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id),
  surveyId: integer("survey_id").notNull().references(() => marssimSurveysTable.id),
  surveyUnitId: integer("survey_unit_id").notNull().references(() => surveyUnitsTable.id),
  measurementId: integer("measurement_id").notNull().references(() => radiationMeasurementsTable.id),

  breachType: text("breach_type").notNull(),   // "dcgl_w" | "dcgl_emc" | "both"
  measuredValue: doublePrecision("measured_value").notNull(),
  limitValue: doublePrecision("limit_value").notNull(),   // The DCGL that was breached
  exceedanceFactor: doublePrecision("exceedance_factor").notNull(), // measuredValue / limitValue

  unitName: text("unit_name").notNull(),
  surveyName: text("survey_name").notNull(),

  status: text("status").notNull().default("open"),  // open | acknowledged | resolved | waived
  acknowledgedBy: text("acknowledged_by"),
  acknowledgedAt: timestamp("acknowledged_at"),
  resolutionNotes: text("resolution_notes"),
  resolvedAt: timestamp("resolved_at"),

  autoTriggered: boolean("auto_triggered").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertNcrEventSchema = createInsertSchema(ncrEventsTable).omit({ id: true, createdAt: true });
export type InsertNcrEvent = z.infer<typeof insertNcrEventSchema>;
export type NcrEvent = typeof ncrEventsTable.$inferSelect;

// ─── ALARA Worker Dose Records ────────────────────────────────────────────────
// Tracks individual radiation dose events for ALARA compliance.
// Annual occupational limit = 5,000 mrem (NRC 10 CFR 20.1201).
// ALARA target: keep dose ALARA; warning threshold at 500 mrem/quarter.

export const alaraDoseRecordsTable = pgTable("alara_dose_records", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id),
  surveyId: integer("survey_id").references(() => marssimSurveysTable.id),
  surveyUnitId: integer("survey_unit_id").references(() => surveyUnitsTable.id),

  workerName: text("worker_name").notNull(),
  workerId: text("worker_id"),                    // Badge / employee number
  activityType: text("activity_type").notNull(),  // scanning | sampling | decon | supervision | inspection

  doseRate: doublePrecision("dose_rate").notNull(),         // mrem/hr at the work location
  doseUnit: text("dose_unit").notNull().default("mrem/hr"),
  timeInAreaMinutes: doublePrecision("time_in_area_minutes").notNull(),
  calculatedDoseMrem: doublePrecision("calculated_dose_mrem").notNull(), // doseRate * time / 60

  ppeFactor: doublePrecision("ppe_factor").notNull().default(1.0),   // 0–1 dosimetry correction for shielding
  effectiveDoseMrem: doublePrecision("effective_dose_mrem").notNull(), // calculatedDose * ppeFactor

  entryDatetime: timestamp("entry_datetime").notNull(),
  exitDatetime: timestamp("exit_datetime"),

  loggedBy: text("logged_by").notNull(),    // RP / QS who entered this record
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertAlaraDoseRecordSchema = createInsertSchema(alaraDoseRecordsTable).omit({ id: true, createdAt: true });
export type InsertAlaraDoseRecord = z.infer<typeof insertAlaraDoseRecordSchema>;
export type AlaraDoseRecord = typeof alaraDoseRecordsTable.$inferSelect;

// ─── Field-Level Scan / Smear / Hot Zone Records ─────────────────────────────
// These are the portable survey data entry records captured during field work.
// They live at the project level and do NOT require a survey unit FK chain.

export const fieldScansTable = pgTable("marssim_field_scans", {
  id:           serial("id").primaryKey(),
  projectId:    integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  scanDate:     text("scan_date").notNull().default(""),
  building:     text("building").notNull().default(""),
  floor:        text("floor").notNull().default(""),
  room:         text("room").notNull().default(""),
  grid:         text("grid").notNull().default(""),
  surveyUnit:   text("survey_unit").notNull().default(""),
  surface:      text("surface").notNull().default(""),
  instrument:   text("instrument").notNull().default(""),
  serial:       text("serial").notNull().default(""),
  surveyor:     text("surveyor").notNull().default(""),
  calDate:      text("cal_date").notNull().default(""),
  bgCpm:        doublePrecision("bg_cpm").notNull().default(0),
  readingCpm:   doublePrecision("reading_cpm").notNull().default(0),
  areaCovered:  doublePrecision("area_covered").notNull().default(3),
  scanType:     text("scan_type").notNull().default("direct_scan"),
  elevated:     boolean("elevated").notNull().default(false),
  surveyClass:  text("survey_class").notNull().default("3"),
  unitType:     text("unit_type").notNull().default("general"),
  notes:        text("notes").notNull().default(""),
  createdAt:    timestamp("created_at").defaultNow().notNull(),
});

export const insertFieldScanSchema = createInsertSchema(fieldScansTable).omit({ id: true, createdAt: true });
export type InsertFieldScan = z.infer<typeof insertFieldScanSchema>;
export type FieldScan = typeof fieldScansTable.$inferSelect;

export const fieldSmearsTable = pgTable("marssim_field_smears", {
  id:           serial("id").primaryKey(),
  projectId:    integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  smearDate:    text("smear_date").notNull().default(""),
  building:     text("building").notNull().default(""),
  floor:        text("floor").notNull().default(""),
  room:         text("room").notNull().default(""),
  grid:         text("grid").notNull().default(""),
  surveyUnit:   text("survey_unit").notNull().default(""),
  surface:      text("surface").notNull().default(""),
  surveyor:     text("surveyor").notNull().default(""),
  calDate:      text("cal_date").notNull().default(""),
  bgDpm:        doublePrecision("bg_dpm").notNull().default(0),
  alphaDpm:     doublePrecision("alpha_dpm").notNull().default(0),
  betaDpm:      doublePrecision("beta_dpm").notNull().default(0),
  c14Dpm:       doublePrecision("c14_dpm").notNull().default(0),
  h3Dpm:        doublePrecision("h3_dpm").notNull().default(0),
  elevated:     boolean("elevated").notNull().default(false),
  surveyClass:  text("survey_class").notNull().default("3"),
  unitType:     text("unit_type").notNull().default("general"),
  lscBatch:     text("lsc_batch").notNull().default(""),
  notes:        text("notes").notNull().default(""),
  createdAt:    timestamp("created_at").defaultNow().notNull(),
});

export const insertFieldSmearSchema = createInsertSchema(fieldSmearsTable).omit({ id: true, createdAt: true });
export type InsertFieldSmear = z.infer<typeof insertFieldSmearSchema>;
export type FieldSmear = typeof fieldSmearsTable.$inferSelect;

export const hotZonesTable = pgTable("marssim_hot_zones", {
  id:           serial("id").primaryKey(),
  projectId:    integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  room:         text("room").notNull().default(""),
  building:     text("building").notNull().default(""),
  floor:        text("floor").notNull().default(""),
  grid:         text("grid").notNull().default(""),
  surveyUnit:   text("survey_unit").notNull().default(""),
  scanCpm:      doublePrecision("scan_cpm").notNull().default(0),
  bgCpm:        doublePrecision("bg_cpm").notNull().default(0),
  netCpm:       doublePrecision("net_cpm").notNull().default(0),
  smearC14:     doublePrecision("smear_c14").notNull().default(0),
  smearH3:      doublePrecision("smear_h3").notNull().default(0),
  dcglStatus:   text("dcgl_status").notNull().default("BELOW DCGL_W"),
  adjacent:     text("adjacent").notNull().default("[]"),
  action:       text("action").notNull().default(""),
  createdAt:    timestamp("created_at").defaultNow().notNull(),
  updatedAt:    timestamp("updated_at").defaultNow().notNull(),
});

export const insertHotZoneSchema = createInsertSchema(hotZonesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertHotZone = z.infer<typeof insertHotZoneSchema>;
export type HotZone = typeof hotZonesTable.$inferSelect;

// ─── Radiation Work Permits (RWP) ────────────────────────────────────────────
// NRC 10 CFR 20.1101 — ALARA work control mechanism.
// Each permit covers a defined task in a radiological area.

export const rwpPermitsTable = pgTable("marssim_rwp_permits", {
  id:                serial("id").primaryKey(),
  projectId:         integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  permitNumber:      text("permit_number").notNull(),
  workTitle:         text("work_title").notNull(),
  workLocation:      text("work_location").notNull(),
  surveyUnitRef:     text("survey_unit_ref"),
  hazardType:        text("hazard_type").notNull().default("radiological"),
  radiologicalHazards: text("radiological_hazards"),
  contaminationClass: text("contamination_class").notNull().default("Class 3"),
  ppe:               text("ppe").notNull().default(""),
  dosimeterRequired: boolean("dosimeter_required").notNull().default(true),
  doseRateLimitMremHr: doublePrecision("dose_rate_limit_mrem_hr"),
  doseLimitMrem:     doublePrecision("dose_limit_mrem"),
  issuedBy:          text("issued_by").notNull(),
  approvedBy:        text("approved_by"),
  workStartDate:     text("work_start_date"),
  workEndDate:       text("work_end_date"),
  workers:           text("workers"),
  status:            text("status").notNull().default("open"),
  closedBy:          text("closed_by"),
  closedAt:          timestamp("closed_at"),
  closureNotes:      text("closure_notes"),
  actualDoseMrem:    doublePrecision("actual_dose_mrem"),
  createdAt:         timestamp("created_at").defaultNow().notNull(),
  updatedAt:         timestamp("updated_at").defaultNow().notNull(),
});

export const insertRwpPermitSchema = createInsertSchema(rwpPermitsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertRwpPermit = z.infer<typeof insertRwpPermitSchema>;
export type RwpPermit = typeof rwpPermitsTable.$inferSelect;
