---
name: esbuild ESM bundling defeats the listen-first bootstrap
description: Why api-server deploy failed "required port was never opened" despite a correct bind-first index.ts, and the build-level fix.
---

`artifacts/api-server/src/index.ts` is a deliberate bootstrap: it eager-imports
ONLY `node:http`, binds the port (`server.listen(PORT, "0.0.0.0")`), and only then
dynamically `import()`s the heavy app graph — so the autoscale startup probe always
finds the port open. That guarantee is correct in SOURCE but was silently destroyed
by the BUILD.

`build.ts` bundled with esbuild `format:"esm"` into a single `outfile`. In ESM, an
`import` statement for an EXTERNAL package cannot be deferred — esbuild must hoist it
to the top of the output module. So every transitive external of the *dynamically*
imported app (`sharp` (native), `mssql`, `mysql2`, `imapflow`, `mailparser`,
`mammoth`, `pdf-parse`, `docx`, `exceljs`, `@google-cloud/storage`, `@google/genai`,
`twilio`, `@clerk/express`, …) became an EAGER top-level import of `dist/index.mjs`.
Node evaluated all of them — including slow native init — BEFORE `listen()` ran. On a
cold autoscale instance this blew past the port-open timeout → deploy fails with
"a port configuration was specified but the required port was never opened"
(`detected=0`, `seccompDetected=0`), and the router returns 500 on the service paths
because it has no upstream. Reproduces as "works in dev / local, still fails in prod."

**Fix:** build with `splitting: true` + `outdir` (+ `outExtension {".js":".mjs"}`)
instead of a single `outfile`. esbuild then emits a tiny entry `dist/index.mjs`
(~4.5KB) whose only eager bare import is `node:http`, and pushes the app graph + its
external imports into lazy chunks (`app-*.mjs`, `chunk-*.mjs`) loaded only when the
dynamic `import()` runs — after the port is open. Run command (`node dist/index.mjs`)
is unchanged.
**Why:** the bind-first source pattern is necessary but NOT sufficient; the bundler
can re-hoist the deferred imports. Verify at the artifact, not the source.
**How to apply:** after any change to `build.ts`/esbuild config, assert the built
entry's only eager bare-package import is a node builtin:
`grep -oE 'import[^"]*"[^"./][^"]*"' dist/index.mjs | grep -oE '"[^"]*"$' | sort -u`
should print just `"node:http"`. Do NOT try to validate by running the full bundle on
this box — the app's schedulers + seeds saturate it and SIGKILL the shell; rely on the
structural grep + `node --check` on the chunks instead.
