# Composer isolated workspace API — dormant source candidate

This profile is source-only and default off. It does not remove any active 503,
mount an Express router, emit a Vercel function, apply SQL, change credentials or
enable the Composer frontend. There is no deployed backend or verified real
Clerk sign-in established by the source tests in this change. Importing its modules opens no
listeners/connections and reads no process environment.

## Scope and separation

The candidate implements the existing create → reopen → brand → explicit launch
UI contract, not the legacy customer administration API:

| Method | Exact path | Purpose |
| --- | --- | --- |
| GET | `/api/white-label-customers/me` | List at most five owned workspaces, `canProvision: false` |
| POST | `/api/white-label-customers/self-service` | Create one owned workspace and audit record |
| GET | `/api/white-label-customers/:slug/workspace` | Owner-only branding, audit and approval digest |
| PATCH | `/api/white-label-customers/:slug/workspace` | Owner-only branding; reset to onboarding |
| POST | `/api/white-label-customers/:slug/launch` | Record explicit application launch approval |
| GET | `/api/white-label-customers/ready` | Authenticated schema/configuration check, not hosted acceptance |

Queries, encoded paths, unknown routes and unsupported methods are rejected
before provider or SQL work at the Fetch-normalized path boundary. Fetch/URL
normalization can already have removed raw dot segments; the future ingress
must additionally reject raw encoded/ambiguous paths before normalization.
No permissive `/api/*` forwarding is introduced.
Telemetry, evidence feeds, invitations, users, admin provisioning, API keys,
licenses, billing, native installs, public directories and account changes are
not included. Existing UI panels that call those separate services remain
unavailable; this is not a fully operational legacy workspace dashboard.

The schema is **gp_composer**, separate from `gp_customer`, `qs_projects` and
legacy `white_label_*` tables. Existing workspaces are not migrated, adopted or
linked. Branding here is owner-private; this profile does not publish a partner
directory. Slugs are unique within this profile, not across legacy databases.
If a later release needs legacy continuity, that needs an explicit migration
decision before activation; do not silently seed the new tables.

## Identity and authorization

Every allowed request needs an explicit Clerk session bearer. The Clerk SDK
cryptographically verifies it as a session token with the one configured
authorized party. A separate Clerk user lookup supplies currently verified
email status and rejects a banned/locked/mismatched user. Email is discarded
after verification. The issuer plus stable `user_*` subject is the owner key;
same-email accounts and different issuers never inherit a workspace.

The SDK receives only the bearer, never browser cookies. The application
checks issuer, authorized party, expiry, subject and verified-email shape again.
Nothing issues a local JWT, session cookie, admin grant or product entitlement.
This does not promise immediate global session revocation: provider token
semantics and live provider behavior remain to be qualified.

Only owned workspaces appear in the directory; foreign/missing detail and
mutations both return the same 404. `superuser` means this workspace's owner,
not a platform administrator. Client owner/role/license fields are rejected.
All SQL uses parameterized issuer/subject conditions; there is no email join.

## Data, transactions and limits

`sql/composer-workspace-v1.sql` is a dormant definition for a fresh schema.
It creates no role, workspace, user, entitlement or grant. It is never imported
or executed on application startup. It must not run against production without
separate backup/restore, migration and least-privilege approval.

Creation serializes on a per-identity PostgreSQL advisory transaction lock
before counting the five-workspace cap. Create, brand and launch each commit
workspace state plus audit atomically. Brand and launch lock the owned row.
Read detail uses a repeatable-read snapshot. Audit ordering uses a per-workspace
revision, not transaction timestamps, so concurrent updates cannot misorder
approval history. Branding changes reset status to onboarding; an explicit
`{"confirmLaunch":true}` is required for another launch.

Runtime grants must be restricted to schema USAGE; schema_version SELECT;
workspaces SELECT/INSERT and UPDATE on only the documented branding/status/
revision/timestamp columns; audit SELECT/INSERT. No owner-column UPDATE, audit
UPDATE, DELETE, TRUNCATE, DDL, superuser or schema/table ownership. This is
application-enforced owner scoping, not PostgreSQL row-level security or
protection against theft of a database credential. Use a dedicated role with no
legacy/customer-schema access.

