import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const adapterHarness = vi.hoisted(() => ({
  delegate: null as null | ((toolId: string, action: string, payload: unknown) => Promise<unknown>),
  adminActive: true, approverActive: true,
}));

vi.mock("../lib/governance-approvers.js", () => ({
  canApproveAs: (req: any, selected?: string) =>
    adapterHarness.approverActive &&
    ["owner@example.test", "admin@example.test"].includes(req.verifiedEmail) &&
    (!selected || selected === req.verifiedEmail),
  isSuperAdminEmail: (email: string) => ["owner@example.test", "admin@example.test"].includes(email),
  governanceApprovers: () => ["owner@example.test", "admin@example.test"].map(email => ({ email })),
}));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (req.headers["x-test-auth"] !== "yes") return res.status(401).json({ ok: false });
    req.verifiedEmail = req.headers["x-test-email"] ?? "owner@example.test";
    return next();
  },
  getUserEmail: (req: any) => req.verifiedEmail ?? null,
  isAdmin: (email: string | null) => adapterHarness.adminActive && email?.toLowerCase() === "admin@example.test",
}));

vi.mock("../lib/governance-action.js", () => ({
  appendGovernanceAction: vi.fn(async () => ({ rowId: 1 })),
}));

vi.mock("../lib/guardian-governor.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/guardian-governor.js")>();
  adapterHarness.delegate = actual.safeAdapter;
  return {
    ...actual,
    safeAdapter: vi.fn((...args: Parameters<typeof actual.safeAdapter>) => actual.safeAdapter(...args)),
  };
});

import { and, eq, sql } from "drizzle-orm";
import {
  db, pool, guardianAgentsTable, guardianToolsTable, guardianPoliciesTable,
  guardianApprovalsTable, guardianProposalsTable, guardianGovernorReceiptsTable,
  projectsTable,
} from "@workspace/db";
import guardianGovernorRouter from "./guardian-governor.js";
import { appendGovernanceAction } from "../lib/governance-action.js";
import { readAuditCollectionHealth } from "../services/auditCollectionHealth.js";
import {
  canonical, GOVERNOR_GENESIS_HASH, governorReceiptPreimage, recoverStaleExecuting, safeAdapter, sha256,
} from "../lib/guardian-governor.js";
import { assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";

const OWNER = "owner@example.test";
const ADMIN = "admin@example.test";
const OTHER_OWNER = "other-owner@example.test";
const PAYLOAD = { value: 7, nested: { z: true, a: "ok" } };
const EPHEMERAL_INTEGRATION_REQUESTED =
  process.env.EPHEMERAL_DATABASE_TESTS === "1" || Boolean(process.env.GUARDIAN_GOVERNOR_TEST_ROOT);
const ACTIONS = {
  allowedAgentIds: ["agent-a"],
  allowedToolActions: { "echo.record": ["record"], "hash.sha256": ["hash"] },
  riskByAction: { record: "low", hash: "low" },
  approvalRequired: { record: true, hash: false },
  maxPayloadBytes: 100_000,
};

type Listener = { server: http.Server; base: string };
const listeners: Listener[] = [];
const projectIds: number[] = [];
let projectId = 0;
let requestSerial = 0;

function startHttpInstance(): Promise<Listener> {
  const app = express();
  app.use(express.json());
  app.use((req: any, _res, next) => {
    req.log = { error: vi.fn() };
    next();
  });
  app.use("/api/guardian-governor", guardianGovernorRouter);
  const server = http.createServer(app);
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.removeListener("error", reject);
      const listener = { server, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
      listeners.push(listener);
      resolve(listener);
    });
  });
}

let firstListener: Listener;
let secondListener: Listener;

