import type { InferenceExecutionTrace } from "@workspace/api-client-react";

/** Explicit projection keeps undeclared content out of the activity view. */
export function projectInferenceTrace(value: unknown): InferenceExecutionTrace | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const trace = value as Record<string, unknown>;
  if (trace.schema !== "gp.inference.execution.v1" || trace.provider !== "replit-openai" ||
    typeof trace.providerInvoked !== "boolean" || typeof trace.approvedNonCui !== "boolean") return;
  const strings = ["runId", "workflow", "requestedModel", "startedAt", "completedAt", "parametersJson"] as const;
  const nullableStrings = ["resolvedModel", "providerResponseId", "providerRequestId", "finishReason", "contextHash", "errorCategory"] as const;
  const numbers = ["attempt", "durationMs", "inputBytes", "outputBytes"] as const;
  const nullableNumbers = ["inputTokens", "outputTokens", "totalTokens", "reasoningTokens", "cachedTokens", "httpStatus"] as const;
  if (strings.some(key => typeof trace[key] !== "string" || String(trace[key]).length > (key === "parametersJson" ? 4096 : 250)) ||
    nullableStrings.some(key => trace[key] !== null && (typeof trace[key] !== "string" || String(trace[key]).length > 250)) ||
    numbers.some(key => !Number.isSafeInteger(trace[key]) || Number(trace[key]) < 0) || Number(trace.attempt) < 1 ||
    nullableNumbers.some(key => trace[key] !== null && (!Number.isSafeInteger(trace[key]) || Number(trace[key]) < 0)) ||
    !Number.isFinite(Date.parse(String(trace.startedAt))) || !Number.isFinite(Date.parse(String(trace.completedAt)))) return;
  const projected: Record<string, unknown> = { schema: trace.schema, provider: trace.provider,
    providerInvoked: trace.providerInvoked, approvedNonCui: trace.approvedNonCui };
  for (const key of [...strings, ...nullableStrings, ...numbers, ...nullableNumbers]) projected[key] = trace[key];
  for (const key of ["inputHash", "outputHash", "toolId", "providerCreatedAt"]) {
    const item = trace[key];
    if (item === null || typeof item === "string" && item.length <= 250) projected[key] = item;
  }
  return projected as unknown as InferenceExecutionTrace;
}
