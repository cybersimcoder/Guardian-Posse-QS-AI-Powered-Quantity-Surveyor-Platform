/**
 * Single source of truth for the "AI panels must wire in the slow-model
 * warning" check (Task #136 / #139). Both the ESLint rule
 * (`ai-panel-warning.mjs`, in-editor + `pnpm lint`) and the vitest guard
 * (`src/lib/__tests__/aiConfig.test.ts`, CI backstop) import these
 * constants so they can never drift apart.
 *
 * Local models (Ollama / LM Studio / mlx_lm.server) can take up to ~2
 * minutes per response — without wiring in one of the AI_MODE_HOOK_NAMES
 * hooks from `@/lib/aiConfig`, a new AI panel ships silently
 * frozen-looking for local-model users.
 */

// Path fragments that mark an endpoint as "AI-ish" — i.e. backed by an LLM
// call that can be slow on a local model. Keep in sync with the actual
// AI routes on the API server (document-assist, projects/ai-assist,
// projects/:id/claims/ai-assist, marssim/ai-assist, qs/ask,
// schedules/:id/ask, projects/:id/quick-ask, command-log/:id/ask-agent,
// projects/:id/page-intelligence, chat).
export const AI_ENDPOINT_PATTERNS = [
  /ai-assist/i,
  /ask-agent/i,
  /page-intelligence/i,
  /quick-ask/i,
  /document-assist/i,
  /\/api\/qs\/ask\b/,
  /schedules\/[^"'`]*\/ask\b/,
  /\/api\/chat\b/,
];

export const AI_MODE_HOOK_NAMES = [
  "useIsLocalAiMode",
  "useAiLoadingMessage",
  "useEscalatingAiLoadingMessage",
];

// Files (relative to `src/`, forward slashes) that call an AI-ish endpoint
// but are exempt from the slow-model warning requirement, with a reason.
// Prefer fixing the file over adding an entry here.
export const KNOWN_NON_AI_FALSE_POSITIVES = {
  "lib/aiConfig.ts": "defines the hooks themselves, not a call site",
  "lib/sparkAI.ts":
    "AI toolkit dev console talks directly to a locally-detected Ollama proxy (/__ai/chat) — inherently local, not branched hosted-vs-local",
  "pages/LootCaptures.tsx":
    "calls /api/loot-captures (a CRUD endpoint, not an AI inference endpoint) — no slow-model warning needed",
};

// Only look at the URL argument of an actual `fetch(...)` /
// `safeFetchJson(...)` call — not arbitrary UI copy, comments, or docs text
// that happens to contain a word like "chat" or "AI-Assisted".
export const CALLEE_NAMES = ["fetch", "safeFetchJson"];
