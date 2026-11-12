/**
 * Actual routers + scoped adapter, in-memory canonical/broker doubles.
 * No database (including SQLite), server, codec, worker or provider runs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";
import { randomBytes } from "node:crypto";
import http from "node:http";
import net from "node:net";
import child from "node:child_process";
import { createPcmRoundTripRouter, readCanonicalRoundTripRecord } from "./pcm-roundtrip-sandbox.js";
import { createGovernanceActionsRouter } from "./governance-actions.js";
import { createLocalAccountAuthority, localPrincipal } from "../services/localAccountAuthority.js";
import { createLocalApprovalContext, createLocalApprovalReaders } from "../services/localApprovalReaders.js";
import { localRequestGate } from "../services/localAcceptanceRequest.js";
import { hash } from "../services/pcmRoundTripContract.js";
import * as canonical from "../lib/governance-action.js";
vi.mock("@workspace/db", () => ({
  db: new Proxy({}, { get() { throw Error("REAL_DATABASE_FORBIDDEN"); } }),
  auditLogsTable: {},
}));
vi.mock("../lib/governance-action.js", () => ({
  appendGovernanceAction: vi.fn(), validateGovernanceApproval: vi.fn(), verifyGovernanceChain: vi.fn(),
  findPendingGovernanceAction: vi.fn(), GOVERNANCE_OUTCOMES: [],
  exportGovernanceActions: vi.fn(), getGovernanceActionByRowId: vi.fn(), listGovernanceActions: vi.fn(),
}));
const key = randomBytes(32).toString("hex"), T = 2000000000;
const account = { id: "00000000-0000-4000-8000-000000000001", email: "a@example.invalid",
  name: "Fixture A", role: "admin", active: true };
const id = "00000000-0000-4000-8000-000000000010", digest = hash("synthetic-J1");
function signed(role = "admin") {
  return jwt.sign({ sub: account.id, email: account.email, name: account.name, role,
    source: "platform", iat: T - 60, exp: T + 300 }, key);
}
function fixture(role = "admin", active = true) {
  const reads = vi.fn(async () => ({ ...account, role, active }));
  const auth = createLocalAccountAuthority(key, reads, () => T);
  // Actual auth and request gate; body arrives as text just like express.text.
  const middleware: any = async (req: any, res: any, next: any) => {
    let ok = false;
    await auth(req, res, () => { ok = true; });
    if (ok) localRequestGate(req, res, next);
  };
  const broker: any = {
    request: vi.fn(() => ({ job: { id, operation: "nucleus.nc2.host-roundtrip",
      target: "sandbox-in-process-nc2" }, digest })),
    inspect: vi.fn(() => ({ job: { id, operation: "nucleus.nc2.host-roundtrip",
      target: "sandbox-in-process-nc2" }, state: "REQUESTED", digest, localIntegrity: true })),
    authorize: vi.fn(async () => ({ state: "APPROVED" })), run: vi.fn(),
    revoke: vi.fn(), verifiedEvidence: vi.fn(),
  };
  const getBroker = vi.fn(() => broker);
  const intake = vi.fn(async (_input: unknown) => ({ rowId: 1 }));
  const pcm = createPcmRoundTripRouter({ broker: getBroker, intake: intake as any, authenticate: middleware });
  const governance = createGovernanceActionsRouter({
    approvalContext: createLocalApprovalContext(broker.inspect),
  });
  return { reads, middleware, broker, getBroker, intake, pcm, governance };
}
async function invoke(router: any, method: string, path: string, rawBody: string,
  bearer: string | undefined, parentAuth?: any, headers = {}) {
  const req: any = { method: method.toUpperCase(), originalUrl: path.startsWith("/jobs")
    ? `/api/pcm-roundtrip-sandbox${path.replace(":id", id)}`
    : `/api/governance-actions${path}`, body: rawBody, params: { id },
    headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), ...headers } };
  let status = 200, body: any, sent = false;
  const responseHeaders: Record<string, string> = {};
  const res: any = { setHeader: (k: string, v: string) => { responseHeaders[k] = v; },
    status: (value: number) => { status = value; return res; },
    json: (value: any) => { body = value; sent = true; return res; } };
  let passed = !parentAuth;
  if (parentAuth) await parentAuth(req, res, () => { passed = true; });
  if (passed && !sent) for (const layer of router.stack) {
    if (sent) break;
    if (!layer.route) {
      let next = false; await layer.handle(req, res, () => { next = true; });
      if (!next) break;
    } else if (layer.route.path === path && layer.route.methods[method]) {
      await layer.route.stack[0].handle(req, res); break;
    }
  }
  return { status, body, req, headers: responseHeaders };
}
beforeEach(() => {
  const deny = () => { throw Error("FORBIDDEN_IO"); };
  vi.spyOn(http.Server.prototype, "listen").mockImplementation(deny);
  vi.spyOn(net.Socket.prototype, "connect").mockImplementation(deny);
  vi.spyOn(globalThis, "fetch").mockImplementation(deny);
  for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"] as const)
    vi.spyOn(child, name).mockImplementation(deny);
});
afterEach(() => {
  expect(http.Server.prototype.listen).not.toHaveBeenCalled();
  expect(net.Socket.prototype.connect).not.toHaveBeenCalled();
  expect(globalThis.fetch).not.toHaveBeenCalled();
  for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"] as const)
    expect(child[name]).not.toHaveBeenCalled();
  vi.restoreAllMocks(); vi.clearAllMocks();
});
describe("restricted acceptance router wiring", () => {
  it.each(["anonymous", "invalid", "operator", "inactive", "override", "duplicate"])(
    "denies %s before broker, canonical writes, admission or encoder entry", async mode => {
      const f = fixture(mode === "operator" ? "operator" : "admin", mode !== "inactive");
      const bearer = mode === "anonymous" ? undefined : mode === "invalid" ? "bad"
        : signed(mode === "operator" ? "operator" : "admin");
      const raw = mode === "override" ? '{"role":"superAdmin"}' : mode === "duplicate" ? '{"a":1,"a":2}' : "{}";
      const result = await invoke(f.pcm, "post", "/jobs/:id/run", raw, bearer);
      expect(result.status).toBe(mode === "operator" ? 403 : ["override", "duplicate"].includes(mode) ? 400 : 401);
      expect(f.getBroker).not.toHaveBeenCalled(); expect(f.intake).not.toHaveBeenCalled();
      expect(f.broker.run).not.toHaveBeenCalled(); expect(canonical.appendGovernanceAction).not.toHaveBeenCalled();
      expect(localPrincipal(result.req)).toBeUndefined();
    });
  it("uses selected auth inside PCM and retains server-owned requester ID", async () => {
    const f = fixture();
    const result = await invoke(f.pcm, "post", "/jobs", '{"inputBase64":"Zml4dHVyZQ=="}', signed());
    expect(result.status).toBe(202); expect(f.reads).toHaveBeenCalledTimes(1);
    expect(f.intake.mock.calls[0]?.[0]).toMatchObject({
      actor: account.email, context: { localRequester: { accountId: account.id } },
    });
    expect(f.broker.run).not.toHaveBeenCalled();
  });
  it("stamps a real canonical approval handler without implicit authorization/run", async () => {
    const f = fixture();
    vi.mocked(canonical.findPendingGovernanceAction).mockResolvedValue({
      envelope: { actionId: id, agent: "pcm-host-roundtrip-sandbox",
        actionType: "nucleus.nc2.host-roundtrip", target: "sandbox-in-process-nc2",
        approvalBoundary: { required: true }, payloadHashes: { pcmJob: digest },
        receiptIds: [], evidenceHashes: [], requestId: `pcm-host:${id}:request`,
        context: { localRequester: { schema: "gp.pcm.local-requester.v1", accountId: account.id } } },
    } as any);
    vi.mocked(canonical.appendGovernanceAction).mockImplementation(async input => ({
      rowId: 1, replayed: false, envelope: input as any,
    }));
    const result = await invoke(f.governance, "post", "/approve", JSON.stringify({ actionId: id }), signed(), f.middleware);
    expect(result.status).toBe(200);
    expect(canonical.appendGovernanceAction).toHaveBeenCalledOnce();
    expect(vi.mocked(canonical.appendGovernanceAction).mock.calls[0][0].context).toMatchObject({
      localApprovalAuthority: { schema: "gp.pcm.local-approval-stamp.v1", approverId: account.id, jobDigest: digest },
    });
    expect(f.broker.authorize).not.toHaveBeenCalled(); expect(f.broker.run).not.toHaveBeenCalled();
  });
  it("canonical reader denies broken chain and unstamped legacy approvals", async () => {
    vi.mocked(canonical.validateGovernanceApproval).mockResolvedValue({
      rowId: 1, integrity: { keyed: true }, envelope: { decidedAt: new Date(T * 1000).toISOString(),
        approvalBoundary: { approver: account.email } },
    } as any);
    vi.mocked(canonical.verifyGovernanceChain).mockResolvedValue({ valid: false, ids: [1] } as any);
    expect(await readCanonicalRoundTripRecord(id, "approval", digest)).toBeNull();
    vi.mocked(canonical.verifyGovernanceChain).mockResolvedValue({ valid: true, truncated: false, ids: [1] } as any);
    const accounts = vi.fn(async () => account);
    const readers = createLocalApprovalReaders(readCanonicalRoundTripRecord, accounts);
    expect(await readers.live(id, "approval", digest)).toBeNull();
    expect(accounts).not.toHaveBeenCalled();
  });
  it("publication uncertainty is not reported as integrity failure or safe retry", async () => {
    const f = fixture();
    f.broker.verifiedEvidence.mockResolvedValue({ job: { id }, jobDigest: digest,
      receiptDigest: hash("receipt"), admissionDigest: hash("admission"), approvalDigest: hash("approval") });
    f.intake.mockRejectedValueOnce(Error("confirmation lost"));
    const result = await invoke(f.pcm, "post", "/jobs/:id/publish-evidence", "{}", signed());
    expect(result.status).toBe(503); expect(result.body.error.code).toBe("evidence_publication_unconfirmed");
    expect(f.broker.run).not.toHaveBeenCalled();
  });
  it("default PCM authentication still rejects platform sessions and accepts its legacy session", async () => {
    const saved = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = randomBytes(32).toString("hex");
    try {
      vi.resetModules();
      const module = await import("./pcm-roundtrip-sandbox.js");
      const security = await import("../middleware/security.js");
      const broker = vi.fn(() => ({ inspect: vi.fn(() => ({ state: "REQUESTED" })) }) as any);
      const router = module.createPcmRoundTripRouter({ broker, intake: vi.fn() as any });
      const denied = await invoke(router, "get", "/jobs/:id", "", signed());
      expect(denied.status).toBe(401); expect(broker).not.toHaveBeenCalled();
      const allowed = await invoke(router, "get", "/jobs/:id", "", security.generateToken(account.email, true));
      expect(allowed.status).toBe(200); expect(broker).toHaveBeenCalledOnce();
    } finally {
      if (saved === undefined) delete process.env.SESSION_SECRET; else process.env.SESSION_SECRET = saved;
    }
  });
});
