// ─────────────────────────────────────────────────────────────────────────────
//  webSearch.ts — shared recruiter web-search layer.
//
//  Two complementary modes against one query surface:
//
//    serp(query, opts)
//      Real Google SERP via SerpAPI. Returns structured organic results,
//      related questions, knowledge panel, jobs panel. Use when you need
//      crisp, citable hits (scout discovery, candidate enrichment, job
//      aggregation). ~1-3s. Needs SERPAPI_API_KEY.
//
//    synthesize(query, opts)
//      Gemini 2.5 Flash with the `googleSearch` tool enabled. Returns a
//      narrative answer + the set of grounding URLs Gemini used. Use when
//      you want a written read of a topic rather than a list of links
//      (mood-board card, JD market language, reply-triage fact check).
//      ~6-12s. Needs GEMINI_API_KEY.
//
//  Both functions are pure: no DB, no caching, no retry. Failure model is
//  `{ ok: false, error, detail? }` so callers can map their own HTTP shapes.
//  Bad upstream responses are surfaced as errors, never silently defaulted.
// ─────────────────────────────────────────────────────────────────────────────

const SERPAPI_KEY    = process.env.SERPAPI_API_KEY ?? "";
const RAW_GEMINI_KEY = process.env.GEMINI_API_KEY  ?? "";

const TIMEOUT_SERP_MS      = 15_000;
const TIMEOUT_SYNTHESIZE_MS = 45_000;

// ── Public shapes ───────────────────────────────────────────────────────────

export interface SerpOrganicResult {
  position: number;
  title: string;
  link: string;
  displayedLink: string | null;
  snippet: string | null;
  date: string | null;
  source: string | null;
}

export interface SerpResultSet {
  query: string;
  totalResults: number | null;
  organic: SerpOrganicResult[];
  relatedQuestions: Array<{ question: string; snippet: string | null; link: string | null }>;
  knowledgePanel: { title: string | null; description: string | null; source: string | null } | null;
  generatedAtMs: number;
  durationMs: number;
}

export interface SynthesizeResult {
  query: string;
  text: string;
  sources: Array<{ title: string; url: string }>;
  generatedAtMs: number;
  durationMs: number;
}

export type WebSearchResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; detail?: string };

export interface SerpOpts {
  num?: number;              // 1-20, default 10
  location?: string;         // free-form, e.g. "Russellville, Arkansas, United States"
  hl?: string;               // UI language, default "en"
  gl?: string;               // country, default "us"
  timeoutMs?: number;
}

export interface SynthesizeOpts {
  systemHint?: string;       // optional steering prompt prepended to the user query
  maxOutputTokens?: number;  // default 1500
  temperature?: number;      // default 0.3
  timeoutMs?: number;
}

// ── SerpAPI ─────────────────────────────────────────────────────────────────

