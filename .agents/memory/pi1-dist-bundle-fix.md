---
name: Pi1 dist-bundle route fix
description: Root cause and permanent fix for Phase 6a "bundle integrity check failed" on Pi installer
---

## Root Cause (two-layer problem)

### Layer 1 — stale compiled dist (the real culprit)
The API server runs from a compiled `dist/index.mjs` (esbuild output). Publishing ships
whatever `dist/` is in the workspace at publish time. When `dist/index.mjs` is older than
`src/routes/kojie-hub.ts`, ALL TypeScript changes (installer template, bundle route, etc.)
are invisible to production. The symptom: script size unchanged after publish.

**Fix: always run `pnpm --filter @workspace/api-server run build` BEFORE publishing.**
The dist mtime must be newer than kojie-hub.ts. Verify with:
```
stat -c "%y" artifacts/api-server/dist/index.mjs artifacts/api-server/src/routes/kojie-hub.ts
```

### Layer 2 — streaming tar to response (original bug)
`proc.stdout.pipe(res)` committed HTTP 200 on the first byte. Truncated responses returned
HTTP 200 — `curl -fsSL` exits 0 — `gzip -t` failed. Phase 6a error.

## Permanent Fix

### Bundle route (kojie-hub.ts ~line 1410)
Module-level singleton build + disk cache:
1. `_buildPiBundle()` — writes tar to `<path>.tmp`, atomic `rename` to `_PI_BUNDLE_CACHE`
   = `/home/runner/workspace/.pi-bundle-cache.tar.gz`. Includes 1 MB sanity floor.
2. `_getPiBundle()` — checks cache first (returns immediately if valid). Deduplicates
   concurrent requests behind one Promise. Resets `_piBundleBuild = null` on failure (retry).
3. Pre-warm at module load: if `dist/index.mjs` exists, calls `_getPiBundle()` immediately.
   Server logs `[pi-bundle] startup warm complete`.
4. Route sets `Content-Length` — curl detects truncation as CURLE_PARTIAL_FILE (exit 18).

### Installer script (pi1Script template, ~line 818)
Phase 6 rewritten with retry loop (MAX_TRIES=3, 10 s between attempts):
- Downloads to `/tmp/gp-bundle-$$.tar.gz` (temp) — never overwrites good file with partial
- Checks: curl exit code + file size (> 5 MB) + `gzip -t` — retries on any failure
- Failure message includes exact curl diagnostic command for manual debugging

### Bundle cache pre-build
After every `dist` rebuild, also rebuild the cache:
```bash
tar -czf .pi-bundle-cache.tar.gz.tmp \
  -C . \
  --transform 's|^artifacts/api-server/dist|api-server/dist|' \
  --transform 's|^artifacts/api-server/package.json|api-server/package.json|' \
  --transform 's|^artifacts/api-server/src/data/training-packs|api-server/src/data/training-packs|' \
  --transform 's|^artifacts/guardian-qs/dist|web/guardian-qs|' \
  --transform 's|^artifacts/atombeam-grid/dist|web/atombeam-grid|' \
  artifacts/api-server/dist artifacts/api-server/package.json \
  artifacts/api-server/src/data/training-packs \
  artifacts/guardian-qs/dist artifacts/atombeam-grid/dist
mv .pi-bundle-cache.tar.gz.tmp .pi-bundle-cache.tar.gz
```
Cache is at workspace root. On production startup, if cache is missing it rebuilds automatically.

## Pre-publish checklist
1. `pnpm --filter @workspace/api-server run build` (rebuilds dist)
2. Rebuild `.pi-bundle-cache.tar.gz` (optional — auto-rebuilds at startup if missing)
3. Verify dist mtime is AFTER kojie-hub.ts mtime
4. Publish
