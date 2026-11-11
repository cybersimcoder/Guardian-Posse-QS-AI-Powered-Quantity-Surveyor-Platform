# Full-interface hosted read API — default-off deployment candidate

## Deployment wiring prepared after preview verification

The protected preview of commit `488d1bb6` was inspected after the administrator
cleared Vercel deployment protection. `/account/email` displayed hosted email
settings unavailable and loaded no Clerk UI/resources. `/local-account` rendered
its form with "Failed to fetch." These are observed entry states, not successful
authentication. They do not establish that the Clerk keys are invalid.

The static deployment still blocks all APIs by default. A new explicit build
selection prepares the existing full-interface hosted read backend without
exposing the legacy server or native local-account APIs:

- `GP_QS_READ_API_DEPLOYMENT_BUILD=1`
- `GP_QS_READ_API_VERCEL_TRANSPORT=vercel-node-raw-v1`
- `GP_QS_READ_API_ENABLED=1`
- The production frontend and server-only inputs listed below must all validate.

With those inputs, the existing `build-static-site.mjs --build` command validates
configuration before launching frontend builders, builds the twelve frontends,
checks the assembly inventory and packages `.vercel/output` using Build Output
API v3. Exactly three Node 22 functions are emitted at the existing API paths.
Their exact routing rules precede the otherwise unchanged API/private-file
denials and static routes. There is no generic `/api` forwarder. No key,
connection string, session signing material or inventory is copied into public
output. All `GP_QS_READ_API_*` inputs are removed from every frontend/preparation
child environment, including sibling apps and disabled builds.

The function package includes only the explicit read-API source closure, the
existing verified email/admin resolver and pinned SDK/driver dependencies.
It does not import the legacy application, pool singleton, Governor, local Hub
account handlers or payment SDK. A fresh output is required; the final
`config.json` is written only after successful artifact copies. Failures are not
retried or repaired automatically.

This is **not automatic activation**: normal Preview builds leave the flag off,
and enabled Preview builds refuse before frontend execution because this identity
profile intentionally requires Production. Production credentials must not be
reused to make a random protected Preview domain appear authenticated.
Vercel protection and Clerk authentication are different layers.

### Remaining live acceptance sequence

1. Independently verify the canonical production domain, Clerk production
   instance/issuer, DNS/TLS, exact Vercel Production variable scope and the
   separately scoped read-API secrets. A generic Next.js variable name is not a
   substitute for the names consumed by this React/Vite build.
2. Verify real PostgreSQL schema compatibility, SELECT-only permissions,
   certificate trust, user linkage and subscription/product entitlement policy.
   Do not create or migrate users, grant subscriptions or change admin policy
   just to make a sign-in pass.
3. After separate production-activation approval, qualify the Vercel adapter's
   actual Host/raw-header/original-path behavior, trusted forwarded HTTPS,
   unsigned/expired-token rejection and cold/warm failures on the canonical host.
   The explicit transport selector is an operator assertion, not proof of proxy
   custody. A platform header mismatch must fail closed, not be papered over.
4. Let the account owner complete real Clerk sign-in privately, then verify
   exchange, subscription status and authorized project reads. Verify sign-out,
   denial cases and account-email continuity separately. No authenticated
   end-to-end success is established by mocked tests or a successful deployment.

Native local Hub sign-in remains a separate identity authority backed by its own
Hub database and API. It is intentionally NOT made available on Vercel. This
change cannot make an offline/local account into a hosted account or grant cloud
permissions. A Vercel page showing the local form is not an operational local Hub.
The full application has other API-dependent screens; this three-endpoint read
slice does not make uploads, edits, billing, CRM or native workflows functional.

### Source references

- `scripts/vercel/read-api-deployment.mjs`: exact-route Build Output API plan,
  bundle closure checks and inventory-bound static handoff.
- `artifacts/api-server/src/hosted/read-api/vercel-entry.mjs`: explicitly opted-in
  Vercel transport entry, otherwise disabled.
- Vercel Build Output API configuration:
  https://vercel.com/docs/build-output-api/configuration

Enhancement opportunities requiring separate decisions: a dedicated test Clerk
instance/canonical staging origin for end-to-end Preview acceptance; replacing
the misleading local-account prompt in hosted-only builds; product-specific
entitlements and a qualified production database connection; server deadlines
and distributed rate limits. Do not silently weaken the production identity
guards, expose native authentication or imply that these are already complete.

