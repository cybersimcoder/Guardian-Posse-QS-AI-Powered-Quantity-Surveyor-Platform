---
name: Deploy bind-port-before-heavy-init
description: Why autoscale health checks fail with "required port was never opened" and the listen-first fix
---

# Bind the port before heavy startup work

**Rule:** the server's `app.listen(PORT)` must open the socket BEFORE any
awaited, DB-dependent startup work (migrations, index creation, data seeds).
Run that work AFTER listen, in the background, each step individually non-fatal.

**Why:** autoscale deployments probe a startup health path and enforce a
deadline. If `listen()` runs only after a chain of awaited init steps, then:
- any step that throws → `main().catch` → `process.exit(1)` → port never opens;
- even on success, slow cold-start DB init can exceed the probe deadline.
Either way the deploy logs show `a port configuration was specified but the
required port was never opened` (expected `[PORT]`, detected `0`) and the
service paths return 500. This is independent of the image-size limit — fixing
size just lets the deploy progress far enough to expose this fragility.

**How to apply:** structure boot as `app.listen(port, () => { <fast, DB-free
registration>; void runStartupTasks(); })`. `runStartupTasks` wraps each
migration/seed in try/catch (log + continue) and only then starts schedulers.
Keep the health/liveness route DB-free (e.g. returns `{status:"ok"}`). If some
init is genuinely required before serving real traffic, add a SEPARATE readiness
signal — never gate it by leaving the port unopened.

## Listen-first does NOT save an IMPORT-time throw

If a module throws during ES-module *evaluation* (above `main()`), the port
never opens and listen-first cannot help. The classic case here:
`lib/db/src/index.ts` (`@workspace/db`) does `if (!process.env.DATABASE_URL)
throw` at module scope, and api-server imports `db` at the top of `index.ts`.

**Production symptom:** identical to the slow-init case — deploy logs show
`required port was never opened` (detected=0) and the service paths 500 — but
with ZERO application stdout, because the crash happens before any
`console.log`. The Replit *deployment* log stream only shows orchestrator
lines, not the app's stderr, so the throw is invisible there.

**How to diagnose fast:** run the built prod bundle locally with a stripped env
to mimic a deployment missing config:
`env -i PATH="$PATH" NODE_ENV=production PORT=8097 node dist/index.mjs`. The real
stack (`Error: DATABASE_URL must be set … at ModuleJob.run … onImport`) prints
immediately and names the missing var.

**Root fix for the DATABASE_URL case:** this project uses a Replit-managed
(Helium) Postgres. `DATABASE_URL`/`PG*` are GLOBAL secrets (present in prod) but
the deploy still crashed because the managed DB was not provisioned/linked
(`checkDatabase()` → `provisioned:false`). `createDatabase()` returns
`alreadyExisted:true` (idempotent, no data loss) and wires the DB so the next
publish injects `DATABASE_URL`. Do NOT mask a missing DB by booting without it —
the app is non-functional without the DB; failing loudly is correct.

## Resolution that actually works: don't throw at import; match the probe path exactly

Two fixes closed this for good (provisioning the managed DB alone did NOT —
re-publish still failed, because DATABASE_URL is runtime-managed and may not
reach the autoscale deploy the way plain global secrets PGHOST/PGPORT/… do):

1. **Remove the module-scope `throw` in `@workspace/db`.** Warn loudly instead
   and let `pg` resolve the connection from `DATABASE_URL` OR the discrete
   `PG*` vars (Pool creation is lazy, so no import-time throw). The port then
   opens regardless; DB errors surface per-operation in logs instead of a
   silent total outage. This is MORE honest/observable, not less.

2. **Serve the health path on the fast path, named EXACTLY like the probe.**
   `artifact.toml` used `health.startup.path = /api/healthz`, but app.ts only
   fast-pathed `/api/health` (no `z`); `/api/healthz` was served only by the
   `/api` router AFTER clerkMiddleware + body parsers, so it 500'd whenever
   Clerk keys / DB were unavailable. Define the EXACT probe path (and aliases)
   as a trivial DB-free handler ABOVE all middleware, and make the rate limiter
   skip health paths. A path-name mismatch silently routes the probe through
   the full middleware stack.

**Decisive local repro:** `env -i PATH=$PATH NODE_ENV=production PORT=NNNN node
artifacts/api-server/dist/index.mjs` (strips ALL secrets) → must print
"Server listening" AND `curl /api/healthz` → 200. If it does with everything
stripped, no import-time crash remains.
