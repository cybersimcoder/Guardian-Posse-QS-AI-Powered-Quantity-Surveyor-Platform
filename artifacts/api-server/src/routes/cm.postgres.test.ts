import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const fixture = vi.hoisted(() => ({
  schema: `cm_atomic_${process.pid}_${Date.now()}`,
  emit: vi.fn(async () => ({ fixture: true })),
}));
vi.mock("@workspace/db", async importOriginal => {
  const actual = await importOriginal<typeof import("@workspace/db")>();
  const { default: pg } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const schema = await import("@workspace/db/schema");
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    options: `-c search_path=${fixture.schema},public`,
    max: 6,
  });
  return { ...actual, pool, db: drizzle(pool, { schema }) };
});
vi.mock("../middleware/security.js", () => ({
  verifyPlatformToken: () => null,
  localOperatorTokenRequestAllowed: () => false,
  requireAuth: (req: any, res: any, next: any) => {
    if (!req.headers["x-test-actor"]) return res.status(401).json({ error: "unauthorized" });
    req.verifiedEmail = req.headers["x-test-actor"];
    req.verifiedIsAdmin = req.headers["x-test-stale-admin"] === "true";
    next();
  },
}));
vi.mock("../services/governedTrainingBridge.js", async importOriginal => ({
  ...await importOriginal<typeof import("../services/governedTrainingBridge.js")>(),
  emitGovernedTrainingEvent: fixture.emit,
}));

