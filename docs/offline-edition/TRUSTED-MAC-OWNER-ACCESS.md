# Trusted Mac owner access — source implementation, target qualification pending

The Hub can open without cloud login while its enrolled Mac owner automatically
receives the existing local administrator account's rights. This is not anonymous
administrator access and is not Guardian Posse cloud-superuser membership.

## What is implemented

- Private Ed25519 authentication key in the signed-in non-root Mac user's Keychain.
- Private public-key pin bound to installation, OS UID, existing platform-user UUID,
  and explicitly enrolled application origins.
- Thirty-second signed challenges and sixty-second, single-use browser handoffs.
- Thirty-minute sessions, authenticated renewal, account-active/role readback on
  requests, and refusal after pin/key/account changes.
- Automatic native launcher integration in the maintained `start.sh` browser-open
  path. Ordinary browser reload preserves verified owner access.
- The maintained Electron desktop also obtains a native one-use handoff at initial
  load and reconnect. Refused proof shows an explicit owner-access error rather
  than loading a guest session. This is source-tested, not Mac-qualified.
- Shared local-app gate carries owner authority between enrolled local origins.
  Cloud sites, LAN users, untrusted origins and anonymous operators are excluded.

## One-time enrollment, not a reinstall

Use an admitted, separately qualified source stage and matching API build. Do not
overwrite the working Hub or change its PostgreSQL target. Verify recovery first.
The API must run in the maintained native local/loopback profile under the SAME
macOS UID as the owner. This workflow never enrolls on Replit or runs as root.

Select an EXISTING active local `admin` or `superAdmin` account by its reviewed UUID.
Do not select by email or initialize replacement users because local tables appear
empty. If the working identity is only Clerk/SSO, its recovery/custody binding is a
separate prerequisite; this feature does not fabricate that mapping.

For a new white-label deployment, first complete the existing local-owner setup,
which creates its deployment-local administrator. Then bind that exact account.
Do not use this to activate hosted white-label customer membership or bypass
verified-email requirements, product licensing, approvals or signed device authority.

Run the native CLI from the ACTUAL absolute source path. Example staging path:

```sh
node "/Users/Shared/GuardianPosse/guardian-posse-hub-nucleus-production/scripts/offline/mac-owner-access.mjs" --help
```

Enter the reviewed local account UUID and actual API/UI addresses interactively.
No key, token or password is requested in chat:

```sh
printf "Reviewed EXISTING local administrator UUID: "
IFS= read -r owner_uuid
printf "Actual native API URL ending /api: "
IFS= read -r owner_api
printf "Actual local Guardian QS URL: "
IFS= read -r owner_ui
node "/Users/Shared/GuardianPosse/guardian-posse-hub-nucleus-production/scripts/offline/mac-owner-access.mjs" \
  enroll --owner-user-id "$owner_uuid" --api-url "$owner_api" --ui-url "$owner_ui"
```

Add repeated `--allow-origin` arguments during enrollment for the actual local
application origins that will receive owner handoffs. Use the same loopback
hostname as the selected API/UI. Do not guess ports or broaden to LAN addresses.
The CLI refuses an existing pin rather than overwriting accounts or keys.

After enrollment, use the normal native Hub launcher, or the same CLI's `open`
mode with the actual `--api-url` and `--ui-url`. Enrollment may require one-time
macOS Keychain consent. A locked/unavailable Keychain is NOT_READY, not guest
administrator fallback. Tokens/private keys are never printed. A fragment carries
only a one-use handoff and is removed before browser redemption.

## Preserve identity, rights and history

The selected existing user's ID, email, name and role are read from the local
database. Nothing resets passwords, rewrites projects, adopts Clerk-owned records,
changes role, reassigns device ownership, or rotates existing Nucleus/Pi keys.
Every customer owner remains limited to their own installation.

Recover using the existing authenticated local administrator path and approved
Mac-local account recovery procedure. Disable/deactivate or downgrade the account
to revoke its sessions. Preserve the pin/Keychain evidence before an approved key
replacement. Changing identity or runtime is a reviewed operation, not a repair
shortcut. Account/password recovery and historic SSO migration are not automated.

## Mandatory target acceptance

Source tests are not native qualification. Witness Keychain write/read/consent,
correct and wrong macOS users, locked Keychain, browser refresh and cross-app
handoff, token expiry, immediate role/deactivation/pin revocation, service restart,
reboot, internet loss, and all required applications' actual workflow/API rights.
Retain existing-record readback and rollback evidence. Missing local adapters or
customer custody mappings remain explicitly NOT_READY.

## Build and audit before target acceptance

The Guardian QS build command now establishes `NODE_ENV=production` before loading
Vite, independently of its parent service environment. Hosted builds stay hosted.
An offline-owner frontend additionally needs both explicit native flags:

```sh
VITE_GP_AUTH_MODE=local VITE_GP_LOCAL_OPERATOR_ACCESS=loopback BASE_PATH=/ \
  pnpm --filter @workspace/guardian-qs run build
pnpm --filter @workspace/api-server run build
node scripts/offline/check-mac-owner-candidate.mjs \
  --output generated-artifacts/owner-access-candidate/receipt.json
```

Use a NEW receipt path for each attempt. The checker inventories exact built/source
bytes, verifies the native frontend profile and its recorded input hashes, checks
desktop file inclusion and compiled API gates, and does not access live accounts,
Keychain, credentials or installed services. Its successful status is
`BUILD_AND_DELIVERY_CHECKED_NATIVE_ACCEPTANCE_PENDING`, never installation READY.
The existing native release signing/notarization and target acceptance gates remain
required; this checker is not a replacement or an authorization to overwrite a Hub.
