import { baseConfig } from "@workspace/eslint-config";
import aiPanelWarning from "./eslint-rules/ai-panel-warning.mjs";

/**
 * Minimal, scoped ESLint setup for guardian-qs (Task #139).
 *
 * Workspace-wide ESLint adoption was evaluated separately (Task #142) and
 * declined for now — see `docs/decisions/eslint-workspace-adoption.md`.
 * This config remains deliberately narrow to guardian-qs: it exists ONLY to
 * surface the AI-panel slow-warning check (`ai-panel-warning` rule, see
 * eslint-rules/) in-editor and via `pnpm lint`, rather than only at
 * vitest/CI time. It does not lint anything else (no style rules, no
 * react-hooks rules, etc.) — that's out of scope here. The flat-config
 * boilerplate (parser wiring, ignores) comes from the shared
 * `@workspace/eslint-config` base so other artifacts that opt into their
 * own scoped rule later don't have to re-derive it.
 */
export default [
  {
    ...baseConfig()[0],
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
