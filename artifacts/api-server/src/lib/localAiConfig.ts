/**
 * Local-model config resolver — Offline Local-Model Export Edition.
 *
 * Every AI route in this codebase ultimately needs a base URL + API key for
 * an OpenAI-compatible chat-completions endpoint. In the hosted product that
 * is always Replit's AI Integrations proxy (`AI_INTEGRATIONS_OPENAI_*`). In
 * a self-hosted / offline deployment it should instead be a local model
 * server — Ollama, LM Studio, or `mlx_lm.server` — all of which speak the
 * same OpenAI-compatible `/v1/chat/completions` shape.
 *
 * Setting `AI_PROVIDER_DEFAULT=local` in the environment switches every
 * caller of this resolver (and every caller of `aiClient.ts`, which uses the
 * same override) to the local endpoint, with zero code changes and no
 * per-route "if offline" branches.
 *
 * This does NOT change what a route does with the response — it only
 * changes where the request goes. A local 7–14B model will draft shorter,
 * less citation-precise text than GPT-5; see
 * `docs/offline-edition/MODEL_GUIDANCE.md` for realistic expectations.
 */

export interface OpenAICompatEndpoint {
  baseUrl: string;
  apiKey: string;
  model: string;
  /** true when this resolved to the local-model path, not a hosted provider */
  isLocal: boolean;
}

function isLocalDefault(): boolean {
  return (process.env.AI_PROVIDER_DEFAULT ?? "").trim().toLowerCase() === "local";
}

/**
 * Resolve the OpenAI-compatible endpoint a route should call.
 *
 * Priority when `AI_PROVIDER_DEFAULT=local` (or `forceLocal` is passed):
 *   1. AI_LOCAL_BASE_URL / AI_LOCAL_API_KEY / AI_LOCAL_MODEL
 *   2. Ollama defaults — http://localhost:11434/v1, key "ollama" (Ollama
 *      ignores the key but most OpenAI SDKs require the header be present),
 *      model from AI_LOCAL_MODEL or "llama3.1"
 *
 * Otherwise falls back to the existing hosted OpenAI integration env vars,
 * exactly as every route already behaves today.
 */
export function resolveOpenAICompatEndpoint(opts: { forceLocal?: boolean } = {}): OpenAICompatEndpoint {
  if (opts.forceLocal || isLocalDefault()) {
    return {
      baseUrl: process.env.AI_LOCAL_BASE_URL ?? "http://localhost:11434/v1",
      apiKey: process.env.AI_LOCAL_API_KEY ?? "ollama",
      model: process.env.AI_LOCAL_MODEL ?? "llama3.1",
      isLocal: true,
    };
  }
  return {
    baseUrl: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "https://api.openai.com/v1",
    apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? process.env.OPENAI_API_KEY ?? "",
    model: process.env.OPENAI_MODEL ?? "gpt-5",
    isLocal: false,
  };
}

/**
 * Some local model servers (older llama.cpp builds, some LM Studio
 * versions) reject `response_format: {type:"json_object"}` or
 * `max_completion_tokens`. Routes that request strict JSON mode should pass
 * their request body through this helper so the same code path works
 * against both hosted GPT-5 and a local server without per-route branching.
 */
export function adaptChatBodyForEndpoint(
  body: Record<string, unknown>,
  endpoint: OpenAICompatEndpoint,
): Record<string, unknown> {
  if (!endpoint.isLocal) return body;
  const adapted = { ...body };
  // Most local OpenAI-compat servers (Ollama, LM Studio, mlx_lm.server) use
  // the older `max_tokens` field rather than `max_completion_tokens`.
  if ("max_completion_tokens" in adapted && !("max_tokens" in adapted)) {
    adapted.max_tokens = adapted.max_completion_tokens;
    delete adapted.max_completion_tokens;
  }
  return adapted;
}
