/**
 * Unified AI client with provider switching.
 *
 * Routes can call `chatJson()` or `chatText()` and pick a provider per call:
 *   "openai"     → gpt-6.2-sol via Replit AI Integrations (default)
 *   "grok"       → x-ai/grok-4.3 via OpenRouter (reasoning, long context)
 *   "grok-fast"  → x-ai/grok-4.3 via OpenRouter (separate "fast" SKU was
 *                  deprecated by xAI in May 2026 and consolidated into 4.3)
 *
 * Per-route default can be overridden globally with env AI_PROVIDER_DEFAULT
 * (useful for "try Grok everywhere" experiments without code changes).
 *
 * Both backends are OpenAI-compatible chat-completions APIs, so the request
 * shape is identical — only base URL, key, and model name change.
 *
 * Note: a GitHub Copilot provider was prototyped here but removed after
 * empirical verification that GitHub's `/copilot_internal/v2/token`
 * endpoint rejects standard PATs ("403 Resource not accessible by personal
 * access token") — the only path that works requires OAuth tokens issued
 * to the official VS Code Copilot client_id, which we cannot legitimately
 * use server-side under GitHub's Copilot terms.
 */
import { randomUUID } from "node:crypto";
import { governedAiFetch, AdapterInferenceError } from "../services/governedAiTransport.js";
import { logger } from "./logger.js";
import { normalizeOpenAIChatBody } from "./openaiCompat.js";

export type AiProvider = "openai" | "grok" | "grok-fast" | "local";

/**
 * xAI deprecated the entire pre-4.3 model lineup in May 2026. If ops has
 * pinned a now-404ing model id via GROK_MODEL / GROK_FAST_MODEL, every Grok
 * call will fail upstream and (if a fallback is configured) silently degrade
 * to OpenAI. Warn loudly at startup so the misconfiguration is visible.
 */
const DEPRECATED_GROK_MODELS = new Set([
  "x-ai/grok-4", "x-ai/grok-4-fast", "x-ai/grok-4-fast-reasoning",
  "x-ai/grok-4-fast-non-reasoning", "x-ai/grok-code-fast-1",
  "x-ai/grok-3", "x-ai/grok-3-mini",
]);
for (const envKey of ["GROK_MODEL", "GROK_FAST_MODEL"] as const) {
  const pinned = process.env[envKey];
  if (pinned && DEPRECATED_GROK_MODELS.has(pinned)) {
    logger.warn({ envKey }, "Deprecated xAI model configured; update the model pin");
  }
}

interface ProviderConfig {
  baseUrl: string;
  apiKey: string;
  model:   string;
  label:   string;
}

function cfg(provider: AiProvider): ProviderConfig {
  switch (provider) {
    case "local":
      // Offline Local-Model Export Edition — any OpenAI-compatible local
      // server (Ollama, LM Studio, mlx_lm.server). See localAiConfig.ts
      // for the shared resolution logic used by routes that don't go
      // through this client. Ollama ignores the API key but most
      // OpenAI-compatible clients require the header to be present.
      return {
        baseUrl: process.env.AI_LOCAL_BASE_URL ?? "http://localhost:11434/v1",
        apiKey:  process.env.AI_LOCAL_API_KEY  ?? "ollama",
        model:   process.env.AI_LOCAL_MODEL    ?? "llama3.1",
        label:   "local",
      };
    case "grok":
      return {
        baseUrl: process.env.AI_INTEGRATIONS_OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1",
        apiKey:  process.env.AI_INTEGRATIONS_OPENROUTER_API_KEY  ?? process.env.OPENROUTER_API_KEY ?? "",
        // xAI deprecated grok-4 and the entire grok-4-fast line in May 2026;
        // grok-4.3 is the current OpenRouter model id. Env override
        // GROK_MODEL still wins if ops needs to pin a specific revision.
        model:   process.env.GROK_MODEL ?? "x-ai/grok-4.3",
        label:   "grok-4.3",
      };
    case "grok-fast":
      return {
        baseUrl: process.env.AI_INTEGRATIONS_OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1",
        apiKey:  process.env.AI_INTEGRATIONS_OPENROUTER_API_KEY  ?? process.env.OPENROUTER_API_KEY ?? "",
        // grok-4-fast was deprecated alongside grok-4 — xAI consolidated to
        // grok-4.3 (no separate "fast" SKU at present). We keep the
        // "grok-fast" provider key so callers don't need to change, but it
        // now resolves to the same model as `grok` until a new fast SKU ships.
        model:   process.env.GROK_FAST_MODEL ?? "x-ai/grok-4.3",
        label:   "grok-4.3",
      };
    case "openai":
    default:
      return {
        baseUrl: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "https://api.openai.com/v1",
        apiKey:  process.env.AI_INTEGRATIONS_OPENAI_API_KEY  ?? process.env.OPENAI_API_KEY ?? "",
        model:   process.env.OPENAI_MODEL ?? "gpt-6.2-sol",
        label:   "gpt-6.2-sol",
      };
  }
}

