import express from "express";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock("../services/governedHostedInference.js", () => ({
  runGovernedHostedInference: state.run,
  HostedInferenceError: class extends Error {},
}));
vi.mock("../lib/spiderclawIdentity.js", () => ({
  spiderclawInferenceActor: (req: express.Request) => req.header("x-test-actor") === "missing" ? null : req.header("x-test-actor"),
}));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: express.Request, res: express.Response, next: express.NextFunction) =>
    req.header("authorization") === "Bearer synthetic" ? next() : res.status(401).json({ error: "Authentication required" }),
}));
import router from "./sc-cloud-consultation.js";
let server: Server, base: string, sequence = 0;
const body = { workflow: "jacob", question: "Explain synthetic evidence review.", approvedNonCui: true };
const trace = {
  schema: "gp.inference.execution.v1", runId: "00000000-0000-4000-8000-000000000001", attempt: 1,
  workflow: "jacob", provider: "replit-openai", requestedModel: "gpt-5-mini", resolvedModel: "gpt-5-mini",
  providerResponseId: "chatcmpl-synthetic", providerRequestId: "req-synthetic",
  startedAt: "2026-12-06T12:00:00.000Z", completedAt: "2026-12-06T12:00:00.100Z", durationMs: 100,
  providerInvoked: true, finishReason: "stop", inputBytes: 10, outputBytes: 20,
  inputTokens: 10, outputTokens: 20, totalTokens: 30, reasoningTokens: 1, cachedTokens: 0,
  parametersJson: "{}", contextHash: null, approvedNonCui: true, errorCategory: null, httpStatus: 200,
};
beforeAll(async () => {
  const app = express(); app.use(express.json()); app.use(router);
  server = createServer(app); await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/cloud/consultation`;
});
afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));
beforeEach(() => { state.run.mockReset().mockRejectedValue(Error("Synthetic stop before provider")); });
const call = (data: unknown = body, extra: Record<string, string> = {}) => fetch(base, {
  method: "POST", headers: { authorization: "Bearer synthetic", "x-test-actor": `platform:cloud-route-${++sequence}`,
    "content-type": "application/json", Connection: "close", ...extra }, body: JSON.stringify(data),
});
describe("Jacob cloud consultation boundary", () => {
  it("requires a verified account before model processing", async () => {
    expect((await call(body, { authorization: "" })).status).toBe(401);
    expect((await call(body, { "x-test-actor": "missing" })).status).toBe(401);
    expect(state.run).not.toHaveBeenCalled();
  });
  it.each([{ ...body, approvedNonCui: false }, { workflow: "jacob", question: "Question" },
    { ...body, question: " " }, { ...body, question: "x".repeat(4001) },
    { ...body, context: "x".repeat(24001) }, { ...body, workflow: "device-command" },
    { ...body, model: "unapproved" }, { ...body, tools: [] }, { ...body, calculator: "NOT A SLUG" },
  ])("rejects invalid processing scope before inference %#", async data => {
    expect((await call(data)).status).toBe(400); expect(state.run).not.toHaveBeenCalled();
  });
  it.each(["jacob", "cmmc", "calculator-engineering", "calculator-nuclear"])("routes %s through the governed runner", async workflow => {
    state.run.mockImplementationOnce(async input => ({
      value: input.decode(workflow.startsWith("calculator-") ? '{"summary":"Synthetic review","findings":[]}' : "Synthetic answer"),
      model: "gpt-5-mini", trace: { ...trace, workflow },
      evidence: { status: "RECORDED", governance: "LINKED", id: 12, receiverAdmission: "NOT_VERIFIED" },
    }));
    const response = await call({ ...body, workflow, calculator: "synthetic-tool", context: '{"inputs":{"a":1}}' });
    expect(response.status).toBe(200); expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ model: "gpt-5-mini", evidence: { id: 12 }, trace: { workflow } });
    const input = state.run.mock.calls[0][0];
    expect(input).toMatchObject({ policyRoute: "sc-jacob/cloud-consult",
      executionRoute: `sc-jacob/cloud/${workflow}`, workflow, toolId: "synthetic-tool",
      request: { model: "gpt-5-mini", max_completion_tokens: 8192, store: false, stream: false } });
    expect(JSON.parse(input.request.messages[1].content)).toMatchObject({ approvedNonCui: true, approvedContext: '{"inputs":{"a":1}}' });
    if (workflow.startsWith("calculator-")) {
      expect(input.request.response_format).toEqual({ type: "json_object" });
      expect(input.decode('{"summary":"Review","findings":[]}')).toEqual({ summary: "Review", findings: [] });
      expect(() => input.decode('{"summary":"Review","findings":[],"command":"execute"}')).toThrow();
    } else expect(input.decode("A useful answer.")).toBe("A useful answer.");
  });
});