### Verification of the new deployment wiring

634 focused source/mocked checks passed: 537 in the checkout and 97 in a private
byte-matched copy using retained dependencies. An initial hook-test launch was
blocked by the checkout's absent TypeScript dependency; it passed in that private
copy. No package installation was performed. All test processes used a cleared
environment and a separate network namespace.

The real bundler then emitted the new Vercel entry as a 762,091-byte CommonJS
function in an isolated private copy. Explicit source/dependency closure checks
passed. The package helper verified and copied 683 retained earlier-head static
files and emitted three private function folders plus `config.json`: 690 files.
Those assets are NOT a fresh twelve-app build or current frontend acceptance.
Disabled cold/warm invocations of the new bundled entry returned no-store 503
without provider, DNS, network or listener attempts. No live credentials, Clerk
session, database, Vercel transport, page or sign-in was tested by this run.

The historical verification records below describe their own input snapshots;
they must not be presented as additional acceptance of the new build path.

This composition targets the existing Guardian QS interface and existing
`public.users`, `public.qs_projects`, photo/BOQ and synchronized Stripe tables.
It does not select or substitute the restricted customer workspace, import the
Governor API or expose the full legacy server. Source implementation and mocked
tests are not deployment, real sign-in, PostgreSQL or production acceptance.

## Exact boundary

- `POST /api/auth/clerk-exchange`: verify a Clerk session, its live session/user
  status and a verified email; mint an API token. No body, account provisioning,
  access grant, payment or database write is accepted.
- `GET /api/stripe/subscription-status`: verify the Clerk bearer directly,
  because this call runs before the full-interface `AuthProvider`. The optional
  legacy `email` query is checked against verified identity, never used to choose
  another account. Only one such query field is allowed.
- `GET /api/projects`: accept only this profile's signed API session; recheck
  the live Clerk session/user and current verified email/admin resolution, then
  check application access before reading projects. No query parameters,
  project creation, detail endpoints, uploads or other application APIs exist.

Every other path/method is denied before loading provider/driver dependencies.
Requests must target the selected canonical HTTPS origin. Cross-site requests,
foreign Origin headers, unexpected bodies/framing and absent/non-Bearer
authorization are denied. Cookies alone never select identity. No CORS wildcard,
proxy/header-based identity, local-operator token or implicit demo response is
introduced. The core uses Fetch Request/Response. The Node req/res adapter is
packaged only by the explicit deployment-build opt-in described above; mocked
adapter tests are **not** Vercel transport qualification.

## Identity, access and compatibility

The production dependency loader lazily imports Clerk, pg, jsonwebtoken and the
existing verified-email resolver. It never imports legacy app.ts, index.ts,
auth.ts, security.ts, the root router, the shared pool singleton or Stripe SDK.
The existing resolver retains verified-secondary-admin preference; no allowlist
or role is changed. API token fields preserve the normal interface's exchange
contract and add a dedicated scope, Clerk session ID, HS256 algorithm, canonical
issuer/audience and maximum 30-day lifetime matching the legacy maximum.
Every protected read rechecks Clerk session expiry/revocation, user lock/ban,
verified email and current admin status. A changed identity/role requires a fresh
exchange; a stale token does not retain its earlier authority.

The new signing input is scoped to this backend. Its token is NOT claimed to
work against other legacy endpoints or customer/Governor profiles.

Access retains the existing admin policy and `users`-linked subscription status,
but now requires non-admin `active`/`trialing` subscriptions to have a known,
strictly future billing-period end. Exact expiry and past ends deny; missing
ends are inactive, and malformed timestamps/clock failures are unavailable.
There is no implicit grace period. UTC epoch seconds are validated before
conversion, and time is checked after each access query rather than cached in
the session. The existing server-verified admin billing bypass is unchanged.
This uses the server clock and persisted period; neither clock accuracy nor
Stripe synchronization freshness is established by this source check.
Missing linkage is inactive; query
failure is unavailable, never optimistic access. This slice does not invent a
product-family access policy, grant trials, refresh synchronized Stripe data or
prove synchronization freshness. Before customer exposure, approve the intended
full-platform/product entitlement policy and qualify it against the real schema.
The frontend admin shortcut is only existing presentation behavior: the API
independently verifies identity/admin membership on the server.

