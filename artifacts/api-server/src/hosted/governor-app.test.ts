import { IncomingMessage, ServerResponse } from "node:http";
import { Duplex } from "node:stream";
import { randomBytes } from "node:crypto";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import express, { type RequestHandler } from "express";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createGovernorApp } from "./governor-app.js";

const origin = "https://governor.example.test";
// In-memory HTTP objects only: no listener, TCP request, database or provider.
async function invoke(app: RequestHandler, url: string, method = "GET", body?: unknown,
  headers: Record<string, string> = {}) {
  const socket = new Duplex({ read() {}, write(_chunk, _encoding, done) { done(); } });
  Object.defineProperty(socket, "remoteAddress", { value: "192.0.2.10" });
  const req = new IncomingMessage(socket as any);
  req.method = method; req.url = url;
  // A real HTTP parser marks the fully supplied message complete. Without
  // this, IncomingMessage auto-destruction aborts the fake socket while an
  // asynchronous route is awaiting its scripted store result.
  req.complete = true;
  const bytes = body === undefined ? undefined :
    Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
  req.headers = { host: "governor.example.test", ...headers,
    ...(bytes ? { "content-type": "application/json", "content-length": `${bytes.length}` } : {}) };
  const res = new ServerResponse(req);
  res.assignSocket(socket as any);
  let content = "";
  const end = res.end;
  res.end = function (chunk: any, ...args: any[]) {
    if (chunk) content += Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk);
    return (end as any).call(this, chunk, ...args);
  } as typeof res.end;
  const completed = new Promise<void>((resolve, reject) => {
    res.on("finish", resolve); res.on("error", reject);
  });
  req.push(bytes ?? null); if (bytes) req.push(null);
  await app(req as any, res as any, error => { if (error) throw error; });
  await completed;
  socket.destroy();
  return { status: res.statusCode, headers: res.getHeaders(),
    body: content ? JSON.parse(content) : undefined };
}
const pass: RequestHandler = (_req, _res, next) => next();

