/**
 * Single source of truth for the "AI panels must wire in the slow-model
 * warning" check in kojie-tools (Task #141, extending the guardian-qs
 * pattern from Task #136 / #139 — see
 * `.agents/memory/eslint-scoped-adoption.md` and
 * `.agents/memory/ai-panel-slow-warning-guard.md`).
 *
 * Local models (Ollama / LM Studio / mlx_lm.server) can take up to ~2
 * minutes per response — without wiring in `useIsLocalAiMode` from
 * `@/lib/aiConfig`, a new AI panel ships silently frozen-looking for
 * local-model users.
 */

// Path fragments that mark an endpoint as "AI-ish" in this artifact. Keep
// in sync with this artifact's actual AI routes: /api/nuclear-ai
// (NuclearAIPanel), /api/lead-on-pipe-ai (LeadOnPipeAIPanel),
// /api/nda-isotope-id (IsotopeIdAssist), /api/blog-ask (BlogAskWidget).
export const AI_ENDPOINT_PATTERNS = [
  /nuclear-ai/i,
  /lead-on-pipe-ai/i,
  /nda-isotope-id/i,
  /blog-ask/i,
];

// kojie-tools's aiConfig.ts only exposes the low-level hook (no escalating
// copy variant like guardian-qs) — keep this list in sync with
// `src/lib/aiConfig.ts`'s exports.
export const AI_MODE_HOOK_NAMES = ["useIsLocalAiMode"];

// Files (relative to `src/`, forward slashes) that call an AI-ish endpoint
// but are exempt from the slow-model warning requirement, with a reason.
// Prefer fixing the file over adding an entry here.
export const KNOWN_NON_AI_FALSE_POSITIVES = {
  "lib/aiConfig.ts": "defines the hook itself, not a call site",
};

// Only look at the URL argument of an actual `fetch(...)` /
// `safeFetchJson(...)` call — not arbitrary UI copy, comments, or docs text
// that happens to contain a word like "AI".
export const CALLEE_NAMES = ["fetch", "safeFetchJson"];
