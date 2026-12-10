import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ provider: vi.fn(), authorize: vi.fn(), log: vi.fn() }));
vi.mock("@workspace/integrations-openai-ai-server", () => ({
  openai: { chat: { completions: { create: (...args: unknown[]) => ({
    withResponse: () => state.provider(...args),
  }) } } },
}));
vi.mock("../lib/inferenceAudit.js", () => ({ logInference: state.log }));
vi.mock("../lib/spiderclawInferencePolicy.js", () => ({
  authorizeSpiderclawInference: state.authorize,
  InferencePolicyError: class extends Error { constructor(message: string, public status: number) { super(message); } },
}));
import { HostedInferenceError, runGovernedHostedInference } from "./governedHostedInference.js";
import { InferencePolicyError } from "../lib/spiderclawInferencePolicy.js";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const request = { model: "gpt-5-mini", max_completion_tokens: 8192, store: false as const,
  stream: false as const, messages: [{ role: "user" as const, content: "Synthetic approved question." }] };
const input = { actor: "platform:synthetic-governed-cloud", policyRoute: "sc-jacob/cloud-consult" as const,
  executionRoute: "sc-jacob/cloud/cmmc", workflow: "cmmc", request,
  context: "Synthetic evidence only.", decode: (text: string) => text };
const completion = () => ({
  data: { id: "chatcmpl-synthetic", model: "gpt-5-mini-2025-08-07", created: 1700000000,
    choices: [{ message: { content: "Organize approved evidence by practice and review objective." }, finish_reason: "stop" }],
    usage: { prompt_tokens: 30, completion_tokens: 20, total_tokens: 50,
      prompt_tokens_details: { cached_tokens: 10 }, completion_tokens_details: { reasoning_tokens: 5 } } },
  response: { status: 200 }, request_id: "req-synthetic-1",
});
beforeEach(() => {
  state.provider.mockReset().mockResolvedValue(completion());
  state.authorize.mockReset().mockResolvedValue("synthetic:authorization");
  state.log.mockReset().mockResolvedValue({ status: "RECORDED", governance: "LINKED", id: 12, receiverAdmission: "NOT_VERIFIED" });
});
describe("governed hosted execution", () => {
  it("retains exact hashes, provider identifiers, settings, usage and one actual attempt", async () => {
    const result = await runGovernedHostedInference(input);
    expect(result.trace).toMatchObject({
      schema: "gp.inference.execution.v1", attempt: 1, providerInvoked: true,
      requestedModel: "gpt-5-mini", resolvedModel: "gpt-5-mini-2025-08-07",
      providerResponseId: "chatcmpl-synthetic", providerRequestId: "req-synthetic-1",
      inputHash: sha(JSON.stringify(request)), outputHash: sha(result.text),
      contextHash: sha(input.context), inputTokens: 30, outputTokens: 20, totalTokens: 50,
      cachedTokens: 10, reasoningTokens: 5, finishReason: "stop", httpStatus: 200, errorCategory: null,
    });
    expect(result.trace.inputBytes).toBe(Buffer.byteLength(JSON.stringify(request)));
    expect(result.trace.outputBytes).toBe(Buffer.byteLength(result.text));
    expect(JSON.parse(result.trace.parametersJson)).toEqual({
      request: { model: "gpt-5-mini", max_completion_tokens: 8192, store: false, stream: false },
      transport: { timeoutMs: 45000, maxRetries: 0 },
    });
    expect(result.trace.parametersJson).not.toContain("Synthetic approved question");
    expect(state.authorize).toHaveBeenCalledWith(expect.objectContaining({ executionRoute: input.executionRoute, requestBody: JSON.stringify(request) }));
    expect(state.authorize.mock.invocationCallOrder[0]).toBeLessThan(state.provider.mock.invocationCallOrder[0]);
    expect(state.log).toHaveBeenCalledTimes(1);
    expect(state.log).toHaveBeenCalledWith(expect.objectContaining({
      userLabel: input.actor, route: input.executionRoute, sourceKind: "model", outcome: "succeeded",
      authorizationRequestId: "synthetic:authorization", execution: result.trace,
    }));
  });
  it("retains absent usage as unknown instead of inventing zero-token usage", async () => {
    const reply = completion(); delete (reply.data as Partial<typeof reply.data>).usage;
    state.provider.mockResolvedValueOnce(reply);
    expect((await runGovernedHostedInference(input)).trace).toMatchObject({
      inputTokens: null, outputTokens: null, totalTokens: null, reasoningTokens: null, cachedTokens: null,
    });
  });
  it("never invokes the provider when durable authorization fails", async () => {
    state.authorize.mockRejectedValueOnce(new InferencePolicyError("Governance unavailable", 503));
    await expect(runGovernedHostedInference(input)).rejects.toMatchObject({ status: 503, trace: { providerInvoked: false } });
    expect(state.provider).not.toHaveBeenCalled();
    expect(state.log).toHaveBeenCalledOnce();
  });
  it("records provider failures without retaining raw error messages or silently retrying", async () => {
    state.provider.mockRejectedValueOnce(Object.assign(Error("SECRET_PROVIDER_PAYLOAD"), { status: 429, request_id: "req-failed" }));
    const error = await runGovernedHostedInference(input).catch(error => error);
    expect(error).toBeInstanceOf(HostedInferenceError);
    expect(error.message).not.toContain("SECRET");
    expect(error.trace).toMatchObject({ providerInvoked: true, httpStatus: 429, providerRequestId: "req-failed", errorCategory: "provider-unavailable" });
    expect(state.provider).toHaveBeenCalledTimes(1); expect(state.log).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(state.log.mock.calls)).not.toContain("SECRET_PROVIDER_PAYLOAD");
  });
  it.each(["length", "content_filter"])("retains incomplete output fingerprints without returning an answer: %s", async reason => {
    const reply = completion(); reply.data.choices[0].finish_reason = reason;
    state.provider.mockResolvedValueOnce(reply);
    await expect(runGovernedHostedInference(input)).rejects.toMatchObject({ trace: { finishReason: reason, errorCategory: "incomplete-output" } });
    expect(state.log).toHaveBeenCalledTimes(1);
  });
  it("records a malformed report as one failed model attempt", async () => {
    await expect(runGovernedHostedInference({ ...input, decode: () => { throw Error("invalid JSON"); } }))
      .rejects.toMatchObject({ trace: { errorCategory: "invalid-output" } });
    expect(state.provider).toHaveBeenCalledTimes(1); expect(state.log).toHaveBeenCalledTimes(1);
  });
  it.each([
    { status: "UNAVAILABLE", governance: "UNAVAILABLE" },
    { status: "RECORDED", governance: "UNAVAILABLE" },
  ])("withholds successful output when required evidence is unconfirmed %#", async evidence => {
    state.log.mockResolvedValueOnce(evidence);
    await expect(runGovernedHostedInference(input)).rejects.toMatchObject({ status: 503 });
    expect(state.log).toHaveBeenCalledTimes(1); expect(state.provider).toHaveBeenCalledTimes(1);
  });
  it("handles a recorder exception without a second inference or duplicate completion", async () => {
    state.log.mockRejectedValueOnce(Error("SECRET_DB_ERROR"));
    const error = await runGovernedHostedInference(input).catch(error => error);
    expect(error.message).not.toContain("SECRET"); expect(error.status).toBe(503);
    expect(state.log).toHaveBeenCalledTimes(1); expect(state.provider).toHaveBeenCalledTimes(1);
  });
});
