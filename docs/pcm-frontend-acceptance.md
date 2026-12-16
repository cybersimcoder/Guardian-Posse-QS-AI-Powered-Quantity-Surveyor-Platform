# Frontend-only browser acceptance

This is a default-off **development frontend** profile, not database/API
authorization, authentication bypass, offline qualification or production
readiness. It changes neither the API startup composition nor NC2.

## Activation

Only after explicit frontend startup approval, use a clean process environment:

```sh
# Frontend only. Dedicated database/API approvals are still required.
NODE_ENV=development GP_FRONTEND_ACCEPTANCE=1 VITE_GP_AUTH_MODE=local \
PORT=5180 BASE_PATH=/ HUB_API_PORT=8080 \
pnpm --filter @workspace/guardian-qs exec vite \
  --config vite.config.ts --host 0.0.0.0 --port 5180 --strictPort
```

The existing sandbox endpoint exposes this frontend. Review access before use.
Do not inherit production credentials or configure analytics/Clerk keys.
The profile refuses malformed activation, non-development/local mode,
deployment, builds and preview-server usage. It is not added to normal scripts.
Turning it off preserves ordinary HTML, CSS and configured analytics behavior.

When enabled:

- HTML transforms remove the marked Meta script, noscript pixel and remote-font
  blocks before serving; CSS transforms remove the Google Fonts import.
- The server defines the client acceptance marker itself; PostHog initialization
  returns before use even if an analytics key was accidentally configured.
- An enforced response-header CSP restricts connections/scripts to self,
  disallows frames/objects, and limits fonts/images/media/workers to the listed
  self/data/blob sources. Inline scripts/styles remain allowed for current Vite
  and application behavior. This is not a general XSS, OS or network boundary.
- System font fallbacks are expected. Canonical/alternate metadata is preserved;
  its existence does not establish an external network request.

No dependencies were added or versioned manifests/lockfile changed for this
repair: Kojie Tools already declares the missing packages. This sandbox had an
absent Kojie Tools node_modules and a Guardian QS dependency-directory symlink
whose workspace links selected a different checkout. Local dependency directories
were reconstructed from already-installed packages, with workspace links pointing
to this checkout and third-party links reusing the existing package cache.
These ignored environment links are not shipped in Git and require a correctly
installed workspace when recreating the environment. No package downloads or
install lifecycle scripts were run.

## Restricted verification

```sh
pnpm --filter @workspace/guardian-qs exec vitest run \
  src/lib/frontendAcceptance.test.ts src/lib/hub-auth-mode.test.ts \
  --configLoader runner --maxWorkers=1
```

The tests mock analytics, inspect source fixtures and test opt-in/transform/CSP
contracts. They do not start an API or database.

A clean-session browser check must verify the response CSP, absence of tracker/
font requests, root rendering, and read-only `/governance-operations` loading.
Do not enter credentials, seed data, enable demo mode or click approval/execution
controls as part of this check. A local-sign-in-required gate, unknown chain and
unavailable history are not sign-in acceptance or evidence of zero receipts.
Do not infer that an empty resource-timing list proves global network isolation.

The observed final browser pass reached both pages with HTTP 200, Vite connected,
no observed import/runtime errors, no observed external resource requests and
the expected unauthenticated governance gate. API port 8080 remained unavailable.
Database/API startup, real sign-in, exact-job approval and execution remain
NOT_RUN. Earlier transient 502/HMR disconnect observations overlapped frontend
restarts and are not the final stable-run result.
