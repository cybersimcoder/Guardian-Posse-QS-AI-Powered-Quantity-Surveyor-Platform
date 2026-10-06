# Mac Hub — opt-in dual telemetry source handoff

**Status: SOURCE_TESTED / MAC_NOT_INSTALLED / NOT_READY.**

This candidate extends the existing Nucleus field publisher. It does not
activate GP_RTOS, implement its governed Hub adapter, grant SpiderClaw authority,
intercept network traffic or dispatch equipment commands.

## Preserve the working installation

Keep macOS, nginx 8080, Hub data and accounts, codec loopback listeners 7340/7341,
existing encoder/decoder Keychain identities, primary sequence-state files and
primary offline queues unchanged. The historical Downloads clone is read-only,
not the runtime target. Do not run the general Nucleus installer to enable this
candidate: its service/environment rewrite is not a scoped mirror cutover.

The new source must first reach a separate, independently approved Mac source
pin, then pass the existing native delivery/signing review. This workspace
change has not updated an installed Mac, published receiver or signed customer
bundle. Do not treat built SDK files as a signed native release.

## Explicit configuration

With no `NUCLEUS_TELEMETRY_MIRROR_CONFIG`, the existing primary configuration
remains single-destination.

The opt-in Mac CLI requires the existing identity resolved to macOS Keychain
(`auto` may resolve to Keychain), existing primary state/queue configuration,
a loopback primary API and a heartbeat interval from 5 to 60 seconds.
The mirror destination must be an explicitly approved HTTPS base with no
credentials, query or fragment. Redirects are refused. The previously observed
published base was `https://kojieai.com`; reverify the actual published receiver
and field API contract before selecting it.

Each encoder/decoder has its own private metadata file and new journal
directory. The metadata file is mode 0600. Its journal parent is an already
existing, same-user private directory (0700), not redirected through symlinks.
Replace every placeholder below with locally verified metadata; do not paste
keys, tokens or private configuration into chat:

```json
{
  "version": 1,
  "destination": "https://approved-hosted-receiver.invalid",
  "nodeId": "EXISTING-ENCODER-NODE",
  "credentialId": "EXISTING-ENCODER-CREDENTIAL",
  "journalDirectory": "/absolute/private/already-existing-parent/new-encoder-hosted-journal",
  "maxEvents": 1000
}
```

`nodeId` and `credentialId` must match the existing signing identity exactly.
No owner email, bearer token, private PEM, session key or copied primary queue
key belongs in this file. The hosted journal's separately generated AES-256-GCM
key is private local state, not a replacement signing identity.

## Preparation only

After reviewed source delivery, and with the already approved encoder/decoder
environment loaded privately by the established launcher, the new compiled
CLI supports:

```text
NUCLEUS_TELEMETRY_MIRROR_CONFIG=<absolute private metadata file>
node <approved source root>/lib/nucleus-sdk/dist/bin/nucleus-field.js init-telemetry-mirror
```

This is a two-part launcher configuration/command contract, **not** a shell
paste command and not instructions to source an unreviewed `.env`.
Preparation creates only the new mirror directory, queue key and encrypted
empty ledger. It refuses an occupied directory and prints `STAGED_NOT_READY`.
It does not start a listener, send network requests, register launchd, change
the original key or rewrite primary sequence state.

Do not prepare an empty mirror against a receiver where this same credential
has already accepted nonzero sequences without a governed reconciliation of
its retained mirror ledger. Do not reset receiver counters, rotate identities
or delete retained events to make an enrollment pass.

Runtime requires the prepared journal; missing, mismatched, corrupt or
redirected state fails closed. One CLI writer holds `writer.lock`. Graceful
shutdown closes delivery before releasing it. An unexpected kill leaves the
lock for explicit operator recovery. Never remove it merely because a PID
looks old; first prove no writer remains and preserve the journal/key.

## Delivery and evidence scope

- Existing local delivery stays primary. The hosted copy uses independent
  heartbeat/receipt sequences, exact retained Ed25519-signed events and an
  authenticated destination/identity binding on its encrypted ledger.
