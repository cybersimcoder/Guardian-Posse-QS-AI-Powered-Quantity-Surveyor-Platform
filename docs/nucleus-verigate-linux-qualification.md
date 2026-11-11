# Offline Hub round-trip qualification: Linux preflight

## Disposition

**BLOCKED — not an end-to-end qualification or installation acceptance.**

Subsequent implementation is described in
[`nucleus-verigate-native-admission.md`](nucleus-verigate-native-admission.md).
It adds a separately pinned admitted executable and printed-checklist authority
profile; it does not relabel the diagnostic probe or PR 45's old host profile.
The failed probe below remains valid for that diagnostic binary. Real signed
operational authority and installed-agent acceptance remain separate gates.

The operator selected a Linux sandbox first, with Linux, Windows and macOS
compatibility required. Linux results cannot qualify Windows, macOS or an
installed Pi. No Mac/Pi checkout, service, identity, key, enrollment or receipt
store was changed. No deployment or source promotion was performed.

This report records a source/archive inspection and a bounded native negative
probe, not the completed Nucleus–VeriGate acceptance run.

## Source identification

The initial inspected workspace source was
`9e8399a1ec48827b290c8d8c69f31ed6c7a32856`.
Its maintained source tree does not contain
`docs/nucleus-verigate-host-roundtrip.md` or the PR 45 host-exchange
implementation. A separate ignored review checkout was subsequently located;
see the follow-up inspection below.

A live read of
`cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`
reported:

| Source | Observed identity | State |
|---|---|---|
| `master` | `d30b650779ea9d18ce08fee46c7bd745cbe80889` | Baseline observed; not changed |
| PR 44 head | `5b5aa10a2b25cbb22921bde86628601cdf0720ac` | Draft, open, unmerged |
| PR 45 head | `5d545468bebe6b45dfe981dff036788f245752cb` | Draft, open, unmerged |
| PR 45 recorded base | `6c1b614d758435f6c861368b032f17b8c80f3910` | Older than the observed PR 44 head |

These are inspection-time observations, not a permanent assertion about GitHub.
Re-resolve both heads and their relationship before promotion. No merge,
rebase, default-branch update or activation is authorized by this report.

The round-trip guide was read at the pinned PR 45 head through GitHub. It
explicitly scopes the existing exercise to synthetic approvals, distinct
disposable keys and same-process host-component exchange. It leaves native RTOS
admission and direct native executor denial unqualified. Do not substitute that
exercise for the requested operational round trip.

### Follow-up: workspace target and staged candidate

The operator clarified that the Linux sandbox is this Replit workspace and
named `$HOME/GuardianPosseHub-fresh` as the latest source. Here `$HOME` resolves
to `/home/runner`; that named directory is absent. A search beneath
`/home/runner`, excluding dependency/cache/Git internals, found references to
the name but no matching source directory. Existing project guidance uses that
destination for the separate Mac checkout. This does not prove anything about
the current contents of the operator's Mac.

A separate staged candidate does exist at
`.local/reviews/nucleus-verigate`. Its Git HEAD was verified as
`5d545468bebe6b45dfe981dff036788f245752cb`, with no tracked modifications
reported. The guide, broker and native service were also compared to that HEAD
with no differences. No source was copied over the workspace or installed.

Direct inspection of that candidate's
`artifacts/api-server/src/services/pcmRoundTripSandbox.ts` confirms that its
committed local spend invokes `encodeNC2()` in the TypeScript component path,
not a native RTOS executor. Its receipt explicitly sets
`nativeRtosDispatch: false`, `kernelChecked: false` and
`productionReady: false`; its blocker list includes
`NATIVE_RTOS_ADMISSION_NOT_CONNECTED`. The native service in that same candidate
still delegates authorization to the bridge.

Thus the exact PR 45 source is available for read-only review, but is not an
implemented real RTOS mission path. Running its synthetic exchange again would
not close the missing admission, real approval or independent custody gates.
The named fresh checkout cannot be silently replaced with this older candidate.

### Authorized staged-candidate checks

The operator subsequently selected **the staged PR 45 candidate** for the Linux
sandbox. That resolves the baseline-selection question for this qualification;
it does not approve merging draft PRs or cutting over a physical installation.
No further fresh-source handoff is required to continue source-level inspection
of this selected candidate.

The following checks were then run against that exact checkout using the
already installed Node `v22.23.4`, with the tests/exercise launched under a clean
environment without inherited application secrets:

| Check | Measured result | Evidence boundary |
|---|---|---|
| Maintained Nucleus SDK TypeScript build | PASS | Build, not platform acceptance |
| Candidate source inventory verifier | PASS: 8,279 files, 108,631,676 bytes | Unsigned inventory, not release authentication |
| Exchange/broker/safe-command suite | PASS: 39 tests across three files | Synthetic approval and disposable identity; no native dispatch |
| Native bridge/handoff suites | PASS: 24 tests | Real Linux native worker/process groups with injected Mac platform/signature checks and fixture keys |
| Opt-in host exchange command | `HOST_COMPONENT_ROUNDTRIP_COMPLETE` | Same-process synthetic approval and disposable keys |
| Real production bridge CLI on Linux, no test seams | Exit 1; no activation | Existing adapter remains Mac-only |
| Freshly built candidate native executor without authority | FAIL: exited 0 and completed codec | Direct native denial still missing |
| Read-only offline component verification after exercise exit | PASS | Public keys from this same disposable exercise, not independent production pins |

