// ─────────────────────────────────────────────────────────────────────────────
//  llmMoodBoard.ts — fast candidate synthesis card.
//
//  Two flavours, same JSON shape:
//
//    synthesizeMoodBoard(input)
//      Uses Gemini 2.5 Flash via the Replit AI Integrations proxy (no key of
//      ours, no web access). Pure synthesis over what's already on the row
//      (Apollo enrichmentRaw + scout context). ~1-3s. Use this on first
//      open / every open without grounding cost.
//
//    synthesizeMoodBoardWithWeb(input)
//      Uses raw GEMINI_API_KEY against Google's generativelanguage endpoint
//      with the `googleSearch` tool enabled, so Gemini can pull fresh public
//      signal (recent posts, talks, papers, news) mid-generation. ~6-12s.
//      Use this for the "Refresh from web" button. Source URLs surfaced
//      from groundingMetadata so the operator can audit every claim.
//
//  Both functions are pure: they never touch the database. Caching is the
//  caller's responsibility (currently the route layer does a cheap
//  per-request invocation — DB-side cache can be layered on later).
//
//  Failure model: returns { ok: false, error } rather than throwing, so the
//  route layer can pick its own HTTP shape. Bad JSON from the model is
//  treated as a 502-class upstream failure, never silently defaulted.
// ─────────────────────────────────────────────────────────────────────────────

const GEMINI_BASE = process.env.AI_INTEGRATIONS_GEMINI_BASE_URL ?? "";
const GEMINI_KEY  = process.env.AI_INTEGRATIONS_GEMINI_API_KEY  ?? "";
const RAW_GEMINI_KEY = process.env.GEMINI_API_KEY ?? "";

const TIMEOUT_FAST_MS = 25_000;
const TIMEOUT_WEB_MS  = 45_000;

// ── Public shapes ───────────────────────────────────────────────────────────
export interface MoodBoardInput {
  contact: {
    fullName: string | null;
    title: string | null;
    companyName: string | null;
    location: string | null;
    linkedinUrl: string | null;
    enrichmentRaw: unknown;
  };
  scout?: {
    roleTitle: string | null;
    brief: string | null;
    mustHaves: string[];
    desired: string[];
  };
}

export interface MoodBoardCard {
  headline: string;                  // 1-line read of who this person is
  workingStyle: string;              // 1-2 sentences on how they likely operate
  recentThemes: string[];            // 2-4 themes apparent in their footprint
  signalHeadlines: string[];         // 3-6 "look at THIS" bullets, each ≤ 14 words
  conversationStarters: string[];    // 3 personalised first-line openers
  fitFlags: Array<{
    label: string;
    direction: "match" | "gap" | "neutral";
    note: string;
  }>;
  sources?: Array<{ title: string; url: string }>;  // only on web-grounded variant
}

export type MoodBoardResult =
  | { ok: true; card: MoodBoardCard; source: "apollo" | "web"; generatedAtMs: number; durationMs: number }
  | { ok: false; error: string; detail?: string };

