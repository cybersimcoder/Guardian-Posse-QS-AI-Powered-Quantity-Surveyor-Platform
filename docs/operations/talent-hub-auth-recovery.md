# Talent Scout and offline Hub authentication recovery

## Scope

The published Talent Scout outage was traced to an application-import failure:
`jsdom` was absent from production dependencies. The bootstrap port stayed open,
but the application and production Clerk proxy were unavailable. This is not
evidence that the Clerk credentials were invalid.

The repair includes production dependency checks, bounded workspace-session
verification with retry, restored registered administrative navigation, and
separate native Hub administration.

## Published website

1. Publish the repaired source through the normal publishing process.
2. Verify `/api/health` reports application readiness, not merely an open port.
3. Open `/talent-scout/sign-in` in a fresh browser session. Verify the sign-in
   form and then workspace-session exchange using an authorized account.
4. Verify authorized administration links and their server-side permissions.
5. A stalled exchange must report an error within 15 seconds and offer retry.

Do not rotate managed Clerk keys, bypass authorization, or use a browser service
key to compensate for a backend startup failure. Development uses direct Clerk
loading; the same-origin Clerk proxy is production-only.

## Offline software and existing Macs

Use the repaired source and its normal offline qualification/build pipeline.
Existing downloaded bundles and installed Macs do not update merely because a
source change was merged. Rebuild and qualify the selected release before any
installation, retaining its exact source and artifact hashes.

Preserve the working installation, database, accounts, signing keys, Pi
enrollments and a tested recovery copy. Do not overwrite the working Mac tree
or transfer cloud credentials into it.

On an authorized native Hub, verified installation administrators receive the
local administration panel and local account readback. If owner verification is
unavailable, the locked administration entry remains visible with owner-launcher
and account recovery guidance. Installation-operator access alone never grants
administrator privileges.

Local administration does not query the hosted leads/session dashboard and
does not confer ownership of cloud recruiting records. Every privileged backend
operation retains its own authorization.

## Qualification boundary

Run the offline source's `test:core` qualification before preparing a release.
Refresh the delivered-file inventory only after final production builds and
verify its trust root. File hashes do not substitute for release signatures.
Passing software tests does not establish physical Mac or Pi acceptance.
Perform owner access, account reload, expiry/revocation, internet-loss and
recovery acceptance on the actual target before calling installation complete.
