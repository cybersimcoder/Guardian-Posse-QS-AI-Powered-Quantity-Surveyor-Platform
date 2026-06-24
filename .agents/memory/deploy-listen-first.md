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