describe("request-only Governor composition; injected fixtures, not production evidence", () => {
  async function application() {
    const governor = express.Router();
    const decorate = vi.fn(pass), guard = vi.fn(pass);
    const exchange = vi.fn((_req, res) => res.json({ fixture: "verified-exchange" }));
    governor.get("/policies", (_req, res) => res.json({ fixture: "governor" }));
    const app = await createGovernorApp({ origins: [origin] }, {
      decorate, guardLocalOperator: guard, exchange, governor,
    });
    return { app, decorate, guard, exchange };
  }
  it("keeps the known route and no-store/security headers", async () => {
    const { app, decorate } = await application();
    const result = await invoke(app, "/api/guardian-governor/policies");
    expect(result.status).toBe(200);
    expect(result.headers["cache-control"]).toBe("no-store");
    expect(result.headers["x-content-type-options"]).toBe("nosniff");
    expect(decorate).not.toHaveBeenCalled();
  });
  it("decorates only the existing Clerk exchange", async () => {
    const { app, decorate, exchange } = await application();
    expect((await invoke(app, "/api/auth/clerk-exchange", "POST", {})).status).toBe(200);
    expect(decorate).toHaveBeenCalledTimes(1);
    expect(exchange).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["GET", "/agents"], ["POST", "/agents"], ["POST", "/agents/fixture/revoke"],
    ["GET", "/tools"], ["POST", "/tools"], ["POST", "/tools/fixture/revoke"],
    ["GET", "/policies"], ["POST", "/policies"], ["POST", "/policies/1/activate"],
    ["GET", "/proposals"], ["POST", "/proposals"], ["POST", "/approvals"], ["POST", "/decisions"],
    ["POST", "/execute"], ["GET", "/evidence"],
  ])("passes the reviewed %s %s operation to its injected guarded router", async (method, path) => {
    const governor = express.Router(), decorate = vi.fn(pass), guarded = vi.fn(pass);
    governor.use(guarded, (_req, res) => res.json({ fixture: true }));
    const app = await createGovernorApp({ origins: [origin] }, {
      governor, decorate, guardLocalOperator: pass,
      exchange: (_req, res) => { res.status(503).end(); },
    });
    expect((await invoke(app, `/api/guardian-governor${path}`, method)).status).toBe(200);
    expect(guarded).toHaveBeenCalledTimes(1);
    expect(decorate).not.toHaveBeenCalled();
  });
  it.each([
    "/api/auth/signup", "/api/auth/verify-otp", "/api/projects", "/api/health",
    "/api/guardian-governor-extra", "/api-server/api/guardian-governor/policies",
    "/api/kojie-hub", "/api/spiderclaw", "/API/guardian-governor",
    "/api/guardian-governor/native", "/api/guardian-governor",
  ])("leaves excluded paths unavailable before provider decoration: %s", async path => {
    const { app, decorate, guard } = await application();
    expect((await invoke(app, path)).status).toBe(404);
    expect(decorate).not.toHaveBeenCalled();
    expect(guard).not.toHaveBeenCalled();
  });
  it.each(["PUT", "PATCH", "DELETE", "HEAD"])("rejects unsupported method %s", async method => {
    const { app, decorate } = await application();
    expect((await invoke(app, "/api/guardian-governor/policies", method)).status).toBe(405);
    expect(decorate).not.toHaveBeenCalled();
  });
  it("rejects GET on the token exchange", async () => {
    const { app, exchange } = await application();
    expect((await invoke(app, "/api/auth/clerk-exchange")).status).toBe(405);
    expect(exchange).not.toHaveBeenCalled();
  });
  it("rejects an unsupported method on a known operation before the guard", async () => {
    const { app, guard } = await application();
    const result = await invoke(app, "/api/guardian-governor/execute");
    expect(result.status).toBe(405);
    expect(result.headers.allow).toBe("POST, OPTIONS");
    expect(guard).not.toHaveBeenCalled();
  });
  it("snapshots configured origins rather than retaining a mutable caller list", async () => {
    const origins = [origin], governor = express.Router();
    const decorate = vi.fn(pass);
    const app = await createGovernorApp({ origins }, {
      governor, decorate, guardLocalOperator: pass,
      exchange: (_req, res) => { res.json({ fixture: true }); },
    });
    origins.push("https://later.example.test");
    expect((await invoke(app, "/api/auth/clerk-exchange", "POST", {}, {
      origin: "https://later.example.test",
    })).status).toBe(403);
    expect(decorate).not.toHaveBeenCalled();
  });
  it("denies an unselected origin before SQL/provider middleware", async () => {
    const { app, decorate, guard } = await application();
    expect((await invoke(app, "/api/auth/clerk-exchange", "POST", {}, {
      origin: "https://untrusted.vercel.app",
    })).status).toBe(403);
    expect(decorate).not.toHaveBeenCalled(); expect(guard).not.toHaveBeenCalled();
  });
  it("answers selected-origin preflight without a provider or SQL", async () => {
    const { app, decorate, guard } = await application();
    const result = await invoke(app, "/api/auth/clerk-exchange", "OPTIONS", undefined, {
      origin, "access-control-request-method": "POST",
    });
    expect(result.status).toBe(204);
    expect(result.headers["access-control-allow-origin"]).toBe(origin);
    expect(decorate).not.toHaveBeenCalled(); expect(guard).not.toHaveBeenCalled();
  });
  it.each([
    ["{", 400], ['"' + "a".repeat(2 * 1024 * 1024) + '"', 413],
  ] as const)("rejects malformed/oversized JSON before provider calls", async (body, code) => {
    const { app, decorate, guard } = await application();
    expect((await invoke(app, "/api/auth/clerk-exchange", "POST", body)).status).toBe(code);
    expect(decorate).not.toHaveBeenCalled(); expect(guard).not.toHaveBeenCalled();
  });
  it("does not let rotating untrusted forwarded IPs bypass the exchange limit", async () => {
    const { app, decorate } = await application();
    for (let index = 0; index < 60; index++) {
      expect((await invoke(app, "/api/auth/clerk-exchange", "POST", {}, {
        "x-forwarded-for": `198.51.100.${index + 1}`,
      })).status).toBe(200);
    }
    expect((await invoke(app, "/api/auth/clerk-exchange", "POST", {}, {
      "x-forwarded-for": "203.0.113.1",
    })).status).toBe(429);
    expect(decorate).toHaveBeenCalledTimes(60);
  });
});

