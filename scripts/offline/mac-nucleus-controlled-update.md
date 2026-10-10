# Mac Nucleus controlled update and production-readiness reporting

## Scope and current boundary

This is a source-review and native-qualification procedure, not an installer or
permission to bypass recovery, signing, identity or service-ownership gates.
Keep the working `$HOME/GuardianPosseHub` installation intact. Preserve the
primary local Hub destination, distinct encoder/decoder Keychain identities,
credential history, independent delivery counters, pending signed events,
codebooks, application records, nginx ownership and the independently running
local-model service. Do not run a broad pull, reset, session reset, credential
initialization, automatic enrollment, key rotation or database migration.

The operator's checks found both codec status endpoints reachable with local
primary destinations. A request for server-captured native telemetry returned
HTTP 400, `data field required`, before encoding. This establishes an unsupported
request contract, not failed byte restoration or cryptography. Unknown mirror
classifications do not establish whether the installed status field is absent,
null or differently shaped.

The repaired source:

- Captures fresh OS uptime/load/memory only on a Darwin ARM64 encoder.
- Keeps the session key between the encoder and decoder; never returns it to
  the browser or a qualification report.
- Verifies exact restored bytes, their SHA-256, session and chain-head agreement,
  successful block checks and absence of failed blocks.
- Uses independent genesis-bound sessions for verified observations. It does
  not reset the operator's manual session or claim a continuous payload chain.
- Requires bounded, stream-appropriate primary receiver acknowledgements before
  committing delivery sequences; rejects redirects and HTML success pages.
- Retains exact signed pending events for retry. Primary and optional mirror
  destinations have independent continuity and acceptance requirements.
- Preserves historical signed-receipt canonicalization. The new operational
  input/payload/restored digests are not silently added to the signed schema.

## 1. Exact-source review and transfer

Use only the independently verified private review commit supplied with this
report. Source SHA-256 and Git object identities are integrity references, not
release signatures or independent trust anchors.

Review the changed paths against the verified base. In particular, review the
two exact offline-auth middleware passes, codec route auth, decoder-forwarding
contract, strict NC2 handling and the native operator read guards.

The approved fresh checkout is `$HOME/GuardianPosseHub-fresh`. If occupied, dirty,
at a different pin or owned by another user, stop: do not overwrite, reset or
switch it automatically. Agree a separate source staging destination first.
Authenticate to the private repository locally using existing secure GitHub
authentication; never put credentials in a clone URL or paste them into chat.

Confirm the review commit and selected file hashes against the delivered
manifest before compiling. Compile in a new isolated source/build directory,
not the working Hub. Keep project-package dependencies inside that source
tree; live-workspace outputs must not satisfy missing declarations.

Use the existing isolated build procedure where its source/port/state
preconditions are satisfied. It accepts `--plan` or explicitly `--build`,
`--source`, `--expected-commit`, and, for building, `--pnpm`.
Start with the non-mutating plan using the supplied full review commit and
the approved fresh checkout. Do not substitute a branch name for the commit.
The build creates its own unused, timestamped staging destination and requires
the existing absolute pnpm entry.
Do not install a different toolchain automatically. The builder requires pnpm
10.26.1 and disables package install hooks. It compiles only; it is not a network
sandbox and does not establish native runtime acceptance.

Required candidate checks: SDK tests/build; matching API typecheck/build and
codec/native-auth regressions; Hub UI build and codec interaction tests.
Inventory the actual compiled outputs. Any missing dependency, compile failure,
source mismatch or unqualified release asset is a stop, not a skipped pass.

## 2. Recovery and custody gate — before runtime or cutover

Existing recovery evidence is incomplete. The earlier preflight stopped at
unreviewed custom database routines and storage prerequisites. No verified
backup/restore rehearsal was established by that stop.

Complete the separately scoped recovery procedure before changing the live
runtime. Keep sensitive routine definitions, database bytes, configuration and
keys local. Use the verified PostgreSQL-major-compatible tools; never change
the working server merely to match a backup client.

Bind recovery evidence to the actual configured local database and all relevant
filesystem writers. A database-only backup while those writers run is not a
consistent combined recovery point. State copying, credential reuse/path
rebinding and any pause require their own bounded, approved scope.

