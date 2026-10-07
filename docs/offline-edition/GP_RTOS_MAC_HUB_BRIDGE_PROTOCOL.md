# GP_RTOS native Mac Hub bridge — source preparation

## Status and scope

Use [the read-only bridge handoff checklist](GP_RTOS_BRIDGE_HANDOFF_CHECKLIST.md)
to track source connections, target binding, screen readback and separate
execution/ledger acceptance. Its source inventory checker never installs or
promotes a target to READY.

This prepares an **evaluation-only native worker and local Hub integration
contract**. It does not install, activate, sign, enroll or replace anything on
the working MacBook Pro. It opens no listener and changes no networking.
`productionReady`, `targetRtosReady` and `certification` remain false.

First action: `nc2.roundtrip`, using GP's C NC2 encoder/decoder on exactly
1–65,536 approved bytes inside the FreeRTOS POSIX worker. The returned metrics
and hashes come from actual encode/decode and byte equality, not dispatch
counters. This is not the complete Nucleus SDK, trained Codebook Full mode,
bare-metal GP_RTOS, a storage compression product or a certified enclave.

Use synthetic evaluation inputs until the target's approved data-custody
policy permits otherwise. Submitted input files are private but **not encrypted**
by this bridge; ownership of their retention/deletion remains with the Hub.
Receipts contain hashes and counts, not the input or encoded payload.

## Source components

- `native/gp-rtos-harness/service/gp_rtos_service.c`: existing `--once` and
  idle `--service` remain NOT_READY. New `--roundtrip` consumes raw stdin to
  EOF, rejects empty/oversized input and returns one bounded hash-only JSON result.
- `scripts/offline/gp-rtos-mac-hub-bridge.mjs`: Mac-only configuration gates,
  signed submission, one-shot execution, inbox supervisor, receipt readback,
  interrupted-job reconciliation and a review-only launchd proposal.
- `scripts/offline/gp-rtos-bridge-contract.mjs`: shared producer/consumer
  canonical signature and binding checks.
- `scripts/offline/gp-rtos-bridge-process.mjs`: fixed argv, scrubbed environment,
  bounded pipes/deadlines, process-group cancellation and bounded completion.
- `scripts/offline/gp-rtos-bridge-projection.mjs`: read-only public-key verifier
  and owner-scoped results projection; never loads a private signing key.

The existing public GP_RTOS dispatch registry does not become a native executor.
The transaction-held Guardian Governor v1 deterministic adapters are unchanged;
their contract explicitly excludes spawning processes. Local project registration
and a platform/Clerk login do not issue native execution authority.

## Authority and trust provisioning

Configuration is an independently reviewed, owner-only regular JSON file.
Its **exact file-byte SHA-256** is provided independently to the bridge, not
derived from an untrusted download. The operator supplies existing approved
keys; this code never generates production keys or enrolls a node.

Three authorities remain distinct:

1. Existing GP_RTOS release publisher: signs the candidate archive.
2. Explicitly approved owner/project native-action authority: signs exact,
   short-lived job approvals. A telemetry/enrollment key is not this authority.
3. Independently pinned enrolled Hub node: signs execution receipts.

The configured publisher, approval and node key IDs must differ. A key ID is
the SHA-256 of Ed25519 SPKI DER, not a PEM-text hash. The signing private key
must match the node public-key pin; it remains in the target's existing
credential store. Never send a private key or credentials to chat.

An authenticated, owner-checked Hub approval issuer must be qualified to issue
these tickets. **That live issuer/key mapping has not been established by this
workspace work.** The bridge supplies the signed producer/consumer contract,
not a bypass or an automatic translation of existing web approval records.
Approval issuance and receipt projection must preserve the Hub's actual
local versus cloud owner domains and current policy revocation.

Configuration has exactly these fields (all paths absolute and without symlinks):

