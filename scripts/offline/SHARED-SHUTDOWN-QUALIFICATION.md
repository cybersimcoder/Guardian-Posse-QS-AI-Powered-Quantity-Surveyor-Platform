# Shared shutdown candidate — execution admission remains blocked

This extends the same operator candidate. It is not a second installer,
permission to run the internal broker API, or physical Windows acceptance.

## Implemented candidate

- An explicit application lifecycle closes admission synchronously, cancels
  registered scheduling, waits for admitted work and listener drain, then closes
  persistence. Concurrent/repeated shutdown requests share the same result.
  Rejected or unfinished work prevents persistence finalization.
- The Windows transport invokes only an application's registered callback. It
  does not intercept listeners, emit signals, kill children, or call process
  exit. Package-manager/runtime wrappers remain passive. Failed cleanup retains
  the private channel rather than becoming a clean stopped result.
- The API registers its own HTTP, media/meeting WebSocket and pool teardown.
  Boot/startup work, primary schedulers and route-owned recurring maintenance
  have explicit lifecycle participation. Initial delayed ticks are cancelled.
  Active compression/training work is joined, not cancelled by shutdown.
- Nucleus stops heartbeat scheduling, drains active HTTP operations, joins
  primary delivery and durable sequence commits, closes the mirror and only
  then releases its exclusive writer lock. Shutdown does not delete keys,
  encrypted queues, documents, models or evidence.

## Tested scope

Run from the complete matching source tree:

```sh
pnpm --filter @guardian-posse/nucleus-sdk run build
node --test scripts/offline/test-operator-setup.mjs scripts/offline/test-shared-shutdown.mjs
pnpm --filter @guardian-posse/nucleus-sdk run test
pnpm --filter @workspace/api-server exec vitest run src/lib/applicationLifecycle.test.ts
```

The shared-runtime tests use disposable files and Unix sockets on Linux, not
Windows SID/ACL inspection. They test:

- Direct Node and real pnpm/tsx launch chains using maintained API lifecycle
  helpers; work held beyond five seconds finishes before persistence closes.
  This fixture deliberately does **not** import the full API route graph.
- The real compiled and pnpm/tsx Nucleus executable with a local synthetic
  receiver. An active encode/receipt operation completes after shutdown starts;
  its sequence commits, its queued journal and synthetic keys are retained,
  and the process exits naturally.
- Real stability-scheduler first-tick cancellation, admitted-tick drain and
  refusal to restart scheduling after shutdown admission closes.
- Callback ordering, repeated shutdown and failed-work refusal.

## Required before removing the Windows gate

1. Qualify the full API route graph, including module initialization, detached
   request-originated work, retention/publication queues and every persistent
   connector. A successful lifecycle-helper fixture is not that evidence.
2. Qualify long-lived HTTP streams, active WebSockets and runtime-relay upgraded
   sockets without dropping active work. An open stream may currently leave
   stop incomplete; preserve the session and resolve the work, never force it.
3. Add and qualify application-owned Guardian QS frontend teardown. Vite's
   built-in close routine destroys open sockets, so simply calling it from the
   transport is not an acceptable graceful-drain proof.
4. Exercise the complete PowerShell job/Node/API/Nucleus/frontend topology,
   readiness-failure recovery, early-stop/start races and repeat stop/restart/
   deactivation on Windows with native identity and listener inspection.
5. Retain exact-release target acceptance separately from source tests.
   Existing release-asset, source-binding and bundle-freshness failures must
   remain visible; do not invent archives, update approved hashes blindly or
   weaken tests to obtain a passing release.

Until these gates pass, `windows-hub-control.mjs` rejects managed start and all
apply commands. Do not add a Start Hub shortcut, claim full-Hub parity, or mark
the operator task complete.
