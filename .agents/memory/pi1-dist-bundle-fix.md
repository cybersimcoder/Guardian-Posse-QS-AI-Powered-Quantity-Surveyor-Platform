---
name: Pi1 dist-bundle route fix
description: Root cause and permanent fix for Phase 6a "bundle integrity check failed" on Pi installer
---

## Root Cause (three-layer problem)

### Layer 1 — stale compiled dist
The API server runs from `dist/index.mjs` (esbuild output). Publishing ships whatever `dist/` is
in the workspace at publish time. If `dist/` is older than `src/routes/kojie-hub.ts`, ALL
TypeScript changes are invisible to production.

**Fix: always run `pnpm --filter @workspace/api-server run build` immediately before publishing.**
Verify with:
```
stat -c "%y" artifacts/api-server/dist/index.mjs artifacts/api-server/src/routes/kojie-hub.ts
```

### Layer 2 — streaming tar to response (original streaming bug)
`proc.stdout.pipe(res)` committed HTTP 200 on the first byte. Truncated responses returned
HTTP 200 — `curl -fsSL` exits 0 — `gzip -t` failed. Phase 6a error.

### Layer 3 — __dirnameHub path mismatch in compiled dist (THE ACTUAL PRODUCTION BUG)
`import.meta.url` resolves differently in dev vs compiled builds:
- **Dev (tsx):** chunk is `src/routes/kojie-hub.ts` → `__dirnameHub` = `…/src/routes/`
  → workspace root = `../../../../` (4 levels up) ✓
- **Prod (compiled):** chunk is `dist/app-<hash>.mjs` → `__dirnameHub` = `…/dist/`
  → workspace root = `../../../../` goes ONE LEVEL TOO HIGH → `dist/index.mjs not found`
  → bundle build fails with 503 → GCP load balancer serves 200 HTML fallback page
  → Pi installer sees 28,719 bytes HTML, size check catches it, retries 3× → Phase 6a FAIL

**Fix:** use `process.cwd()` instead of `__dirnameHub`. CWD is always `artifacts/api-server/`
in both dev (`tsx ./src/index.ts`) and prod (`node dist/index.mjs`).

```ts
const _WORKSPACE_ROOT  = path.resolve(process.cwd(), "../..");
const _PI_BUNDLE_CACHE = path.join(_WORKSPACE_ROOT, ".pi-bundle-cache.tar.gz");
// ...
const workspaceRoot = _WORKSPACE_ROOT; // in _buildPiBundle()
```

## Permanent Fix (bundle route)

### Cache singleton with `process.cwd()` workspace root
1. `_buildPiBundle()` — writes tar to `<path>.tmp`, atomic `rename` to `_PI_BUNDLE_CACHE`
   = `<workspace-root>/.pi-bundle-cache.tar.gz`. Includes 1 MB sanity floor.
2. `_getPiBundle()` — checks cache first (returns immediately if valid). Deduplicates
   concurrent requests behind one Promise. Resets `_piBundleBuild = null` on failure.
3. Pre-warm at module load using `_WORKSPACE_ROOT` (not `__dirnameHub`).
4. Route sets `Content-Length` — curl detects truncation as CURLE_PARTIAL_FILE (exit 18).

### Installer script (pi1Script template)
Phase 6 retry loop (MAX_TRIES=3, 10 s between attempts):
- Downloads to `/tmp/gp-bundle-$$.tar.gz` (temp) — never overwrites good file with partial
- Checks: curl exit code + file size (> 5 MB) + `gzip -t` — retries on any failure

## GCP 200-HTML fallback behavior
When the API server returns 5xx, Replit's GCP load balancer may serve a 200 HTML fallback
page (~28,719 bytes) instead of forwarding the error. The Pi installer's size floor (5 MB)
catches this and retries — but after 3 retries it fails. This is the observable symptom of
any bundle-build error in production.

## Pre-publish checklist
1. `pnpm --filter @workspace/api-server run build`
2. Verify dist mtime is AFTER kojie-hub.ts mtime
3. Optionally rebuild `.pi-bundle-cache.tar.gz` (auto-rebuilds on startup if missing)
4. Publish
