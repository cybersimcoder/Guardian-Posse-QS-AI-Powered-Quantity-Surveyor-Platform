# Hosted sign-in email settings

## Purpose and authority

Guardian QS delegates email management to Clerk's signed-in profile UI.
The application does not rewrite an email, mark an address verified, assign a
role, create a password, or adopt an email from a URL or browser storage.

The control appears in desktop and mobile navigation only for a loaded,
signed-in Clerk context with a provider profile opener. The local-account page
also explains the distinction between cloud email settings and local Hub
accounts. Local or unknown authorities cannot invoke the cloud opener.

Clerk decides which profile changes are available and performs its configured
verification and reauthentication steps. An invitation or new email cannot be
created just by opening this control.

## Existing access is not automatically migrated

Application authorization includes verified-email-based rules. Keep the
existing verified address until an authorized operator has checked workspace
and role continuity. Changing or removing an address is not authorization to
transfer records, inherit administrator rights, or replace a local Hub identity.
This feature does not change those authorization rules.

## Required hosted setup

Connecting Clerk to a conversation is not configuring an application build.
A functioning hosted sign-in needs the intended Clerk instance, the
application's hosted identity mode and frontend configuration, the permitted
frontend domain, and the selected sign-in method.

Protected application APIs additionally require a separately qualified,
authenticated server and session exchange for that same instance. The static
multi-app publication intentionally denies API requests with HTTP 503; this
feature does not enable those APIs or any database or worker.

Do not enable a local bootstrap account, invent a token, disable authentication,
or put credentials into source code to make the profile appear to work.
No credentials are collected by this component.

## Verification scope

Tests use synthetic contexts and mocked provider functions. They verify
explicit-click delegation, loaded/signed-in gating, local-authority rejection,
mount-preserving sign-in links and generic error handling. They do not prove
that a live instance permits an email change or that a real address was changed.
Live acceptance requires the account owner to complete the provider's flow in
an authorized, configured hosted application.

## Frontend-only acceptance entry point

`/account/email` is an identity-only route outside the subscription gate and
application AuthProvider. It renders Clerk's own SignIn or UserProfile UI.
It performs no application token exchange, subscription check, API query,
database operation or worker startup. Hash routing keeps the provider's nested
screens inside this route. Local builds show an unavailable notice instead of
evaluating Clerk hooks. Hosted initialization failure does not fall back to a
local identity on this route.

The default `managed` transport retains existing host-derived key and proxy
behavior. The opt-in `VITE_GP_CLERK_TRANSPORT=direct` instead uses the configured
instance key unchanged. A direct/proxy conflict or unknown transport fails
closed with a generic configuration error; it never prints a key or exception.
Native/local identity selection remains unchanged.

For a separately approved, private Guardian QS acceptance build only:

- Select `VITE_GP_AUTH_MODE=clerk` and `VITE_GP_CLERK_TRANSPORT=direct`.
- Supply `VITE_CLERK_PUBLISHABLE_KEY` only through the secure secret flow and
  validate that it belongs to the intended connected instance before building.
- Omit `VITE_CLERK_PROXY_URL`; API routes remain unavailable.
- Scope these inputs to this single frontend child. Do not change shared
  environment settings or broadcast them to all twelve applications.
- Confirm the instance type and allowed frontend origin. Development account
  acceptance is not production authentication readiness.
- Let the account owner complete Google sign-in. Do not automate sign-in,
  verification delivery, email updates, password recovery or role changes.

Do not put authentic configuration into source, test fixtures, PR descriptions,
build output logs or downloadable evidence. A frontend instance key must only
be used in the intended SDK configuration, not displayed as diagnostic output.
Keep the current unified preview and its protections unchanged.
