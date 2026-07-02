---
name: ESLint workspace-wide adoption decision
description: Why this monorepo declined mandatory workspace-wide ESLint and what the opt-in path looks like instead.
---

Decision (see `docs/decisions/eslint-workspace-adoption.md` for full rationale):
keep ESLint as a per-artifact opt-in, not a mandatory workspace-wide gate.
Six of seven artifacts had zero lint infra and ~1,100+ un-linted `.ts`/`.tsx`
files combined at decision time; a real ruleset would surface a large
migration project, and bulk auto-fixing risks silently altering
legally/scientifically load-bearing wording this codebase depends on (see
`verification-claims-honesty.md`, `atombeam-ai-claims-boundary.md`). A lot of
what a generic ruleset would catch already has bespoke vitest structural
guards with domain-specific precision instead.

**Why this matters for future work:** don't add a root/shared ESLint
ruleset or make lint mandatory in CI for all artifacts without redoing this
cost/benefit — the rationale doc has explicit revisit triggers (a recurring
bug class a standard rule would've caught, or most artifacts independently
opting in anyway).

**What changed as a result:** a shared flat-config plumbing package,
`@workspace/eslint-config` (`lib/eslint-config`), exists so an artifact
opting into its own scoped rule doesn't re-derive parser/ignores boilerplate.
It defines zero rules itself. `guardian-qs`'s `eslint.config.js` was
refactored to build on it (`@typescript-eslint/parser` needed to be a real
dependency of the shared package, not just a peerDependency, or ESLint's
ESM resolution can't find it from inside `lib/eslint-config`). A root
`pnpm run lint` (`pnpm -r --if-present run lint`) and
`.github/workflows/lint.yml` now exist — they fan out to whichever artifacts
have their own `lint` script, so a new artifact opting in needs zero CI
changes.

**How to apply:** when an artifact wants its own ESLint rule, follow the
guardian-qs pattern — import `baseConfig` from `@workspace/eslint-config`,
add a `lint` script, done. Do not propose migrating an *existing* artifact's
whole codebase onto a real ruleset without scoping that as its own task
(expect real per-file fixups, not just config wiring).
