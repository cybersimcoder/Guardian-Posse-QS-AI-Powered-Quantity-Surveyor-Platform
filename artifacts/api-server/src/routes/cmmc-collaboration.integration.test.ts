import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import { once } from "node:events";
import type { Server } from "node:http";
import crypto from "node:crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import type { PoolClient } from "pg";

const state = vi.hoisted(() => ({ db: null as any, local: true }));
vi.mock("@workspace/db", async importOriginal => {
  const original = await importOriginal<typeof import("@workspace/db")>();
  return { ...original, get db() { return state.db; } };
});
vi.mock("../lib/localOperatorAccess.js", async importOriginal => ({
  ...await importOriginal<typeof import("../lib/localOperatorAccess.js")>(),
  localOperatorRuntimeEnabled: () => state.local,
}));
vi.mock("../middleware/security.js", async importOriginal => ({
  ...await importOriginal<typeof import("../middleware/security.js")>(),
  isVerifiedLocalOperatorRequest: () => state.local,
}));
import { pool } from "@workspace/db";
import { governanceReportWorkspacesRouter } from "./governance-report-workspaces.js";

const schema = `cmmc_doc_fixture_${crypto.randomBytes(6).toString("hex")}`;
const owner = "cmmc-document-fixture@example.test";
const id = "109b1b7c-dab9-40e1-abed-000000000001";
const input = {
  organization: "DISPOSABLE TEST FIXTURE", system: "No real customer system",
  boundary: "Fixture only", classification: "Synthetic test records only",
  evidenceArtifactIds: [id],
  implementations: [{ controlId: "AC.L1-3.1.1", narrative: "Fixture implementation narrative." }],
};
let client: PoolClient;
let server: Server;
let base = "";
let created = false;
const post = (path: string, body: unknown, email = owner) => fetch(`${base}${path}`, {
  method: "POST", headers: { "Content-Type": "application/json", "x-fixture-owner": email },
  body: JSON.stringify(body),
});
const get = (path: string, email = owner) => fetch(`${base}${path}`, { headers: { "x-fixture-owner": email } });

