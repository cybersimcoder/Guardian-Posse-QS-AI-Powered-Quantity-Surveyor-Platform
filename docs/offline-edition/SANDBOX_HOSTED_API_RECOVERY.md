# Sandbox hosted entry and API recovery

## Two distinct symptoms

The signed-in root page bypassed Clerk initialization and always rendered the
public landing page outside the workspace layout. A hosted session is now
observed at the root: confirmed signed-in users enter `/kojie`, where the
existing workspace gate and normal navigation remain in force. Signed-out
visitors and identity-loading states retain the public page. Local mode and
authentication-error fallbacks do not call Clerk.

This is navigation, not a role grant or proof of an administrator's backend
permissions. Test the two existing operator accounts independently after review
and publication; do not create replacement accounts or merge ownership by email.

## The API guard is intentional

At the inspected deployed source, `vercel.json` and its generator,
`scripts/vercel/build-static-site.mjs`, explicitly return 503 for API routes.
That matches the observed Vercel `SERVICE_UNAVAILABLE` responses for
`/api/kojie/status`, `/api/kojie/full-hub` and `/api/ai-config`.

Do not remove this guard, route requests to an arbitrary remote host, reuse
production credentials in development, or fabricate successful responses.
The existing optional hosted read API only exposes:

- `/api/auth/clerk-exchange`
- `/api/stripe/subscription-status`
- `/api/projects`

Enabling that limited package alone cannot restore full-Hub observations or
desktop receiver functionality. This change does not enable it.

## Requirements for a separate backend change

1. Identify and authorize the intended sandbox backend, tenant/data scope,
   identity issuer, exact approved origin, and owner.
2. Define the required API operations and their server-side permissions.
   Administrator access must be additive to normal authorized workspace
   access; it must not bypass data ownership or action approval.
3. Verify scoped authentication, account-specific authorization, failure
   isolation, and no private-data exposure using synthetic inputs.
4. Review the exact configuration and release candidate before activation.
5. Recheck both existing accounts and the full-Hub endpoints after publication.
   Distinguish an unavailable backend from denied access.

No backend activation, environment change, deployment, native installation,
VPN probe, device pairing or role update is part of this navigation fix.
