# Canonical approval and separate VeriGate receiver

## Baseline reconciliation qualification — November 12, 2026

This candidate was reconciled with master
`76141a4fe6ab3ade9aa669a0fd2f24303add46ec`, including the merged PR44/PR45
implementations. The conflicting canonical-reader APIs are preserved separately:
the enrolled reader stays byte-unchanged, and the local-only adapter has its own
module with exact returned-row authentication. The focused test configuration
retains both the enrolled/operator suites and the local canonical/peer suites.
This avoids silently dropping existing transfer-review or enrollment controls.

Current local qualification passed:

- Fresh frozen offline installation across 37 workspaces, with install hooks
  disabled, followed by shared-library and maintained SDK builds.
- Full API typecheck and production build, plus a separate API-policy typecheck
  including the new services, tests, receiver fixture, exercise and test config.
- 76 focused tests across eight files. Four reconciliation regressions cover
  unauthenticated canonical rows despite valid chain membership, a different
  authenticated approval row, refusal of remote reconstructible transfer and
  refusal of local transfer without explicit custody permission.
- Both reader APIs remain available. The combined suite reran PR45's actual
  local HTTPS receiver-child recovery/rotation checks. PR46's new peer tests
  remain in-memory protocol/handler tests, not independently operated services
  or witnessed human acceptance.

The four previously approved PostgreSQL cases were not rerun here: the tested
database case file, authenticated-row helper and enrolled canonical/operational
readers are byte-unchanged from master. Their passing evidence is reused only
for those unchanged inputs, not claimed as real-DB coverage of the new local
composition. No operational database or live peer was started.

No normal startup, authentication middleware or deployment profile changed.
No GUI changed; protocol tests are more direct evidence than an invented
browser surface. All physical-target, human-review, custody and installation
blockers below remain. Source promotion requires the final inventory check and
all six exact-head protected CI contexts plus Vercel; local success alone does
not authorize a bypass or establish deployment success.

## Status

Source-prepared continuation of the NC2 host-component integration.
This does not activate a listener, database, installed service or device.
No real operator sign-in, human review, independently running peer or
physical-target acceptance is claimed from the unit tests.

## Architecture

```text
SOURCE TRUST DOMAIN
  existing local-account sign-in and exact-job human review
    → canonical keyed approval
    → existing PCM broker spends authority and runs Nucleus once
    → existing digest-only canonical terminal publication
    → canonical metadata authority checks retained job/result and full chain

SEPARATE RECEIVER PROCESS
  receiver-signed challenge → source canonical metadata authority
  authority-signed, challenge-bound response → receiver
  source-signed artifact → independent decode and expected-evidence checks
  retained receiver-signed acknowledgement → source outbox
  receiver-retained readback → source completion
```

The field-source key, canonical-authority key and receiver key are three
distinct Ed25519 credentials. Key reuse across these roles is rejected.
The receiver does not need the source database URL, session key or audit
signing key. It pins the canonical authority's public key and authenticates
metadata responses with a fresh signed challenge.

Authority metadata contains the job and original approval identities, hashes,
canonical row references and verified result-record MAC. It is **not raw input**,
but still contains identity metadata and must remain private. It is a signed
source-authority attestation to a chain read, not a portable independent
verification of every PostgreSQL audit MAC or an external truncation anchor.

## Canonical acceptance rules

The local-only `createCanonicalNucleusReader()` / `bindCanonicalNucleusReader()`
live in `verigateNucleusLocalCanonical.ts`. PR45's enrolled reader remains
unchanged in `verigateNucleusCanonical.ts`, including its separate transfer
grant and signed enrollment requirements. The two compositions are not
interchangeable: this local factory still refuses remote artifact transfer.
Separating the modules resolves their independently introduced, incompatible
APIs without replacing the newer enrolled path.

The local-only adapter:

- Require an already VERIFIED broker result and its historical approval.
- Require the exact scoped local-account approval stamp, job digest,
  original approver and decision time from canonical records.
- Require the canonical terminal evidence event for the same job, operation,
  target, approval reference, admission digest, result digest and approval digest.
- Require both records to be keyed and present in a currently valid,
  non-truncated governance stream.
- Authenticate each exact returned row through the existing MAC-checking
  `findAuthenticatedGovernanceActionByRequestId` capability. Chain membership
  alone is insufficient. Require the authenticated approval's row ID and
  complete envelope to match the separately validated eligibility record.
- Return only expected evidence metadata, never encoded/raw input.
- Do not approve, authorize, run, repair or retry an operation.

`createAuthenticatedNucleusReader()` sends a receiver-signed query and accepts
only an authority-signed response bound to its fresh challenge, exact job and
short validity interval. A previously valid response cannot satisfy a new
challenge. Unknown scope, missing canonical evidence, stale time, signature
failure or store unavailability fails closed.

