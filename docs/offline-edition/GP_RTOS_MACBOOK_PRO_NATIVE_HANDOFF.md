# GP_RTOS — MacBook Pro native-target handoff

Target selected by the operator: MacBook Pro M5 Max, 48 GB Apple Silicon.
Preserve the existing macOS Hub installation, ports, Nucleus, SpiderClaw,
identities, evidence stores, and launchd services.

## Actual scope

The existing delivered signed installer is **Linux x86_64/aarch64 only** and
deliberately refuses macOS. Do not run it on the Mac, alter its platform guard,
or present the Linux proof release as a macOS production release. The vendored
FreeRTOS GCC/POSIX port contains Apple-specific code but has not been built on
this physical Mac. It is a hosted simulator, not a replacement operating system
or a timing-qualified hardware RTOS.

The `GPRTOS_Properties` Isabelle/HOL session is present in the source but its
theories are not in the kernel-build honesty gate. The existing package does
not run Isabelle. The owner's report of a verified harness should be retained
as operator-reported until exact-session build logs and their source revision
are bound to this release. Do not promote source inclusion or five passing
roundtrips to a machine-checked or on-target production claim.

## Non-mutating Mac preflight

From an independently approved copy of **this source revision on the Mac**,
run with the already installed Node.js 20+:

```sh
node scripts/offline/check-gp-rtos-mac-native.mjs --inspect --hub-port 8080
```

The default is inspection only. If the local Hub listens on another port, use
that port. This probes only `http://127.0.0.1:<port>/api/hub/health`; it rejects
redirects, non-JSON, large responses and anything not a fresh native Darwin
ARM64 API-host observation. A fresh legacy service response is reported
separately but cannot establish the identity of the upstream API. It does not
use bearer credentials, send data to the cloud, read serial numbers, or change
Hub services. The included read-only collector
`node scripts/offline/collect-mac-hub-live-preflight.mjs --port 8080` reports
its exact response class and journal-denial status.

To test the source's hosted FreeRTOS port on the Mac in an isolated temporary
directory, after confirming the source revision through a trusted channel:

```sh
node scripts/offline/check-gp-rtos-mac-native.mjs --smoke --hub-port 8080
```

Smoke requires a usable macOS SDK and Xcode command-line tools (`xcrun clang`,
`make`). It selects the macOS SDK explicitly; a compiler found without readable
system headers fails at `find_sdk` instead of treating it as a GP_RTOS source
error. When the SDK is available it runs five NC2/CRTA roundtrips. The
temporary build and binary are deleted even on failure.
If it fails, the JSON reports the failed stage, exit code and up to three
bounded error fragments with leading compiler file locations removed. Review
any error fragments for embedded local paths before sharing. A Hub response
classification does not prevent the independent local smoke run.
This is an **evaluation build from local source**, not a signed/notarized macOS
release or an installation. A matching health response means only that a
native API-host answered, not that GP_RTOS is enrolled or connected to
governed Hub actions. Both commands always report `productionReadiness:
NOT_READY` and `installation: not_performed`. The report omits IP addresses,
hostname, serial numbers and authentication material.

## Remaining physical acceptance for a production installation

### Prepared service candidate and local bridge (not an installation)

The workspace now contains a separate long-running FreeRTOS POSIX host worker,
a source-pinned macOS candidate builder, and a **verification/staging-only**
installer. The worker runs an NC2 self-test and prints `NOT_READY`; it has
no listener, remote shell, arbitrary action dispatcher, credential fallback or
CRTA signing authority. A separate prepared Node bridge now drives bounded,
owner-approved `--roundtrip` jobs over local stdin and retains signed hash-only
acceptance/result receipts. See
[the bridge protocol](GP_RTOS_MAC_HUB_BRIDGE_PROTOCOL.md) for exact authority,
key, lifecycle and Hub producer/consumer contracts. The live approval issuer,
owner/key binding and Hub UI/ledger projection are not yet qualified. This
is not the five-roundtrip
demo and must not be substituted for production GP_RTOS.

The previously inspected working/fresh Mac checkouts did not contain the new
scripts; current target contents have not been re-inspected. **Do not run these commands against
either checkout until reviewed source bytes reach a new, independently
verified source pin on the Mac.** The existing Hub and its nginx listener on
port 8080 must remain untouched.

