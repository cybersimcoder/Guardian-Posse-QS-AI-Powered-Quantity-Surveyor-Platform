# PCM governed host round-trip integration

## Current baseline source qualification — 2026-11-11

The candidate was reconciled by normal merge with master
`f6dec4f6cd1ae26a5526ccae7a3d8598bff0a103`. PRs #42 and #43 are now in that
baseline; the older integration identifiers and observations below are
historical. The route conflict retained both current Isabelle admission and
the separate PCM mount; the newer Isabelle documentation was preserved and
the unsigned source inventory regenerated. No authentication policy,
deployment profile, native allowlist or default-off activation was changed.

Fresh local checks passed with a frozen offline install of all 37 workspaces
and package hooks disabled:

- Shared-library/SDK builds, full API and Guardian QS typechecks, API production
  build and Guardian QS production build.
- The first frontend build exhausted Node's default 2 GiB heap. A local-only
  retry with `NODE_OPTIONS=--max-old-space-size=4096` passed; no deployment
  configuration was edited to obtain this result.
- 182 focused API/control tests and 53 interface/navigation tests. These include
  actual maintained NC2 encode/re-decode with private SQLite fixtures, exact
  approval/receipt binding, spend/replay/corruption checks, scoped-account and
  duplicate-aware parser fixtures, schemas, cold-import refusal, mocked
  oversight lifecycle and existing navigation/auth-mode regressions.

The actual oversight component was also exercised in a browser with explicitly
mocked, in-memory API responses. Approval did not run the job; run and digest
publication were separate actions. Lost run responses disabled retries and an
unknown canonical chain blocked approval. A 390-pixel check caught overflowing
unbroken blocker labels; wrapping plus an automated regression fixed it.
The final mobile document had equal scroll/client widths and no overlapping
controls. These observations do not authenticate a human or execute the codec:
the recording is component/mock evidence only. Earlier navigation styling
evidence remains separately labeled in the PR.

The three opt-in PostgreSQL cases were not rerun: their earlier results below
remain historical, not fresh canonical-store acceptance. No browser-acceptance
API, operational database, real sign-in, native/proof worker or device was
activated. Current interactive evidence must be labeled by its actual data
source; an in-memory browser fixture cannot qualify human approval or a live
canonical store. Exact-head hosted checks and Vercel must pass separately
before the operator-approved protected merge. Production readiness stays false.

## Scope and baseline

This is an **implemented source-run sandbox composition**, not production RTOS
qualification. It combines PR #42's separately gated Isabelle broker and PR #43's
portable offline component exercise with a new, independent PCM host profile.
Neither existing PR is merged or closed by this integration. The integration
target was master `0f0c1cd52597b0d27df80d766fea77fe081e540c`; retained source
inputs are #42 `10b8a71add1db8090fc9c9f325e3a9b704beae35` and
#43 `eb0fe41a5c206bbbd6e30698b44cfe46d6cedf55`.

No NC2 native allowlist, Isabelle profile/permit schema, existing authentication
policy, production configuration, or deployment is changed. The new SDK `./nc2`
subpath exports the **unchanged** maintained binary NC2 implementation, not a new
native operation. Existing `boundary-probe` code from #42 is retained but was
not enabled for this work.

## Five tasks and requirement-to-evidence map

| Task | Implemented source | Focused evidence | Explicit limit |
|---|---|---|---|
| 1. Exact job and integration baseline | `pcmRoundTripContract.ts`; independent `gp.pcm.host-roundtrip.job.v1` | Strict fields, changed policy/operation/parameters/limits, input bounds and runtime identity tests | Source-run host profile only; not complete supply-chain attestation |
| 2. Human decision → PCM admission | `pcm-roundtrip-sandbox.ts`; existing session/admin middleware, canonical action intake and approval-reference lookup | Genuine API JWT middleware invocation; fixture controls plus three opt-in actual PostgreSQL canonical integration cases | Disposable-store software acceptance only; no real human UI session exercised |
| 3. Durable single-use dispatch | `pcmRoundTripSandbox.ts`; SQLite immediate transaction, spend-before-component, private fixed entry | Two broker instances, revoke-during-refresh, replay, reopen, injected uncertain failure and retained-SPENT fixture | Same-process component entry; no OS isolation, native permit, physical worker or resource supervisor qualification |
| 4. Bound result and independent verification | `pcmRoundTripVerifier.ts`; strict receipt and separate re-decode | Actual maintained NC2 encode/decode, raw passthrough, mismatched receipt/admission/artifact rejection | Independent computation, **not independent receipt authentication**, not generated-codebook/CRTA |
| 5. Oversight lifecycle and denial visibility | Authenticated read model and `PcmRoundTripOversight` in Governance Operations | Mocked-API UI cases for explicit request/review/approve/run/publish, digest substitution, unknown chain, lost response and stale selection | Component tests are not a live browser/human approval session; no live-service recovery |

