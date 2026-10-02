---
name: Deploy runs stale code
description: Promote fails forever (503 / port detected=0) while the committed fix is correct — the deploy built an older checkpoint, not HEAD.
---

# Deploy builds a stale checkpoint, not HEAD

**Symptom:** Publish fails repeatedly (e.g. 21 builds). Deploy logs show health/service paths (`/api`, `/api/voice/stream`, `/api/healthz`) returning 503 forever, and the api-server boot marker line (`[boot] build=<marker>`) and `Server listening` are ABSENT from the deploy runtime logs.

**Root cause chain (the non-obvious part):**
1. The main environment's git index gets corrupted (`fatal: unknown index entry format 0x…`).
2. A corrupt index blocks the platform from writing new checkpoints.
3. Publish builds the last *successful* checkpoint — which predates the startup fix.
4. The stale (old) code fails the autoscale health gate → endless failed builds.
5. Rolling back does NOT help: every available checkpoint is also old; the *fixed* code never made it into a checkpoint.

**How to confirm it's stale code, not a code bug:** Build the prod bundle and run it the way the deploy does, including a fully stripped env:
`env -i PATH="$PATH" PORT=8098 NODE_ENV=production node artifacts/api-server/dist/index.mjs`
If the port binds, the boot marker logs, the app loads, and `/api` + `/api/voice/stream` + `/api/healthz` all return 200 (DB/secret errors are non-fatal, just logged), then the CURRENT code is correct and the deploy must be running an older image. The missing boot marker in deploy logs is the tell.

**Recovery boundary:** Earlier direct index-rebuild attempts were blocked as destructive. Do not assume every Git metadata operation is unavailable, or that INDEX_LOCKED proves index corruption. An approved abandoned-reference-lock quarantine and temporary-index source backup can succeed without touching the main index. See [Checkpoint lock diagnosis](checkpoint-lock-diagnosis.md).

**Fix:** Get a fresh, clean checkpoint of the current working source. If actual index corruption is confirmed and safe in-place repair is unavailable, a clean-clone task merge has previously reconciled main's Git state. Do not create an unrelated task merely to work around an abandoned reference lock. Verify the new checkpoint independently, and verify post-publish code with the boot marker.

**Bootstrap design that makes this diagnosable:** `artifacts/api-server/src/index.ts` binds the port first (only `node:http` eager), logs `[boot] build=<marker> healthPaths=N`, then dynamically imports `./app.js`. HEALTH_PATHS includes the declared autoscale service paths so they answer 200 during load; a load FAILURE flips bootState to "failed" → 503 (loud, not false-green). Keep the marker bump as the canary on every deploy investigation.
