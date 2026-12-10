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
- Authenticated stop requests are latched during imports and delivered after
  application callback registration, without keeping passive wrappers alive.
- The Windows launcher rechecks stop admission before each job and inside each
  job before starting Node. Guardian QS receives the configured Hub API port.
- The operator-approved managed frontend serves prebuilt Guardian QS bytes
  without importing Vite. It closes request admission, finishes HTTP/proxy
  responses and joins inbound/outbound upgraded sockets before natural exit.
  It does not force-close streams or upgraded connections.
- Frontend admission uses the existing content-bound source/output build record
  and requires production local authentication with login-free access disabled.
  Missing, stale, wrong-base, cloud-auth and modified output are refused.
  Each static response is checked against its startup-pinned digest; metadata
  records are not public files. Checksums are not publisher signatures.

## Tested scope

Run from the complete matching source tree:

```sh
pnpm --filter @guardian-posse/nucleus-sdk run build
node --test scripts/offline/test-operator-setup.mjs scripts/offline/test-shared-shutdown.mjs
node --test scripts/offline/test-prebuilt-frontend.mjs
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
- Late application registration after an authenticated stop, and stop before
  prebuilt frontend registration without opening its listener.
- Direct Node and real pnpm/Node execute the maintained static/proxy runtime
  against checksum-bound **synthetic** assets and a disposable local API.
  Held proxy work exceeds five seconds and completes before natural exit.
  A real upgraded API connection is retained until its client disconnects.
- SPA/white-label routing, GET/HEAD, missing assets, traversal refusal, backend
  401 forwarding, request method/body/credential preservation, hidden build
  metadata and modified-output refusal are exercised without customer data.

The prior development-server failure is not a passing Vite shutdown result.
The operator approved removing Vite from managed sessions after cleanup stalled
with zero connections. The maintained managed-runtime tests now exercise the
replacement static server; Vite remains unchanged for development.

Separately, the complete real Guardian QS local-auth production build and
`node scripts/offline/lifecycle/managed-frontend.mjs --verify` passed in the Linux
workspace. This is build/content evidence, not a browser workflow or Windows
acceptance result. Build warnings remain visible in the build log.

The native PowerShell job-admission regression is included in
`test-operator-setup.mjs` and is explicitly skipped outside Windows. Source
contracts on Linux are not evidence of Windows-native execution or ACL checks.

## Required before removing the Windows gate

1. Qualify the full API route graph, including module initialization, detached
   request-originated work, retention/publication queues and every persistent
   connector. A successful lifecycle-helper fixture is not that evidence.
2. Qualify long-lived HTTP streams, active WebSockets and runtime-relay upgraded
   sockets without dropping active work. An open stream may currently leave
   stop incomplete; preserve the session and resolve the work, never force it.
3. Qualify the prebuilt frontend with the full API and actual Windows launcher,
   including active/aborted requests and all deployed upgrade routes. Synthetic
   backend tests and a real build do not establish complete application coverage.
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