Inventory SHA-256:
`2e69dd38f0f388309bba7a3bc1da1df3aa4d5cd321220141e4a2f2cf19f9641e`.
The native suite rebuilt a tracked **review-checkout build artifact**, not an
installed service. The tested binary was retained separately under ignored
generated output, and the review build artifact was restored to its original
committed bytes. Tracked review-checkout status was clean afterward.

The host command measured 2,976 input bytes, 111 encoded-artifact bytes,
2,247 signed-delivery bytes and 670 signed-acknowledgement bytes. It first
recorded `LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING` for its injected outage, then
completed after signed acknowledgement verification and receiver-retained
readback. Its own report explicitly retains:

```json
{
  "humanApprovalWitnessed": false,
  "independentProductionTrust": false,
  "liveNetworkTransport": false,
  "nativeRtosDispatch": false,
  "isabelleEvaluated": false,
  "generatedCodebookCrta": false,
  "productionReady": false
}
```

The exchange tests also passed exact replay after receiver commit/lost reply,
store reopen, concurrent retry, corrupted acknowledgement, unavailable historical
reader, and invalid/replayed evidence cases. Broker tests passed expiry,
revocation, committed-spend recovery and non-retryable uncertain outcome cases.
These do not establish an operational LSOA/SpiderClaw/RTOS chain.

The separate offline inspection opened all three retained SQLite stores
**read-only**, found one source delivery, one matching receiver record and one
verified broker job, and reverified both Ed25519 signatures, exact signed-envelope
acknowledgement binding, job/receipt/approval correspondence, and actual NC2
re-decode. A changed acknowledgement job ID failed signature verification.
All retained database file hashes were unchanged after inspection. This verifies
component evidence integrity relative to its disposable public keys, not real
canonical authority, independent production custody or native admission.

Private generated output remains at
`generated-artifacts/nucleus-verigate-host-exercise.EWrBUPui/`.
Its `exchange/report.json` SHA-256 is
`cf41230be53087f5e649e62ab4fae22808f70b840c20eb1dddc4c0d7dee8ad70`.
The tested native binary SHA-256 is
`6015fc7d47e308367d5ef84a4a1e1a23e11f1eb8ee459446066e452735a708ec`.
Output directories were mode 0700 and the report/public trust files mode 0600.
Do not publish the private stores, which contain reconstructible synthetic input.
Only the bounded evidence summary in this report is intended for source control.

## Operator-named ZIP

Inspected file:

`docs/offline-edition/generated/GP_MAC_HUB_CODEBOOK_SOURCE_ccdd1c0846a6756e.zip`

- Size: 25,909 bytes.
- Archive SHA-256:
  `eb87957c5a3ee25974116dd66e1d2d3f630f7165c7b9fe020b172a21912f94b5`.
- Nine entries: eight manifest-covered files and the manifest.
- All eight declared file sizes and SHA-256 values matched.
- ZIP CRC integrity passed.
- Manifest status: `UNSIGNED_OPERATOR_REVIEW_SOURCE_NOT_A_RELEASE`.
- Manifest scope: isolated tools; no installer, service restart, database write
  or activation.

The archive contains codebook preparation/publication tools, selected built
Nucleus SDK modules and their README. **It is not a full ecosystem source
export.** It lacks the API/Hub application source, PCM broker, native admission
implementation and separate VeriGate receiver required for this qualification.
Successful inventory checks are neither release authentication nor source
promotion approval.

## Real native entry-point inspection and negative probe

Inspected maintained sources:

| File | SHA-256 |
|---|---|
| `native/gp-rtos-harness/service/gp_rtos_service.c` | `e2911ae7a710c7de389b0d870d3558dac40a66632ec8a6471f5c8c3cff337fe1` |
| `scripts/offline/gp-rtos-mac-hub-bridge.mjs` | `704c8aac869eee611a522d41000e92dc158d84be55c27241ba5485fb21a0ca41` |

The native service explicitly delegates authorization to the separate Hub
bridge. Its `--roundtrip` path reads bounded stdin, creates a FreeRTOS worker
and performs NC2 encode/decode without receiving an authority ticket.
The existing bridge's host loader requires native macOS ARM64 and verifies
Mac-specific binary identity; it is not a Linux/Windows operational adapter.
Neither was weakened or changed to make a test pass.

A fresh Linux x86_64 service binary was compiled from the maintained sources
using the existing Makefile, with `BUILD` overridden to a new directory beneath
ignored `generated-artifacts/`. No pre-existing binary was executed or replaced.
The compiler was the existing GCC 14.2.1 toolchain. No packages were installed.

