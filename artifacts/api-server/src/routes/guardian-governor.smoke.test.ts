import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { canonical as canonicalBinding } from "../lib/guardian-governor.js";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

const memory = vi.hoisted(() => {
  type Column = { table: string; name: string };
  type Table = { __table: string; [key: string]: any };
  type Expr = any;
  const tables: Record<string, Table> = {};
  const table = (name: string, names: string[]) => {
    const value: Table = { __table: name };
    for (const column of names) value[column] = { table: name, name: column } satisfies Column;
    tables[name] = value;
    return value;
  };
  const projectsTable = table("projects", ["id", "ownerEmail"]);
  const guardianAgentsTable = table("guardian_agents", ["id", "projectId", "agentId", "status", "metadata", "revokedAt"]);
  const guardianToolsTable = table("guardian_tools", ["id", "projectId", "toolId", "actionScopes", "status", "revokedAt"]);
  const guardianPoliciesTable = table("guardian_policies", ["id", "projectId", "version", "digest", "document", "enabled"]);
  const guardianApprovalsTable = table("guardian_approvals", ["id", "projectId", "proposalId", "agentId", "toolId", "action", "payloadHash", "policyDigest", "policyVersion", "receiptId"]);
  const guardianProposalsTable = table("guardian_proposals", ["id", "projectId", "proposalId", "agentId", "toolId", "action", "payload", "payloadHash", "policyDigest", "policyVersion", "approvalRequired", "leaseId", "leaseExpiresAt", "state", "executingAt", "resultJson", "executionReceiptId", "executionReceiptHash"]);
  const guardianGovernorReceiptsTable = table("guardian_governor_receipts", ["id", "projectId", "sequence", "eventType", "outcome", "proposalId", "agentId", "toolId", "action", "payloadHash", "policyVersion", "policyDigest", "actor", "detail", "predecessorHash", "receiptHash"]);
  const database: Record<string, any[]> = {};
  for (const name of Object.keys(tables)) database[name] = [];
  let nextId = 1;
  let queryCount = 0;
  let transactionTail: Promise<void> = Promise.resolve();
  let failReceiptInsert = false;

  const columnValue = (row: any, column: Column) => row?.[column.name];
  const eq = (left: any, right: any): Expr => ({ kind: "eq", left, right });
  const and = (...conditions: any[]): Expr => ({ kind: "and", conditions });
  const desc = (value: any) => ({ kind: "desc", value });
  const max = (value: any) => ({ kind: "max", value });
  const isNull = (value: any) => ({ kind: "isNull", value });
  const gt = (left: any, right: any) => ({ kind: "gt", left, right });
  const sql = (strings: TemplateStringsArray, ...values: any[]) => ({ kind: "sql", strings: [...strings], values });

  function sqlMatches(row: any, expr: any): boolean {
    const { strings, values } = expr;
    const compact = strings.join(" ? ").toLowerCase();
    if (compact.includes(" <> ") && values.length === 4) {
      return columnValue(row, values[0]) !== values[1] || columnValue(row, values[2]) !== values[3];
    }
    if (compact.includes(" < ") && values.length === 2 && values[0]?.table) {
      return columnValue(row, values[0]) < values[1];
    }
    return true;
  }
  function matches(row: any, expr: any): boolean {
    if (!expr) return true;
    if (expr.kind === "eq") {
      const left = expr.left?.table ? columnValue(row, expr.left) : expr.left;
      const right = expr.right?.table ? columnValue(row, expr.right) : expr.right;
      return left === right;
    }
    if (expr.kind === "and") return expr.conditions.every((condition: any) => matches(row, condition));
    if (expr.kind === "isNull") return columnValue(row, expr.value) == null;
    if (expr.kind === "gt") return columnValue(row, expr.left) > expr.right;
    if (expr.kind === "sql") return sqlMatches(row, expr);
    return true;
  }
  function decode(value: any) {
    if (value?.kind === "sql") {
      const json = value.values.find((item: any) => typeof item === "string");
      if (value.strings.join("").includes("::jsonb") && typeof json === "string") return JSON.parse(json);
    }
    return value;
  }
  function project(row: any, selection: any) {
    if (!selection || Object.keys(selection).length === 0) return { ...row };
    return Object.fromEntries(Object.entries(selection).map(([key, col]: [string, any]) => [
      key, col?.kind === "max" ? columnValue(row, col.value) : columnValue(row, col),
    ]));
  }
  function makeDb() {
    const api: any = {
      select(selection?: any) {
        let source: any;
        let condition: any;
        let ordering: any;
        let count: number | undefined;
        const query: any = {
          from(value: any) { source = value; return query; },
          where(value: any) { condition = value; return query; },
          orderBy(value: any) { ordering = value; return query; },
          limit(value: number) { count = value; return query; },
          then(resolve: any, reject: any) {
            queryCount++;
            let rows = (database[source.__table] ?? []).filter((row) => matches(row, condition));
            if (ordering?.kind === "desc") rows = [...rows].sort((a, b) => (columnValue(b, ordering.value) ?? 0) - (columnValue(a, ordering.value) ?? 0));
            if (ordering?.table) rows = [...rows].sort((a, b) => (columnValue(a, ordering) ?? 0) - (columnValue(b, ordering) ?? 0));
            if (selection && Object.values(selection).some((value: any) => value?.kind === "max")) {
              const aggregate: any = {};
              for (const [key, value] of Object.entries(selection) as [string, any][]) {
                aggregate[key] = value?.kind === "max"
                  ? Math.max(0, ...rows.map((row) => columnValue(row, value.value) ?? 0))
                  : undefined;
              }
              rows = [aggregate];
              selection = undefined;
            }
            if (count !== undefined) rows = rows.slice(0, count);
            return Promise.resolve(rows.map((row) => project(row, selection))).then(resolve, reject);
          },
        };
        return query;
      },
      insert(target: any) { return insertBuilder(target); },
      update(target: any) { return updateBuilder(target); },
      execute: async () => { queryCount++; return []; },
      async transaction(callback: (tx: any) => Promise<any>) {
        let release!: () => void;
        const previous = transactionTail;
        transactionTail = new Promise<void>((resolve) => { release = resolve; });
        await previous;
        const snapshot = structuredClone(database);
        try { return await callback(makeDb()); }
        catch (error) {
          for (const key of Object.keys(database)) database[key] = snapshot[key];
          throw error;
        } finally { release(); }
      },
    };
    function insertBuilder(target: any) {
      let values: any;
      const builder: any = {
        values(value: any) { values = value; return builder; },
        async returning(selection?: any) {
          queryCount++;
          if (target === guardianGovernorReceiptsTable && failReceiptInsert) {
            failReceiptInsert = false;
            throw new Error("simulated receipt insert outage");
          }
          const row = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, decode(value)]));
          row.id ??= nextId++;
          if (target === guardianProposalsTable) {
            row.state ??= "pending";
            row.resultJson ??= null;
            row.executingAt ??= null;
            row.executionReceiptId ??= null;
            row.executionReceiptHash ??= null;
          }
          database[target.__table].push(row);
          return [selection ? project(row, selection) : { ...row }];
        },
      };
      return builder;
    }
    function updateBuilder(target: any) {
      let changes: any;
      let condition: any;
      let completed = false;
      const apply = (selection?: any) => {
        if (completed) return [];
        completed = true;
        queryCount++;
        const rows = database[target.__table].filter((row) => matches(row, condition));
        rows.forEach((row) => Object.assign(row, changes));
        return rows.map((row) => selection ? project(row, selection) : { ...row });
      };
      const builder: any = {
        set(value: any) { changes = value; return builder; },
        where(value: any) { condition = value; return builder; },
        returning(selection?: any) { return Promise.resolve(apply(selection)); },
        then(resolve: any, reject: any) { return Promise.resolve(apply()).then(resolve, reject); },
      };
      return builder;
    }
    return api;
  }
  const db = makeDb();
  function reset() {
    for (const tableName of Object.keys(database)) database[tableName] = [];
    nextId = 1;
    queryCount = 0;
    failReceiptInsert = false;
    transactionTail = Promise.resolve();
    database.projects.push({ id: 1, ownerEmail: "owner@example.test" }, { id: 2, ownerEmail: "other@example.test" });
    database.guardian_agents.push({ id: nextId++, projectId: 1, agentId: "agent-a", status: "active", metadata: null });
    database.guardian_tools.push({ id: nextId++, projectId: 1, toolId: "echo.record", actionScopes: ["record"], status: "active" });
    database.guardian_tools.push({ id: nextId++, projectId: 1, toolId: "hash.sha256", actionScopes: ["hash"], status: "active" });
    const document = {
      allowedAgentIds: ["agent-a"],
      allowedToolActions: { "echo.record": ["record"], "hash.sha256": ["hash"] },
      riskByAction: { record: "low", hash: "low" },
      approvalRequired: { record: true, hash: false },
      maxPayloadBytes: 100_000,
    };
    database.guardian_policies.push({ id: nextId++, projectId: 1, version: 1, digest: "policy-v1", document, enabled: true });
  }
  return {
    db, tables, projectsTable, guardianAgentsTable, guardianToolsTable, guardianPoliciesTable,
    guardianApprovalsTable, guardianProposalsTable, guardianGovernorReceiptsTable,
    eq, and, desc, max, isNull, gt, sql, reset, database,
    get queryCount() { return queryCount; },
    failNextReceipt() { failReceiptInsert = true; },
  };
});

