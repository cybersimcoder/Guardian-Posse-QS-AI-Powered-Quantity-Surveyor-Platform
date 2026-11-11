# GP relay reconnection and evidence boundaries

The read feeds, Fleet transport, and evidence delivery have separate authority.
When `GP_RELAY_ID` pins a relay, automatic recovery may refresh only that
identity. A missing or revoked selected relay must not silently become the newest
Fleet record or a newly provisioned relay. A replacement requires an explicit
operator configuration change and separately approved evidence binding.
Do not substitute one credential for another or replace the math engine with a
relay. sovereign144.com remains an operator-reported historical math connection;
its deployed decision adapter still needs independent qualification.

## Read feeds

Configure `GP_RELAY_READ_SIGNING_KEY` securely to match the GP receiver's
`GP_RELAY_SECRET`. Existing legacy feeds use GET with HMAC over method, exact
path and timestamp. They return receiver-reported snapshots, not signed
responses or all-action PCM coverage. Never print credentials or raw response
bodies while diagnosing authentication.

The production-owner contract requires `X-GP-Timestamp: <Unix seconds>` and
`X-GP-Signature: sig=<hex>` for `HMAC-SHA256(METHOD + "\n" + PATH + "\n" +
TIMESTAMP)`. The portfolio path is exactly `/api/relay/portfolio`. Only the
dedicated read key is eligible; absent or blank configuration fails before
network access. Operator, Fleet, evidence and application keys are not fallbacks.

Navigation: Hub Governance / Live Telemetry → GP Relay Telemetry. Authenticated
admin reads poll every 15 seconds. Failed, paused, expired, future-dated and
signed-out reads must not present retained counters as current. Source counters
are not measured native NC2 compression savings or throughput.

Project Editor secret configuration is not proof of production configuration.
Set the corresponding Publishing secret securely and republish before claiming
the new published panel or credential is active. Source tests are not that proof.

## Evidence intake

The reviewed GP evidence contract uses an owner-approved destination binding.
Configure its separate secret as `GP_RELAY_EVIDENCE_SECRET` and pin the approved
relay ID as `GP_RELAY_EVIDENCE_RELAY_ID`. No secret or mismatched relay identity
means local-only delivery, not an attempt using Fleet/JWT/read credentials.
Revocation remains enforced by the receiver. Local receipts remain intact.

No receiver binding is created by this sender configuration. A matching JSON
acknowledgement is receiver-reported acceptance only. Verify its receipt ID,
digest and stable acknowledgement against owner-authorized retained readback,
then verify exact retry behavior before claiming remote custody. The current
receiver contract retains structurally valid evidence as unverified and does
not independently validate the sender's verdict or digest recipe.

Require separate operator approval before receiver schema publication, binding
approval or a production qualification receipt. Never infer a production schema
state from repository documentation. Do not rewrite historical relay markers.

## Native observation

The working Mac and completed retained build must not be rebuilt, reset or
resumed for diagnosis. `mac-relay-path-diagnostic-readonly.cjs` distinguishes
artifact-parent metadata from listener observation without reading configuration
bodies, probing HTTP, contacting Pis or changing services. It returns no private
paths, UIDs, PIDs, warning bodies or application data.

Its listener field codes and exit/stderr flags explain why the earlier bounded
preflight could not classify a listener. They do not identify a loaded binary.
Qualify the actual native API, verified local session, operational payload,
Nucleus exact-byte restoration, retained PCM/CRTA and independently accepted
receiver record separately. New cloud UI does not update an old Mac checkout.