Source paths above are under `artifacts/api-server/src/services`, except
`pcm-roundtrip-sandbox.ts` under `src/routes`.

## Exact job and authority semantics

The server derives the actor from the existing verified API session. A strict
request accepts only canonical `inputBase64`, from 1 to 4096 decoded bytes.
It never accepts actor/admin claims, commands, executable paths, permits,
caller-generated signatures, resource overrides, or an approval boolean.

The immutable job binds UUID, actor, fixed host target and operation, parameters,
input hash and length, current source/codec/toolchain digests, policy version,
five-minute expiry, 4096-byte input bound and one dispatch. The source identity
hashes this composition's source files; the codec hashes its loaded runtime
file; the toolchain identity binds Node/V8/platform/architecture. This does not
hash every transitive dependency, Node executable, host configuration or OS.
It deliberately refuses a bundled environment where required source identity
files are unavailable. It does not claim production bundle qualification.

The existing Governance Operations approval surface records the exact
`payloadHashes.pcmJob` request digest. This sandbox accepts a **reference only**,
then resolves the canonical record server-side. The existing validator must bind
the action, authorization decision, approver and exact payload digest. In
addition, the chain must be valid, nontruncated, keyed, and contain that record.
Unsigned, inaccessible, corrupt or incomplete authority fails closed. Existing
audit signing key material is not created, collected, changed or logged here.

The canonical decision has a one-minute dispatch validity window. It cannot
extend the job's five-minute expiry. Approval after the job's final minute can
therefore be rejected; create a fresh job for another review. The requesting
administrator may also be the reviewing administrator under the **existing**
policy; this change does not add a two-person/separation-of-duties requirement.

Authorization is refreshed before local consumption. SQLite serializes
**local** revocation and spend; a revocation during the asynchronous refresh
wins before spend. Once spent, a late revoke returns `TOO_LATE`, never a refund.
There is no cross-database atomic transaction between PostgreSQL audit reads and
SQLite spend, nor a newly invented global revocation service. This is a
remaining requirement before a distributed/native authority connection.

## Lifecycle and recovery

```text
REQUESTED --exact canonical approval--> APPROVED --commit spend--> SPENT
    |                                     |                       |
    +----------local revoke---------------+                       +--> VERIFIED
                       |                                          +--> UNKNOWN
                    REVOKED
```

Inspection reports retained `SPENT` as `UNKNOWN`: the component may or may not
have run. Neither state is resumable. Uncertain component/evidence failure is
non-retryable under that authority; a new job requires a new action and approval.
A failed approval-intake commit revokes its orphan local request. Rejected
requests return explicit HTTP errors; they are not manufactured into successful
timeline transitions. Native/proof/CRTA/resource-supervisor blockers remain
visible even when the host component verifies successfully.

The stored snapshot chain covers job, selected input, state, approval and
receipt. It detects accidental/local modification unless an attacker can
rewrite the private database and recompute the unkeyed chain. A privileged
process/filesystem attacker is inside this sandbox's trust boundary. The
private TypeScript entry is **not an OS security boundary**. Calling the public
NC2 library separately remains possible; it does not constitute a governed
native dispatch. The critical unauthorized **native** executor test remains
`BLOCKED/NOT_RUN`; the test here proves only rejection at this broker entry.

The receipt binds the exact job, approval snapshot, committed admission event,
encoded artifact and restored input. A separate verifier parses strict fields,
checks the expected bindings and hashes, decodes the actual artifact and compares
restored bytes' digest/length. It rejects missing/substituted evidence. The
classification is always `HOST_COMPONENT_LOCAL_INTEGRITY_ONLY`, with native RTOS,
kernel proof, generated-codebook/CRTA and production readiness all `false`.
It makes no compression-savings claim; receipt overhead may outweigh compression.

