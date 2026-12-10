# Jacob offline runtime qualification — source review only

## Disposition

**BLOCKED — NOT_VERIFIED. No unsigned Mac candidate was produced or qualified.**

Reviewed checkout: `eed24e8a7497c99361f3865a58cceb0beb04dd5b`.
The source checker reported candidate `jacob-suite-2026.11.30-candidate.2`.
Neither value constitutes approval of a native build or its delivered bytes.

The available execution environment reports Linux/x86_64. No separately
approved Apple Silicon host connection, exact native candidate location,
external candidate inventory pin, or target execution approval was supplied
with this assignment. Do not substitute this checkout or its Linux dependencies
for the approved Mac inputs.

## Reviewed implementation and limits

| Maintained implementation | Source observation | Not established |
| --- | --- | --- |
| `scripts/offline/core-release/jacob_runtime.py` | Checks unified metadata, literal compatibility aliases, frontend output hashes, module resources, helper presence and a declared dependency floor. | Optional/peer imports, dynamic loading, native ABI, execution or complete runtime closure. |
| `scripts/offline/core-release/mac_app_inputs.py` | Checks retained Darwin/ARM64 receipt identity, artifact/source inventory digests and bytes, shell identity and unified build correspondence. | Independent build attestation or successful native execution. |
| `scripts/offline/core-release/build_mac_hub_app.py` | Requires explicit signing/network approval and uses Developer ID signing plus timestamping. Copies and inventories the embedded runtime. | An unsigned application assembly path. Do not invoke this signer for the present unsigned-only task or weaken its signing gates. |
| `scripts/offline/build-isolated-mac-hub.cjs` | Compiles selected frontend, API, SDK/CLI and governance monitor; retains source and build-output inventories. Explicitly records application start as not run and runtime dependency closure as not verified. | A complete dependency inventory, native acceptance, network isolation or source-independent execution. |
| `scripts/offline/core-release/stage_mac_hub_app.py` | Stages inventoried retained build/source bytes into fresh unsigned review inputs. | A runnable unsigned `.app`, automatically included runtime dependencies, or offline qualification. |
| `scripts/offline/core-release/packaging_inputs.py` | Can inventory full supplied trees, including file hashes/modes and confined relative link targets. | Proof that every required dependency was supplied or executes without the checkout/network. |

## Checks actually run in Linux

All passed:

- `pnpm check:jacob-release`: source contract valid, not release accepted.
- `pnpm test:jacob-release`: 8 Node fixture tests, 5 Python unified-runtime
  fixture tests and 9 retained-dependency handoff tests.
- `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s scripts/offline/core-release/tests -p test_mac_app.py -v`:
  16 source/fixture tests. Successful Apple operations here are synthetic.
- `node --check scripts/offline/build-isolated-mac-hub.cjs`: syntax only.

The unified-runtime suite also passed separately before the combined command;
that is not additional native evidence. No API, preview server, SDK CLI, Nucleus,
SpiderClaw or governance-monitor application was started by this review.

## Required evidence before this task can finish

Continue through the existing operations manual **QS-08a** and **WI-SIGN-04**,
using **WI-SIGN-05** for unsigned input staging. This report is a gap record,
not a replacement operator procedure or authorization to run the signing step.

1. Supply the separately approved non-root Apple Silicon build host and
   operation scope, independently approved exact source revision, native
   retained build/candidate paths and externally approved input/tool inventory
   pins. Preserve the working installation and historical receipts.
2. Retain a fresh unsigned candidate separately from the working Mac runtime.
   Resolve unsigned app assembly under the existing manual's reviewed release
   path; neither unsigned input staging nor a signed app is a substitute.
3. Retain complete inventories of the actual delivered runtime and dependencies,
   including confined symlink targets, versions and native files. Review
   optional/peer dependencies and computed imports against the delivered graph;
   declared dependency presence alone cannot close this gate.
4. On that approved host, retain native architecture/ABI observations and
   bounded execution results for API, preview server, SDK CLI, Nucleus,
   required SpiderClaw and governance monitor. Bind observations to the exact
   candidate inventory and tool bytes.
5. Witness execution with the source checkout unavailable and external network
   access denied under separately approved test controls. Retain the isolation
   method and observed denials; environment flags or disconnected assertions
   alone are not network-enforcement evidence. Preserve loopback communication
   required by the local application.
6. Preserve per-component failures and remaining gaps explicitly. Package
   retention, dependency inspection, native startup and behavioral acceptance
   are separate gates; no successful source fixture closes them.

## Preserved boundaries

No signing, notarization, installation, credential transfer, supervisor
ownership change, historical authorization-pin regeneration, deployment,
global tool provisioning or working-Mac modification occurred.

## Access follow-up

The operator selected Tailscale and confirmed the listed MacBook Pro as the
approved test host. The Tailscale API returned one macOS device, but that is
device-discovery evidence only: architecture and execution access were not
established. The workspace's local Tailscale client reported no running daemon;
a bounded TCP connection attempt to the device's SSH port timed out. The
operator then confirmed that no existing remote command connection is available.

The existing operations manual's QS-08a now includes a local, read-only host
preflight and directs subsequent exact-candidate staging/review through
WI-SIGN-05/06.

The operator subsequently returned the preflight's completion markers and
`host: Darwin arm64`, with existing Python, Node and pnpm locations. The
preflight's non-root/native-shell checks did not report a refusal. This is
operator-returned host metadata, not independently attested hardware or native
runtime qualification. The located tools were not executed; their versions,
architecture, provenance and suitability remain unverified. In particular,
the discovered Node location is not permission to replace the already qualified
scoped toolchain.

No selected native candidate folder, approved native source revision or runtime
inventories have yet been received. The task remains blocked on exact candidate
identification before a candidate-specific staging/review handoff can be prepared.

## Supplied historical LSOA dossier

The operator supplied a production-approval dossier for already signed
`GuardianPosse-LSOA-0.1.0-mac-arm64.zip` and `.dmg` artifacts, described as
the LSOA 0.2 facelift. Its reported signing, notarization, synthetic acceptance
and rollback results concern those exact historical artifacts. They were not
independently reproduced in this review and must not be relabeled as acceptance
of the new unified full-Hub Jacob candidate.

The dossier explicitly leaves Hub connectivity unverified and reports a
loopback connection failure. It supplies neither the new unified retained-build
folder nor its matching completion/source/dependency inventories. Its historical
build and registry revisions are not approval pins for a new unified build.
Preserve those signed artifacts, evidence, state and authorization boundaries;
do not extract, alter, re-sign or replace them to satisfy this task.

The operator subsequently confirmed that the new unified Jacob full-Hub
candidate has **not been built**. Candidate existence is therefore a missing
prerequisite, not merely an unknown folder. Native source selection, explicit
isolated compilation, unsigned runnable assembly, complete dependency inventories
and source/network-independent execution all remain outstanding. Do not attempt
retained-build staging against the historical LSOA distribution.

## Source-only handoff preparation

At the operator's request, prepared
`deliverables/jacob-source-only-handoff.html` as a source-identification
supplement to QS-08a, not a competing installation procedure. The existing
GitHub connection was attached, but the connection lookup returned no usable
connection in this session. No GitHub repository request was therefore made,
and no live source revision or source parity was established.

The handoff contains only a read-only canonical branch-reference query for the
Mac's existing Git authentication and the pending qualification gates. It
deliberately issues no clone/build command or source archive with an unverified
pin. Source-only delivery remains pending an operator-returned reference and
review of the exact retrievable unified source.
