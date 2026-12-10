# Signed pilot release: authentication, schema and startup readiness

**Finding: NOT READY TO ACTIVATE.** This is a static inspection of the exact
publisher-signed candidate, not a VM application test, migration rehearsal or
sign-in test. The existing API activation block remains in force. Do not enable
the API, import the API entrypoint as a diagnostic, introduce live/customer
data, copy workspace secrets, or loosen the qualified egress policy.

## Scope and provenance

- Destination remains `creatorvault-467515` / `gp-cloud-pilot-1`. The inspected
  **local retained candidate** has pinned manifest SHA-256
  `2f429c2a97f4e36c5934f8ae5a4f927959db12590d9c8c9c7e403c9bd177919c`.
  The existing independently pinned archive verifier rechecked its publisher
  signature, inventory and API payload before static reading. No current VM
  state was queried by this review.
- The authenticated API payload was parsed as inert JavaScript text; no
  application module was imported or executed. The detailed, ignored JSON
  inventory is produced at
  `generated-artifacts/pilot-readiness-review/static-inventory.json` by
  `node scripts/cloud/review-pilot-readiness.mjs
  generated-artifacts/gp-cloud-signing-candidate-20261114
  generated-artifacts/pilot-readiness-review/static-inventory.json`.
  The command refuses an existing output file; use a new ignored filename for
  later runs.
- The reviewed `dist/index.mjs` digest is
  `0302e6c867ac92250be4a01d468499b3aa62195d9e74780eaa5e923b2ca614f1`.
  The large application chunk `dist/chunk-RQL3OHEU.mjs` digest is
  `9cc872520d82d8501a645c72cc00a38e94e568aacc61488c7b224825e282744b`.
  The index-initializer chunk `dist/chunk-YPESTL26.mjs` digest is
  `6ba1702cf9b9d376eaa1bc446ce7e41fde7add09b5e154393f5950810339fc4e`.
  These are content identifiers for locating findings in the signed payload,
  **not** separate publisher signatures or VM readback.
- Five local review tests passed, including one that verifies the exact signed
  candidate, confirms expected startup ordering and checks that the output
  is an inert static inventory. No tests here ran the target API.

## Authentication: two implemented paths, neither admitted for this VM

1. The signed application contains the `GP_AUTH_MODE=local` branch and local
   platform setup/login/me routes. The platform setup route is public: when
   the user table is empty, the first request can create a `superAdmin`.
   A transaction-level advisory lock prevents concurrent double creation,
   **but does not establish that the first request belongs to the approved
   operator**. Before any reachable activation, installation-scoped first-admin
   authority and exposure must be specified and tested. Merely creating the
   proposed database could make this path reachable in an unintended topology.
   Evidence: signed `dist/chunk-RQL3OHEU.mjs`, platform route declarations and
   `Al.post("/platform/setup",...)` around UTF-16 offset `553899`.
2. The signed hosted path refers to `CLERK_SECRET_KEY` and performs backend
   Clerk user lookups (`users.getUser`). The bundled Clerk Express SDK also
   reads `CLERK_JWT_KEY`; whether an admitted offline verification design can
   use it for *all* needed routes remains unproved. The managed Clerk instance
   in this Replit workspace is not automatically an identity provider for the
   private Google VM. The qualified VM sandbox denies non-loopback IP traffic.
   Do not claim live hosted sign-in works, copy development keys, or relax the
   egress rule to force SDK calls through.
3. A syntactic scan found thousands of route declarations in the large signed
   application chunk. These are **not** a resolved per-product authorization
   matrix; routers, aliases, middleware, frontend builds and live identity
   behavior were not exercised. Each protected product path needs an explicit
   human/device/session ownership and denial test. Reuse the current source's
   server-side role checks; don't treat a browser gate or token signature as
   sufficient role authorization.

**Admission gate:** choose and qualify an identity topology that preserves
the outbound policy, then prove owner-authorized first-admin enrollment,
browser-to-API session validation, server-side role denial and representative
protected routes. No mode was selected or keys requested by this review.

## Database: runtime startup is not a safe migration runner