## Canonical terminal evidence and GUI follow-up

Governance Operations (`/guardian-qs/governance-operations` in the sibling-app
layout) now includes PCM host oversight. An operator can explicitly create a
request from a **public synthetic host fixture**, inspect all bound job fields
and digests, acknowledge review, record canonical approval and bind its reference.
Execution is a **separate button**: approving never automatically runs a job.
The checkbox is only UI review acknowledgement, never server authority.
The generic approval button is hidden for PCM jobs so their exact-job panel is
used instead. Existing non-PCM approval behavior is unchanged.

Unknown/broken canonical chain, local integrity failure, expiry and uncertain
states disable applicable controls. A lost run response immediately leaves
the panel in `UNKNOWN`, with execution disabled until an explicit refresh
establishes server state. Delayed responses from an old selection are ignored.
There are no automatic execution retries, service-restart controls, installers,
proof buttons or native-device operations in this panel. Backend flags are not
activated by visiting it.

`POST /api/pcm-roundtrip-sandbox/jobs/<id>/publish-evidence` accepts only `{}`.
It rechecks the retained local snapshot chain, exact admission, approval and
receipt, independently re-decodes the artifact, and re-resolves the original
canonical approval/chain. Historical approval expiry does not authorize new
execution but does not erase a completed run's verifiable evidence.
Publication uses the existing canonical append operation and a deterministic
`pcm-host:<id>:evidence` idempotency reference. It publishes **digests only**,
with host-only classification and false native/proof/CRTA/readiness flags.
It never calls dispatch or the encoder. Missing or inconsistent publication
confirmation must be inspected in canonical history; it does not refund spend
or authorize execution retry. Canonical chain HMAC is still not independently
authenticated receipt/receiver acceptance.

## Operator flow (documentation only; not activated in this task)

These routes exist only behind the existing authenticated administrator
middleware. By default no broker or SQLite database is created. Production
`NODE_ENV` and a `REPLIT_DEPLOYMENT` marker independently refuse activation.
Both `GP_PCM_ROUNDTRIP_SANDBOX=1` and a private absolute
`GP_PCM_ROUNDTRIP_DIRECTORY` would be required in a separately approved,
source-run non-production sandbox. **Do not set them in production.**

1. Submit selected fixture bytes to `POST /api/pcm-roundtrip-sandbox/jobs`:
   `{ "inputBase64": "<canonical base64 of intentionally selected bytes>" }`.
2. Inspect the returned job/digest and existing pending governance action.
   A human reviews the exact job, identity, expiry and limits through the existing
   Governance Operations process. Its existing approve operation uses the
   action ID. This document does not authorize performing an approval.
3. Bind its returned `approvalReference` with
   `POST /api/pcm-roundtrip-sandbox/jobs/<id>/authorize`.
4. Submit an empty JSON object to `POST /api/pcm-roundtrip-sandbox/jobs/<id>/run`.
5. Read `GET /api/pcm-roundtrip-sandbox/jobs/<id>` for state, timeline evidence
   references, receipt and **remaining blockers**.
6. Before spend, an empty JSON object to `/jobs/<id>/revoke` cancels the local
   request. Never retry `SPENT`/`UNKNOWN`, auto-approve recovery or restart a hub.

Do not paste credentials or real sensitive telemetry into review artifacts.
The local database contains intentionally selected input bytes and can
reconstruct them from encoded receipts. Keep it private; an exported receipt is
not inherently redacted.

## Restricted verification

Run only with maintained dependencies already available:

```sh
pnpm --filter @guardian-posse/nucleus-sdk run build
pnpm --filter @workspace/api-server exec vitest run \
  src/services/pcmRoundTripSandbox.test.ts \
  src/routes/pcm-roundtrip-sandbox.test.ts --maxWorkers=1
pnpm --filter @workspace/api-server exec tsc --noEmit --target ES2022 \
  --module esnext --moduleResolution bundler --strict --esModuleInterop \
  --skipLibCheck --types node \
  src/services/pcmRoundTripContract.ts src/services/pcmRoundTripSandbox.ts \
  src/services/pcmRoundTripVerifier.ts src/services/pcmRoundTripSandbox.test.ts
pnpm --filter @workspace/guardian-qs exec vitest run \
  src/components/PcmRoundTripOversight.test.tsx \
  src/pages/__tests__/GovernanceOperations.smoke.test.tsx --maxWorkers=1
pnpm --filter @workspace/guardian-qs exec tsc -p tsconfig.pcm-check.json --noEmit
```

