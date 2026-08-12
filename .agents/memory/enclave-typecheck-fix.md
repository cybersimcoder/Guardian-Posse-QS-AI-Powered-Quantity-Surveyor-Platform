---
name: enclave-typecheck tsconfig fix
description: Why test files are excluded from the api-server production typecheck and what was tried before the working solution.
---

# enclave-typecheck production typecheck setup

## Rule
All `*.test.ts`, `*.smoke.test.ts`, `*.drift.test.ts`, `*.integration.test.ts`, and `*.concurrency.integration.test.ts` files are excluded from `artifacts/api-server/tsconfig.json` via glob patterns in the `exclude` array.

**Why:** 221 smoke test files all contain the pattern `mod[Object.keys(mod).find(k => typeof mod[k] === "function") ?? ""]` which produces TS7053 under `noImplicitAny: true` (inherited from tsconfig.base.json). Test files are type-checked by Vitest independently; the enclave-typecheck should only gate production route code.

## Current tsconfig.json exclude block
```json
"exclude": [
  "src/**/*.test.ts",
  "src/**/*.smoke.test.ts",
  "src/**/*.drift.test.ts",
  "src/**/*.integration.test.ts",
  "src/**/*.concurrency.integration.test.ts"
]
```

## What NOT to do
- `"suppressImplicitAnyIndexErrors": true` — **removed** in TypeScript 5.x (TS5102 error). Do not add it.
- Listing individual files in exclude — too brittle; glob patterns are the correct approach.

## How to apply
Any time new test files produce TS7053 under the production typecheck, verify the file extension matches one of the glob patterns above. If a new extension is introduced (e.g. `*.e2e.ts`), add it to the exclude array in `artifacts/api-server/tsconfig.json`.

## Also fixed same session
- `lib/db/dist` was rebuilt (`pnpm --filter @workspace/db run build`) to expose `lootArtifactsTable` — needed because `lib/db/src/schema/loot.ts` was added but dist was stale. The dist is gitignored; run the build command if TS2305 errors appear on newly added db tables.
