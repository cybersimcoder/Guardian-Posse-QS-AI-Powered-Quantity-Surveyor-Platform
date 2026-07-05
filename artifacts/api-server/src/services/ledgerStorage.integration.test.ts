// ─── Multi-feature ledger storage smoke test ─────────────────────────────────
//
// The legal-verify integration suite proves the legal_verify_runs ledger can
// round-trip on a freshly-provisioned Postgres. This suite extends that same
// guarantee to the OTHER DB-backed feature ledgers — recruiting and qs — so a
// storage regression (a missing table/column on a fresh DB, a broken default,
// a typo in a CREATE TABLE) is caught in CI before it ships.
//
// It runs against the disposable Postgres booted by scripts/test-with-ephemeral-db.sh
// (which now drizzle-pushes the FULL schema before applying indexes). Every row
// written here is namespaced by a unique marker and deleted in afterAll, so the
// suite is self-cleaning and cannot pollute a real ledger. If DATABASE_URL is
// absent the whole suite skips rather than failing.

import { describe, it, expect, afterAll } from "vitest";
import { db } from "@workspace/db";
import {
  recruitingContactsTable,
  projectsTable,
  rpDocsTable,
  marssimSurveysTable,
  surveyUnitsTable,
  radiationMeasurementsTable,
  alaraDoseRecordsTable,
  fieldScansTable,
  fieldSmearsTable,
  hotZonesTable,
  rwpPermitsTable,
  ncrEventsTable,
  stitchJobsTable,
} from "@workspace/db/schema";
import { eq } from "drizzle-orm";

const HAS_DB = Boolean(process.env.DATABASE_URL);
const MARKER = `__ledger_smoke_${Date.now()}__`;

const createdContactIds: number[] = [];
const createdProjectIds: number[] = [];
const createdRpDocIds: number[] = [];
const createdMarssimSurveyIds: number[] = [];
const createdSurveyUnitIds: number[] = [];
const createdRadiationMeasurementIds: number[] = [];
const createdAlaraDoseRecordIds: number[] = [];
const createdFieldScanIds: number[] = [];
const createdFieldSmearIds: number[] = [];
const createdHotZoneIds: number[] = [];
const createdRwpPermitIds: number[] = [];
const createdNcrEventIds: number[] = [];
const createdStitchJobIds: number[] = [];