Non-admin project queries bind verified owner email. Existing verified admins
retain the existing all-project read policy; there is no new privileged email.
An additional owner check refuses inconsistent returned rows. Response mapping
retains the normal project-list contract, photo count and completion calculation,
without owner-email leakage. A single correlated-aggregate query replaces the
legacy per-project query loop. More than 500 projects returns unavailable rather
than silently presenting an incomplete list.

Mock query fixtures assert parameterization, mapping and defensive checks; they
DO NOT execute SQL, emulate SQL filtering, prove table compatibility or qualify
database permissions/concurrency.

## Default-off configuration — names only

Activation requires Node 22, `GP_QS_READ_API_ENABLED=1`, `VERCEL=1`,
`VERCEL_ENV=production` and a valid existing full-interface production selection:

- `GP_QS_MULTI_APP_PRODUCTION_HOSTED_ACCOUNT`
- `GP_QS_MULTI_APP_PRODUCTION_CLERK_PUBLISHABLE_KEY`
- `GP_QS_MULTI_APP_PRODUCTION_CLERK_ISSUER`
- `GP_QS_MULTI_APP_PRODUCTION_ORIGIN`

Additional server-only inputs:

- `GP_QS_READ_API_CLERK_SECRET_KEY`: production Clerk server credential.
- `GP_QS_READ_API_DATABASE_URL`: PostgreSQL URL, without query/hash overrides.
- `GP_QS_READ_API_SESSION_SECRET`: independently generated signing material,
  at least 32 characters; presence/length does not establish entropy/custody.

Never put private inputs in VITE_ variables, chat, logs, examples or receipts.
Only configuration consistency/presence is checked here; production issuer/key
ownership, domain/TLS and actual permissions remain unverified. Conflicting
customer/Governor, local, ephemeral-test or unknown scoped selectors refuse.
Configuration is snapshotted for each instance. Private/public input changes
require a fresh instance. Failed initialization remains failed; there is no
automatic initialization retry. No credential values are returned or logged.

## Request resources and frontend support

The driver is limited to two pooled connections, verified TLS certificates,
three-second connection/statement timeouts and idle exit. It does not create a
schema. These settings are source configuration, not hosted lifecycle evidence.
The request budget is 120 per minute and at most eight in-flight operations
**per instance**, not global abuse protection. The core has no timer, scheduler,
listener or migration. The separate transport adapter uses only a bounded
body-completion timer, described below. Clerk latency,
shared throttling, cancellation, transport custody and distributed quotas still
need separate qualification; no end-to-end request deadline is claimed.

The full-interface access helper now obtains a Clerk token explicitly, refuses
external/ambiguous API bases and validates response booleans. Loading is visible
rather than a blank render. An unavailable access check is shown as an error with
retry, not mislabeled an unpaid subscription. These support changes preserve
offline/local mode, which does not render ClerkGate. They do not configure Clerk,
change an account or rebuild the existing static preview.
The existing `useGetProjects` hook now waits for a ready, verified session, keys
its cache by identity authority/user, and obtains a fresh API token for its
request rather than racing startup or forwarding a prior account's stored token.
Local sessions retain their own `getApiToken` authority. This does not change
other project-fetching hooks or promise all application screens are qualified.
The hook tests compile just this module in memory with scripted query/auth/fetch
boundaries; they do not render React or qualify browser cache behavior.

## Dormant Node/Vercel-signature adapter

`artifacts/api-server/src/hosted/read-api/node-adapter.mjs` exports an async
`(req, res)` handler and an injectable factory. It remains outside automatic
function discovery. The opt-in build references a separate Vercel entry; default
static builds retain the existing API denial.
It does not start a server, read configuration at import, or load provider/driver
modules while handling default-off requests.

The adapter requires a selected canonical HTTPS origin and one matching Host.
It never derives the origin or identity from Forwarded, x-forwarded-host,
cookies or user metadata. By default it requires an encrypted socket.
`trustVercelProxy: true` is an explicit composition-time option, not something
an inbound header or VERCEL flag can enable. That option accepts only one exact
x-forwarded-proto HTTPS assertion with the canonical Host. It is an assertion
about a trusted deployment entry, **not proof** of proxy custody. Before using
it, independently verify Vercel's overwrite/forwarding behavior, custom-domain
Host handling, platform protection, TLS termination and function invocation
boundary. The separate Vercel entry now opts in only when its explicit operator
transport selector and the existing production configuration both validate.