All responses are JSON and no-store, with generic errors. JSON input is bounded
to 4096 bytes; mutations require the canonical Origin in addition to the bearer.
There is a bounded per-instance 120-attempt/minute budget, not distributed abuse
protection. The response deadline is six seconds; SQL statement/connect limits
are three seconds with verified TLS. A deadline or disconnect may occur after
a dispatched write commits. 503 outcomes are unconfirmed; do not automatically
retry writes. Reconcile the directory/detail before manually retrying.

## Runtime selection — names, not permission to enable

`createComposerHandler` in `artifacts/api-server/src/composer/composer-runtime.mjs`
is a Fetch handler factory, not a selected build profile.
Selection requires all of these runtime-only inputs:

- `GP_COMPOSER_API_ENABLED=1`, with `VERCEL_ENV=production`.
- `GP_COMPOSER_ORIGIN`: one canonical HTTPS origin.
- `GP_COMPOSER_CLERK_ISSUER`: the intended production HTTPS issuer.
- `GP_COMPOSER_CLERK_PUBLISHABLE_KEY`: live key whose encoded host matches issuer.
- `GP_COMPOSER_CLERK_SECRET_KEY`: live server key supplied securely.
- `GP_COMPOSER_DATABASE_URL`: PostgreSQL URL, explicit user/password/database, no query options.

Local/test modes and unknown `GP_COMPOSER_*` settings refuse selection. The
server pool enforces certificate validation, not URL-supplied TLS overrides.
Connection fields are explicit, without falling back to ambient `PG*` inputs.
Configuration is frozen per instance; rotation needs a fresh instance. Failed
initialization stays failed for that instance instead of retrying provider/SQL.
Scoped backend inputs are stripped from all frontend build children. This is
environment hygiene, not isolation from a build host or dotenv files.

The existing frontend gate `GP_QS_COMPOSER_PRODUCTION_SIGNIN` remains separate
and off by default. A future qualified ingress must verify the frontend/backend
origin and issuer agree, and must not route this profile alongside the legacy
router at the same public paths.

## Dormant Node/Vercel deployment adapter

`composer-ingress.mjs` bridges an unconsumed Node request stream to the Fetch
application. `composer-vercel.mjs` composes that bridge with the runtime without
automatic function discovery. Neither module changes active deployment routing.
The separate adapter gate `GP_QS_COMPOSER_VERCEL_TRANSPORT=vercel-node-raw-v1`
requires an operator's prior qualification of Vercel Node raw-stream, canonical
host and HTTPS custody. This marker and matching forwarded headers are
prerequisites and consistency checks, **not proof** of TLS or a trusted proxy.
The wrapper requires an actual Node IncomingMessage, helpers/body parsing off,
production-only runtime selection and exact frontend/backend origin, issuer
and live publishable-key agreement. Configuration changes require a fresh
instance. Private configuration is not written into the bundle.

Before constructing a URL, the bridge checks the raw request-target against
the same six operations used by the application. It rejects queries, fragments,
encoded paths, dot-segment aliases, app-prefixed APIs and unknown methods.
It rejects duplicate headers (including authorization), ambiguous authority,
conflicting framing, content encoding other than identity, parsed/decoded
streams, GET bodies and lengths that do not match. Headers are bounded to 64
pairs/16 KiB total/8 KiB per value; bodies to 4096 bytes, including chunked input.
Only authorization, origin, content type and fetch-site metadata reach the app.
Cookies and forwarded identity are never passed as authentication.

The six-second adapter deadline includes transport verification, body reading,
runtime initialization, application execution and response collection. Response
disconnect signals propagate to the Fetch request; this cannot roll back an
already dispatched write. Invalid/non-JSON/redirect/cookie/over-512-KiB responses
fail closed with an uncertain 503, and the bridge does not retry. Responses
retain private/no-store, nosniff and restrictive CSP headers.

`scripts/vercel/composer-function-package.mjs` offers an explicitly requested
**in-memory** dependency bundle and a pure Build Output API plan, not a deploy
command or assembled release. Planning additionally requires
`GP_QS_COMPOSER_DEPLOYMENT_BUILD=1`. The plan adds method/path-limited Composer
routes before an unchanged copy of the static routing rules; all other APIs
stay denied. The function independently checks the raw original path. The
future launcher must preserve that request-target rather than replace it with
the internal function destination. No handler is placed under automatic `api/`
discovery, no `.vercel/output` is emitted and no profile is selected.

