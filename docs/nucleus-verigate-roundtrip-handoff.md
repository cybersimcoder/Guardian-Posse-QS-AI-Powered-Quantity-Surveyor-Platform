# Nucleus–VeriGate round-trip handoff

## Current disposition

The host exchange passed software qualification and merged into the canonical
repository. That is not evidence of a completed live round trip, production
acceptance, or receiver enrollment. The exchange remains default-off.

## Reviewed baseline

The canonical repository is
`cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`.
PR 45 (`integration/nucleus-verigate-return`) was originally stacked on PR 44
(`integration/pcm-roundtrip-oversight`) and later retargeted to `master`.

The candidate was inspected in `.local/reviews/nucleus-verigate`; that local
checkout is not a replacement for the GitHub source. Relevant candidate paths:

- `docs/nucleus-verigate-host-roundtrip.md`
- `artifacts/api-server/src/services/verigateNucleusExchange.ts`
- `artifacts/api-server/src/services/verigateNucleusContract.ts`
- `artifacts/api-server/src/routes/pcm-roundtrip-sandbox.ts`

The baseline explicitly uses synthetic approval for the same-process exercise.
The canonical approval reader checks keyed governance approval and chain
membership, but this inspection did not establish a separately authenticated
historical approval/admission/result service or an independently operated
receiver connection.

## Implemented on the PR 45 candidate

- Separately authenticated historical canonical reader, including direct MAC
  verification of the exact returned canonical rows and retained broker state.
- Signed owner/workspace/requester enrollment, private inventory lineage,
  immutable historical-key retention, retirement and one-way revocation.
- Existing-item-only Mac Keychain signer loading with enrolled-key correspondence.
  This adapter has not been invoked against the physical Mac.
- Bounded signed owner-scoped HTTPS transport, authenticated exact readback and
  separate canonical approval for reconstructible-artifact transfer.
- An optional unmounted operator router retaining existing session authentication,
  admin requirements and exact requester ownership. Browser replies stay hash-only.
- Actual TLS tests against a separate receiver child process, including lost reply
  after commit, restart, simultaneous source/receiver key rotation and no rerun.
- Real disposable-PostgreSQL tests of canonical approval, separate transfer review,
  ownership and tamper denial. Their actors remain explicitly synthetic.

The detailed integration procedure is `docs/nucleus-verigate-operational.md`
in the canonical repository. [PR 45](https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/pull/45)
merged into `master` on November 12, 2026 UTC. GitHub reports ten successful
checks, including Vercel. The merge record reports 126 scoped local tests
passed, including four guarded real-PostgreSQL tests. It explicitly records
no activation of the operator router, live authority or receiver, production
identity, or Mac Keychain custody. Source promotion is not live acceptance.

The `proofs:check` command in this task copy passed the six-theory source audit
only; `isabelle` was not available to the command, so it skipped the kernel
build. Even a successful kernel build would not witness live approval,
enrollment, receiver custody, or exact receipt readback.

## Required operator inputs and live evidence

No receiver URL, responsible receiver administrator, owner/workspace binding,
native credential-custody choice, designated approver or permitted transfer
input was supplied in this session. The unanswered setup form grants none of
these permissions.

Completion still requires real human approval of the exact job and independent
receiver evidence proving exact receipt retention/readback, wrong-owner denial,
historical-key verification, outage recovery and no repeated execution.
Disposable tests, including the separate HTTPS child process, cannot satisfy
these live requirements.

No live keys were enrolled, credentials provisioned, customer/reconstructible
data transferred to an external receiver, exchange services activated or physical
installations changed during this work. Only disposable synthetic test data and test keys were
used for the actual local HTTPS and canonical-database checks. No real human
or independently administered production receiver acceptance was witnessed.

The workspace's `follow-redirects` pin and lockfile were separately advanced
from 1.16.1 to the advisory's patched 1.16.2. The dependency-advisory gate passed
without adding a waiver.

The workspace API was rebuilt and its unsigned shared-runtime inventory
regenerated. The Pi bundle freshness check passed. Neither result qualifies a
physical Pi installation or the live host-profile exchange.

The full workspace API regression command,
`pnpm --filter @workspace/api-server run test:ci`, also passed: 939 test files
passed and one skipped; 4,878 tests passed and nine skipped. This verifies the
workspace runtime, not the unmerged candidate or live operator acceptance.

## Acceptance boundary

Continue to report native RTOS dispatch, generated-codebook CRTA acceptance and
production readiness as unqualified. Host-profile success cannot establish
those claims. Recovery must retry retained delivery/readback only, never rerun
a consumed job.
