# Nucleus–VeriGate host-component round trip

## Scope and initial gap map

This is a narrow integration on top of the PCM host round-trip candidate.
It does not merge or activate that candidate. The original exercise below
remains synthetic. Default-off authenticated operational adapters and an
unmounted operator router are now available; see
[operational enrollment and qualification](nucleus-verigate-operational.md).
No listener, device call, installer action or normal startup is activated.

| Boundary | Baseline | This integration |
|---|---|---|
| Exact approved job → committed spend → NC2 encode/decode | Existing PCM host broker | Reused without changing dispatch authority |
| Artifact handoff | Digest-only canonical publication | Explicit private artifact export after historical authority recheck |
| Receiver authority | Missing | Required trusted historical authority/admission/result reader; missing evidence denies acceptance |
| Independent byte check | Source-side re-decode only | Receiver rechecks expected bindings and re-decodes encoded bytes |
| Source and receiver authentication | Unkeyed local snapshots | Separate pinned Ed25519 credentials, exercised with disposable keys |
| Receiver retention and return path | Missing | Separate durable receiver store, signed acknowledgement, retained readback |
| Offline recovery | No authenticated receiver acknowledgement | Durable exact-event retry; no execution dependency in the outbox |
| Real human/canonical approval | Prior PR has separate integration coverage | NOT exercised here; CLI uses synthetic approvals |
| Native RTOS, direct native executor denial, Isabelle | Unqualified | Still BLOCKED / NOT RUN |
| Generated-codebook CRTA, hardware, production enrollment | Unqualified | Still BLOCKED / NOT RUN |

The receiver is a **new separately versioned VeriGate NC2 host profile**:
`gp.verigate.nc2-host.v1`. It is not the deployed telemetry `deepCheck`
composition and does not manufacture telemetry, codeword or CRTA attestations.
The existing telemetry/schema/history gates remain unchanged.

## What actually runs

```text
synthetic test approval
  → real PCM host broker and durable pre-execution spend
  → maintained NC2 encode
  → verified bounded artifact export
  → source Ed25519 envelope and durable outbox
  → receiver historical expected-evidence lookup
  → independent receipt binding checks and actual NC2 decode
  → durable signed receiver acknowledgement
  → source signature/binding checks and retained receiver readback
```

Independent means re-derivation rather than trusting a sender's success flag.
The exercise is same-host, same-process, with distinct stores and keys. It
does **not** establish independently operated production trust or network
transport. Its approval map is synthetic; signing it does not turn it into
human approval. No LSOA/SpiderClaw observation or native RTOS admission is
invented to fill those gaps.

## Authority and custody contract

`PcmRoundTripSandbox.verifiedTransferEvidence()` only exports a VERIFIED
result after retained integrity and historical authority checks. Unlike the
existing digest-only publication, this explicit export includes encoded,
reconstructible input. Keep it private and local. Never export customer data
to a remote receiver without a separately reviewed custody decision.

`VeriGateNucleusReceiver` requires a server-composed `EvidenceReader`.
It must independently authenticate the historical job, approval, committed
admission and exact result digest for the specified workspace/source/job.
Do not implement it by returning the caller's envelope, treating a signature
as approval, or trusting an unkeyed checksum. In a real integration it must
resolve the canonical signed approval chain and retained execution evidence.
Historical approval authentication is not a new execution grant; successful
results remain verifiable after the original dispatch approval expires.

The source credential is pinned to one workspace and source. The receiver
credential and receiver identity are separately pinned at the source. Envelope
and acknowledgement schemas are strict and bounded. Source signatures bind
the exact approved evidence. Acknowledgements bind source, workspace, job,
delivery digest, receipt digest, profile and verdict.

The receiver commits its acknowledgement before returning it. Exact retries
return that original acknowledgement, including after restart or expiry.
Conflicting reuse of a job's delivery scope is denied. Fresh first delivery
requires a non-future envelope no older than five minutes.

The source closes the host round trip only after checking both the signed
acknowledgement and matching receiver-retained readback. HTTP success, login
HTML, unrelated JSON, another job's acknowledgement and sender counters
cannot close it. Receiver readback authenticates retained evidence and
re-decodes it again. Already closed local rows must still pass readback on
subsequent verification.