function resolveProvider(requested: AiProvider): AiProvider {
  const override = (process.env.AI_PROVIDER_DEFAULT ?? "").trim().toLowerCase() as AiProvider;
  if (override === "openai" || override === "grok" || override === "grok-fast" || override === "local") return override;
  return requested;
}

export interface ChatMessage { role: "system" | "user" | "assistant"; content: string; }
export interface ChatOptions {
  provider?:    AiProvider;     // default "openai"
  model?:       string;         // override the model for this call
  temperature?: number;         // default 0.1
  maxTokens?:   number;         // default 900
  jsonMode?:    boolean;        // default false (true → response_format json_object)
  timeoutMs?:   number;         // default 30000 — applied to single-attempt calls
  /** chatWithFallback only: cap the primary attempt at this many ms so the
   *  fallback has time left in the request budget before the edge proxy
   *  (~60 s) returns its own HTML error page. Falls back to timeoutMs/2. */
  primaryTimeoutMs?: number;
  /** When true, ignore AI_PROVIDER_DEFAULT and use exactly the provider passed.
   *  chatWithFallback() sets this internally so primary/secondary stay distinct. */
  pinProvider?: boolean;
  /** Server-owned correlation for explicit provider fallbacks. */
  runId?: string;
  attempt?: number;
  /** Project resolved by a specialist adapter (e.g. a schedule snapshot). */
  projectId?: number | null;
  operation?: string;
  sourceRefs?: string[];
}

export interface ChatResult<T = unknown> {
  content:  string;
  json:     T | null;       // populated only when jsonMode=true and parse succeeds
  provider: AiProvider;
  model:    string;
}

/**
 * Plain chat-completions call. Returns the assistant string + parsed JSON if requested.
 * Throws on transport/HTTP errors. Caller is responsible for retry/fallback policy.
 */
