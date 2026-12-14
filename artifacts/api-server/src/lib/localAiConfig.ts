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

import { db, platformSettingsTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";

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
    model: process.env.OPENAI_MODEL ?? "gpt-6.2-sol",
    isLocal: false,
  };
}

/**
 * Admin-configurable override for the local-model wait time, stored in
 * `platform_settings` under a sentinel "owner" that isn't a real user email
 * (settings in that table are otherwise per-user). This lets an operator
 * change the knob from an in-app admin settings screen — see
 * `routes/admin-settings.ts` — instead of editing `AI_LOCAL_TIMEOUT_MS` in
 * the environment and restarting the server.
 */
export const GLOBAL_SETTINGS_OWNER = "__global__";
export const AI_LOCAL_TIMEOUT_SETTING_KEY = "ai_local_timeout_ms";

// In-memory cache of the DB override, refreshed lazily so the hot path
// (`resolveLocalTimeoutMs`, called on every local-model request) never
// blocks on a DB round-trip. A background refresh is kicked off whenever
// the cache is older than TTL; callers keep using the last-known value
// until that refresh resolves. Worst case an operator's change takes one
// TTL window to propagate to a given process — still no restart required.
const DB_OVERRIDE_TTL_MS = 15_000;
let cachedDbOverrideMs: number | null = null;
let cacheFetchedAt = 0;
let refreshInFlight: Promise<void> | null = null;

async function fetchDbOverrideMs(): Promise<number | null> {
  const rows = await db
    .select({ value: platformSettingsTable.value })
    .from(platformSettingsTable)
    .where(and(
      eq(platformSettingsTable.userEmail, GLOBAL_SETTINGS_OWNER),
      eq(platformSettingsTable.key, AI_LOCAL_TIMEOUT_SETTING_KEY),
    ))
    .limit(1);
  const raw = rows[0]?.value ?? null;
  const parsed = raw !== null ? Number(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function refreshDbOverrideCache(): void {
  if (refreshInFlight) return;
  refreshInFlight = fetchDbOverrideMs()
    .then(value => {
      cachedDbOverrideMs = value;
      cacheFetchedAt = Date.now();
    })
    .catch(err => {
      console.error("[localAiConfig] Failed to refresh AI_LOCAL_TIMEOUT_MS override from DB:", err);
      // Keep serving the last-known value (or env/default fallback) — a DB
      // hiccup should never make requests fail outright just to read a knob.
    })
    .finally(() => {
      refreshInFlight = null;
    });
}

/**
 * Force-refresh the cached DB override and wait for it, then return the
 * resolved value. Used by the admin settings route immediately after a
 * write, so a GET right after a POST reflects the new value without
 * waiting out the TTL.
 */
export async function refreshLocalTimeoutOverrideNow(): Promise<number | null> {
  const value = await fetchDbOverrideMs();
  cachedDbOverrideMs = value;
  cacheFetchedAt = Date.now();
  return value;
}

/**
 * Resolve how long a route should wait on a request before giving up.
 *
 * Every route that calls a local model needs its own *default* budget
 * (a quick classification call and a full document draft don't wait the
 * same amount of time by default) — but an operator tuning a local model
 * for their hardware needs ONE knob that raises or lowers all of them at
 * once, without hunting through every route file.
 *
 * Priority order:
 *   1. An admin-set value in `platform_settings` (see
 *      `refreshLocalTimeoutOverrideNow` / the admin settings route) —
 *      lets an operator change this from the UI, no env var edit or
 *      restart needed.
 *   2. `AI_LOCAL_TIMEOUT_MS` env var, for deployments that prefer to pin
 *      it at the infra layer.
 *   3. The caller's own `defaultMs`.
 *
 * This only affects the local-model path — hosted-provider timeouts are
 * unaffected and stay per-route, since a hosted API's latency profile
 * doesn't change with the operator's local hardware.
 *
 * Usage: `endpoint.isLocal ? resolveLocalTimeoutMs(120_000) : 35_000`
 */
export function resolveLocalTimeoutMs(defaultMs: number): number {
  if (Date.now() - cacheFetchedAt > DB_OVERRIDE_TTL_MS) {
    refreshDbOverrideCache();
  }
  if (cachedDbOverrideMs !== null) return cachedDbOverrideMs;
  const envOverride = Number(process.env.AI_LOCAL_TIMEOUT_MS);
  return Number.isFinite(envOverride) && envOverride > 0 ? envOverride : defaultMs;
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

/**
 * Drop `response_format` for a retry attempt against a local endpoint.
 *
 * Ollama (0.3+) and current LM Studio builds accept
 * `response_format: {type:"json_object"}`, but older llama.cpp-based
 * servers reply with a 4xx for that field. Rather than hard-failing the
 * whole draft when that happens, routes should catch a non-2xx response
 * from a local endpoint, strip `response_format` with this helper, and
 * retry once — relying on the system/user prompt's own "return ONLY this
 * JSON" instruction plus `extractJsonObject()` below to recover the JSON.
 */
export function withoutJsonMode(body: Record<string, unknown>): Record<string, unknown> {
  const { response_format, ...rest } = body;
  return rest;
}

/**
 * Pull a JSON object out of a chat completion's text content.
 *
 * Hosted GPT-5 with `response_format: json_object` reliably returns pure
 * JSON. Local models — especially once `response_format` has been dropped
 * for compatibility (see `withoutJsonMode`) — often wrap the JSON in
 * markdown code fences (```json ... ```) or prepend a sentence of
 * preamble despite being told not to. `JSON.parse` on the raw content
 * would throw in those cases even though the model actually did its job.
 *
 * Strategy: try a straight `JSON.parse` first (the common, hosted-model
 * case); if that fails, strip a ```json fence if present, then fall back
 * to slicing from the first `{` to the last `}` and parsing that.
 * Throws the original error if no valid JSON object can be recovered.
 */
export function extractJsonObject(content: string): unknown {
  try {
    return JSON.parse(content);
  } catch {
    // fall through to recovery below
  }
  const fenceMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1] : content;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new Error("No JSON object found in model response");
  }
  return JSON.parse(candidate.slice(start, end + 1));
}