The Node 22 CommonJS bundle includes only Composer source, the two identity
configuration selectors and installed dependency closure. Standard Node builtins
and optional, unused `pg-native` are the only permitted external imports.
The graph rejects the broad Express server, workspace libraries, SQL, source
maps and native add-ons. Existing pnpm linked dependency stores are resolved
only from the installed direct dependencies, not arbitrary metadata paths.
The default-off module shape and synthetic enabled cold/warm round trips are
tested with the real bundler; identity/database calls remain mocked.
The two adapter/build markers and all `GP_COMPOSER_*` inputs are stripped
from frontend children.

**Why this separation:** enabling only the Composer contract avoids accidentally
publishing legacy administration, telemetry or unrelated customer APIs. Raw-path
and stream checks prevent a platform/body parser from silently changing the
security boundary. A separate deployment artifact and hosted custody test remain
necessary; local HTTP and bundle checks are not Vercel acceptance. Further
opportunities requiring sign-off are a reviewed static-artifact assembler,
distributed request limits, monitored schema rollout and a separate-account
ownership test on the intended production database.

## Private pilot package

`buildComposerPilot` in `scripts/vercel/build-composer-pilot.mjs` is a
separately invoked Node 22 build helper. It requires the existing Composer
deployment and configuration gates. It builds only the Composer frontend
plus the isolated function. It does not select a deployment profile, invoke
the hosting provider, or create `.vercel/output`.

The candidate lives in `dist/composer-vercel-output/output/`. It includes
only Composer static files and `api/composer.func`. Both `index.html` and
`workspace.html` are required, including their referenced local resources.
The workspace deep link serves its own entry, rather than falling back to a
different app. Only the existing six Composer API operations can reach the
function. Other API requests stay denied; other apps are not included.
The package's no-index header is **not** an access control. Configure and
verify private hosting separately before sharing a test link.

`qualification.json` stays outside `output/` and records file digests;
`productionReady` remains false. Output must be new. A failed build leaves
an incomplete marker and never cleans or reuses the candidate. The normal
static publication path and `vercel.json` are unchanged.

Use only synthetic configuration and disposable dependencies for local
qualification. The first hosted acceptance is owner sign-in, create,
reopen, and explicit launch on the approved private hostname, followed by
an independent second-account denial. Reviewer invitations, telemetry,
Hub evidence and licensed module access are outside this package.

## Verification and remaining gates

Run the mocked HTTP/runtime suites and build scoping contracts:

```sh
node --test artifacts/api-server/src/composer/composer-app.test.mjs \
  artifacts/api-server/src/composer/composer-runtime.test.mjs \
  artifacts/api-server/src/composer/composer-ingress.test.mjs \
  artifacts/api-server/src/composer/composer-vercel.test.mjs \
  scripts/vercel/composer-function-package.test.mjs \
  scripts/vercel/build-service.test.mjs
bash scripts/qualification/test-composer-postgres.sh
```

The PostgreSQL harness starts an owned disposable cluster on a private Unix
socket, with no TCP listener, no host `DATABASE_URL` and a non-owning runtime
role. It applies only the new schema in that fixture, exercises real driver
transactions, ownership, concurrent cap enforcement, audit rollback and
privilege denial, then stops/removes the owned fixture. TLS is deliberately off
only for this local socket fixture; it is not hosted TLS evidence. The regular
PostgreSQL test file skips unless selected by this harness. CI explicitly runs
the harness and does not count that skip as PostgreSQL acceptance.

Remaining work requires a separate approval and evidence:

1. Review the private static-plus-function artifact and qualify actual
   Vercel raw-body/header/HTTPS custody,
   original-path preservation, cancellation and cold/warm operation. The local
   bundle checks do not establish hosted launcher or deployment acceptance.
2. Verify production Vercel project access, exact environment scope, Clerk
   instance/domain/OAuth, frontend/backend configuration agreement and TLS.
3. Approve fresh schema/role/backups/restore and any legacy migration policy.
4. Verify real Clerk sign-in with an authorized account, create/reopen/update/
   approve a test workspace, and prove another account cannot access it.
5. Approve routing/deployment/monitoring and rollback. Disable only the new
   profile on rollback; do not automatically drop saved customer data.

Source/mock and disposable SQL checks are not production acceptance. The
existing API-denial rules remain in place until that separate rollout.
