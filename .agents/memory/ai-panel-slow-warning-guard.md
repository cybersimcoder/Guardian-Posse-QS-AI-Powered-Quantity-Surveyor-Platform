---
name: AI-panel slow-model warning guard
description: How guardian-qs, autospec, and kojie-tools each prevent new AI panels from shipping without the local-model "up to 2 min" warning, and how the static-scan guard avoids false positives.
---

Guardian-qs, autospec, and kojie-tools each branch AI loading copy on hosted vs. local model (local models can take up to ~2 minutes). New AI panels in any of these three artifacts must wire into that artifact's own `src/lib/aiConfig.ts` hook(s) (guardian-qs has `useAiLoadingMessage`/`useEscalatingAiLoadingMessage` in addition to the base `useIsLocalAiMode`; autospec and kojie-tools only expose `useIsLocalAiMode`) rather than hand-rolling a ternary.

**Why:** no ESLint infra exists workspace-wide in this monorepo, so each artifact's guard is deliberately scoped rather than shared. A hand-audit already missed one real gap historically (guardian-qs's command-log.tsx), proving manual review alone isn't reliable — hence a structural guard per artifact.

**How to apply:** each of the three artifacts (guardian-qs, autospec, kojie-tools) has its own `eslint-rules/ai-panel-shared.mjs` (endpoint keyword list + hook names + exemption map, artifact-specific) and `ai-panel-warning.mjs` (ESLint rule, same logic, imports the shared data) wired via that artifact's own `eslint.config.js` — never a shared/root config (see eslint-scoped-adoption.md). guardian-qs and autospec additionally have a vitest structural-scan test (`src/lib/__tests__/aiConfig.test.ts`) importing the same shared constants as a CI backstop; kojie-tools has no vitest infra at all, so its ESLint rule is the only guard there — don't add vitest to kojie-tools just for this. Before adding a 4th artifact's guard, check whether it has ANY AI-ish fetch call sites first (atombeam-grid, kojie-talent-scout, verified-legal-ai currently have none — no guard needed).
