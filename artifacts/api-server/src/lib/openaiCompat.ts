/**
 * OpenAI chat-completions parameter compatibility shim.
 *
 * The gpt-5 / gpt-6 families (and the o-series reasoning models) changed two
 * chat-completions request parameters relative to gpt-4o:
 *   • `max_tokens`  is rejected — you must send `max_completion_tokens`.
 *   • `temperature` only accepts the default value (1); any other value
 *     is rejected with an "unsupported value" 400.
 *
 * `normalizeOpenAIChatBody` rewrites a request body in place so a single
 * model swap works across every call site. It is model-aware and a strict
 * no-op for older/other models (gpt-4o and prior) and for non-OpenAI
 * providers routed through the same helper (e.g. grok-2-vision), which keep
 * their original `max_tokens`/`temperature` semantics.
 * gpt-5.x and gpt-6.x models (including gpt-5.4-mini and gpt-6.2-sol) match
 * this rule and ARE rewritten — call sites must pass their body through this
 * helper.
 */

/** True for models that require the gpt-5/gpt-6-era chat-completions parameters. */
export function requiresCompletionTokens(model: string): boolean {
  return /^(gpt-5|gpt-6|o1|o3|o4)(?:$|[-.])/.test(model);
}

export function normalizeOpenAIChatBody<T extends Record<string, unknown>>(body: T): T {
  const model = typeof body.model === "string" ? body.model : "";
  if (!requiresCompletionTokens(model)) return body;

  const b = body as Record<string, unknown>;
  if ("max_tokens" in b) {
    if (!("max_completion_tokens" in b)) {
      b.max_completion_tokens = b.max_tokens;
    }
    delete b.max_tokens;
  }
  // Only the default temperature (1) is accepted; drop anything else.
  if ("temperature" in b && b.temperature !== 1) {
    delete b.temperature;
  }
  return body;
}
