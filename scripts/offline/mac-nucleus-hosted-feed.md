# Existing Mac Nucleus publisher → hosted telemetry

This is an explicitly operator-approved connection of the existing Mac publisher,
not a cloud replacement, new signing identity, installer, or production acceptance.
Preserve the working Hub, local primary receiver, distinct encoder/decoder keys,
credential history, existing state, encrypted pending events and supervision.

## Prerequisites and stop conditions

1. Observe the actual installed encoder/decoder `/status` endpoints on the Mac.
   The SDK defaults are loopback ports 7340/7341; use the actual configured ports
   if different. A failed default-port request does not prove the runtime is down.
2. Review each existing `.nucleus/credentials/<role>/enrollment-request.json`.
   These SDK files contain public keys only. Never upload Keychain output, private
   PEM, queue keys, `.env.offline`, journals or platform tokens.
   When a codec listener is absent, use `mac-nucleus-log-summary.py` on the
   physical Mac as the installation user, without sudo, after transferring the
   reviewed helper. It discovers safe log paths from the owned Hub launchd plist,
   including its log wrapper arguments, rather than assuming a newer log layout.
   It reads bounded shared-log tails and returns fixed error categories,
   timestamps, and installed startup text hints, never raw lines or configuration
   contents. Shared-Hub categories are not automatically attributed to the codecs.
   Missing files, unrecognized
   errors, and historical listener messages do not establish a running signer
   or a root cause. It performs no credential lookup, startup, or repair.
3. Confirm the live runtime node matches that role's public enrollment request.
   Public files do not prove the running signer uses the corresponding Keychain
   identity. The existing native identity and qualification checks remain required.
4. If the installed runtime cannot support the hosted mirror, stop. Complete the
   separate isolated-build/recovery/controlled-cutover procedure; do not overwrite
   the working Hub or resume a retained build blindly.

## Explicit hosted enrollment

In the signed-in hosted Hub's full Nucleus telemetry panel, expand **Enroll existing
Mac publisher · administrator approval**. Paste the original public SDK enrollment
request for one role, review it, approve enrollment, and submit. Repeat for the
other role. Use the intended hosted account; offline local identity is separate.

The new owner-scoped endpoint requires verified authentication, administrator
authority and a stable server-derived owner. It verifies the Ed25519 public-key
fingerprint and rejects client-supplied owners and private PEM. Existing identities
return conflict; they are not re-owned or rotated. General enrollment and the
existing signed Pi owner-binding procedure remain separate.

Enrollment means only that this account has approved the public key. It is NOT
publisher activation, Mac identity verification, a live compression reading,
Pi enrollment, GP authority or compliance.

## Mirror activation after native preflight

Use the existing SDK's `NUCLEUS_TELEMETRY_MIRROR_CONFIG` and
`init-telemetry-mirror` support, not a second competing publisher process.
Preparation requires a private version-1 metadata file binding the exact existing
nodeId/credentialId to an explicit HTTPS hosted API base and a new absolute private
journal directory. Preparation creates a separate queue key and encrypted journal;
it does not create or rotate the signing key, send telemetry, or start a service.

Determine the currently selected SDK version, actual Keychain signer/state/queue
configuration, listener owner and supervisor before preparing or activating.
Keep `NUCLEUS_API_URL` pointing to the local primary. Never share a mirror journal
or sequence state between roles or destinations. Do not release an occupied writer
lock or discard rejected/pending events to force green status.

Before any restart, obtain the exact-service interruption approval and preserve
recovery/cutover requirements in `mac-nucleus-controlled-update.md`. No universal
restart command is supplied: supervision and retained-build readiness are not yet
established on this Mac.

## Actual acceptance

Require fresh signed heartbeats from both enrolled roles, real native compression
and byte-exact roundtrip evidence, hosted mirror acknowledgements, owner-scoped
dashboard readback, and retained receipt verification against historical keys and
Hub predecessors. Observe at least two advancing events and independent primary
and mirror continuity. A public enrollment file, queued event, configured URL,
receiver acknowledgement alone, or software test is not full handoff acceptance.

## GP relay remains independent

The receiver deployment identified by the operator is `ai-comic-art.replit.app`.
Correctly signed current client reads receive HTTP 401 there and at
`gpcybersecurity.com`; changing the hostname is not an established remedy.
Receiver-side verification of the read-signing and selected Fleet/check-in
credential pairing is required. Never substitute Nucleus keys, replace the
pinned GP relay, or call Nucleus delivery proof of GP relay authentication.
