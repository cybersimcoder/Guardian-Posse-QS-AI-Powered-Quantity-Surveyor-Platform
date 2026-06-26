---
name: lib/db declaration staleness vs tsx runtime
description: Editing a @workspace/db schema export compiles & runs fine under tsx but fails api-server `tsc` with TS2305 "no exported member" until lib/db's dist .d.ts is rebuilt.
---

# @workspace/db: rebuild dist after adding a schema export

`lib/db/package.json` `exports["."]` points at `./src/index.ts`, so the **runtime**
(tsx) reads source and sees a new export immediately — boot succeeds, the table works.
But api-server's `tsc` resolves `@workspace/db` through TypeScript **project references**,
which read lib/db's *built declarations* (`lib/db/dist/**/*.d.ts`). Those are stale until
rebuilt, so `tsc` fails with e.g. `TS2305: Module '"@workspace/db"' has no exported
member 'otpCodesTable'` even though the app runs fine.

**Fix:** after adding/renaming an export in `lib/db/src/**`, run
`pnpm --filter @workspace/db run build` (it's `tsc -b`) to regenerate `lib/db/dist`.

**Why:** runtime and typecheck resolve `@workspace/db` through *different* paths (source
vs built `.d.ts`), so a green dev server hides a red typecheck.

**How to apply:** treat a lib/db schema edit as a two-step change — edit source, then
rebuild lib/db — before trusting `enclave-typecheck` / any api-server `tsc`. lib/db is
small (not a web artifact), so this build is fast and safe (unlike heavy `tsc -b` on a
web artifact).