## Numbered operator procedure

1. Use the reviewed candidate source in an isolated checkout. Do not overwrite
   a physical Hub checkout or start ordinary application services.
2. Confirm Node 22 with `node:sqlite`, and the repository's already-qualified
   frozen dependencies. This command installs nothing. Build the maintained
   SDK using `pnpm --filter @guardian-posse/nucleus-sdk run build`.
3. Run from `artifacts/api-server`. Select a **new absolute output directory**
   beneath an existing private parent. Existing destinations are refused:

   ```sh
   GP_NUCLEUS_VERIGATE_EXERCISE=1 node --import=tsx \
     scripts/nucleus-verigate-exercise.ts --output /absolute/NEW-directory
   ```

   The destination is an operator-selected path, not a release URL. Production
   and deployment markers refuse execution. Private disposable keys stay in
   memory and are never written to the report or disk.
4. Inspect `report.json`. Expected host status is
   `HOST_COMPONENT_ROUNDTRIP_COMPLETE`; the intentionally injected outage
   first records `LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING`.
5. Preserve the report, public trust records and private source/receiver/broker
   stores together for investigation. Do not publish those stores or export
   raw input. The script closes all three databases when finished.
6. Review actual sizes. Encoded-artifact reduction and signed-delivery cost are
   distinct. Negative savings are valid and never clamped to zero; neither
   figure is a production bandwidth benchmark.
7. Stop at the reported qualification boundary. Do not deploy, enable native
   execution, enroll devices, install Isabelle, or treat synthetic approval
   as installation acceptance.

The command returns zero for its explicitly scoped host exercise, nonzero
for failures. It never returns production-ready. No new GUI is added and no
live browser/human review was witnessed.

## Recovery and limitations

Retry delivery/readback of the **same retained envelope**, not the Nucleus
operation. Reopening the stores preserves the original payload and committed
receiver acknowledgement. If the sender lost its reply after receiver commit,
the exact retry recovers that original acknowledgement without duplicate
execution. A missing/broken receiver returns pending with a bounded reason.
Each delivery/readback call has a maximum five-second wait and receives an
AbortSignal; a transport adapter must honor cancellation. A late receiver
commit is recovered by exact retry, never by repeat execution. This is not
hostile-process preemption.

Do not blindly rerun the command against a retained directory; it refuses
overwrites. The disposable script does not retain private keys and is not a
resumable production enrollment mechanism. Reopen/retry behavior is tested
with injected retained in-memory credentials. An operational deployment needs
approved native credential custody, historical key retention/rotation,
authenticated transport, bounded timeout/retry scheduling and a real canonical
reader before it can use these adapters. The operational modules implement
those software boundaries, but no operator enrollment or independently
operated live receiver has been witnessed.

Private SQLite stores and trusted server-composition code are inside the
boundary. Filesystem permissions are not hostile-process confinement or
rollback/truncation protection. A signed historical acceptance is not a fresh
availability assertion, certification, or proof of current native enforcement.

## Configuration-management checklist

- [ ] Record the reviewed source commit and source-tree identity separately.
- [ ] Verify source inventory without confusing its checksum with a signature.
- [ ] Record loaded source/codec/toolchain digests and actual Node version.
- [ ] Run exchange, safe-command and existing PCM broker regression suites.
- [ ] Inspect private directory/database permissions.
- [ ] Confirm no private key or raw input was included in the readable report.
- [ ] Keep synthetic human authority and disposable trust explicitly labeled.
- [ ] Require independently authorized enrollment and a real canonical reader.
- [ ] Preserve native RTOS/CRTA/Isabelle/physical-device blockers.
- [ ] Do not promote a host-profile completion to offline installation READY.

## Focused regression command

```sh
cd artifacts/api-server
node node_modules/vitest/vitest.mjs run \
  --config vitest.nucleus-verigate.config.ts --configLoader runner \
  --maxWorkers=1 --no-file-parallelism
```

This includes the safe-command test beside the script; the normal API suite
includes only `src/`. The named CI step runs this configuration explicitly.