The probe invoked only `--roundtrip`, sent 64 synthetic, non-sensitive bytes,
provided no authority and used a five-second process timeout. It opened no
listener and used no installed credentials or operational state.

Observed result:

```json
{
  "host": {"os": "Linux", "arch": "x86_64"},
  "binarySha256": "47ada0b923a9036f4656f083e9db0acac1417f8192a51fc24dcde1aa2c2ba9d0",
  "authorityProvided": false,
  "returnCode": 0,
  "directEntryExecuted": true,
  "directExecutorDenialGate": "FAIL",
  "nativeResult": {
    "schema": "gp.rtos.nc2.result.v1",
    "inputSha256": "2cbeae6b5b3e42824e510e66ff1aef18be22eaca210df6872f0e2db0b34cf8f7",
    "encodedSha256": "2542acc7af6b110ca43505516fedf99b89bf528c9c2b1765ea069f01c1c9c1bc",
    "decodedSha256": "2cbeae6b5b3e42824e510e66ff1aef18be22eaca210df6872f0e2db0b34cf8f7",
    "inputBytes": 64,
    "encodedBytes": 80,
    "roundtripValid": true,
    "readiness": "NOT_READY",
    "targetRtosReady": false
  },
  "productionReady": false
}
```

**The denial gate failed:** the diagnostic native entry point executed without
authority. This does not assert a breach of a deployed protected service; it
shows that this candidate's directly callable diagnostic executor does not meet
the requested denial requirement. A wrapper-only denial test cannot close it.
The lossless codec result is a narrow measured success, not PCM admission.
The 64-byte input expanded to an 80-byte encoded artifact; no bandwidth or
timing qualification is claimed.

## Acceptance gate map

| Required gate | Current evidence / disposition |
|---|---|
| Exact, separately promoted complete source | Staged PR 45 explicitly selected and inventory checked; canonical promotion still BLOCKED while draft PRs require reconciliation |
| Installed-source and operational adapter identity | Candidate source and native diagnostic worker identified; operational mission adapter is not implemented in that composition |
| LSOA observation | NOT RUN: no real operational observation chain supplied |
| SpiderClaw bounded request | NOT RUN: no real request bound to that observation |
| Real PCM authority and retained admission | NOT RUN: administrator designation is not an exact job-bound PCM approval |
| Actual RTOS admission/dispatch | BLOCKED: direct diagnostic worker has no native authority gate |
| Nucleus encode/decode | MEASURED only in isolated Linux diagnostic probe; not in the governed mission |
| Receiver-retained VeriGate verdict | Host-component retention measured with disposable trust; separately operated receiver/trust/canonical-reader qualification NOT RUN |
| Source-verified acknowledgement | Host-component signature/readback verified; operational source/receiver exchange NOT RUN |
| Direct native executor denial | FAIL in isolated Linux probe |
| Expiry/revocation at native boundary | Synthetic broker and bridge fixtures PASS; unmodified operational native boundary NOT RUN |
| Interruption and terminal/recovery evidence | Linux fixture process/journal tests PASS; operational mission topology NOT RUN |
| Lost acknowledgement without duplicate effects | Host-component exact replay/store reopen tests PASS; operational mission topology NOT RUN |
| Offline verification of retained operational evidence | Read-only component signature/binding/re-decode check PASS; real operational authority/RTOS evidence absent |
| Windows/macOS compatibility acceptance | BLOCKED pending matching platform adapter and target evidence |
| Isabelle | NOT RUN; optional independent gate, not implied |
| Generated-codebook CRTA | NOT RUN; codebook tools are not generated-artifact acceptance |
| Hardware timing / installation READY | BLOCKED; `productionReady` remains false |

## Required continuation

1. Continue from the operator-selected staged PR 45 baseline in Replit.
   Preserve the named Mac checkout and working installation; do not silently
   substitute or cut over either.
2. Before canonical promotion, reconcile the changed PR 44 head with PR 45 and
   obtain the separate source-promotion approval. The tools-only codebook ZIP
   cannot stand in for the complete reviewed source.
3. Complete the upstream real-approval/separate-receiver composition and a
   reviewed operational native admission boundary. Specify how direct invocation
   is denied, how revocation/expiry are checked, and how durable claims,
   uncertain outcomes and terminal evidence prevent repeated effects. Do not
   silently remove diagnostic functionality or install a new competing service.
4. Record exact target/action/parameter approval, existing identities and public
   trust pins without exporting credentials. Then exercise the entire real
   LSOA → SpiderClaw → PCM → RTOS → Nucleus → retained receiver verdict →
   source-verified acknowledgement path and its failure cases.
5. Verify retained evidence offline and qualify Windows/macOS separately before
   making cross-platform acceptance claims or preparing accepted Mac media.

Do not close the qualification, label the installation READY, or rerun an
uncertain execution merely because a diagnostic codec process exits zero.