describe.skipIf(!HAS_DB)("feature ledger storage smoke (fresh DB)", () => {
  afterAll(async () => {
    for (const id of createdContactIds) {
      try {
        await db.delete(recruitingContactsTable).where(eq(recruitingContactsTable.id, id));
      } catch {
        // best-effort cleanup
      }
    }
    for (const id of createdRpDocIds) {
      try {
        await db.delete(rpDocsTable).where(eq(rpDocsTable.id, id));
      } catch {
        // best-effort cleanup
      }
    }
    for (const id of createdStitchJobIds) {
      try {
        await db.delete(stitchJobsTable).where(eq(stitchJobsTable.id, id));
      } catch {
        // best-effort cleanup
      }
    }
    // Children-before-parents FK ordering for the marssim_* record types:
    // ncr events -> radiation measurements -> survey units -> surveys,
    // and the project-level records (alara dose, field scans/smears, hot zones,
    // rwp permits) -> projects.
    for (const id of createdNcrEventIds) {
      try {
        await db.delete(ncrEventsTable).where(eq(ncrEventsTable.id, id));
      } catch {
        // best-effort cleanup
      }
    }
    for (const id of createdRadiationMeasurementIds) {
      try {
        await db.delete(radiationMeasurementsTable).where(eq(radiationMeasurementsTable.id, id));
      } catch {
        // best-effort cleanup
      }
    }
    for (const id of createdAlaraDoseRecordIds) {
      try {
        await db.delete(alaraDoseRecordsTable).where(eq(alaraDoseRecordsTable.id, id));
      } catch {
        // best-effort cleanup
      }
    }
    for (const id of createdSurveyUnitIds) {
      try {
        await db.delete(surveyUnitsTable).where(eq(surveyUnitsTable.id, id));
      } catch {
        // best-effort cleanup
      }
    }
    for (const id of createdFieldScanIds) {
      try {
        await db.delete(fieldScansTable).where(eq(fieldScansTable.id, id));
      } catch {
        // best-effort cleanup
      }
    }
    for (const id of createdFieldSmearIds) {
      try {
        await db.delete(fieldSmearsTable).where(eq(fieldSmearsTable.id, id));
      } catch {
        // best-effort cleanup
      }
    }
    for (const id of createdHotZoneIds) {
      try {
        await db.delete(hotZonesTable).where(eq(hotZonesTable.id, id));
      } catch {
        // best-effort cleanup
      }
    }
    for (const id of createdRwpPermitIds) {
      try {
        await db.delete(rwpPermitsTable).where(eq(rwpPermitsTable.id, id));
      } catch {
        // best-effort cleanup
      }
    }
    // marssim_surveys carries an FK to projects, so drop surveys before the
    // projects they hang off of.
    for (const id of createdMarssimSurveyIds) {
      try {
        await db.delete(marssimSurveysTable).where(eq(marssimSurveysTable.id, id));
      } catch {
        // best-effort cleanup
      }
    }
    for (const id of createdProjectIds) {
      try {
        await db.delete(projectsTable).where(eq(projectsTable.id, id));
      } catch {
        // best-effort cleanup
      }
    }
  });

  it("recruiting ledger: writes and reads back a contact with its column defaults", async () => {
    const [inserted] = await db
      .insert(recruitingContactsTable)
      .values({
        fullName: `${MARKER} Jane Recruit`,
        email: `${MARKER}@example.com`,
        source: "ledger_smoke",
      })
      .returning();

    expect(inserted).toBeTruthy();
    expect(inserted.id).toBeGreaterThan(0);
    createdContactIds.push(inserted.id);

    const [stored] = await db
      .select()
      .from(recruitingContactsTable)
      .where(eq(recruitingContactsTable.id, inserted.id));

    expect(stored).toBeTruthy();
    expect(stored.fullName).toBe(`${MARKER} Jane Recruit`);
    expect(stored.email).toBe(`${MARKER}@example.com`);
    // Column defaults provisioned by the schema must materialize on a fresh DB.
    expect(stored.emailStatus).toBe("unknown");
    expect(stored.phoneStatus).toBe("unknown");
    expect(stored.dncListed).toBe(false);
    expect(stored.dataCountry).toBe("US");
    expect(stored.createdAt).toBeInstanceOf(Date);
  });

  it("qs ledger: writes and reads back a project with its column defaults", async () => {
    const [inserted] = await db
      .insert(projectsTable)
      .values({
        name: `${MARKER} Decommissioning Project`,
        clientName: `${MARKER} Client`,
        ownerEmail: `${MARKER}@example.com`,
      })
      .returning();

    expect(inserted).toBeTruthy();
    expect(inserted.id).toBeGreaterThan(0);
    createdProjectIds.push(inserted.id);

    const [stored] = await db
      .select()
      .from(projectsTable)
      .where(eq(projectsTable.id, inserted.id));

    expect(stored).toBeTruthy();
    expect(stored.name).toBe(`${MARKER} Decommissioning Project`);
    expect(stored.clientName).toBe(`${MARKER} Client`);
    // Column defaults provisioned by the schema must materialize on a fresh DB.
    expect(stored.status).toBe("active");
    expect(stored.overallCompletion).toBe(0);
    expect(stored.createdAt).toBeInstanceOf(Date);
  });

  it("rp corpus ledger: writes and reads back a doc with its column defaults", async () => {
    const [inserted] = await db
      .insert(rpDocsTable)
      .values({
        slug: `${MARKER}-lanl-p121`,
        title: `${MARKER} Radiation Protection Manual`,
      })
      .returning();

    expect(inserted).toBeTruthy();
    expect(inserted.id).toBeGreaterThan(0);
    createdRpDocIds.push(inserted.id);

    const [stored] = await db
      .select()
      .from(rpDocsTable)
      .where(eq(rpDocsTable.id, inserted.id));

    expect(stored).toBeTruthy();
    expect(stored.slug).toBe(`${MARKER}-lanl-p121`);
    expect(stored.title).toBe(`${MARKER} Radiation Protection Manual`);
    // Column default provisioned by the schema must materialize on a fresh DB.
    expect(stored.ingestedAt).toBeInstanceOf(Date);
  });

  it("marssim ledger: writes and reads back a survey with its column defaults", async () => {
    // marssim_surveys requires a parent project (FK), so provision one first.
    const [project] = await db
      .insert(projectsTable)
      .values({
        name: `${MARKER} MARSSIM Project`,
        clientName: `${MARKER} Client`,
        ownerEmail: `${MARKER}@example.com`,
      })
      .returning();
    createdProjectIds.push(project.id);

    const [inserted] = await db
      .insert(marssimSurveysTable)
      .values({
        projectId: project.id,
        surveyName: `${MARKER} Final Status Survey`,
      })
      .returning();

    expect(inserted).toBeTruthy();
    expect(inserted.id).toBeGreaterThan(0);
    createdMarssimSurveyIds.push(inserted.id);

    const [stored] = await db
      .select()
      .from(marssimSurveysTable)
      .where(eq(marssimSurveysTable.id, inserted.id));

    expect(stored).toBeTruthy();
    expect(stored.surveyName).toBe(`${MARKER} Final Status Survey`);
    expect(stored.projectId).toBe(project.id);
    // Column defaults provisioned by the schema must materialize on a fresh DB.
    expect(stored.surveyType).toBe("final_status");
    expect(stored.regulatoryFramework).toBe("epa_nirma");
    expect(stored.releaseScenario).toBe("unrestricted");
    expect(stored.alphaValue).toBe(0.05);
    expect(stored.betaValue).toBe(0.1);
    expect(stored.status).toBe("planning");
    expect(stored.totalSurveyUnits).toBe(0);
    expect(stored.createdAt).toBeInstanceOf(Date);
    expect(stored.updatedAt).toBeInstanceOf(Date);
  });

  it("marssim ledger: writes and reads back a survey unit + radiation measurement with their defaults", async () => {
    // FK chain: project -> survey -> survey_unit -> radiation_measurement.
    const [project] = await db
      .insert(projectsTable)
      .values({
        name: `${MARKER} Survey Unit Project`,
        clientName: `${MARKER} Client`,
        ownerEmail: `${MARKER}@example.com`,
      })
      .returning();
    createdProjectIds.push(project.id);

    const [survey] = await db
      .insert(marssimSurveysTable)
      .values({
        projectId: project.id,
        surveyName: `${MARKER} FSS for Units`,
      })
      .returning();
    createdMarssimSurveyIds.push(survey.id);

    const [unit] = await db
      .insert(surveyUnitsTable)
      .values({
        surveyId: survey.id,
        unitName: `${MARKER} Survey Unit A`,
      })
      .returning();

    expect(unit).toBeTruthy();
    expect(unit.id).toBeGreaterThan(0);
    createdSurveyUnitIds.push(unit.id);

    const [storedUnit] = await db
      .select()
      .from(surveyUnitsTable)
      .where(eq(surveyUnitsTable.id, unit.id));

    expect(storedUnit).toBeTruthy();
    expect(storedUnit.unitName).toBe(`${MARKER} Survey Unit A`);
    expect(storedUnit.surveyId).toBe(survey.id);
    // Column defaults provisioned by the schema must materialize on a fresh DB.
    expect(storedUnit.classification).toBe("class_1");
    expect(storedUnit.unitType).toBe("structure");
    expect(storedUnit.minSampleCount).toBe(7);
    expect(storedUnit.actualSampleCount).toBe(0);
    expect(storedUnit.status).toBe("planned");
    expect(storedUnit.isReferenceArea).toBe(false);
    expect(storedUnit.createdAt).toBeInstanceOf(Date);

    const [measurement] = await db
      .insert(radiationMeasurementsTable)
      .values({
        surveyUnitId: unit.id,
        measurementType: "gross_activity",
        value: 1234.5,
        unit: "dpm/100cm2",
      })
      .returning();

    expect(measurement).toBeTruthy();
    expect(measurement.id).toBeGreaterThan(0);
    createdRadiationMeasurementIds.push(measurement.id);

    const [storedMeasurement] = await db
      .select()
      .from(radiationMeasurementsTable)
      .where(eq(radiationMeasurementsTable.id, measurement.id));

    expect(storedMeasurement).toBeTruthy();
    expect(storedMeasurement.surveyUnitId).toBe(unit.id);
    expect(storedMeasurement.measurementType).toBe("gross_activity");
    expect(storedMeasurement.value).toBe(1234.5);
    expect(storedMeasurement.unit).toBe("dpm/100cm2");
    // Column defaults provisioned by the schema must materialize on a fresh DB.
    expect(storedMeasurement.scanOrSample).toBe("sample");
    expect(storedMeasurement.exceededDcglW).toBe(false);
    expect(storedMeasurement.exceededDcglEmc).toBe(false);
    expect(storedMeasurement.measuredAt).toBeInstanceOf(Date);
  });

  it("alara ledger: writes and reads back a dose record with its column defaults", async () => {
    const [project] = await db
      .insert(projectsTable)
      .values({
        name: `${MARKER} ALARA Project`,
        clientName: `${MARKER} Client`,
        ownerEmail: `${MARKER}@example.com`,
      })
      .returning();
    createdProjectIds.push(project.id);

    const entry = new Date();
    const [inserted] = await db
      .insert(alaraDoseRecordsTable)
      .values({
        projectId: project.id,
        workerName: `${MARKER} Worker`,
        activityType: "scanning",
        doseRate: 12.5,
        timeInAreaMinutes: 30,
        calculatedDoseMrem: 6.25,
        effectiveDoseMrem: 6.25,
        entryDatetime: entry,
        loggedBy: `${MARKER} RP`,
      })
      .returning();

    expect(inserted).toBeTruthy();
    expect(inserted.id).toBeGreaterThan(0);
    createdAlaraDoseRecordIds.push(inserted.id);

    const [stored] = await db
      .select()
      .from(alaraDoseRecordsTable)
      .where(eq(alaraDoseRecordsTable.id, inserted.id));

    expect(stored).toBeTruthy();
    expect(stored.projectId).toBe(project.id);
    expect(stored.workerName).toBe(`${MARKER} Worker`);
    expect(stored.activityType).toBe("scanning");
    expect(stored.calculatedDoseMrem).toBe(6.25);
    // Column defaults provisioned by the schema must materialize on a fresh DB.
    expect(stored.doseUnit).toBe("mrem/hr");
    expect(stored.ppeFactor).toBe(1.0);
    expect(stored.entryDatetime).toBeInstanceOf(Date);
    expect(stored.createdAt).toBeInstanceOf(Date);
  });

  it("marssim ledger: writes and reads back a field scan with its column defaults", async () => {
    const [project] = await db
      .insert(projectsTable)
      .values({
        name: `${MARKER} Field Scan Project`,
        clientName: `${MARKER} Client`,
        ownerEmail: `${MARKER}@example.com`,
      })
      .returning();
    createdProjectIds.push(project.id);

    const [inserted] = await db
      .insert(fieldScansTable)
      .values({
        projectId: project.id,
        room: `${MARKER} Room 101`,
      })
      .returning();

    expect(inserted).toBeTruthy();
    expect(inserted.id).toBeGreaterThan(0);
    createdFieldScanIds.push(inserted.id);

    const [stored] = await db
      .select()
      .from(fieldScansTable)
      .where(eq(fieldScansTable.id, inserted.id));

    expect(stored).toBeTruthy();
    expect(stored.projectId).toBe(project.id);
    expect(stored.room).toBe(`${MARKER} Room 101`);
    // Column defaults provisioned by the schema must materialize on a fresh DB.
    expect(stored.bgCpm).toBe(0);
    expect(stored.readingCpm).toBe(0);
    expect(stored.areaCovered).toBe(3);
    expect(stored.scanType).toBe("direct_scan");
    expect(stored.elevated).toBe(false);
    expect(stored.surveyClass).toBe("3");
    expect(stored.unitType).toBe("general");
    expect(stored.createdAt).toBeInstanceOf(Date);
  });

  it("marssim ledger: writes and reads back a field smear with its column defaults", async () => {
    const [project] = await db
      .insert(projectsTable)
      .values({
        name: `${MARKER} Field Smear Project`,
        clientName: `${MARKER} Client`,
        ownerEmail: `${MARKER}@example.com`,
      })
      .returning();
    createdProjectIds.push(project.id);

    const [inserted] = await db
      .insert(fieldSmearsTable)
      .values({
        projectId: project.id,
        room: `${MARKER} Room 202`,
      })
      .returning();

    expect(inserted).toBeTruthy();
    expect(inserted.id).toBeGreaterThan(0);
    createdFieldSmearIds.push(inserted.id);

    const [stored] = await db
      .select()
      .from(fieldSmearsTable)
      .where(eq(fieldSmearsTable.id, inserted.id));

    expect(stored).toBeTruthy();
    expect(stored.projectId).toBe(project.id);
    expect(stored.room).toBe(`${MARKER} Room 202`);
    // Column defaults provisioned by the schema must materialize on a fresh DB.
    expect(stored.bgDpm).toBe(0);
    expect(stored.alphaDpm).toBe(0);
    expect(stored.betaDpm).toBe(0);
    expect(stored.elevated).toBe(false);
    expect(stored.surveyClass).toBe("3");
    expect(stored.unitType).toBe("general");
    expect(stored.createdAt).toBeInstanceOf(Date);
  });

  it("marssim ledger: writes and reads back a hot zone with its column defaults", async () => {
    const [project] = await db
      .insert(projectsTable)
      .values({
        name: `${MARKER} Hot Zone Project`,
        clientName: `${MARKER} Client`,
        ownerEmail: `${MARKER}@example.com`,
      })
      .returning();
    createdProjectIds.push(project.id);

    const [inserted] = await db
      .insert(hotZonesTable)
      .values({
        projectId: project.id,
        room: `${MARKER} Hot Room`,
      })
      .returning();

    expect(inserted).toBeTruthy();
    expect(inserted.id).toBeGreaterThan(0);
    createdHotZoneIds.push(inserted.id);

    const [stored] = await db
      .select()
      .from(hotZonesTable)
      .where(eq(hotZonesTable.id, inserted.id));

    expect(stored).toBeTruthy();
    expect(stored.projectId).toBe(project.id);
    expect(stored.room).toBe(`${MARKER} Hot Room`);
    // Column defaults provisioned by the schema must materialize on a fresh DB.
    expect(stored.scanCpm).toBe(0);
    expect(stored.bgCpm).toBe(0);
    expect(stored.netCpm).toBe(0);
    expect(stored.dcglStatus).toBe("BELOW DCGL_W");
    expect(stored.adjacent).toBe("[]");
    expect(stored.createdAt).toBeInstanceOf(Date);
    expect(stored.updatedAt).toBeInstanceOf(Date);
  });

  it("marssim ledger: writes and reads back an RWP permit with its column defaults", async () => {
    const [project] = await db
      .insert(projectsTable)
      .values({
        name: `${MARKER} RWP Project`,
        clientName: `${MARKER} Client`,
        ownerEmail: `${MARKER}@example.com`,
      })
      .returning();
    createdProjectIds.push(project.id);

    const [inserted] = await db
      .insert(rwpPermitsTable)
      .values({
        projectId: project.id,
        permitNumber: `${MARKER}-RWP-001`,
        workTitle: `${MARKER} Decon Task`,
        workLocation: `${MARKER} Cell 5`,
        issuedBy: `${MARKER} RP`,
      })
      .returning();

    expect(inserted).toBeTruthy();
    expect(inserted.id).toBeGreaterThan(0);
    createdRwpPermitIds.push(inserted.id);

    const [stored] = await db
      .select()
      .from(rwpPermitsTable)
      .where(eq(rwpPermitsTable.id, inserted.id));

    expect(stored).toBeTruthy();
    expect(stored.projectId).toBe(project.id);
    expect(stored.permitNumber).toBe(`${MARKER}-RWP-001`);
    expect(stored.workTitle).toBe(`${MARKER} Decon Task`);
    // Column defaults provisioned by the schema must materialize on a fresh DB.
    expect(stored.hazardType).toBe("radiological");
    expect(stored.contaminationClass).toBe("Class 3");
    expect(stored.dosimeterRequired).toBe(true);
    expect(stored.status).toBe("open");
    expect(stored.createdAt).toBeInstanceOf(Date);
    expect(stored.updatedAt).toBeInstanceOf(Date);
  });

  it("marssim ledger: writes and reads back an NCR event with its column defaults", async () => {
    // FK chain: project -> survey -> survey_unit -> radiation_measurement -> ncr_event.
    const [project] = await db
      .insert(projectsTable)
      .values({
        name: `${MARKER} NCR Project`,
        clientName: `${MARKER} Client`,
        ownerEmail: `${MARKER}@example.com`,
      })
      .returning();
    createdProjectIds.push(project.id);

    const [survey] = await db
      .insert(marssimSurveysTable)
      .values({
        projectId: project.id,
        surveyName: `${MARKER} NCR Survey`,
      })
      .returning();
    createdMarssimSurveyIds.push(survey.id);

    const [unit] = await db
      .insert(surveyUnitsTable)
      .values({
        surveyId: survey.id,
        unitName: `${MARKER} NCR Unit`,
      })
      .returning();
    createdSurveyUnitIds.push(unit.id);

    const [measurement] = await db
      .insert(radiationMeasurementsTable)
      .values({
        surveyUnitId: unit.id,
        measurementType: "gross_activity",
        value: 9999.9,
        unit: "dpm/100cm2",
      })
      .returning();
    createdRadiationMeasurementIds.push(measurement.id);

    const [inserted] = await db
      .insert(ncrEventsTable)
      .values({
        projectId: project.id,
        surveyId: survey.id,
        surveyUnitId: unit.id,
        measurementId: measurement.id,
        breachType: "dcgl_w",
        measuredValue: 9999.9,
        limitValue: 5000.0,
        exceedanceFactor: 1.9998,
        unitName: `${MARKER} NCR Unit`,
        surveyName: `${MARKER} NCR Survey`,
      })
      .returning();

    expect(inserted).toBeTruthy();
    expect(inserted.id).toBeGreaterThan(0);
    createdNcrEventIds.push(inserted.id);

    const [stored] = await db
      .select()
      .from(ncrEventsTable)
      .where(eq(ncrEventsTable.id, inserted.id));

    expect(stored).toBeTruthy();
    expect(stored.projectId).toBe(project.id);
    expect(stored.surveyId).toBe(survey.id);
    expect(stored.surveyUnitId).toBe(unit.id);
    expect(stored.measurementId).toBe(measurement.id);
    expect(stored.breachType).toBe("dcgl_w");
    expect(stored.measuredValue).toBe(9999.9);
    expect(stored.limitValue).toBe(5000.0);
    expect(stored.unitName).toBe(`${MARKER} NCR Unit`);
    expect(stored.surveyName).toBe(`${MARKER} NCR Survey`);
    // Column defaults provisioned by the schema must materialize on a fresh DB.
    expect(stored.status).toBe("open");
    expect(stored.autoTriggered).toBe(true);
    expect(stored.createdAt).toBeInstanceOf(Date);
  });

  it("stitch jobs ledger: writes and reads back a stitch job with its column defaults", async () => {
    const jobId = `${MARKER}-stitch-001`;
    const photoIds = JSON.stringify([1, 2, 3]);

    const [inserted] = await db
      .insert(stitchJobsTable)
      .values({
        jobId,
        photoIds,
      })
      .returning();

    expect(inserted).toBeTruthy();
    expect(inserted.id).toBeGreaterThan(0);
    createdStitchJobIds.push(inserted.id);

    const [stored] = await db
      .select()
      .from(stitchJobsTable)
      .where(eq(stitchJobsTable.id, inserted.id));

    expect(stored).toBeTruthy();
    expect(stored.jobId).toBe(jobId);
    expect(stored.photoIds).toBe(photoIds);
    // Column defaults provisioned by the schema must materialize on a fresh DB.
    expect(stored.status).toBe("queued");
    expect(stored.method).toBe("sequential");
    expect(stored.createdAt).toBeInstanceOf(Date);
    // Optional columns not provided must be null.
    expect(stored.resultPhotoId).toBeNull();
    expect(stored.resultObjectPath).toBeNull();
    expect(stored.error).toBeNull();
    expect(stored.completedAt).toBeNull();
  });
});
