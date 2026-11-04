import express from "express";
import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.hoisted(() => { process.env.SESSION_SECRET = "isolated-sources-workflow-test"; });
import { eq, sql } from "drizzle-orm";
import {
  db, pool, projectsTable, nuclearPilotSystemsTable as pilots,
  cmmcEvidenceArtifactsTable as artifacts, cmmcEvidenceLinksTable as links,
  complianceFrameworkVersionsTable as frameworks, complianceRequirementsTable as requirements,
  complianceApplicabilityDecisionsTable as decisions, compliancePoamItemsTable as poams,
  complianceAuditLineageTable as audit,
} from "@workspace/db";
import sourcesRouter from "./cybersecurity-sources.js";
import foundationRouter from "./compliance-foundation.js";
import { generateClerkExchangeToken } from "../middleware/security.js";
import { assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";

describe.skipIf(!process.env.DATABASE_URL)("authorized cybersecurity source and pilot workflow", () => {
  const email = "sources-owner@example.invalid", foreignEmail = "sources-other@example.invalid";
  const token = () => generateClerkExchangeToken(email, false, "user_sources_owner");
  const admin = () => generateClerkExchangeToken(foreignEmail, true, "user_sources_admin");
  let server: Server, base: string, own: number, foreign: number, empty: number, concurrent: number, rejected: number;
  let pilotA: number, pilotB: number;
  const ownArtifact = randomUUID(), sharedArtifact = randomUUID(), orphanArtifact = randomUUID(), foreignArtifact = randomUUID();
  async function request(path: string, body?: unknown, bearer: string | null = token()) {
    const response = await fetch(`${base}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}), "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, data: await response.json() as any, headers: response.headers };
  }
  beforeAll(async () => {
    await assertGovernorTestDatabase(pool);
    const rows = await db.insert(projectsTable).values([
      { name: "Owned source", ownerEmail: email }, { name: "Foreign source", ownerEmail: foreignEmail },
      { name: "No pilot", ownerEmail: email }, { name: "Concurrent setup", ownerEmail: email },
      { name: "Rejected audit", ownerEmail: email },
    ]).returning();
    [own, foreign, empty, concurrent, rejected] = rows.map(p => p.id);
    const systems = await db.insert(pilots).values([
      { projectId: own, tenantId: `project:${own}`, systemName: "Primary", systemBoundary: "Approved fixture boundary", createdBy: email },
      { projectId: own, tenantId: `secondary:${own}`, systemName: "Secondary", systemBoundary: "Separate fixture boundary", createdBy: email },
    ]).returning();
    [pilotA, pilotB] = systems.map(p => p.id);
    const [framework] = await db.insert(frameworks).values({
      frameworkKey: `fixture-${randomUUID()}`, frameworkName: "Fixture only", version: "fixture",
      publisher: "Test fixture", sourceUri: "https://example.invalid/fixture", sourceReference: "Not an authoritative catalog",
    }).returning();
    const [requirement] = await db.insert(requirements).values({
      frameworkVersionId: framework.id, controlKey: "3.1.1", title: "Fixture requirement",
      requirementText: "Fixture only", sourceLocator: "fixture",
    }).returning();
    for (const pilot of systems) {
      const [decision] = await db.insert(decisions).values({
        tenantId: pilot.tenantId, pilotSystemId: pilot.id, requirementId: requirement.id,
        decision: "APPLICABLE", rationale: "Explicit fixture scope", decidedBy: email,
      }).returning();
      await db.insert(poams).values({
        tenantId: pilot.tenantId, applicabilityDecisionId: decision.id, ownerActorId: email,
        dueDate: "2027-01-01", description: `${pilot.systemName} fixture gap`,
      });
    }
    await db.insert(artifacts).values([
      { id: ownArtifact, projectId: own, ownerEmail: email, originalFilename: "owned-policy.txt", mimeType: "text/plain", sha256: "a".repeat(64) },
      { id: sharedArtifact, projectId: own, ownerEmail: foreignEmail, originalFilename: "project-shared.txt", mimeType: "text/plain", sha256: "b".repeat(64) },
      { id: orphanArtifact, ownerEmail: email, originalFilename: "standalone.txt", mimeType: "text/plain", sha256: "c".repeat(64) },
      { id: foreignArtifact, projectId: foreign, ownerEmail: foreignEmail, originalFilename: "foreign-secret.txt", mimeType: "text/plain", sha256: "d".repeat(64) },
    ]);
    await db.insert(links).values([
      { artifactId: ownArtifact, controlId: "AC.L2-3.1.1", proposedBy: email, state: "accepted" },
      { artifactId: sharedArtifact, controlId: "3.1.1", proposedBy: email },
      { artifactId: orphanArtifact, controlId: "AU.L2-3.3.1", proposedBy: email, state: "rejected" },
      { artifactId: orphanArtifact, controlId: "3.1.999", proposedBy: email },
    ]);
    const app = express().use(express.json())
      .use("/sources", sourcesRouter).use(foundationRouter);
    server = await new Promise<Server>(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await pool.end();
  });
  it("rejects anonymous access and invalid, foreign or cross-project pilot scopes", async () => {
    expect((await request("/sources", undefined, null)).status).toBe(401);
    expect((await request("/sources?projectId=NaN")).status).toBe(400);
    expect((await request(`/sources?pilotId=${pilotA}`)).status).toBe(400);
    expect((await request(`/sources?projectId=${foreign}`)).status).toBe(404);
    expect((await request(`/sources?projectId=${empty}&pilotId=${pilotA}`)).status).toBe(404);
  });
  it("uses live owner/project records, deduplicates references, and never calls them accepted controls", async () => {
    const r = await request("/sources");
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r.data.artifacts.map((a: any) => a.id).sort()).toEqual([ownArtifact, sharedArtifact, orphanArtifact].sort());
    expect(JSON.stringify(r.data)).not.toContain("foreign-secret.txt");
    expect(r.data.collectedControls).toBe(1);
    expect(r.data.baselineControls).toBe(110);
    expect(r.data.poams).toHaveLength(2);
    expect(r.data).not.toHaveProperty("score");
    expect(r.data).not.toHaveProperty("acceptedControls");
  });
  it("filters POAMs to the exact pilot without pretending project artifacts are pilot-bound", async () => {
    const r = await request(`/sources?projectId=${own}&pilotId=${pilotA}`);
    expect(r.data.artifacts).toHaveLength(2);
    expect(r.data.poams).toHaveLength(1);
    expect(r.data.poams[0].pilotId).toBe(pilotA);
    expect(r.data.poams[0].issue).toContain("Primary");
    expect(r.data.pilots.map((p: any) => p.id)).toEqual(expect.arrayContaining([pilotA, pilotB]));
    expect(r.data.limitations.join(" ")).toContain("project-level");
  });
  it("does not make the unselected admin view a cross-customer inventory", async () => {
    const ownView = await request("/sources", undefined, admin());
    expect(ownView.data.artifacts.some((a: any) => a.id === ownArtifact)).toBe(false);
    const selected = await request(`/sources?projectId=${own}`, undefined, admin());
    expect(selected.status).toBe(200);
    expect(selected.data.artifacts.map((a: any) => a.id).sort()).toEqual([ownArtifact, sharedArtifact].sort());
  });
  it("distinguishes actual empty scope from each unavailable source", async () => {
    const initial = await request(`/sources?projectId=${empty}`);
    expect(initial.data.artifacts).toEqual([]);
    expect(initial.data.poams).toEqual([]);
    expect(initial.data.collectedControls).toBe(0);
    await db.execute(sql`ALTER TABLE compliance_poam_items RENAME TO test_unavailable_source_poams`);
    try {
      const r = await request(`/sources?projectId=${own}`);
      expect(r.status).toBe(200); expect(r.data.artifacts).toHaveLength(2);
      expect(r.data.poams).toBeNull(); expect(r.data.sourceErrors.join(" ")).toContain("POA&M");
    } finally { await db.execute(sql`ALTER TABLE test_unavailable_source_poams RENAME TO compliance_poam_items`); }
    await db.execute(sql`ALTER TABLE cmmc_evidence_artifacts RENAME TO test_unavailable_source_artifacts`);
    try {
      const r = await request(`/sources?projectId=${own}`);
      expect(r.status).toBe(200); expect(r.data.poams).toHaveLength(2);
      expect(r.data.artifacts).toBeNull(); expect(r.data.collectedControls).toBeNull();
    } finally { await db.execute(sql`ALTER TABLE test_unavailable_source_artifacts RENAME TO cmmc_evidence_artifacts`); }
  });
  it("creates and re-reads a bounded pilot without catalog authority, and makes retries idempotent", async () => {
    const body = { projectId: empty, systemName: "System under review", systemBoundary: "Explicit owner-defined assets and flows" };
    expect((await request("/compliance-foundation/pilots", { ...body, projectId: foreign })).status).toBe(403);
    expect((await request("/compliance-foundation/pilots", { ...body, systemBoundary: " " })).status).toBe(400);
    const created = await request("/compliance-foundation/pilots", body);
    expect(created.status).toBe(201); expect(created.data.certification).toBe(false);
    const retry = await request("/compliance-foundation/pilots", body);
    expect(retry.status).toBe(200); expect(retry.data.pilot.id).toBe(created.data.pilot.id);
    const changed = await request("/compliance-foundation/pilots", { ...body, systemBoundary: "Different scope" });
    expect(changed.status).toBe(409); expect(changed.data.pilot.systemBoundary).toBe(body.systemBoundary);
    const reloaded = await request(`/sources?projectId=${empty}`);
    expect(reloaded.data.pilots[0].id).toBe(created.data.pilot.id);
  });
  it("serializes concurrent setup into a single pilot and single audit event", async () => {
    const body = { projectId: concurrent, systemName: "Concurrent", systemBoundary: "One exact system scope" };
    const responses = await Promise.all([request("/compliance-foundation/pilots", body), request("/compliance-foundation/pilots", body)]);
    expect(responses.map(r => r.status).sort()).toEqual([200, 201]);
    expect(responses[0].data.pilot.id).toBe(responses[1].data.pilot.id);
    const events = await db.select().from(audit).where(eq(audit.tenantId, `project:${concurrent}`));
    expect(events.filter(e => e.eventType === "pilot.created")).toHaveLength(1);
  });
  it("rolls pilot creation back if its audit append fails", async () => {
    await db.execute(sql.raw(`CREATE FUNCTION test_reject_source_pilot_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.tenant_id = 'project:${rejected}' THEN RAISE EXCEPTION 'fixture audit rejection'; END IF; RETURN NEW; END $$`));
    await db.execute(sql`CREATE TRIGGER test_reject_source_pilot_audit BEFORE INSERT ON compliance_audit_lineage
      FOR EACH ROW EXECUTE FUNCTION test_reject_source_pilot_audit()`);
    try {
      const r = await request("/compliance-foundation/pilots", { projectId: rejected, systemName: "Not committed", systemBoundary: "Must have atomic audit" });
      expect(r.status).toBe(503);
      expect(await db.select().from(pilots).where(eq(pilots.projectId, rejected))).toEqual([]);
      expect(await db.select().from(audit).where(eq(audit.tenantId, `project:${rejected}`))).toEqual([]);
    } finally {
      await db.execute(sql`DROP TRIGGER test_reject_source_pilot_audit ON compliance_audit_lineage`);
      await db.execute(sql`DROP FUNCTION test_reject_source_pilot_audit()`);
    }
  });
});
