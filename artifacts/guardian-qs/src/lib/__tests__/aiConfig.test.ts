import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join } from "node:path";
import {
  AI_ENDPOINT_PATTERNS,
  AI_MODE_HOOK_NAMES,
  KNOWN_NON_AI_FALSE_POSITIVES,
} from "../../../eslint-rules/ai-panel-shared.mjs";

/**
 * Structural guard: any file that fetches an AI-ish endpoint must also wire
 * in the local-model slow-warning mechanism (`useIsLocalAiMode`,
 * `useAiLoadingMessage`, or `useEscalatingAiLoadingMessage` from
 * `@/lib/aiConfig`). Local models (Ollama / LM Studio / mlx_lm.server) can
 * take up to ~2 minutes per response — without this wiring, a new AI panel
 * ships silently frozen-looking for local-model users.
 *
 * As of Task #139 this same check also runs as a real ESLint rule
 * (`../../../eslint-rules/ai-panel-warning.mjs`, wired in via
 * `eslint.config.js`) so it surfaces in-editor at edit time, not just in
 * CI. Both this test and the ESLint rule import their keyword list from
 * `../../../eslint-rules/ai-panel-shared.mjs` so they can't drift apart —
 * this test remains as a CI backstop (and to sanity-check the scan logic
 * itself) even though the ESLint rule is now the primary, faster-feedback
 * mechanism.
 *
 * This scan is intentionally blunt (path-based, not a real
 * AST/call-graph analysis across files) so it can produce false positives
 * on genuinely-unrelated endpoints that merely match the keyword list. If
 * that happens, either rename the endpoint to not look AI-ish, or add it
 * to `KNOWN_NON_AI_FALSE_POSITIVES` in `ai-panel-shared.mjs` (and mirror
 * the exemption as an override in `eslint.config.js`) with a comment
 * explaining why it's exempt — do NOT loosen the keyword list itself,
 * since that's what keeps this guard meaningful.
 */

const SRC_DIR = resolve(import.meta.dirname, "../..");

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