// ── Prompt construction (shared) ────────────────────────────────────────────
function buildPrompt(input: MoodBoardInput, mode: "apollo" | "web"): string {
  const c = input.contact;
  const enr = (c.enrichmentRaw && typeof c.enrichmentRaw === "object") ? c.enrichmentRaw as any : {};
  const headline = enr.headline ?? null;
  const summary  = enr.summary  ?? null;
  const skills   = Array.isArray(enr.skills) ? enr.skills.slice(0, 30) : [];
  const employmentHistory = Array.isArray(enr.employment_history)
    ? enr.employment_history.slice(0, 6).map((e: any) => ({
        title: e.title, org: e.organization_name, start: e.start_date, end: e.end_date,
      }))
    : [];

  const scout = input.scout;

  const sourcesNote = mode === "web"
    ? "Use Google Search to pull FRESH public signal: recent posts, talks, papers, articles, podcast appearances, conference panels. Cite sources via the grounding tool — every claim must be web-supported."
    : "Synthesise ONLY from the structured data below. Do NOT invent facts not present in the data. If a section has no signal, return an empty array.";

  return [
    `You are building a "candidate mood-board card" for a recruiter who has ~15 seconds to decide whether to reach out.`,
    `Tone: confident, specific, recruiter-to-recruiter — no fluff, no hedging adjectives, no superlatives.`,
    sourcesNote,
    ``,
    `CANDIDATE`,
    `Name: ${c.fullName ?? "(unknown)"}`,
    `Title: ${c.title ?? headline ?? "(unknown)"}`,
    `Company: ${c.companyName ?? enr.organization?.name ?? "(unknown)"}`,
    `Location: ${c.location ?? "(unknown)"}`,
    c.linkedinUrl ? `LinkedIn: ${c.linkedinUrl}` : "",
    summary ? `Apollo summary: ${String(summary).slice(0, 800)}` : "",
    skills.length ? `Apollo skills: ${skills.join(", ")}` : "",
    employmentHistory.length ? `Employment history (recent first):\n${employmentHistory.map((e: any) => `  • ${e.title ?? "?"} at ${e.org ?? "?"} (${e.start ?? "?"} → ${e.end ?? "present"})`).join("\n")}` : "",
    ``,
    scout ? `SCOUT CONTEXT (what we're hiring for)` : "",
    scout ? `Role: ${scout.roleTitle ?? "(unset)"}` : "",
    scout?.brief ? `Brief: ${scout.brief.slice(0, 600)}` : "",
    scout && scout.mustHaves.length ? `Must-have qualifications: ${scout.mustHaves.join("; ")}` : "",
    scout && scout.desired.length    ? `Desired qualifications:   ${scout.desired.join("; ")}` : "",
    ``,
    `OUTPUT — strict JSON only, no prose, no markdown fences:`,
    `{`,
    `  "headline":             string  // ≤ 90 chars — one-line read of who this person is`,
    `  "workingStyle":         string  // 1-2 sentences on how they likely operate / what they optimise for`,
    `  "recentThemes":         string[]  // 2-4 themes from their footprint, each ≤ 8 words`,
    `  "signalHeadlines":      string[]  // 3-6 "look at THIS" bullets, each ≤ 14 words, most striking first`,
    `  "conversationStarters": string[]  // exactly 3 first-line cold-message openers tied to specific signals`,
    `  "fitFlags": [`,
    `    { "label": string,  "direction": "match"|"gap"|"neutral",  "note": string }   // 3-6 entries, scored vs the scout context if present`,
    `  ]`,
    `}`,
    ``,
    `Return JSON only.`,
  ].filter(Boolean).join("\n");
}

// ── Strict JSON validation ──────────────────────────────────────────────────
// Returns {card, missing?} — a non-empty `missing` array means the shape was
// parseable but the model gave us low-signal output (empty headline, no
// signalHeadlines, no openers, no fitFlags). The route layer treats that as
// a 502-class failure rather than handing the operator a blank card.
function extractJson(text: string): { card: MoodBoardCard | null; missing: string[] } {
  if (!text) return { card: null, missing: ["no_text"] };
  // Strip ```json fences if present.
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end   = candidate.lastIndexOf("}");
  if (start < 0 || end <= start) return { card: null, missing: ["no_json_block"] };
  let obj: any;
  try { obj = JSON.parse(candidate.slice(start, end + 1)); }
  catch { return { card: null, missing: ["json_parse_error"] }; }
  if (!obj || typeof obj !== "object") return { card: null, missing: ["not_object"] };

  const headline   = typeof obj.headline === "string" ? obj.headline.trim() : "";
  const workingStyle = typeof obj.workingStyle === "string" ? obj.workingStyle.trim() : "";
  const recentThemes = Array.isArray(obj.recentThemes)
    ? obj.recentThemes.filter((x: unknown): x is string => typeof x === "string" && x.trim().length > 0)
    : [];
  const signalHeadlines = Array.isArray(obj.signalHeadlines)
    ? obj.signalHeadlines.filter((x: unknown): x is string => typeof x === "string" && x.trim().length > 0)
    : [];
  const conversationStarters = Array.isArray(obj.conversationStarters)
    ? obj.conversationStarters.filter((x: unknown): x is string => typeof x === "string" && x.trim().length > 0)
    : [];
  const fitFlags = Array.isArray(obj.fitFlags)
    ? obj.fitFlags
        .filter((f: any) => f && typeof f.label === "string" && f.label.trim() && typeof f.note === "string" && f.note.trim())
        .map((f: any) => ({
          label: String(f.label).trim(),
          direction: (f.direction === "match" || f.direction === "gap") ? f.direction as "match" | "gap" : "neutral" as const,
          note: String(f.note).trim(),
        }))
    : [];

  // Required-field check — the card is useless without these.
  const missing: string[] = [];
  if (!headline)                   missing.push("headline");
  if (signalHeadlines.length < 2)  missing.push("signalHeadlines<2");
  if (conversationStarters.length < 1) missing.push("conversationStarters<1");
  if (fitFlags.length < 1)         missing.push("fitFlags<1");

  const card: MoodBoardCard = {
    headline, workingStyle, recentThemes, signalHeadlines, conversationStarters, fitFlags,
  };
  return { card: missing.length === 0 ? card : null, missing };
}