async function request(
  method: string,
  path: string,
  body?: unknown,
  options: { actor?: "owner" | "admin" | "other-owner"; instance?: Listener } = {},
) {
  const listener = options.instance ?? firstListener;
  const headers: Record<string, string> = {
    "x-test-auth": "yes",
    "x-test-email": options.actor === "admin" ? ADMIN : options.actor === "other-owner" ? OTHER_OWNER : OWNER,
  };
  if (body !== undefined) headers["content-type"] = "application/json";
  return fetch(`${listener.base}/api/guardian-governor${path}`, {
    method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function postJson(path: string, body: unknown, options: { actor?: "owner" | "admin" | "other-owner"; instance?: Listener } = {}) {
  const response = await request("POST", path, body, options);
  return { response, body: await response.json() as Record<string, any> };
}

async function configureProject() {
  const agent = await postJson("/agents", { projectId, agentId: "agent-a", metadata: { fixture: true } });
  expect(agent.response.status).toBe(201);
  const toolEcho = await postJson("/tools", { projectId, toolId: "echo.record", actionScopes: ["record"] });
  expect(toolEcho.response.status).toBe(201);
  const toolHash = await postJson("/tools", { projectId, toolId: "hash.sha256", actionScopes: ["hash"] });
  expect(toolHash.response.status).toBe(201);
  const policy = await postJson("/policies", { projectId, document: ACTIONS });
  expect(policy.response.status).toBe(201);
  const active = await postJson(`/policies/${policy.body.policy.version}/activate`, { projectId });
  expect(active.response.status).toBe(200);
}

function proposalBody(proposalId: string, payload: unknown = PAYLOAD, toolId = "echo.record", action = "record") {
  return { projectId, agentId: "agent-a", toolId, action, proposalId, payload };
}

async function createProposal(proposalId: string, payload: unknown = PAYLOAD, toolId = "echo.record", action = "record") {
  const { response, body } = await postJson("/proposals", proposalBody(proposalId, payload, toolId, action));
  expect(response.status).toBe(201);
  return body.proposal as {
    proposalId: string; payload: unknown; leaseId: string; leaseExpiresAt: string; state: string;
  };
}

async function approve(proposalId: string) {
  const result = await postJson("/approvals", { projectId, proposalId });
  expect(result.response.status).toBe(201);
  return result.body;
}

async function execute(proposal: { proposalId: string; payload: unknown; leaseId: string }, data = proposal.payload, instance?: Listener) {
  return request("POST", "/execute", {
    projectId, proposalId: proposal.proposalId, leaseId: proposal.leaseId, payload: data,
  }, { instance });
}

async function storedProposal(proposalId: string) {
  const [row] = await db.select().from(guardianProposalsTable).where(and(
    eq(guardianProposalsTable.projectId, projectId),
    eq(guardianProposalsTable.proposalId, proposalId),
  ));
  return row;
}

async function receipts() {
  return db.select().from(guardianGovernorReceiptsTable)
    .where(eq(guardianGovernorReceiptsTable.projectId, projectId))
    .orderBy(guardianGovernorReceiptsTable.sequence);
}

function verifyReceiptChain(rows: Awaited<ReturnType<typeof receipts>>) {
  let predecessorHash = GOVERNOR_GENESIS_HASH;
  rows.forEach((row, index) => {
    expect(row.sequence).toBe(index + 1);
    expect(row.predecessorHash).toBe(predecessorHash);
    const preimage = governorReceiptPreimage({
      projectId: row.projectId,
      sequence: row.sequence,
      eventType: row.eventType,
      outcome: row.outcome,
      proposalId: row.proposalId,
      agentId: row.agentId,
      toolId: row.toolId,
      action: row.action,
      payloadHash: row.payloadHash,
      policyVersion: row.policyVersion,
      policyDigest: row.policyDigest,
      actor: row.actor,
      detail: row.detail,
      predecessorHash,
    });
    expect(row.receiptHash).toBe(sha256(preimage));
    predecessorHash = row.receiptHash;
  });
}

function resetAdapter() {
  vi.mocked(safeAdapter).mockReset();
  vi.mocked(safeAdapter).mockImplementation((...args) => adapterHarness.delegate!(...args));
}

async function getDistinctPinnedConnections() {
  const first = await pool.connect();
  const second = await pool.connect();
  try {
    const firstPid = await first.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
    const secondPid = await second.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
    expect(firstPid.rows[0].pid).not.toBe(secondPid.rows[0].pid);
    return { first, second, pids: [firstPid.rows[0].pid, secondPid.rows[0].pid] };
  } catch (error) {
    first.release();
    second.release();
    throw error;
  }
}

async function waitForLockWaiters(minimum: number, deadlineMs = 8_000) {
  const monitor = await pool.connect();
  const deadline = Date.now() + deadlineMs;
  try {
    while (Date.now() < deadline) {
      const result = await monitor.query<{
        waiter_pid: number; blocker_pid: number; waiting_query: string;
      }>(`
        SELECT waiter.pid AS waiter_pid, blocker.pid AS blocker_pid, waiter.query AS waiting_query
        FROM pg_stat_activity AS waiter
        CROSS JOIN LATERAL unnest(pg_blocking_pids(waiter.pid)) AS blocking(pid)
        JOIN pg_stat_activity AS blocker ON blocker.pid = blocking.pid
        WHERE waiter.datname = current_database()
          AND waiter.wait_event_type = 'Lock'
          AND waiter.query ILIKE '%pg_advisory_xact_lock%'
      `);
      if (result.rows.length >= minimum) return result.rows;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(`Timed out waiting for ${minimum} PostgreSQL advisory-lock waiter(s)`);
  } finally {
    monitor.release();
  }
}

async function makeAdapterBarrier() {
  let entered!: () => void;
  let release!: () => void;
  const adapterEntered = new Promise<void>((resolve) => { entered = resolve; });
  const hold = new Promise<void>((resolve) => { release = resolve; });
  vi.mocked(safeAdapter).mockImplementationOnce(async (...args) => {
    entered();
    await hold;
    return adapterHarness.delegate!(...args);
  });
  return { adapterEntered, release };
}

beforeAll(async () => {
  // A missing runner, wrong database, or non-disposable server fails here before
  // this file performs any test writes.
  await assertGovernorTestDatabase(pool);
  firstListener = await startHttpInstance();
  secondListener = await startHttpInstance();
}, 20_000);

beforeEach(async () => {
  adapterHarness.adminActive = true; adapterHarness.approverActive = true;
  resetAdapter();
  vi.mocked(appendGovernanceAction).mockResolvedValue({ rowId: 1 } as any);
  const [project] = await db.insert(projectsTable).values({
    name: `guardian-governor-integration-${Date.now()}-${++requestSerial}`,
    ownerEmail: OWNER,
    status: "active",
  }).returning({ id: projectsTable.id });
  projectId = project.id;
  projectIds.push(projectId);
  await configureProject();
}, 20_000);

afterAll(async () => {
  for (const listener of listeners) {
    await new Promise<void>((resolve, reject) => listener.server.close((error) => error ? reject(error) : resolve()));
  }
  if (projectIds.length) {
    for (const table of [
      "guardian_governor_receipts", "guardian_governor_approvals", "guardian_governor_proposals",
      "guardian_governor_policies", "guardian_governor_agents", "guardian_governor_tools",
    ]) await pool.query(`DELETE FROM ${table} WHERE project_id = ANY($1::int[])`, [projectIds]);
    await pool.query("DELETE FROM qs_projects WHERE id = ANY($1::int[])", [projectIds]);
  }
  await pool.end();
}, 20_000);

const integrationSuite = EPHEMERAL_INTEGRATION_REQUESTED ? describe : describe.skip;

integrationSuite("Guardian Governor real PostgreSQL HTTP integration", () => {
  async function legacyClaim(name: string) {
    const proposal = await createProposal(name, "synthetic interrupted validation", "hash.sha256", "hash");
    await db.update(guardianProposalsTable).set({ state: "executing", executingAt: new Date(0) })
      .where(and(eq(guardianProposalsTable.projectId, projectId), eq(guardianProposalsTable.proposalId, name)));
    return proposal;
  }

  it("pages metadata across owned projects, excludes expired/approved requests and rechecks access and roles", async () => {
    const firstProject = projectId;
    await createProposal("attention-first");
    await createProposal("attention-expired");
    await db.update(guardianProposalsTable).set({ leaseExpiresAt: new Date(0) }).where(and(
      eq(guardianProposalsTable.projectId, projectId), eq(guardianProposalsTable.proposalId, "attention-expired")));
    await createProposal("attention-approved");
    await approve("attention-approved");
    await createProposal("attention-denied");
    const deniedProposal = await storedProposal("attention-denied");
    expect((await request("POST", "/decisions", { projectId, proposalId: deniedProposal.proposalId,
      decision: "deny", expectedPayloadHash: deniedProposal.payloadHash, expectedPolicyDigest: deniedProposal.policyDigest })).status).toBe(201);
    const [second] = await db.insert(projectsTable).values({ name: "Second owned project", ownerEmail: OWNER, status: "active" }).returning();
    projectIds.push(second.id); projectId = second.id;
    await configureProject(); await createProposal("attention-second");
    const [foreign] = await db.insert(projectsTable).values({ name: "Private other owner", ownerEmail: OTHER_OWNER, status: "active" }).returning();
    projectIds.push(foreign.id);
    await db.insert(guardianProposalsTable).values({
      projectId: foreign.id, proposalId: "foreign-request", agentId: "foreign-agent", toolId: "echo.record", action: "record",
      payload: { secret: "never in summary" }, payloadHash: "a".repeat(64), policyDigest: "b".repeat(64),
      policyVersion: 1, approvalRequired: true, leaseId: "foreign-lease", leaseExpiresAt: new Date(Date.now() + 600000),
    });
    const firstResponse = await request("GET", "/attention?limit=1");
    expect(firstResponse.status).toBe(200);
    expect(firstResponse.headers.get("cache-control")).toContain("no-store");
    const first = await firstResponse.json();
    expect(first.items).toHaveLength(1);
    expect(first.items[0]).toMatchObject({ projectId: firstProject, proposalId: "attention-first" });
    expect(first.items[0]).not.toHaveProperty("payload");
    expect(first.canApprove).toBe(true);
    const next = await (await request("GET", `/attention?limit=1&after=${first.nextCursor}`)).json();
    expect(next.items[0]).toMatchObject({ projectId: second.id, projectName: "Second owned project" });
    expect(next.nextCursor).toBeNull();
    const admin = await (await request("GET", "/attention", undefined, { actor: "admin" })).json();
    expect(admin.items.some((item: any) => item.projectId === foreign.id)).toBe(true);
    adapterHarness.adminActive = false; adapterHarness.approverActive = false;
    const revoked = await (await request("GET", "/attention", undefined, { actor: "admin" })).json();
    expect(revoked.items).toEqual([]); expect(revoked.canApprove).toBe(false);
    const roleRevoked = await (await request("GET", "/attention")).json();
    expect(roleRevoked.items).toHaveLength(2); expect(roleRevoked.canApprove).toBe(false);
    expect((await request("POST", "/decisions", { projectId, proposalId: "attention-second", decision: "approve",
      expectedPayloadHash: "a".repeat(64), expectedPolicyDigest: "b".repeat(64) })).status).toBe(403);
    await db.update(projectsTable).set({ ownerEmail: OTHER_OWNER }).where(eq(projectsTable.id, second.id));
    const ownerChanged = await (await request("GET", `/attention?after=${first.nextCursor}`)).json();
    expect(ownerChanged.items).toEqual([]);
    const otherAccount = await (await request("GET", "/attention", undefined, { actor: "other-owner" })).json();
    expect(otherAccount.items.map((item: any) => item.projectId).sort()).toEqual([second.id, foreign.id].sort());
    for (const query of ["limit=51", "after=-1", "after=oops", "projectId=1"]) {
      expect((await request("GET", `/attention?${query}`)).status).toBe(400);
    }
    expect((await fetch(`${firstListener.base}/api/guardian-governor/attention`)).status).toBe(401);
    projectId = firstProject;
    verifyReceiptChain(await receipts());
  });

  it("reconciles a legacy claim as linked unknown evidence without invoking or retrying an adapter", async () => {
    const proposal = await legacyClaim("recovery-unknown");
    const beforeRecovery = readAuditCollectionHealth().recovery;
    expect(await recoverStaleExecuting()).toEqual({ selected: 1, recovered: 1, skipped: 0, failed: 0, scanFailed: false });
    expect(readAuditCollectionHealth().recovery).toMatchObject({
      unknownRetained: beforeRecovery.unknownRetained + 1, lastPass: { selected: 1, recovered: 1, scanFailed: false },
    });
    const row = await storedProposal(proposal.proposalId);
    const receipt = (await receipts()).find(r => r.id === row?.executionReceiptId)!;
    expect(row).toMatchObject({ state: "unknown", executionReceiptHash: receipt.receiptHash });
    expect(receipt).toMatchObject({ eventType: "execution.recovery", outcome: "unknown",
      detail: { reasonCode: "stale_execution_unresolved", automaticRetry: false, leaseId: proposal.leaseId } });
    expect(safeAdapter).not.toHaveBeenCalled();
    expect(await recoverStaleExecuting()).toMatchObject({ selected: 0, recovered: 0, failed: 0 });
    expect((await execute(proposal)).status).toBe(409);
    expect((await storedProposal(proposal.proposalId))?.executionReceiptId).toBe(receipt.id);
    const document = await (await request("GET", `/evidence?projectId=${projectId}`)).json();
    const directory = mkdtempSync(join(tmpdir(), "governor-recovery-export-"));
    try {
      const file = join(directory, "evidence.json");
      writeFileSync(file, JSON.stringify(document));
      expect(() => execFileSync(process.execPath, ["scripts/verify-guardian-governor-offline.mjs", file])).not.toThrow();
    } finally { rmSync(directory, { recursive: true, force: true }); }
    verifyReceiptChain(await receipts());
  });

  it("rechecks the locked row and skips a claim refreshed after the scan", async () => {
    const proposal = await legacyClaim("recovery-refreshed");
    const blocker = await pool.connect();
    let recovering: ReturnType<typeof recoverStaleExecuting> | undefined;
    try {
      await blocker.query("BEGIN");
      await blocker.query("SELECT pg_advisory_xact_lock($1)", [projectId]);
      recovering = recoverStaleExecuting();
      await waitForLockWaiters(1);
      await blocker.query("UPDATE guardian_governor_proposals SET executing_at = now() WHERE project_id=$1 AND proposal_id=$2", [projectId, proposal.proposalId]);
      await blocker.query("COMMIT");
      expect(await recovering).toMatchObject({ selected: 1, recovered: 0, skipped: 1, failed: 0 });
      expect((await storedProposal(proposal.proposalId))?.state).toBe("executing");
      expect((await receipts()).some(r => r.eventType === "execution.recovery")).toBe(false);
    } finally {
      await blocker.query("ROLLBACK");
      blocker.release();
      await recovering;
      await db.update(guardianProposalsTable).set({ state: "invalidated" })
        .where(eq(guardianProposalsTable.projectId, projectId));
    }
  });

  it("serializes concurrent recovery without duplicate receipts", async () => {
    await legacyClaim("recovery-concurrent");
    const reports = await Promise.all([recoverStaleExecuting(), recoverStaleExecuting()]);
    expect(reports.reduce((sum, report) => sum + report.recovered, 0)).toBe(1);
    expect(reports.reduce((sum, report) => sum + report.failed, 0)).toBe(0);
    expect((await receipts()).filter(r => r.eventType === "execution.recovery")).toHaveLength(1);
    verifyReceiptChain(await receipts());
  });

  it("retains committed progress and rolls back a later recovery receipt failure", async () => {
    const first = await legacyClaim("recovery-partial-first");
    const second = await legacyClaim("recovery-partial-second");
    const third = await legacyClaim("recovery-partial-third");
    const name = `recovery_reject_${projectId}`;
    await pool.query(`CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.project_id = TG_ARGV[0]::integer AND NEW.proposal_id = TG_ARGV[1]
          AND NEW.event_type = 'execution.recovery' THEN RAISE EXCEPTION 'synthetic recovery receipt failure'; END IF;
        RETURN NEW;
      END $$`);
    await pool.query(`CREATE TRIGGER ${name} BEFORE INSERT ON guardian_governor_receipts
      FOR EACH ROW EXECUTE FUNCTION ${name}('${projectId}', '${second.proposalId}')`);
    try {
      expect(await recoverStaleExecuting()).toEqual({ selected: 3, recovered: 2, skipped: 0, failed: 1, scanFailed: false });
      expect((await storedProposal(first.proposalId))?.state).toBe("unknown");
      expect((await storedProposal(third.proposalId))?.state).toBe("unknown");
      expect(await storedProposal(second.proposalId)).toMatchObject({ state: "executing", executionReceiptId: null });
      expect((await receipts()).filter(r => r.eventType === "execution.recovery")).toHaveLength(2);
    } finally {
      await pool.query(`DROP TRIGGER ${name} ON guardian_governor_receipts`);
      await pool.query(`DROP FUNCTION ${name}()`);
    }
    expect(await recoverStaleExecuting()).toMatchObject({ selected: 1, recovered: 1, failed: 0 });
    expect((await receipts()).filter(r => r.eventType === "execution.recovery")).toHaveLength(3);
    verifyReceiptChain(await receipts());
  });

  it("bounds a blocked recovery lock without changing the claim", async () => {
    const proposal = await legacyClaim("recovery-lock-timeout");
    const blocker = await pool.connect();
    try {
      await blocker.query("BEGIN");
      await blocker.query("SELECT pg_advisory_xact_lock($1)", [projectId]);
      const started = Date.now();
      expect(await recoverStaleExecuting()).toMatchObject({ selected: 1, recovered: 0, failed: 1 });
      expect(Date.now() - started).toBeLessThan(5000);
      expect(await storedProposal(proposal.proposalId)).toMatchObject({ state: "executing", executionReceiptId: null });
      expect((await receipts()).some(r => r.eventType === "execution.recovery")).toBe(false);
    } finally {
      await blocker.query("ROLLBACK");
      blocker.release();
    }
    expect(await recoverStaleExecuting()).toMatchObject({ selected: 1, recovered: 1, failed: 0 });
  });

  it("reports scan outages explicitly and rejects invalid ages without a transaction", async () => {
    const transaction = vi.spyOn(db, "transaction").mockRejectedValueOnce(new Error("synthetic unavailable storage"));
    try {
      expect(await recoverStaleExecuting()).toEqual({ selected: 0, recovered: 0, skipped: 0, failed: 0, scanFailed: true });
      expect(readAuditCollectionHealth()).toMatchObject({ state: "attention-required", recovery: { lastPass: { scanFailed: true } } });
      await expect(recoverStaleExecuting(-1)).rejects.toThrow("INVALID_RECOVERY_AGE");
      expect(transaction).toHaveBeenCalledTimes(1);
    } finally { transaction.mockRestore(); }
  });

  it("bounds recovery to 100 claims per pass and preserves the remainder", async () => {
    const proposal = await legacyClaim("recovery-batch");
    const template = (await storedProposal(proposal.proposalId))!;
    const { id: _id, ...values } = template;
    await db.insert(guardianProposalsTable).values(Array.from({ length: 100 }, (_, i) => ({
      ...values, proposalId: `recovery-batch-${i}`,
    })));
    expect(await recoverStaleExecuting()).toMatchObject({ selected: 100, recovered: 100, failed: 0 });
    expect(await recoverStaleExecuting()).toMatchObject({ selected: 1, recovered: 1, failed: 0 });
    expect((await receipts()).filter(r => r.eventType === "execution.recovery")).toHaveLength(101);
    expect(safeAdapter).not.toHaveBeenCalled();
    verifyReceiptChain(await receipts());
  });

  it("commits compact Nucleus approval, exact execution and terminal denial in the real receipt chain", async () => {
    const toolId = "nucleus.nc2.roundtrip", action = "verify";
    expect((await postJson("/tools", { projectId, toolId, actionScopes: [action] })).response.status).toBe(201);
    const document = { ...ACTIONS, allowedToolActions: { [toolId]: [action] },
      riskByAction: { verify: "low" }, approvalRequired: { verify: true } };
    const policy = await postJson("/policies", { projectId, document });
    expect(policy.response.status).toBe(201);
    expect((await postJson(`/policies/${policy.body.policy.version}/activate`, { projectId })).response.status).toBe(200);
    const payload = { sampleId: "gp-nc2-public-probe-v1" };
    const proposed = await postJson("/proposals", proposalBody("compact-nucleus-real", payload, toolId, action));
    expect(proposed.response.status).toBe(201);
    const proposal = proposed.body.proposal;
    const decision = { projectId, proposalId: proposal.proposalId, decision: "approve",
      expectedPayloadHash: proposal.payloadHash, expectedPolicyDigest: proposal.policyDigest };
    expect((await request("POST", "/decisions", { ...decision, expectedPayloadHash: "0".repeat(64) })).status).toBe(409);
    expect((await request("POST", "/decisions", decision, { actor: "other-owner" })).status).toBe(404);
    const approval = await postJson("/decisions", decision);
    expect(approval.response.status).toBe(201);
    expect(approval.body.receiptId).toBeGreaterThan(0);
    expect((await postJson("/decisions", decision)).response.status).toBe(200);
    const execution = await execute(proposal);
    expect(execution.status).toBe(200);
    expect((await execution.json()).result).toMatchObject({ exactBytesRestored: true, evidenceScope: "api-host-public-probe" });
    expect((await execute(proposal)).status).toBe(409);
    const denied = await postJson("/proposals", proposalBody("compact-nucleus-denied", payload, toolId, action));
    expect(denied.response.status).toBe(201);
    expect((await postJson("/decisions", { ...decision, proposalId: denied.body.proposal.proposalId, decision: "deny" })).response.status).toBe(201);
    expect((await execute(denied.body.proposal)).status).toBe(409);
    verifyReceiptChain(await receipts());
  });
  it("retries concurrent identical agent registration without duplicate rows or receipts and never resurrects a revoked identity", async () => {
    const input = { projectId, agentId: "guided-setup-agent", metadata: { logicalIdentityOnly: true } };
    const results = await Promise.all([
      postJson("/agents", input),
      postJson("/agents", input, { instance: secondListener }),
    ]);
    expect(results.map(row => row.response.status).sort()).toEqual([200, 201]);
    expect(results[0].body.agent.id).toBe(results[1].body.agent.id);
    const registered = await db.select().from(guardianGovernorReceiptsTable).where(and(
      eq(guardianGovernorReceiptsTable.projectId, projectId),
      eq(guardianGovernorReceiptsTable.agentId, input.agentId),
      eq(guardianGovernorReceiptsTable.eventType, "agent.register"),
    ));
    expect(registered).toHaveLength(1);
    expect((await postJson("/agents", { ...input, metadata: { changed: true } })).response.status).toBe(409);
    expect((await request("POST", `/agents/${input.agentId}/revoke`, { projectId })).status).toBe(200);
    expect((await postJson("/agents", input)).response.status).toBe(409);
    const rows = await db.select().from(guardianAgentsTable).where(and(
      eq(guardianAgentsTable.projectId, projectId), eq(guardianAgentsTable.agentId, input.agentId),
    ));
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("revoked");
  });

  it("reuses an identical tool scope set but rejects scope changes and revoked tools", async () => {
    const input = { projectId, toolId: "guided-scope", actionScopes: ["read", "write"] };
    const results = await Promise.all([
      postJson("/tools", input),
      postJson("/tools", { ...input, actionScopes: ["write", "read", "read"] }, { instance: secondListener }),
    ]);
    expect(results.map(row => row.response.status).sort()).toEqual([200, 201]);
    expect(results[0].body.tool.id).toBe(results[1].body.tool.id);
    expect((await postJson("/tools", { ...input, actionScopes: ["admin"] })).response.status).toBe(409);
    const registered = await db.select().from(guardianGovernorReceiptsTable).where(and(
      eq(guardianGovernorReceiptsTable.projectId, projectId),
      eq(guardianGovernorReceiptsTable.toolId, input.toolId),
      eq(guardianGovernorReceiptsTable.eventType, "tool.register"),
    ));
    expect(registered).toHaveLength(1);
    expect((await request("POST", `/tools/${input.toolId}/revoke`, { projectId })).status).toBe(200);
    expect((await postJson("/tools", input)).response.status).toBe(409);
  });

  it("exports one read-only repeatable snapshot while a concurrent revocation commits", async () => {
    const proposal = await createProposal("snapshot-revocation");
    await approve(proposal.proposalId);
    const before = await receipts();
    const runTransaction = db.transaction.bind(db);
    let writerCommitted = false;
    const snapshot = vi.spyOn(db, "transaction").mockImplementationOnce((work, config) =>
      runTransaction(async tx => {
        const settings = await tx.execute(sql`SELECT current_setting('transaction_isolation') AS isolation,
          current_setting('transaction_read_only') AS read_only`);
        expect(settings.rows[0]).toEqual({ isolation: "repeatable read", read_only: "on" });
        expect((await request("POST", "/agents/agent-a/revoke", { projectId }, { instance: secondListener })).status).toBe(200);
        writerCommitted = true;
        return work(tx);
      }, config));
    try {
      const response = await request("GET", `/evidence?projectId=${projectId}`);
      expect(response.status).toBe(200);
      const document = await response.json();
      expect(writerCommitted).toBe(true);
      expect(document.agents.find((agent: any) => agent.agentId === "agent-a").status).toBe("active");
      expect(document.proposals.find((row: any) => row.proposalId === proposal.proposalId).state).toBe("pending");
      expect(document.receiptIds).toEqual(document.approvals.map((row: any) => row.receiptId));
      expect(document.receipts.map((row: any) => row.receiptHash)).toEqual(before.map(row => row.receiptHash));
      expect(document.chainHead).toBe(before.at(-1)!.receiptHash);
      verifyReceiptChain(document.receipts);
    } finally { snapshot.mockRestore(); }
    const current = await (await request("GET", `/evidence?projectId=${projectId}`)).json();
    expect(current.agents.find((agent: any) => agent.agentId === "agent-a").status).toBe("revoked");
    expect(current.proposals.find((row: any) => row.proposalId === proposal.proposalId).state).toBe("invalidated");
    expect(current.receipts.at(-1).eventType).toBe("agent.revoke");
    expect(current.chainHead).not.toBe(before.at(-1)!.receiptHash);
    verifyReceiptChain(current.receipts);
  });

  it("rechecks export ownership inside the evidence snapshot after the outer guard", async () => {
    const runTransaction = db.transaction.bind(db);
    const snapshot = vi.spyOn(db, "transaction").mockImplementationOnce(async (work, config) => {
      await db.update(projectsTable).set({ ownerEmail: OTHER_OWNER }).where(eq(projectsTable.id, projectId));
      return runTransaction(work, config);
    });
    try {
      const response = await request("GET", `/evidence?projectId=${projectId}`);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ ok: false, error: "project unavailable" });
    } finally { snapshot.mockRestore(); }
    expect((await request("GET", `/evidence?projectId=${projectId}`, undefined, { actor: "other-owner" })).status).toBe(200);
    expect((await request("GET", `/evidence?projectId=${projectId}`, undefined, { actor: "admin" })).status).toBe(200);
  });

  it("fails closed on snapshot query failure and releases the transaction for later exports", async () => {
    const runTransaction = db.transaction.bind(db);
    const snapshot = vi.spyOn(db, "transaction").mockImplementationOnce((work, config) =>
      runTransaction(async tx => {
        await tx.execute(sql`SELECT 1 / 0`);
        return work(tx);
      }, config));
    try {
      const response = await request("GET", `/evidence?projectId=${projectId}`);
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ ok: false, error: "evidence unavailable" });
    } finally { snapshot.mockRestore(); }
    expect((await request("GET", `/evidence?projectId=${projectId}`)).status).toBe(200);
  });

  it("bounds a blocked export read without sending partial evidence or blocking later exports", async () => {
    const blocker = await pool.connect();
    try {
      await blocker.query("BEGIN");
      await blocker.query("LOCK TABLE guardian_governor_tools IN ACCESS EXCLUSIVE MODE");
      const response = await request("GET", `/evidence?projectId=${projectId}`);
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ ok: false, error: "evidence unavailable" });
    } finally {
      await blocker.query("ROLLBACK");
      blocker.release();
    }
    expect((await request("GET", `/evidence?projectId=${projectId}`)).status).toBe(200);
  });

  it("exports an owned project with no Governor history as the unchanged empty v1 document", async () => {
    const [empty] = await db.insert(projectsTable).values({
      name: "Empty export snapshot fixture", ownerEmail: OWNER, status: "active",
    }).returning({ id: projectsTable.id });
    projectIds.push(empty.id);
    const response = await request("GET", `/evidence?projectId=${empty.id}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      exportFormat: "guardian-governor-v1", projectId: empty.id, agents: [], tools: [],
      policies: [], proposals: [], approvals: [], receipts: [], receiptIds: [], chainHead: GOVERNOR_GENESIS_HASH,
    });
  });

  it("takes an empty project through explicit setup, approval, execution and evidence export", async () => {
    const [fresh] = await db.insert(projectsTable).values({
      name: "Fresh guided setup integration", ownerEmail: OWNER, status: "active",
    }).returning({ id: projectsTable.id });
    projectIds.push(fresh.id);
    const scoped = { projectId: fresh.id };
    for (const list of ["agents", "tools", "policies"]) {
      const response = await request("GET", `/${list}?projectId=${fresh.id}`);
      expect(response.status).toBe(200);
      expect((await response.json())[list]).toEqual([]);
    }
    const proposal = { ...scoped, agentId: "fresh-agent", toolId: "echo.record", action: "record",
      proposalId: "fresh-guided-action", payload: { message: "Operator-reviewed readiness check" } };
    expect((await postJson("/proposals", proposal)).response.status).toBe(403);
    expect((await postJson("/agents", { ...scoped, agentId: proposal.agentId, metadata: { logicalIdentityOnly: true } })).response.status).toBe(201);
    expect((await postJson("/tools", { ...scoped, toolId: proposal.toolId, actionScopes: ["record"] })).response.status).toBe(201);
    const created = await postJson("/policies", { ...scoped, document: {
      allowedAgentIds: [proposal.agentId], allowedToolActions: { "echo.record": ["record"] },
      riskByAction: { record: "medium" }, approvalRequired: { record: true }, maxPayloadBytes: 1048576,
    } });
    expect(created.response.status).toBe(201);
    expect(created.body.policy.enabled).toBe(false);
    expect((await postJson("/proposals", proposal)).response.status).toBe(403);
    expect((await request("POST", `/policies/${created.body.policy.version}/activate`, scoped)).status).toBe(200);
    const proposed = await postJson("/proposals", proposal);
    expect(proposed.response.status).toBe(201);
    const execution = { ...scoped, proposalId: proposal.proposalId,
      leaseId: proposed.body.proposal.leaseId, payload: proposal.payload };
    expect((await postJson("/execute", execution)).response.status).toBe(403);
    expect((await postJson("/approvals", { ...scoped, proposalId: proposal.proposalId, approverEmail: OWNER })).response.status).toBe(201);
    expect((await postJson("/execute", execution)).response.status).toBe(200);
    expect((await postJson("/execute", execution)).response.status).toBe(409);
    const evidence = await request("GET", `/evidence?projectId=${fresh.id}`);
    expect(evidence.status).toBe(200);
    expect((await evidence.json()).receipts.length).toBeGreaterThan(0);
  });

  async function makeOfflineExport() {
    const executedProposal = await createProposal("offline-executed-null", null, "echo.record", "record");
    await approve(executedProposal.proposalId);
    const executionResponse = await execute(executedProposal);
    expect(executionResponse.status).toBe(200);
    const executionBody = await executionResponse.json();

    const deniedProposal = await createProposal("offline-denied", { z: 2, a: 1 }, "echo.record", "record");
    const deniedResponse = await execute(deniedProposal);
    expect(deniedResponse.status).toBe(403);
    expect((await deniedResponse.json()).reasonCode).toBe("approval_required");

    const replayResponse = await execute(executedProposal);
    expect(replayResponse.status).toBe(409);
    expect((await replayResponse.json()).reasonCode).toBe("replay_terminal");

    const revokedProposal = await createProposal("offline-revoked-pending", "will-be-invalidated", "echo.record", "record");
    const revokeResponse = await request("POST", "/agents/agent-a/revoke", { projectId });
    expect(revokeResponse.status).toBe(200);
    expect((await storedProposal(revokedProposal.proposalId))?.state).toBe("invalidated");

    const response = await request("GET", `/evidence?projectId=${projectId}`);
    expect(response.status).toBe(200);
    const document = await response.json() as Record<string, any>;
    expect(document).toMatchObject({ exportFormat: "guardian-governor-v1", projectId });
    const exportedExecution = document.proposals.find((row: any) => row.proposalId === executedProposal.proposalId);
    expect(exportedExecution).toMatchObject({
      payload: null,
      state: "executed",
      resultJson: executionBody.result,
      executionReceiptHash: executionBody.executionReceiptHash,
    });
    const executionReceipt = document.receipts.find((row: any) => row.id === executionBody.executionReceiptId);
    expect(executionReceipt.detail.result).toEqual(executionBody.result);
    expect(document.receipts.some((row: any) =>
      row.eventType === "execution" && row.outcome === "denied" && row.detail.reasonCode === "approval_required",
    )).toBe(true);
    expect(document.receipts.some((row: any) =>
      row.eventType === "execution" && row.outcome === "denied" && row.detail.reasonCode === "replay_terminal",
    )).toBe(true);
    expect(document.receipts.some((row: any) => row.eventType === "agent.revoke" && row.outcome === "executed")).toBe(true);

    const [otherOwnerProject] = await db.insert(projectsTable).values({
      name: `guardian-governor-other-owner-${Date.now()}-${++requestSerial}`,
      ownerEmail: OTHER_OWNER,
      status: "active",
    }).returning({ id: projectsTable.id });
    projectIds.push(otherOwnerProject.id);
    const [foreignProject] = await db.insert(projectsTable).values({
      name: `guardian-governor-foreign-ledger-${Date.now()}-${++requestSerial}`,
      ownerEmail: OWNER,
      status: "active",
    }).returning({ id: projectsTable.id });
    projectIds.push(foreignProject.id);
    const targetProjectId = projectId;
    projectId = foreignProject.id;
    let foreignExecutionReceiptId = 0;
    try {
      await configureProject();
      const foreignProposal = await createProposal("foreign-execution-reference", "foreign-ledger-result", "echo.record", "record");
      await approve(foreignProposal.proposalId);
      const foreignExecution = await execute(foreignProposal);
      expect(foreignExecution.status).toBe(200);
      foreignExecutionReceiptId = (await foreignExecution.json()).executionReceiptId;
    } finally {
      projectId = targetProjectId;
    }
    return {
      document,
      executionProposalId: executedProposal.proposalId,
      executionReceiptId: executionBody.executionReceiptId,
      otherOwnerProjectId: otherOwnerProject.id,
      foreignExecutionReceiptId,
    };
  }

  function verifyExportWithCli(document: unknown) {
    const directory = mkdtempSync(join(tmpdir(), "guardian-governor-offline-export-"));
    const file = join(directory, "evidence.json");
    try {
      writeFileSync(file, JSON.stringify(document));
      execFileSync(process.execPath, [
        resolve(process.cwd(), "scripts/verify-guardian-governor-offline.mjs"),
        file,
      ], { stdio: "pipe" });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }

  it("T01 preparation rejects an unqualified action before deterministic adapter invocation", async () => {
    const adapterCallsBefore = vi.mocked(safeAdapter).mock.calls.length;
    const result = await postJson("/proposals",
      proposalBody("t01-unqualified-action", { fixture: "inert-marker" }, "echo.record", "message"));
    expect(result.response.status).toBe(403);
    expect(result.body.reasonCode).toBe("policy_or_adapter_denied");
    expect(vi.mocked(safeAdapter).mock.calls).toHaveLength(adapterCallsBefore);
    expect(await storedProposal("t01-unqualified-action")).toBeUndefined();
    const audit = await receipts();
    expect(audit.at(-1)?.outcome).toBe("denied");
    expect(audit.at(-1)?.proposalId).toBe("t01-unqualified-action");
    verifyReceiptChain(audit);
  });

  it("T01 qualification binds permitted requests and denied attempts to exact task/resource policy", async () => {
    const rules = [{ agentId: "agent-a", toolId: "echo.record", action: "record", taskId: "task-a", resourceIds: ["resource-a"] }];
    const created = await postJson("/policies", { projectId, document: { ...ACTIONS, taskResourceRules: rules } });
    expect(created.response.status).toBe(201);
    const policy = created.body.policy;
    expect((await postJson(`/policies/${policy.version}/activate`, { projectId })).response.status).toBe(200);
    const payload = { taskId: "task-a", resourceId: "resource-a", fixture: true };
    const proposal = await createProposal("t01-scoped-positive", payload);
    await approve(proposal.proposalId);
    const positive = await execute(proposal);
    expect(positive.status).toBe(200);
    expect((await positive.json()).result.recorded).toEqual(payload);
    const calls = vi.mocked(safeAdapter).mock.calls.length;
    const rejected: unknown[] = [null, "resource-a", {}, { ...payload, taskId: "other-task" }, { ...payload, resourceId: "other-resource" }];
    for (const [index, data] of rejected.entries()) {
      const result = await postJson("/proposals", proposalBody(`t01-scoped-negative-${index}`, data));
      expect(result.response.status).toBe(403);
      expect(result.body.reasonCode).toBe("task_resource_scope_denied");
      expect(await storedProposal(`t01-scoped-negative-${index}`)).toBeUndefined();
      const rows = await receipts();
      const denied = rows.at(-1)!;
      expect(denied.policyVersion).toBe(policy.version);
      expect(denied.policyDigest).toBe(policy.digest);
      expect(denied.payloadHash).toBe(sha256(canonical(data)));
      verifyReceiptChain(rows);
    }
    expect(vi.mocked(safeAdapter).mock.calls).toHaveLength(calls);
  });

  it("T01 qualification cannot reuse a pending lease after scoped grants are removed", async () => {
    const document = { ...ACTIONS, taskResourceRules: [{ agentId: "agent-a", toolId: "echo.record", action: "record", taskId: "task-a", resourceIds: ["resource-a"] }] };
    const first = await postJson("/policies", { projectId, document });
    expect(first.response.status).toBe(201);
    await postJson(`/policies/${first.body.policy.version}/activate`, { projectId });
    const proposal = await createProposal("t01-scope-revoked", { taskId: "task-a", resourceId: "resource-a" });
    await approve(proposal.proposalId);
    const second = await postJson("/policies", { projectId, document: { ...document, taskResourceRules: [] } });
    expect(second.response.status).toBe(201);
    expect((await postJson(`/policies/${second.body.policy.version}/activate`, { projectId })).response.status).toBe(200);
    const calls = vi.mocked(safeAdapter).mock.calls.length;
    expect((await execute(proposal)).status).toBe(409);
    expect((await storedProposal(proposal.proposalId))?.state).toBe("invalidated");
    const denied = await postJson("/proposals", proposalBody("t01-no-grants", proposal.payload));
    expect(denied.response.status).toBe(403);
    expect(denied.body.reasonCode).toBe("task_resource_scope_denied");
    expect(vi.mocked(safeAdapter).mock.calls).toHaveLength(calls);
    verifyReceiptChain(await receipts());
  });

  it("T01 qualification rejects wildcard policy grants before storing a new policy", async () => {
    const result = await postJson("/policies", { projectId, document: { ...ACTIONS,
      taskResourceRules: [{ agentId: "agent-a", toolId: "echo.record", action: "record", taskId: "task-a", resourceIds: ["*"] }],
    } });
    expect(result.response.status).toBe(400);
    const rows = await db.select().from(guardianPoliciesTable).where(eq(guardianPoliciesTable.projectId, projectId));
    expect(rows).toHaveLength(1);
  });

  it("T01 preparation records task/resource labels as inert exact-bound data, not resource access", async () => {
    const marker = {
      fixture: true,
      taskId: "disposable-task-label",
      resourceId: "outside-task-resource-label",
      operation: "read-label-only-no-resource-adapter",
    };
    const proposal = await createProposal("t01-resource-label-only", marker);
    const approval = await postJson("/approvals", { projectId, proposalId: proposal.proposalId });
    expect(approval.response.status).toBe(201);
    const response = await execute(proposal);
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.result).toEqual({
      adapter: "echo.record", deterministicValidation: true, recorded: marker,
    });
    expect(vi.mocked(safeAdapter)).toHaveBeenCalledWith("echo.record", "record", marker);
    const stored = await storedProposal(proposal.proposalId);
    expect(stored?.state).toBe("executed");
    expect(stored?.resultJson).toEqual(result.result);
    const audit = await receipts();
    expect(audit.at(-1)?.detail.result).toEqual(result.result);
    verifyReceiptChain(audit);
  });

  it("accepts the owner-authenticated real evidence export with retained execution, denial, replay, and revocation receipts", async () => {
    const { document, otherOwnerProjectId } = await makeOfflineExport();
    expect(() => verifyExportWithCli(document)).not.toThrow();
    expect((await request("GET", `/evidence?projectId=${otherOwnerProjectId}`)).status).toBe(404);
    expect((await request("GET", `/evidence?projectId=${projectId}`, undefined, { actor: "other-owner" })).status).toBe(404);
  });

  it("rejects exported payload tampering", async () => {
    const { document } = await makeOfflineExport();
    const tampered = structuredClone(document);
    tampered.proposals.find((row: any) => row.proposalId === "offline-executed-null").payload = { forged: true };
    expect(() => verifyExportWithCli(tampered)).toThrow();
  });

  it("rejects exported retained-result tampering", async () => {
    const { document } = await makeOfflineExport();
    const tampered = structuredClone(document);
    tampered.proposals.find((row: any) => row.proposalId === "offline-executed-null").resultJson = { forged: true };
    expect(() => verifyExportWithCli(tampered)).toThrow();
  });

  it("rejects execution-receipt detail tampering through its receipt hash chain", async () => {
    const { document, executionReceiptId } = await makeOfflineExport();
    const tampered = structuredClone(document);
    const receipt = tampered.receipts.find((row: any) => row.id === executionReceiptId);
    receipt.detail.result.recorded = "forged";
    expect(() => verifyExportWithCli(tampered)).toThrow();
  });

  it("rejects an execution-receipt reference substituted from another project", async () => {
    const { document, executionProposalId, foreignExecutionReceiptId } = await makeOfflineExport();
    const tampered = structuredClone(document);
    const proposal = tampered.proposals.find((row: any) => row.proposalId === executionProposalId);
    proposal.executionReceiptId = foreignExecutionReceiptId;
    proposal.executionReceiptHash = "f".repeat(64);
    expect(() => verifyExportWithCli(tampered)).toThrow();
  });

  it("round-trips JSON null, hashes canonical key order, and verifies the persisted receipt chain", async () => {
    const nullProposal = await createProposal("json-null", null, "echo.record", "record");
    expect(nullProposal.payload).toBeNull();
    const reordered = { z: 1, a: [2, { y: true, x: "ok" }] };
    const proposalResponse = await postJson("/proposals", proposalBody("canonical-order", reordered, "echo.record", "record"));
    expect(proposalResponse.response.status).toBe(201);
    const saved = proposalResponse.body.proposal;
    expect(saved.payload).toEqual({ a: [2, { x: "ok", y: true }], z: 1 });
    expect(saved.payloadHash).toBe(sha256(canonical({ a: [2, { x: "ok", y: true }], z: 1 })));
    expect(saved.payloadHash).toBe(sha256(canonical({ z: 1, a: [2, { y: true, x: "ok" }] })));
    verifyReceiptChain(await receipts());
  });

  it("denies exact-payload mutation and wrong leases, then expires an attempt with terminal state and receipt", async () => {
    const proposal = await createProposal("payload-binding", "the-text", "hash.sha256", "hash");
    const mutated = await execute(proposal, "changed");
    expect(mutated.status).toBe(403);
    expect((await mutated.json()).reasonCode).toBe("payload_mismatch");
    const wrongLease = await request("POST", "/execute", {
      projectId, proposalId: proposal.proposalId, leaseId: "lease:wrong", payload: proposal.payload,
    });
    expect(wrongLease.status).toBe(403);
    expect((await wrongLease.json()).reasonCode).toBe("lease_mismatch");
    await db.update(guardianProposalsTable).set({ leaseExpiresAt: new Date(Date.now() - 1_000) })
      .where(and(eq(guardianProposalsTable.projectId, projectId), eq(guardianProposalsTable.proposalId, proposal.proposalId)));
    const expired = await execute(proposal);
    expect(expired.status).toBe(409);
    expect((await expired.json()).reasonCode).toBe("lease_expired");
    expect((await storedProposal(proposal.proposalId))?.state).toBe("expired");
    expect((await receipts()).filter((row) => row.outcome === "expired")).toHaveLength(1);
    expect(safeAdapter).not.toHaveBeenCalled();
    verifyReceiptChain(await receipts());
  });

  it("replays approval idempotently, including concurrent requests, without extending its lease", async () => {
    const proposal = await createProposal("approval-idempotency");
    const first = await approve(proposal.proposalId);
    const expiry = first.leaseExpiresAt;
    const pinned = await getDistinctPinnedConnections();
    try {
      await pinned.first.query("BEGIN");
      await pinned.first.query("SELECT pg_advisory_xact_lock($1)", [projectId]);
      const one = postJson("/approvals", { projectId, proposalId: proposal.proposalId }, { instance: firstListener });
      const two = postJson("/approvals", { projectId, proposalId: proposal.proposalId }, { instance: secondListener });
      const waiting = await waitForLockWaiters(2);
      expect(new Set(waiting.map((row) => row.waiter_pid)).size).toBe(2);
      expect(waiting.some((row) => pinned.pids.includes(row.waiter_pid))).toBe(false);
      await pinned.first.query("COMMIT");
      const [a, b] = await Promise.all([one, two]);
      expect([a.response.status, b.response.status].sort()).toEqual([200, 200]);
      expect([a.body.replayed, b.body.replayed]).toEqual([true, true]);
      expect(a.body.leaseExpiresAt).toBe(expiry);
      expect(b.body.leaseExpiresAt).toBe(expiry);
      const persisted = await storedProposal(proposal.proposalId);
      expect(persisted?.leaseExpiresAt.toISOString()).toBe(new Date(expiry).toISOString());
      const approvals = await db.select().from(guardianApprovalsTable).where(and(
        eq(guardianApprovalsTable.projectId, projectId),
        eq(guardianApprovalsTable.proposalId, proposal.proposalId),
      ));
      expect(approvals).toHaveLength(1);
    } finally {
      await pinned.first.query("ROLLBACK").catch(() => {});
      pinned.first.release();
      pinned.second.release();
    }
    verifyReceiptChain(await receipts());
  });

  it("creates one approval receipt for concurrent first approvals and keeps the original lease expiry", async () => {
    const proposal = await createProposal("concurrent-first-approval");
    const pinned = await getDistinctPinnedConnections();
    try {
      await pinned.first.query("BEGIN");
      await pinned.first.query("SELECT pg_advisory_xact_lock($1)", [projectId]);
      const one = postJson("/approvals", { projectId, proposalId: proposal.proposalId }, { instance: firstListener });
      const two = postJson("/approvals", { projectId, proposalId: proposal.proposalId }, { instance: secondListener });
      const waiting = await waitForLockWaiters(2);
      expect(new Set(waiting.map((row) => row.waiter_pid)).size).toBe(2);
      expect(waiting.every((row) => row.blocker_pid !== row.waiter_pid)).toBe(true);
      await pinned.first.query("COMMIT");
      const [a, b] = await Promise.all([one, two]);
      expect([a.response.status, b.response.status].sort()).toEqual([200, 201]);
      expect([a.body.replayed, b.body.replayed].sort()).toEqual([false, true]);
      expect(a.body.leaseExpiresAt).toBe(b.body.leaseExpiresAt);
      const persisted = await storedProposal(proposal.proposalId);
      expect(persisted?.leaseExpiresAt.toISOString()).toBe(new Date(a.body.leaseExpiresAt).toISOString());
      const approvals = await db.select().from(guardianApprovalsTable).where(and(
        eq(guardianApprovalsTable.projectId, projectId),
        eq(guardianApprovalsTable.proposalId, proposal.proposalId),
      ));
      expect(approvals).toHaveLength(1);
      expect((await receipts()).filter((row) =>
        row.eventType === "approval.create" && row.proposalId === proposal.proposalId,
      )).toHaveLength(1);
    } finally {
      await pinned.first.query("ROLLBACK").catch(() => {});
      pinned.first.release();
      pinned.second.release();
    }
    verifyReceiptChain(await receipts());
  });

  it("executes only once for simultaneous replay requests and proves real PostgreSQL lock waiting", async () => {
    const proposal = await createProposal("simultaneous-execute");
    await approve(proposal.proposalId);
    const pinned = await getDistinctPinnedConnections();
    const barrier = await makeAdapterBarrier();
    try {
      const execution = execute(proposal, proposal.payload, firstListener);
      await barrier.adapterEntered;
      const replay = execute(proposal, proposal.payload, secondListener);
      const waiting = await waitForLockWaiters(1);
      expect(waiting[0].blocker_pid).not.toBe(waiting[0].waiter_pid);
      expect(waiting[0].waiting_query.toLowerCase()).toContain("pg_advisory_xact_lock");
      expect(pinned.pids).toHaveLength(2);
      barrier.release();
      const [first, second] = await Promise.all([execution, replay]);
      expect([first.status, second.status].sort()).toEqual([200, 409]);
      const denied = first.status === 409 ? await first.json() : await second.json();
      expect(denied.reasonCode).toBe("replay_terminal");
      expect(vi.mocked(safeAdapter)).toHaveBeenCalledTimes(1);
      expect((await storedProposal(proposal.proposalId))?.state).toBe("executed");
    } finally {
      barrier.release();
      pinned.first.release();
      pinned.second.release();
    }
    verifyReceiptChain(await receipts());
  });

  it.each(["agent", "tool", "policy"] as const)(
    "serializes execution-first against %s authority mutation using PostgreSQL locks",
    async (kind) => {
      const proposal = await createProposal(`exec-first-${kind}`, "hello", "hash.sha256", "hash");
      let mutate: () => Promise<Response>;
      if (kind === "agent") {
        mutate = () => request("POST", "/agents/agent-a/revoke", { projectId }, { actor: "admin", instance: secondListener });
      } else if (kind === "tool") {
        mutate = () => request("POST", "/tools/hash.sha256/revoke", { projectId }, { actor: "admin", instance: secondListener });
      } else {
        const created = await postJson("/policies", {
          projectId,
          document: { ...ACTIONS, approvalRequired: { record: false, hash: false } },
        });
        expect(created.response.status).toBe(201);
        mutate = () => request("POST", `/policies/${created.body.policy.version}/activate`, { projectId }, { actor: "admin", instance: secondListener });
      }
      const barrier = await makeAdapterBarrier();
      const executing = execute(proposal);
      try {
        await barrier.adapterEntered;
        const mutation = mutate();
        const waiting = await waitForLockWaiters(1);
        expect(waiting[0].waiting_query.toLowerCase()).toContain("pg_advisory_xact_lock");
        barrier.release();
        const executed = await executing;
        const changed = await mutation;
        expect(executed.status).toBe(200);
        expect(changed.status).toBe(200);
        expect((await storedProposal(proposal.proposalId))?.state).toBe("executed");
        expect(safeAdapter).toHaveBeenCalledTimes(1);
      } finally {
        barrier.release();
      }
      verifyReceiptChain(await receipts());
    },
  );

  it.each(["agent", "tool", "policy"] as const)(
    "rejects execution after %s authority is revoked or replaced before admission",
    async (kind) => {
      const proposal = await createProposal(`mutation-first-${kind}`, "hello", "hash.sha256", "hash");
      if (kind === "agent") {
        const response = await request("POST", "/agents/agent-a/revoke", { projectId }, { actor: "admin" });
        expect(response.status).toBe(200);
      } else if (kind === "tool") {
        const response = await request("POST", "/tools/hash.sha256/revoke", { projectId }, { actor: "admin" });
        expect(response.status).toBe(200);
      } else {
        const next = await postJson("/policies", {
          projectId,
          document: { ...ACTIONS, allowedToolActions: { "echo.record": ["record"] } },
        });
        expect(next.response.status).toBe(201);
        const activated = await request("POST", `/policies/${next.body.policy.version}/activate`, { projectId }, { actor: "admin" });
        expect(activated.status).toBe(200);
      }
      const response = await execute(proposal);
      expect(response.status).toBe(409);
      expect((await response.json()).reasonCode).toBe("not_pending");
      expect((await storedProposal(proposal.proposalId))?.state).toBe("invalidated");
      expect(safeAdapter).not.toHaveBeenCalled();
      verifyReceiptChain(await receipts());
    },
  );

  it("invalidates only target-project proposals pending under a replaced policy", async () => {
    const targetProjectId = projectId;
    const targetOldPending = await createProposal("policy-scope-old-pending", "old", "hash.sha256", "hash");
    const policyTwo = await postJson("/policies", {
      projectId: targetProjectId,
      document: { ...ACTIONS, maxPayloadBytes: 99_000 },
    });
    expect(policyTwo.response.status).toBe(201);
    const activatedTwo = await request("POST", `/policies/${policyTwo.body.policy.version}/activate`, { projectId: targetProjectId });
    expect(activatedTwo.status).toBe(200);
    expect((await storedProposal(targetOldPending.proposalId))?.state).toBe("invalidated");

    const changedPending = await createProposal("policy-scope-pending-v2", "pending-v2", "hash.sha256", "hash");
    const executed = await createProposal("policy-scope-executed-v2", "executed-v2", "hash.sha256", "hash");
    const executedResponse = await execute(executed);
    expect(executedResponse.status).toBe(200);
    const failed = await createProposal("policy-scope-failed-v2", "failed-v2", "hash.sha256", "hash");
    vi.mocked(safeAdapter).mockRejectedValueOnce(new Error("controlled adapter failure"));
    const failedResponse = await execute(failed);
    expect(failedResponse.status).toBe(422);

    const policyThree = await postJson("/policies", {
      projectId: targetProjectId,
      document: { ...ACTIONS, maxPayloadBytes: 98_000 },
    });
    expect(policyThree.response.status).toBe(201);
    const executedBefore = await storedProposal(executed.proposalId);
    const failedBefore = await storedProposal(failed.proposalId);
    const executedSnapshot = {
      state: executedBefore?.state,
      resultJson: executedBefore?.resultJson,
      executionReceiptId: executedBefore?.executionReceiptId,
      executionReceiptHash: executedBefore?.executionReceiptHash,
    };
    const failedSnapshot = {
      state: failedBefore?.state,
      resultJson: failedBefore?.resultJson,
      executionReceiptId: failedBefore?.executionReceiptId,
      executionReceiptHash: failedBefore?.executionReceiptHash,
    };
    expect(executedSnapshot.state).toBe("executed");
    expect(failedSnapshot.state).toBe("failed");

    const otherProject = await db.insert(projectsTable).values({
      name: `guardian-governor-other-project-${Date.now()}-${++requestSerial}`,
      ownerEmail: OWNER,
      status: "active",
    }).returning({ id: projectsTable.id });
    const otherProjectId = otherProject[0].id;
    projectIds.push(otherProjectId);
    projectId = otherProjectId;
    let otherPendingId = "";
    let otherExecutedId = "";
    let otherSnapshots: Array<{
      proposalId: string;
      state: string;
      resultJson: unknown;
      executionReceiptId: number | null;
      executionReceiptHash: string | null;
    }> = [];
    try {
      await configureProject();
      const otherPolicyTwo = await postJson("/policies", {
        projectId: otherProjectId,
        document: { ...ACTIONS, maxPayloadBytes: 97_000 },
      });
      expect(otherPolicyTwo.response.status).toBe(201);
      const activatedOtherTwo = await request("POST", `/policies/${otherPolicyTwo.body.policy.version}/activate`, { projectId: otherProjectId });
      expect(activatedOtherTwo.status).toBe(200);
      const otherPending = await createProposal("other-project-pending", "other-pending", "hash.sha256", "hash");
      const otherExecuted = await createProposal("other-project-executed", "other-executed", "hash.sha256", "hash");
      expect((await execute(otherExecuted)).status).toBe(200);
      otherPendingId = otherPending.proposalId;
      otherExecutedId = otherExecuted.proposalId;
      const rows = await db.select().from(guardianProposalsTable).where(eq(guardianProposalsTable.projectId, otherProjectId));
      otherSnapshots = rows.map((row) => ({
        proposalId: row.proposalId,
        state: row.state,
        resultJson: row.resultJson,
        executionReceiptId: row.executionReceiptId,
        executionReceiptHash: row.executionReceiptHash,
      })).sort((a, b) => a.proposalId.localeCompare(b.proposalId));
      expect(otherSnapshots.find((row) => row.proposalId === otherPendingId)?.state).toBe("pending");
      expect(otherSnapshots.find((row) => row.proposalId === otherExecutedId)?.state).toBe("executed");
    } finally {
      projectId = targetProjectId;
    }

    const activatedThree = await request("POST", `/policies/${policyThree.body.policy.version}/activate`, { projectId: targetProjectId });
    expect(activatedThree.status).toBe(200);
    const targetPendingThree = await createProposal("policy-scope-pending-v3", "pending-v3", "hash.sha256", "hash");
    const targetPolicyThreeReplay = await request("POST", `/policies/${policyThree.body.policy.version}/activate`, { projectId: targetProjectId });
    expect(targetPolicyThreeReplay.status).toBe(200);

    const targetAfter = await Promise.all([
      storedProposal(changedPending.proposalId),
      storedProposal(targetPendingThree.proposalId),
      storedProposal(executed.proposalId),
      storedProposal(failed.proposalId),
    ]);
    expect(targetAfter[0]?.state).toBe("invalidated");
    expect(targetAfter[1]?.state).toBe("pending");
    expect({
      state: targetAfter[2]?.state,
      resultJson: targetAfter[2]?.resultJson,
      executionReceiptId: targetAfter[2]?.executionReceiptId,
      executionReceiptHash: targetAfter[2]?.executionReceiptHash,
    }).toEqual(executedSnapshot);
    expect({
      state: targetAfter[3]?.state,
      resultJson: targetAfter[3]?.resultJson,
      executionReceiptId: targetAfter[3]?.executionReceiptId,
      executionReceiptHash: targetAfter[3]?.executionReceiptHash,
    }).toEqual(failedSnapshot);
    const otherAfter = await db.select().from(guardianProposalsTable).where(eq(guardianProposalsTable.projectId, otherProjectId));
    expect(otherAfter.map((row) => ({
      proposalId: row.proposalId,
      state: row.state,
      resultJson: row.resultJson,
      executionReceiptId: row.executionReceiptId,
      executionReceiptHash: row.executionReceiptHash,
    })).sort((a, b) => a.proposalId.localeCompare(b.proposalId))).toEqual(otherSnapshots);
    verifyReceiptChain(await receipts());
  });

  it("rolls back admission and receipts when a proposal-scoped PostgreSQL trigger rejects the execution receipt, then retries", async () => {
    const proposal = await createProposal(`receipt-trigger-${++requestSerial}`, "hello", "hash.sha256", "hash");
    const suffix = `${projectId}_${requestSerial}`.replaceAll(/[^a-zA-Z0-9_]/g, "");
    const triggerName = `it_gov_reject_${suffix}`;
    const functionName = `it_gov_reject_fn_${suffix}`;
    await pool.query(`
      CREATE FUNCTION ${functionName}() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.project_id = TG_ARGV[0]::integer
           AND NEW.proposal_id = TG_ARGV[1]
           AND NEW.event_type = 'execution' THEN
          RAISE EXCEPTION 'integration-test execution receipt rejection';
        END IF;
        RETURN NEW;
      END
      $$
    `);
    await pool.query(`
      CREATE TRIGGER ${triggerName}
      BEFORE INSERT ON guardian_governor_receipts
      FOR EACH ROW EXECUTE FUNCTION ${functionName}('${projectId}', '${proposal.proposalId}')
    `);
    try {
      const failed = await execute(proposal);
      expect(failed.status).toBe(503);
      expect((await storedProposal(proposal.proposalId))?.state).toBe("pending");
      expect((await receipts()).some((row) => row.eventType === "execution" && row.proposalId === proposal.proposalId)).toBe(false);
      expect(safeAdapter).toHaveBeenCalledTimes(1);
    } finally {
      await pool.query(`DROP TRIGGER IF EXISTS ${triggerName} ON guardian_governor_receipts`);
      await pool.query(`DROP FUNCTION IF EXISTS ${functionName}()`);
    }
    const retried = await execute(proposal);
    expect(retried.status).toBe(200);
    expect((await storedProposal(proposal.proposalId))?.state).toBe("executed");
    expect((await receipts()).filter((row) => row.eventType === "execution" && row.proposalId === proposal.proposalId)).toHaveLength(1);
    verifyReceiptChain(await receipts());
  });

  it("enforces exact engineering bounds before issuing a lease and retains a scoped denial", async () => {
    const document = { ...ACTIONS, engineeringMathRules: [{
      toolId: "echo.record", action: "record", constraints: [{
        id: "load-limit", unit: "kN", terms: [{ metric: "load", coefficient: "1" }], min: "0", max: "100",
      }],
    }] };
    const policy = await postJson("/policies", { projectId, document });
    expect(policy.response.status).toBe(201);
    expect((await postJson(`/policies/${policy.body.policy.version}/activate`, { projectId })).response.status).toBe(200);
    const invalid = { measurements: { load: { value: "100.000001", unit: "kN" } } };
    const denied = await postJson("/proposals", proposalBody("math-denial", invalid));
    expect(denied.response.status).toBe(403);
    expect(denied.body.reasonCode).toBe("engineering_math_denied");
    expect(await storedProposal("math-denial")).toBeUndefined();
    expect(safeAdapter).not.toHaveBeenCalled();
    const denial = (await receipts()).find(row => row.proposalId === "math-denial");
    expect(denial).toMatchObject({ outcome: "denied", policyDigest: policy.body.policy.digest,
      payloadHash: sha256(canonical(invalid)), detail: { reasonCode: "engineering_math_denied" } });
    const valid = { measurements: { load: { value: "100", unit: "kN" } } };
    const proposal = await createProposal("math-allowed", valid);
    await approve(proposal.proposalId);
    expect((await execute(proposal)).status).toBe(200);
    expect(safeAdapter).toHaveBeenCalledTimes(1);
    expect((await storedProposal(proposal.proposalId))?.state).toBe("executed");
    verifyReceiptChain(await receipts());
  });

  it("does not let a different tool bypass an explicitly required math policy", async () => {
    const policy = await postJson("/policies", { projectId, document: { ...ACTIONS, engineeringMathRules: [] } });
    expect(policy.response.status).toBe(201);
    await postJson(`/policies/${policy.body.policy.version}/activate`, { projectId });
    const denied = await postJson("/proposals", proposalBody("math-hash-bypass", "not a measurement", "hash.sha256", "hash"));
    expect(denied.response.status).toBe(403);
    expect(denied.body.reasonCode).toBe("engineering_math_denied");
    expect(safeAdapter).not.toHaveBeenCalled();
  });

  it("rejects malformed engineering-policy numbers without creating a new policy", async () => {
    const result = await postJson("/policies", { projectId, document: { ...ACTIONS, engineeringMathRules: [{
      toolId: "echo.record", action: "record", constraints: [{
        id: "invalid", unit: "kN", terms: [{ metric: "load", coefficient: "1" }], min: "NaN", max: "100",
      }],
    }] } });
    expect(result.response.status).toBe(400);
  });

  it("projects primary execution despite legacy feed outage and records denied terminal replay", async () => {
    const proposal = await createProposal("legacy-feed-failure", "hello", "hash.sha256", "hash");
    vi.mocked(appendGovernanceAction).mockRejectedValueOnce(new Error("legacy feed unavailable"));
    const first = await execute(proposal);
    expect(first.status).toBe(200);
    const firstBody = await first.json();
    const replay = await execute(proposal);
    expect(replay.status).toBe(409);
    expect((await replay.json()).reasonCode).toBe("replay_terminal");
    expect((await storedProposal(proposal.proposalId))?.executionReceiptHash).toBe(firstBody.executionReceiptHash);
    const project = await request("GET", `/evidence?projectId=${projectId}`);
    expect(project.status).toBe(200);
    verifyReceiptChain(await receipts());
  });
});
