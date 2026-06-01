---
name: api-zod orval value/type export collision
description: Why the api-zod barrel can break the publish build with TS2308, and how to resolve it.
---

# api-zod barrel re-export ambiguity (TS2308)

orval (zod client) emits some query-param shapes **twice**: as a zod schema
**value** (`export const X = zod.object(...)`) in `lib/api-zod/src/generated/api.ts`,
and as a **TS type** (`export type X = {...}`) in `lib/api-zod/src/generated/types/`.
The hand-written barrel `lib/api-zod/src/index.ts` does `export *` from both
generated modules. When the same name lives in both, `export *` makes it an
**ambiguous re-export** → `error TS2308`. This breaks `tsc --build`
(root script `typecheck:libs`), which is part of the root `pnpm run build`, so it
**fails the publish/deploy build** even though dev workflows (vite, no full tsc
project build) run fine.

**Symptoms:** publish fails; `pnpm run build` at repo root dies in `typecheck:libs`
with `TS2308 Module "./generated/api" has already exported a member named '<Name>'`.
Currently the collisions are `ListMeasurementsParams` and `ListPhotosParams`.

**Fix (in the hand-written barrel, not generated files):** add an explicit
re-export of the colliding names so it takes precedence over the two `export *`
and the zod schema **value** wins (the type stays reachable via `z.infer`):

```ts
export * from "./generated/api";
export * from "./generated/types";
export { ListMeasurementsParams, ListPhotosParams } from "./generated/api";
```

**Why this recurs:** every time orval codegen adds a new endpoint with query
params, a new value/type name pair appears and the barrel can collide again.
`lib/api-spec/orval.config.ts` cleans only the `generated/` dir, so `src/index.ts`
is safe to edit, but it must be updated whenever a new param collision appears.
`lib/api-client-react` does NOT hit this — it keeps types in `api.schemas.ts` and
imports them, so only `api-zod` needs the explicit disambiguation.

**How to apply:** if a publish build fails in `typecheck:libs` with TS2308 on
`api-zod`, add the newly-colliding name(s) to the explicit re-export line.