## Transport and composition

`prepareCanonicalNucleusSource()` composes the real canonical reader, authority
handler and source outbox. It accepts an existing broker and separately supplied
keystore-backed `KeyObject`s from trusted operator composition. It never creates
an account, approval or native key. Its explicit `deliver(id)` method only handles
an already executed, canonically published result; it has no dispatch call.

`prepareAuthenticatedNucleusReceiver()` belongs in the separately started receiver
process. It composes the pinned metadata client, independent verifier and durable
receiver store without importing the source DB or ordinary application startup.

`nucleusPeerHandler()` exposes only its role:

- Source authority: `POST /v1/nucleus/expected`
- Receiver: `POST /v1/nucleus/accept` and `POST /v1/nucleus/readback`

Requests have bounded, duplicate-key-aware JSON parsing. Browser origins,
cookies, bearer sessions, path aliases and query overrides are refused.
All application authority is from pinned signatures and configured scope,
not ambient browser credentials.

`nucleusPeerClients()` uses fixed exact origins/routes, bounded streamed JSON,
normal HTTPS verification or literal loopback HTTP, no redirects and no cookies.
Deadline cancellation must be honored by transports. A signed response is still
checked against exact expected evidence and receiver retention.

The provided listener starter binds only `127.0.0.1`, is explicitly authorized,
uses unprivileged ports and refuses production/deployment markers. It does not
configure a public TLS server or open a firewall. Remote production serving is
outside this local acceptance composition.

### Raw-data custody stays separately controlled

The source factory requires `allowLocalArtifactTransfer: true` and a literal
loopback receiver origin. It refuses remote reconstructible-artifact delivery,
even over HTTPS. An execution approval does not implicitly approve exporting
the underlying data. Remote custody needs a separately reviewed, exact
receiver/data-purpose policy and authorization; do not remove this guard to
make a demo pass.

## Live operator acceptance procedure — NOT YET WITNESSED

1. Choose the source Hub and receiver topology. Obtain explicit authorization
   before starting acceptance processes, using a disposable database, enrolling
   credentials or touching physical services.
2. Confirm the reviewed source pin and source inventory on both peer runtimes.
   Preserve the working installation and existing credentials. Do not install,
   restart or replace anything as a side effect of this verification.
3. Obtain field, authority and receiver key handles through the approved native
   keystore. Enroll/pin the public keys and exact workspace/source/receiver
   identities through an authorized operator procedure. Never paste private
   keys, passwords, session tokens or database URLs into reports.
4. Start the already-supported restricted local-account acceptance surface
   only after its separate disposable-database preflight and startup permissions.
   Use actual operator sign-in; do not issue a synthetic session in the test runner.
5. Request the non-sensitive selected input. Inspect the exact job/input digest,
   target, source/codec identity, policy, expiry and limits. A real human must
   deliberately approve through the existing review route. Approval alone must
   not execute or transmit anything.
6. Explicitly authorize and execute the job once, then publish the canonical
   terminal evidence through the existing host oversight flow.
7. Configure the source and separately started receiver factories with their own
   private stores and keystore handles. Record distinct process identities and
   exact endpoint origins. Keep the authority and receiver route surfaces separate.
8. Explicitly call source `deliver(jobId)`. Verify canonical authority lookup,
   actual decode, signed acknowledgement, receiver retention and source readback.
   Record `HOST_COMPONENT_ROUNDTRIP_COMPLETE`, never installation READY.
9. Test wrong-owner access, missing result publication, tampering, a stale
   authority response, receiver outage and a lost acknowledgement. Recover only
   by delivery/readback retry of the retained event, not by repeating execution.
10. Stop only the explicitly started acceptance processes and preserve private
    evidence. Record what was actually witnessed, including operator action,
    process separation and any unresolved custody/identity gap.

The factories are source-level building blocks, not an automatically provisioned
installation or a new operational UI. Host-specific keystore wiring, real process
startup and real human acceptance remain explicit gates.

## Physical Hub / RTOS qualification remains blocked

The available `native/gp-rtos-harness` is a real FreeRTOS GCC/POSIX host harness.
Its task/queue and native codec evidence is not proof of an authenticated,
revocable exact-job admission seam. No such native integration was connected by
the host exercise. Do not relabel that path as native RTOS admission.

Before any target run, obtain the chosen Hub/decoder roles, installed source pin,
operator access and explicit operation authorization. Inspect the actual adapter.
Require direct native executor denial without authority, one-time admission,
revocation/expiry behavior, bounded execution, crash reconciliation and the
same signed receiver return path. Missing implementation is an implementation
blocker, not a missing test that can be waived.

No Mac/Pi address or authorization is inferred from repository samples, prior
receipts, discovered listeners or a cloud sandbox. Physical acceptance stays
NOT RUN until the actual target evidence exists.
