import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join } from "node:path";

/**
 * Structural guard: any file that fetches an AI-ish endpoint must also wire
 * in the local-model slow-warning mechanism (`useIsLocalAiMode`,
 * `useAiLoadingMessage`, or `useEscalatingAiLoadingMessage` from
 * `@/lib/aiConfig`). Local models (Ollama / LM Studio / mlx_lm.server) can
 * take up to ~2 minutes per response — without this wiring, a new AI panel
 * ships silently frozen-looking for local-model users, and the only way to
 * catch it is a manual audit (see Task #136).
 *
 * This test is a stand-in for a proper ESLint rule (no ESLint infra exists
 * in this monorepo yet) — it's intentionally a blunt, path-based static
 * scan rather than a real AST/call-graph analysis, so it can produce false
 * positives on genuinely-unrelated endpoints that merely match the
 * keyword list. If that happens, either rename the endpoint to not look
 * AI-ish, or add it to `KNOWN_NON_AI_FALSE_POSITIVES` with a comment
 * explaining why it's exempt — do NOT loosen the keyword list itself,
 * since that's what keeps this guard meaningful.
 */

const SRC_DIR = resolve(import.meta.dirname, "../..");

// Path fragments that mark an endpoint as "AI-ish" — i.e. backed by an LLM
// call that can be slow on a local model. Keep in sync with the actual
// AI routes on the API server (document-assist, projects/ai-assist,
// projects/:id/claims/ai-assist, marssim/ai-assist, qs/ask,
// schedules/:id/ask, projects/:id/quick-ask, command-log/:id/ask-agent,
// projects/:id/page-intelligence, chat).
const AI_ENDPOINT_PATTERNS = [
  /ai-assist/i,
  /ask-agent/i,
  /page-intelligence/i,
  /quick-ask/i,
  /document-assist/i,
  /\/api\/qs\/ask\b/,
  /schedules\/[^"'`]*\/ask\b/,
  /\/api\/chat\b/,
];

const AI_MODE_HOOK_NAMES = [
  "useIsLocalAiMode",
  "useAiLoadingMessage",
  "useEscalatingAiLoadingMessage",
];

// Files that call an AI-ish endpoint but are exempt from the slow-model
// warning requirement, with a reason. Prefer fixing the file over adding
// an entry here.
const KNOWN_NON_AI_FALSE_POSITIVES: Record<string, string> = {
  "lib/aiConfig.ts": "defines the hooks themselves, not a call site",
  "lib/sparkAI.ts":
    "AI toolkit dev console talks directly to a locally-detected Ollama proxy (/__ai/chat) — inherently local, not branched hosted-vs-local",
};

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === "__tests__" || entry.startsWith(".")) continue;
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      walk(full, out);
    } else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

function stripCommentsAndStrings(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

// Only look at the URL argument of an actual `fetch(...)` /
// `safeFetchJson(...)` call — not arbitrary UI copy, comments, or docs text
// that happens to contain a word like "chat" or "AI-Assisted".
const CALL_URL_PATTERN = /(?:\bfetch|\bsafeFetchJson)\s*(?:<[^>()]*>)?\s*\(\s*(`[^`]*`|"[^"]*"|'[^']*')/g;

function extractFetchUrls(src: string): string[] {
  const urls: string[] = [];
  let match: RegExpExecArray | null;
  CALL_URL_PATTERN.lastIndex = 0;
  while ((match = CALL_URL_PATTERN.exec(src))) {
    urls.push(match[1]);
  }
  return urls;
}

describe("AI panels wire in the slow-model warning", () => {
  const files = walk(SRC_DIR);

  it("every AI-ish fetch call site also references an aiConfig mode hook", () => {
    const offenders: string[] = [];

    for (const file of files) {
      const relPath = file.slice(SRC_DIR.length + 1);
      const raw = readFileSync(file, "utf-8");
      const codeOnly = stripCommentsAndStrings(raw);

      const urls = extractFetchUrls(codeOnly);
      const hasAiEndpoint = urls.some((url) => AI_ENDPOINT_PATTERNS.some((p) => p.test(url)));
      if (!hasAiEndpoint) continue;

      if (KNOWN_NON_AI_FALSE_POSITIVES[relPath]) continue;

      const hasModeHook = AI_MODE_HOOK_NAMES.some((name) => codeOnly.includes(name));
      if (!hasModeHook) {
        offenders.push(relPath);
      }
    }

    expect(
      offenders,
      `The following files call an AI-ish endpoint but never reference ` +
        `useIsLocalAiMode/useAiLoadingMessage/useEscalatingAiLoadingMessage ` +
        `from @/lib/aiConfig, so local-model users won't see the ` +
        `"this can take up to 2 minutes" warning:\n  ${offenders.join("\n  ")}\n` +
        `Wire in one of those hooks, or add a justified exemption to ` +
        `KNOWN_NON_AI_FALSE_POSITIVES in this test.`,
    ).toEqual([]);
  });

  it("sanity check: the scan actually finds at least one known AI call site", () => {
    // Guards against the walker/regexes silently matching nothing (e.g. a
    // path or endpoint-naming change) and this test suite passing
    // vacuously without ever exercising the real assertion above.
    const matched = files.filter((f) => {
      const urls = extractFetchUrls(stripCommentsAndStrings(readFileSync(f, "utf-8")));
      return urls.some((url) => AI_ENDPOINT_PATTERNS.some((p) => p.test(url)));
    });
    expect(matched.length).toBeGreaterThan(0);
  });
});
