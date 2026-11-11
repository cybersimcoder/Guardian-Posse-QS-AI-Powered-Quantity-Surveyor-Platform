# Offline Hub: open Apps without signing in

## Scope

The installed Apple Silicon Mac Hub can issue its own short-lived,
installation-operator session automatically. Open the Hub on **localhost on the
Hub computer** and navigate the Apps tab without a Clerk account, password,
email OTP or local-account setup.

This is not anonymous API access, individual user authentication, SSO,
trusted node enrollment or a compliance certification. The operator identity is
the installation, not a verified person. Existing human accounts, records,
licenses, keys and governance receipts are not reassigned or deleted.

## Installed behavior

The canonical native supervisor is `scripts/offline/start.sh`, including when
started by the Mac Hub LaunchAgent. It defaults to:

- `GP_AUTH_MODE=local`
- `GP_LOCAL_OPERATOR_ACCESS=loopback`
- Matching `VITE_GP_AUTH_MODE` and `VITE_GP_LOCAL_OPERATOR_ACCESS` in local UI builds.

The API issues a 30-minute signed session only for this explicitly selected mode
on native macOS ARM64. Hosted/Replit runtimes cannot issue or accept it.
Bootstrap requires a loopback socket, loopback Host and browser Origin, and a
custom request header. Forwarded requests, external origins, LAN clients and
client-supplied identity/role claims are rejected.

The browser verifies the session through `/platform/me` before rendering protected
app children or storing its tokens. Grants renew periodically and after a stale
session is detected. Failed checks show status/retry, not a sign-in form; there
is no unauthenticated fallback. Operator state is retained privately in the Hub
service user's `~/.guardian-posse/hub-operator/identity.json`. Do not delete it to
reset records or manufacture a new history.

All native web previews bind to `127.0.0.1`. The API and separately authorized
Pi services keep their existing machine-credential, enrollment and command
boundaries; they are not made anonymous or limited to localhost by this change.
Browser credential requests stay on the same loopback hostname as the page.
Do not substitute the Mac's LAN address, a cloud domain or an nginx path that
adds forwarded headers for the local browser API route.

## Apps and retained restrictions

Guardian QS, PCM/GP grid, CRM, Forward Plan Engine, AI Governance Evidence,
Kojie Tools, AutoSpec and the Sovereign WL Composer use the verified local
operator session. The LSOA product page remains public.

Verified Legal AI and Talent Scout provide navigable public/local surfaces
without Clerk. Their human-account records and workflows remain explicitly
account-bound; the device identity cannot silently access a legal corpus,
recruiter vault, personal projects or purchased customer entitlements.
Nuclear billing and customer-identity routes retain their license/customer gates.
These restrictions are not failed logins.

Administrator/super-administrator operations, destructive-action approvals,
active pentesting authorization, containment authority, receipt-signing
delegation, tenant custody and independently approved governance policies remain
separate requirements. The automatic session is **operator**, never admin.

## Applying the update on the actual Mac

The source and fresh native web bundles must reach the selected Mac checkout
through the existing verified source/release handoff. Preserve `.env.offline`,
database custody, model/codebook state, node keys and prior receipts.
Do not overwrite a dirty checkout or run a host installer in the cloud workspace.

After the approved update, use the existing supervised restart/update procedure.
The startup build markers include both selected access modes and shared auth
source fingerprints, so cached pre-update UI bundles cannot silently retain the
old login behavior. The API build must also match the updated source.

Open the local Guardian QS URL reported by the supervisor, then test Apps
navigation, an ordinary local save/reload, session renewal, denied LAN
bootstrap and denied privileged commands. Source/build tests are not proof
that the physical installation was updated or accepted.

Login-free access does not suppress a genuine NOT_READY installation receipt.
Existing startup, release-integrity, health and target-acceptance failures still
require diagnosis.

## SSO later

To select hosted identity later, use `GP_AUTH_MODE=clerk` together with
`GP_LOCAL_OPERATOR_ACCESS=disabled`, supply the separately managed SSO
configuration, rebuild the local frontends and restart through the existing
supervisor. Conflicting selections fail explicitly. Old device sessions cease
to validate when this mode is disabled. Mapping device-owned records to human
accounts requires an explicit custody/ownership migration, never an email guess.

Local-account mode without automatic access remains available with
`GP_AUTH_MODE=local` and `GP_LOCAL_OPERATOR_ACCESS=disabled`.

## Cybersecurity and audit limits

Loopback isolation prevents direct LAN/browser-origin admission; it does not
protect against an already compromised Hub OS, an authorized local process,
or an authorized SSH tunnel presenting as a local connection. Keep the Mac's
OS access controls, network protections and monitoring in place.
Installation-level attribution is not person-level accountability. Introduce
SSO and explicit role assignments when individual attribution is needed.
