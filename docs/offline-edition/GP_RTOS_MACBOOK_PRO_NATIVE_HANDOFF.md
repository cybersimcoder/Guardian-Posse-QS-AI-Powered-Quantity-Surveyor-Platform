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
