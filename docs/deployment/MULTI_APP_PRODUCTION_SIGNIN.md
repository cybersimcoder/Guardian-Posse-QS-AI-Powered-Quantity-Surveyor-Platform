# Multi-app production sign-in — inactive source candidate

This separates hosted production identity from the existing dedicated customer
workspace. It is source and mocked-test work only. Nothing here changes Vercel
settings, domains, keys, accounts, permissions, routes or deployments.

## Why a separate selector

The previous `GP_QS_PRODUCTION_*` selector deliberately selects the limited
customer workspace as well as production Clerk identity. That contract remains
unchanged, including its dedicated customer API/package qualification gates.
The earlier guarded development-instance Preview selector remains restricted
to its original sign-in branch. Neither is broadened by this change.

The new selector configures only Guardian QS's existing multi-app frontend.
It never selects `VITE_GP_CUSTOMER_WORKSPACE`, activates an API, enrolls a
principal, grants an entitlement or changes a sibling application's identity.
An authenticated Clerk account is not application authorization.

## New default-off inputs

The source accepts these scoped names only:

- `GP_QS_MULTI_APP_PRODUCTION_HOSTED_ACCOUNT`
- `GP_QS_MULTI_APP_PRODUCTION_CLERK_PUBLISHABLE_KEY`
- `GP_QS_MULTI_APP_PRODUCTION_CLERK_ISSUER`
- `GP_QS_MULTI_APP_PRODUCTION_ORIGIN`

The opt-in flag must be `1`, `VERCEL` must be `1` and `VERCEL_ENV` must be
`production`. A Preview/local build is refused. Disabled or absent flag with
orphaned scoped inputs, unknown scoped names, conflicting customer/Preview
selection, inherited Vite identity settings or local-operator settings is
refused before any child launch. Rejected values are not printed.
The conflicting legacy names include `GP_AUTH_MODE`,
`GP_LOCAL_OPERATOR_ACCESS` and `VITE_GP_LOCAL_OPERATOR_ACCESS`; they must be
absent when this new production selection is explicitly enabled.

The issuer and site must be canonical HTTPS origins with valid DNS-shaped
hostnames. The production-shaped Clerk frontend key must canonically encode
that exact issuer hostname. Development-instance issuers and development keys
are refused. These are consistency checks, not proof of DNS ownership, TLS
deployment, provider account ownership or OAuth configuration.

Only the Guardian QS frontend-build child receives the derived frontend
identity inputs. Preparation, tests and sibling frontend children do not
receive the new scoped key/inputs. Existing customer backend inputs continue
to be stripped. This does not assert that every unrelated inherited legacy
environment variable is removed by the existing launcher.

## Browser and interface boundary

The browser checks the new opt-in flag, production build markers, exact
current origin, issuer/key correspondence, direct transport and conflicts
before Clerk provider rendering or managed-host key derivation. A build opened
on a different origin fails closed rather than falling back to local identity.
The existing multi-app router, self-service email page, application gates,
offline/native path and separately selected customer workspace are retained.

Production mode does not start the main entry's canned demo-fetch interceptor
or PostHog bootstrap. This does not remove existing HTML-level tracking tags.
Disabled/default mode preserves their existing behavior. No existing
public demonstrations, application authorization or backend routes are expanded
by that startup suppression.

An already-built local-mode artifact cannot gain hosted sign-in by promotion
alone. A separately approved fresh build with independently verified
Production-scoped inputs is required. Setting only Next.js-named frontend
variables is not this React/Vite selector's configuration contract.

## Qualification still required

No authentic Clerk inputs, provider sign-in, domain change, database query,
full frontend build, function activation, source publication or production
promotion is established by mocked tests. Before any activation:

1. Independently verify the production Clerk instance, canonical domain and
   identity-provider/redirect configuration.
2. Verify effective Vercel project, branch/environment scopes and protection.
   Keep production inputs out of Preview; do not bypass deployment protection.
3. Choose the intended frontend mode explicitly. The dedicated customer API
   remains inactive and the active static profile's API denials remain intact.
4. Obtain separate authorization for a fresh build and deployment. Qualify
   signed-out rendering before any account action, then separately qualify
   real identity and application/backend authorization.

The available Clerk connection previously reported development; that is not
evidence of the keys stored in Vercel. Vercel project read access was unavailable
in the previous investigation. Neither is silently treated as verified here.

Retained improvement opportunity, not implemented here: the legacy/full
Guardian QS preview's main JavaScript bundle was about 17.73 MB. Code splitting
and a separate public entry deserve their own scope and performance acceptance;
the smaller dedicated customer entry is not proof the full interface is optimized.