export async function serp(query: string, opts: SerpOpts = {}): Promise<WebSearchResult<SerpResultSet>> {
  const q = String(query ?? "").trim();
  if (!q) return { ok: false, error: "empty_query" };
  if (!SERPAPI_KEY) return { ok: false, error: "serpapi_unavailable", detail: "SERPAPI_API_KEY env var not set." };

  const t0 = Date.now();
  const params = new URLSearchParams({
    engine: "google",
    q,
    api_key: SERPAPI_KEY,
    num: String(Math.min(Math.max(opts.num ?? 10, 1), 20)),
    hl: opts.hl ?? "en",
    gl: opts.gl ?? "us",
  });
  if (opts.location) params.set("location", opts.location);

  try {
    const res = await fetch(`https://serpapi.com/search.json?${params.toString()}`, {
      signal: AbortSignal.timeout(opts.timeoutMs ?? TIMEOUT_SERP_MS),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { ok: false, error: "serpapi_upstream_error", detail: `HTTP ${res.status}: ${body.slice(0, 300)}` };
    }
    const json = await res.json() as any;
    if (json?.error) {
      return { ok: false, error: "serpapi_error", detail: String(json.error).slice(0, 300) };
    }

    const organicRaw = Array.isArray(json?.organic_results) ? json.organic_results : [];
    const organic: SerpOrganicResult[] = organicRaw.slice(0, 20).map((r: any, i: number) => ({
      position: Number.isFinite(r?.position) ? Number(r.position) : i + 1,
      title: String(r?.title ?? "").trim(),
      link: String(r?.link ?? "").trim(),
      displayedLink: r?.displayed_link ? String(r.displayed_link) : null,
      snippet: r?.snippet ? String(r.snippet) : null,
      date: r?.date ? String(r.date) : null,
      source: r?.source ? String(r.source) : null,
    })).filter((r: SerpOrganicResult) => r.title && r.link);

    const rqRaw = Array.isArray(json?.related_questions) ? json.related_questions : [];
    const relatedQuestions = rqRaw.slice(0, 6).map((r: any) => ({
      question: String(r?.question ?? "").trim(),
      snippet: r?.snippet ? String(r.snippet) : null,
      link: r?.link ? String(r.link) : null,
    })).filter((r: { question: string }) => r.question);

    const kp = json?.knowledge_graph;
    const knowledgePanel = kp && (kp.title || kp.description) ? {
      title: kp.title ? String(kp.title) : null,
      description: kp.description ? String(kp.description) : null,
      source: kp.source?.name ? String(kp.source.name) : null,
    } : null;

    const totalResults = Number.isFinite(json?.search_information?.total_results)
      ? Number(json.search_information.total_results)
      : null;

    return {
      ok: true,
      data: {
        query: q,
        totalResults,
        organic,
        relatedQuestions,
        knowledgePanel,
        generatedAtMs: Date.now(),
        durationMs: Date.now() - t0,
      },
    };
  } catch (err: any) {
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      return { ok: false, error: "serpapi_timeout", detail: `> ${opts.timeoutMs ?? TIMEOUT_SERP_MS}ms` };
    }
    return { ok: false, error: "serpapi_network_error", detail: err?.message ?? String(err) };
  }
}

// ── Gemini grounded synthesis ───────────────────────────────────────────────

// Lower-level helper used by synthesize() and by callers (e.g. llmMoodBoard)
// that need to round-trip their own prompt and parse a structured payload
// out of the model's reply. Returns the raw text + the grounding sources
// Gemini used. Lets the caller decide how to map text → its own JSON shape.
export async function geminiGroundedText(
  prompt: string,
  opts: Pick<SynthesizeOpts, "maxOutputTokens" | "temperature" | "timeoutMs"> = {},
): Promise<WebSearchResult<{ text: string; sources: Array<{ title: string; url: string }> }>> {
  const p = String(prompt ?? "").trim();
  if (!p) return { ok: false, error: "empty_prompt" };
  if (!RAW_GEMINI_KEY) {
    return { ok: false, error: "gemini_web_unavailable", detail: "GEMINI_API_KEY env var not set (required for googleSearch tool)." };
  }

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${RAW_GEMINI_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: p }] }],
          tools: [{ googleSearch: {} }],
          generationConfig: {
            temperature: opts.temperature ?? 0.3,
            maxOutputTokens: opts.maxOutputTokens ?? 1500,
            // responseMimeType=application/json is NOT compatible with tools
            // in the v1beta API — callers parse JSON out of plain text reply.
          },
        }),
        signal: AbortSignal.timeout(opts.timeoutMs ?? TIMEOUT_SYNTHESIZE_MS),
      },
    );
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { ok: false, error: "gemini_web_upstream_error", detail: `HTTP ${res.status}: ${body.slice(0, 300)}` };
    }
    const json = await res.json() as any;
    const text: string = json?.candidates?.[0]?.content?.parts?.map((x: any) => x?.text ?? "").join("") ?? "";

    const meta = json?.candidates?.[0]?.groundingMetadata ?? json?.candidates?.[0]?.grounding_metadata;
    const chunks = meta?.groundingChunks ?? meta?.grounding_chunks ?? [];
    const sources: Array<{ title: string; url: string }> = [];
    for (const ch of chunks) {
      const web = ch?.web;
      if (web?.uri) sources.push({ title: String(web.title ?? web.uri), url: String(web.uri) });
    }
    return { ok: true, data: { text, sources } };
  } catch (err: any) {
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      return { ok: false, error: "gemini_web_timeout", detail: `> ${opts.timeoutMs ?? TIMEOUT_SYNTHESIZE_MS}ms` };
    }
    return { ok: false, error: "gemini_web_network_error", detail: err?.message ?? String(err) };
  }
}

