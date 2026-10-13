# Mac mini full-Hub / Pi1-Sovereign demonstration

## Preparation-only delivery scope

The operator explicitly selected **preparation changes only** for this delivery.
It retains unsigned read-only observations, the historical live private-source
readback, and safety instructions. It does not complete the physical migration
or admit a source/release candidate. The Mac mini remains **NOT_READY**.

Full source transfer, native installation, schema/state migration, model changes,
service cutover, restart/reboot and recovery acceptance are deferred. The existing
Edge service and nginx gateway, independent keys and receipt custody, and working
MacBook Pro remain protected. No GitHub merge or hosted publishing was performed.
Finishing this preparation delivery does not authorize any of those actions.

The operator separately approved repairs to the configured project checks:
disposable test-database isolation, authentication test fixtures, refreshed shared
type declarations, and regenerated source SBOM/build checksum inventories.
These are workspace validation repairs, not native target acceptance, release
signing or permission to publish. The regenerated SBOM describes source
dependencies, not a built appliance image.

## Selected topology

The Mac mini already has a GP Edge installation. For this demonstration it is
selected to become the full Hub computer, with Nucleus, integrated SpiderClaw,
PCM and VeriGate, paired with the existing Sovereign Pi 1. Preserve the working
MacBook Pro.

This mirrors capabilities, not device identities, signing keys, approval authority,
receipt histories or cloud ownership. Do not clone the MacBook's Keychain, database
credentials or enrollment identity.

## Before changing the mini

From the reviewed source tree on the actual mini, run:

```sh
node scripts/offline/inspect-mac-mini-demo-hub.mjs
```

This reads hardware, selected listeners and matching user LaunchAgent labels. It
does not install, restart, stop services, pull models, read secrets or change the
network. It emits preparation observations, always `NOT_READY`, not an attestation.
It does not inventory system LaunchDaemons, all possible ports or all components.
Missing observations remain unknown. Confirm the actual chip and memory; the
reported chip/core combination was not independently inspected.

The retained preparation record is
`docs/offline-edition/mac-mini-demo-preparation-observation.json`. The
operator-supplied 2026-10-13 observation reports Apple M4 Pro, 24 GiB and the
`com.guardianposse.edge-heartbeat` user LaunchAgent label. Its listener probe
was inconclusive, and the earlier terminal output reported Node 20.20.2.
These are unsigned preparation observations, not verified physical identity,
service health, free-port evidence or native acceptance. Do not upgrade the
toolchain or stop Edge merely to satisfy an installer prerequisite.

The subsequent 2026-10-13 expanded listener observation succeeded and reported
nginx on port 8080, plus Edge-heartbeat and Homebrew-nginx user plist filenames.
Preserve nginx/8080; neither a missing reported listener on another port nor
an empty system filename list establishes availability or complete service
absence. Service paths, gateway upstream, recovery and a distinct Hub port
still require review.

The operator's next read-only launchd check reported both user jobs loaded.
Neither plist returned a `Program` field; Edge also had no `WorkingDirectory`
field, while nginx declared `/opt/homebrew`. The operator subsequently
reported `/opt/homebrew/bin/node` as Edge's first `ProgramArguments` entry.
The next path-only observation reported
`$HOME/.guardian-posse-edge/heartbeat.js` as its second launch argument.
Protect the existing `$HOME/.guardian-posse-edge` directory and LaunchAgent;
do not reuse either for the Hub. Declared launch arguments do not verify
loaded script bytes, keys, receipt custody or recovery.
Launchd's PID and last exit status are historical observations, not health,
restart or recovery acceptance.

The live private production-source repository readback recorded there found
metadata-only `main` and an open initial source-review pull request. Successful
source CI is not reviewed source admission or signed native release evidence.
The review candidate lacks this discovery script and its installer differs
from the current workspace. Do not instruct a default-branch clone-and-install,
mix individual installer files into the older checkout, or transfer a full
candidate before its exact source admission has been reviewed.

Retain and independently verify recoverable Edge state and existing signed
receipt history. Inspect the existing Edge service and any nginx gateway before
selecting a full-Hub root, listener or LaunchAgent. No automatic cutover command
is supplied: existing services must not be displaced without reviewed recovery.

## Model

For an observed 24 GB Apple Silicon machine, propose `llama3.1:8b` as the
memory-conscious Llama 3.1 default, with bounded context and one concurrent request.
The operator's current model was identified only as “3.1”; the larger exact tag
and quantization remain unknown. Inspect Ollama's installed models locally.

Do not automatically download, delete or replace a model. Running a larger model
sparingly does not reduce the memory needed while it is loaded. Preserve it as
an optional selection only after native memory/latency qualification. The maintained
full-Hub installer supports an explicit `--model` tag, but invoking it on this
occupied target is a separate reviewed host-changing operation.

## Demo acceptance sequence

1. Verify the exact admitted source and signed native release using the maintained
   full-Hub production installation procedure; preserve the Edge rollback.
2. Bring up the independently identified Hub using the existing native supervision
   paths. Verify source/UI freshness, configured ports and local Ollama operation.
3. Capture actual Nucleus roundtrip/compression evidence, current authorized
   Codebook mode, integrated SpiderClaw outcome and PCM governance disposition.
4. Obtain terminal VeriGate execution receipts bound to that Hub identity. Exercise
   completed and denied cases; require fresh continuity, not only an open page.
5. Verify Pi1's existing enrollment key, owner binding and signed receipt freshness.
   Demonstrate Pi-to-Hub receipt readback without copying the MacBook's identity.
6. Check retained evidence in KojieHub, Pi Fleet and the defense case. Synthetic
   replay remains separate and never contributes production evidence.

The maintained `collect-mac-hub-qualification.mjs` accepts the independently
approved full source pin, actual installation receipt, online/offline phase,
configured local health URL and optional exact local model. Follow its CLI and
`scripts/offline/mac-nucleus-production-installation.md`; do not invent source
pins, receipt files or successful qualification.

## What the new live view proves

The administrator-only operational view reads at most the newest 25 retained
VeriGate receipts. “Recent” requires valid checksum data and both issue and retention
times within five minutes. Its snapshot expires after 60 seconds.

Those legacy rows do not bind a verified physical issuer or owner. Checksums are
not signatures. Stored receipt-bound acknowledgements are historical local
records, not independently verified current receiver custody. Relay transport is
separate. The view therefore never reports production readiness.

No physical mini cutover, model installation, Pi re-enrollment, signed release
publication or target acceptance was performed by these software changes.
