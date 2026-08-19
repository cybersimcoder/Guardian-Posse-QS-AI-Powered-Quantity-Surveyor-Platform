---
name: Deploy bootstrap port-bind (ESM eager-import trap)
description: Why autoscale promote fails with "required port was never opened" and the bootstrap-first boot pattern that fixes it.
---

# Symptom
Production autoscale deploy fails at PROMOTE (not build) with "a port configuration
was specified but the required port was never opened" (expected=[8080], detected=0 via
seccomp + /proc/net/tcp), and **zero app stdout**. Build succeeds, image pushes, then
promote times out waiting for the port.

# Root cause
In ESM, every top-level `import` is fully evaluated before any statement in the file
runs. An entrypoint that statically `import app from "./app"` eagerly evaluates the
ENTIRE route graph (object storage, AI, email, Twilio, doc SDKs, db, schedulers) before
`server.listen()` is ever reached. Any prod-only import-time crash or hang anywhere in
that graph kills/stalls the process before the port opens — silently, because nothing
has logged yet.

**Why dev/build hides it:** dev has the DB + all env, so the eager graph evaluates fine;
the build phase never executes the module, only bundles it.

# Fix — bootstrap-first boot
The entrypoint's ONLY eager import is `node:http`. It:
1. Reads PORT and binds a minimal `http.Server` immediately, answering the health
   probe paths (incl `/api/healthz`, matching artifact.toml `health.startup.path`) with
   200 via a **mutable `handler`**, everything else 503+Retry-After.
2. In `loadApp()`, `await import("./app.js")` (dynamic) + attaches WS + registers
   agents, then swaps `handler` to the Express app **LAST**, flips a `bootState`
   `starting→ready`.
3. On any load failure: `bootState="failed"`, log the FATAL error, leave the port open
   but make health return **503** — never false-green a broken app (deploy fails loudly
   with logs instead of silently). All DB seeds/schedulers are dynamic `import()` inside
   per-step try/catch so nothing heavy evaluates before `listen()`.

**Why:** with the port bound before any heavy module evaluates, no import-time failure
can prevent port detection; and real errors surface in logs instead of a silent
port-never-opened.

# Build constraint that makes it work
For a large ESM server bundle, keep code splitting enabled so the minimal entry chunk
does not hoist the real application graph and its external dependencies above the
bootstrap listener. Verify by running the built bundle with DATABASE_URL unset: it must
print the bootstrap "listening" line immediately and serve /api/healthz before the
application graph is evaluated.

## Bootstrap probe grace
Opening the socket is not sufficient when the immediately scheduled dynamic import
evaluates a large application graph synchronously: Node can accept the connection while
the event loop is too busy to run the health handler. Leave a short intentional delay
after `listen()` before starting the heavy load, and verify the production bundle returns
the bootstrap health response within the deployment probe timeout.

**Why:** the autoscale service can mark a build unhealthy when its first health request
times out even though the process already logged that it was listening.

**How to apply:** keep the delay short and only for the first probe opportunity; the
bootstrap must still return a truthful starting state and flip unhealthy if application
loading later fails.

# How to apply
Any Node ESM server behind a port-detection deploy gate: bind the port with a tiny
eager bootstrap server first, defer the app graph via dynamic import, and make health
honest (200 only when actually ready/starting, 503 on terminal load failure).
