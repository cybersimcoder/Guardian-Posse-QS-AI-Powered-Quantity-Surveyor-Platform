# Browser acceptance entry point — source prepared, not activated

This entry point is separate from `src/index.ts`, `src/app.ts` and
`src/routes/index.ts`. It is not added to normal dev/start scripts or deployment.
**No services were started to prepare it.** Normal application authentication,
token format, role mapping and NC2 allowlist remain unchanged. Only this explicit
composition selects the scoped compatibility adapter described in
[local-account acceptance](pcm-local-account-acceptance.md).

## What it deliberately does not do

- Start PostgreSQL, Vite, native workers, schedulers, Pi/device tools or services.
- Create/migrate/seed tables, install dependencies, launch child processes,
  contact an external verifier or start Isabelle/proof evaluators.
- Exchange platform login tokens for legacy sessions. The scoped adapter
  independently verifies password-session claims, reads the current account,
  and creates request-local compatibility fields only after authorization.
  Health reports `SCOPED_ADAPTER_WIRED_NOT_BROWSER_VALIDATED`, not a browser pass.
- Supply OS confinement, independent receipt authentication, generated-codebook
  CRTA qualification, production readiness or authorization to deploy/merge.

## Explicit activation gates (NOT RUN)

Only after separate approval for an interactive database session, API listener,
frontend listener and any host-fixture execution:

1. Provision an owned, private disposable PostgreSQL cluster separately. The
   existing governor-test custody marker and server data-directory checks must
   pass. The launcher refuses root, remote/TCP database targets and a server with
   nonempty `listen_addresses`.
2. Separately initialize only the reviewed required schema: `platform_users`,
   `platform_invites`, `qs_audit_logs`. Missing tables stop preparation; this
   entry point never repairs them or applies broad app migrations.
3. Supply configuration through the approved private process environment:

| Configuration name | Required meaning |
|---|---|
| `GP_BROWSER_ACCEPTANCE` | Explicit `1`; otherwise refused before runtime imports |
| `NODE_ENV`, `GP_AUTH_MODE` | `development`, `local` |
| `SESSION_SECRET`, `AUDIT_SIGNING_KEY`, `AUDIT_SIGNING_KEY_ID` | Dedicated explicit local signing configuration; never print or reuse production values |
| `AUDIT_KEY_AUTHORITY` | Absent/default local, or `local`; never remote KMS |
| `EPHEMERAL_DATABASE_TESTS`, `GUARDIAN_GOVERNOR_TEST_ROOT`, `DATABASE_URL` | The approved existing disposable cluster and private Unix socket |
| `GP_BROWSER_ACCEPTANCE_ORIGIN` | Exact approved HTTPS `.picard.replit.dev` origin, or HTTP loopback origin; no path/query/credentials |
| `PORT` | Unprivileged API port, default 8080 |
| `GP_BROWSER_ACCEPTANCE_BIND` | Default `127.0.0.1`; `0.0.0.0` requires separate ingress opt-in and approval |
| `GP_PCM_ROUNDTRIP_SANDBOX` | Still default off; `1` is a separate host-exercise enablement |
| `GP_PCM_ROUNDTRIP_DIRECTORY` | If PCM enabled, exactly `<test-root>/pcm-host-jobs`, existing owner-only directory mode 0700 |

`REPLIT_DEPLOYMENT`, alternate local-operator access and the opted-in training
worker are refused. A generic `GOVERNANCE_TEST_SIGNING_KEY` is refused: the
acceptance session must use explicit local audit authority.
Use a clean reviewed environment; do not inherit production/service credentials.

4. The **future**, separately authorized API invocation is:

```sh
# NOT RUN. All custody, schema, environment and permission gates above apply.
pnpm --filter @workspace/api-server exec tsx scripts/browser-acceptance.ts \
  --allow-browser-acceptance-api
```

For the existing sandbox ingress, explicitly opting into `0.0.0.0` additionally
requires `--allow-sandbox-ingress`. Loopback is the safe default but is not a
claim that the existing routed cloud endpoint can reach a loopback listener.
Endpoint exposure/access must be reviewed before selecting the ingress option.
There is no automatic endpoint mutation.

5. Separately approve/start the frontend, with base `/`, port 5180,
   `HUB_API_PORT=8080`, `VITE_GP_AUTH_MODE=local` and the existing sandbox
   transport configuration. Use `/governance-operations` and `/api/*`.
   For the frontend-only no-tracking acceptance profile, separately opt into
   `GP_FRONTEND_ACCEPTANCE=1`; see
   [frontend acceptance](pcm-frontend-acceptance.md). That profile does not
   enable the API, database or host exercise.
   The `/api-server/api/*` alias is intentionally not served by this restricted
   entry point. No frontend or endpoint is started/changed by the API CLI.

## Allowed API surface and preserved authorization

The transport fence is exact-path and method allowlisted. Encoded aliases,
extra slashes, other origins and cross-site requests are refused. This fence is
**not authentication**; requests without Origin still need existing route
authorization where applicable.

- GET health, setup status, current local identity, canonical list/verify/export
  and one exact UUID-shaped PCM job.
- POST local setup/login, canonical approval, PCM request, exact-job
  authorize/run/revoke/publish-evidence.

The actual existing routers are mounted unchanged. Canonical review retains
the selected outer authentication layer; PCM selects the same scoped dependency internally and
administrator middleware. Other platform operations, Mac-owner handoffs,
login-free operator sessions, invites, device routes, hub restarts and proof
routes are not exposed. Dependencies are imported only after opt-in/custody/DB
identity checks. Selected local dependencies allocate definitions/pools/router
state but do not call the normal application startup or schedulers.

## Validation and remaining gates

Source-only tests cover cold imports, default refusal, configuration gates,
transport allowlisting, scoped middleware composition and unvalidated readiness
metadata. They use in-memory composition and deny connections/listening/process
launches; they do not start the API, frontend or database.

```sh
pnpm --filter @workspace/api-server exec vitest run src/browserAcceptance.test.ts --maxWorkers=1
```

An authorized live preparation/listen/shutdown, exact existing schema
compatibility, real sign-in, role enforcement, and the full browser workflow
remain **NOT_RUN**. The source adapter and in-memory fixture checks do not
establish a real browser pass or cross-store revocation serialization.

On future shutdown, stop the acceptance HTTP server and pool, preserve selected
redacted evidence, and separately stop/remove the database and frontend through
their approved owners. The CLI deliberately does not delete the job store or
database. Verify that only the approved processes were stopped and no test
listeners/cluster directories remain. Unknown/spent jobs never become retryable.