vi.mock("@workspace/db", () => ({
  db: memory.db,
  projectsTable: memory.projectsTable,
  guardianAgentsTable: memory.guardianAgentsTable,
  guardianToolsTable: memory.guardianToolsTable,
  guardianPoliciesTable: memory.guardianPoliciesTable,
  guardianApprovalsTable: memory.guardianApprovalsTable,
  guardianProposalsTable: memory.guardianProposalsTable,
  guardianGovernorReceiptsTable: memory.guardianGovernorReceiptsTable,
}));

vi.mock("drizzle-orm", () => ({
  and: memory.and, eq: memory.eq, desc: memory.desc, max: memory.max,
  isNull: memory.isNull, gt: memory.gt, sql: memory.sql,
}));

// These fixtures represent project owners who also hold super-admin approval
// authority. Real session qualification is tested in governance-approvers.test.
vi.mock("../lib/governance-approvers.js", () => ({
  canApproveAs: (req: any, selected?: string) =>
    ["owner@example.test", "admin@example.test"].includes(req.verifiedEmail) &&
    (!selected || selected === req.verifiedEmail),
  isSuperAdminEmail: (email: string) => ["owner@example.test", "admin@example.test"].includes(email),
}));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.headers["x-test-auth"] !== "yes") return res.status(401).json({ ok: false, error: "Unauthorized" });
    (req as any).verifiedEmail = req.headers["x-test-email"] ?? "owner@example.test";
    return next();
  },
  getUserEmail: (req: express.Request) => (req as any).verifiedEmail ?? null,
  isAdmin: (email: string | null) => email?.toLowerCase() === "admin@example.test",
}));

