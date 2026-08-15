import { pgTable, integer, text, timestamp, doublePrecision, boolean, serial } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { projectsTable } from "./projects"; // projectsTable maps to "qs_projects"

// ─── MARSAME Surveys ──────────────────────────────────────────────────────────
// MARSAME = Multi-Agency Radiation Survey and Assessment of Metallic and
// Environmentally Contaminated Sites (NUREG-1575 Supplement 1).
// Each survey covers a scope of equipment/materials being evaluated for release.

export const marsameSurveysTable = pgTable("marsame_surveys", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id),
  surveyName: text("survey_name").notNull(),
  surveyType: text("survey_type").notNull().default("equipment_release"), // equipment_release | material_release | combined
  siteDescription: text("site_description"),
  regulatoryFramework: text("regulatory_framework").notNull().default("nrc_rg186"),
  // nrc_rg186 = NRC Reg Guide 1.86  (historical, widely used for equipment)
  // doe_std5400 = DOE-STD-5400.5 (DOE facilities)
  // epa_marsame = EPA / NUREG-1575 Supp.1 dose-based DCGLs
  // nrc_10cfr20 = 10 CFR 20 Subpart E site-specific
  releaseScenario: text("release_scenario").notNull().default("unrestricted"),
  // unrestricted | restricted_industrial
  status: text("status").notNull().default("planning"),
  // planning | in_progress | complete | submitted
  totalItems: integer("total_items").notNull().default(0),
  passingItems: integer("passing_items").notNull().default(0),
  failingItems: integer("failing_items").notNull().default(0),
  pendingItems: integer("pending_items").notNull().default(0),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertMarsameSurveySchema = createInsertSchema(marsameSurveysTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertMarsameSurvey = z.infer<typeof insertMarsameSurveySchema>;
export type MarsameSurvey = typeof marsameSurveysTable.$inferSelect;

// ─── MARSAME Items ────────────────────────────────────────────────────────────
// Individual equipment or material items being surveyed for release.

export const marsameItemsTable = pgTable("marsame_items", {
  id: serial("id").primaryKey(),
  surveyId: integer("survey_id").notNull().references(() => marsameSurveysTable.id),
  itemName: text("item_name").notNull(),
  itemCategory: text("item_category").notNull().default("custom"),
  // bulldozer | excavator | forklift | pickup_truck | tire | hand_tool |
  // table_4x6 | drum_55gal | duct_segment | scrap_metal | custom
  material: text("material"),
  areaCm2: doublePrecision("area_cm2"),           // total surveyable surface area
  inaccessibleFraction: doublePrecision("inaccessible_fraction").notNull().default(0.15),
  volumetricConcern: boolean("volumetric_concern").notNull().default(false),
  categorization: text("categorization").notNull().default("impacted_class1"),
  // non_impacted | impacted_class1 | impacted_class2 | impacted_class3
  contaminationType: text("contamination_type").notNull().default("beta_gamma"),
  // beta_gamma | alpha | transuranic | mixed
  // Derived release limits (dpm/100cm²) — populated from regulatory framework
  // on item creation; can be overridden for site-specific DCGLs.
  fixedLimitAvg: doublePrecision("fixed_limit_avg"),    // average fixed limit
  fixedLimitMax: doublePrecision("fixed_limit_max"),    // max single reading limit
  removableLimitAvg: doublePrecision("removable_limit_avg"),
  removableLimitMax: doublePrecision("removable_limit_max"),
  releaseStatus: text("release_status").notNull().default("pending"),
  // pending | pass | fail | conditional | not_surveyed
  minScans: integer("min_scans").notNull().default(7),    // minimum direct scan readings required
  minSmears: integer("min_smears").notNull().default(5),  // minimum smear readings required
  actualScans: integer("actual_scans").notNull().default(0),
  actualSmears: integer("actual_smears").notNull().default(0),
  notes: text("notes"),
  tagId: text("tag_id"),   // equipment tag / serial number
  location: text("location"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertMarsameItemSchema = createInsertSchema(marsameItemsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertMarsameItem = z.infer<typeof insertMarsameItemSchema>;
export type MarsameItem = typeof marsameItemsTable.$inferSelect;

// ─── MARSAME Measurements ─────────────────────────────────────────────────────
// Individual surface contamination readings (scan or smear) on a specific item.

export const marsameMeasurementsTable = pgTable("marsame_measurements", {
  id: serial("id").primaryKey(),
  itemId: integer("item_id").notNull().references(() => marsameItemsTable.id),
  surveyId: integer("survey_id").notNull().references(() => marsameSurveysTable.id),
  measurementType: text("measurement_type").notNull(),
  // direct_scan | smear | lab_sample | in_situ_gamma
  scanOrSmear: text("scan_or_smear").notNull().default("scan"),
  // scan = direct/fixed contamination   smear = removable contamination
  value: doublePrecision("value").notNull(),       // dpm/100cm²
  unit: text("unit").notNull().default("dpm/100cm2"),
  backgroundValue: doublePrecision("background_value"),
  netValue: doublePrecision("net_value"),
  contaminationType: text("contamination_type").notNull().default("beta_gamma"),
  // beta_gamma | alpha | transuranic
  instrumentType: text("instrument_type"),
  locationRef: text("location_ref"),   // descriptive location on the item
  exceededFixed: boolean("exceeded_fixed").notNull().default(false),
  exceededRemovable: boolean("exceeded_removable").notNull().default(false),
  measuredAt: timestamp("measured_at").defaultNow().notNull(),
  measuredBy: text("measured_by"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertMarsameMeasurementSchema = createInsertSchema(marsameMeasurementsTable).omit({ id: true, createdAt: true, measuredAt: true });
export type InsertMarsameMeasurement = z.infer<typeof insertMarsameMeasurementSchema>;
export type MarsameMeasurement = typeof marsameMeasurementsTable.$inferSelect;

// ─── MARSAME NCR Events ───────────────────────────────────────────────────────
// Auto-triggered when a measurement exceeds fixed or removable release limits.

export const marsameNcrEventsTable = pgTable("marsame_ncr_events", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id),
  surveyId: integer("survey_id").notNull().references(() => marsameSurveysTable.id),
  itemId: integer("item_id").notNull().references(() => marsameItemsTable.id),
  measurementId: integer("measurement_id").notNull().references(() => marsameMeasurementsTable.id),
  breachType: text("breach_type").notNull(),  // "fixed" | "removable" | "both"
  measuredValue: doublePrecision("measured_value").notNull(),
  limitValue: doublePrecision("limit_value").notNull(),
  exceedanceFactor: doublePrecision("exceedance_factor").notNull(),
  itemName: text("item_name").notNull(),
  surveyName: text("survey_name").notNull(),
  status: text("status").notNull().default("open"), // open | acknowledged | resolved | waived
  acknowledgedBy: text("acknowledged_by"),
  acknowledgedAt: timestamp("acknowledged_at"),
  resolutionNotes: text("resolution_notes"),
  resolvedAt: timestamp("resolved_at"),
  autoTriggered: boolean("auto_triggered").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertMarsameNcrEventSchema = createInsertSchema(marsameNcrEventsTable).omit({ id: true, createdAt: true });
export type InsertMarsameNcrEvent = z.infer<typeof insertMarsameNcrEventSchema>;
export type MarsameNcrEvent = typeof marsameNcrEventsTable.$inferSelect;
