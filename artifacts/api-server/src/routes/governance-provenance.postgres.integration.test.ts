import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { db, pool, projectsTable as projects, governanceReportWorkspacesTable as workspaces,
  governanceReportRevisionsTable as revisions, cmmcEvidenceArtifactsTable as artifacts,
  otcomplyProjectBindingsTable as bindings } from "@workspace/db";
import { assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";

const OWNER = "source-owner@example.test", OTHER = "source-other@example.test";
const DIGEST = "a".repeat(64);
vi.mock("../middleware/security.js", () => ({
  requireAuth(req: any, res: any, next: any) {
    const token = String(req.headers.authorization ?? "").replace(/^Bearer /, "");
    if (!["owner", "other", "native", "mismatch"].includes(token)) return res.status(401).json({ error: "auth_required" });
    req.verifiedEmail = token === "other" ? "source-other@example.test" : "source-owner@example.test";
    next();
  },
  verifyToken(token: string) {
    if (token === "native") return { email: "source-owner@example.test" };
    if (["owner", "other", "mismatch"].includes(token)) return {
      email: token === "other" || token === "mismatch" ? "source-other@example.test" : "source-owner@example.test",
      verifiedClerkUserId: `test-cloud-${token}`,
    };
    return null;
  },
  isAdmin: () => false,
}));
import { governanceContextRouter } from "./governance-context.js";
import { artifactSourceRecord } from "../services/governanceProvenance.js";

const enabled = process.env.EPHEMERAL_DATABASE_TESTS === "1" || Boolean(process.env.GUARDIAN_GOVERNOR_TEST_ROOT);
const suite = enabled ? describe : describe.skip;
const projectIds: number[] = [], workspaceIds: string[] = [];
let projectId: number, foreignProjectId: number, workspaceId: string, artifactId: string, base = "";
let server: http.Server;
async function request(query = "", token = "owner") {
  return fetch(`${base}/governance/provenance?projectId=${projectId}${query}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
}
beforeAll(async () => {
  await assertGovernorTestDatabase(pool);
  const app = express();
  app.use("/api", governanceContextRouter);
  server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
beforeEach(async () => {
  const rows = await db.insert(projects).values([
    { name: "Guardian Posse source fixture", ownerEmail: OWNER, status: "active" },
    { name: "Foreign source fixture", ownerEmail: OTHER, status: "active" },
  ]).returning({ id: projects.id });
  [projectId, foreignProjectId] = rows.map(r => r.id);
  projectIds.push(projectId, foreignProjectId);
  workspaceId = randomUUID(); workspaceIds.push(workspaceId); artifactId = randomUUID();
  await db.insert(workspaces).values({
    id: workspaceId, ownerEmail: OWNER, title: "GP-generated SSP", reportType: "SSP",
    // Mutable workspace now points elsewhere; source authority stays with each immutable revision.
    documentInput: { projectId: foreignProjectId }, findings: [], evidenceReferences: [],
  });
  await db.insert(revisions).values([
    { id: randomUUID(), workspaceId, revisionNumber: 1,
      inputSnapshot: { projectId, documentLayout: "governance-printable-v1" },
      htmlSha256: DIGEST, createdBy: OWNER },
    { id: randomUUID(), workspaceId, revisionNumber: 2,
      inputSnapshot: { projectId: foreignProjectId, documentLayout: "governance-printable-v1" },
      htmlSha256: DIGEST, createdBy: OWNER },
  ]);
  await db.insert(bindings).values({ projectId, clientId: "approved-client", updatedBy: OWNER });
  await db.insert(artifacts).values([
    { id: artifactId, ownerEmail: OWNER, projectId, sourceType: "otcomply", sourceRecordId: `ot-source-${artifactId}`,
      originalFilename: "OTComply source.pdf", mimeType: "application/pdf", sha256: DIGEST,
      objectPath: `private/do-not-expose/${artifactId}`, otcomplyDelivery: {
        provider: "otcomply", clientId: "approved-client", recordId: "provider-record",
        localSha256: DIGEST, providerHash: DIGEST, responseHash: "b".repeat(64), status: "stored",
        untrustedExtra: "never expose provider payload",
      } },
    { id: randomUUID(), ownerEmail: OTHER, projectId, sourceType: "otcomply", sourceRecordId: randomUUID(),
      originalFilename: "foreign-owner.pdf", mimeType: "application/pdf", sha256: DIGEST },
    { id: randomUUID(), ownerEmail: OWNER, projectId: foreignProjectId, sourceType: "manual",
      originalFilename: "foreign-project.pdf", mimeType: "application/pdf", sha256: DIGEST },
  ]);
});
afterAll(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  if (workspaceIds.length) await db.delete(workspaces).where(inArray(workspaces.id, workspaceIds));
  if (projectIds.length) {
    await db.delete(artifacts).where(inArray(artifacts.projectId, projectIds));
    await db.delete(projects).where(inArray(projects.id, projectIds));
  }
  await pool.end();
});
suite("record-backed governance provenance over real PostgreSQL HTTP", () => {
  it("traces GP-generated revisions and OTComply source/handoff records without leaking raw provider data", async () => {
    const response = await request();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const body = await response.json();
    expect(body.status).toBe("available");
    expect(body.otcomplyBinding).toBe("configured");
    expect(body.items).toHaveLength(2);
    expect(body.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: "report_revision", origin: "gp_generated", recordedBy: OWNER, revision: 1 }),
      expect.objectContaining({ id: artifactId, origin: "otcomply_recorded", custody: "otcomply_handoff_recorded", deliveryStatus: "stored" }),
    ]));
    expect(JSON.stringify(body)).not.toMatch(/foreign-owner|foreign-project|private\/do-not-expose|untrustedExtra|approved-client/);
  });
  it("matches exact document digests and never substitutes another owner, project, or Governor payload", async () => {
    const matched = await (await request(`&sha256=${DIGEST.toUpperCase()}`)).json();
    expect(matched.items).toHaveLength(2);
    expect(matched.items.every((row: any) => row.kind !== "governor_receipt" && row.sha256 === DIGEST)).toBe(true);
    expect((await (await request(`&sha256=${"c".repeat(64)}`)).json()).items).toEqual([]);
    expect((await request("", "other")).status).toBe(404);
    expect((await request("&ownerEmail=source-other@example.test")).status).toBe(400);
  });
  it("requires matching verified cloud/session identity and validates source scope", async () => {
    expect((await request("", "")).status).toBe(401);
    expect((await request("", "native")).status).toBe(403);
    expect((await request("", "mismatch")).status).toBe(403);
    expect((await request("&sha256=not-a-digest")).status).toBe(400);
  });
  it("does not promote a stale client, mismatched provider hash, or metadata-only connection to a retained handoff", async () => {
    const [row] = await db.select().from(artifacts).where(and(eq(artifacts.id, artifactId), eq(artifacts.ownerEmail, OWNER)));
    for (const change of [
      { clientId: "foreign-client" }, { providerHash: "c".repeat(64) }, { localSha256: "d".repeat(64) },
      { responseHash: null }, { recordId: "" }, { status: "rejected" },
    ]) {
      const candidate = { ...row, otcomplyDelivery: { ...(row.otcomplyDelivery as object), ...change } };
      const projection = artifactSourceRecord(candidate, "approved-client");
      expect(projection.custody).toBe("handoff_unconfirmed");
      expect(projection.deliveryStatus).toBeUndefined();
      expect(JSON.stringify(projection)).not.toContain("foreign-client");
    }
    expect(artifactSourceRecord(row, null).custody).toBe("handoff_unconfirmed");
    expect(artifactSourceRecord({ ...row, sourceType: "manual", sourceRecordId: null, otcomplyDelivery: null }, null))
      .toMatchObject({ origin: "uploaded", custody: "gp_retained" });
  });
  it("preserves working GP sources when an optional source schema is unavailable", async () => {
    await pool.query("ALTER TABLE cmmc_evidence_artifacts RENAME TO provenance_test_unavailable_artifacts");
    try {
      const response = await request();
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.status).toBe("partial");
      expect(body.sourceErrors).toEqual(["evidence_hub"]);
      expect(body.items).toEqual([expect.objectContaining({ origin: "gp_generated" })]);
    } finally {
      await pool.query("ALTER TABLE provenance_test_unavailable_artifacts RENAME TO cmmc_evidence_artifacts");
    }
  });
});
