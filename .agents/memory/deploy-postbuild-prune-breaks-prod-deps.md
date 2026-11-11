---
name: Deploy postBuild prune wipes workspace prod deps
description: Why `pnpm prune --prod` in the root .replit deployment postBuild makes every autoscale deploy fail at promote, and the proven fix.
---

# `pnpm prune --prod` in deploy postBuild kills the api-server runtime

Symptom: every publish "fails" with build SUCCEEDING (image pushed, `Pushed image
manifest`, `Creating Autoscale service` is the last build-log line) but promote
never goes healthy. Runtime logs may show nothing ("No deployment logs found")
because the container fails the startup probe before/at app-graph load.

Root cause: the root `[deployment.postBuild]` hook ran
`pnpm prune --prod` (with `CI=true`). In this pnpm workspace that removes the
**resolution symlinks for ALL of api-server's externalized production deps**
(`pg`, `sharp`, `mssql`, `mysql2`, `imapflow`, `twilio`, `@google-cloud/storage`,
`@clerk/express`, `pdf-parse`, …). The `.pnpm/<pkg>@ver` store dirs survive, but
`node_modules/<pkg>` and `artifacts/api-server/node_modules/<pkg>` are gone. The
esbuild bundle keeps these as `external`, so at runtime the first external import
(`pg`, during DB init) throws `ERR_MODULE_NOT_FOUND` → app graph load FATAL →
`/api/healthz` returns 503 forever → autoscale promote fails. Allowlisted
(bundled) deps like express/drizzle/ws work fine, which is why it crashes
specifically on the first *external*.

**Why local "boot clean" checks miss it:** dev/main node_modules is complete, so
the bundle boots fine. The breakage only appears AFTER prune. To reproduce
locally: build, then `CI=true pnpm prune --prod`, then run the bundle with a
stripped env (`env -i PORT=… node artifacts/api-server/dist/index.mjs`) and curl
`/api/healthz` → 503 + the ERR_MODULE_NOT_FOUND. Restore with `CI=true pnpm install`.

## Fix
Replace `pnpm prune --prod` with the canonical prod-only install, which removes
devDeps (vite/esbuild/tsx/typescript/prettier/vitest) but KEEPS every production
dep resolvable:
```
[deployment.postBuild]
args = ["bash", "-lc", "pnpm install --prod --frozen-lockfile --filter @workspace/api-server...; rm -rf attached_assets; pnpm store prune || true"]
env = { "CI" = "true" }
```
Verified: after `CI=true pnpm install --prod --frozen-lockfile`, all externals
resolve and the bundle boots with `/api/healthz`, `/api`, `/api/voice/stream` → 200.

**Why:** `pnpm prune --prod` is unsafe for workspace-member prod deps here;
`pnpm install --prod` is the supported way to get a prod-only tree.

Removing one large system dependency does not establish that the complete
deployment image fits its limit; verify the subsequent image-packaging result.

## Generated workspace payloads also count toward the image limit

The publishing image can include large generated, gitignored workspace directories.
Electron caches, local pnpm state, and unpacked desktop release staging trees pushed
an otherwise successful image over 8 GiB.

**Why:** `.gitignore` is not a sufficient deployment-size boundary; local build
state can still reach the Repl image layer.

**How to apply:** clean `.cache`, `.local`, attachments, and unpacked desktop staging
trees in `postBuild`. Preserve the final platform archives when API manifests or
download/install flows reference them; deleting the whole release directory fixes
image size by breaking production delivery.

Apply `.replit` changes through the platform's schema-validated replacement callback,
not a direct file edit. The current replacement callback is
`verifyAndReplaceDotReplit({ tempFilePath })`, using an absolute workspace temp path.
Production dependency installation must fail visibly.

Volatile cache cleanup may retry transient directory races and warn only if
an active `.cache` writer still causes ENOTEMPTY after bounded retries. Other
cleanup errors remain fatal; final archives and staged runtime dependencies stay protected.

**Why:** Concurrent cache writes can abort an otherwise successful build during
image-size cleanup. A remaining volatile cache entry is not a failed application
build, but ignoring all cleanup errors would hide permissions, I/O or image-size problems.

**How to apply:** Preserve required cleanup and staging failure boundaries. Check
the subsequent image-size and promotion results; cleanup success or a warning
does not establish publishing success.

## Root build-tree removal requires independent production custody

The root development dependency tree may be removed from the deployment copy
only after production dependency staging succeeds and its links are verified
independent of that root tree. Never apply this cleanup to the working workspace.

**Why:** Retaining both development and staged production dependencies can exceed
the image limit, but deleting shared workspace dependencies before isolating the
production tree reproduces the original missing-module startup failure.

**How to apply:** Preserve fail-closed staging before cleanup. Legacy pnpm deploy
can leave a package self-reference pointing at its source; normalize that exact
self-reference to the destination package rather than permitting arbitrary
outgoing or absolute links. Verify runtime imports in an isolated package, and
preserve OCR tools and final customer delivery media.
