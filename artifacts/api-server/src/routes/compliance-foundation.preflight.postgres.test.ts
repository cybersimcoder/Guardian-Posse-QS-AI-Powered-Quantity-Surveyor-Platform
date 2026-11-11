import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { db, projectsTable, nuclearPilotSystemsTable, complianceFrameworkVersionsTable, complianceRequirementsTable,
  complianceApplicabilityDecisionsTable, compliancePoamItemsTable, complianceSubmittedEvidenceReferencesTable } from "@workspace/db";

const OWNER = "preflight-owner@example.test";
vi.mock("../middleware/security.js", async importOriginal => ({
  ...await importOriginal<Record<string, unknown>>(),
  requireAuth: (req: any, _res: any, next: any) => {
    req.verifiedEmail = req.headers["x-fixture-actor"] ?? "preflight-owner@example.test";
    req.verifiedIsAdmin = false;
    next();
  },
}));
import router from "./compliance-foundation.js";

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("preflight HTTP and canonical PostgreSQL rows", () => {
  let server: Server, base: string, pilotId: number, frameworkId: number;
  beforeAll(async () => {
    const [project] = await db.insert(projectsTable).values({ name: "preflight-disposable-only", ownerEmail: OWNER, status: "active" }).returning();
    const tenantId = `project:${project.id}`;
    const [pilot] = await db.insert(nuclearPilotSystemsTable).values({
      tenantId, projectId: project.id, systemName: "fixture", systemBoundary: "disposable test only", createdBy: OWNER,
    }).returning(); pilotId = pilot.id;
    const [framework] = await db.insert(complianceFrameworkVersionsTable).values({
      frameworkKey: `NRC_PREFLIGHT_FIXTURE_${project.id}`, frameworkName: "Fixture, not an NRC catalog", version: "fixture",
      publisher: "fixture", sourceUri: "https://example.test/fixture", sourceReference: "fixture-only",
    }).returning(); frameworkId = framework.id;
    const requirements = await db.insert(complianceRequirementsTable).values([1, 2].map(i => ({
      frameworkVersionId: frameworkId, controlKey: `FIXTURE-${i}`, title: `Fixture ${i}`,
      requirementText: "Not a regulatory requirement", sourceLocator: "fixture",
    }))).returning();
    const [applicability] = await db.insert(complianceApplicabilityDecisionsTable).values({
      tenantId, pilotSystemId: pilotId, requirementId: requirements[0].id, decision: "APPLICABLE",
      rationale: "Fixture test only", decidedBy: OWNER,
    }).returning();
    await db.insert(compliancePoamItemsTable).values({
      tenantId, applicabilityDecisionId: applicability.id, ownerActorId: OWNER, dueDate: new Date(),
      description: "Earlier still-open issue", status: "OPEN",
    });
    const [closure] = await db.insert(complianceSubmittedEvidenceReferencesTable).values({
      tenantId, pilotSystemId: pilotId, sourceSystem: "fixture", externalReference: "closure",
      assetUri: "fixture://closure", sha256: "d".repeat(64), observedAt: new Date(), submittedBy: OWNER,
    }).returning();
    await db.insert(compliancePoamItemsTable).values({
      tenantId, applicabilityDecisionId: applicability.id, ownerActorId: OWNER, dueDate: new Date(),
      description: "Later closed issue must not hide the open issue", status: "CLOSED",
      closureEvidenceReferenceId: closure.id, closedAt: new Date(), closedBy: OWNER,
    });
    const app = express(); app.use(express.json()); app.use("/api", router);
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/compliance-foundation/pilots/${pilotId}/status`;
  });
  afterAll(async () => { if (server) await new Promise<void>(resolve => server.close(() => resolve())); });
  it("returns the full catalog denominator and retains unmapped requirements", async () => {
    const response = await fetch(`${base}?frameworkVersionIds=${frameworkId}`);
    expect(response.status).toBe(200);
    const body = await response.json() as any;
    expect(body.requirements).toHaveLength(1);
    expect(body.preDecision.counts.catalogRequirements).toBe(2);
    expect(body.preDecision.reasons).toContain("MISSING_APPLICABILITY");
    expect(body.preDecision.decisionAdmission).toBe("NOT_AUTHORIZED");
  });
  it("does not let a newer closed POA&M conceal an older unresolved one", async () => {
    const body = await (await fetch(`${base}?frameworkVersionIds=${frameworkId}`)).json() as any;
    expect(body.requirements[0].poam.status).toBe("OPEN");
    expect(body.preDecision.reasons).toContain("UNRESOLVED_POAM");
  });
  it("does not credit an unselected or nonexistent framework", async () => {
    const noSelection = await (await fetch(base)).json() as any;
    expect(noSelection.preDecision.reasons).toContain("NO_CATALOG_SELECTED");
    const unknown = await (await fetch(`${base}?frameworkVersionIds=2147483647`)).json() as any;
    expect(unknown.preDecision.reasons).toContain("CATALOG_UNAVAILABLE");
  });
  it("does not disclose another owner's pilot preflight", async () => {
    const response = await fetch(`${base}?frameworkVersionIds=${frameworkId}`, { headers: { "x-fixture-actor": "outsider@example.test" } });
    expect(response.status).toBe(403);
    expect(await response.json()).not.toHaveProperty("preDecision");
  });
  it.each(["1,1", "0", "1,2,3,4,5,6,7,8,9", "1e3"])("rejects invalid selection %s", async selection => {
    expect((await fetch(`${base}?frameworkVersionIds=${selection}`)).status).toBe(400);
  });
});