import { db, pool, projectsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import cmRouter from "./cm.js";
import { verifyGovernanceChain } from "../lib/governance-action.js";
import { runCmMutation } from "../lib/cm-governance.js";
import { appendChainedAudit } from "../lib/audit-chain.js";
import { assertValidGovernedTrainingEvent } from "../services/governedTrainingBridge.js";
import { assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";

const owner = "cm-atomic@example.invalid";
const servers: Server[] = [];
const endpoints: string[] = [];
let projectId: number;
let oldTestKey: string | undefined;
let schemaCreated = false;
const ciBody = (ciNumber: string) => ({ ciNumber, ciType: "document", title: `private ${ciNumber}`, description: "private body" });

async function http(method: string, suffix: string, body?: unknown, key?: string, instance = 0, extra: Record<string, string> = {}) {
  return fetch(`${endpoints[instance]}/projects/${projectId}/cm${suffix}`, {
    method,
    headers: { "x-test-actor": owner, "content-type": "application/json",
      ...(key ? { "Idempotency-Key": key } : {}), ...extra },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
async function post(suffix: string, body: unknown, key = randomUUID()) {
  const response = await http("POST", suffix, body, key);
  const value = await response.json() as any;
  expect(response.status, JSON.stringify(value)).toBe(200);
  return value;
}
async function primaryRows() {
  const { rows } = await pool.query("SELECT id,metadata FROM qs_audit_logs WHERE metadata->'governance' IS NOT NULL ORDER BY id");
  return rows;
}
async function attemptRows() {
  return (await pool.query("SELECT id,metadata FROM qs_audit_logs WHERE metadata->'cmAttempt' IS NOT NULL ORDER BY id")).rows;
}
async function rejectAttempt(stage: string, skip = false) {
  await pool.query(`CREATE FUNCTION ${fixture.schema}.reject_attempt() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.metadata->'cmAttempt'->>'stage' = '${stage}' THEN
      ${skip ? "RETURN NULL;" : "RAISE EXCEPTION 'synthetic attempt receipt failure';"}
    END IF; RETURN NEW; END $$;
    CREATE TRIGGER reject_attempt BEFORE INSERT ON ${fixture.schema}.qs_audit_logs
      FOR EACH ROW EXECUTE FUNCTION ${fixture.schema}.reject_attempt()`);
}
async function rejectPhase(phase: string, skip = false) {
  await pool.query(`CREATE FUNCTION ${fixture.schema}.reject_phase() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.metadata->'governance'->>'phase' = '${phase}' THEN
      ${skip ? "RETURN NULL;" : "RAISE EXCEPTION 'synthetic primary receipt failure';"}
    END IF; RETURN NEW; END $$;
    CREATE TRIGGER reject_phase BEFORE INSERT ON ${fixture.schema}.qs_audit_logs
      FOR EACH ROW EXECUTE FUNCTION ${fixture.schema}.reject_phase()`);
}

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("CM atomic governance on disposable PostgreSQL", () => {
  beforeAll(async () => {
    await assertGovernorTestDatabase(pool);
    await pool.query(`CREATE SCHEMA ${fixture.schema};
      CREATE TABLE ${fixture.schema}.qs_audit_logs (LIKE public.qs_audit_logs INCLUDING ALL)`);
    schemaCreated = true;
    oldTestKey = process.env.GOVERNANCE_TEST_SIGNING_KEY;
    process.env.GOVERNANCE_TEST_SIGNING_KEY = "isolated-cm-stream-fixture-not-a-deployment-key";
    for (let i = 0; i < 2; i++) {
      const app = express();
      app.use(express.json());
      app.use((req, res, next) => {
        if (req.headers["x-test-drop-reply"]) (res as any).end = () => { res.socket?.destroy(); return res; };
        next();
      });
      app.use(cmRouter);
      await new Promise<void>(resolve => {
        const server = app.listen(0, "127.0.0.1", () => {
          const address = server.address();
          if (!address || typeof address === "string") throw Error("fixture listener unavailable");
          endpoints.push(`http://127.0.0.1:${address.port}`);
          resolve();
        });
        servers.push(server);
      });
    }
  });
  beforeEach(async () => {
    vi.restoreAllMocks();
    fixture.emit.mockReset().mockResolvedValue({ fixture: true });
    await pool.query(`DROP FUNCTION IF EXISTS ${fixture.schema}.reject_phase() CASCADE;
      DROP FUNCTION IF EXISTS ${fixture.schema}.reject_attempt() CASCADE;
      TRUNCATE ${fixture.schema}.qs_audit_logs`);
    const [project] = await db.insert(projectsTable).values({ name: "CM disposable qualification", ownerEmail: owner }).returning();
    projectId = project.id;
  });
  afterAll(async () => {
    await Promise.all(servers.map(server => new Promise<void>(resolve => server.close(() => resolve()))));
    if (schemaCreated) {
      if (oldTestKey === undefined) delete process.env.GOVERNANCE_TEST_SIGNING_KEY;
      else process.env.GOVERNANCE_TEST_SIGNING_KEY = oldTestKey;
      await pool.query(`DROP SCHEMA ${fixture.schema} CASCADE`);
    }
    await pool.end();
  });

  it("covers all eleven CM mutations and a verifiable four-phase primary chain", async () => {
    const ci = (await post("/config-items", ciBody("DOC-A"))).row;
    expect((await http("PATCH", `/config-items/${ci.id}`, { title: "private changed" }, randomUUID())).status).toBe(200);
    await post(`/config-items/${ci.id}/revisions`, { message: "private revision", payload: { data: "private input" } });
    const baseline = (await post("/baselines", { baselineRef: "BL-A", name: "private baseline", includeAllReleased: false })).row;
    await post(`/baselines/${baseline.id}/approve`, {});
    const repo = (await post("/repositories", { name: "private repository" })).row;
    const commit = (await post(`/repositories/${repo.id}/commits`, { message: "private commit", treeJson: { file: "private tree" } })).commit;
    await post(`/repositories/${repo.id}/branches`, { name: "feature" });
    await post(`/repositories/${repo.id}/tags`, { name: "v1", commitHash: commit.commitHash, baselineId: baseline.id });
    const emptyCi = (await post("/config-items", ciBody("EMPTY"))).row;
    const emptyRepo = (await post("/repositories", { name: "empty repository" })).row;
    expect((await http("DELETE", `/config-items/${emptyCi.id}`, undefined, randomUUID())).status).toBe(200);
    expect((await http("DELETE", `/repositories/${emptyRepo.id}`, undefined, randomUUID())).status).toBe(200);
    const rows = await primaryRows();
    expect(rows).toHaveLength(52);
    const groups = Object.groupBy(rows, r => r.metadata.governance.actionId);
    expect(Object.keys(groups)).toHaveLength(13);
    for (const events of Object.values(groups)) {
      expect(events!.map(r => r.metadata.governance.phase)).toEqual(["request", "authorization", "execution", "evidence"]);
      expect(events!.every(r => r.metadata.integrity.keyed === true)).toBe(true);
    }
    const training = fixture.emit.mock.calls.map(call => (call as unknown[])[0]);
    for (const event of training) expect(() => assertValidGovernedTrainingEvent(event as any)).not.toThrow();
    expect(JSON.stringify({ rows, training })).not.toMatch(/private body|private revision|private input|private tree|private commit|private baseline|private repository|cm-atomic@example/);
    const verified = await verifyGovernanceChain();
    expect(verified.valid).toBe(true);
    expect(fixture.emit).toHaveBeenCalledTimes(13);
    const attempts = await attemptRows();
    expect(attempts).toHaveLength(26);
    expect(new Set(attempts.map(r => r.metadata.cmAttempt.action)).size).toBe(11);
    expect(attempts.filter(r => r.metadata.cmAttempt.stage === "terminal")
      .every(r => r.metadata.cmAttempt.outcome === "committed" && r.metadata.cmAttempt.primaryActionId)).toBe(true);
    expect(JSON.stringify(attempts)).not.toMatch(/private body|private revision|private input|private tree|cm-atomic@example/);
  });

  it("inspects actual committed, denied and rolled-back HTTP/PG attempt projections in a key-free offline process", async () => {
    await post("/config-items", ciBody("OFFLINE"));
    expect((await http("POST", "/config-items", ciBody("OFFLINE"), randomUUID())).status).toBe(409);
    expect((await http("POST", "/config-items", ciBody("DENIED"), randomUUID(), 0,
      { "x-test-actor": "other@example.invalid" })).status).toBe(403);
    const { rows } = await pool.query(`SELECT id, event_type AS "eventType", method, status_code AS "statusCode", metadata
      FROM qs_audit_logs WHERE metadata->'chain'->>'stream' = 'cm-attempts' ORDER BY id`);
    const directory = mkdtempSync(join(tmpdir(), "cm-attempt-offline-"));
    try {
      const file = join(directory, "attempts.json");
      writeFileSync(file, JSON.stringify({ schema: "gp.cm-attempt-export.v1", rows }), { mode: 0o600 });
      const digest = createHash("sha256").update(readFileSync(file)).digest("hex");
      const run = spawnSync(process.execPath,
        [fileURLToPath(new URL("../../../../scripts/offline/verify-cm-attempts.mjs", import.meta.url)),
          file, "--expected-sha256", digest], { env: {}, encoding: "utf8", timeout: 5000 });
      expect(run.status, run.stderr).toBe(0);
      const result = JSON.parse(run.stdout);
      expect(result.authenticated).toBe(false);
      expect(result.chainVerified).toBe(false);
      expect(result.primaryBusinessReceiptsVerified).toBe(false);
      expect(result.rowCount).toBe(6);
      expect(result.attempts.map((a: { observedOutcome: string }) => a.observedOutcome))
        .toEqual(["committed", "rolled_back", "denied"]);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("does not coalesce different creates or equal-field-name updates", async () => {
    const a = (await post("/config-items", ciBody("DOC-1"))).row;
    await post("/config-items", ciBody("DOC-2"));
    await http("PATCH", `/config-items/${a.id}`, { title: "new value A" }, randomUUID());
    await http("PATCH", `/config-items/${a.id}`, { title: "new value B" }, randomUUID());
    const rows = (await primaryRows()).filter(r => r.metadata.governance.phase === "request");
    expect(new Set(rows.map(r => r.metadata.governance.actionId)).size).toBe(4);
    expect(new Set(rows.map(r => r.metadata.governance.payloadHashes.input)).size).toBe(4);
  });

  it.each(["request", "authorization", "execution", "evidence"])("rolls back mutation and all phases if %s insert fails", async phase => {
    const key = randomUUID();
    await rejectPhase(phase);
    expect((await http("POST", "/config-items", ciBody("FAIL"), key)).status).toBe(503);
    expect((await pool.query("SELECT id FROM qs_cm_config_items WHERE project_id=$1", [projectId])).rows).toEqual([]);
    expect(await primaryRows()).toEqual([]);
    expect((await attemptRows()).at(-1).metadata.cmAttempt.outcome).toBe("rolled_back");
    expect(fixture.emit).not.toHaveBeenCalled();
    await pool.query(`DROP FUNCTION ${fixture.schema}.reject_phase() CASCADE`);
    await post("/config-items", ciBody("FAIL"), key);
    expect(await primaryRows()).toHaveLength(4);
  });

  it("rejects an unacknowledged insert returning no row and rolls back", async () => {
    await rejectPhase("evidence", true);
    expect((await http("POST", "/config-items", ciBody("NULL"), randomUUID())).status).toBe(503);
    expect(await primaryRows()).toEqual([]);
    expect((await pool.query("SELECT id FROM qs_cm_config_items WHERE project_id=$1", [projectId])).rows).toEqual([]);
  });

  it("preserves the legacy best-effort null-return contract outside CM", async () => {
    await rejectPhase("request", true);
    const rowId = await appendChainedAudit({
      stream: "cm-legacy-fixture", eventType: "legacy.fixture",
      metadata: { governance: { phase: "request" } },
    });
    expect(rowId).toBeNull();
    expect(await primaryRows()).toEqual([]);
  });

  it("rolls back admission when the business mutation violates a constraint", async () => {
    await post("/config-items", ciBody("DUP"));
    expect((await http("POST", "/config-items", ciBody("DUP"), randomUUID())).status).toBe(409);
    expect(await primaryRows()).toHaveLength(4);
    expect(fixture.emit).toHaveBeenCalledTimes(1);
  });

  it("serializes duplicate operation IDs across independent HTTP instances", async () => {
    const key = randomUUID();
    const responses = await Promise.all([0, 1].map(i => http("POST", "/config-items", ciBody("RACE"), key, i)));
    expect(responses.map(r => r.status).sort()).toEqual([200, 409]);
    const repeat = await responses.find(r => r.status === 409)!.json() as any;
    expect(repeat.error).toBe("cm_operation_already_committed");
    expect(await primaryRows()).toHaveLength(4);
    expect((await pool.query("SELECT id FROM qs_cm_config_items WHERE project_id=$1", [projectId])).rows).toHaveLength(1);
  });

  it("rejects operation ID reuse with a different exact input", async () => {
    const key = randomUUID();
    await post("/config-items", ciBody("BOUND-A"), key);
    const response = await http("POST", "/config-items", ciBody("BOUND-B"), key);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "cm_operation_id_conflict" });
    expect(await primaryRows()).toHaveLength(4);
  });

  it("binds an operation ID to its action as well as exact values", async () => {
    const key = randomUUID();
    await post("/config-items", ciBody("ACTION"), key);
    const other = await http("POST", "/repositories", { name: "not the same action" }, key);
    expect(other.status).toBe(409);
    expect(await other.json()).toMatchObject({ error: "cm_operation_id_conflict" });
    expect((await pool.query("SELECT id FROM qs_cm_repositories WHERE project_id=$1", [projectId])).rows).toEqual([]);
  });

  it("canonicalizes JSON key order and operation UUID case on an identical retry", async () => {
    const key = randomUUID();
    const body = ciBody("CANONICAL");
    await post("/config-items", body, key);
    const reversed = Object.fromEntries(Object.entries(body).reverse());
    const repeat = await http("POST", "/config-items", reversed, key.toUpperCase());
    expect(repeat.status).toBe(409);
    expect(await repeat.json()).toMatchObject({ error: "cm_operation_already_committed" });
    expect(await primaryRows()).toHaveLength(4);
  });

  it.each(["config-items", "repositories"])("recognizes a committed %s deletion on retry", async lane => {
    const created = (await post(`/${lane}`, lane === "config-items" ? ciBody("DELETE") : { name: "delete repository" })).row;
    const key = randomUUID();
    expect((await http("DELETE", `/${lane}/${created.id}`, undefined, key)).status).toBe(200);
    const replay = await http("DELETE", `/${lane}/${created.id}`, undefined, key);
    expect(replay.status).toBe(409);
    expect(await replay.json()).toMatchObject({ error: "cm_operation_already_committed" });
    expect(await primaryRows()).toHaveLength(8);
  });

  it("rolls back a repository and its default branch together when evidence fails", async () => {
    await rejectPhase("evidence");
    expect((await http("POST", "/repositories", { name: "atomic repository" }, randomUUID())).status).toBe(503);
    expect((await pool.query("SELECT id FROM qs_cm_repositories WHERE project_id=$1", [projectId])).rows).toEqual([]);
    expect(await primaryRows()).toEqual([]);
  });

  it("refuses cascading away revision history even when terminal evidence is unavailable", async () => {
    const ci = (await post("/config-items", ciBody("KEEP"))).row;
    await post(`/config-items/${ci.id}/revisions`, { message: "retained revision" });
    await rejectPhase("evidence");
    expect((await http("DELETE", `/config-items/${ci.id}`, undefined, randomUUID())).status).toBe(409);
    expect((await pool.query("SELECT id FROM qs_cm_config_items WHERE id=$1", [ci.id])).rows).toHaveLength(1);
    expect((await pool.query("SELECT id FROM qs_cm_revisions WHERE ci_id=$1", [ci.id])).rows).toHaveLength(1);
    expect(await primaryRows()).toHaveLength(8);
  });
  it("rolls back an unversioned deletion when terminal evidence fails", async () => {
    const ci = (await post("/config-items", ciBody("EMPTY-KEEP"))).row;
    await rejectPhase("evidence");
    expect((await http("DELETE", `/config-items/${ci.id}`, undefined, randomUUID())).status).toBe(503);
    expect((await pool.query("SELECT id FROM qs_cm_config_items WHERE id=$1", [ci.id])).rows).toHaveLength(1);
    expect(await primaryRows()).toHaveLength(4);
  });

  it("rolls back baseline superseding and approval together with the terminal receipt", async () => {
    const first = (await post("/baselines", { baselineRef: "FIRST", name: "first", includeAllReleased: false })).row;
    await post(`/baselines/${first.id}/approve`, {});
    const second = (await post("/baselines", { baselineRef: "SECOND", name: "second", includeAllReleased: false })).row;
    await rejectPhase("evidence");
    expect((await http("POST", `/baselines/${second.id}/approve`, {}, randomUUID())).status).toBe(503);
    const { rows } = await pool.query("SELECT status FROM qs_cm_baselines WHERE project_id=$1 ORDER BY id", [projectId]);
    expect(rows.map(r => r.status)).toEqual(["approved", "proposed"]);
    expect(await primaryRows()).toHaveLength(12);
  });

  it("rolls back released revision superseding and the current pointer on evidence failure", async () => {
    const ci = (await post("/config-items", ciBody("REV"))).row;
    await post(`/config-items/${ci.id}/revisions`, { message: "first", approve: true });
    await rejectPhase("evidence");
    expect((await http("POST", `/config-items/${ci.id}/revisions`, { message: "second", approve: true }, randomUUID())).status).toBe(503);
    expect((await pool.query("SELECT status FROM qs_cm_revisions WHERE ci_id=$1", [ci.id])).rows).toEqual([{ status: "released" }]);
    expect((await pool.query("SELECT current_rev_label FROM qs_cm_config_items WHERE id=$1", [ci.id])).rows).toEqual([{ current_rev_label: "A" }]);
    expect(await primaryRows()).toHaveLength(8);
  });

  it("rolls back commit and repository/branch head changes when evidence fails", async () => {
    const repo = (await post("/repositories", { name: "retained heads" })).row;
    await rejectPhase("evidence");
    expect((await http("POST", `/repositories/${repo.id}/commits`, { message: "not committed" }, randomUUID())).status).toBe(503);
    expect((await pool.query("SELECT head_hash FROM qs_cm_repositories WHERE id=$1", [repo.id])).rows).toEqual([{ head_hash: null }]);
    expect((await pool.query("SELECT head_hash FROM qs_cm_branches WHERE repository_id=$1", [repo.id])).rows).toEqual([{ head_hash: null }]);
    expect((await pool.query("SELECT id FROM qs_cm_commits WHERE repository_id=$1", [repo.id])).rows).toEqual([]);
    expect(await primaryRows()).toHaveLength(4);
  });

  it("recovers an intentionally dropped post-commit HTTP reply without repeating the mutation", async () => {
    const key = randomUUID();
    await expect(http("POST", "/config-items", ciBody("LOST-REPLY"), key, 0, { "x-test-drop-reply": "yes" })).rejects.toThrow();
    const response = await http("POST", "/config-items", ciBody("LOST-REPLY"), key, 1);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "cm_operation_already_committed", receiptId: expect.any(Number) });
    expect(await primaryRows()).toHaveLength(4);
  });

  it("does not claim rollback when the transaction API loses the commit acknowledgement", async () => {
    const key = randomUUID();
    const transaction = db.transaction.bind(db);
    vi.spyOn(db, "transaction").mockImplementationOnce(transaction).mockImplementationOnce(async (...args: Parameters<typeof db.transaction>) => {
      await transaction(...args);
      throw Error("synthetic acknowledgement loss after commit");
    });
    const first = await http("POST", "/config-items", ciBody("LOST-ACK"), key);
    expect(first.status).toBe(503);
    expect(await first.json()).toMatchObject({ error: "cm_operation_unconfirmed", operationId: key });
    expect((await attemptRows()).at(-1).metadata.cmAttempt.outcome).toBe("unconfirmed");
    expect((await http("POST", "/config-items", ciBody("LOST-ACK"), key, 1)).status).toBe(409);
    expect(await primaryRows()).toHaveLength(4);
    expect((await attemptRows()).at(-1).metadata.cmAttempt.outcome).toBe("prior_commit_observed");
  });

  it.each([
    ["POST", "/config-items", {}, 400, "denied"],
    ["PATCH", "/config-items/9999999", { title: "private" }, 404, "rolled_back"],
    ["DELETE", "/config-items/9999999", undefined, 404, "rolled_back"],
    ["POST", "/config-items/9999999/revisions", { message: "private" }, 404, "rolled_back"],
    ["POST", "/baselines", {}, 400, "denied"],
    ["POST", "/baselines/9999999/approve", {}, 404, "rolled_back"],
    ["POST", "/repositories", {}, 400, "denied"],
    ["DELETE", "/repositories/9999999", undefined, 404, "rolled_back"],
    ["POST", "/repositories/9999999/commits", {}, 400, "denied"],
    ["POST", "/repositories/9999999/branches", {}, 400, "denied"],
    ["POST", "/repositories/9999999/tags", {}, 400, "denied"],
  ])("captures the denied/rolled-back %s %s attempt", async (method, path, body, status, outcome) => {
    const response = await http(method as string, path as string, body, randomUUID());
    expect(response.status).toBe(status);
    expect(response.headers.get("x-cm-attempt-capture")).toBe("recorded");
    const attempts = await attemptRows();
    expect(attempts).toHaveLength(2);
    expect(attempts[0].metadata.cmAttempt.stage).toBe("started");
    expect(attempts[0].metadata.projectId).toBeUndefined();
    expect(attempts[1].metadata).toMatchObject({
      projectId, cmAttempt: { outcome, httpStatus: status, projectScopeVerified: true },
    });
    expect(attempts[0].metadata.cmAttempt.attemptId).toBe(response.headers.get("x-cm-attempt-id"));
    expect(attempts[1].metadata.cmAttempt.attemptId).toBe(response.headers.get("x-cm-attempt-id"));
    expect(await primaryRows()).toEqual([]);
    expect((await pool.query("SELECT id FROM qs_cm_config_items WHERE project_id=$1", [projectId])).rows).toEqual([]);
  });

  it("captures known-actor scope denials without granting target-project evidence scope", async () => {
    const denied = await http("POST", "/config-items", ciBody("private scope"), randomUUID(), 0, { "x-test-actor": "foreign@example.invalid" });
    expect(denied.status).toBe(403);
    const attempts = await attemptRows();
    expect(attempts).toHaveLength(2);
    expect(attempts.at(-1).metadata.cmAttempt).toMatchObject({ outcome: "denied", projectScopeVerified: false });
    expect(attempts.every(r => r.metadata.projectId === undefined)).toBe(true);
    expect(JSON.stringify(attempts)).not.toMatch(/private scope|foreign@example|cm-atomic@example/);
    expect(await (await http("GET", "/audit")).json()).toEqual([]);
  });

  it("does not record unauthenticated requests or ordinary reads as authenticated mutation attempts", async () => {
    expect((await http("POST", "/config-items", ciBody("NO-AUTH"), randomUUID(), 0, { "x-test-actor": "" })).status).toBe(401);
    expect((await http("GET", "/config-items")).status).toBe(200);
    expect(await attemptRows()).toEqual([]);
  });

  it("matches Express case-insensitive and optional trailing-slash mutation routes", async () => {
    for (const path of ["/CONFIG-ITEMS", "/config-items/"]) {
      const response = await http("POST", path, {}, randomUUID());
      expect(response.status).toBe(400);
      expect(response.headers.get("x-cm-attempt-capture")).toBe("recorded");
    }
    expect(await attemptRows()).toHaveLength(4);
    await rejectAttempt("started");
    const response = await http("POST", "/CONFIG-ITEMS", ciBody("CASE-GATE"), randomUUID());
    expect(response.status).toBe(503);
    expect(await primaryRows()).toEqual([]);
  });

  it("covers every declared CM mutation with authenticated attempt admission, including Express path variants", async () => {
    const routes = [...readFileSync(new URL("./cm.ts", import.meta.url), "utf8")
      .matchAll(/router\.(post|patch|delete)\("([^"]+)"/g)];
    expect(routes).toHaveLength(11);
    for (const [, method, template] of routes) {
      const path = template.replace(":projectId", String(projectId)).replace(/:[A-Za-z]+/g, "9999999").toUpperCase() + "/";
      const response = await fetch(`${endpoints[0]}${path}`, {
        method: method.toUpperCase(), headers: { "x-test-actor": owner, "content-type": "application/json" },
        ...(method === "delete" ? {} : { body: JSON.stringify(method === "patch" ? { title: "synthetic missing item" } : {}) }),
      });
      expect([400, 404], `${method} ${template}`).toContain(response.status);
      expect(response.headers.get("x-cm-attempt-capture"), template).toBe("recorded");
    }
    expect(await attemptRows()).toHaveLength(22);
    expect(await primaryRows()).toEqual([]);
  });

  it.each([false, true])("blocks business dispatch on failed or unacknowledged admission (skip=%s)", async skip => {
    await rejectAttempt("started", skip);
    const response = await http("POST", "/config-items", ciBody("ADMISSION"), randomUUID());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: "cm_attempt_capture_unavailable", businessDispatched: false });
    expect(response.headers.get("x-cm-attempt-capture")).toBe("admission_unconfirmed");
    expect(await attemptRows()).toEqual([]);
    expect(await primaryRows()).toEqual([]);
    expect((await pool.query("SELECT id FROM qs_cm_config_items WHERE project_id=$1", [projectId])).rows).toEqual([]);
  });

  it("discloses a synthetic input-hash preparation failure without dispatching a mutation", async () => {
    const bridge = await import("../services/governedTrainingBridge.js");
    vi.spyOn(bridge, "canonical").mockImplementationOnce(() => { throw Error("synthetic hash preparation failure"); });
    const response = await http("POST", "/config-items", ciBody("HASH-PREPARATION"), randomUUID());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      error: "cm_attempt_capture_unavailable", businessDispatched: false,
      attemptId: response.headers.get("x-cm-attempt-id"),
    });
    expect(await attemptRows()).toEqual([]);
    expect(await primaryRows()).toEqual([]);
  });

  it.each([[200, false], [400, false], [503, false], [200, true]] as const)("keeps the original %s business response when terminal capture fails (skip=%s)", async (status, skip) => {
    await rejectAttempt("terminal", skip);
    if (status === 503) await rejectPhase("evidence");
    const response = await http("POST", "/config-items", status === 400 ? {} : ciBody("TERMINAL"), randomUUID());
    expect(response.status).toBe(status);
    expect(response.headers.get("x-cm-attempt-capture")).toBe("terminal_unconfirmed");
    expect(await response.json()).toMatchObject({ cmAttemptCapture: { status: "terminal_unconfirmed" } });
    expect(await attemptRows()).toHaveLength(1);
    expect(await primaryRows()).toHaveLength(status === 200 ? 4 : 0);
    expect((await pool.query("SELECT id FROM qs_cm_config_items WHERE project_id=$1", [projectId])).rows).toHaveLength(status === 200 ? 1 : 0);
  });

  it("blocks dispatch even when admission commits but its acknowledgement is lost", async () => {
    const transaction = db.transaction.bind(db);
    vi.spyOn(db, "transaction").mockImplementationOnce(async (...args: Parameters<typeof db.transaction>) => {
      await transaction(...args);
      throw Error("synthetic admission acknowledgement loss");
    });
    const response = await http("POST", "/config-items", ciBody("LOST-ADMISSION"), randomUUID());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ businessDispatched: false });
    expect(await attemptRows()).toHaveLength(1);
    expect(await primaryRows()).toEqual([]);
    expect((await pool.query("SELECT id FROM qs_cm_config_items WHERE project_id=$1", [projectId])).rows).toEqual([]);
  });

  it("does not retry or relabel a terminal write with a lost acknowledgement", async () => {
    const transaction = db.transaction.bind(db);
    vi.spyOn(db, "transaction").mockImplementationOnce(transaction).mockImplementationOnce(transaction)
      .mockImplementationOnce(async (...args: Parameters<typeof db.transaction>) => {
        await transaction(...args);
        throw Error("synthetic terminal acknowledgement loss");
      });
    const response = await http("POST", "/config-items", ciBody("LOST-TERMINAL"), randomUUID());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ cmAttemptCapture: { status: "terminal_unconfirmed" } });
    expect(await attemptRows()).toHaveLength(2);
    expect((await attemptRows()).at(-1).metadata.cmAttempt.outcome).toBe("committed");
    expect(await primaryRows()).toHaveLength(4);
  });

  it.each(["invalid", "9999999"])("does not attribute invalid or missing project %s to a verified scope", async id => {
    const response = await fetch(`${endpoints[0]}/projects/${id}/cm/config-items`, {
      method: "POST", headers: { "x-test-actor": owner, "content-type": "application/json" }, body: "{}",
    });
    expect(response.status).toBe(id === "invalid" ? 400 : 404);
    const attempts = await attemptRows();
    expect(attempts).toHaveLength(2);
    expect(attempts.at(-1).metadata.cmAttempt).toMatchObject({ outcome: "denied", projectScopeVerified: false });
    expect(attempts.every(r => r.metadata.projectId === undefined)).toBe(true);
  });

  it("does not promote a lost rollback acknowledgement to confirmed rollback", async () => {
    const transaction = db.transaction.bind(db);
    vi.spyOn(db, "transaction").mockImplementationOnce(transaction).mockImplementationOnce(async (...args: Parameters<typeof db.transaction>) => {
      try { return await transaction(...args); } catch { throw Error("synthetic rollback acknowledgement loss"); }
    });
    const response = await http("PATCH", "/config-items/9999999", { title: "private" }, randomUUID());
    expect(response.status).toBe(503);
    expect((await attemptRows()).at(-1).metadata.cmAttempt.outcome).toBe("unconfirmed");
  });

  it("keeps failed primary evidence rollback visible in the independent attempt chain", async () => {
    await rejectPhase("evidence");
    expect((await http("POST", "/config-items", ciBody("ROLLBACK"), randomUUID())).status).toBe(503);
    expect(await primaryRows()).toEqual([]);
    expect((await attemptRows()).at(-1).metadata.cmAttempt).toMatchObject({ outcome: "rolled_back", httpStatus: 503 });
    const { loadAndVerifyChain } = await import("../lib/audit-chain.js");
    const result = await loadAndVerifyChain("cm-attempts", 2000, 200_000, { explicitKey: "isolated-cm-stream-fixture-not-a-deployment-key" });
    expect(result.valid).toBe(true);
    const audit = await (await http("GET", "/audit")).json() as any[];
    expect(audit).toHaveLength(1);
    expect(audit[0].metadata.cmAttempt.outcome).toBe("rolled_back");
    const report = await (await http("GET", "/records-export")).text();
    expect(report).toContain("attempt receipt");
    expect(report).toContain("rolled_back");
  });

  it("preserves committed success when the secondary training signal fails", async () => {
    fixture.emit.mockRejectedValueOnce(Error("private secondary failure"));
    expect((await http("POST", "/config-items", ciBody("SECONDARY"), randomUUID())).status).toBe(200);
    expect(await primaryRows()).toHaveLength(4);
  });

  it("rejects foreign actors and invalid operation IDs without primary writes", async () => {
    expect((await http("POST", "/config-items", ciBody("NO"), randomUUID(), 0, { "x-test-actor": "foreign@example.invalid" })).status).toBe(403);
    expect((await http("POST", "/config-items", ciBody("NO"), "not-a-uuid")).status).toBe(400);
    expect(await primaryRows()).toEqual([]);
  });

  it("uses fresh IDs for headerless requests without promising cross-request deduplication", async () => {
    const first = await http("POST", "/config-items", ciBody("HEADER-A"));
    const second = await http("POST", "/config-items", ciBody("HEADER-B"));
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.headers.get("x-cm-operation-id")).not.toBe(second.headers.get("x-cm-operation-id"));
    expect(await primaryRows()).toHaveLength(8);
  });
  it("keeps the released pointer through a draft, freezes it, and supersedes the correct predecessor", async () => {
    const ci = (await post("/config-items", ciBody("LIFECYCLE"))).row;
    const a = (await post(`/config-items/${ci.id}/revisions`, { message: "released A", approve: true })).revision;
    await post(`/config-items/${ci.id}/revisions`, { message: "draft B", approve: false });
    const before = (await post("/baselines", { baselineRef: "BEFORE", name: "prior release" })).row;
    expect(before.snapshot).toMatchObject([{ ciId: ci.id, revId: a.id, contentHash: a.contentHash }]);
    await post(`/config-items/${ci.id}/revisions`, { message: "released C", approve: true });
    const after = (await post("/baselines", { baselineRef: "AFTER", name: "new release" })).row;
    const diff = await (await http("GET", `/baselines/${before.id}/diff/${after.id}`)).json() as any;
    expect(diff.changed).toHaveLength(1); expect(diff.unchanged).toHaveLength(0);
    const rows = (await pool.query("SELECT rev_label,status FROM qs_cm_revisions WHERE ci_id=$1 ORDER BY id", [ci.id])).rows;
    expect(rows).toEqual([{ rev_label: "A", status: "superseded" }, { rev_label: "B", status: "draft" }, { rev_label: "C", status: "released" }]);
  });
  it("canonicalizes submitted baseline entries and rejects forged hashes, duplicates and draft revisions", async () => {
    const ci = (await post("/config-items", ciBody("SNAPSHOT"))).row;
    const released = (await post(`/config-items/${ci.id}/revisions`, { message: "released", approve: true })).revision;
    const entry = { ciId: ci.id, revId: released.id, contentHash: released.contentHash, ciNumber: "forged label" };
    const canonical = (await post("/baselines", { baselineRef: "CANONICAL", name: "snapshot", snapshot: [entry] })).row;
    expect(canonical.snapshot[0].ciNumber).toBe("SNAPSHOT");
    const draft = (await post(`/config-items/${ci.id}/revisions`, { message: "not released", approve: false })).revision;
    for (const snapshot of [
      [{ ...entry, contentHash: "forged" }], [entry, entry],
      [{ ...entry, ciId: ci.id + 1000000 }],
      [{ ciId: ci.id, revId: draft.id, contentHash: draft.contentHash }], {},
    ]) {
      const response = await http("POST", "/baselines", { baselineRef: randomUUID(), name: "rejected snapshot", snapshot }, randomUUID());
      expect(response.status).toBe(400);
    }
    expect((await pool.query("SELECT id FROM qs_cm_baselines WHERE project_id=$1", [projectId])).rows).toHaveLength(1);
  });
  it("refuses foreign tag links, missing branch sources and fabricated commit parents", async () => {
    const repo = (await post("/repositories", { name: "reference checks", defaultBranch: "trunk" })).row;
    const commit = (await post(`/repositories/${repo.id}/commits`, { message: "initial" })).commit;
    expect(commit.branchName).toBe("trunk");
    const [foreign] = await db.insert(projectsTable).values({ name: "foreign fixture", ownerEmail: "other@example.invalid" }).returning();
    const bl = await pool.query("INSERT INTO qs_cm_baselines(project_id,baseline_ref,name) VALUES($1,'FOREIGN','foreign') RETURNING id", [foreign.id]);
    for (const body of [
      { name: "missing", commitHash: "a".repeat(40) },
      { name: "foreign baseline", commitHash: commit.commitHash, baselineId: bl.rows[0].id },
    ]) expect((await http("POST", `/repositories/${repo.id}/tags`, body, randomUUID())).status).toBe(400);
    expect((await http("POST", `/repositories/${repo.id}/branches`, { name: "invalid", fromBranch: "missing" }, randomUUID())).status).toBe(400);
    expect((await http("POST", `/repositories/${repo.id}/commits`, { message: "invalid", parentHashes: ["foreign-hash"] }, randomUUID())).status).toBe(400);
    expect((await pool.query("SELECT id FROM qs_cm_tags WHERE repository_id=$1", [repo.id])).rows).toHaveLength(0);
    expect((await http("DELETE", `/repositories/${repo.id}`, undefined, randomUUID())).status).toBe(409);
    expect((await pool.query("SELECT id FROM qs_cm_commits WHERE repository_id=$1", [repo.id])).rows).toHaveLength(1);
  });
  it("exports all five workflow families and exposes primary receipts separately from secondary events", async () => {
    const ci = (await post("/config-items", ciBody("REPORT"))).row;
    await post(`/config-items/${ci.id}/revisions`, { message: "released report source", approve: true });
    const bl = (await post("/baselines", { baselineRef: "REPORT-BL", name: "report baseline" })).row;
    await post(`/baselines/${bl.id}/approve`, {});
    const repo = (await post("/repositories", { name: "report repository" })).row;
    const commit = (await post(`/repositories/${repo.id}/commits`, { message: "report commit" })).commit;
    await post(`/repositories/${repo.id}/branches`, { name: "report-branch", fromBranch: "main" });
    await post(`/repositories/${repo.id}/tags`, { name: "report-tag", commitHash: commit.commitHash, baselineId: bl.id });
    const audit = await (await http("GET", "/audit?limit=200")).json() as any[];
    expect(audit.filter(r => r.metadata.governance)).toHaveLength(32);
    expect(audit.some(r => r.eventType === "cm.repo.created")).toBe(true);
    const response = await http("GET", "/records-export");
    expect(response.headers.get("content-type")).toContain("text/markdown");
    expect(response.headers.get("cache-control")).toBe("no-store");
    const report = await response.text();
    for (const value of ["REPORT", "REPORT-BL", "report repository", "report-branch", "report-tag", "primary receipt", "secondary event", "repeatable-read", "Retention schedule"]) expect(report).toContain(value);
    const preview = await (await http("GET", "/records-export?format=json")).json() as any;
    expect(preview.counts).toEqual({ cis: 1, baselines: 1, repos: 1, changes: 0 });
    expect(preview.markdown).toContain(commit.commitHash);
  });
  it("does not send a partial report if the snapshot transaction fails", async () => {
    vi.spyOn(db, "transaction").mockRejectedValueOnce(Error("synthetic snapshot failure"));
    const response = await http("GET", "/records-export");
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "cm_records_snapshot_unavailable" });
  });
  it("does not import another project's children through a corrupt cross-project change-request link", async () => {
    await post("/config-items", ciBody("OWN-REPORT"));
    const cr = await pool.query(`INSERT INTO qs_change_log(project_id,change_ref,title,date_submitted)
      VALUES($1,'LOCAL-CR','local control',CURRENT_DATE) RETURNING id`, [projectId]);
    const [foreign] = await db.insert(projectsTable).values({ name: "foreign report fixture", ownerEmail: "foreign@example.invalid" }).returning();
    const ci = await pool.query(`INSERT INTO qs_cm_config_items(project_id,ci_number,ci_type,title)
      VALUES($1,'FOREIGN-CI','document','foreign source') RETURNING id`, [foreign.id]);
    await pool.query(`INSERT INTO qs_cm_revisions(ci_id,rev_label,content_hash,change_request_id)
      VALUES($1,'A','foreign-revision-digest',$2)`, [ci.rows[0].id, cr.rows[0].id]);
    const repo = await pool.query(`INSERT INTO qs_cm_repositories(project_id,name) VALUES($1,'foreign-repo') RETURNING id`, [foreign.id]);
    await pool.query(`INSERT INTO qs_cm_commits(repository_id,commit_hash,message,change_request_id)
      VALUES($1,'foreign-commit-digest','foreign message',$2)`, [repo.rows[0].id, cr.rows[0].id]);
    const response = await http("GET", "/records-export");
    expect(response.status).toBe(200);
    const report = await response.text();
    expect(report).not.toMatch(/foreign-revision|foreign-commit|foreign-repo|FOREIGN-CI/);
    expect(report.split("\n").find(line => line.startsWith("| LOCAL-CR |"))).toMatch(/\| 0 \| 0 \| 0 \|$/);
  });
  it("does not count EVM bridge entries as unchanged configuration items", async () => {
    const a = (await post("/baselines", { baselineRef: "EVM-A", name: "before", includeAllReleased: false })).row;
    const b = (await post("/baselines", { baselineRef: "EVM-B", name: "after", includeAllReleased: false })).row;
    for (const [id, bac] of [[a.id, 10], [b.id, 20]]) {
      await pool.query("UPDATE qs_cm_baselines SET snapshot=$1::jsonb WHERE id=$2", [JSON.stringify([{ kind: "evmBridge", evmBaselineId: 1, snapshotBac: bac }]), id]);
    }
    const response = await http("GET", `/baselines/${a.id}/diff/${b.id}`);
    expect(await response.json()).toMatchObject({
      added: [], removed: [], changed: [], unchanged: [], evmBridge: { changed: true },
    });
  });
  it("keeps one export snapshot while an independent HTTP writer commits between its reads", async () => {
    const ci = (await post("/config-items", ciBody("SNAPSHOT-SOURCE"))).row;
    await post(`/config-items/${ci.id}/revisions`, { message: "snapshot revision", approve: true });
    await pool.query(`CREATE VIEW ${fixture.schema}.qs_cm_revisions AS
      SELECT r.* FROM public.qs_cm_revisions r CROSS JOIN (SELECT pg_sleep(1.5)) AS bounded_read_pause`);
    try {
      const pending = http("GET", "/records-export");
      await vi.waitFor(async () => {
        const waiting = await pool.query(`SELECT 1 FROM pg_stat_activity
          WHERE datname=current_database() AND wait_event='PgSleep' AND query LIKE '%qs_cm_revisions%'`);
        expect(waiting.rows.length).toBeGreaterThan(0);
      }, { interval: 10, timeout: 1000 });
      const writer = await http("PATCH", `/config-items/${ci.id}`, { title: "changed-after-read-start" }, randomUUID(), 1);
      expect(writer.status).toBe(200);
      const response = await pending; expect(response.status).toBe(200);
      const report = await response.text();
      expect(report).toContain("private SNAPSHOT-SOURCE");
      expect(report).not.toContain("changed-after-read-start");
      expect(report).not.toContain("cm.config-item.update");
      await pool.query(`DROP VIEW ${fixture.schema}.qs_cm_revisions`);
      const next = await (await http("GET", "/records-export")).text();
      expect(next).toContain("changed-after-read-start"); expect(next).toContain("cm.config-item.update");
    } finally {
      await pool.query(`DROP VIEW IF EXISTS ${fixture.schema}.qs_cm_revisions`);
    }
  });
  it("rejects a historical administrator claim on reads and writes", async () => {
    const stale = { "x-test-actor": "removed-admin@example.invalid", "x-test-stale-admin": "true" };
    expect((await http("GET", "/config-items", undefined, undefined, 0, stale)).status).toBe(403);
    expect((await http("POST", "/config-items", ciBody("STALE"), randomUUID(), 0, stale)).status).toBe(403);
    expect(await primaryRows()).toHaveLength(0);
    const attempts = await attemptRows();
    expect(attempts.at(-1).metadata.cmAttempt.outcome).toBe("denied");
  });

  it("rechecks removed administrator authority inside the business transaction", async () => {
    const operationId = randomUUID();
    const mutate = vi.fn();
    await expect(runCmMutation({
      verifiedEmail: "removed-admin@example.invalid", verifiedIsAdmin: true,
      headers: {}, params: { projectId }, body: {}, get: () => operationId,
    } as any, { locals: {}, setHeader: vi.fn() } as any, projectId, "cm.config-item.create", mutate))
      .rejects.toMatchObject({ status: 403, body: { error: "project_access_denied" } });
    expect(mutate).not.toHaveBeenCalled();
    expect(await primaryRows()).toHaveLength(0);
  });

  it("keeps foreign actors out of all five read families and validates audit limits", async () => {
    for (const path of ["/config-items", "/baselines", "/repositories", "/records-export", "/audit"]) {
      expect((await http("GET", path, undefined, undefined, 0, { "x-test-actor": "foreign@example.invalid" })).status).toBe(403);
    }
    for (const limit of ["NaN", "-1", "0", "1.5"]) expect((await http("GET", `/audit?limit=${limit}`)).status).toBe(400);
  });
});
