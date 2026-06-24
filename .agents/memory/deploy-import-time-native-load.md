---
name: Import-time native loads in the app graph break the listen-first deploy
description: Why api-server deployed but 503'd forever (app never loaded) even after the port-bind fix, and the rule that prevents it.
---

After the index.ts "bind port first, then dynamic import the app" bootstrap +
esbuild code-splitting fix made the PORT open (`detected=1`,
`Server listening … (bootstrap; loading app…)`), the deploy STILL failed: every
declared health path (`/api`, `/api/voice/stream`) returned **503 for ~83s** until
the promote gate gave up (100 attempts). No `App fully loaded` and no `[boot] FATAL`
appeared in the deployment logs — because the FATAL goes to **stderr**, which the
deployment log capture omits (only stdout like the "listening" line shows). So the
signature of "app graph threw at import" is: port open, permanent 503, neither the
success nor the error line in logs.

Root cause: a route module in the app graph did a **module-top-level** load of a
package with a heavy/native import-time side effect. Specifically `routes/documents.ts`
ran `createRequire(import.meta.url)("pdf-parse")` at top level, and **pdf-parse v2**
imports `@napi-rs/canvas` (a native addon) and assigns `global.DOMMatrix/Path2D/
ImageData` at ITS top level. Under `tsx` in dev this resolved fine; under the bundled
prod runtime it threw/stalled during `import("./app.js")`, so the app never finished
loading and bootState stayed failed → 503 forever.

**Rule:** the deferred app graph (everything reachable from `app.ts`) must have NO
import-time work that can throw or block — especially native addons (`pdf-parse` v2 /
`@napi-rs/canvas`, `sharp`, `canvas`), network/DB connects, or fs reads. Load such
packages **lazily inside the handler** (dynamic `import()` or a memoized
`createRequire` getter), matching the existing lazy pattern in `recruiting.ts` /
`recruiter-selection.ts` / `photos.ts`.
**Why:** binding the port first only helps if the subsequent app import actually
completes; an import-time throw there is invisible (stderr) and indistinguishable from
a hang — it just 503s out the deploy.
**How to apply:** when a deploy opens the port but 503s with no "app loaded"/no error,
suspect an import-time throw in the app graph; grep for top-level `require(`/`import`
of native or IO-touching packages and make them lazy. Verify the built app chunk
references the package only INSIDE functions, and that its native transitive (e.g.
`@napi-rs/canvas`) is absent from the chunk's eager top level.
