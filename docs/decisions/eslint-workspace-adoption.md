# Decision: keep ESLint as a per-artifact opt-in, not a workspace-wide gate

**Status:** Decided (Task #142). **Owner:** engineering. **Date:** 2026-07-02.

## Question

Task #139 introduced ESLint for the first time in this monorepo, scoped to a
single artifact (`guardian-qs`) with a single custom rule. That deliberately
avoided the bigger, separate question: should ESLint become a standard,
enforced check across every artifact in the workspace (shared config, a real
ruleset, migrating existing code to pass it, CI wiring)? This document
answers that question.

## Decision

**Do not adopt a mandatory, workspace-wide ESLint ruleset at this time.**
Keep the per-artifact opt-in model as the standard going forward. What
*does* change as a result of this task:

1. A shared flat-config **base** (`@workspace/eslint-config`, at
   `lib/eslint-config`) now exists so an artifact that wants its own scoped
   rule doesn't re-derive parser/ignores boilerplate from scratch. It
   defines **zero rules** — it only standardizes the config plumbing.
2. A root `pnpm run lint` script (`pnpm -r --if-present run lint`) fans out
   to whichever artifacts have their own `lint` script. Today that's only
   `guardian-qs`.
3. A CI workflow (`.github/workflows/lint.yml`) runs `pnpm run lint` on
   every PR and push to `main`. Because it delegates to the root script, it
   automatically picks up any artifact that opts in later — no CI changes
   needed when the next artifact adds a `lint` script.

Nothing here forces any of the six artifacts that currently have no lint
script to add one.

## Why not adopt it now

- **Scale of unlinted code.** At the time of this decision, six of seven
  artifacts (everything except `guardian-qs`) have no ESLint config at all —
  roughly 1,100+ existing `.ts`/`.tsx` files combined (`api-server` 252,
  `guardianposse-grid` 117, `autospec` 109, `kojie-talent-scout` 106,
  `kojie-tools` 414, `verified-legal-ai` 96). Any real ruleset (even
  `eslint:recommended` or `@typescript-eslint/recommended`) would almost
  certainly surface a large number of pre-existing violations across all of
  them. Fixing those, or blanket-suppressing them, is a substantial project
  in its own right and is out of scope for a "should we adopt this" task.
- **Migration risk in a fragile, honesty-critical codebase.** Several
  products in this workspace encode careful, legally/scientifically
  load-bearing wording and behavior (see e.g.
  `.agents/memory/verification-claims-honesty.md`,
  `.agents/memory/atombeam-ai-claims-boundary.md`,
  `.agents/memory/enclave-fips-audit-posture.md`). Bulk auto-fixing lint
  violations across that surface risks silently changing behavior or wording
  that was deliberately, narrowly worded. Any migration would need to be
  done artifact-by-artifact with careful review, not as a single sweep.
- **Existing check overlap.** A meaningful share of what a generic ESLint
  ruleset would catch (structural conventions, naming rules, "this call site
  must do X") is already enforced here via bespoke vitest structural guards
  (see `.agents/memory/eslint-scoped-adoption.md`,
  `.agents/memory/local-model-json-mode-retry.md`,
  `.agents/memory/ai-panel-slow-warning-guard.md`). A blanket shared
  ruleset would duplicate some of that intent without the domain-specific
  precision those guards already have.
- **No current pain point.** Nothing in the current task backlog reports
  bugs a workspace-wide linter would have caught. The concrete lint need
  that has arisen so far (Task #139) was for one artifact-specific rule,
  and the per-artifact model already serves that well.

## Rollout plan if/when an artifact wants to opt in

This is the path for any artifact that wants its own lint script later
(whether for a custom rule like `guardian-qs`'s, or eventually a real
ruleset for that artifact specifically):

1. Add `eslint` + `@typescript-eslint/parser` as devDependencies and
   `@workspace/eslint-config` as a dependency (`workspace:*`).
2. Create `eslint.config.js` importing `baseConfig` from
   `@workspace/eslint-config` and spreading it in, then layer that
   artifact's own rules/plugins on top — see
   `artifacts/guardian-qs/eslint.config.js` for the reference shape.
3. Add a `"lint": "eslint ."` script to that artifact's `package.json`. The
   root `pnpm run lint` and the `lint.yml` CI workflow will pick it up
   automatically — no other wiring required.
4. If the artifact wants a broader ruleset (not just a single custom rule),
   expect to spend real time triaging and fixing the resulting violations
   before turning rules on as errors (start as `"warn"`, promote once clean,
   or use `--max-warnings 0` only after a clean baseline).

## Revisiting this decision

Revisit this if: (a) a recurring class of bug in this workspace would have
been caught by a standard ESLint rule (e.g. an unhandled promise, a missing
`await`, an unused/shadowed variable causing a real bug) — that's a signal
the cost of adopting that specific rule broadly is worth it — or (b) most
artifacts have independently opted into their own `eslint.config.js` anyway,
at which point unifying them into one shared ruleset is cheaper than
maintaining N slightly different ones.
