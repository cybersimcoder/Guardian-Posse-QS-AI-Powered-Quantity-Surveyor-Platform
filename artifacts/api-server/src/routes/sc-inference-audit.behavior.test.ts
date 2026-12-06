import express from "express";
import { createServer, type Server } from "node:http";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
const s = vi.hoisted(() => ({ query: vi.fn(), log: vi.fn(), verify: vi.fn(), authorize: vi.fn(), provider: vi.fn() }));
vi.mock("@workspace/db", () => ({ pool: { query: s.query } }));
vi.mock("../lib/inferenceAudit.js", () => ({
  ensureInferenceAuditTable: vi.fn().mockResolvedValue(undefined), logInference: s.log, verifyInferenceRecord: s.verify,
}));
vi.mock("../lib/spiderclawInferencePolicy.js", () => ({ authorizeSpiderclawInference: s.authorize }));
vi.mock("../lib/spiderclawIdentity.js", () => ({
  spiderclawInferenceActor: (req: express.Request) => req.header("x-test-actor") ?? "legacy:synthetic",
}));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: express.Request, res: express.Response, next: express.NextFunction) =>
    req.header("authorization") === "Bearer synthetic-test" ? next() : res.status(401).json({ error: "fixture authentication required" }),
}));
vi.mock("../lib/localAiConfig.js", () => ({
  resolveOpenAICompatEndpoint: () => ({ isLocal: true, model: "synthetic-model", baseUrl: "http://model.invalid/v1", apiKey: "synthetic-not-a-secret" }),
}));
import router from "./sc-inference-audit.js";
const realFetch = globalThis.fetch;
let server: Server, base: string;
beforeAll(async () => {
  const app = express(); app.use(express.json()); app.use(router);
  server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw Error("fixture address missing");
  base = `http://127.0.0.1:${address.port}/agent/inference-audit`;
});
afterAll(async () => { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); });
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("SPIDERCLAW_LOCAL_COMMANDS", "1");
  s.query.mockReset().mockResolvedValue({ rows: [] });
  s.log.mockReset().mockResolvedValue({ status: "RECORDED", id: 14, governance: "LINKED", receiverAdmission: "NOT_VERIFIED" });
  s.verify.mockReset().mockResolvedValue({ id: 14, bindingValid: true, governance: "UNVERIFIED", receiverAdmission: "NOT_VERIFIED" });
  s.authorize.mockReset().mockResolvedValue("synthetic:authorization");
  s.provider.mockReset().mockResolvedValue(new Response(JSON.stringify({ model: "synthetic-model", choices: [{ message: { content: "synthetic response" } }], usage: { total_tokens: 8 } })));
  vi.stubGlobal("fetch", s.provider);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
function call(path = "", body?: object, headers: Record<string, string> = {}) {
  return realFetch(base + path, { method: body ? "POST" : "GET",
    headers: { authorization: "Bearer synthetic-test", "content-type": "application/json", Connection: "close", ...headers },
    ...(body ? { body: JSON.stringify(body) } : {}) });
}

describe("inference audit operational HTTP contract", () => {
  it("allows authenticated cloud readback while keeping model execution local-activated", async () => {
    expect((await call("", undefined, { authorization: "" })).status).toBe(401);
    vi.stubEnv("SPIDERCLAW_LOCAL_COMMANDS", "0");
    expect((await call()).status).toBe(200);
    expect((await call("", { operation: "run-check" })).status).toBe(503);
    expect(s.provider).not.toHaveBeenCalled();
  });
  it("uses the same principal/filter scope for events and aggregate counts", async () => {
    s.query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [{ total_records: "0", total_inferences: "0", avg_duration_ms: "0" }] });
    const result = await (await call("?model=fixture&route=rag&limit=10")).json();
    expect(result.total).toBe(0);
    for (const [, params] of s.query.mock.calls) expect(params.slice(0, 3)).toEqual(["legacy:synthetic", "fixture", "%rag%"]);
    expect(s.provider).not.toHaveBeenCalled();
  });
  it("does not present storage failure as empty history", async () => {
    s.query.mockRejectedValueOnce(Error("offline"));
    expect((await call()).status).toBe(503);
  });
  it.each(["?limit=-1", "?offset=NaN", "?verifyId=not-an-id"])("rejects malformed pagination or lookup %s", async path => {
    expect((await call(path)).status).toBe(400);
    expect(s.provider).not.toHaveBeenCalled();
  });
  it("does not reveal or verify another principal's record", async () => {
    expect((await call("?verifyId=14", undefined, { "x-test-actor": "platform:other" })).status).toBe(404);
    expect(s.query).toHaveBeenCalledWith(expect.stringContaining("user_label=$2"), ["14", "platform:other"]);
    expect(s.verify).not.toHaveBeenCalled();
  });
  it("performs read-only verification without model calls or new governance writes", async () => {
    const row = { id: 14, user_label: "legacy:synthetic" };
    s.query.mockResolvedValueOnce({ rows: [row] });
    expect(await (await call("?verifyId=14")).json()).toMatchObject({ bindingValid: true, receiverAdmission: "NOT_VERIFIED" });
    expect(s.verify).toHaveBeenCalledWith(row);
    expect(s.authorize).not.toHaveBeenCalled(); expect(s.log).not.toHaveBeenCalled(); expect(s.provider).not.toHaveBeenCalled();
  });
  it("retains authorization before one real provider call and hashes the same request bytes", async () => {
    const response = await call("", { operation: "run-check", userLabel: "spoofed" });
    expect(response.status).toBe(200);
    expect(s.provider).toHaveBeenCalledTimes(1);
    expect(s.authorize.mock.invocationCallOrder[0]).toBeLessThan(s.provider.mock.invocationCallOrder[0]);
    const requestBody = s.provider.mock.calls[0][1].body;
    expect(s.authorize).toHaveBeenCalledWith(expect.objectContaining({ actor: "legacy:synthetic", requestBody }));
    expect(s.log).toHaveBeenCalledWith(expect.objectContaining({
      userLabel: "legacy:synthetic", prompt: requestBody, sourceKind: "model", authorizationRequestId: "synthetic:authorization",
    }));
  });
  it("does not contact the model when preflight retention fails", async () => {
    s.authorize.mockRejectedValueOnce(Error("offline"));
    expect((await call("", { operation: "run-check" })).status).toBe(503);
    expect(s.provider).not.toHaveBeenCalled();
  });
  it("retains failed attempts instead of reporting a successful inference", async () => {
    s.provider.mockRejectedValueOnce(Error("model unavailable"));
    expect((await call("", { operation: "run-check" })).status).toBe(503);
    expect(s.log).toHaveBeenCalledWith(expect.objectContaining({ outcome: "failed", sourceKind: "model" }));
  });
  it("does not report success when an answer cannot be retained", async () => {
    s.log.mockResolvedValueOnce({ status: "UNAVAILABLE" });
    const response = await call("", { operation: "run-check" });
    expect(response.status).toBe(503);
    expect((await response.json()).ok).toBe(false);
  });
  it("labels submitted reports as external, never as observed model calls or client-claimed owners", async () => {
    expect((await call("", { userLabel: "spoofed", model: "fixture", route: "fixture", prompt: "input", response: "output" })).status).toBe(200);
    expect(s.log).toHaveBeenCalledWith(expect.objectContaining({ sourceKind: "external-reported", userLabel: "legacy:synthetic" }));
    expect(s.provider).not.toHaveBeenCalled();
  });
});
