import tsParser from "@typescript-eslint/parser";
import aiPanelWarning from "./eslint-rules/ai-panel-warning.mjs";

/**
 * Minimal, scoped ESLint setup for kojie-tools (Task #141, mirroring
 * guardian-qs's Task #139 setup — see
 * `.agents/memory/eslint-scoped-adoption.md`).
 *
 * No workspace-wide ESLint infra exists — introducing it everywhere at
 * once is a bigger separate decision. This config is deliberately narrow:
 * it exists ONLY to surface the AI-panel slow-warning check
 * (`ai-panel-warning` rule, see eslint-rules/) in-editor and via
 * `pnpm lint`. It does not lint anything else (no style rules, no
 * react-hooks rules, etc.). kojie-tools has no vitest infra (unlike
 * guardian-qs/autospec), so this ESLint rule is the only backstop here —
 * there is no companion CI vitest guard.
 */
export default [
  {
    files: ["src/**/*.ts", "src/**/*.tsx"],
    ignores: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    // Some existing files may carry `// eslint-disable-line
    // some-plugin/some-rule` comments from before this config existed.
    // Without a stub for unrecognized plugins referenced in those
    // comments, ESLint 9 hard-errors ("Definition for rule ... was not
    // found") rather than just warning about an unused directive.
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
      "react-hooks": { rules: { "exhaustive-deps": { create: () => ({}) } } },
    },
    rules: {
      "ai-panel/ai-panel-warning": "error",
    },
  },
  {
    // Mirrors KNOWN_NON_AI_FALSE_POSITIVES in
    // eslint-rules/ai-panel-shared.mjs — this override is what actually
    // silences the ESLint rule for the same file.
    files: ["src/lib/aiConfig.ts"],
    rules: {
      "ai-panel/ai-panel-warning": [
        "error",
        { exempt: true /* defines the hook itself, not a call site */ },
      ],
    },
  },
];
