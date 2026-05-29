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
} from "@workspace/db/schema";
import { eq } from "drizzle-orm";

const HAS_DB = Boolean(process.env.DATABASE_URL);
const MARKER = `__ledger_smoke_${Date.now()}__`;

const createdContactIds: number[] = [];
const createdProjectIds: number[] = [];
const createdRpDocIds: number[] = [];
const createdMarssimSurveyIds: number[] = [];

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
});