These tests use temporary private SQLite files, selected synthetic input,
fixture approval readers and in-memory invocation of actual router middleware/
handlers. They neither listen on HTTP sockets nor contact the canonical
PostgreSQL authority. Process launch/network APIs are denied by test tripwires;
these are regression guards, **not a hostile-code confinement proof**.
The canonical adapter's record/chain responses are mocked and clearly separated
from the genuine JWT middleware and actual codec observations.

### Separately approved disposable PostgreSQL acceptance

The source now includes three real canonical-store integration cases in
`pcm-roundtrip-sandbox.postgres.integration.test.ts`. They are disabled by
default. After explicit disposable-database authorization on November 1, 2026,
**all three passed** against the actual canonical implementation. They verify:

1. Actual canonical intake → signed API-session middleware → canonical approval
   record → bound admission → actual host NC2 → reverified, idempotent canonical
   terminal digest receipt.
2. Local revocation after actual canonical approval denies dispatch.
3. Exact payload substitution and unrelated signed-field tampering of an
   actual canonical approval both deny dispatch before spend.

These are still **synthetic test operators**, not evidence that a human performed
the review. No HTTP listener, native executor or proof evaluator is involved.
The in-memory router harness includes the real outer `requireAuth` layer that
the application mounts before the canonical administrator-only approval router.
It never injects verified claims. The runner uses Vite's supported
`--configLoader runner` mode to avoid writing bundled configuration into
root-owned dependencies while tests execute as an unprivileged user.
Post-run checks found no remaining PostgreSQL processes or `gov_pg_*` cluster
directories. No software installation, permission broadening or application
service activation was needed.

Only after explicit authorization for a disposable test database:

```sh
bash artifacts/api-server/scripts/test-pcm-canonical-postgres.sh \
  --allow-disposable-postgres
```

The runner refuses missing opt-in, clears ordinary application environment,
uses an existing unprivileged account when launched as root, starts only a
private Unix-socket PostgreSQL cluster and tears it down on exit. It installs
nothing. Filesystem marker and connected-server data-directory/database
identity checks precede every test schema write. Only the audit table is
provisioned in that disposable cluster; the actual canonical implementation
is used, not a replacement store. Test signing material is generated in memory,
never printed or reused as deployment configuration. If cleanup fails, stop
and inspect the retained private cluster rather than claiming isolation or
successful teardown.

No proof, native worker, hardware/device command, installer, network-dependent
evaluation, live human session or service activation is part of these commands.
Do not set `GP_ISABELLE_ISOLATION_TESTS=1`; retained #42 live isolation tests are
outside this task. The #43 packaging suite starts guarded fixture child Node
processes, so it was not rerun in this restricted phase. Its prior results are
not new end-to-end acceptance.

## Production blockers / next qualification boundary

- Native PCM→RTOS admission and direct-native-executor denial, including exact
  private entry authority and uncertain-spawn behavior.
- Cross-authority revocation linearization and independently authenticated
  receipts/acknowledgements with qualified identity/key custody.
- Actual generated-codebook/codeword CRTA acceptance; the NC2 host profile
  cannot stand in for that work.
- Qualified resource supervision, target timing, real device/receiver evidence
  and source-to-delivered-binary authenticity.
- Real required Isabelle evaluation, exact theory/session/toolchain/result
  binding and its own selected-profile completion gate.
- Browser verification of the oversight UI and a real authenticated human
  approval round trip. The disposable-store integration suite has passed;
  it does not substitute for either of these acceptance gates.

The separate source-only browser launcher is documented in
[`pcm-browser-acceptance-launcher.md`](pcm-browser-acceptance-launcher.md).
It excludes normal application startup. The normal legacy PCM verifier still
rejects platform password-session tokens; only the separately opted-in
acceptance composition selects the scoped adapter documented in
`pcm-local-account-acceptance.md`. Do not treat successful password login or
the host software tests as browser acceptance.

All are explicit blockers, not implicit passes from CI. No merge or deployment
is authorized or performed by this integration.
