---
name: ESLint scoped per-artifact adoption
description: How guardian-qs got its first ESLint config, and ESLint 9 flat-config gotchas hit along the way.
---

Introducing ESLint into this monorepo for the first time was scoped to a single artifact
(guardian-qs) rather than the whole workspace, because a monorepo-wide rollout (shared
config, plugin choices, per-artifact adoption order) is a bigger separate decision. The
config only enforces the one custom rule it was built for — it does not add style/react
rules — so it can't be mistaken for a general lint setup other artifacts inherit.

**Why:** a workspace-wide ESLint config is a larger commitment (config location, which
rulesets, migrating every artifact's existing code to pass) than a single targeted
in-editor check needed. Scoping to one `eslint.config.js` inside the artifact avoids that
decision while still getting the in-editor/`pnpm lint` win for that artifact.

**How to apply:** if another artifact wants its own lint rule later, give it its own
`eslint.config.js` (own scope, own package.json `lint` script) rather than reaching for a
shared root config — until/unless a monorepo-wide ESLint adoption task is explicitly done.

## ESLint 9 flat-config gotcha: unrecognized rule in a disable comment is a hard error

If existing code has `// eslint-disable-line some-plugin/some-rule` comments and your new
flat config doesn't register `some-plugin`, ESLint 9 doesn't just warn "unused directive"
— it throws `Definition for rule 'some-plugin/some-rule' was not found` as an **error**,
even with `linterOptions.reportUnusedDisableDirectives: "off"`. That setting only affects
directives ESLint recognizes as clean; it does not suppress the "unknown rule" error.

**Fix:** register a no-op stub plugin/rule under the same name (`{ rules: { "some-rule":
{ create: () => ({}) } } }`) purely so ESLint recognizes the identifier — this does not
enable or enforce that plugin's actual behavior, it just stops pre-existing disable
comments from breaking an unrelated new lint config.

## Keeping a vitest structural guard and an ESLint rule in sync

When promoting a vitest-based structural/static-scan guard (see
`local-model-json-mode-retry.md`, `ai-panel-slow-warning-guard.md`) to a real ESLint rule,
extract the shared keyword lists / exemption maps into one plain `.mjs` data module that
both the vitest test and the ESLint rule import. Otherwise the two checks drift silently
and only one of them gets updated when the endpoint-naming convention changes.
