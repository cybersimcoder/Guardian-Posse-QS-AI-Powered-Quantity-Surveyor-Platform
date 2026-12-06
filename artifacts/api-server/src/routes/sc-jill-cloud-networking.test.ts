import express from "express";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
const s = vi.hoisted(() => ({ provider: vi.fn(), authorize: vi.fn(), log: vi.fn() }));
vi.mock("@workspace/integrations-openai-ai-server", () => ({
  openai: { chat: { completions: { create: (...args: unknown[]) => ({
    withResponse: async () => ({ data: await s.provider(...args), response: { status: 200 }, request_id: "request-synthetic" }),
  }) } } },
}));
vi.mock("../lib/inferenceAudit.js", () => ({ logInference: s.log }));
vi.mock("../lib/spiderclawInferencePolicy.js", () => ({
  authorizeSpiderclawInference: s.authorize,
  InferencePolicyError: class extends Error { constructor(message: string, public status: number) { super(message); } },
}));
vi.mock("../lib/spiderclawIdentity.js", () => ({
  spiderclawInferenceActor: (req: express.Request) => req.header("x-test-actor") === "missing" ? null : req.header("x-test-actor"),
}));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: express.Request, res: express.Response, next: express.NextFunction) =>
    req.header("authorization") === "Bearer synthetic" ? next() : res.status(401).json({ error: "Authentication required" }),
}));
import router from "./sc-jill-cloud-networking.js";
import { InferencePolicyError } from "../lib/spiderclawInferencePolicy.js";
let server: Server, base: string, actor = 0;
const body = { topic: "layer3", question: "Explain return routing using synthetic examples.", approvedNonCui: true };
beforeAll(async () => {
  const app = express(); app.use(express.json()); app.use(router);
  server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as import("node:net").AddressInfo).port}/jill/networking/cloud-guidance`;
});
afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); });
beforeEach(() => {
  s.authorize.mockReset().mockResolvedValue("synthetic:authorization");
  s.log.mockReset().mockResolvedValue({ status: "RECORDED", id: 42, eventId: "synthetic-event",
    receiptHash: "a".repeat(64), governance: "LINKED", receiverAdmission: "NOT_VERIFIED" });
  s.provider.mockReset().mockResolvedValue({ model: "gpt-5-mini", choices: [{
    message: { content: "Compare intended forward and return routes on the authorized Hub." }, finish_reason: "stop",
  }], usage: { total_tokens: 100 } });
});
function call(data: unknown = body, headers: Record<string, string> = {}) {
  return fetch(base, { method: "POST", headers: { authorization: "Bearer synthetic",
    "x-test-actor": `platform:synthetic-cloud-${++actor}`, "content-type": "application/json", Connection: "close", ...headers },
    body: JSON.stringify(data) });
}
describe("Jill cloud networking model", () => {
  it("requires both authentication and a verified namespaced principal", async () => {
    expect((await call(body, { authorization: "" })).status).toBe(401);
    expect((await call(body, { "x-test-actor": "missing" })).status).toBe(401);
    expect(s.provider).not.toHaveBeenCalled();
  });
  it.each([{ ...body, approvedNonCui: false }, { topic: "layer3", question: "Synthetic question" },
    { ...body, question: "  " }, { ...body, question: "x".repeat(2001) }, { ...body, topic: "invalid" },
    { ...body, mode: "local-model" }, { ...body, model: "unapproved" }])("rejects invalid input before any provider call %#", async data => {
    expect((await call(data)).status).toBe(400);
    expect(s.authorize).not.toHaveBeenCalled(); expect(s.provider).not.toHaveBeenCalled();
  });
  it("uses the approved SDK model only after durable authorization and retains hash-audit inputs", async () => {
    const response = await call();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ source: "cloud-model", model: "gpt-5-mini",
      deviceObserved: false, changesExecuted: false, rawContentRetained: false, evidence: { id: 42, status: "RECORDED" } });
    const authorized = JSON.parse(s.authorize.mock.calls[0][0].requestBody);
    expect(authorized).toMatchObject({ model: "gpt-5-mini", max_completion_tokens: 8192, store: false });
    expect(authorized).not.toHaveProperty("tools");
    expect(s.provider).toHaveBeenCalledWith(authorized, { timeout: 45_000, maxRetries: 0 });
    expect(s.authorize.mock.invocationCallOrder[0]).toBeLessThan(s.provider.mock.invocationCallOrder[0]);
    expect(s.log).toHaveBeenCalledWith(expect.objectContaining({ route: "sc-jill/networking/cloud/layer3",
      sourceKind: "model", outcome: "succeeded", authorizationRequestId: "synthetic:authorization" }));
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
  it("does not contact the model when authorization storage fails", async () => {
    s.authorize.mockRejectedValueOnce(new InferencePolicyError("Governance storage unavailable", 503));
    expect((await call()).status).toBe(503);
    expect(s.provider).not.toHaveBeenCalled();
    expect(s.log).toHaveBeenCalledWith(expect.objectContaining({ sourceKind: "unclassified", outcome: "failed" }));
  });
  it("records provider failures without leaking provider errors or substituting a reference answer", async () => {
    s.provider.mockRejectedValueOnce(Error("PRIVATE_PROVIDER_ERROR"));
    const response = await call(); expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("PRIVATE_PROVIDER_ERROR");
    expect(s.log).toHaveBeenCalledWith(expect.objectContaining({ sourceKind: "model", outcome: "failed" }));
  });
  it.each(["length", "content_filter"])("rejects incomplete replies with finish reason %s", async finish_reason => {
    s.provider.mockResolvedValueOnce({ choices: [{ message: { content: "Partial answer" }, finish_reason }] });
    const response = await call(); expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("Partial answer");
  });
  it("does not present a completed exchange when audit retention fails", async () => {
    s.log.mockResolvedValueOnce({ status: "UNAVAILABLE", governance: "UNAVAILABLE", receiverAdmission: "NOT_VERIFIED" });
    const response = await call(); expect(response.status).toBe(503);
    expect(await response.json()).not.toHaveProperty("answer");
  });
  it("still returns a safe failure when failed-attempt logging also rejects", async () => {
    s.provider.mockRejectedValueOnce(Error("PRIVATE_PROVIDER_ERROR"));
    s.log.mockRejectedValueOnce(Error("PRIVATE_AUDIT_ERROR"));
    const response = await call(); expect(response.status).toBe(503);
    const result = await response.text();
    expect(result).not.toContain("PRIVATE_PROVIDER_ERROR");
    expect(result).not.toContain("PRIVATE_AUDIT_ERROR");
  });
  it("bounds repeated paid requests by principal", async () => {
    const headers = { "x-test-actor": "platform:synthetic-cloud-rate-test" };
    expect((await call(body, headers)).status).toBe(200);
    const limited = await call(body, headers);
    expect(limited.status).toBe(429); expect(limited.headers.get("retry-after")).toBe("10");
    expect(s.provider).toHaveBeenCalledTimes(1);
  });
});
