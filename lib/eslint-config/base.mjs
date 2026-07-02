import tsParser from "@typescript-eslint/parser";

/**
 * Shared ESLint flat-config base for this monorepo.
 *
 * Workspace-wide ESLint adoption (a shared ruleset enforced across every
 * artifact) was evaluated and declined for now — see
 * `docs/decisions/eslint-workspace-adoption.md` for the full rationale.
 * The short version: most artifacts have never been linted, migrating them
 * to pass a real ruleset is a large, risky effort on its own, and this
 * codebase already leans on bespoke vitest structural guards for a lot of
 * what ESLint would otherwise check (see
 * `.agents/memory/eslint-scoped-adoption.md`).
 *
 * What this package DOES standardize is the flat-config boilerplate, so an
 * artifact that wants its OWN scoped ESLint rule (as guardian-qs did for
 * Task #139) doesn't have to re-derive parser wiring/ignores from scratch or
 * risk configuring it inconsistently from the next artifact that opts in.
 * It intentionally defines zero rules — every rule an artifact enforces is
 * still that artifact's own explicit, scoped choice.
 *
 * Usage in an artifact's `eslint.config.js`:
 *
 *   import { baseConfig } from "@workspace/eslint-config";
 *   import myRule from "./eslint-rules/my-rule.mjs";
 *
 *   export default [
 *     ...baseConfig(),
 *     {
 *       files: ["src/**\/*.ts", "src/**\/*.tsx"],
 *       plugins: { "my-plugin": { rules: { "my-rule": myRule } } },
 *       rules: { "my-plugin/my-rule": "error" },
 *     },
 *   ];
 */
export function baseConfig({
  files = ["src/**/*.ts", "src/**/*.tsx"],
  ignores = ["src/**/*.test.ts", "src/**/*.test.tsx"],
} = {}) {
  return [
    {
      files,
      ignores,
      // Existing source predates ESLint entirely in most artifacts, so
      // pre-existing `eslint-disable` comments referencing rules/plugins a
      // new scoped config doesn't register would otherwise hard-error under
      // ESLint 9 ("Definition for rule '...' was not found"). Each artifact
      // is still responsible for stubbing any specific rule names its own
      // codebase needs to tolerate (see guardian-qs's `react-hooks` stub).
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
    },
  ];
}

export default baseConfig;