Parsed Node rawHeaders and headers must agree. Duplicate headers, arrays,
control bytes, oversized headers/targets, URL authority/path normalization
aliases, unsupported query fields and unexpected framing are rejected before
dispatch. Only the bearer, Origin, fetch-site and zero Content-Length are copied
to Fetch. Header names/values are deliberately strict; real Node/platform parser
behavior, HTTP/2 conversion, cookie coalescing and any preceding body parser
remain hosted qualification gates rather than facts established by mocks.

This is an empty-body API: parsed/raw/buffered payloads are refused. An unfinished
stream is resumed without accumulating chunks, refused on the first nonempty
chunk, and given at most one second to finish. Temporary listeners/timers are
removed on every covered completion/error/abort path. Eight adapter operations
per instance bound body waits and dispatch together. Client disconnect signals
the Fetch request and suppresses output; this does **not** establish cancellation
of an already-running Clerk request or SQL statement.

Responses are buffered before writing, require JSON and an allowed API status,
and are capped at 4 MiB and 1,024 chunks. Only fixed security/no-store headers,
Content-Length, validated Allow and Retry-After are emitted from this adapter.
Upstream Set-Cookie, redirect and CORS headers are not relayed. Invalid responses,
provider/serialization errors and write failures do not include exception
details in returned messages or logs. A response producer or handler that never
settles is **not** assigned an end-to-end deadline here; the size/chunk cap is not
a latency bound. Platform timeout/cancellation and hosted lifecycle tests remain
required. Previously configured platform response headers are not an assertion
this standalone adapter can independently control.

Enhancement opportunities: qualify proxy custody before opting in; establish
least-privilege database ownership/entitlement behavior; then separately approve
function packaging, an exact-route deployment profile and live signed-out/
expired-session acceptance. Add cancellation/deadline behavior only with an
explicit policy for already-running provider/SQL work, rather than promising
that returning a timeout cancels those operations.

## Remaining gates and enhancement opportunities

1. Approve and qualify the entitlement policy and schema, including owner-email
   continuity after a verified email change. No automatic project reassignment
   or entitlement migration is included.
2. The exact dependency graph now bundles, but enabled real Clerk/pg/JWT APIs
   still require acceptance; disabled smoke tests do not prove that path.
3. Qualify the new platform transport adapter: canonical domain/TLS,
   original path and query, body/header normalization, proxy custody, cold/warm
   behavior and bounded failure handling. Its factory/Node stream doubles do not
   prove actual Vercel invocation compatibility. Do not bypass the current API
   denial globally.
4. Test parameterized predicates, joins, ownership, aggregates, status handling
   and least-privilege TLS/role behavior in a separately approved disposable DB.
5. Separately approve activation of the explicit deployment build and verify
   its exact allowlist on Vercel, retaining all other API/private-file denials.
6. Separately authorize live Clerk and hosted API acceptance, signed-out/expired
   sessions, non-owner denials and account-email continuity before production.
7. Add proper project pagination rather than lifting the bounded-list refusal.
   Other application APIs, uploads, payments, workers and realtime features
   remain unimplemented in this slice and must not be advertised as working.

The default Vercel/profile selection, domain, account and secret settings remain
unchanged. The build now has an explicit, default-off packaging branch and the
source CI workflow includes the read-API/deployment suites. No real provider,
hosted database or production activation is established by those source changes.
The unsigned source inventory must match the published source; it remains a
source-byte index, not a release signature or production qualification.

Focused mocked/source checks (no SDK/driver imports, SQL, listener or network):

    node --experimental-strip-types --test artifacts/api-server/src/hosted/read-api/read-api.test.mjs artifacts/api-server/src/hosted/read-api/node-adapter.test.mjs artifacts/api-server/src/hosted/read-api/subscription-expiry.test.mjs artifacts/guardian-qs/src/lib/hosted-read-client.test.mjs artifacts/guardian-qs/src/hooks/use-guardian-fabric.read-api.test.mjs

## Verification recorded for this worktree candidate