| Field | Meaning |
| --- | --- |
| `schema` | `gp.rtos.mac.bridge-config.v1` |
| `ownerId`, `workspaceId`, `projectId`, `nodeId` | Independently approved scope; strings, 1–80 letters/digits/underscore/hyphen |
| `policyDigest` | Approved 64-character lowercase SHA-256 policy digest |
| `binaryPath`, `binarySha256` | Exact staged, signed ARM64 worker and its approved SHA-256 |
| `appleTeamId` | Independently approved ten-character Developer ID Application Team ID |
| `releasePublisherKeyId` | Independently pinned archive publisher identity; not runtime approval authority |
| `authorityPublicKeyFile`, `authorityKeyId` | Approved scoped approval signer and DER fingerprint |
| `nodePublicKeyFile`, `nodePrivateKeyFile`, `nodeKeyId` | Existing pinned Hub node credential files and DER fingerprint |
| `stateRoot` | Exact `$HOME/Library/Application Support/GuardianPosse/GP_RTOS/bridge/<nodeId>` |
| `maxInputBytes` | Integer 1–65,536 |
| `timeoutMs` | Integer 100–5,000 |

The dedicated state root must already exist, owned by the service user with
mode 0700. Configuration/private keys/input/tickets require owner-only
permissions; public keys and binaries must be owner-owned and not group/world
writable. The CLI enforces native Darwin/ARM64, ARM64-only executable,
Developer ID identity, strict codesign verification and Gatekeeper acceptance.
The archive must first pass the existing independent detached-signature stager.
No test-platform or signing bypass flag exists in the CLI.

## Exact approval envelope

Envelope: `{ "body": <ticket>, "hash": <sha256-preimage>, "signature": <base64> }`.
Ed25519 signs UTF-8 sorted-key canonical JSON of the body. The body contains
exactly:

```text
schema = gp.rtos.hub.approval.v1
jobId, ownerId, workspaceId, projectId, nodeId
action = nc2.roundtrip
policyDigest, binarySha256, inputSha256, inputBytes
issuedAt, expiresAt
```

`issuedAt` must not be in the future; expiry must be future and at most 30
seconds after issuance. Approval names the exact input bytes and binary,
not a path wildcard, shell command, model-generated approval flag or URL.
The bridge has no approval-key creation or automatic approval command.

## Local Hub producer and consumer

After independently verified source is staged **outside the live Hub tree**,
the Hub can use `submitHubJob(bridge, signedTicket, inputBuffer)`. It validates
signature, owner/project/workspace/node/policy/binary/input bindings and lease,
persists `inputs/<jobId>.bin`, then atomically publishes the immutable
`inbox/<jobId>.json`. It returns `queued_not_executed`, never a completed action.

`serveInbox` processes these tickets serially. `executeTicket` also supports
one-shot operator-supervised evaluation. Accepted and terminal envelopes are
retained in `jobs/<jobId>/`; complete pairs are copied to `outbox/<jobId>.json`.
`collectHubReceipts` re-verifies actual journal pairs against the pinned node,
scope, configuration and chain. It never uploads, repairs missing outcomes or
substitutes registry counters. `verifyReceiptPair` is the shared Hub verifier.
The feed is now connected in source to the Hub, GP_RTOS, Nucleus, PCM, VeriGate,
SpiderClaw and LSOA results views. This does **not** mean the installed Mac has
received those changes or that receipts entered the PCM/VeriGate acceptance
chains; the live issuer and independent ledger admissions remain separate.

### Read-only live screens and native binding

`GET /api/platform/hub-governor/native-results` requires an unambiguous verified
local platform bearer (no cookies or Clerk identity mixing), then checks the
account's current active state and local-project ownership in PostgreSQL on
every request. Browser paths, owner IDs and configuration pins are not accepted
as selectors. The response is `Cache-Control: no-store`.

On the installed API host, an independently reviewed, owner-only regular file
at `$HOME/Library/Application Support/GuardianPosse/GP_RTOS/bridge-bindings.json`
has exactly this structure:

```text
schema: gp.rtos.hub.bindings.v1
bindings: [
  { ownerId, projectId, workspaceId, nodeId, configFile, configHash }
]
```

`ownerId` is the actual verified local account UUID; `projectId` is an integer
from that account's **local** Governor project namespace. All other IDs and
the exact configuration file-byte hash must match the independently approved
bridge configuration. Only an authorized target operator provisions this file;
there is no browser API for changing bindings or joining email identities.
Do not derive trust pins from a same-channel download or replace existing keys.

