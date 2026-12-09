# Transferable governed-path sandbox exercise

“Through RTOS” means governed RTOS admission/dispatch, NOT a network or hardware
port. That native connection is **BLOCKED**, not simulated into a passing result.
This packet measures the maintained Nucleus NC2 TypeScript codec and maintained
signature/authority-validator components. Synthetic orchestration is separate.

## Initial gap map

| Classification | Observed state |
|---|---|
| Existing and usable | Maintained Nucleus `nc2Binary.ts`; signed-envelope and native ticket validator; deny-default fixture guard and 41 safety controls. |
| Existing but not connected | LSOA Overwatch, SpiderClaw request/journal routes, Hub receipt verifier/ack routes. None is started by this exercise. |
| Missing implementation | Qualified telemetry→agent→PCM→native RTOS admission adapter; durable authority/revocation supervisor and independently trusted receipt/ack integration. |
| Unavailable here | C compiler/make on PATH; required Nix ELF loader for retained native binary; configured Isabelle executable. Existing native binary source linkage is not established. |
| Physical qualification | Actual enrollment, independent keys, native target timing/WCET, installation, physical isolation and real receiver acknowledgement. |

The actual checkout was compared to the remote master before creating a new
local exercise branch. `SOURCE_IDENTITY.json` records commit and cached master;
the runtime source inventory hashes the selected local exercise overlay.
Nothing is committed, merged or pushed by the builder/runner.

## Operator procedure

1. Preserve the received archive and its externally recorded SHA-256. Extract
   into a **new** directory, never over an existing installation or checkout.
2. Inspect `SOURCE_IDENTITY.json`, `SHA256SUMS` and this gap map. Checksums are not
   independent signatures. Do not trust keys merely because a packet includes them.
3. Supply an already available Node **22.15+** with the permission model,
   synchronous module hooks and type stripping. No npm packages, compiler,
   database, cloud or network are required. No runtime is installed by this kit.
4. Run the single supported exercise command from the packet:

   ```sh
   sh run.sh
   ```

5. Expect exit **2**: full-chain acceptance is BLOCKED. Exit 0 is reserved for
   the read-only fixture-report checker, 1 means a failed control/verification,
   and 64 means unsupported arguments. A green component test is not installation
   acceptance. Inspect the freshly created `results-*/SUMMARY.txt` and report.
6. To require Isabelle, use `sh run.sh --require-isabelle`. Its absent evaluator
   stays a **required BLOCKED condition**, never silently becomes optional. The
   existing maintained installer/evaluation script is reference source only;
   this guard cannot launch it, install dependencies or evaluate proofs.
7. Check a retained report without executing the codec workload again:

   ```sh
   sh run.sh --verify-report /absolute/path/inside/this/packet/scripts/qualification/verigate-fixtures/results-XXXX/report.json
   ```

   This checks source pins, report checksum, fixture signatures and actual
   re-decoding. It does not rerun admission, compression, RTOS or proof sessions.
   Fixture keys are NOT independently approved production/enrollment keys.
8. Retain the original report and summary together. Component completion without
   receiver acknowledgement is **LOCAL_COMPLETE / ACKNOWLEDGEMENT_PENDING**,
   never end-to-end complete. Delivery retries are fixture bookkeeping only:
   no receiver is contacted and no execution is repeated.

## Safety and evidence boundaries

- Synthetic telemetry is generated in memory. No user file input, discovery,
  enrollment, external platform, transport credentials, human approval or
  corrective action is accepted or manufactured.
- Fixture standing authority binds actor, target, exact operation/parameters,
  input/artifact digests, policy version, expiry and resource limits.
  It is a **synthetic PCM/RTOS model**, NOT a deployed PCM policy service.
- The existing guard is copied byte-for-byte, not weakened. Node denies
  children/workers/addons/WASI and filesystem writes. Guarded APIs deny network
  access before component import. This is reviewed-code containment, not a
  security claim for malicious JavaScript. No networking configuration changes.
- The shell writes only a fresh private result directory. Report retention is
  through stdout; the guarded process cannot overwrite a platform installation.