## 3. Isolated native acceptance

Before starting candidate code, verify delivered bytes and applicable release
signatures with independently pinned authorities. An unsigned evaluation
candidate stays evaluation-only and cannot pass the production signing gate.

Use an explicitly approved isolated restored database and separate state.
Establish controls against real mail, billing, relay dispatch, Pi commands,
queued-work replay and other external effects. A different directory or port
alone does not prove isolation. Do not copy live keys into a test service as
an incidental setup step.

Qualify fresh Darwin ARM64 observations with distinct approved encoder and
decoder identities. Prove at least two successive roundtrips, exact bytes,
session isolation, CRTA tamper rejection and preserved manual-session behavior.
Re-verify retained receiver receipts against historical keys and Hub predecessors.
Keep the primary local, and do not enable cloud mirroring implicitly.

## 4. Bounded cutover — separate authorization

Only after recovery, applicable signature verification, isolated acceptance
and an all-product preservation check pass:

1. Identify the actual owners of the API and codec listeners and their supervisor
   tree. A child process may be supervised by the shared Hub job. Do not invent
   launchd labels, kill an arbitrary port owner or start duplicate jobs.
2. Define the exact compiled outputs to replace, expected old/new hashes,
   bounded pause/resume procedure, protected rollback copies and deadline.
3. Obtain explicit approval for that exact service interruption and custody plan.
4. Update the selected outputs without replacing runtime configuration, state,
   keys, journals or codebooks. Do not run schema bootstrap/migrations as an
   incidental installer step.
5. Resume only the selected approved owners. Verify all preserved products,
   authentication, records and integrations—not just codec liveness.
6. Record completed, failed, interrupted or rolled-back execution evidence.
   Do not remove rollback custody until native acceptance finishes.

No generic stop/start or copy-over-live command is provided here because
supervisor ownership and recovery readiness are not yet established.

## 5. Four independent reporting dimensions

| Dimension | Required measurement/evidence | What it does not prove |
|---|---|---|
| Receipt delivery and mirroring | Local and hosted receivers separately; actual signed event references, pending/acknowledged/error states, exact retries, destination/owner enrollment, retained record re-verification | HTTP 200 or a reference alone is not retained acceptance; primary success is not mirror success |
| Exact-byte restoration | Fresh source bytes, exact restored bytes, matching hashes, session/head binding, all blocks verified, tamper rejection | Matching unsigned observations are not a release signature, hardware attestation or VeriGate verdict |
| Compression economics | Report original bytes, codeword bits, serialized application-payload bytes and measured attributable wire bytes separately | Codeword reduction is not net bandwidth savings; application payload excludes HTTP/TLS and other traffic |
| VeriGate acceptance | Retained, scope/freshness-bound evidence and independently verified signatures/verdicts under the actual acceptance procedure | Codec integrity, receipt transport, a dashboard flag or a hash alone is not VeriGate acceptance |

Codeword reduction (%) = 100 × (1 − codeword bits / original bits).
Net application-payload savings (%) = 100 × (1 − serialized payload bytes /
original bytes). Permit negative values: the legacy field representation retains
original blocks and metadata and can expand.

Net bandwidth savings requires measured attributable transport bytes for a
declared baseline and equivalent observation interval, including relevant
request/response, receipt/mirror, retry and transport overhead. Until that
measurement exists, report **UNMEASURED**, not zero and not the codeword ratio.

The existing signed receipt schema does not bind the new operational SHA-256
fields. Do not call those fields signed evidence. Any future signed binding
needs a reviewed, versioned contract that preserves historical verification.

## Production-ready verdict

READY requires every applicable gate: independently verified release delivery,
native runtime/source identity, accepted recovery, preserved custody and product
behavior, fresh repeated restoration evidence, verified retained local receipts,
verified retained mirror receipts if mirroring is in scope, qualified codebook
state, measured transport economics for any bandwidth-savings claim, and actual
VeriGate acceptance for any acceptance claim.

Missing evidence is NOT_READY or UNMEASURED, never implied success. A source
review branch, a compiled candidate or passing software tests alone cannot make
this verdict READY.
