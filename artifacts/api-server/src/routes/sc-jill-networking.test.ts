import express from "express";
import { createServer, type Server } from "node:http";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ log: vi.fn(), authorize: vi.fn(), provider: vi.fn(), endpoint: vi.fn() }));
vi.mock("../lib/inferenceAudit.js", () => ({ logInference: s.log }));
vi.mock("../lib/spiderclawInferencePolicy.js", () => ({
  authorizeSpiderclawInference: s.authorize,
  InferencePolicyError: class extends Error { constructor(message: string, public status: number) { super(message); } },
}));
vi.mock("../lib/spiderclawIdentity.js", () => ({
  spiderclawInferenceActor: (req: express.Request) => req.header("x-test-actor") === "missing"
    ? null : req.header("x-test-actor") ?? "platform:synthetic-a",
}));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: express.Request, res: express.Response, next: express.NextFunction) =>
    req.header("authorization") === "Bearer synthetic-test" ? next() : res.status(401).json({ error: "Authentication required" }),
}));
vi.mock("../lib/localAiConfig.js", () => ({ resolveOpenAICompatEndpoint: s.endpoint }));
import router from "./sc-jill-networking.js";
import { InferencePolicyError } from "../lib/spiderclawInferencePolicy.js";
const realFetch = globalThis.fetch;
let server: Server, base: string;
const question = { topic: "layer3", mode: "local-model", question: "Explain return routing using a synthetic example.", approvedNonCui: true };
beforeAll(async () => {
  const app = express(); app.use(express.json()); app.use(router);
  server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Fixture address unavailable");
  base = `http://127.0.0.1:${address.port}/jill/networking`;
});
afterAll(async () => { await new Promise<void>((resolve) => server.close(() => resolve())); });
beforeEach(() => {
  vi.stubEnv("SPIDERCLAW_LOCAL_COMMANDS", "1");
  s.log.mockReset().mockResolvedValue({ status: "RECORDED", id: 42, eventId: "synthetic-event",
    receiptHash: "a".repeat(64), governance: "LINKED", receiverAdmission: "NOT_VERIFIED" });
  s.authorize.mockReset().mockResolvedValue("synthetic:authorization");
  s.endpoint.mockReset().mockReturnValue({ baseUrl: "http://127.0.0.1:11434/v1", isLocal: true, model: "synthetic-model", apiKey: "synthetic-not-secret" });
  s.provider.mockReset().mockImplementation(async () => new Response(JSON.stringify({
    choices: [{ message: { content: "Compare the intended forward and return routes. No device was inspected." } }], usage: { total_tokens: 40 },
  })));
  vi.stubGlobal("fetch", s.provider);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
function call(path: string, body?: object, headers: Record<string, string> = {}) {
  return realFetch(base + path, { method: body ? "POST" : "GET",
    headers: { authorization: "Bearer synthetic-test", "content-type": "application/json", Connection: "close", ...headers },
    ...(body ? { body: JSON.stringify(body) } : {}) });
}
describe("Jill's authenticated advisory channel", () => {
  it("requires authenticated, namespaced principal even for reference content", async () => {
    expect((await call("/catalog", undefined, { authorization: "" })).status).toBe(401);
    expect((await call("/catalog", undefined, { "x-test-actor": "missing" })).status).toBe(401);
    expect(s.log).not.toHaveBeenCalled();
  });
  it("protects reporting configuration with the same verified principal requirement", async () => {
    expect((await call("/reporting-status", undefined, { authorization: "" })).status).toBe(401);
    expect((await call("/reporting-status", undefined, { "x-test-actor": "missing" })).status).toBe(401);
    expect(s.provider).not.toHaveBeenCalled(); expect(s.log).not.toHaveBeenCalled();
  });
  it("exposes approved receivers and missing audit configuration without claiming admission or changing devices", async () => {
    vi.stubEnv("SPIDERCLAW_LOCAL_COMMANDS", "0");
    vi.stubEnv("AUDIT_KEY_AUTHORITY", "local"); vi.stubEnv("AUDIT_SIGNING_KEY", "");
    const response = await call("/reporting-status");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      source: "current-api-configuration", jacobProductionOrigin: "https://gpjacob.com",
      approvedOrigins: ["https://guardianposse.com", "https://gpjacob.com", "https://kojie.works", "https://kojieai.com"],
      audit: { authority: "local", configured: false, qualification: "NOT_VERIFIED", historicalUnsignedRewritten: false },
      receiverAdmission: "NOT_VERIFIED",
    });
    expect(s.provider).not.toHaveBeenCalled(); expect(s.log).not.toHaveBeenCalled();
  });
  it("does not expose a configured key or confuse key existence with signing qualification", async () => {
    vi.stubEnv("AUDIT_KEY_AUTHORITY", "local");
    vi.stubEnv("AUDIT_SIGNING_KEY", "synthetic-only-key-material-for-fixture");
    const response = await call("/reporting-status"), data = await response.json();
    expect(data.audit).toMatchObject({ configured: true, qualification: "NOT_VERIFIED", historicalUnsignedRewritten: false });
    expect(JSON.stringify(data)).not.toContain("synthetic-only-key");
    expect(s.provider).not.toHaveBeenCalled(); expect(s.log).not.toHaveBeenCalled();
  });
  it("permits only a static catalog in cloud, never model or host operations", async () => {
    vi.stubEnv("SPIDERCLAW_LOCAL_COMMANDS", "0");
    const response = await call("/catalog");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ deviceObserved: false, plans: expect.arrayContaining([
      expect.objectContaining({ id: "layer2" }), expect.objectContaining({ id: "layer3" }),
      expect.objectContaining({ id: "firewall" }), expect.objectContaining({ id: "evidence" }),
    ]) });
    expect((await call("/guidance", question)).status).toBe(503);
    expect(s.provider).not.toHaveBeenCalled(); expect(s.log).not.toHaveBeenCalled();
  });
  it.each(["layer2", "layer3", "firewall", "evidence", "platform"])("retains real reference request %s without claiming an inference or inspection", async (topic) => {
    const response = await call("/guidance", { topic, mode: "reference" });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ topic, source: "reference-guide", model: null,
      deviceObserved: false, changesExecuted: false, rawContentRetained: false,
      evidence: { status: "RECORDED", governance: "LINKED", receiverAdmission: "NOT_VERIFIED" } });
    expect(s.log).toHaveBeenCalledWith(expect.objectContaining({
      userLabel: "platform:synthetic-a", route: `sc-jill/networking/${topic}`, sourceKind: "deterministic", outcome: "succeeded",
    }));
    expect(s.provider).not.toHaveBeenCalled(); expect(s.authorize).not.toHaveBeenCalled();
  });
  it.each([
    { topic: "unknown", mode: "reference" }, { topic: "layer2", mode: "reference", actor: "someone-else" },
    { topic: "layer2", mode: "reference", question: "uninterpreted text" },
    { ...question, approvedNonCui: false }, { ...question, question: " " }, { ...question, question: "x".repeat(2001) },
    { topic: "layer2", mode: "local-model", question: "missing consent" },
  ])("rejects malformed, extraneous or unapproved inputs before I/O", async (body) => {
    expect((await call("/guidance", body)).status).toBe(400);
    expect(s.log).not.toHaveBeenCalled(); expect(s.authorize).not.toHaveBeenCalled(); expect(s.provider).not.toHaveBeenCalled();
  });
  it("binds retained events to verified actors, not persona or client labels", async () => {
    await call("/guidance", { topic: "firewall", mode: "reference" }, { "x-test-actor": "platform:synthetic-b", "x-agent": "jill" });
    expect(s.log).toHaveBeenCalledWith(expect.objectContaining({ userLabel: "platform:synthetic-b" }));
  });
  it("authorizes exact model bytes before loopback I/O and retains the actual response", async () => {
    const response = await call("/guidance", question);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ source: "local-model", model: "synthetic-model", deviceObserved: false });
    expect(s.endpoint).toHaveBeenCalledWith({ forceLocal: true });
    expect(s.authorize.mock.invocationCallOrder[0]).toBeLessThan(s.provider.mock.invocationCallOrder[0]);
    const options = s.provider.mock.calls[0][1];
    expect(s.provider.mock.calls[0][0]).toBe("http://127.0.0.1:11434/v1/chat/completions");
    expect(options.redirect).toBe("error");
    expect(s.authorize).toHaveBeenCalledWith(expect.objectContaining({ actor: "platform:synthetic-a", route: "sc-jill/network-guide", requestBody: options.body, provider: "local" }));
    expect(JSON.parse(options.body)).toMatchObject({ max_tokens: 600 });
    expect(s.log).toHaveBeenCalledWith(expect.objectContaining({ sourceKind: "model", outcome: "succeeded", authorizationRequestId: "synthetic:authorization" }));
  });
  it.each(["https://hosted.invalid/v1", "http://192.0.2.1/v1", "http://127.0.0.1:11434/v1?redirect=1"])("does not send approved text to non-loopback or ambiguous endpoint %s", async (baseUrl) => {
    s.endpoint.mockReturnValue({ baseUrl, isLocal: true, model: "synthetic-model", apiKey: "synthetic" });
    expect((await call("/guidance", question)).status).toBe(403);
    expect(s.provider).not.toHaveBeenCalled(); expect(s.authorize).not.toHaveBeenCalled();
    expect(s.log).toHaveBeenCalledWith(expect.objectContaining({ outcome: "failed", sourceKind: "unclassified" }));
  });
  it("fails closed before provider I/O when authorization cannot be retained", async () => {
    s.authorize.mockRejectedValueOnce(new InferencePolicyError("Governance storage unavailable", 503));
    expect((await call("/guidance", question)).status).toBe(503);
    expect(s.provider).not.toHaveBeenCalled();
    expect(s.log).toHaveBeenCalledWith(expect.objectContaining({ outcome: "failed", sourceKind: "unclassified" }));
  });
  it("records provider failure honestly without substituting a checklist as a model reply", async () => {
    s.provider.mockResolvedValueOnce(new Response("unavailable", { status: 503 }));
    const response = await call("/guidance", question);
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.answer).toBeUndefined(); expect(body.error).toContain("No reference reply was substituted");
    expect(s.log).toHaveBeenCalledWith(expect.objectContaining({ outcome: "failed", sourceKind: "model" }));
  });
  it("does not claim a completed exchange when audit retention fails", async () => {
    s.log.mockResolvedValueOnce({ status: "UNAVAILABLE", governance: "NOT_ATTEMPTED", receiverAdmission: "NOT_VERIFIED" });
    const response = await call("/guidance", { topic: "evidence", mode: "reference" });
    expect(response.status).toBe(503);
    expect((await response.json()).answer).toBeUndefined();
    expect(s.log).toHaveBeenCalledTimes(1);
  });
});
