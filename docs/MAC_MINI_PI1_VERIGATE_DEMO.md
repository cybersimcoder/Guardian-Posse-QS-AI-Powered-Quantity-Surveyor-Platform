# Mac mini full-Hub / Pi1-Sovereign demonstration

## Selected topology

The Mac mini already has a GP Edge installation. For this demonstration it is the
full Hub computer, with Nucleus, integrated SpiderClaw, PCM and VeriGate, paired
with the existing Sovereign Pi 1. Preserve the working MacBook Pro.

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