On the physical ARM64 Mac, after the exact clean source revision is obtained
and independently approved, the candidate builder accepts a full 40-character
pin and a *new* direct child of the already existing private
`$HOME/Library/Application Support/GuardianPosse/GP_RTOS/builds` directory:

```sh
bash scripts/offline/build-gp-rtos-mac-candidate.sh \
  --expected-commit '<independently approved full source commit>' \
  --output '<new absolute child of the dedicated builds directory>'
```

The builder uses a source-only Git archive, a temporary copy, `xcrun`'s macOS
SDK, and a scrubbed compiler environment. It does not use `sudo`, install
packages, copy application secrets, modify the Hub, sign releases or register
launchd jobs. It compiles and runs the candidate self-test on the Mac.

The *existing approved native signing process* must sign the Mac executable,
update `candidate-manifest.txt` with the signed executable's SHA-256, and
package **exactly** `gp_rtos_service` and `candidate-manifest.txt` at the
archive root. It must then sign that exact archive with the established
dedicated GP_RTOS publisher key. We do not generate keys or assume the
operator-reported signing process signs this particular executable. Obtain
the approved Apple Developer ID Team ID and publisher public-key ID from
an independent trust source, never from the archive being verified. A
same-channel hash or bundled public key is insufficient.

With that signed archive **already on the Mac**, the verifier can be run
without activation:

```sh
bash scripts/offline/install-gp-rtos-mac-service.sh --dry-run \
  --archive '<absolute path to signed Mac archive>' \
  --signature '<absolute path to detached archive signature>' \
  --trust-key '<absolute path to independently pinned GP_RTOS public key>' \
  --expected-key-id '<independently approved 64-character key ID>' \
  --expected-team-id '<independently approved 10-character Apple Team ID>'
```

`--stage --root '<new absolute private directory>'` performs the same
verification, runs the signed candidate's bounded self-test and copies it
with a review-only LaunchAgent proposal, without a launchd registration. Do not
copy or bootstrap that proposal while the native Hub binding remains unqualified.
The parent directory must already exist at
`$HOME/Library/Application Support/GuardianPosse/GP_RTOS/candidates`, and the
selected root must be a new direct child there. Do not use either existing
Hub checkout as a stage location. The installer requires an Ed25519 publisher
signature, an
exact two-file archive and binary hash, an ARM64-only executable, a Developer
ID Application signature with the approved Team ID, and Gatekeeper acceptance.
It fails closed if the selected OpenSSL executable lacks Ed25519 support;
an alternate approved executable may be supplied with `--openssl
<absolute path>`. Do not paste signing keys or credentials into chat.
`--activate` intentionally fails until the prepared bridge's live Hub authority,
owner binding, supervisor lifecycle and actual Mac acceptance are qualified.
There is no production-install command to run yet.

1. Record the actual macOS version, compiler and OS-supported architecture;
   confirm the source/release revision and obtain its independent publisher
   trust pin. Verify an exact signed ARM64 macOS payload, plus Apple Developer
   ID/notarization where applicable, using the established native signing
   process; do not mint another product signing authority.
2. Build and test on the Mac. Compare exact binary and receipt hashes to the
   approved release; audit the source and retained Isabelle kernel transcript
   at that exact revision. Reconcile the formal model with runtime behavior.
3. Scope a dedicated service identity, private state root and launchd label.
   Survey existing units, runtime roots and listeners first. No Hub replacement
   and no colliding listener. Explicitly approve a rollback plan before any
   service cutover.
4. Establish an owner-bound governed Hub adapter and versioned compliance
   mapping; demonstrate fresh, signed, replay-protected runtime receipts and
   approved/denied/failed/expired outcomes. A health GET is **not** this link.
   SpiderClaw remains required and supervised under the Hub installation
   policy, without granting it implicit action authority.
5. Prove supervised startup, kill/restart, full reboot, stale receipt and
   disconnected-Hub behavior on the actual Mac. Retain independent operator
   acceptance and recovery evidence. Until then, report `NOT_READY`.

No Mac install, network modification, launchd change or signing operation is
performed by this handoff.

## First single-Hub demonstration: local and hosted telemetry

The operator selected the **Mac Hub itself** as the first telemetry source and
requires both local and hosted Guardian Posse dashboards. This is not yet an
authorization for an outbound device action. Full-duplex action execution
remains a separate acceptance gate.

