# Existing Guardian relay — sanitized maintenance contract

Reviewed 2026-10-12. This is a source-verified contract, not a receiver-side
credential audit or confirmation of the exact deployed worker bytes.
Never provision a replacement, rotate keys, enable agent actions, return tokens,
or infer remote credential matches from local configuration presence.

## Hosts and read-only API

The published Kojie control-plane host obtained from deployment metadata is
`https://kojieai.com` (public, Autoscale; current build reported successful).
The operator-selected, allowlisted GP receiver is
`https://ai-comic-art.replit.app`. Preserve that selection and relay identity.
`gpcybersecurity.com` is a source default, not authorization to switch receivers.

| Method and control-plane path | Authentication | Permission / effect |
|---|---|---|
| GET `/api/relay/status` | `Authorization: Bearer` verified app-session JWT | Signed-in user; local worker health only |
| GET `/api/relay/api/status` | Same | Signed-in user; Fleet-shaped local status |
| GET `/api/relay/identity` | Same | Signed-in user; identity inspection; sanitize to match results when sharing |
| GET `/api/relay/gp/services` | Same | Administrator; read-only configured capability catalogue |
| GET `/api/relay/gp/{service}` | Same | Administrator; server-mediated GP read, restricted to implemented service names |

These paths include the Express `/api` mount. Development artifact routing can
add an `/api-server` prefix; use the app's configured API base, never a hardcoded
development hostname for external automation.

**KOJIE_API_KEY is not accepted for these inspection routes or admin provision.**
Neither `x-api-key` nor presenting that API key as a Bearer token substitutes for
a verified app-session JWT and required administrator claim. Other unrelated
API-key-enabled endpoints do not grant relay maintenance permission.
No dedicated noninteractive service-account grant has been established here.
Do not automate with an expired or borrowed human session or mint your own JWT.

Local status reports connectivity, registration, last successful check-in, job
and error counts and evidence-delivery counters. Registered/configured does not
mean online; online requires a recent valid check-in. It is not a VeriGate verdict.
Return names, booleans, match/unknown states and timestamps only when sharing:
omit relay-ID values, request signatures, session tokens and raw bodies.

## Outbound authentication — distinct channels

GP legacy reads use the dedicated `GP_RELAY_READ_SIGNING_KEY`, with
`X-GP-Timestamp` (current Unix seconds), `X-GP-Signature` formatted `sig=<hex>`,
and `X-Relay-ID`. The HMAC covers the exact GET method, receiver path and timestamp
separated by newlines. Do not use KOJIE_API_KEY or fall back to another secret.
Additional versioned services require their explicitly qualified receiver contract;
a catalogue entry is not proof the receiver supports it.

Fleet synchronization uses the existing `CROSS_PLATFORM_SSO_SECRET` in
`X-Fleet-API-Key` and `Authorization: HMAC-SHA256 ts=<seconds>,sig=<hex>`.
Its canonical input is method, receiver path and timestamp separated by newlines.

Check-in is POST `/local-agent/api/relay/checkin` on the selected GP receiver.
It uses `GP_RELAY_JWT_SECRET` for that HMAC Authorization scheme and an HS256
JWT in the JSON body, bound to the selected relay, with a five-minute expiry.
This is a worker write/heartbeat, not a read-only inspection endpoint.
Never return either signature or body token. Evidence acknowledgement has its
own binding and authority and is not established by any of these credentials.

## Configuration inspection

Report only these names with presence and match states:
`GP_RELAY_ID`, `GP_RELAY_JWT_SECRET`, `GP_RELAY_READ_SIGNING_KEY`,
`CROSS_PLATFORM_SSO_SECRET`.

Presence can be inspected through secure environment metadata. Receiver match
remains UNKNOWN unless owner-authorized receiver validation proves it. HTTP 401
does not identify which stored secret differs. Do not expose values, prefixes,
lengths, secret hashes, raw API responses or tokens to diagnose it.

## Configuration updates — not invoked or authorized by this contract

There is no verified generic PATCH endpoint that updates this connection while
enforcing an unchanged relay identity.

* POST `/api/relay/admin/provision` requires the verified app-session Bearer
  token plus administrator permission. It can synchronize/provision, persist
  credentials and start a heartbeat. Startup recovery preserves a configured
  identity, but this is not a read-only status request or general settings update.
* POST `/api/relay/zapier/activate` requires the signed callback envelope:
  `X-Relay-Key-Id`, `X-Relay-Timestamp`, `X-Relay-Nonce`, `X-Relay-Signature`.
  The signer must be authorized as `gpcybersecurity`; timestamp, exact raw-body
  digest, nonce/replay claim and canonical request path are verified. Its JSON
  field names are `relay_id` and `jwt_secret`. It persists supplied credentials
  and starts heartbeats; it does not itself reject a different selected relay ID.
  A static Bearer key is intentionally not accepted.

Neither endpoint is owner-approved for execution in this inspection scope.
Any maintenance needs a separate exact-change approval, identity-preservation
check and recovery plan. Do not submit credential values through chat or a
public form, use automatic provisioning to solve an authentication error, or
advertise these operations as a safe same-relay configuration PATCH.

## Worker lifecycle: maintained source versus deployed qualification

The API bootstrap starts the in-process relay non-fatally. Explicit offline or
unavailable Hub intelligence policy stops registration and heartbeat. With a
pinned relay and Fleet authority, startup attempts to synchronize only that
identity; absent or revoked records never select another relay. If refresh is
unavailable, existing static credentials are retained. Configuration/registration
alone leaves transport offline.

Heartbeats are scheduled with an unreferenced timeout, normally 30 seconds after
the preceding check-in completes, not an exact fixed-frequency clock. Requests
have a 12-second timeout and reject redirects. HTTP 401 permits at most one
recovery-and-immediate-retry in a check-in invocation. HTTP 404 follows recovery;
with the static relay pin, the provision helper only attempts same-ID sync.
Failures leave transport offline and subsequent scheduled attempts continue.

Repeated successful non-JSON responses increase the delay to 60, 120, 240,
480 and at most 960 seconds. Valid JSON resets it to 30 seconds. Ordinary HTTP
errors and network failures do not themselves get this exponential backoff;
there is no jitter in this timer. Successful check-in updates lastCheckin.
Heartbeat metrics include advertised capabilities, process load, memory and
uptime; these advertisements are not qualified security capability evidence.
Receiving a command is not operator approval. Do not change the action policy.

Stopping clears the timer and marks transport offline. Process restart/cold
start reconstructs runtime state from configuration and reruns startup;
in-memory timer/counters are not durable history. The deployment is Autoscale
and can become idle after 15 minutes, then cold-start on a request. Background
timers therefore do not guarantee continuous heartbeats. No deployment-type
change or restart is performed by this contract. Exact running-version,
restart and receiver acknowledgement qualification remains separate.