// Plain Gemini text completion — NO googleSearch tool. Use this whenever
// you want the model to transform an input you already have (resume parse,
// JSON shaping, summarization, classification) instead of researching the
// open web. The grounded variant (geminiGroundedText) is wrong for these:
// the search tool can derail structured-output prompts and is much slower.
//
// Supports JSON-mode via opts.json = true (sets responseMimeType so the
// reply is guaranteed-parseable JSON — only valid when no tools attached,
// which is exactly the ungrounded case).
export async function geminiText(
  prompt: string,
  opts: Pick<SynthesizeOpts, "maxOutputTokens" | "temperature" | "timeoutMs"> & { json?: boolean; systemHint?: string } = {},
): Promise<WebSearchResult<{ text: string }>> {
  const p = String(prompt ?? "").trim();
  if (!p) return { ok: false, error: "empty_prompt" };
  if (!RAW_GEMINI_KEY) return { ok: false, error: "gemini_unavailable", detail: "GEMINI_API_KEY env var not set." };

  const fullPrompt = opts.systemHint ? `${opts.systemHint}\n\n${p}` : p;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${RAW_GEMINI_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: fullPrompt }] }],
          generationConfig: {
            temperature: opts.temperature ?? 0.2,
            maxOutputTokens: opts.maxOutputTokens ?? 2048,
            ...(opts.json ? { responseMimeType: "application/json" } : {}),
          },
        }),
        signal: AbortSignal.timeout(opts.timeoutMs ?? TIMEOUT_SYNTHESIZE_MS),
      },
    );
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { ok: false, error: "gemini_upstream_error", detail: `HTTP ${res.status}: ${body.slice(0, 300)}` };
    }
    const json = await res.json() as any;
    const cand = json?.candidates?.[0];
    const text: string = cand?.content?.parts?.map((x: any) => x?.text ?? "").join("") ?? "";
    // Treat blocked/empty responses as failures so callers don't silently
    // fall back to a degenerate parse. Gemini surfaces blocks via
    // `finishReason: "SAFETY"|"RECITATION"|...` or `promptFeedback.blockReason`.
    const finishReason: string | undefined = cand?.finishReason;
    const blockReason: string | undefined = json?.promptFeedback?.blockReason;
    if (!text.trim()) {
      return {
        ok: false,
        error: "gemini_empty_response",
        detail: `finishReason=${finishReason ?? "?"} blockReason=${blockReason ?? "?"}`,
      };
    }
    return { ok: true, data: { text } };
  } catch (err: any) {
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      return { ok: false, error: "gemini_timeout", detail: `> ${opts.timeoutMs ?? TIMEOUT_SYNTHESIZE_MS}ms` };
    }
    return { ok: false, error: "gemini_network_error", detail: err?.message ?? String(err) };
  }
}

export async function synthesize(query: string, opts: SynthesizeOpts = {}): Promise<WebSearchResult<SynthesizeResult>> {
  const q = String(query ?? "").trim();
  if (!q) return { ok: false, error: "empty_query" };

  const t0 = Date.now();
  const prompt = [
    opts.systemHint ?? "You are a recruiting researcher. Answer the user's question using fresh public web signal. Be concrete, cite specifics, and never invent facts not present in the sources you used.",
    "",
    `Question: ${q}`,
    "",
    "Return a tight 3-6 sentence answer. No preamble, no markdown headings.",
  ].join("\n");

  const r = await geminiGroundedText(prompt, opts);
  if (!r.ok) return r;
  return {
    ok: true,
    data: {
      query: q,
      text: r.data.text.trim(),
      sources: r.data.sources,
      generatedAtMs: Date.now(),
      durationMs: Date.now() - t0,
    },
  };
}

// ── Health / capabilities ───────────────────────────────────────────────────

export function webSearchCapabilities(): { serpapi: boolean; geminiGrounded: boolean } {
  return {
    serpapi: !!SERPAPI_KEY,
    geminiGrounded: !!RAW_GEMINI_KEY,
  };
}