### Existing paths and their limits

- The local operator view can poll the configured Mac API's `/api/hub/health`,
  native codec status and locally owned evidence. A hosted API health response
  describes the hosted API process, not the physical Mac.
- `NucleusOperatorTelemetry` is already present in Hub Governance, Kojie Hub,
  Mac Hub Readiness and Mac Hub Mission Ops. Its field readout uses the
  authenticated `/api/nucleus/field/telemetry-mine` endpoint. An empty owner
  result is not proof that the Mac has no nodes.
- The Nucleus SDK signs heartbeat and compression-receipt metadata with the
  enrolled Ed25519 identity, retains exact signed events in an encrypted queue
  and uses separate heartbeat and receipt sequences. It does not forward raw
  source data or session keys through that telemetry protocol.
- The SDK retains **one primary** `nucleusApiUrl`, with a newly prepared,
  explicitly optional hosted metadata mirror. Source implementation is
  not evidence of an installed dual-receiver publisher or a live Mac connection.
  Existing field receipts do not report measured wire bytes, processing time
  or independently verified exact-byte restoration.
- The previously observed `/api/nucleus/compress-transfer` authentication
  failure remains unresolved on the Mac. It must not be called a codec port
  collision or bypassed by exposing loopback services.

### Dual-receiver source candidate (not installed or activated)

The opt-in publisher, encrypted destination-bound journal, separate issued/
accepted counters, exact signed replay, exclusive CLI writer lock and private
status readout are implemented and tested in the workspace. Hosted delivery
is bounded and asynchronous; network failures do not block successful local
delivery. Queue capacity and disk failures are explicit, not successful
delivery. Default single-destination configuration is unchanged.

The native field server reports `telemetryMirror` in its private `/status` and
codec results, not public `/health`. The authenticated Mac operator readout
shows queued events, accepted counters, errors and acknowledgement age.
The hosted dashboard continues to use owned receiver records rather than
reporting the hosted API's local runtime as the Mac.

See [Mac Hub dual telemetry handoff](MAC_HUB_DUAL_TELEMETRY_HANDOFF.md) for the
preparation contract and acceptance steps. The existing node-owner assignment
path is Pi-evidence-bound: it is **not** an authorized Mac owner-assignment
procedure. Independent Mac ownership at both receivers remains a blocker.

### Required physical dual-receiver acceptance

1. Preserve the existing local API, nginx on 8080, codec loopback listeners on
   7340/7341, encoder/decoder identities and all existing sequence/queue state.
   Do not repoint the working publisher or alternate one journal between two
   receivers.
2. Require explicit receiver configuration and owner-bound enrollment at each
   API. Local platform-account ownership and hosted Clerk ownership are
   separate scopes; matching email addresses never join them automatically.
   Existing key material must not be replaced to create a new dashboard feed.
3. Qualify independent destination-bound sequence state, encrypted queue and
   acknowledgements for each receiver. Lost replies require exact replay,
   not a new signature or a reset counter. A hosted outage must remain visibly
   queued/degraded without discarding local observations; queue capacity and
   persistence failures must fail explicitly.
4. Use outbound HTTPS to the independently verified published destination.
   Do not open codec ports, SSH, a remote shell or a new management listener.
   Recheck deployment routing and signing/owner gates on the real receiver;
   source tests do not establish what is deployed.
5. Keep hosted source freshness separate from browser poll freshness. Show
   source event time, receiver time, node/credential provenance and last
   accepted sequence. A fresh hosted API response must not make an old Mac
   event appear live.
6. Use only operator-approved representative telemetry for the first NC2
   encode/decode demonstration. Measure actual input, encoded and delivered
   bytes and processing time, compare restored bytes with the original, and
   retain the exact release/codec bindings. A factor reported in a receipt is
   not measured transport savings.
7. Accept both dashboard paths on the physical Mac: normal delivery,
   receiver rejection, duplicate delivery/lost acknowledgement, hosted
   disconnection, queue saturation, process restart and full Mac reboot.
   Preserve signed source evidence and receiver readback separately. Until
   then, report telemetry acceptance as `NOT_VERIFIED`.

The GP_RTOS idle service is not a telemetry adapter and remains `NOT_READY`.
No dual-destination publisher, hosted enrollment, native release delivery or
active command authority is created by these requirements.
