/**
 * In-memory route/middleware invocation, NOT HTTP/deployed acceptance.
 * Genuine signed API-session tokens; canonical DB authority is a named fixture.
 * No listener, network call, proof, native worker or service activation.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import child from "node:child_process";
import net from "node:net";
import { PcmRoundTripSandbox } from "../services/pcmRoundTripSandbox.js";
import { hash, type VerifiedApproval } from "../services/pcmRoundTripContract.js";

vi.mock("../lib/governance-action.js", () => ({
  appendGovernanceAction: vi.fn(),
  validateGovernanceApproval: vi.fn(),
  verifyGovernanceChain: vi.fn(),
}));
let createRouter: typeof import("./pcm-roundtrip-sandbox.js").createPcmRoundTripRouter;
let canonicalReader: typeof import("./pcm-roundtrip-sandbox.js").readCanonicalRoundTripApproval;
let defaultRouter: ReturnType<typeof createRouter>;
let generateToken: typeof import("../middleware/security.js").generateToken;
let canonicalFunctions: typeof import("../lib/governance-action.js");
const envNames = ["SESSION_SECRET", "NODE_ENV", "REPLIT_DEPLOYMENT", "GP_PCM_ROUNDTRIP_SANDBOX", "GP_PCM_ROUNDTRIP_DIRECTORY"];
const saved = new Map(envNames.map(name => [name, process.env[name]]));
const roots: string[] = [], stores: PcmRoundTripSandbox[] = [];
beforeAll(async () => {
  process.env.SESSION_SECRET = randomBytes(32).toString("hex");
  const module = await import("./pcm-roundtrip-sandbox.js");
  createRouter = module.createPcmRoundTripRouter;
  canonicalReader = module.readCanonicalRoundTripApproval; defaultRouter = module.default;
  ({ generateToken } = await import("../middleware/security.js"));
  canonicalFunctions = await import("../lib/governance-action.js");
});
beforeEach(() => {
  const deny = () => { throw Error("TEST_PROCESS_OR_NETWORK_DENIED"); };
  for (const key of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"] as const)
    vi.spyOn(child, key).mockImplementation(deny);
  vi.spyOn(net.Socket.prototype, "connect").mockImplementation(deny);
  vi.stubGlobal("fetch", deny);
  process.env.NODE_ENV = "test"; delete process.env.REPLIT_DEPLOYMENT;
  delete process.env.GP_PCM_ROUNDTRIP_SANDBOX;
});
afterEach(() => {
  for (const store of stores.splice(0)) store.close();
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
  vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.clearAllMocks();
});
afterAll(() => {
  for (const [name, value] of saved) {
    if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
});
async function invoke(router: ReturnType<typeof createRouter>, method: string, route: string,
  body: object = {}, token?: string, id?: string) {
  const req: any = { method: method.toUpperCase(), body, params: { id }, headers: token ? { authorization: `Bearer ${token}` } : {},
    ip: "127.0.0.1", socket: { remoteAddress: "127.0.0.1" }, path: route };
  let status = 200, value: any, sent = false;
  const res: any = {
    status: (code: number) => { status = code; return res; },
    json: (data: unknown) => { value = data; sent = true; return res; },
  };
  // Invoke the actual ordered router middleware and actual selected handler;
  // intentionally avoid constructing a server/listening socket.
  for (const layer of (router as any).stack) {
    if (sent) break;
    if (!layer.route) {
      let advanced = false;
      await layer.handle(req, res, () => { advanced = true; });
      if (!advanced) break;
    } else if (layer.route.path === route && layer.route.methods[method]) {
      await layer.route.stack[0].handle(req, res); break;
    }
  }
  return { status, value };
}
function fixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "gp-pcm-route-")); roots.push(directory);
  const approvals = new Map<string, VerifiedApproval>();
  const core = new PcmRoundTripSandbox(directory, async (_id, ref) => approvals.get(ref) ?? null,
    () => ({ sourceDigest: hash("fixture-source"), toolchainDigest: hash("fixture-node"), codecDigest: hash("fixture-codec") }));
  stores.push(core);
  const intake = vi.fn().mockResolvedValue({ rowId: 1 });
  const broker = vi.fn(() => core);
  return { core, approvals, intake, broker, router: createRouter({ broker, intake }), token: generateToken("admin@example.invalid", true) };
}
describe("default-off PCM sandbox route composition", () => {
  it.each(["anonymous", "forged", "non-admin"])("rejects %s before touching the broker", async mode => {
    const f = fixture();
    const token = mode === "anonymous" ? undefined : mode === "forged" ? "not-a-session" : generateToken("viewer@example.invalid", false);
    const result = await invoke(f.router, "post", "/jobs", { inputBase64: "YQ==" }, token);
    expect(result.status).toBe(mode === "non-admin" ? 403 : 401);
    expect(f.broker).not.toHaveBeenCalled();
  });
  it("rejects client actor, self-approval, executable and permit assertions", async () => {
    const f = fixture();
    for (const field of ["actor", "approved", "command", "permit"]) {
      const result = await invoke(f.router, "post", "/jobs", { inputBase64: "YQ==", [field]: "forged" }, f.token);
      expect(result.status).toBe(400);
    }
    expect(f.broker).not.toHaveBeenCalled();
  });
  it("serves the review → approval reference → run → oversight lifecycle using actual middleware", async () => {
    const f = fixture();
    const created = await invoke(f.router, "post", "/jobs", { inputBase64: Buffer.from("selected fixture".repeat(30)).toString("base64") }, f.token);
    expect(created.status).toBe(202); expect(created.value.job.actor).toBe("admin@example.invalid");
    const { job, digest } = created.value;
    expect(f.intake.mock.calls[0][0]).toMatchObject({ actionId: job.id, payloadHashes: { pcmJob: digest }, approvalSatisfied: false });
    const reference = `operator-approval:${job.id}`;
    f.approvals.set(reference, { reference, approver: "human-reviewer@example.invalid", jobDigest: digest,
      decidedAt: Date.now(), expiresAt: Date.now() + 60_000 });
    expect((await invoke(f.router, "post", "/jobs/:id/authorize", { approvalReference: reference }, f.token, job.id)).status).toBe(200);
    expect((await invoke(f.router, "post", "/jobs/:id/run", {}, f.token, job.id)).value.verification.status).toBe("HOST_COMPONENT_VERIFIED");
    const viewed = await invoke(f.router, "get", "/jobs/:id", {}, f.token, job.id);
    expect(viewed.value.state).toBe("VERIFIED"); expect(viewed.value.productionReady).toBe(false);
    expect((await invoke(f.router, "post", "/jobs/:id/run", {}, f.token, job.id)).status).toBe(409);
  });
  it("revokes orphan requests when canonical approval intake cannot commit", async () => {
    const f = fixture(); f.intake.mockResolvedValue({ rowId: null });
    const result = await invoke(f.router, "post", "/jobs", { inputBase64: "YQ==" }, f.token);
    expect(result.status).toBe(503);
    const id = f.intake.mock.calls[0][0].actionId;
    expect(f.core.inspect(id)?.state).toBe("REVOKED");
  });
  it("publishes only reverified digest evidence; replay does not execute the codec", async () => {
    const f = fixture();
    const created = f.core.request("admin@example.invalid", Buffer.from("public fixture".repeat(40)).toString("base64"));
    const reference = `operator-approval:${created.job.id}`;
    f.approvals.set(reference, { reference, approver: "reviewer@example.invalid", jobDigest: created.digest,
      decidedAt: Date.now(), expiresAt: Date.now() + 60_000 });
    expect((await invoke(f.router, "post", "/jobs/:id/publish-evidence", {}, f.token, created.job.id)).status).toBe(409);
    await f.core.authorize(created.job.id, reference); await f.core.run(created.job.id);
    const run = vi.spyOn(f.core, "run");
    f.intake.mockImplementation(async input => ({ rowId: 42, envelope: input, replayed: true }));
    for (let i = 0; i < 2; i++) {
      const response = await invoke(f.router, "post", "/jobs/:id/publish-evidence", {}, f.token, created.job.id);
      expect(response.status).toBe(200);
      expect(response.value).toMatchObject({ canonicalReceiptId: 42, executionRetryAllowed: false, productionReady: false });
    }
    const payload = f.intake.mock.calls[0][0];
    expect(payload).toMatchObject({ phase: "evidence", approver: "reviewer@example.invalid",
      replayReferences: [reference], payloadHashes: { pcmJob: created.digest } });
    expect(JSON.stringify(payload)).not.toContain("encodedBase64");
    expect(JSON.stringify(payload)).not.toContain("inputBase64");
    expect(run).not.toHaveBeenCalled();
    f.approvals.clear();
    expect((await invoke(f.router, "post", "/jobs/:id/publish-evidence", {}, f.token, created.job.id)).status).toBe(409);
    expect(run).not.toHaveBeenCalled();
  });
  it("keeps a verified result non-retryable when canonical publication is unavailable", async () => {
    const f = fixture(), created = f.core.request("admin@example.invalid", "YQ==");
    const reference = `operator-approval:${created.job.id}`;
    f.approvals.set(reference, { reference, approver: "reviewer@example.invalid", jobDigest: created.digest,
      decidedAt: Date.now(), expiresAt: Date.now() + 60_000 });
    await f.core.authorize(created.job.id, reference); await f.core.run(created.job.id);
    f.intake.mockResolvedValue({ rowId: null });
    const response = await invoke(f.router, "post", "/jobs/:id/publish-evidence", {}, f.token, created.job.id);
    expect(response.status).toBe(503); expect(response.value.executionRetryAllowed).toBe(false);
    expect(f.core.inspect(created.job.id)?.state).toBe("VERIFIED");
    await expect(f.core.run(created.job.id)).rejects.toThrow("authority_denied");
  });
  it("rejects extra dispatch fields and malformed job identifiers", async () => {
    const f = fixture();
    expect((await invoke(f.router, "post", "/jobs/:id/run", { permit: "fake" }, f.token, "not-a-uuid")).status).toBe(400);
    expect(f.broker).not.toHaveBeenCalled();
  });
  it.each(["default-off", "production", "deployment"])("refuses %s without making a store", async mode => {
    const f = fixture();
    if (mode !== "default-off") process.env.GP_PCM_ROUNDTRIP_SANDBOX = "1";
    process.env.GP_PCM_ROUNDTRIP_DIRECTORY = roots[0];
    if (mode === "production") process.env.NODE_ENV = "production";
    if (mode === "deployment") process.env.REPLIT_DEPLOYMENT = "1";
    const result = await invoke(defaultRouter, "post", "/jobs", { inputBase64: "YQ==" }, f.token);
    expect(result.status).toBe(503);
    expect(f.intake).not.toHaveBeenCalled();
  });
  it("canonical lookup requires exact payload binding and a keyed, complete chain containing the approval", async () => {
    const f = fixture(), job = f.core.request("admin@example.invalid", "YQ==");
    const record: any = { rowId: 19, integrity: { keyed: true }, envelope: {
      decidedAt: new Date().toISOString(), approvalBoundary: { approver: "reviewer@example.invalid" },
    } };
    vi.mocked(canonicalFunctions.validateGovernanceApproval).mockResolvedValue(record);
    vi.mocked(canonicalFunctions.verifyGovernanceChain).mockResolvedValue({ valid: true, truncated: false, ids: [19] } as any);
    expect(await canonicalReader(job.job.id, "ref", job.digest)).toMatchObject({ jobDigest: job.digest });
    expect(canonicalFunctions.validateGovernanceApproval).toHaveBeenCalledWith(job.job.id, "ref", { pcmJob: job.digest });
    for (const chain of [{ valid: false, truncated: false, ids: [19] },
      { valid: true, truncated: true, ids: [19] }, { valid: true, truncated: false, ids: [] }]) {
      vi.mocked(canonicalFunctions.verifyGovernanceChain).mockResolvedValue(chain as any);
      expect(await canonicalReader(job.job.id, "ref", job.digest)).toBeNull();
    }
    record.integrity.keyed = false;
    expect(await canonicalReader(job.job.id, "ref", job.digest)).toBeNull();
    vi.mocked(canonicalFunctions.validateGovernanceApproval).mockResolvedValue(null);
    expect(await canonicalReader(job.job.id, "self-asserted", job.digest)).toBeNull();
  });
});