The operator's earlier read-only target report showed PostgreSQL 15.20 with
loopback/SCRAM/checksum controls, no proposed synthetic database or proposed
roles, and no scoped catalog-review flags. That foundation is **not** an
application schema or permission grant.

The signed API entrypoint calls `runStartupTasks()` only after the HTTP
bootstrap has accepted the port and the application graph has loaded.
It starts `piTelemetryIncidentScheduler` **before** the `DATABASE_URL` readiness
gate. Once a database connection is available, it runs approximately thirty
named startup steps, including telemetry schema, broad `createIndexes`,
audit and public-telemetry setup, Stripe migrations, multiple ad-hoc
`CREATE TABLE` / `ALTER TABLE` steps, seeds, governance chains, KEV ingest,
relay and recruiting schedulers. Each step catches its own failure and logs it
without necessarily stopping the server. The health path can therefore be
available while required schema or background services fail.

The review found hundreds of SQL literal sites in the signed bundle. This
is a **syntax inventory**, not a complete migration plan; some literals are
unused or vendor code, while dynamically constructed SQL may be absent.
In particular, the dedicated runtime database role proposed in the prior
draft is not yet compatible with unreviewed startup DDL and grants. Do not
grant superuser or broad DDL to the runtime merely to make startup succeed.

**Admission gate:** derive and rehearse an exact-release schema plan on a
disposable, synthetic database; separately review migrations, table ownership
and grants; ensure the runtime role has only required DML rights and startup
does not silently attempt DDL. Then verify the real target schema and grants
independently of HTTP health. No schema or credentials were applied here.

## Startup and external effects: explicit control required

- The signed entrypoint binds `0.0.0.0` on `PORT` before loading the application
  graph, and responds to bootstrap health checks before all startup steps
  complete. A 200 response alone is not application readiness.
- The signed telemetry scheduler starts without a successful DB check; its
  underlying chunk contains an immediate tick and a one-minute interval.
  `recruitingScheduler` can attempt a refresh on startup unless
  `RECRUITING_REFRESH_ON_STARTUP` is set to `false`, and still starts a
  periodic check. One flag is **not** a blanket side-effect kill switch.
- Post-DB startup explicitly includes `kevIngest`, `initStripe`,
  `startRelay`, recruiter mail and follow-up sequencing. Absence of
  credentials may change how each behaves but cannot be substituted for
  verified no-egress/no-dispatch controls. `initStripe` can create a managed
  webhook if `REPLIT_DOMAINS` is present; no production endpoint should be
  inferred from a development-domain variable.
- The already installed systemd service has an independent binding pre-check
  followed by an unconditional activation denial. The previous harmless
  service controls and Node/Sharp synthetic check passed in operator-supplied
  VM output; neither ran the API. This review does not change the unit.

**Admission gate:** inventory module-evaluation side effects as well as all
thirty entrypoint tasks, classify each as read-only, local write, remote call,
outbound message or device command, and give each an explicit synthetic-only
policy. Prove dangerous actions remain denied under the intended credentials
and network policy before any separately approved application-start test.

## Next controlled sequence

The first-admin evidence and negative/positive admission matrix are prepared
in [PILOT_FIRST_ADMIN_AUTH_QUALIFICATION.md](PILOT_FIRST_ADMIN_AUTH_QUALIFICATION.md).
They do not modify or qualify the installed signed release.
The [signed browser/API identity-path comparison](PILOT_IDENTITY_PATH_COMPARISON.md)
shows the public setup exposure is shared by local and hosted modes; neither
path was selected or activated.

1. Resolve identity ownership and first-admin admission without moving
   workspace credentials into the VM or expanding outbound access.
2. Extract a complete exact-release schema/privilege plan and rehearse it
   against a separate disposable synthetic database. Preserve the existing
   PostgreSQL cluster; do not overwrite an existing database or role.
3. Add or prove explicit startup-side-effect controls and a readiness check
   that distinguishes a bound port from successful schema/auth/worker admission.
4. Only after independent review of those results, plan an operator-approved
   synthetic API acceptance. That is a **separate** activation decision, not
   a consequence of this static review.
