/**
 * Unified AI client with provider switching.
 *
 * Routes can call `chatJson()` or `chatText()` and pick a provider per call:
 *   "openai"     → GPT-4o via Replit AI Integrations (default)
 *   "grok"       → x-ai/grok-4.3 via OpenRouter (reasoning, long context)
 *   "grok-fast"  → x-ai/grok-4.3 via OpenRouter (separate "fast" SKU was
 *                  deprecated by xAI in May 2026 and consolidated into 4.3)
 *   "copilot"    → GitHub Copilot chat (gpt-4o through Copilot proxy)
 *
 * Per-route default can be overridden globally with env AI_PROVIDER_DEFAULT
 * (useful for "try Grok everywhere" experiments without code changes).
 *
 * Most backends are OpenAI-compatible chat-completions APIs, so the request
 * shape is identical — only base URL, key, and model name change. Copilot is
 * the exception: it needs a short-lived bearer minted from the user's GitHub
 * PAT plus editor headers; see `mintCopilotToken()` below.
 *
 * IMPORTANT ToS note on the `copilot` provider:
 * GitHub's Copilot subscription terms restrict the chat API to "developer
 * productivity inside an editor". Using it for general server-side inference
 * (e.g. content generation for end users) is a ToS violation and GitHub has
 * been observed to suspend accounts for sustained non-editor traffic. This
 * provider is wired because the project owner explicitly opted in after
 * being warned — do NOT enable it as a default. It is gated behind explicit
 * per-call selection or the MOOD_BOARD_BDM_PROVIDER env flag.
 */
import { fetchWithTimeout } from "./aiUtils.js";

export type AiProvider = "openai" | "grok" | "grok-fast" | "copilot";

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
    console.warn(`[aiClient] WARN ${envKey}="${pinned}" is a DEPRECATED xAI model (will 404). Unset it to use the current default (x-ai/grok-4.3) or pin the new id explicitly.`);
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
    case "copilot":
      return {
        // GitHub Copilot's chat endpoint is OpenAI-compatible at the JSON
        // layer but lives behind a separate hostname and requires a
        // short-lived bearer (see mintCopilotToken) plus editor headers.
        // The PAT in GITHUB_COPILOT_TOKEN is NOT sent to this endpoint
        // directly — it's exchanged for a 30-min Copilot session token.
        baseUrl: process.env.GITHUB_COPILOT_BASE_URL ?? "https://api.githubcopilot.com",
        apiKey:  process.env.GITHUB_COPILOT_TOKEN ?? "",
        model:   process.env.GITHUB_COPILOT_MODEL ?? "gpt-4o",
        label:   "copilot-gpt-4o",
      };
    case "openai":
    default:
      return {
        baseUrl: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "https://api.openai.com/v1",
        apiKey:  process.env.AI_INTEGRATIONS_OPENAI_API_KEY  ?? process.env.OPENAI_API_KEY ?? "",
        model:   process.env.OPENAI_MODEL ?? "gpt-4o",
        label:   "gpt-4o",
      };
  }
}

/**
 * GitHub Copilot session-token cache.
 *
 * The PAT we store in GITHUB_COPILOT_TOKEN can't be used to call the chat
 * endpoint directly — it's a long-lived credential. To call the chat API,
 * GitHub's flow is:
 *   1. GET https://api.github.com/copilot_internal/v2/token with the PAT
 *   2. Receive { token, expires_at } — a ~30 min session bearer
 *   3. Use that token as the Bearer for api.githubcopilot.com/chat/completions
 *
 * We cache the session token in-process and refresh 60 s before expiry so
 * we don't pay the round-trip on every call. On any 401 from the chat
 * endpoint we invalidate and re-mint exactly once (defensive: GitHub has
 * been observed to revoke tokens out-of-band when they detect non-editor
 * traffic patterns).
 */
interface CopilotSession { token: string; expiresAt: number; }
let copilotSessionCache: CopilotSession | null = null;

