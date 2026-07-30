---
name: Pi1 dist-bundle route fix
description: Root cause and fix for Phase 6a bundle integrity check failure in the Pi1 installer script.
---

## Rule
The `/api/kojie/pi/dist-bundle` route MUST write the tar bundle to a temp file first, then serve it with `Content-Length` set. Never pipe `proc.stdout` directly to `res`.

## Why
The old code did `proc.stdout.pipe(res)` which committed HTTP 200 headers the instant tar wrote its first byte. Any mid-transfer interruption (proxy timeout, slow Pi link) left curl with a partial file and HTTP 200 exit code. `curl -fsSL` only exits non-zero for HTTP 4xx/5xx — it cannot detect a truncated 200 body. `gzip -t` then fails → Phase 6a error "bundle integrity check failed".

## How to apply
In `artifacts/api-server/src/routes/kojie-hub.ts`, the `/kojie/pi/dist-bundle` route:

1. Spawns tar writing to `/tmp/gp-dist-bundle-{timestamp}.tar.gz`
2. Uses two boolean flags (`writeDone`, `procDone`) and a `serve()` function — called from BOTH `writeStream.on("finish")` and `proc.on("close")` — to serve only once both complete.
3. **Critical event ordering**: `writeStream.on("finish", ...)` and `writeStream.on("error", ...)` listeners must be registered BEFORE `proc.stdout.pipe(writeStream)` is called. `pipe()` auto-ends the writeStream when stdout closes, so `finish` fires before `proc.close`. Adding the listener inside `proc.on("close", ...)` misses it permanently — the request hangs forever with 0 bytes sent.
4. Sets `Content-Length` + `X-Bundle-Size-Bytes` headers so curl detects truncation.
5. Sanity-checks `fileSize > 1_000_000` before serving.

## Unrelated files that were NOT the bug source
- `scripts/spiderclaw-pi/bundle-app.sh` — static offline bundler, not used by the Pi1 online installer
- `scripts/spiderclaw-pi/firstboot-setup.sh` — runs on Pi from SD card, not the HTTP download path
- The error message "bundle integrity check failed" lives in `kojie-hub.ts` line ~964, generated as part of the bash installer script template
