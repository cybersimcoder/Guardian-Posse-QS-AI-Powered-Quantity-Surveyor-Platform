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

### Prepared idle service candidate (not an installation)

The workspace now contains a separate long-running FreeRTOS POSIX host worker,
a source-pinned macOS candidate builder, and a **verification/staging-only**
installer. The worker runs an NC2 self-test and prints `NOT_READY`; it has
no listener, remote shell, action dispatcher, credential fallback, CRTA
signing authority, or governed Hub adapter. It is not the five-roundtrip
demo and must not be substituted for production GP_RTOS.

Neither the working Hub checkout nor the fresh checkout reported by the
operator contains the new scripts. **Do not run these commands against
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
copy or bootstrap that proposal while native governance remains missing.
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
`--activate` intentionally fails until the governed Hub adapter, owner
binding, safe supervisor lifecycle and actual Mac acceptance are implemented.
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
