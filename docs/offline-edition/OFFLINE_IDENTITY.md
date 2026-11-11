# Offline identity — no Clerk requirement

Offline Hub startup selects `GP_AUTH_MODE=local` for the API and
`VITE_GP_AUTH_MODE=local` for the frontend. Offline installations do not require
`CLERK_SECRET_KEY`, a Clerk publishable key, Clerk cookies, or a cloud sign-in.
Old Clerk settings may remain without selecting cloud identity.

The API skips both cloud session-decoration layers in explicit local mode and
disables its Clerk proxy. Missing keys alone do not select this mode on a cloud
deployment. Cloud authentication is unchanged.

## Protections retained

- Local accounts and their existing session-signing key remain in place.
- Protected requests still require a valid local or supported existing session.
- Pi enrollment tickets, device keys, signatures and workspace/owner scoping
  remain required. Disabling Clerk does not enroll a Pi or refresh its heartbeat.
- Fleet administration still requires the appropriate local role.
- Native loopback-only operator and governance restrictions remain enforced.
- Local identity does not grant access to cloud-owned records.
- Windows uses local account login, not automatic installation-operator access.

## Existing installations

These source changes do not update a running physical Hub or Pi automatically.
Transfer reviewed source through the established update process, preserve local
accounts, keys and state, then restart using the updated offline launcher:
`scripts/offline/start.sh` or `scripts/offline/start-windows.ps1`.

Use the installer’s existing identity reconciliation for missing local session
configuration; do not copy cloud Clerk keys or reset working credentials.
Frontend builds must also select local mode; restarting an API does not change
the authentication selection compiled into an older frontend.

After updating, verify a local login, an authorized fleet-status read, and a fresh
device heartbeat. A status route responding successfully is not proof of enrolled
device identity, signed presence, command authority, or production readiness.
Cloud-only workflows remain unavailable unless separately supported offline.