vi.mock("../lib/governance-action.js", () => ({
  appendGovernanceAction: vi.fn(async () => ({ rowId: 1 })),
}));

vi.mock("../lib/guardian-governor.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/guardian-governor.js")>();
  return { ...actual, safeAdapter: vi.fn(actual.safeAdapter) };
});

import guardianGovernorRouter from "./guardian-governor.js";
import { safeAdapter } from "../lib/guardian-governor.js";
import { canonical, sha256, governorReceiptPreimage } from "../lib/guardian-governor.js";

let server: http.Server;
let baseUrl: string;
const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as any).log = { error: vi.fn() };
    next();
  });
  app.use("/api/guardian-governor", guardianGovernorRouter);
  const instance = http.createServer(app);
  instance.listen(0, "127.0.0.1", () => {
    server = instance;
    baseUrl = `http://127.0.0.1:${(instance.address() as AddressInfo).port}`;
    resolve();
  });
  instance.on("error", reject);
});

beforeEach(() => {
  memory.reset();
  vi.clearAllMocks();
});
afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((resolve, reject) => server?.close((error) => error ? reject(error) : resolve()));
});

async function request(method: string, path: string, body?: any, auth: "owner" | "admin" | "unverified" | "none" = "owner") {
  await serverReady;
  const headers: Record<string, string> = {};
  if (auth !== "none") {
    headers["x-test-auth"] = "yes";
    headers["x-test-email"] = auth === "admin" ? "admin@example.test" : auth === "unverified" ? "unverified:owner@example.test" : "owner@example.test";
  }
  if (body !== undefined) headers["Content-Type"] = "application/json";
  return fetch(`${baseUrl}/api/guardian-governor${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
const payload = { value: 7, nested: { z: true, a: "ok" } };
const proposalBody = (proposalId = "proposal-a", data: unknown = payload, projectId = 1, toolId = "echo.record", action = "record") => ({
  projectId, agentId: "agent-a", toolId, action, proposalId, payload: data,
});
async function createProposal(proposalId = "proposal-a", data: unknown = payload, toolId = "echo.record", action = "record") {
  const response = await request("POST", "/proposals", proposalBody(proposalId, data, 1, toolId, action));
  expect(response.status).toBe(201);
  return (await response.json()).proposal;
}
async function execute(proposal: any, data: unknown = proposal.payload, leaseId = proposal.leaseId) {
  return request("POST", "/execute", { projectId: 1, proposalId: proposal.proposalId, leaseId, payload: data });
}
function receiptChain() {
  const receipts = memory.database.guardian_governor_receipts;
  for (let i = 0; i < receipts.length; i++) {
    const receipt = receipts[i];
    const predecessorHash = i ? receipts[i - 1].receiptHash : "0".repeat(64);
    expect(receipt.sequence).toBe(i + 1);
    expect(receipt.predecessorHash).toBe(predecessorHash);
    const preimage = governorReceiptPreimage({
      projectId: receipt.projectId, sequence: receipt.sequence, eventType: receipt.eventType, outcome: receipt.outcome,
      proposalId: receipt.proposalId, agentId: receipt.agentId, toolId: receipt.toolId, action: receipt.action,
      payloadHash: receipt.payloadHash, policyVersion: receipt.policyVersion, policyDigest: receipt.policyDigest,
      actor: receipt.actor, detail: receipt.detail, predecessorHash,
    });
    expect(receipt.receiptHash).toBe(sha256(preimage));
  }
}

describe("guardian governor HTTP lifecycle", () => {
  function compactInput(proposal: any, decision: "approve" | "deny") {
    return { projectId: 1, proposalId: proposal.proposalId, decision,
      expectedPayloadHash: proposal.payloadHash, expectedPolicyDigest: proposal.policyDigest };
  }
  function bindRealPolicyDigest() {
    const policy = memory.database.guardian_policies[0];
    policy.digest = sha256(canonical(policy.document));
  }
  it("commits a compact approval once and rejects changed, cross-project and expired reviews", async () => {
    bindRealPolicyDigest();
    const proposal = await createProposal("compact-approve");
    const input = compactInput(proposal, "approve");
    expect((await request("POST", "/decisions", { ...input, projectId: 2 })).status).toBe(404);
    expect((await request("POST", "/decisions", { ...input, expectedPayloadHash: "0".repeat(64) })).status).toBe(409);
    const first = await request("POST", "/decisions", input);
    expect(first.status).toBe(201);
    const body = await first.json();
    expect(body).toMatchObject({ ok: true, decision: "approve", proposalId: proposal.proposalId });
    expect(body.receiptId).toBeGreaterThan(0);
    expect((await request("POST", "/decisions", input)).status).toBe(200);
    expect(memory.database.guardian_approvals).toHaveLength(1);
    const expired = await createProposal("compact-expired");
    memory.database.guardian_proposals.find((p: any) => p.proposalId === expired.proposalId).leaseExpiresAt = new Date(0);
    expect((await request("POST", "/decisions", compactInput(expired, "approve"))).status).toBe(409);
    expect(safeAdapter).not.toHaveBeenCalled();
    receiptChain();
  });
  it("records an explicit denial, keeps historical approvals, and prevents execution and replay", async () => {
    bindRealPolicyDigest();
    const proposal = await createProposal("compact-deny");
    expect((await request("POST", "/decisions", compactInput(proposal, "approve"))).status).toBe(201);
    const denial = await request("POST", "/decisions", compactInput(proposal, "deny"));
    expect(denial.status).toBe(201);
    const result = await denial.json();
    expect(result).toMatchObject({ ok: true, decision: "deny", proposalId: proposal.proposalId });
    expect(memory.database.guardian_governor_receipts.find((r: any) => r.id === result.receiptId))
      .toMatchObject({ eventType: "approval.deny", outcome: "denied" });
    expect(memory.database.guardian_approvals).toHaveLength(1);
    expect((await execute(proposal)).status).toBe(409);
    expect((await request("POST", "/decisions", compactInput(proposal, "approve"))).status).toBe(409);
    expect(safeAdapter).not.toHaveBeenCalled();
    receiptChain();
  });
  it("requires a verified project owner or admin before any database query", async () => {
    expect((await request("GET", "/agents?projectId=1", undefined, "none")).status).toBe(401);
    expect(memory.queryCount).toBe(0);
    expect((await request("GET", "/agents?projectId=1", undefined, "unverified")).status).toBe(401);
    expect(memory.queryCount).toBe(0);
    expect((await request("GET", "/agents?projectId=1", undefined, "admin")).status).toBe(200);
    expect((await request("GET", "/agents?projectId=1", undefined, "owner")).status).toBe(200);
  });

  it("hides cross-project resources and rejects forged actor/scope or malformed bodies", async () => {
    expect((await request("GET", "/agents?projectId=2")).status).toBe(404);
    expect((await request("POST", "/proposals", proposalBody("forged", payload, 2))).status).toBe(404);
    expect((await request("POST", "/proposals", { ...proposalBody(), actor: "admin@example.test" })).status).toBe(400);
    expect((await request("POST", "/proposals", { ...proposalBody(), unexpected: true })).status).toBe(400);
    expect((await request("POST", "/proposals", { projectId: 1, agentId: "agent-a", toolId: "echo.record", action: "record", proposalId: "missing" })).status).toBe(400);
    expect(memory.database.guardian_proposals).toHaveLength(0);
  });

  it("creates a real proposal row with canonical payload hashing, including JSON null", async () => {
    const response = await request("POST", "/proposals", proposalBody("canonical", { z: 1, a: [2, 3] }));
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.proposal).toMatchObject({
      proposalId: "canonical", projectId: 1, state: "pending", payload: { a: [2, 3], z: 1 },
      payloadHash: sha256(canonical({ z: 1, a: [2, 3] })), policyDigest: "policy-v1", policyVersion: 1,
    });
    const nullProposal = await createProposal("null-payload", null);
    expect(nullProposal.payload).toBeNull();
    expect(nullProposal.payloadHash).toBe(sha256("null"));
    receiptChain();
  });

  it("denies unsupported adapters with an auditable receipt and rejects proposal id reuse", async () => {
    const denied = await request("POST", "/proposals", proposalBody("unsupported", "unsafe", 1, "unsafe.adapter", "run"));
    expect(denied.status).toBe(403);
    expect(memory.database.guardian_governor_receipts.at(-1)).toMatchObject({ eventType: "proposal.create", outcome: "denied", detail: { reasonCode: "policy_or_adapter_denied" } });
    const existing = await createProposal("reused");
    const again = await request("POST", "/proposals", proposalBody("reused", { changed: true }));
    expect(again.status).toBe(409);
    expect(memory.database.guardian_proposals).toHaveLength(1);
    expect(memory.database.guardian_proposals[0].id).toBe(existing.id);
    expect(memory.database.guardian_governor_receipts.at(-1).detail.reasonCode).toBe("proposal_id_reused");
    receiptChain();
  });

  it("rejects payload/lease/approval mismatches without executing or altering pending state", async () => {
    const proposal = await createProposal();
    const mismatch = await execute(proposal, { different: true });
    expect(mismatch.status).toBe(403);
    expect((await mismatch.json()).reasonCode).toBe("payload_mismatch");
    const wrongLease = await execute(proposal, payload, "lease:wrong");
    expect(wrongLease.status).toBe(403);
    expect((await wrongLease.json()).reasonCode).toBe("lease_mismatch");
    const missingApproval = await execute(proposal);
    expect(missingApproval.status).toBe(403);
    expect((await missingApproval.json()).reasonCode).toBe("approval_required");
    expect(memory.database.guardian_proposals[0].state).toBe("pending");
    expect(safeAdapter).not.toHaveBeenCalled();
    receiptChain();
  });

  it("creates approval once, replays idempotently without extending lease, and lists only exact approval bindings", async () => {
    const proposal = await createProposal();
    const first = await request("POST", "/approvals", { projectId: 1, proposalId: proposal.proposalId });
    expect(first.status).toBe(201);
    const firstBody = await first.json();
    const leaseExpiry = new Date(firstBody.leaseExpiresAt).getTime();
    const replay = await request("POST", "/approvals", { projectId: 1, proposalId: proposal.proposalId });
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ replayed: true, leaseExpiresAt: firstBody.leaseExpiresAt });
    expect(memory.database.guardian_approvals).toHaveLength(1);
    expect(new Date(memory.database.guardian_proposals[0].leaseExpiresAt).getTime()).toBe(leaseExpiry);
    const otherProposal = await createProposal("another");
    const forged = { ...memory.database.guardian_approvals[0], id: 999, proposalId: "another", payloadHash: "wrong" };
    memory.database.guardian_approvals.push(forged);
    const listing = await (await request("GET", "/proposals?projectId=1")).json();
    expect(listing.proposals.find((row: any) => row.proposalId === proposal.proposalId).approvalGranted).toBe(true);
    expect(listing.proposals.find((row: any) => row.proposalId === otherProposal.proposalId).approvalGranted).toBe(false);
    receiptChain();
  });

  it("marks an expired proposal on approval and execution attempts and appends expiry receipts", async () => {
    const approvalProposal = await createProposal("expired-approval");
    memory.database.guardian_proposals[0].leaseExpiresAt = new Date(Date.now() - 1);
    expect((await request("POST", "/approvals", { projectId: 1, proposalId: approvalProposal.proposalId })).status).toBe(409);
    expect(memory.database.guardian_proposals[0].state).toBe("expired");
    const executionProposal = await createProposal("expired-execution", "hello", "hash.sha256", "hash");
    memory.database.guardian_proposals.find((row: any) => row.proposalId === executionProposal.proposalId).leaseExpiresAt = new Date(Date.now() - 1);
    const response = await execute(executionProposal);
    expect(response.status).toBe(409);
    expect((await response.json()).reasonCode).toBe("lease_expired");
    expect(memory.database.guardian_proposals.find((row: any) => row.proposalId === executionProposal.proposalId).state).toBe("expired");
    expect(memory.database.guardian_governor_receipts.filter((row: any) => row.outcome === "expired")).toHaveLength(2);
    receiptChain();
  });

  it.each(["agent", "tool", "policy"])("invalidates pending authority after %s revocation/change without adapter execution", async (kind) => {
    const proposal = await createProposal(`invalid-${kind}`, "hello", "hash.sha256", "hash");
    if (kind === "agent") {
      expect((await request("POST", "/agents/agent-a/revoke", { projectId: 1 })).status).toBe(200);
    } else if (kind === "tool") {
      expect((await request("POST", "/tools/hash.sha256/revoke", { projectId: 1 })).status).toBe(200);
    } else {
      const policy = await request("POST", "/policies", {
        projectId: 1,
        document: {
          allowedAgentIds: ["agent-a"],
          allowedToolActions: { "hash.sha256": ["hash"] },
          riskByAction: { hash: "low" },
          approvalRequired: { hash: false },
          maxPayloadBytes: 100_000,
        },
      });
      expect(policy.status).toBe(201);
      expect((await request("POST", "/policies/2/activate", { projectId: 1 })).status).toBe(200);
    }
    const response = await execute(proposal);
    expect(response.status).toBe(409);
    expect((await response.json()).reasonCode).toBe("not_pending");
    expect(memory.database.guardian_proposals[0].state).toBe("invalidated");
    expect(safeAdapter).not.toHaveBeenCalled();
    receiptChain();
  });

  it("executes a deterministic safe adapter, preserves terminal result on replay, and audits replay denial", async () => {
    const proposal = await createProposal("successful", "hello", "hash.sha256", "hash");
    const response = await execute(proposal);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.result).toEqual({ adapter: "hash.sha256", deterministicValidation: true, sha256: sha256("hello") });
    expect(body.operationBinding).toMatchObject({ governorReceiptId: body.executionReceiptId,
      governorReceiptHash: body.executionReceiptHash, resultSha256: sha256(canonicalBinding(body.result)) });
    expect(body.operationBindingDigest).toBe(sha256(canonicalBinding(body.operationBinding)));
    expect(body.veriGateProjection).toBe("recorded_not_independently_verified");
    expect(body.veriGateReceiptRowId).toBe(1);
    const { appendGovernanceAction } = await import("../lib/governance-action.js");
    expect(appendGovernanceAction).toHaveBeenLastCalledWith(expect.objectContaining({
      context: expect.objectContaining({ ...body.operationBinding, operationBindingDigest: body.operationBindingDigest }),
    }));
    expect(memory.database.guardian_proposals[0]).toMatchObject({ state: "executed", resultJson: body.result });
    const receiptId = memory.database.guardian_proposals[0].executionReceiptId;
    const replay = await execute(proposal);
    expect(replay.status).toBe(409);
    expect((await replay.json()).reasonCode).toBe("replay_terminal");
    expect(memory.database.guardian_proposals[0]).toMatchObject({ state: "executed", resultJson: body.result, executionReceiptId: receiptId });
    expect(memory.database.guardian_governor_receipts.at(-1)).toMatchObject({ eventType: "execution", outcome: "denied", detail: { reasonCode: "replay_terminal" } });
    receiptChain();
  });

  it("returns 422 with a failed receipt when the real deterministic adapter fails", async () => {
    const proposal = await createProposal("adapter-failure", "hello", "hash.sha256", "hash");
    vi.mocked(safeAdapter).mockRejectedValueOnce(new Error("deterministic adapter unavailable"));
    const response = await execute(proposal);
    expect(response.status).toBe(422);
    expect(memory.database.guardian_proposals[0].state).toBe("failed");
    expect(memory.database.guardian_governor_receipts.at(-1)).toMatchObject({ eventType: "execution", outcome: "failed", detail: { reasonCode: "adapter_failed" } });
    receiptChain();
  });

  it("rolls back primary proposal state when receipt insertion fails", async () => {
    const proposal = await createProposal("atomic-failure", "hello", "hash.sha256", "hash");
    memory.failNextReceipt();
    const response = await execute(proposal);
    expect(response.status).toBe(503);
    expect(memory.database.guardian_proposals[0].state).toBe("pending");
    expect(memory.database.guardian_governor_receipts.some((row: any) => row.eventType === "execution")).toBe(false);
    expect(safeAdapter).toHaveBeenCalledTimes(1);
  });

  it("does not undo the committed primary execution if the legacy evidence projection fails", async () => {
    const { appendGovernanceAction } = await import("../lib/governance-action.js");
    const proposal = await createProposal("legacy-failure", "hello", "hash.sha256", "hash");
    vi.mocked(appendGovernanceAction).mockRejectedValueOnce(new Error("legacy projection unavailable"));
    const response = await execute(proposal);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ veriGateProjection: "not_recorded", veriGateReceiptRowId: null });
    expect(memory.database.guardian_proposals[0].state).toBe("executed");
    expect(memory.database.guardian_governor_receipts.at(-1).outcome).toBe("executed");
  });

  it("serializes concurrent execution and revocation so the adapter cannot run after revocation", async () => {
    const proposal = await createProposal("race", "hello", "hash.sha256", "hash");
    let releaseAdapter!: () => void;
    let entered!: () => void;
    const adapterEntered = new Promise<void>((resolve) => { entered = resolve; });
    const gate = new Promise<void>((resolve) => { releaseAdapter = resolve; });
    vi.mocked(safeAdapter).mockImplementationOnce(async (...args: any[]) => {
      entered();
      await gate;
      return { adapter: "hash.sha256", deterministicValidation: true, sha256: sha256(args[2]) };
    });
    const executing = execute(proposal);
    await adapterEntered;
    const revoking = request("POST", "/tools/hash.sha256/revoke", { projectId: 1 });
    releaseAdapter();
    expect((await executing).status).toBe(200);
    expect((await revoking).status).toBe(200);
    expect(memory.database.guardian_proposals[0].state).toBe("executed");
    expect(memory.database.guardian_tools.find((row: any) => row.toolId === "hash.sha256").status).toBe("revoked");
    expect(safeAdapter).toHaveBeenCalledTimes(1);
    receiptChain();
  });
});