export async function chat<T = unknown>(messages: ChatMessage[], opts: ChatOptions = {}): Promise<ChatResult<T>> {
  const requested = opts.provider ?? "openai";
  // A per-call pin may bypass cloud experiments, never the offline boundary.
  const provider = (process.env.AI_PROVIDER_DEFAULT ?? "").trim().toLowerCase() === "local"
    ? "local" : opts.pinProvider ? requested : resolveProvider(requested);
  const c = cfg(provider);
  if (!c.apiKey) throw new Error(`AI provider "${provider}" has no API key configured`);

  const body: Record<string, unknown> = normalizeOpenAIChatBody({
    model:       opts.model ?? c.model,
    temperature: opts.temperature ?? 0.1,
    max_tokens:  opts.maxTokens ?? 900,
    messages,
  });
  if (opts.jsonMode) body.response_format = { type: "json_object" };

  const res = await governedAiFetch({
    url: `${c.baseUrl}/chat/completions`, provider,
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${c.apiKey}` },
    body: JSON.stringify(body),
    timeoutMs: opts.timeoutMs ?? 30_000, runId: opts.runId, attempt: opts.attempt,
    projectId: opts.projectId, operation: opts.operation, sourceRefs: opts.sourceRefs,
    validate: opts.jsonMode ? text => {
      if (JSON.parse(text) === null) throw Error("Unusable null JSON");
    } : undefined,
  });

  if (!res.ok) {
    throw new Error(`AI provider ${provider} (${c.label}) HTTP ${res.status}`);
  }
  const data = await res.json() as { choices?: Array<{ message: { content: string } }> };
  const content = data.choices?.[0]?.message?.content ?? "";
  let json: T | null = null;
  if (opts.jsonMode && content) {
    try { json = JSON.parse(content) as T; } catch { json = null; }
  }
  return { content, json, provider, model: body.model as string };
}

/**
 * Chat with automatic fallback: try `primary`, on error fall back to `secondary`.
 * Useful for "try Grok, fall back to OpenAI if it errors or is rate-limited".
 *
 * Honors AI_PROVIDER_DEFAULT: when set to "local", both the primary attempt
 * and the fallback attempt are routed to the local endpoint — no cloud call
 * is ever made, and the fallback is a second local attempt (useful for
 * transient local-server hiccups). This preserves offline operation.
 */
export async function chatWithFallback<T = unknown>(
  messages: ChatMessage[],
  primary:   AiProvider,
  secondary: AiProvider,
  opts: ChatOptions = {},
): Promise<ChatResult<T>> {
  // Resolve the global override once. If it's "local", pin every attempt to
  // the local endpoint so the platform stays fully offline-capable.
  const resolved = resolveProvider(primary);
  const effectivePrimary   = resolved;
  const effectiveSecondary = resolved !== primary ? resolved : resolveProvider(secondary);

  // Split the time budget so a slow primary cannot starve the fallback.
  // Replit's edge proxy returns its own HTML 5xx page after ~60 s — if
  // primary blocks the full 45 s and fallback then takes 15+ s, the proxy
  // wins the race and the client gets HTML instead of our JSON error.
  //
  // Clamp every value to a sane range so pathological caller inputs
  // (zero, negative, oversized) cannot produce a 0 ms abort or push
  // total wall time past the proxy cutoff.
  const PROXY_LIMIT_MS = 55_000;
  const MIN_ATTEMPT_MS = 1_000;
  const totalRaw = opts.timeoutMs ?? 30_000;
  const total    = Math.min(Math.max(totalRaw, 2 * MIN_ATTEMPT_MS), PROXY_LIMIT_MS);
  const primaryRaw  = opts.primaryTimeoutMs ?? Math.floor(total / 2);
  const primaryMs   = Math.min(Math.max(primaryRaw, MIN_ATTEMPT_MS), total - MIN_ATTEMPT_MS);
  const secondaryMs = total - primaryMs; // always ≥ MIN_ATTEMPT_MS by construction
  const runId = randomUUID();
  // HTTP 200 alone is not usable AI output. Reasoning models can exhaust
  // their completion budget before emitting text; malformed JSON must also
  // trigger fallback instead of forcing every caller into a template/error.
  const requireUsableOutput = (result: ChatResult<T>): ChatResult<T> => {
    if (!result.content.trim() || (opts.jsonMode && result.json === null)) {
      throw new Error(`AI provider ${result.provider} returned ${result.content.trim() ? "invalid JSON" : "empty content"}`);
    }
    return result;
  };
  try {
    return requireUsableOutput(await chat<T>(messages, {
      ...opts, provider: effectivePrimary, pinProvider: true, timeoutMs: primaryMs, runId, attempt: 1,
    }));
  } catch (err) {
    if (err instanceof AdapterInferenceError && err.noFallback) throw err;
    logger.warn({ primary: effectivePrimary, secondary: effectiveSecondary },
      "AI primary attempt failed; trying the configured fallback");
    return requireUsableOutput(await chat<T>(messages, {
      ...opts, provider: effectiveSecondary, pinProvider: true, timeoutMs: secondaryMs, runId, attempt: 2,
    }));
  }
}