describe("CMMC local document save/reload and immutable export", () => {
  beforeAll(async () => {
    client = await pool.connect();
    await client.query(`CREATE SCHEMA "${schema}"`);
    created = true;
    for (const table of ["qs_projects", "cmmc_evidence_artifacts", "cmmc_evidence_links", "governance_report_workspaces",
      "governance_report_revisions", "governance_report_reviews", "governance_report_posture_imports"])
      await client.query(`CREATE TABLE "${schema}"."${table}" (LIKE public."${table}" INCLUDING DEFAULTS INCLUDING CONSTRAINTS)`);
    // A held, dedicated connection; no public data reads or writes in the test routes.
    await client.query(`SET search_path TO "${schema}"`);
    state.db = drizzle(client);
    await client.query("INSERT INTO qs_projects (id,name,owner_email) VALUES (7,'Fixture evidence project',$1),(8,'Fixture empty project',$1)", [owner]);
    await client.query(`INSERT INTO cmmc_evidence_artifacts
      (id,owner_email,original_filename,mime_type,size_bytes,sha256,source_type)
      VALUES ($1,$2,'fixture-evidence.txt','text/plain',32,$3,'manual')`, [id, owner, "a".repeat(64)]);
    await client.query(`INSERT INTO cmmc_evidence_links
      (id,artifact_id,control_id,framework,state,proposed_by,reviewed_by,reviewed_at)
      VALUES (1,$1,'AC.L1-3.1.1','cmmc-l2','accepted',$2,'fixture-reviewer@example.test',now())`, [id, owner]);
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      // Fixture app only. Never mounted in the real server.
      (req as any).verifiedEmail = req.headers["x-fixture-owner"];
      (req as any).verifiedIsAdmin = false;
      next();
    });
    app.use("/api", governanceReportWorkspacesRouter);
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
  }, 30000);
  beforeEach(async () => {
    state.local = true;
    if (client && created) await client.query("TRUNCATE governance_report_workspaces, governance_report_revisions, governance_report_reviews, governance_report_posture_imports");
    if (client && created) {
      await client.query("UPDATE cmmc_evidence_artifacts SET project_id=7,original_filename='fixture-evidence.txt' WHERE id=$1", [id]);
      await client.query("UPDATE cmmc_evidence_links SET state='accepted' WHERE artifact_id=$1", [id]);
    }
  });
  afterAll(async () => {
    try {
      if (server) await new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
    } finally {
      if (client) {
        try {
          if (created) await client.query(`DROP SCHEMA "${schema}" CASCADE`);
        } finally {
          await client.query("RESET search_path");
          client.release();
        }
      }
    }
  });
  it("saves both documents, lists/reloads them, and downloads the exact retained index", async () => {
    const preparedResponse = await post("/governance-report-workspaces/cmmc-collaboration/packet", input);
    expect(preparedResponse.status).toBe(200);
    const prepared = await preparedResponse.json();
    expect(prepared.status).toBe("PREPARED_NOT_SENT");
    expect(prepared.rawEvidenceTransferred).toBe(false);
    const response = await post("/governance-report-workspaces/cmmc-collaboration", {
      ...input, zoContribution: { packetSha256: prepared.packetSha256,
        recommendations: [{ controlId: "AC.L1-3.1.1", text: "Fixture Zo question, not evidence." }] },
    });
    expect(response.status).toBe(201);
    const saved = await response.json();
    expect(saved.documents).toHaveLength(2);
    const listed = await (await get("/governance-report-workspaces")).json();
    expect(listed).toHaveLength(2);
    const reopened = await (await get(`/governance-report-workspaces/${saved.id}`)).json();
    expect(reopened.latestRevision.inputSnapshot.practices).toHaveLength(110);
    expect(reopened.documentInput.zo.status).toBe("OPERATOR_IMPORTED_ZO_DRAFT");
    const index = await get(`/governance-report-workspaces/${saved.id}/cmmc-evidence-index`);
    expect(index.status).toBe(200);
    const bytes = await index.text();
    expect(crypto.createHash("sha256").update(bytes).digest("hex")).toBe(saved.evidenceIndexSha256);
    expect(bytes).toBe(reopened.latestRevision.inputSnapshot.evidenceIndexJson);
    const html = await (await get(`/governance-report-workspaces/${saved.id}/export`)).text();
    expect(crypto.createHash("sha256").update(html).digest("hex")).toBe(saved.documents[0].htmlSha256);
    expect(html).toContain("Fixture implementation narrative.");
    expect((await get(`/governance-report-workspaces/${saved.id}`, "other-owner@example.test")).status).toBe(404);
    expect((await get(`/governance-report-workspaces/${saved.id}/cmmc-evidence-index`, "other-owner@example.test")).status).toBe(404);
  });
  it("does not compile in cloud mode or adopt another owner's evidence", async () => {
    state.local = false;
    expect((await post("/governance-report-workspaces/cmmc-collaboration", input)).status).toBe(403);
    state.local = true;
    expect((await post("/governance-report-workspaces/cmmc-collaboration", input, "other-owner@example.test")).status).toBe(422);
    const count = await client.query("SELECT count(*)::int AS n FROM governance_report_workspaces");
    expect(count.rows[0].n).toBe(0);
  });
  it("rejects a stale Zo hash without saving and rolls back a partially inserted package on store failure", async () => {
    const stale = await post("/governance-report-workspaces/cmmc-collaboration", {
      ...input, zoContribution: { packetSha256: "0".repeat(64), recommendations: [] },
    });
    expect(stale.status).toBe(409);
    await client.query("ALTER TABLE governance_report_revisions ADD CONSTRAINT fixture_reject_revision CHECK (revision_number > 99)");
    try {
      expect((await post("/governance-report-workspaces/cmmc-collaboration", input)).status).toBe(503);
      expect((await client.query("SELECT count(*)::int AS n FROM governance_report_workspaces")).rows[0].n).toBe(0);
    } finally {
      await client.query("ALTER TABLE governance_report_revisions DROP CONSTRAINT fixture_reject_revision");
    }
  });
  it("fails closed when retained revision bytes no longer match the stored export hash", async () => {
    const saved = await (await post("/governance-report-workspaces/cmmc-collaboration", input)).json();
    await client.query("UPDATE governance_report_revisions SET html_sha256=$1 WHERE workspace_id=$2", ["f".repeat(64), saved.id]);
    expect((await get(`/governance-report-workspaces/${saved.id}/cmmc-evidence-index`)).status).toBe(409);
    expect((await get(`/governance-report-workspaces/${saved.id}/export`)).status).toBe(409);
  });
  it("retains a project inventory in one transaction and exports the same historical source snapshot", async () => {
    const response = await post("/governance-report-workspaces/cmmc-inventory", { projectId: 7 });
    expect(response.status).toBe(201);
    const saved = await response.json();
    expect(saved.artifactCount).toBe(1); expect(saved.status).toBe("DRAFT");
    const reopened = await (await get(`/governance-report-workspaces/${saved.id}`)).json();
    const snapshot = reopened.latestRevision.inputSnapshot;
    expect(JSON.parse(snapshot.inventoryJson).artifacts[0].mappings[0].state).toBe("accepted");
    expect(crypto.createHash("sha256").update(snapshot.inventoryJson).digest("hex")).toBe(saved.sourceSnapshotSha256);
    const before = await (await get(`/governance-report-workspaces/${saved.id}/export`)).text();
    expect(crypto.createHash("sha256").update(before).digest("hex")).toBe(saved.htmlSha256);
    await client.query("UPDATE cmmc_evidence_artifacts SET original_filename='changed-later.txt' WHERE id=$1", [id]);
    await client.query("UPDATE cmmc_evidence_links SET state='rejected' WHERE artifact_id=$1", [id]);
    expect(await (await get(`/governance-report-workspaces/${saved.id}/export`)).text()).toBe(before);
    expect((await get(`/governance-report-workspaces/${saved.id}`, "other-owner@example.test")).status).toBe(404);
  });
  it("rejects hosted compilation, body-owned identity and another owner's source inclusion", async () => {
    state.local = false;
    expect((await post("/governance-report-workspaces/cmmc-inventory", { projectId: 7 })).status).toBe(403);
    state.local = true;
    expect((await post("/governance-report-workspaces/cmmc-inventory", { projectId: 7, ownerEmail: owner })).status).toBe(400);
    expect((await post("/governance-report-workspaces/cmmc-inventory", { projectId: 7 }, "other-owner@example.test")).status).toBe(404);
    expect((await post("/governance-report-workspaces/cmmc-inventory", { projectId: 999 })).status).toBe(404);
    const empty = await (await post("/governance-report-workspaces/cmmc-inventory", { projectId: 8 })).json();
    expect(empty.artifactCount).toBe(0);
  });
  it("rolls back the inventory workspace when revision retention fails", async () => {
    await client.query("ALTER TABLE governance_report_revisions ADD CONSTRAINT fixture_inventory_reject CHECK (revision_number > 99)");
    try {
      expect((await post("/governance-report-workspaces/cmmc-inventory", { projectId: 7 })).status).toBe(503);
      expect((await client.query("SELECT count(*)::int AS n FROM governance_report_workspaces")).rows[0].n).toBe(0);
    } finally { await client.query("ALTER TABLE governance_report_revisions DROP CONSTRAINT fixture_inventory_reject"); }
  });
  it("refuses to export a retained inventory with a tampered source preimage", async () => {
    const saved = await (await post("/governance-report-workspaces/cmmc-inventory", { projectId: 7 })).json();
    await client.query(`UPDATE governance_report_revisions SET input_snapshot=jsonb_set(input_snapshot,'{inventoryJson}','"tampered"') WHERE workspace_id=$1`, [saved.id]);
    expect((await get(`/governance-report-workspaces/${saved.id}/export`)).status).toBe(409);
  });
  it("does not let generic report mutations forge or replace a server-captured inventory", async () => {
    const saved = await (await post("/governance-report-workspaces/cmmc-inventory", { projectId: 7 })).json();
    const reopened = await (await get(`/governance-report-workspaces/${saved.id}`)).json();
    const snapshot = reopened.latestRevision.inputSnapshot;
    expect((await post("/governance-report-workspaces", { title: "Forged", reportType: "SAR",
      documentInput: snapshot, findings: [], evidenceReferences: [] })).status).toBe(409);
    expect((await post(`/governance-report-workspaces/${saved.id}/revisions`, {
      inputSnapshot: { title: "Replacement" },
    })).status).toBe(409);
    const changed = await fetch(`${base}/governance-report-workspaces/${saved.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json", "x-fixture-owner": owner },
      body: JSON.stringify({ documentInput: { title: "Replacement" } }),
    });
    expect(changed.status).toBe(409);
  });
});