// ── No-web variant via AI Integrations proxy ────────────────────────────────
export async function synthesizeMoodBoard(input: MoodBoardInput): Promise<MoodBoardResult> {
  if (!GEMINI_BASE || !GEMINI_KEY) {
    return { ok: false, error: "gemini_proxy_unavailable", detail: "AI_INTEGRATIONS_GEMINI_* env vars not set." };
  }
  const t0 = Date.now();
  try {
    const res = await fetch(`${GEMINI_BASE}/v1beta/models/gemini-2.5-flash:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${GEMINI_KEY}`,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: buildPrompt(input, "apollo") }] }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 1500,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_FAST_MS),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { ok: false, error: "gemini_upstream_error", detail: `HTTP ${res.status}: ${body.slice(0, 300)}` };
    }
    const json = await res.json() as any;
    const text = json?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text ?? "").join("") ?? "";
    const parsed = extractJson(text);
    if (!parsed.card) {
      return { ok: false, error: "gemini_bad_json", detail: `missing: ${parsed.missing.join(",")} | sample: ${text.slice(0, 200)}` };
    }
    return { ok: true, card: parsed.card, source: "apollo", generatedAtMs: Date.now(), durationMs: Date.now() - t0 };
  } catch (err: any) {
    return { ok: false, error: "gemini_network_error", detail: err?.message ?? String(err) };
  }
}

// ── Web-grounded variant via raw Gemini API + googleSearch tool ─────────────
export async function synthesizeMoodBoardWithWeb(input: MoodBoardInput): Promise<MoodBoardResult> {
  if (!RAW_GEMINI_KEY) {
    return { ok: false, error: "gemini_web_unavailable", detail: "GEMINI_API_KEY env var not set (required for googleSearch tool)." };
  }
  const t0 = Date.now();
  try {
    // Note: googleSearch grounding requires the v1beta endpoint + gemini-2.5-flash
    // (or 2.0-flash). Tool definition shape per Google's grounding-with-google-search docs.
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${RAW_GEMINI_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: buildPrompt(input, "web") }] }],
          tools: [{ googleSearch: {} }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 2000,
            // Note: responseMimeType=application/json is NOT compatible with
            // tools in the v1beta API — we parse JSON out of the text reply.
          },
        }),
        signal: AbortSignal.timeout(TIMEOUT_WEB_MS),
      },
    );
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { ok: false, error: "gemini_web_upstream_error", detail: `HTTP ${res.status}: ${body.slice(0, 300)}` };
    }
    const json = await res.json() as any;
    const text = json?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text ?? "").join("") ?? "";
    const parsed = extractJson(text);
    if (!parsed.card) {
      return { ok: false, error: "gemini_web_bad_json", detail: `missing: ${parsed.missing.join(",")} | sample: ${text.slice(0, 200)}` };
    }
    const card = parsed.card;

    // Extract grounding sources for operator audit.
    const meta = json?.candidates?.[0]?.groundingMetadata ?? json?.candidates?.[0]?.grounding_metadata;
    const chunks = meta?.groundingChunks ?? meta?.grounding_chunks ?? [];
    const sources: Array<{ title: string; url: string }> = [];
    for (const ch of chunks) {
      const web = ch?.web;
      if (web?.uri) sources.push({ title: web.title ?? web.uri, url: web.uri });
    }
    card.sources = sources;
    return { ok: true, card, source: "web", generatedAtMs: Date.now(), durationMs: Date.now() - t0 };
  } catch (err: any) {
    return { ok: false, error: "gemini_web_network_error", detail: err?.message ?? String(err) };
  }
}
