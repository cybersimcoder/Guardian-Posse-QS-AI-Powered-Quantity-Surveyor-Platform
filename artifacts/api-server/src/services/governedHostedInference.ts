import { createHash, randomUUID } from "node:crypto";
import type { ChatCompletionCreateParamsNonStreaming } from "openai/resources/chat/completions";
import type { InferenceExecutionTrace } from "@workspace/api-zod";
import { authorizeSpiderclawInference, InferencePolicyError, type GovernedInferenceRoute } from "../lib/spiderclawInferencePolicy.js";
import { logInference, type InferenceAuditEvidence } from "../lib/inferenceAudit.js";

const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const count = (value: unknown): number | null =>
  Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : null;
const identifier = (value: unknown): string | null =>
  typeof value === "string" && /^[\w.:-]{1,250}$/.test(value) ? value : null;

export class HostedInferenceError extends Error {
  constructor(message: string, public status: number, public trace: InferenceExecutionTrace,
    public evidence: InferenceAuditEvidence) { super(message); }
}

/**
 * One explicit provider attempt, one completion record. No implicit SDK retries,
 * raw-content ledger retention, tool execution, or local-to-cloud fallback.
 * Authorization and completion are separate, durably linked observations.
 */
export async function runGovernedHostedInference<T>(input: {
  actor: string;
  policyRoute: GovernedInferenceRoute;
  executionRoute: string;
  workflow: string;
  request: ChatCompletionCreateParamsNonStreaming;
  context?: string;
  toolId?: string;
  decode: (text: string) => T;
}): Promise<{ value: T; text: string; model: string; trace: InferenceExecutionTrace; evidence: InferenceAuditEvidence }> {
  const started = Date.now();
  const prompt = JSON.stringify(input.request);
  let text = "", authorizationRequestId: string | undefined;
  let value: T | undefined;
  let failure: { message: string; category: string; status: number } | undefined;
  const { messages: _messages, ...generation } = input.request;
  const trace: InferenceExecutionTrace = {
    schema: "gp.inference.execution.v1", runId: randomUUID(), attempt: 1,
    workflow: input.workflow, provider: "replit-openai",
    requestedModel: input.request.model, resolvedModel: null,
    providerResponseId: null, providerRequestId: null, providerCreatedAt: null,
    startedAt: new Date(started).toISOString(), completedAt: new Date(started).toISOString(),
    durationMs: 0, providerInvoked: false, finishReason: null,
    inputBytes: Buffer.byteLength(prompt, "utf8"), outputBytes: 0,
    inputHash: hash(prompt), outputHash: hash(""), toolId: input.toolId ?? null,
    inputTokens: null, outputTokens: null, totalTokens: null, reasoningTokens: null, cachedTokens: null,
    parametersJson: JSON.stringify({ request: generation, transport: { timeoutMs: 45_000, maxRetries: 0 } }),
    contextHash: input.context ? hash(input.context) : null, approvedNonCui: true,
    errorCategory: null, httpStatus: null,
  };
  try {
    authorizationRequestId = await authorizeSpiderclawInference({
      actor: input.actor, route: input.policyRoute, executionRoute: input.executionRoute,
      requestBody: prompt, provider: "configured-hosted",
    });
    // Lazy import preserves credential-free offline Hub startup.
    const { openai } = await import("@workspace/integrations-openai-ai-server");
    trace.providerInvoked = true;
    const { data, response, request_id } = await openai.chat.completions.create(
      input.request, { timeout: 45_000, maxRetries: 0 },
    ).withResponse();
    trace.httpStatus = response.status;
    trace.resolvedModel = identifier(data.model);
    trace.providerResponseId = identifier(data.id);
    trace.providerRequestId = identifier(request_id);
    trace.providerCreatedAt = Number.isSafeInteger(data.created) && data.created > 0
      ? new Date(data.created * 1000).toISOString() : null;
    trace.finishReason = identifier(data.choices[0]?.finish_reason);
    trace.inputTokens = count(data.usage?.prompt_tokens);
    trace.outputTokens = count(data.usage?.completion_tokens);
    trace.totalTokens = count(data.usage?.total_tokens);
    trace.reasoningTokens = count(data.usage?.completion_tokens_details?.reasoning_tokens);
    trace.cachedTokens = count(data.usage?.prompt_tokens_details?.cached_tokens);
    text = data.choices[0]?.message.content ?? "";
    if (!text.trim() || trace.finishReason !== "stop" || !trace.resolvedModel) {
      failure = { message: "The model did not return a complete answer. Please retry.", category: "incomplete-output", status: 503 };
    } else {
      try { value = input.decode(text); }
      catch { failure = { message: "The model response did not match the requested report format. Please retry.", category: "invalid-output", status: 503 }; }
    }
  } catch (error) {
    const providerError = error as { status?: unknown; request_id?: unknown; name?: unknown };
    trace.providerRequestId ??= identifier(providerError?.request_id);
    if (typeof providerError?.status === "number" && Number.isInteger(providerError.status))
      trace.httpStatus = providerError.status;
    failure = error instanceof InferencePolicyError
      ? { message: error.message, category: "authorization-unavailable-or-denied", status: error.status }
      : { message: "The cloud model could not complete this request. Please retry.",
          category: providerError?.name === "APIConnectionTimeoutError" ? "provider-timeout" : "provider-unavailable", status: 503 };
  }
  trace.completedAt = new Date().toISOString();
  trace.durationMs = Math.max(0, Date.now() - started);
  trace.outputBytes = Buffer.byteLength(text, "utf8");
  trace.outputHash = hash(text);
  trace.errorCategory = failure?.category ?? null;
  let evidence: InferenceAuditEvidence;
  try {
    evidence = await logInference({
      userLabel: input.actor, model: trace.resolvedModel ?? trace.requestedModel, route: input.executionRoute,
      prompt, response: text, durationMs: trace.durationMs,
      ...(trace.totalTokens !== null ? { tokenCount: trace.totalTokens } : {}),
      authorizationRequestId, execution: trace,
      sourceKind: trace.providerInvoked ? "model" : "unclassified",
      outcome: failure ? failure.status < 500 ? "denied" : "failed" : "succeeded",
    });
  } catch {
    evidence = { status: "UNAVAILABLE", governance: "UNAVAILABLE", receiverAdmission: "NOT_VERIFIED" };
  }
  if (failure) throw new HostedInferenceError(failure.message, failure.status, trace, evidence);
  if (evidence.status !== "RECORDED" || evidence.governance !== "LINKED")
    throw new HostedInferenceError("The model answered, but its governance record could not be confirmed. Restore recording and retry.", 503, trace, evidence);
  return { value: value!, text, model: trace.resolvedModel!, trace, evidence };
}
