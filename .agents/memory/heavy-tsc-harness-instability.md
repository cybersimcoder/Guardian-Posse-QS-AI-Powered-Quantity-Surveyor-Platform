---
name: Heavy tsc -b destabilizes the agent harness
description: Running the monorepo's project-references typecheck (tsc -b) starves the box and breaks foreground tools — how to verify a web artifact's types instead.
---

Running `pnpm --filter @workspace/<web-artifact> exec tsc -b --noEmit` in this
environment routinely runs away: it builds every referenced project, pins CPU/RAM,
and the agent harness then kills foreground bash with exit `-1` / `124`, and makes
`code_execution` (JS sandbox / architect) and `screenshot` return `river ... CANCEL`.
Even detached (`setsid ... > file`) it often never writes its "DONE" line before
being killed, and while it lives it keeps starving every other tool.

**Why:** the shared box can't carry a full project-references build alongside the
running Vite/api dev workflows; the symptom looks like flaky infra but the root
cause is the runaway tsc. `pkill -9 -f tsc` (sometimes `kill -9 $(pgrep -f tsc)`)
restores responsiveness; watch `uptime` load drop afterward.

**How to apply:** do NOT lean on `tsc -b` for a web artifact here. Verify types via:
(1) the running Vite dev workflow compiling clean (esbuild = import/syntax resolution,
NOT full types); (2) the api-server side has a real typecheck signal — the
`enclave-typecheck` workflow IS the api-server `tsc -p` and it finishes; (3) static
review of new files against their own type definitions (field accesses, meta-map
index keys, helper return shapes) — reliable when `noUnusedLocals` is false
(it is, in tsconfig.base.json). If you must run tsc, do it once, alone, detached,
and accept it may be killed; never run it parallel with another heavy node proc.
