import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { and, eq } from "drizzle-orm";
import { db, projectsTable, cmConfigItemsTable, nuclearPilotSystemsTable, complianceFrameworkVersionsTable,
  complianceRequirementsTable, complianceApplicabilityDecisionsTable, cmmcEvidenceArtifactsTable,
  complianceBrokerProposalsTable } from "@workspace/db";

const OWNER = "collector-owner@example.test", REVIEWER = "collector-reviewer@example.test";
vi.mock("../services/gpRelayReadClient.js", async original => ({
  ...await original<Record<string, unknown>>(),
  readGpService: vi.fn(async () => ({ ok: false, status: 503, body: {
    error: "gp_relay_receiver_upgrade_required", origin: "configuration",
    endpoint: "security-capabilities", readOnly: true,
  } })),
}));
vi.mock("../middleware/security.js", async original => ({
  ...await original<Record<string, unknown>>(),
  requireAuth: (req: any, res: any, next: any) => {
    if (!req.headers["x-fixture-actor"]) return res.status(401).json({ error: "auth_required" });
    req.verifiedEmail = req.headers["x-fixture-actor"];
    req.verifiedIsAdmin = req.verifiedEmail === REVIEWER || req.headers["x-fixture-admin"] === "1";
    next();
  },
}));
import router from "./nuclear-evidence-broker.js";

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("collection qualification against disposable canonical records", () => {
  let server: Server, base: string, projectId: number, pilotSystemId: number, requirementId: number, secondRequirementId: number;
  let input: Record<string, unknown>;
  const post = (path: string, value: unknown, actor = OWNER) => fetch(`${base}${path}`, {
    method: "POST", headers: { "content-type": "application/json", "x-fixture-actor": actor }, body: JSON.stringify(value),
  });
  const list = (view: string, actor = OWNER) => fetch(`${base}/projects/${projectId}/proposals${view}`, {
    headers: { "x-fixture-actor": actor },
  });
  beforeAll(async () => {
    const [project] = await db.insert(projectsTable).values({ name: "Disposable collection qualification", ownerEmail: OWNER }).returning();
    projectId = project.id;
    const tenantId = `project:${projectId}`;
    const [asset] = await db.insert(cmConfigItemsTable).values({
      projectId, ciNumber: "FIXTURE-001", ciType: "software", title: "Disposable fixture only", ownerEmail: OWNER,
    }).returning();
    const [pilot] = await db.insert(nuclearPilotSystemsTable).values({
      tenantId, projectId, systemName: "Fixture SpiderClaw pilot", systemBoundary: "Disposable only, not a real host", createdBy: OWNER,
    }).returning(); pilotSystemId = pilot.id;
    const frameworks = await db.insert(complianceFrameworkVersionsTable).values([1, 2].map(i => ({
      frameworkKey: `COLLECTION_FIXTURE_${projectId}_${i}`, frameworkName: "Not a regulatory catalog", version: `fixture-${i}`,
      publisher: "fixture", sourceUri: "https://example.test/fixture", sourceReference: "fixture only",
    }))).returning();
    const requirements = await db.insert(complianceRequirementsTable).values(frameworks.map(f => ({
      frameworkVersionId: f.id, controlKey: "FIXTURE-AC-1", title: "Fixture only", requirementText: "Not a real requirement", sourceLocator: "fixture",
    }))).returning();
    requirementId = requirements[0].id; secondRequirementId = requirements[1].id;
    await db.insert(complianceApplicabilityDecisionsTable).values([requirementId, secondRequirementId].map(id => ({
      tenantId, pilotSystemId, requirementId: id, decision: "APPLICABLE", rationale: "Disposable test only", decidedBy: OWNER,
    })));
    await db.insert(cmmcEvidenceArtifactsTable).values({
      id: "collection-fixture-record", projectId, ownerEmail: OWNER, sourceType: "collector", sourceRecordId: "fixture-run",
      originalFilename: "fixture.json", mimeType: "application/json", sha256: "a".repeat(64),
      objectPath: "fixture-only/no-real-object", objectGeneration: "fixture-generation",
    });
    input = { projectId, pilotSystemId, requirementId, system: pilot.systemName, asset: `cm-ci:${asset.id}`,
      controlCandidate: "FIXTURE-AC-1", sourceClass: "cmmc-collector", sourceRecord: "collection-fixture-record" };
    const app = express(); app.use(express.json());
    app.use("/api", router); server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/nuclear-evidence-broker`;
  });
  afterAll(async () => { if (server) await new Promise<void>(resolve => server.close(() => resolve())); });

  it("requires authentication", async () => {
    expect((await fetch(`${base}/qualify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) })).status).toBe(401);
  });
  it("requires project authorization before receiver qualification or history access", async () => {
    const path = `/projects/${projectId}/receiver/qualification`;
    expect((await fetch(`${base}${path}`)).status).toBe(401);
    expect((await post(path, {}, "outsider@example.test")).status).toBe(403);
    expect((await fetch(`${base}${path}`, { headers: { "x-fixture-actor": "outsider@example.test" } })).status).toBe(403);
    expect((await post(path, { receiverUrl: "https://attacker.example" })).status).toBe(400);
    expect((await post("/projects/2147483648/receiver/qualification", {})).status).toBe(400);
  });
  it("retains and reloads an honest blocked receiver qualification without admitting evidence", async () => {
    const path = `/projects/${projectId}/receiver/qualification`;
    const get = () => fetch(`${base}${path}`, { headers: { "x-fixture-actor": OWNER } });
    expect(await (await get()).json()).toEqual({ qualification: null, receiptId: null });
    const response = await post(path, {});
    expect(response.status).toBe(200);
    const retained = await response.json() as any;
    expect(retained.receiptId).toBeGreaterThan(0);
    expect(retained.qualification).toMatchObject({ projectId, state: "BLOCKED", qualified: false,
      evidenceShared: false, decisionAdmission: "NOT_AUTHORIZED" });
    expect(await (await get()).json()).toEqual(retained);
  });
  it("checks canonical references without claiming byte or host verification or persisting a proposal", async () => {
    const response = await post("/qualify", input); expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      state: "READY_TO_SUBMIT", sourceSha256: "a".repeat(64), independentAcceptance: "NOT_ACCEPTED",
      byteLevelVerification: "NOT_ESTABLISHED_BY_THIS_CHECK", nativeExecutionAttestation: "NOT_ESTABLISHED_BY_THIS_CHECK",
      mathematicalQualification: "NOT_EVALUATED", decisionAdmission: "NOT_AUTHORIZED", certification: false,
    });
    expect((await (await list("?view=mine")).json() as any).proposals).toEqual([]);
  });
  it("rejects client assertions of verified status and unknown source labels", async () => {
    expect((await post("/qualify", { ...input, verified: true })).status).toBe(400);
    expect((await post("/qualify", { ...input, sourceClass: "spiderclaw-verified" })).status).toBe(400);
  });
  it("requires exact canonical IDs when catalog controls overlap", async () => {
    const { requirementId: _omitted, ...ambiguous } = input;
    expect((await post("/qualify", ambiguous)).status).toBe(400);
    expect((await post("/proposals", ambiguous)).status).toBe(400);
  });
  it("blocks nonexistent, wrong-project and manual source references", async () => {
    const body = await (await post("/qualify", { ...input, sourceRecord: "not-a-retained-artifact" })).json() as any;
    expect(body).toMatchObject({ state: "BLOCKED", sourceSha256: null });
    expect((await post("/qualify", { ...input, asset: "cm-ci:2147483647" })).status).toBe(400);
    expect((await post("/qualify", input, "outsider@example.test")).status).toBe(403);
  });
  it("rechecks source changes at submission rather than trusting an earlier successful check", async () => {
    await db.update(cmmcEvidenceArtifactsTable).set({ objectGeneration: null }).where(eq(cmmcEvidenceArtifactsTable.id, String(input.sourceRecord)));
    expect((await post("/proposals", input)).status).toBe(400);
    expect((await (await list("?view=mine")).json() as any).proposals).toEqual([]);
    await db.update(cmmcEvidenceArtifactsTable).set({ objectGeneration: "fixture-generation" }).where(eq(cmmcEvidenceArtifactsTable.id, String(input.sourceRecord)));
  });
  it("persists pending submissions, preserves exact catalog identity and supports owner readback", async () => {
    const response = await post("/proposals", input); expect(response.status).toBe(202);
    const first = await response.json() as any;
    expect(first).toMatchObject({ persisted: true, proposal: { canonicalScope: { pilotSystemId, requirementId } } });
    const second = await (await post("/proposals", { ...input, requirementId: secondRequirementId })).json() as any;
    expect(second.persisted).toBe(true);
    expect(second.proposal.proposalId).not.toBe(first.proposal.proposalId);
    const own = await (await list("?view=mine")).json() as any;
    expect(own.proposals).toHaveLength(2);
    expect(own.proposals.every((p: any) => p.state === "PENDING")).toBe(true);
    expect((await list("?view=mine", "outsider@example.test")).status).toBe(403);
    expect((await list("")).status).toBe(403);
    expect((await (await list("", REVIEWER)).json() as any).proposals).toHaveLength(2);
  });
  it("rejects accepting drifted source bytes before first review", async () => {
    const [proposal] = await db.select().from(complianceBrokerProposalsTable).where(and(
      eq(complianceBrokerProposalsTable.projectId, projectId), eq(complianceBrokerProposalsTable.requirementId, requirementId),
    ));
    await db.update(cmmcEvidenceArtifactsTable).set({ sha256: "b".repeat(64) }).where(eq(cmmcEvidenceArtifactsTable.id, String(input.sourceRecord)));
    expect((await post(`/proposals/${proposal.proposalId}/review`, { decision: "accepted" }, REVIEWER)).status).toBe(409);
    const [stored] = await db.select().from(complianceBrokerProposalsTable).where(eq(complianceBrokerProposalsTable.id, proposal.id));
    expect(stored.state).toBe("SOURCE_INVALID");
    await db.update(cmmcEvidenceArtifactsTable).set({ sha256: "a".repeat(64) }).where(eq(cmmcEvidenceArtifactsTable.id, String(input.sourceRecord)));
  });
  it("requires independent review even for an administrator who proposed the evidence", async () => {
    const [proposal] = await db.select().from(complianceBrokerProposalsTable).where(and(
      eq(complianceBrokerProposalsTable.projectId, projectId), eq(complianceBrokerProposalsTable.requirementId, secondRequirementId),
    ));
    const response = await fetch(`${base}/proposals/${proposal.proposalId}/review`, {
      method: "POST", headers: { "content-type": "application/json", "x-fixture-actor": OWNER, "x-fixture-admin": "1" },
      body: JSON.stringify({ decision: "accepted" }),
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "independent_human_review_required" });
  });
  it("allows an independent scoped review of a still-current exact-source proposal and retains acceptance", async () => {
    const [proposal] = await db.select().from(complianceBrokerProposalsTable).where(and(
      eq(complianceBrokerProposalsTable.projectId, projectId), eq(complianceBrokerProposalsTable.requirementId, secondRequirementId),
    ));
    const response = await post(`/proposals/${proposal.proposalId}/review`, { decision: "accepted" }, REVIEWER);
    expect(response.status).toBe(200);
    const [stored] = await db.select().from(complianceBrokerProposalsTable).where(eq(complianceBrokerProposalsTable.id, proposal.id));
    expect(stored.state).toBe("ACCEPTED");
    expect(stored.evidenceReferenceId).not.toBeNull();
    const own = await (await list("?view=mine")).json() as any;
    expect(own.proposals.find((p: any) => p.id === stored.id).state).toBe("ACCEPTED");
  });
});
