# Composer isolated workspace API — dormant source candidate

This profile is source-only and default off. It does not remove any active 503,
mount an Express router, emit a Vercel function, apply SQL, change credentials or
enable the Composer frontend. There is no deployed backend or verified real
Clerk sign-in established by this change. Importing its modules opens no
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
is a Fetch handler factory, not a platform function or a selected build profile.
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

## Verification and remaining gates

Run the mocked HTTP/runtime suites and build scoping contracts:

```sh
node --test artifacts/api-server/src/composer/composer-app.test.mjs \
  artifacts/api-server/src/composer/composer-runtime.test.mjs \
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

1. Select/qualify a narrowly routed Node/platform ingress, raw-body/header/HTTPS
   custody, request cancellation, dependency closure and cold/warm packaging.
   No platform adapter or activation is provided here.
2. Verify production Vercel project access, exact environment scope, Clerk
   instance/domain/OAuth, frontend/backend configuration agreement and TLS.
3. Approve fresh schema/role/backups/restore and any legacy migration policy.
4. Verify real Clerk sign-in with an authorized account, create/reopen/update/
   approve a test workspace, and prove another account cannot access it.
5. Approve routing/deployment/monitoring and rollback. Disable only the new
   profile on rollback; do not automatically drop saved customer data.

Source/mock and disposable SQL checks are not production acceptance. The
existing API-denial rules remain in place until that separate rollout.