365 unique focused/mock/source-regression checks passed, including production
selector, browser configuration, deployment-profile and topology regressions.
The source checkout initially passed 353 with 12 selector cases blocked by the
existing frozen-dependency preflight. Those 12 then passed in a private copy
with byte-identical inputs and the retained dependency tree; every child command
was still injected/mocked. Nothing was installed or built. Tests ran in a
separate network namespace with a cleared process environment.

This is not a full TypeScript project check, frontend build, browser render,
database execution or production SDK acceptance. No active routing/profile,
lockfile, source inventory, HEAD or real Git index was changed. The source
candidate remains uncommitted and the static preview remains its earlier build.

### Node adapter source/mock verification

The focused backend run passed 190 checks: 88 adapter checks and 102 existing
read-API checks. Adapter coverage includes canonical authority, request-target
and header ambiguity, default-off behavior, explicit proxy opt-in, route/method/
query denials, body completion/timeouts/aborts, temporary-listener cleanup,
concurrency release, response caps/serialization/header filtering and composed
mock exchange/access/project flows. The run used a separate network namespace
and cleared environment. Request/response streams were Node EventEmitter
doubles, not a listening HTTP server or the actual Vercel invocation layer.

The previous standalone Fetch-core packaging check passed separately. That
artifact predates this adapter and does not establish the new adapter bundles.
No new packaging build, real Node/Vercel server, browser, SQL, live Clerk,
publication or activation was performed for the adapter source/mock step.

### Subscription-expiry hardening verification

After the earlier database run confirmed the former status-only behavior, this
candidate added strict expiry admission without changing the admin bypass or
product-family policy. The updated focused Node run passed 240 checks, including
exact-boundary comparisons, canonical bigint strings, missing/corrupt periods,
invalid clocks, refresh after time advances, and denial before project SQL.
The production dependency composition's injected clock is forwarded to the
repository and covered by a mocked runtime test.

Fourteen additional scenarios passed against a fresh disposable PostgreSQL 18
database and a SELECT-only fixture role. They exercised the unchanged real
subscription join, bigint decoding, active/trialing boundary cases, missing and
old periods, API denial before project SELECT, out-of-range persisted data and
preserved owner filtering for valid access. The database used synthetic minimal
tables and a private Unix socket; identity verification and time boundaries were
injected. The owned database was stopped and its cluster removed.

These results do not establish live schema compatibility, real Clerk/Stripe,
hosted PostgreSQL TLS or Vercel transport custody. The previous standalone bundle
and local HTTP/TLS evidence predate this repository/runtime change and are not
updated-artifact acceptance. No packaging/frontend rebuild, preview refresh,
inventory refresh, commit, publication or deployment was included in this step.

### Updated adapter packaging and local HTTP/TLS verification

The expiry-hardened source was subsequently frozen into a fresh private Node 22
adapter bundle: 783,540 bytes, eight local source modules, 159 retained dependency
inputs, and zero build warnings. Closure checks and disabled cold/warm smoke
checks passed without application configuration or provider connections.

Twenty-eight real local HTTP/TLS scenarios passed with that adapter bundle.
The original 22 transport checks were retained, including verified fixture TLS,
duplicate headers/framing, default-disabled behavior, opt-in proxy translation,
keep-alive, bounded concurrency and disconnect handling. Six additional scenarios
wired the current Fetch core and repository source to scripted SQL and a clock:
future-period access, exact and past expiry denial, missing-period denial,
corrupt-period 503 and expiry while an access query resolves. Expired or malformed
periods did not reach project SQL.

The current core/repository modules used by these injected-handler scenarios
matched the corresponding frozen bundle inputs. They were not an enabled real
SDK/driver path through the bundle's default export. Authentication and SQL were
scripted; real Clerk, hosted database TLS/schema and actual Vercel proxy custody
remain unqualified.

Two ephemeral loopback listeners ran in a separate network namespace under an
unprivileged identity with a cleared environment. External network attempts were
zero. Both listeners closed and the temporary TLS private key was removed.
The first listener setup attempt stopped before application execution because
the container lacks the `ip` command; a standard-library loopback setup corrected
the private runner, after which the single application test run passed.

No repository source, route binding, build/profile selection, inventory, Git
index, commit, live preview, account or deployment was changed by this packaging
and transport check; only this verification record was appended.