describe("existing Governor router + token guard with a scripted in-memory store", () => {
  // This is NOT PostgreSQL, a transaction/lock emulator or physical custody.
  // It supplies selected canonical rows and records mutations for branch tests.
  let schema: any, core: any, security: any, router: any;
  let rows: Map<any, any[]>, app: Awaited<ReturnType<typeof createGovernorApp>>;
  let transaction: ReturnType<typeof vi.fn>, adapter: ReturnType<typeof vi.fn>;
  let select: ReturnType<typeof vi.fn>, statements: ReturnType<typeof vi.fn>;
  let oldSecret: string | undefined;
  let oldAuditKey: string | undefined, fixtureAuditKey: string;
  const environmentNames = ["AUDIT_SIGNING_KEY", "AUDIT_REQUIRE_PQC", "AUDIT_HMAC_ALG",
    "EPHEMERAL_DATABASE_TESTS", "GOVERNANCE_TEST_SIGNING_KEY", "AUDIT_KEY_AUTHORITY"];
  let inheritedEnvironment: Map<string, string | undefined>;
  let strictStore = false, strictFault = "", currentAdmins = new Set<string>();
  let currentSuperAdmins = new Set<string>();
  let dialect: any, governorModule: any, evidence: any, artifactModule: any;
  let binding: any;
  const artifactDirectories: string[] = [];
  const projectId = 7, owner = "owner@example.test", approver = "approver@example.test", payload = "bounded-fixture";
  function result(table: any) {
    let values = [...(rows.get(table) ?? [])];
    const query: any = { then: (resolve: any, reject: any) => Promise.resolve(values).then(resolve, reject) };
    query.where = (expression: any) => {
      if (strictStore) {
        const rendered = dialect.sqlToQuery(expression);
        for (const match of rendered.sql.matchAll(/"[^"]+"\."([^"]+)" = \$(\d+)/g)) {
          const property = match[1].replace(/_([a-z])/g, (_: string, c: string) => c.toUpperCase());
          values = values.filter(row => row[property] === rendered.params[Number(match[2]) - 1]);
        }
        if (table === schema.auditLogsTable) {
          const requestId = rendered.params.find((v: any) => typeof v === "string" && v.startsWith("guardian-hosted:v1:"));
          values = values.filter(row => row.metadata?.chain?.stream === "agent-actions" &&
            (!requestId || row.metadata?.governance?.requestId === requestId));
        }
      }
      return query;
    };
    query.limit = (n: number) => { if (strictStore) values = values.slice(0, n); return query; };
    query.orderBy = () => {
      if (strictStore) values.sort((a, b) => (b.sequence ?? b.id) - (a.sequence ?? a.id));
      return query;
    };
    return query;
  }
  beforeAll(async () => {
    oldSecret = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = randomBytes(48).toString("hex");
    oldAuditKey = process.env.AUDIT_SIGNING_KEY;
    fixtureAuditKey = randomBytes(48).toString("hex");
    process.env.AUDIT_SIGNING_KEY = fixtureAuditKey;
    vi.resetModules();
    schema = await import("@workspace/db/schema");
    dialect = new (await import("drizzle-orm/pg-core")).PgDialect();
    const database: any = {
      select: (...args: any[]) => { select(...args); return { from: (table: any) => result(table) }; },
      execute: (...args: any[]) => {
        statements(...args);
        if (strictStore && dialect.sqlToQuery(args[0]).sql.includes("FROM pg_index")) return Promise.resolve({
          rows: strictFault === "missing_index" ? [] : [{
            expression: "metadata -> 'governance' ->> 'requestId'",
            predicate: "metadata -> 'chain' ->> 'stream' = 'agent-actions' AND metadata -> 'governance' ->> 'requestId' IS NOT NULL",
          }],
        });
        return Promise.resolve([]);
      },
      insert: (table: any) => ({ values: (value: any) => ({
        returning: async () => {
          if (strictStore && table === schema.auditLogsTable &&
              ((strictFault === "before_codec" && value.metadata.governance.context.hostedGovernor.eventType === "execution.admission") ||
               (strictFault === "after_codec" && value.metadata.governance.phase === "execution")))
            throw Error("scripted evidence insertion failure");
          const row = { id: (rows.get(table)?.length ?? 0) + 1, ...value };
          rows.set(table, [...(rows.get(table) ?? []), row]); return [row];
        },
      }) }),
      update: (table: any) => ({ set: (value: any) => ({
        where: () => {
          const values = rows.get(table) ?? [];
          for (const row of values) Object.assign(row, value);
          return Object.assign(Promise.resolve(), { returning: async () => values });
        },
      }) }),
    };
    database.transaction = async (work: any) => {
      transaction();
      const snapshot = strictStore ? new Map([...rows].map(([table, values]) => [table, structuredClone(values)])) : undefined;
      try {
        const value = await work(database);
        if (strictStore && strictFault === "uncertain_commit") throw Error("scripted commit completion unknown");
        return value;
      } catch (error) {
        if (snapshot && strictFault !== "uncertain_commit") rows = snapshot;
        throw error;
      }
    };
    vi.doMock("@workspace/db", () => ({
      ...schema, db: database,
      pool: { query: () => { throw new Error("unqualified pool access forbidden in fixtures"); } },
    }));
    vi.doMock("@workspace/admin-emails", () => ({
      SUPER_ADMINS: [approver],
      isAdminEmail: (email: string) => currentAdmins.has(email.toLowerCase()),
      isSuperAdminEmail: (email: string) => currentSuperAdmins.has(email.toLowerCase()),
    }));
    vi.doMock("../lib/governance-action.js", async () => ({
      ...await vi.importActual<typeof import("../lib/governance-action.js")>("../lib/governance-action.js"),
      appendGovernanceAction: async () => ({ rowId: 1 }),
    }));
    security = await import("../middleware/security.js");
    core = await import("../lib/guardian-governor.js");
    // A fresh forwarding witness per test survives restoreMocks and is checked
    // by a positive execution control. A detached spy could falsely report
    // "not called" for every negative case after Vitest restores exports.
    vi.doMock("../lib/guardian-governor.js", () => ({
      ...core, safeAdapter: (...args: any[]) => adapter(...args),
    }));
    governorModule = await import("../routes/guardian-governor.js");
    router = governorModule.default;
    evidence = await import("../lib/hosted-governor-evidence.js");
    artifactModule = await import("./codec-artifact-binding.js");
  });
  beforeEach(async () => {
    strictStore = false; strictFault = ""; currentAdmins = new Set([approver]);
    currentSuperAdmins = new Set([approver]);
    inheritedEnvironment = new Map(environmentNames.map(key => [key, process.env[key]]));
    for (const key of environmentNames)
      vi.stubEnv(key, key === "AUDIT_SIGNING_KEY" ? fixtureAuditKey : undefined);
    transaction = vi.fn(); select = vi.fn(); statements = vi.fn();
    adapter = vi.fn((...args: any[]) => core.safeAdapter(...args));
    rows = new Map<any, any[]>([
      [schema.projectsTable, [{ id: projectId, ownerEmail: owner }]],
      [schema.guardianAgentsTable, [{ projectId, agentId: "fixture-agent", status: "active" }]],
      [schema.guardianToolsTable, [{ projectId, toolId: "hash.sha256", status: "active", actionScopes: ["hash"] }]],
      [schema.guardianPoliciesTable, [{
        projectId, version: 1, digest: "fixture-policy", enabled: true,
        document: {
          allowedAgentIds: ["fixture-agent"], allowedToolActions: { "hash.sha256": ["hash"] },
          maxPayloadBytes: 4096, approvalRequired: { hash: true }, riskByAction: { hash: "low" },
        },
      }]],
      [schema.guardianProposalsTable, [{
        id: 1, projectId, proposalId: "fixture-proposal", agentId: "fixture-agent",
        toolId: "hash.sha256", action: "hash", payload, payloadHash: core.sha256(core.canonical(payload)),
        policyVersion: 1, policyDigest: "fixture-policy", state: "pending",
        leaseId: "fixture-lease", leaseExpiresAt: new Date(Date.now() + 60_000), approvalRequired: true,
      }]],
      [schema.guardianApprovalsTable, [{
        projectId, proposalId: "fixture-proposal", agentId: "fixture-agent", toolId: "hash.sha256",
        action: "hash", payloadHash: core.sha256(core.canonical(payload)),
        policyVersion: 1, policyDigest: "fixture-policy", receiptId: 1,
      }]],
      [schema.guardianGovernorReceiptsTable, [{
        id: 1, sequence: 1, projectId, actor: approver, eventType: "approval.create", outcome: "allowed",
        receiptHash: core.sha256("scripted-approval-receipt"),
      }]],
    ]);
    app = await createGovernorApp({ origins: [origin] }, {
      decorate: pass, guardLocalOperator: security.guardLocalOperatorToken,
      exchange: (_req, res) => { res.status(503).json({ fixture: "exchange_not_selected" }); },
      governor: router,
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    expect(environmentNames.every(key => process.env[key] === inheritedEnvironment.get(key))).toBe(true);
  });
  afterAll(() => {
    if (oldAuditKey === undefined) delete process.env.AUDIT_SIGNING_KEY;
    else process.env.AUDIT_SIGNING_KEY = oldAuditKey;
    for (const directory of artifactDirectories) fs.rmSync(directory, { recursive: true, force: true });
    if (oldSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = oldSecret;
    vi.doUnmock("@workspace/db"); vi.doUnmock("@workspace/admin-emails");
    vi.doUnmock("../lib/governance-action.js");
    vi.doUnmock("../lib/guardian-governor.js");
  });
  const requestBody = () => ({
    projectId, proposalId: "fixture-proposal", leaseId: "fixture-lease", payload,
  });
  async function execute(body = requestBody(), email = owner, staleAdmin = false) {
    const token = security.generateClerkExchangeToken(email, staleAdmin, "user_fixture");
    return invoke(app, "/api/guardian-governor/execute", "POST", body, { authorization: `Bearer ${token}` });
  }
  async function selectStrictFixture(probe = false, approve = true) {
    strictStore = true;
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "gp-http-binding-"));
    artifactDirectories.push(directory);
    fs.writeFileSync(path.join(directory, "governor.mjs"), "inert fixture; never evaluated\n");
    const sha = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
    const expected = { source: sha("fixture source"), settings: sha("fixture settings") };
    const manifest = artifactModule.canonicalBinding({
      schema: artifactModule.CODEC_BINDING_SCHEMA, generator: "gp-governor-build-v2", nodeMajor: 22,
      codecSourceSha256: expected.source, buildSettingsDigest: expected.settings,
      bundleSha256: sha(fs.readFileSync(path.join(directory, "governor.mjs"))),
      files: [{ path: "governor.mjs", sha256: sha(fs.readFileSync(path.join(directory, "governor.mjs"))) }],
    }) + "\n";
    fs.writeFileSync(path.join(directory, "codec-binding.json"), manifest);
    binding = artifactModule.loadCodecArtifactBinding(pathToFileURL(path.join(directory, "governor.mjs")), sha(manifest), expected);
    rows.set(schema.auditLogsTable, []);
    rows.set(schema.guardianApprovalsTable, []);
    rows.set(schema.guardianGovernorReceiptsTable, []);
    const proposal = rows.get(schema.guardianProposalsTable)![0];
    const policy = rows.get(schema.guardianPoliciesTable)![0];
    if (probe) {
      proposal.toolId = "nucleus.nc2.roundtrip"; proposal.action = "verify";
      proposal.payload = { sampleId: "gp-nc2-public-probe-v1" };
      proposal.payloadHash = core.sha256(core.canonical(proposal.payload));
      Object.assign(rows.get(schema.guardianToolsTable)![0], { toolId: proposal.toolId, actionScopes: ["verify"] });
      Object.assign(policy.document, {
        allowedToolActions: { [proposal.toolId]: ["verify"] }, approvalRequired: { verify: true }, riskByAction: { verify: "low" },
      });
    }
    proposal.policyDigest = policy.digest = core.sha256(core.canonical(policy.document));
    // Scripted canonical request evidence only, not real PostgreSQL custody.
    const tx: any = {
      execute: async () => ({ rows: [{
        expression: "metadata -> 'governance' ->> 'requestId'",
        predicate: "metadata -> 'chain' ->> 'stream' = 'agent-actions' AND metadata -> 'governance' ->> 'requestId' IS NOT NULL",
      }] }),
      select: () => ({ from: (table: any) => result(table) }),
      insert: (table: any) => ({ values: (value: any) => ({ returning: async () => {
        const row = { id: (rows.get(table)?.length ?? 0) + 1, ...value };
        rows.set(table, [...(rows.get(table) ?? []), row]); return [row];
      } }) }),
    };
    await evidence.appendHostedGovernorReceipt(tx, {
      projectId, eventType: "proposal.create", outcome: "requested",
      proposalId: proposal.proposalId, agentId: proposal.agentId, toolId: proposal.toolId,
      action: proposal.action, payloadHash: proposal.payloadHash, policyDigest: proposal.policyDigest,
      policyVersion: proposal.policyVersion, actor: owner,
      detail: { leaseId: proposal.leaseId, leaseExpiresAt: proposal.leaseExpiresAt.toISOString(), approvalRequired: true },
    }, binding);
    app = await createGovernorApp({ origins: [origin] }, {
      decorate: pass, guardLocalOperator: security.guardLocalOperatorToken,
      exchange: (_req, res) => { res.status(503).json({ fixture: "exchange_not_selected" }); },
      governor: governorModule.createGuardianGovernorRouter(binding),
    });
    if (approve) {
      const token = security.generateClerkExchangeToken(approver, true, "user_approver_fixture");
      const approved = await invoke(app, "/api/guardian-governor/approvals", "POST", {
        projectId, proposalId: proposal.proposalId,
      }, { authorization: `Bearer ${token}` });
      expect(approved.status, JSON.stringify(approved.body)).toBe(201);
    }
    transaction.mockClear(); adapter.mockClear();
  }
  it.each([false, true])("binds compact hosted denial to verified primary request evidence; tampered=%s", async (tampered) => {
    await selectStrictFixture(false, false);
    const proposal = rows.get(schema.guardianProposalsTable)![0];
    if (tampered) rows.get(schema.guardianGovernorReceiptsTable)![0].receiptHash = "0".repeat(64);
    const token = security.generateClerkExchangeToken(approver, true, "user_approver_fixture");
    const result = await invoke(app, "/api/guardian-governor/decisions", "POST", {
      projectId, proposalId: proposal.proposalId, decision: "deny",
      expectedPayloadHash: proposal.payloadHash, expectedPolicyDigest: proposal.policyDigest,
    }, { authorization: `Bearer ${token}` });
    expect(result.status, JSON.stringify(result.body)).toBe(tampered ? 503 : 201);
    expect(proposal.state).toBe(tampered ? "pending" : "denied");
    expect(adapter).not.toHaveBeenCalled();
    if (!tampered) {
      const receipt = rows.get(schema.guardianGovernorReceiptsTable)!.at(-1)!;
      expect(receipt.eventType).toBe("approval.deny");
      expect(receipt.actor).toBe(approver);
      expect(result.body.receiptId).toBe(receipt.id);
      expect(rows.get(schema.auditLogsTable)!.at(-1)!.metadata.integrity.keyed).toBe(true);
    }
  });
  it("strict super-admin approval is keyed and its receipt actor is retained for another current admin executor", async () => {
    await selectStrictFixture();
    currentAdmins.add("executor@example.test");
    const res = await execute(requestBody(), "executor@example.test");
    expect(res.status).toBe(200); expect(adapter).toHaveBeenCalledTimes(1);
    expect(res.body.veriGateProjection).toBe("recorded_keyed_verified_in_transaction");
    const audit = rows.get(schema.auditLogsTable)!.at(-1)!;
    expect(audit.metadata.governance.approvalBoundary).toEqual({ required: true, satisfied: true, approver });
    expect(audit.metadata.governance.actor).toBe("executor@example.test");
    expect(audit.metadata.integrity.keyed).toBe(true);
    expect(transaction).toHaveBeenCalledTimes(1);
  });
  it("runs real NC2 through the strict HTTP admission path with synthetic artifact custody and keyed fixture receipts", async () => {
    await selectStrictFixture(true);
    const res = await execute({ ...requestBody(), payload: { sampleId: "gp-nc2-public-probe-v1" } } as any);
    expect(res.status).toBe(200);
    expect(res.body.result.exactBytesRestored).toBe(true);
    expect(res.body.result.profile.artifactBinding.manifestDigest).toBe(binding.manifestDigest);
    expect(res.body.result.profile.fingerprint).toBe(binding.fingerprint);
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(rows.get(schema.auditLogsTable)!.at(-1)!.metadata.integrity.keyed).toBe(true);
  });
  it.each(["missing_index", "before_codec", "after_codec", "uncertain_commit"])(
    "strict %s fault never reports success or automatically retries", async fault => {
      await selectStrictFixture(); strictFault = fault;
      const before = rows.get(schema.guardianGovernorReceiptsTable)!.length;
      const res = await execute();
      expect(res.status).toBe(503); expect(res.body.ok).toBe(false);
      expect(res.body.reconciliationRequired).toBe(true);
      expect(res.body.adapterInvoked).toBe(["after_codec", "uncertain_commit"].includes(fault));
      expect(adapter).toHaveBeenCalledTimes(["after_codec", "uncertain_commit"].includes(fault) ? 1 : 0);
      expect(transaction).toHaveBeenCalledTimes(1);
      if (fault !== "uncertain_commit") {
        expect(rows.get(schema.guardianProposalsTable)![0].state).toBe("pending");
        expect(rows.get(schema.guardianGovernorReceiptsTable)).toHaveLength(before);
      }
    });
  it.each(["missing approval receipt", "unsigned approval", "stale artifact", "changed approval", "changed policy document", "changed approval requirement", "changed lease expiry"])(
    "strict %s is blocked before the codec", async variant => {
      await selectStrictFixture();
      const receipts = rows.get(schema.guardianGovernorReceiptsTable)!;
      const approval = receipts.find(row => row.eventType === "approval.create")!;
      if (variant === "missing approval receipt") rows.set(schema.guardianGovernorReceiptsTable, receipts.filter(row => row !== approval));
      if (variant === "unsigned approval") rows.get(schema.auditLogsTable)!.at(-1)!.metadata.integrity.keyed = false;
      if (variant === "stale artifact") receipts[0].detail.hostedArtifact.manifestDigest = "f".repeat(64);
      if (variant === "changed approval") approval.actor = "changed@example.test";
      if (variant === "changed policy document") rows.get(schema.guardianPoliciesTable)![0].document.maxPayloadBytes++;
      if (variant === "changed approval requirement") rows.get(schema.guardianProposalsTable)![0].approvalRequired = false;
      if (variant === "changed lease expiry") rows.get(schema.guardianProposalsTable)![0].leaseExpiresAt = new Date(Date.now() + 60 * 60_000);
      const res = await execute();
      expect(res.status).toBe(503); expect(adapter).not.toHaveBeenCalled();
      expect(res.body.adapterInvoked).toBe(false);
    });
  it("strict terminal replay records a keyed denial and never invokes the codec again", async () => {
    await selectStrictFixture(); expect((await execute()).status).toBe(200);
    const res = await execute();
    expect(res.status).toBe(409); expect(res.body.reasonCode).toBe("replay_terminal");
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(rows.get(schema.auditLogsTable)!.at(-1)!.metadata.integrity.keyed).toBe(true);
  });
  it("rejects missing identity and spoofed email before any store read", async () => {
    const res = await invoke(app, "/api/guardian-governor/execute", "POST", requestBody(), {
      "x-user-email": owner,
    });
    expect(res.status).toBe(401); expect(select).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled(); expect(adapter).not.toHaveBeenCalled();
  });
  it("rejects an invalid session before a store read", async () => {
    const res = await invoke(app, "/api/guardian-governor/execute", "POST", requestBody(), {
      authorization: "Bearer invalid-fixture",
    });
    expect(res.status).toBe(401); expect(select).not.toHaveBeenCalled();
    expect(adapter).not.toHaveBeenCalled();
  });
  it("rejects an expired signed fixture session before a store read", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() - 31 * 24 * 60 * 60_000);
    const token = security.generateClerkExchangeToken(owner, false, "user_fixture");
    clock.mockRestore();
    const res = await invoke(app, "/api/guardian-governor/execute", "POST", requestBody(), {
      authorization: `Bearer ${token}`,
    });
    expect(res.status).toBe(401);
    expect(select).not.toHaveBeenCalled(); expect(adapter).not.toHaveBeenCalled();
  });
  it("does not trust a stale admin token claim to access another owner's project", async () => {
    expect((await execute(requestBody(), "stranger@example.test", true)).status).toBe(404);
    expect(transaction).not.toHaveBeenCalled(); expect(adapter).not.toHaveBeenCalled();
  });
  it("runs the unchanged bounded adapter and receipt hash logic using fixture rows", async () => {
    const res = await execute();
    expect(res.status).toBe(200);
    expect(res.body.result.adapter).toBe("hash.sha256");
    expect(res.body.executionReceiptHash).toMatch(/^[a-f0-9]{64}$/);
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(rows.get(schema.guardianProposalsTable)?.[0].state).toBe("executed");
    expect(rows.get(schema.guardianGovernorReceiptsTable)).toHaveLength(2);
  });
  it("runs real public NC2 encode/decode through the existing Governor route with fixture storage", async () => {
    const probe = await import("../lib/nucleus-governed-probe.js");
    const body = { ...requestBody(), payload: { sampleId: "gp-nc2-public-probe-v1" } };
    const proposal = rows.get(schema.guardianProposalsTable)![0];
    proposal.toolId = probe.NUCLEUS_PROBE_TOOL; proposal.action = probe.NUCLEUS_PROBE_ACTION;
    proposal.payload = body.payload; proposal.payloadHash = core.sha256(core.canonical(body.payload));
    Object.assign(rows.get(schema.guardianToolsTable)![0], {
      toolId: proposal.toolId, actionScopes: [proposal.action],
    });
    Object.assign(rows.get(schema.guardianPoliciesTable)![0].document, {
      allowedToolActions: { [proposal.toolId]: [proposal.action] },
      approvalRequired: { [proposal.action]: true }, riskByAction: { [proposal.action]: "low" },
    });
    Object.assign(rows.get(schema.guardianApprovalsTable)![0], {
      toolId: proposal.toolId, action: proposal.action, payloadHash: proposal.payloadHash,
    });
    const token = security.generateClerkExchangeToken(owner, false, "user_fixture");
    const res = await invoke(app, "/api/guardian-governor/execute", "POST", body, {
      authorization: `Bearer ${token}`,
    });
    expect(res.status).toBe(200);
    expect(res.body.result.adapter).toBe(probe.NUCLEUS_PROBE_TOOL);
    expect(res.body.result.exactBytesRestored).toBe(true);
    expect(res.body.result.inputSha256).toBe(res.body.result.decodedSha256);
    expect(res.body.result.profile.externalFullModeCodebook).toBe(false);
    expect(adapter).toHaveBeenCalledTimes(1);
  });
  it("strict execution rejects a revoked super-admin approval before invoking the adapter", async () => {
    await selectStrictFixture();
    currentSuperAdmins.delete(approver);
    const res = await execute();
    expect(res.status).toBe(409);
    expect(res.body.reasonCode).toBe("approver_authority_changed");
    expect(adapter).not.toHaveBeenCalled();
    expect(rows.get(schema.guardianProposalsTable)![0].state).toBe("invalidated");
  });
  it("denies owner-only approval without granting super-admin authority", async () => {
    rows.set(schema.guardianApprovalsTable, []);
    const token = security.generateClerkExchangeToken(owner, false, "user_fixture");
    const res = await invoke(app, "/api/guardian-governor/approvals", "POST", {
      projectId, proposalId: "fixture-proposal",
    }, { authorization: `Bearer ${token}` });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("selected_super_admin_must_sign_in");
    expect(rows.get(schema.guardianApprovalsTable)).toHaveLength(0);
    expect(transaction).not.toHaveBeenCalled();
    expect(adapter).not.toHaveBeenCalled();
  });
  it("allows a current signed-in super-admin to approve without invoking the adapter", async () => {
    rows.set(schema.guardianApprovalsTable, []);
    const token = security.generateClerkExchangeToken(approver, true, "user_approver_fixture");
    const res = await invoke(app, "/api/guardian-governor/approvals", "POST", {
      projectId, proposalId: "fixture-proposal", approverEmail: approver,
    }, { authorization: `Bearer ${token}` });
    expect(res.status).toBe(201);
    expect(rows.get(schema.guardianApprovalsTable)).toHaveLength(1);
    expect(adapter).not.toHaveBeenCalled();
  });
  it.each([
    ["missing approval", "approval_required", 403],
    ["changed payload", "payload_mismatch", 403],
    ["expired lease", "lease_expired", 409],
    ["stale policy", "authority_changed", 409],
    ["disallowed adapter", "adapter_not_qualified", 409],
  ])("denies %s before the adapter", async (variant, reason, status) => {
    const body = requestBody(), proposal = rows.get(schema.guardianProposalsTable)![0];
    if (variant === "missing approval") rows.set(schema.guardianApprovalsTable, []);
    if (variant === "changed payload") body.payload = "mutated-fixture";
    if (variant === "expired lease") proposal.leaseExpiresAt = new Date(0);
    if (variant === "stale policy") rows.get(schema.guardianPoliciesTable)![0].version = 2;
    if (variant === "disallowed adapter") {
      proposal.toolId = "unqualified-tool";
      rows.get(schema.guardianToolsTable)![0].toolId = "unqualified-tool";
      rows.get(schema.guardianPoliciesTable)![0].document.allowedToolActions = { "unqualified-tool": ["hash"] };
    }
    const res = await execute(body);
    expect(res.status).toBe(status);
    expect(res.body.reasonCode).toBe(reason);
    expect(adapter).not.toHaveBeenCalled();
    expect(rows.get(schema.guardianGovernorReceiptsTable)).toHaveLength(2);
    expect(rows.get(schema.guardianGovernorReceiptsTable)!.at(-1)!.outcome).not.toBe("executed");
  });
  it("does not execute twice after a terminal fixture state", async () => {
    expect((await execute()).status).toBe(200);
    const res = await execute();
    expect(res.status).toBe(409); expect(res.body.reasonCode).toBe("replay_terminal");
    expect(adapter).toHaveBeenCalledTimes(1);
  });
});
