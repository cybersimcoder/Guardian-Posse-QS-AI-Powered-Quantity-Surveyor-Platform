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

### Existing account verification, including login-free builds

The Hub's access-failure screen now contains local email/password inputs and an
optional one-use native owner handoff input. These remain reachable even when the
outer access gate cannot verify an old token. An installation-operator session no
longer hides the account-verification form at `/local-account`.

Use **Verify or switch local account** in the local access banner, or open
**Local account**. Enter the existing installation account, not cloud credentials.
The server's `/platform/me` response determines the identity and exact role.
Successful verification synchronizes local transport aliases and refreshes
navigation; it does not update database roles or create an account.

Existing admin and superAdmin sessions survive normal reloads and periodic
checks. Expired or refused personal sessions retain their recovery path rather
than being silently downgraded to the non-human installation operator.
Read-only native Hub evidence accepts installation admin and superAdmin roles;
the native-host boundary and separately approved operations remain enforced.

Automatic owner handoff between enrolled local application origins continues to
require the independent native Keychain proof. Do not copy signing keys, tokens,
passwords or cloud credentials into distribution media. A password-authenticated
local account is not itself native owner proof.

## Qualification boundary

Run the offline source's `test:core` qualification before preparing a release.
Refresh the delivered-file inventory only after final production builds and
verify its trust root. File hashes do not substitute for release signatures.
Passing software tests does not establish physical Mac or Pi acceptance.
Perform owner access, account reload, expiry/revocation, internet-loss and
recovery acceptance on the actual target before calling installation complete.
