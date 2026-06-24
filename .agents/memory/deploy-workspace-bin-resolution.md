---
name: Workspace package must declare every CLI its scripts invoke
description: Why a build that works locally fails in deploy with "<tool>: command not found", and the fix.
---

# Deploy build "<tool>: command not found" = undeclared CLI in that package

Symptom: deploy BUILD phase (not promote) fails with e.g.
`sh: line 1: tsx: command not found` while building one web artifact, even though
another package (api-server) ran the same tool fine moments earlier, and the
build works locally.

Root cause: pnpm runs each workspace package's build script with only THAT
package's `node_modules/.bin` on PATH. If the package's script invokes a CLI it
does not declare as its own (dev)dependency, the bin isn't linked into its
`.bin`, so it's "command not found". Locally it still works because the tool is
hoisted/reachable from the workspace root when you run from root — that hoisting
masks the missing declaration.

Concrete case: `atombeam-grid` `build` chains `gen:exports` → `gen:oscal`
(`tsx scripts/gen-oscal.ts`) but did not list `tsx`. api-server declares
`tsx: catalog:` so its build worked; atombeam-grid's didn't.

Fix: add the tool to that package's devDependencies via the catalog
(`"tsx": "catalog:"`) and run `pnpm install --no-frozen-lockfile` to update the
committed lockfile (the deploy install is frozen — a stale lockfile fails with
"specifiers in the lockfile don't match"). Verify with the deploy-like build:
`PORT=5000 BASE_PATH=/<slug>/ pnpm --filter @workspace/<artifact> run build`.

**Why this was hidden until now:** earlier deploys ran a stale checkpoint; once
fresh code deployed, the build advanced past where it used to stop and hit this.

**Not a problem:** the vite.config `PORT`/`BASE_PATH` required-throw is the
standard artifact scaffold; the deploy sets both during build (all web artifacts
build), so a local `command run build` without those env vars throwing is a local
artifact, not a deploy bug — do not "fix" the scaffold for it.
