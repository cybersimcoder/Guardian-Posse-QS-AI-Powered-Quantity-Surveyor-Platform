---
name: Deploy runs stale code despite committed fix
description: Autoscale promote kept failing on OLD bootstrap even though the fix was committed to git and predated the build
---

Symptom: api-server autoscale promote keeps failing; runtime promote-window logs show the
declared service paths (`/api`, `/api/voice/stream`) returning **503 during the bootstrap
"starting" phase**, and there is NO `App fully loaded` and NO `[boot] FATAL` line.

Why that is decisive: the bootstrap health handler returns **200** for any path in
`HEALTH_PATHS` while `bootState==="starting"`, and only returns 503 for a starting path
if that path is NOT in the set. So "503 on `/api` while starting" can ONLY be produced by
code whose `HEALTH_PATHS` lacks `/api` — i.e. the **pre-fix** bootstrap. The current source
(verified by local `pnpm --filter @workspace/api-server run build` + grep of `dist/index.mjs`)
DOES contain the full 10-entry set, so the deployed image is NOT built from current source.

Root-cause hypothesis (best fit): the fix commit existed in git and predated the build, the
working tree was clean, yet two consecutive publishes (4 min and 18 min after the commit)
both ran the old image. That points to the deploy sourcing a **checkpoint that predates the
commit** — most likely because the prior task's `mark_task_complete` FAILED ("cannot report
done from state MERGED"), so the fix was git-committed but never finalized as a deployment
checkpoint. Autoscale then kept building the last good checkpoint.

**How to apply:**
- Don't keep re-publishing the same code hoping promote passes — first prove WHICH code is live.
- Add a unique boot marker log (e.g. `[boot] build=service-path-liveness-v2 healthPaths=N`)
  so the next promote window's runtime logs say unambiguously whether new code is running.
  Marker ABSENT in logs ⇒ stale-checkpoint deploy (platform/checkpoint issue, not a code bug).
- Ensure the task COMPLETES cleanly so a fresh checkpoint is finalized; a git commit alone is
  not necessarily what autoscale builds.
- Verify a source fix reaches the bundle locally before blaming the code: build dist and grep it.
