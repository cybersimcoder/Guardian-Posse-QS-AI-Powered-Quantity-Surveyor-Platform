# Approved remote SpiderClaw reader

## Status and scope

Optional source implementation, disabled by default. Synthetic qualification
does not establish real VPN/Hub acceptance or native installer availability.
Real readback requires a separate operator approval for the exact desktop,
Hub, owner account, destination and non-CUI test window. Do not change the
existing VPN, working Hub gateway or local pairing to make a test pass.

Only the existing sanitized Hub health snapshot is exported. The source
service still owns collection and custody. Reader access cannot start a probe,
read customer documents, import evidence, execute commands, enroll a node, grant
pentesting authority, or admit CUI. Output is explicitly unsigned and expires
from the feed after sixty seconds. A reader credential is not a signed receipt.

## Installation approval

An installation operator must independently approve and provision these
**non-secret** settings on the intended Hub, using its existing configuration
procedure, not a desktop-supplied enrollment request:

- Existing native activation: Apple Silicon macOS with
  `SPIDERCLAW_LOCAL_COMMANDS=1`, and an existing `GP_LOCAL_HUB_ID`.
- `SPIDERCLAW_REMOTE_OBSERVER_API`: canonical `https://host[:port]/api`,
  with no credentials, query, fragment or alternate base path.
- `SPIDERCLAW_REMOTE_OBSERVER_OWNER`: the exact existing stable
  `clerk:<user-id>` or `platform:<user-id>` subject approved to read this Hub.
  No email-derived ownership, shared deployment owner, local installation
  operator, admin privilege shortcut, or first remote caller ownership.

By default this implementation requires TLS **on the API request socket**.
Forwarding headers alone do not establish TLS. If the installation already uses
a same-host TLS gateway, its operator may separately approve
`SPIDERCLAW_REMOTE_OBSERVER_INGRESS=loopback-tls-proxy-v1` after verifying that
gateway's certificate, header replacement, HTTPS-only external listener and
IP-loopback upstream. This mode accepts only sockets arriving from IP loopback
with exactly `X-Forwarded-Proto: https`, the configured Host, and either no
forwarded Host or that same exact Host. Generic `Forwarded`, mismatched or
multi-value protocol/host headers and remote plaintext upstreams are denied.
Global Express `trust proxy` is not evidence for this decision.

Trust in this adapter includes the local machine and its approved gateway:
a local process can impersonate loopback proxy headers but must still possess
the owner session or independent reader credential. This is not hardware
attestation of gateway behavior. Do not enable it for shared/untrusted local
ingress or silently infer it from VPN reachability.

Do not install or reconfigure a VPN or gateway for this task. The Electron
and Node transports use their ordinary certificate/hostname trust validation,
reject redirects and never override certificate errors.

The native cookie-session path reuses the Hub sign-in partition already used
for Pi inventory. Use the owner's existing authenticated Hub browser session.
The API also recognizes existing verified platform and Clerk-exchange Bearer
sessions; it never takes a subject from the request body. A platform login that
only stores a token in browser local storage does not make that token available
to the native cookie-session transport. Do not copy the token into a pairing
field or claim that such an installation is qualified.

## Protocol and boundaries

All new endpoints are under `/api/spiderclaw/overwatch/remote-observer`.
The existing direct-IP-loopback `/observer/pair` and `/latest-hub-check`
remain separate, unchanged, and never accept a remote reader.

1. An operator selects an already approved HTTPS Hub in Jacob and signs in
   through **Your Pis → Sign in to Hub**.
2. **Approve remote reader** opens a native confirmation naming that exact API
   and the limited scope. Only the packaged main document can initiate it.
3. The main process generates an independent random proof secret and submits
   its SHA-256 hash and the fixed scope consent to `POST /challenge`, using the
   existing Hub session, exact same-origin `Origin` and protocol header.
4. The server verifies native activation, configured owner, exact Host,
  approved TLS ingress and Origin. It persists only the hashes, owner, Hub, destination and
   timestamps, returning a random challenge with a two-minute expiry.
5. The main process redeems the challenge and proof at `POST /redeem` with the
   same owner. One conditional database update consumes it exactly once and
   creates a new independent one-hour reader credential. Concurrent redeem,
   wrong owner/Hub/destination/proof, expiry and revocation all deny.
6. Credentials never enter renderer IPC, deep links, URLs or analytics.
   The native private configuration is replaced atomically with the token,
   exact API/token fingerprint and Hub identity. An existing unbound key is
   preserved for review, never forwarded or adopted.
7. `GET /reader` uses only that independent Bearer, no browser cookies or
   Origin. Every request checks the retained hash, configured owner, exact
   destination, Hub, expiry and revocation before reading the existing store.
   The native reader checks the returned API and Hub and only displays
   allowlisted recent fields. It does not persist remote data as local evidence.
8. `DELETE /reader` revokes that reader; a network failure preserves local
   settings for retry. An authenticated owner can use
   `DELETE /owner-readers` to revoke all their readers and pending challenges
   at this destination, including a credential lost during pairing.
   Consumed/revoked rows remain tombstones; original observations are untouched.

Changing Hub address never forwards a saved credential: the exact destination
binding must match. Changing server owner or Hub identity immediately denies
previous credentials. Readers are not renewed automatically. Owner sign-out
stops new pairing but does not revoke an independently approved reader; use
Disconnect or owner-wide revocation when withdrawing it.

## Separately approved real readback checklist

Before execution, record the owner-approved desktop and Hub identities, exact
HTTPS endpoint, current native release bytes, existing VPN, certificate trust,
sanitized test scope and allowed time window. Never put credentials in evidence.

- Confirm the operator's selected existing VPN and valid certificate without
  modifying either; unsupported TLS ingress is a blocker, not a skipped pass.
- Confirm intended owner sign-in. A second unrelated tenant must be denied
  without revealing another owner's challenge, credential or observation.
- Explicitly approve pairing. Confirm a sanitized fresh snapshot, correct
  source Hub attribution, and no check/collection side effect.
- Confirm wrong destination, redirect and untrusted certificate fail without
  forwarding a reader credential to a different address.
- Revoke and confirm the next read is denied. Re-pair only by fresh approval;
  verify owner-wide revocation also prevents a pending challenge redemption.
- Confirm the original local loopback reader still works on its intended Hub.
- Retain sanitized outcomes and exact source/native release references in
  the operator's approved evidence location. Distinguish source tests, live
  observation and release acceptance; do not export cookies or reader secrets.

No real VPN readback has been authorized or performed by the source tests.