- Actual codec: `nc2-lz77-v2-binary`; no GCQ/generated-codebook or CRTA-acceptance
  claim. Input/output hashes, sizes, strategy and timings are measured. Exact
  bytes are independently re-decoded. Serialized payload, authorization,
  admission, terminal receipt and verification bytes are counted separately.
  The readable summary also measures the complete retained JSON report;
  expansion including evidence is reported even if codec bytes shrink.
  No actual network-transfer or end-to-end bandwidth measurement is claimed.
- Worker exit status is **null** because the measured component is in-process,
  not a spawned worker. Real timeout/crash and concurrent native dispatch cases
  are BLOCKED, not supplied with fake results.
- The maintained native-ticket validator is exercised only as a separate source
  component; its ticket is never used to authorize a different JS worker.
- The critical direct-native-executor bypass test is **BLOCKED / NOT RUN**.
  A denial in the fixture facade does not qualify a native execution boundary.
- Synthetic admission and result receipts bind the same execution ID, exact
  authorization hash, request hash and previous-receipt hash. Independent
  verification rejects missing admission and substituted authorization/job links.
- Reports contain public fixture verification keys, never private signing keys
  or customer credentials. Included keys support fixture consistency checks,
  NOT independent production trust or externally anchored approval.

## Configuration-management evidence checklist

- [ ] Record archive checksum and independently obtained source identity.
- [ ] Preserve manifest, exact code hashes, Node/OS/architecture and command.
- [ ] Preserve original report, summary, receipt chain and queue snapshot.
- [ ] Separate Built/Measured/Synthetic/Proposed/Blocked outcomes.
- [ ] Review expiry, input/parameter/target/policy binding and denial cases.
- [ ] Never count skipped/blocked native/Isabelle cases as successful acceptance.
- [ ] Verify enrollment/approval/receiver trust against independent approved keys.
- [ ] Establish actual native binary↔source↔toolchain linkage before native use.
- [ ] Retain real selected-session kernel results, not source-only/simulated logs.
- [ ] Obtain explicit approval for each corrective change or bootstrap action.
- [ ] Qualify physical isolation, installation, resource bounds and target timing.
- [ ] Obtain and verify a real Hub acknowledgement before declaring end-to-end completion.

## Acceptance-case interpretation

| Required case | Available evidence | Full-path status |
|---|---|---|
| Valid authorized work | Real codec under synthetic orchestration; actual native-ticket validator unit case | BLOCKED native dispatch |
| Direct unauthorized execution | Fixture-private entry rejects; native executor not invoked | BLOCKED critical native test |
| Changed input/parameters/policy/limits/target/actor | Negative fixture and maintained-validator component cases | BLOCKED installed adapter |
| Expired/replayed/revoked authority | Fixture expiry/replay/revoke; maintained native expiry validator | BLOCKED durable native authority |
| Concurrent duplicates | Two asynchronous attempts, one process-local fixture permit | BLOCKED cross-process native admission |
| Timeout/crash/uncertain launch | No supported executable provider is started | BLOCKED |
| Missing/bad receipts and wrong links | Actual Ed25519 verification, independent real decode, linked fixture receipts | Component checks only |
| Required Isabelle failure visibility | Selected requirement stays BLOCKED, no evaluated session | BLOCKED |
| Receiver unavailable/bounded queue | One bounded fixture entry; retry bookkeeping never reruns execution | ACKNOWLEDGEMENT_PENDING |

Repository-only regression command:
`node --test scripts/qualification/test-transfer-exercise.mjs`.
The transfer packet itself needs neither Git nor this builder/test controller.

## Recovery without changing existing state

Do not delete old results, clear replay records, refund uncertain authorizations,
restart services, re-enroll devices or run an installer to “fix” this report.
Failed/blocked runs remain evidence. Each new exercise creates a different result
directory and new fixture-only authority; that is NOT durable replay recovery.
Reuse the original evidence for delivery review; do not repeat execution to get
a fresh acknowledgement. Live timeout/crash reconciliation and receiver delivery
require missing approved adapters. Stop there rather than bypassing the boundary.
