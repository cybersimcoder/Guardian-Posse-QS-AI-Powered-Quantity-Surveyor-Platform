---
name: Autoscale promote gates on ALL service paths
description: Why an api-server deploy build succeeds but promote fails forever, and the bootstrap+Express fix
---

The autoscale **promote** gate healthchecks **every declared `[[services]] paths` entry** in `artifact.toml`, requiring each to return 2xx — NOT just `health.startup.path`. Symptom: build phase fully succeeds, then promote fails repeatedly; runtime logs show the router probing the service paths (e.g. `/api`, `/api/voice/stream`) and getting 503 for ~84s before giving up, even though `health.startup.path` (`/api/healthz`) already returns 200.

**Why it's a trap:** a declared service path may be un-probeable over plain HTTP GET:
- A router *mount root* like `/api` falls through `clerkMiddleware` (500 "Missing Clerk Secret Key" when no key) into the router, which 404s the bare path.
- A WebSocket path like `/api/voice/stream` is upgrade-only (real route `/api/voice/stream/:callId` on the http `upgrade` event) — a GET is never 2xx.
Adding such a path to `[[services]] paths` permanently breaks promote.

**Diagnosis trick:** reproduce prod with a non-destructive prod-pruned tree — `pnpm --filter <pkg> deploy --prod /tmp/x --legacy`, copy fresh `dist/` in, run `env -i PATH=$PATH NODE_ENV=production PORT=NNNN node dist/index.mjs`, then curl the exact service paths. The app graph itself loads fine (~6s); the failure is purely the path-health contract.

**Fix (two layers, must match):**
1. Bootstrap (bind-first server) `HEALTH_PATHS`: add the exact declared service paths (+ `/api-server/...` proxy variants) so they 200 during the load window.
2. Express: register exact-path `app.get(servicePath, healthHandler)` BEFORE `clerkMiddleware`/routers, and add them to the rate-limiter skip list. Exact matches don't shadow real routes (`/api/<resource>`, WS `:callId`).

**Honesty guard:** a thrown load error already flips `bootState="failed"` → 503. Add an `APP_LOAD_DEADLINE_MS` timer (≈120s) that flips to `failed` if still `starting`, so an indefinite *hang* (never resolves/rejects) can't false-green the deploy.
