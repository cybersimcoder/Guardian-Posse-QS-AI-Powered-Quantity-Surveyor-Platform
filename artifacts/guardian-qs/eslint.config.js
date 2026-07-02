import tsParser from "@typescript-eslint/parser";
import aiPanelWarning from "./eslint-rules/ai-panel-warning.mjs";

/**
 * Minimal, scoped ESLint setup for guardian-qs (Task #139).
 *
 * No ESLint infra exists elsewhere in this monorepo yet — introducing it
 * workspace-wide (shared config, plugin choices, per-artifact rollout) is
 * a bigger decision left for a future task. This config is deliberately
 * narrow: it exists ONLY to surface the AI-panel slow-warning check
 * (`ai-panel-warning` rule, see eslint-rules/) in-editor and via
 * `pnpm lint`, rather than only at vitest/CI time. It does not lint
 * anything else (no style rules, no react-hooks rules, etc.) — that's
 * out of scope here.
 */
export default [
  {
    files: ["src/**/*.ts", "src/**/*.tsx"],
    ignores: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    // This config only registers the `ai-panel` plugin/rule below — it does
    // not know about (and isn't trying to enforce) any other plugin's
    // rules, such as `react-hooks/exhaustive-deps` referenced by existing
    // `eslint-disable` comments elsewhere in the codebase. Without this,
    // ESLint 9 errors on those comments ("Definition for rule ... was not
    // found") since it can't tell whether an unrecognized rule name in a
    // disable comment is stale.
    linterOptions: {
      reportUnusedDisableDirectives: "off",
    },
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
        sourceType: "module",
      },
    },
    plugins: {
      "ai-panel": { rules: { "ai-panel-warning": aiPanelWarning } },
      // Stub only: some existing files carry
      // `// eslint-disable-line react-hooks/exhaustive-deps` comments from
      // before this config existed. This config doesn't actually install
      // eslint-plugin-react-hooks or enforce its rules (out of scope for
      // Task #139) — it just registers a no-op rule under the same name so
      // ESLint 9 doesn't hard-error on those pre-existing disable comments
      // referencing an "unknown" rule.
      "react-hooks": { rules: { "exhaustive-deps": { create: () => ({}) } } },
    },
    rules: {
      "ai-panel/ai-panel-warning": "error",
    },
  },
  {
    // Mirrors KNOWN_NON_AI_FALSE_POSITIVES in eslint-rules/ai-panel-shared.mjs
    // (kept as data there for the vitest guard) — this override is what
    // actually silences the ESLint rule for the same two files.
    files: ["src/lib/aiConfig.ts"],
    rules: {
      "ai-panel/ai-panel-warning": [
        "error",
        { exempt: true /* defines the hooks themselves, not a call site */ },
      ],
    },
  },
  {
    files: ["src/lib/sparkAI.ts"],
    rules: {
      "ai-panel/ai-panel-warning": [
        "error",
        {
          exempt: true /* AI toolkit dev console talks directly to a locally-detected Ollama proxy (/__ai/chat) — inherently local, not branched hosted-vs-local */,
        },
      ],
    },
  },
];
