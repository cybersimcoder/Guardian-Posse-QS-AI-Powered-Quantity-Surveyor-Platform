# Customer workspace — dormant stage A

Status: SOURCE_AND_MOCKED_TESTS_ONLY. Not a deployed service, a working customer
account, production readiness, a completed migration or permission to publish.

Separately approved source-only hardening adds a dedicated entry/output policy
and dormant Node stream adapter. See CUSTOMER_RELEASE_HARDENING.md for its
boundaries. The function packaging plan is documentary and API 503 denials stay
active. Prior B1/B2/B3 evidence does not automatically qualify those additions.

## Baseline and integration target

Prepared on PR65 head `340536973482b99b998b432470659d614d51152d`, stacked on
PR55 head `e8e437c2c21cb5c4aa94b668ae5308ab877132a4`. Neither PR is merged.
The working changes are not staged/committed/pushed. Existing source inventory
policy covers tracked eligible files; new untracked additions need separate
fingerprints until a separately authorized publication preparation tracks them.

## Source flow

Guardian QS production selector -> dedicated customer UI -> same-origin
`/api/customer/*` -> verified Clerk session -> explicitly provisioned stable
principal -> current synchronized product entitlement -> owner-scoped SQL.

The customer UI is separate from legacy subscription/AuthProvider/demo flows.
This release is project metadata only, not the entire multi-app platform.
No application JWT or local token is issued or reused: POST session exchanges
the current verified Clerk session for a request-local principal/access result.
Every subsequent request supplies a fresh SDK session token and repeats identity,
verified binding and entitlement checks. There is no customer credential in
browser storage and no email, owner or role authority from query/body values.

The Fetch Request/Response handler is a dormant composition, not an installed
Vercel function. Node/Vercel ingress adaptation, raw body handling/deadlines,
packaging, same-origin routing and forwarded-header custody still require stage
B/C qualification. Do not point Vercel at the existing API index/app/router.

## Fixed API allowlist

| Method | Path | Authority |
| --- | --- | --- |
| GET | /api/customer/health | Liveness only; no dependency-health claim |
| GET | /api/customer/ready | Verified allowed principal, schema/local configuration only |
| POST | /api/customer/session | Verify and resolve principal, empty body only; no token issuance |
| GET | /api/customer/access | Same verified principal and entitlement |
| GET | /api/customer/projects | Most recent 100 own projects; no pagination promise |
| POST | /api/customer/projects | Create own metadata: name, optional address/clientName |
| GET | /api/customer/projects/:uuid | Own project only; foreign/missing both 404 |

No query parameters, other methods or routes are admitted. Unknown routes do
not reach authentication/SQL. Nonmatching origins fail closed. Bodies are
bounded at 4096 bytes; extra project properties are rejected. Errors are generic,
no-store and do not contain tokens, SQL diagnostics or customer content.
The budget is 120 authenticated-path attempts/minute/instance, not a distributed
rate limiter or a substitute for separately qualified ingress protection.

## Identity, access and email continuity

`gp_customer.principals` is operator-provisioned only. No application endpoint
creates/enables a binding, assigns an administrator, enrolls a user or links a
legacy record by an email. A binding requires the exact issuer + stable Clerk
subject + a canonical access email still verified by that identity.

Existing entitlement is read from users and synchronized Stripe product tables,
matching an operator-selected product_family, active/trialing subscription,
future period end and active recurring product/price. No Stripe HTTP call,
checkout or webhook is introduced. Product-family identity, synchronized-table
shape/currency and the intended access policy are unestablished prerequisites,
not authentic selections made by this source. Missing/malformed state denies or
returns 503; there is no trial or administrator bypass.

New projects belong to the principal UUID, not an email. Existing qs_projects
are NOT adopted. If the bound verified email remains, changing primary email
does not move ownership. Removing its verification blocks workspace access until
an authorized continuity review updates the binding. A new email cannot claim
another subject's projects. Binding provisioning and legacy migration each need
separate approval and evidence.

Each project SQL statement rechecks binding + subject + verified-email set +
product entitlement. This narrows revocation races but does not claim serializable
revocation, multi-region consistency or PostgreSQL isolation from mocks.

## Dormant SQL definition and rollback

`sql/customer-workspace-v1.sql` defines an isolated schema. It is not imported
by the application, applied at startup or executed in this stage. It creates
no principal/customer/entitlement. Do not use runtime DDL or automatic seeds.

Later qualification must verify schema/mirror compatibility and least privileges:
runtime SELECT on principals/schema version and required entitlement tables;
SELECT/INSERT only on customer projects; no binding writes, legacy writes,
DDL, superuser or schema ownership. Provisioning is separate operator authority.
No database, role, grants, backups or provider account has been created here.

Rollback is disable the new profile, revert approved routing/frontend and retain
the isolated data for review. Do NOT drop the schema or erase customer projects
as an automatic rollback. Backups and restoration must be tested before release.

## Configuration contracts — names only, not instructions to enable

Frontend Production-only, Guardian QS frontend-build child only:
- GP_QS_PRODUCTION_HOSTED_ACCOUNT (default off; enabled value 1)
- GP_QS_PRODUCTION_CLERK_PUBLISHABLE_KEY
- GP_QS_PRODUCTION_CLERK_ISSUER
- GP_QS_PRODUCTION_ORIGIN

The selector validates HTTPS canonical origins and binds the production frontend
key host to the issuer. It rejects preview opt-in/conflicting Vite inputs. Only
the QS frontend gets mapped SDK settings and the restricted workspace selector.
Scoped inputs and all GP_CUSTOMER_* backend inputs are removed from every child.
This is child-environment scoping, not isolation from the build host, plugins or
dotenv files. Prior preview behavior remains separate and default off.

Backend runtime only:
- GP_CUSTOMER_API_ENABLED (default off; requires Production)
- GP_CUSTOMER_CLERK_ISSUER, GP_CUSTOMER_ORIGINS (JSON canonical HTTPS origins)
- GP_CUSTOMER_CLERK_PUBLISHABLE_KEY, GP_CUSTOMER_CLERK_SECRET_KEY
- GP_CUSTOMER_PRODUCT_FAMILY
- GP_CUSTOMER_DATABASE_URL (PostgreSQL, no query options; verified TLS required)

No domain, instance, product or authentic credential has been selected. Supply
secrets through approved secure host configuration only. Configuration/key shape
checks do not prove issuer ownership, DNS, OAuth, service availability or custody.
Rotation of selected runtime inputs fails closed until a fresh service instance.

## Gates still withheld

B: provider-adapter/driver and frontend compilation, hosted ingress packaging,
disposable PostgreSQL schema/query/isolation/rollback tests, production-shaped
build and public artifact review. Mock results are not these results.

C: final domain decision, intended Clerk production instance, DNS/certificates,
Google OAuth, product/access mapping, database/roles/backups, live signed-in
acceptance with an explicitly authorized test account. No development sign-in
is required from the owner by this stage.

D: fresh exact-head integration review, commit/push/PR merge approvals,
production mapping/routes, public exposure, monitoring, recovery and promotion.
`vercel.json` remains unchanged: API denials still return 503. Twelve static
frontends remain the existing output; this source does not qualify them all as
authenticated customer applications.

Governor, native/codec execution, Isabelle, AI providers, uploads, checkout,
email sending, existing data migration and unrelated PRs remain excluded.