The projection uses pinned public keys, validates immutable acceptance/terminal
pairs, and distinguishes signed queued approvals, expiry, revocation, denied
attempts, failures and unknown-stop interruptions. It does not read queued raw
input files merely to render them. A missing source or failed signature is an
explicit unavailable/integrity state; one broken bridge does not hide another.
Views show the latest 250 events with a total/truncation notice. Oversized
directories fail explicitly rather than permitting unbounded reads.

All result panels use one shared hook, refresh every five seconds while visible,
support manual refresh, show capture/fetch times, clear on identity/logout and
401/403, and label retained data stale on transient failures. Hosted-only
sessions do not fetch Mac-local journals or borrow a Clerk/Pi identity. Missing
bindings remain unavailable, never simulated. These readback signatures are
not new execution permissions, independent process attestation or certification.

CLI modes:

```text
inspect   --config ABSOLUTE_FILE --config-sha256 INDEPENDENT_PIN
submit    --config ABSOLUTE_FILE --config-sha256 INDEPENDENT_PIN --ticket FILE --input FILE
run       --config ABSOLUTE_FILE --config-sha256 INDEPENDENT_PIN --ticket FILE --input FILE
serve     --config ABSOLUTE_FILE --config-sha256 INDEPENDENT_PIN
collect   --config ABSOLUTE_FILE --config-sha256 INDEPENDENT_PIN
reconcile --config ABSOLUTE_FILE --config-sha256 INDEPENDENT_PIN
proposal  --config ABSOLUTE_FILE --config-sha256 INDEPENDENT_PIN --output STATE_ROOT/launchd-proposal.plist
```

Invoke with the already approved absolute native Node executable and the
reviewed bridge script. These are protocol descriptions, not commands to run
against the current working Hub. Do not put secrets into arguments.

## Durability, stop and recovery

- Exclusive global run lock serializes effects; job directory creation is the
  durable one-time claim. No replay after success, failure or interruption.
- Signed accepted receipt is fsynced before spawn. Child PID is durably retained
  before input bytes are released to the child.
- Terminal receipt links the exact accepted-envelope hash. JSON publication
  is atomic and no-clobber; publication failure never reruns a job.
- Job expiry, configuration/binary drift, a local `revoked/<jobId>` marker or
  supervisor interruption cancels the process group. TERM escalates to KILL.
  Unknown termination quarantines the bridge; unknown is never reported stopped.
- Infrastructure failures stop the service. Invalid approvals retain signed
  hash-only denial envelopes; a denial journal failure is not silently ignored.
- Interrupted-job reconciliation preserves original accepted bytes and emits
  `interrupted`, with `processTerminationVerified:false`. It never signals an
  old PID, removes a stale lock or retries input. A live/reused supervisor PID
  blocks reconciliation. Quarantine needs separately approved on-target review.

These are per-job signed chains, not an externally anchored CRTA clock or
independent execution attestation. Same-user/privileged host compromise and
in-place file mutation are not ruled out by path/hash checks. A dedicated service
identity and target security acceptance remain required.

## Launchd and release acceptance

`proposal` writes only a **new review file** in the dedicated state root. It
requires bridge source under the dedicated candidate tree, uses the selected
absolute Node path and preserves `com.guardianposse.gp-rtos-host-candidate`.
It does not copy to LaunchAgents or call launchctl. Crash auto-restart is
disabled to prevent unreviewed recovery. The old idle-binary proposal is not
the bridge proposal; do not register either until separately approved.

The current two-file Mac candidate archive does **not** contain these JavaScript
modules. Source handoff must independently review/pin all four modules together
before staging them. No source bundle, publisher signature or actual Mac
acceptance was fabricated by these tests.

Remaining gates: approved source handoff; Mac build; existing Apple and publisher
signing; approved Hub identity/policy/key mapping; authenticated approval issuer
and target qualification of the prepared owner-scoped receipt projection;
no-collision startup survey; synthetic
round-trip/revocation/crash tests on the Mac; independent target acceptance and
rollback approval. The installer still rejects `--activate`.

## Workspace verification

```sh
node --test scripts/offline/test-gp-rtos-mac-hub-bridge.mjs
bash scripts/offline/test-gp-rtos-mac-service.sh
```

Tests use throwaway fixture keys and a real Linux-hosted C worker. They do not
read app secrets, connect to the installed Mac, change Hub stores or prove
Darwin signing/Gatekeeper behavior.
