import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { Request } from "express";
import { inferenceRequests } from "../lib/inferenceRequestContext.js";
import { governedAiFetch, inferenceFingerprint } from "./governedAiTransport.js";

const state = vi.hoisted(() => ({ append: vi.fn(), log: vi.fn(), select: vi.fn(), fetch: vi.fn(), localAllowed: vi.fn() }));
vi.mock("@workspace/db", () => ({ db: { select: state.select }, projectsTable: { id: "id" } }));
vi.mock("../lib/governance-action.js", () => ({ appendGovernanceAction: state.append }));
vi.mock("../lib/inferenceAudit.js", () => ({ logInference: state.log }));
vi.mock("../lib/spiderclawIdentity.js", () => ({
  spiderclawInferenceActor: (req: Request) => req.headers.authorization?.slice(7) ?? null,
}));
vi.mock("../middleware/security.js", () => ({
  getUserEmail: (req: Request) => req.headers["synthetic-email"], isAdmin: () => false,
  localOperatorTokenRequestAllowed: state.localAllowed,
}));
const messages = [{ role: "user", content: "Synthetic approved sources only." }];
const body = JSON.stringify({ model: "gpt-6.1-sol", max_completion_tokens: 12, messages, response_format: { type: "json_object" } });
function req(actor = "clerk:alpha", projectId: number | null = null): Request {
  return { headers: { authorization: `Bearer ${actor}`, "synthetic-email": `${actor}@example.test` },
    params: {}, body: { projectId, approvedNonCui: true, approvedSourcesHash: inferenceFingerprint(JSON.stringify(messages)) },
    method: "POST", path: "/synthetic", baseUrl: "/api" } as unknown as Request;
}
function invoke(request = req(), extra: Partial<Parameters<typeof governedAiFetch>[0]> = {}) {
  return governedAiFetch({ req: request, url: "https://provider.example.test", headers: {},
    body, timeoutMs: 1000, provider: "openai", validate: text => { JSON.parse(text); }, ...extra });
}
const success = () => new Response(JSON.stringify({
  id: "completion-synthetic", model: "resolved-synthetic", created: 1700000000,
  choices: [{ message: { content: '{"ok":true}' }, finish_reason: "stop" }],
  usage: { prompt_tokens: 8, completion_tokens: 4, total_tokens: 12,
    completion_tokens_details: { reasoning_tokens: 2 }, prompt_tokens_details: { cached_tokens: 3 } },
}), { status: 200, headers: { "x-request-id": "request-synthetic" } });
beforeEach(() => {
  vi.clearAllMocks();
  state.append.mockResolvedValue({ rowId: 1 });
  state.log.mockResolvedValue({ status: "RECORDED", governance: "LINKED" });
  state.localAllowed.mockReturnValue(true);
  state.select.mockImplementation(() => ({ from: () => ({ where: () => ({
    limit: async () => [{ id: 7, ownerEmail: "clerk:alpha@example.test" }],
  }) }) }));
  vi.stubGlobal("fetch", state.fetch.mockReset().mockImplementation(async () => success()));
});
afterEach(() => vi.unstubAllGlobals());
describe("governed shared fetch adapters", () => {
  it("rejects detached calls and local-operator network violations before provider I/O", async () => {
    await expect(invoke(undefined, { req: undefined })).rejects.toMatchObject({ status: 401 });
    state.localAllowed.mockReturnValue(false);
    await expect(invoke()).rejects.toMatchObject({ status: 403 });
    expect(state.fetch).not.toHaveBeenCalled();
  });
  it("binds exact operation, approved sources, actual parameters, usage, identifiers and fingerprints", async () => {
    await invoke(req(), { operation: "synthetic/document/section", sourceRefs: ["synthetic-document"] });
    expect(state.log).toHaveBeenCalledTimes(1);
    expect(state.log.mock.calls[0][0]).toMatchObject({
      userLabel: "clerk:alpha", route: "synthetic/document/section", prompt: body, outcome: "succeeded",
      response: '{"ok":true}', tokenCount: 12,
      execution: { providerInvoked: true, requestedModel: "gpt-6.1-sol", resolvedModel: "resolved-synthetic",
        providerResponseId: "completion-synthetic", providerRequestId: "request-synthetic",
        inputTokens: 8, outputTokens: 4, reasoningTokens: 2, cachedTokens: 3,
        approvedNonCui: true, sourceRefs: ["synthetic-document"], inputHash: inferenceFingerprint(body),
        outputHash: inferenceFingerprint('{"ok":true}'), projectId: null },
    });
    const trace = state.log.mock.calls[0][0].execution;
    expect(JSON.parse(trace.parametersJson)).toEqual({
      request: { model: "gpt-6.1-sol", max_completion_tokens: 12, response_format: { type: "json_object" } },
      transport: { timeoutMs: 1000, maxRetries: 0, redirect: "error" },
    });
    expect(Date.parse(trace.completedAt)).toBeGreaterThanOrEqual(Date.parse(trace.startedAt));
    expect(trace.durationMs).toBeGreaterThanOrEqual(0);
    expect(trace.providerPayloadHash).toMatch(/^[a-f0-9]{64}$/);
  });
  it("refuses cloud sources without exact approval and never calls the provider", async () => {
    const request = req();
    request.body.approvedSourcesHash = "stale-hash";
    await expect(invoke(request)).rejects.toMatchObject({ status: 409, approval: { messages } });
    expect(state.fetch).not.toHaveBeenCalled();
    expect(state.append).not.toHaveBeenCalled();
  });
  it("cannot use another account's project, even with a matching source approval", async () => {
    await expect(invoke(req("clerk:beta", 7))).rejects.toMatchObject({ status: 404 });
    expect(state.fetch).not.toHaveBeenCalled();
    expect(state.log).not.toHaveBeenCalled();
  });
  it("retains authenticated project identity without adopting a submitted actor", async () => {
    const request = req("clerk:alpha", 7);
    request.body.actor = "clerk:beta";
    await invoke(request);
    expect(state.log.mock.calls[0][0]).toMatchObject({ userLabel: "clerk:alpha", execution: { projectId: 7 } });
  });
  it("permits local inference without approving sources for cloud", async () => {
    const request = req();
    request.body = {};
    await invoke(request, { provider: "local" });
    expect(state.log.mock.calls[0][0].execution.approvedNonCui).toBe(false);
  });
  it.each(["http", "transport", "invalid-json", "empty", "length"])("records provider failure: %s", async mode => {
    if (mode === "transport") state.fetch.mockRejectedValueOnce(Error("synthetic transport failure"));
    else if (mode === "http") state.fetch.mockResolvedValueOnce(new Response("synthetic rate limit", { status: 429 }));
    else state.fetch.mockResolvedValueOnce(new Response(mode === "invalid-json" ? "not-json" : JSON.stringify({
      choices: [{ message: { content: mode === "empty" ? "" : '{"ok":true}' }, finish_reason: mode === "length" ? "length" : "stop" }],
    }), { status: 200 }));
    await invoke().catch(() => undefined);
    expect(state.log).toHaveBeenCalledTimes(1);
    expect(state.log.mock.calls[0][0]).toMatchObject({ outcome: "failed", execution: { providerInvoked: true } });
  });
  it("does not invent unreported model, usage or provider identifiers", async () => {
    state.fetch.mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] })));
    await invoke();
    expect(state.log.mock.calls[0][0].execution).toMatchObject({
      resolvedModel: null, inputTokens: null, outputTokens: null, totalTokens: null,
      providerRequestId: null, providerResponseId: null, finishReason: null,
    });
  });
  it("records an authorization outage without calling a provider", async () => {
    state.append.mockRejectedValueOnce(Error("synthetic storage outage"));
    await expect(invoke()).rejects.toThrow("authorization could not be retained");
    expect(state.fetch).not.toHaveBeenCalled();
    expect(state.log.mock.calls[0][0]).toMatchObject({ outcome: "failed",
      execution: { providerInvoked: false, errorCategory: "authorization-unavailable" } });
  });
  it("enforces the timeout while consuming a stalled provider body", async () => {
    state.fetch.mockImplementationOnce(async (_url: string, init: RequestInit) => new Response(new ReadableStream({
      start(controller) {
        init.signal!.addEventListener("abort", () => controller.error(new Error("synthetic aborted body")));
      },
    }), { status: 200 }));
    await expect(invoke(req(), { timeoutMs: 20 })).rejects.toThrow("timed out");
    expect(state.log.mock.calls[0][0]).toMatchObject({ outcome: "failed",
      execution: { providerInvoked: true, httpStatus: 200, errorCategory: "provider-timeout" } });
  });
  it.each(["unavailable", "throw"])("withholds output when completion recording is %s", async mode => {
    if (mode === "throw") state.log.mockRejectedValueOnce(Error("synthetic recording failure"));
    else state.log.mockResolvedValueOnce({ status: "UNAVAILABLE" });
    await expect(invoke()).rejects.toMatchObject({ status: 503, noFallback: true });
  });
  it("keeps concurrent request identities isolated across awaits", async () => {
    await Promise.all(["clerk:alpha", "clerk:beta"].map(actor => inferenceRequests.run(req(actor),
      async () => { await Promise.resolve(); return invoke(undefined, { req: undefined }); })));
    expect(state.log.mock.calls.map(([args]) => args.userLabel).sort()).toEqual(["clerk:alpha", "clerk:beta"]);
  });
});