- Hosted network outages remain queued while local delivery may succeed.
  No event is dropped on capacity or disk failure. Those failures remain
  explicitly degraded; source tests are not power-loss or reboot acceptance.
- Retry drains at most 16 events per stream per pass. It retains signatures
  and timestamps across restart and accepts only bounded JSON acknowledgements.
- Metadata includes event identity, counters and existing CRTA receipt fields.
  Raw input, compressed payload and session keys are not mirrored.
- `/status` and codec results expose queue/acknowledgement status privately.
  Public health does not expose it. The Mac dashboard ages acknowledgements
  and hides retained counters after failed reads.
- “Accepted” means receiver acknowledgement only. It does not prove dashboard
  ownership, end-to-end restoration, measured wire savings, compliance,
  independent native release acceptance or equipment command execution.
- This covers existing field heartbeats and field-server receipts, not an
  automatic telemetry adapter for every Hub product or every NC2 API operation.
  GCQ Codebook Full evaluation evidence must not become a production NC2 claim.

## Ordered acceptance — stop at the first unresolved gate

1. **Source and custody:** independently verify the Mac delivery and native
   signing coverage. Retain the working baseline and approved rollback bytes.
   Do not perform a broad pull, service replacement or port reassignment.
   The [four-file source snapshot runbook](generated/MAC_HUB_FOUR_FILE_SOURCE_SNAPSHOT.html)
   supports only the operator's separately approved, private partial capture of
   `app.ts`, `offlineReadinessProbe.ts`, `pnpm-lock.yaml` and `start.sh`.
   It excludes withheld configuration, untracked entries, database, Keychain
   and queues; it is not full recovery evidence or permission for a cutover.
2. **Enrollment and ownership:** compare the existing public-key fingerprint
   with active credential records at both receivers; establish each immutable
   owner separately. Local platform ownership and hosted Clerk ownership are
   never joined by email. The current owner-assignment route requires verified
   Pi evidence. It is not a Mac assignment path: do not invent a Pi enrollment
   or weaken this gate. Authorized Mac ownership remains unresolved.
3. **Preparation:** only after the first two gates pass, prepare a separate
   encoder and decoder mirror journal, with no service activation.
4. **Approved cutover:** obtain a narrowly scoped change authorization for
   the reviewed field launcher environment and lifecycle. Preserve nginx,
   loopback ports, all primary state and the original Keychain identities.
   This handoff does not provide or execute that activation.
5. **Live readback:** generate an approved fixture; record fresh signed
   heartbeat and receipt acceptance at both receivers, then read it through
   each independently authenticated owner dashboard. Compare source receipt
   IDs and event content, not cross-receiver sequence numbers.
6. **Degraded/recovery:** test hosted denial/disconnection, retained queue,
   reconnection exact replay, local-only success, stale source timestamps,
   process stop/restart and full Mac reboot. Preserve acknowledgement and
   receiver evidence. A queued event is not delivered.

Until all applicable native/ownership/readback/recovery gates are evidenced,
both the dual connection and GP_RTOS production installation stay **NOT_READY**.

## Separate first local data test

The operator selected the MacBook Pro Hub as the receiving device for the first
bench test. The [single-host NC2 diagnostic runbook](generated/MAC_HUB_SINGLE_HOST_NUCLEUS_TEST.html)
supports one separately authorized synthetic text compression request to the
existing local API, with independent, in-memory strict decoding and exact-byte
verification. It neither activates this mirror candidate nor updates the Mac.

The normal API operation may advance embedded counters and create a transfer
receipt. The checker does not reset field sessions, read Keychain or primary
state, or call the 7340/7341 field services. Local JSON/body counts are not wire
savings; a pass does not establish Leica/binary-file support, field-decoder
operation, signed governance acceptance, SpiderClaw compliance or customer
production readiness. This is a useful first data-path observation, not
permission to skip the ordered native-delivery and ownership gates above.

Workspace-only regression command (not a Mac operator command):

```sh
pnpm --filter @workspace/api-server exec tsx --test ../../scripts/offline/test-mac-nucleus-single-host.mjs
```