async function mintCopilotToken(pat: string): Promise<string> {
  const now = Date.now();
  if (copilotSessionCache && copilotSessionCache.expiresAt - 60_000 > now) {
    return copilotSessionCache.token;
  }
  const res = await fetchWithTimeout("https://api.github.com/copilot_internal/v2/token", {
    method: "GET",
    headers: {
      "Authorization": `token ${pat}`,
      "Accept":        "application/json",
      // GitHub requires a recognizable editor UA on this endpoint. A bare
      // "node-fetch" UA gets a 403. Mimic the canonical VS Code UA.
      "Editor-Version":        process.env.GITHUB_COPILOT_EDITOR_VERSION ?? "vscode/1.93.0",
      "Editor-Plugin-Version": process.env.GITHUB_COPILOT_PLUGIN_VERSION ?? "copilot-chat/0.20.0",
      "User-Agent":            "GitHubCopilotChat/0.20.0",
    },
  }, 15_000);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`copilot token exchange failed HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  const data = await res.json() as { token?: string; expires_at?: number };
  if (!data.token || !data.expires_at) {
    throw new Error("copilot token exchange returned malformed response");
  }
  copilotSessionCache = {
    token:     data.token,
    expiresAt: data.expires_at * 1000, // GitHub returns seconds-since-epoch
  };
  return data.token;
}

function resolveProvider(requested: AiProvider): AiProvider {
  const override = (process.env.AI_PROVIDER_DEFAULT ?? "").trim().toLowerCase() as AiProvider;
  if (override === "openai" || override === "grok" || override === "grok-fast") return override;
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
  const provider = opts.pinProvider ? requested : resolveProvider(requested);
  const c = cfg(provider);
  if (!c.apiKey) throw new Error(`AI provider "${provider}" has no API key configured`);

  const body: Record<string, unknown> = {
    model:       opts.model ?? c.model,
    temperature: opts.temperature ?? 0.1,
    max_tokens:  opts.maxTokens ?? 900,
    messages,
  };
  if (opts.jsonMode) body.response_format = { type: "json_object" };

  // Resolve the per-call Authorization bearer + any provider-specific
  // headers. For OpenAI / OpenRouter the apiKey IS the bearer; for Copilot
  // we exchange the long-lived PAT for a short-lived session bearer and
  // attach the editor headers GitHub's endpoint requires (without them
  // the request gets a 400 "missing required header" or a 403).
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  let bearer = c.apiKey;
  if (provider === "copilot") {
    bearer = await mintCopilotToken(c.apiKey);
    headers["Editor-Version"]        = process.env.GITHUB_COPILOT_EDITOR_VERSION ?? "vscode/1.93.0";
    headers["Editor-Plugin-Version"] = process.env.GITHUB_COPILOT_PLUGIN_VERSION ?? "copilot-chat/0.20.0";
    headers["Copilot-Integration-Id"] = "vscode-chat";
    headers["User-Agent"]            = "GitHubCopilotChat/0.20.0";
  }
  headers["Authorization"] = `Bearer ${bearer}`;

  let res = await fetchWithTimeout(`${c.baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  }, opts.timeoutMs ?? 30_000);

  // Copilot session tokens can be revoked out-of-band (GitHub does this
  // when they detect non-editor traffic). On 401, invalidate the cache
  // and retry exactly once with a freshly minted token so a transient
  // revocation doesn't surface as a hard error to the caller.
  if (provider === "copilot" && res.status === 401) {
    copilotSessionCache = null;
    const fresh = await mintCopilotToken(c.apiKey);
    headers["Authorization"] = `Bearer ${fresh}`;
    res = await fetchWithTimeout(`${c.baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }, opts.timeoutMs ?? 30_000);
  }

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`AI provider ${provider} (${c.label}) HTTP ${res.status}: ${text.slice(0, 240)}`);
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
 */
export async function chatWithFallback<T = unknown>(
  messages: ChatMessage[],
  primary:   AiProvider,
  secondary: AiProvider,
  opts: ChatOptions = {},
): Promise<ChatResult<T>> {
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
  try {
    return await chat<T>(messages, {
      ...opts, provider: primary, pinProvider: true, timeoutMs: primaryMs,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[aiClient] primary=${primary} failed in ${primaryMs}ms (${msg.slice(0, 120)}) — falling back to ${secondary} (${secondaryMs}ms left)`);
    return await chat<T>(messages, {
      ...opts, provider: secondary, pinProvider: true, timeoutMs: secondaryMs,
    });
  }
}
