---
name: Pi1 dist-bundle route fix
description: Root cause and permanent fix for Phase 6a "bundle integrity check failed" on Pi installer
---

## Root Cause
`proc.stdout.pipe(res)` in the old dist-bundle route committed HTTP 200 on the first byte. Any mid-transfer truncation (proxy timeout, slow Pi link, server restart) produced a partial 200 response. `curl -fsSL` exits 0 for HTTP 200 regardless of bytes received — only HTTP 4xx/5xx trigger non-zero exit. So `gzip -t` was the only failure signal, and users saw "Phase 6a bundle integrity check failed."

## Permanent Fix (implemented)
The route now uses a **module-level singleton build** at startup:

1. `_buildPiBundle()` — writes tar to `<tmpPath>.tmp`, then atomically `rename`s to `_PI_BUNDLE_CACHE` (workspace root `.pi-bundle-cache.tar.gz`). Includes 1 MB sanity floor.
2. `_getPiBundle()` — checks if cache exists and is valid → returns immediately. Otherwise deduplicates concurrent requests behind a single `_piBundleBuild` Promise.
3. **Pre-warm at module load** — if `dist/index.mjs` exists, `_getPiBundle()` is called immediately. Server logs `[pi-bundle] startup warm complete`.
4. Route handler awaits `_getPiBundle()`, then serves the pre-built file with `Content-Length` set. curl detects truncation as CURLE_PARTIAL_FILE (exit 18).

**Why atomic rename matters**: serving from the `.tmp` file while tar is still writing would re-introduce the truncation bug. Only rename after tar exits 0 AND file size ≥ 1 MB.

**Why "finish" before pipe()**: `proc.stdout.pipe(writeStream)` auto-calls `writeStream.end()` when stdout closes. `writeStream "finish"` fires BEFORE `proc "close"`. Registering the listener after pipe() can miss it and hang forever.

## Cache file location
`/home/runner/workspace/.pi-bundle-cache.tar.gz` (workspace root, 23,486,782 bytes in current build).
Pre-built manually with `tar -czf .pi-bundle-cache.tar.gz.tmp ... && mv ... .pi-bundle-cache.tar.gz`.

## Production note
Production still runs old code until next deployment. Workaround: use the Replit dev URL for the installer (generates gpBase pointing to dev server). After deploying, production server runs startup warm and serves from cache.

## Key files
- `artifacts/api-server/src/routes/kojie-hub.ts` — `_PI_BUNDLE_CACHE`, `_buildPiBundle()`, `_getPiBundle()`, startup warm block, route handler (~line 1410–1560)
