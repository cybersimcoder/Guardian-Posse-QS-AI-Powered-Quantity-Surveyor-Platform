# Core package preparation — no activation or signing

`prepare-packages.mjs` assembles **already built, separately reviewed** core
inputs. It does not compile a native app launcher, build Node, resolve/download
dependencies, run candidate code, install, sign, notarize, publish or accept a
release. It does not turn the standalone Legal AI/Talent wrapper into the Hub.

The native app, complete runtime dependency closure and ARM64 Pi runtime must
exist first. Missing inputs are a blocker, not permission to generate dummy
binaries, omit dependencies or reuse a historical source pin. The maintained
compile-only Hub builder alone does not create this app or the final Pi kit.
The separate [native app source builder](NATIVE_APP.md) can compile the ARM64
existing-enrolled-Hub launcher and assemble separately reviewed Mac resources.
Its unexecuted, Developer-ID-unsigned output still needs native qualification
and separate app signing; it does not create Node or the Pi runtime closure.

## Input layout

Use a new, canonical, operator-owned input directory. The complete input tree
must by default have no links, special files, extra app bundles, case/Unicode collisions,
group/other-write permissions, set-id/sticky modes or operational/key material.
Private-name exclusions are a heuristic, not a secret scanner; review every
input before distribution. Do not point this at a working Hub, retained
completed build, live Pi root or a source checkout.

```text
input/
  mac/
    GuardianPosseHub.app/
      Contents/Info.plist
      Contents/MacOS/GuardianPosseHub
      Contents/Resources/runtime/bin/node
      Contents/Resources/hub/
        artifacts/api-server/dist/index.mjs
        artifacts/<each currently discovered frontend>/dist/public/index.html
        lib/nucleus-sdk/dist/index.js
        ...the full reviewed runtime dependency closure...
  pi-fleet-agent/
    pi-fleet-agent.mjs
    install-pi-fleet-agent.sh
    runtime/bin/node
    ...the full reviewed fleet-agent/runtime dependency closure...
```

All current frontends are required using the existing source product discovery;
an older twelve-frontend receipt is not a current product list. The Mac launcher
and bundled Mac Node must be executable thin ARM64 Mach-O `MH_EXECUTE` files.
Bundled Pi Node must be executable little-endian AArch64 ELF64 `ET_EXEC` or
`ET_DYN`. These header checks reject obvious script/x64 substitutes; they do
**not** prove executable validity, shared-library resolution or behavior.

For actual Mac package creation, the staged app must already have a valid deep
strict code signature. `plutil` must report `CFBundleExecutable=GuardianPosseHub`,
`CFBundleIdentifier=com.guardianposse.hub` and a short version matching the input
review, plus `CFBundlePackageType=APPL`. The `MacOS` directory contains only
the declared launcher, avoiding ambiguity in the existing core verifier.
The app's real launch, state ownership, authentication, dependency
closure and lifecycle require separate review and native acceptance.

## Independently supplied input-review binding

An external review file binds the full sorted file set, source commit, release
version and declared OS/runtime requirements. Keep it outside the input tree.
Its exact SHA-256 and expected source commit must be independently supplied to
the command. Merely hashing a locally generated inventory is not approval,
publisher identity, a build attestation or an independent trust anchor.

The JSON schema has exactly these fields:

```json
{
  "schema": "gp.core-package-input-review.v1",
  "sourceCommit": "<reviewed full 40-hex source commit>",
  "version": "1.0.0",
  "runtimeRequirements": {
    "macOS": ["<reviewed OS and any external system-library requirements>"],
    "linuxArm64": ["<reviewed OS, libc and any external system-library requirements>"]
  },
  "files": [
    {
      "path": "<relative path, sorted lexicographically>",
      "size": 123,
      "sha256": "<exact 64-hex file hash>",
      "mode": 420
    }
  ]
}
```

The illustrative placeholders above deliberately do not pass validation.
Every file must appear exactly once, in the order returned by
`inspectPackageInputs`; no additions, omissions or changes are admitted.
Object-field order is immaterial. File modes declare the delivery mode:
decimal `420` (0644) or `493` (0755). Source files with any executable bits
deliver as 0755; other files deliver as 0644. Private input modes may remain
0600/0700: normalization applies only to the newly created output.

Review tooling can import the read-only exported `inspectPackageInputs(input)`
function to obtain the full inventory. It reads candidate bytes, but never
imports/runs candidate code or writes files. Retain the resulting metadata
locally for review; do not upload private inputs or raw keys. The supplied
runtime-requirements lists are declarations, not probes. Matching the file set
is **not proof that the declaration is a complete runtime dependency closure**.
The output reports `DECLARED_FILE_SET_VERIFIED_NOT_RUNTIME_TESTED`.

Bounds: 100,000 tree entries, depth 64, 512 MiB per input file, 2 GiB total,
32 MiB review file and 120 seconds per external packaging command. Inputs and
output parents must be owner-controlled canonical paths. Do not modify inputs
concurrently. Before/after byte checks detect observed drift but do not provide
an OS sandbox or protection against a malicious concurrent same-user process.

## Separately reviewed internal Hub package links

The distinct `gp.core-package-linked-input-review.v1` schema retains all fields
and independent review/source requirements above and adds sorted `links`. Each
link has exactly `path`, `target`, `sha256`, `packageName` and
`targetManifestSha256`. Paths are rooted at the complete package input, not at
the app's Resources directory.

Only exact canonical relative workspace-package directory links beneath
`mac/GuardianPosseHub.app/Contents/Resources/hub/**/node_modules/` are admitted.
Targets must be real owned directories inside that same Hub, outside every
node_modules tree, with the exact inventoried package manifest and matching
package name. No Pi/runtime links, source aliases, file links, linked ancestors,
store targets, cycles or escapes are supported. Inspection without this distinct
review continues to reject all links. The native resource review/candidate is
not a core package input review and cannot bypass this boundary.

Staging recreates only these independently reviewed links and verifies them in
both original and copied inputs. Review-byte drift also prevents completion.
Native metadata/signature verification remains mandatory before pkgbuild.
No signing, installer hooks, services, activation or READY transition is added.
Python alternative builders and the original flat dependency-file assembler
remain unchanged; this does not authorize replay of their historical procedures.
Source fixtures exercise this path with mocked Apple commands, not real native
media, signature validation, hardware or runtime acceptance.

### Distinct isolated-store input review

`gp.core-package-isolated-input-review.v1` is a separate source-reviewed input
lane for the AppKit layout above, not the Python `app/` plus `hub-runtime/`
interface below. It has the full core input-review fields plus `links` and
`rootLockSha256`. Every file and link uses its **complete package-input path**.
This full independently pinned review is required even when the app was built
from a separately reviewed isolated resource tree; neither review approves the
other. The delivered Hub root lock must match `rootLockSha256`. The source pin
remains an external declaration here, not an independent build attestation.

Links add exact `kind` (`WORKSPACE_PACKAGE` or `VIRTUAL_STORE_PACKAGE`) to the
existing five-field records. Only the AppKit app's Hub may contain these links.
Virtual-store targets must be canonical package directories under that Hub's
`node_modules/.pnpm/<name@version[_peer-suffix]>/node_modules/<name>`, with matching
name/version and inventoried target manifest. Store-internal links back to
workspace packages, linked ancestors, chains, cycles, aliases, file links,
external targets, and hardlinked files are refused. Pi and runtime links are
still refused. Full file privacy, ownership, mode, bound and architecture checks
remain active; no content-policy exception or automatic omission is introduced.
The API worker, Node LICENSE, root package/workspace files and installed lock
are required in addition to existing runtime entries. No graph/peer/ABI or
opaque-content correctness is inferred from names, inventories or lock presence.

The existing plan/stage/package modes select this lane only through that distinct
review schema. Staging preserves exact reviewed link text and rechecks original
and copied inventories. Package mode still verifies app metadata and the existing
deep strict app signature before pkgbuild. No signing operation, host bypass,
installer hooks, first-run setup or service activation is added. Existing
default/linked schemas, Python builders, first-install gap and release gates
are unchanged. This source integration is not permission to run it on a Mac.

## Three explicit modes

These commands describe separately authorized future operations. Repository
implementation/testing does not authorize running them on a Mac or Pi.
Replace every placeholder with the actual reviewed canonical path/pin first.
No credentials, environment bodies or private key values are arguments.

```sh
node scripts/offline/core-release/prepare-packages.mjs \
  --plan \
  --input /private/reviewed/input \
  --review /private/reviewed/input-review.json \
  --review-sha256 <independently-supplied-64-hex-review-hash> \
  --expected-source <reviewed-40-hex-source-commit>
```

`--plan` is read-only: no output path, subprocess, archive, staging or package.
It verifies required entry points, architecture headers, limits and the exact
reviewed file set. It returns a non-acceptance report, never release readiness.

```sh
node scripts/offline/core-release/prepare-packages.mjs \
  --stage \
  --input /private/reviewed/input \
  --review /private/reviewed/input-review.json \
  --review-sha256 <independently-supplied-64-hex-review-hash> \
  --expected-source <reviewed-40-hex-source-commit> \
  --output /private/reviewed/new-unoccupied-stage
```

`--stage` creates a fresh private output directory, copies the full reviewed
inputs into `payload/`, verifies copied bytes/modes, and creates the exact
`pi-fleet-agent-linux-arm64.tar.gz` from only the staged Pi subtree. It uses
`/usr/bin/tar`; the archive is not claimed reproducible across tool versions.
It never runs the included installer or agent. Mac media remains unbuilt.

```sh
node scripts/offline/core-release/prepare-packages.mjs \
  --package \
  --input /private/reviewed/input \
  --review /private/reviewed/input-review.json \
  --review-sha256 <independently-supplied-64-hex-review-hash> \
  --expected-source <reviewed-40-hex-source-commit> \
  --output /private/reviewed/new-unoccupied-package-stage
```

`--package` refuses non-ARM64 macOS or root before writing anything. It stages
the same inputs and Pi archive, checks the app metadata and existing app
signature, then invokes `/usr/bin/pkgbuild` with the staged Mac root,
identifier `com.guardianposse.hub`, the reviewed version and install location
`/Applications`. It creates **unsigned** `mac-hub-arm64.pkg`. It adds no
installer scripts, postinstall hooks or automatic service startup. It does not
call `productsign`, signing-mode `codesign`, Keychain enumeration, `notarytool`,
`stapler`, `launchctl`, `installer`, networking or a release API.

The native app can be pre-signed as a separately approved input; the transport
package still requires its own separately authorized signing/notarization
procedure. An unsigned package here is a private intermediate, **not an
unsigned production-distribution fallback**. Never publish this stage.
Native `pkgbuild`/`plutil`/`codesign` behavior is not verified by Linux mocks.

## Preservation, receipts and later signing

Output must be new and outside the input tree; existing output is refused
without deletion or overwrite. No input file is intentionally changed.
Failures after stage creation leave the stage and a
`PACKAGING_STOPPED_PRESERVE_OUTPUT` receipt; preserve and review, do not retry
into or delete that stage to bypass a refusal.

`preparation-receipt.json` records the review/source binding, observed file/byte
counts, generated artifact hashes and false signing/installation/publication/
release-readiness fields. A successful command means packaging only. Every
included binary, architecture header and service behavior still needs its own
appropriate validation. Synthetic test binaries do not constitute release media.

Do not pass the whole preparation directory to the final signer/verifier.
After separately approved native signing/notarization of exact Mac package
bytes, use the existing core manifest signer with the two explicit artifact
paths and a **different fresh release directory**. Its four-entry media
contract remains unchanged:

* `mac-hub-arm64.pkg`
* `pi-fleet-agent-linux-arm64.tar.gz`
* `manifest.json`
* `manifest.sig`

Keep manifest private keys outside media and obtain the trusted public-key
fingerprint independently. Existing Apple signature, staple, Gatekeeper and
physical sovereign/pentest Pi acceptance gates remain unchanged. The core
verifier continues returning `NOT_RELEASE_READY`; this implementation does not
waive or fabricate physical acceptance. Installation, existing-Hub migration,
source promotion, service changes, identity enrollment, customer activation
and publication require their own approvals.

## Tests

```sh
node --test scripts/offline/core-release/tests/*.test.mjs
```

Tests exercise actual portable staging/tar bytes and refusal paths, plus
injected macOS command fixtures. Fake Mach-O/ELF headers are marked synthetic;
no real app, signing identity, native Pi, operational database or release is
used. No browser behavior changes; protocol/filesystem tests are the direct
evidence rather than a mock GUI or demonstration video.

---

# Additional path: pinned Python packaging inputs and Apple verification

The existing native-AppKit path above remains supported and unchanged. The following is a separate input interface; do not mix its inventory schema, app/runtime layout or source-only Pi kit with the native-resource interface above. Neither path supplies missing dependencies or grants installation authority.

# Build the two core media candidates

Start with `docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md`.
This is the release-engineering supplement, not a replacement installation SOP.
These builders do not install, enroll, initialize credentials, start services,
sign, notarize, submit to Apple, or upload. Do not run them against a working Hub.

## Status and prerequisites

- Both builders require Python 3.9+ (standard library only).
- Pi packaging also requires a trusted build-host Node for syntax checking and
  Bash. It can run on a non-ARM host because the kit contains **only source**,
  not an external native runtime. Its `linux/arm64` designation is an enforced
  target restriction, not a claim that ARM hardware was tested.
- Mac packaging requires an Apple Silicon Mac with Apple's `codesign`, `lipo`,
  and `pkgbuild` tools. It takes an already signed native owner `.app` and a
  separately prepared, built Hub runtime. It does not build those inputs or
  claim that a legacy DMG's source snapshot is a complete Hub.
- Use a new, private, operator-owned staging parent. Both output directories
  must be absent. No output is overwritten. The output parent must already exist
  and must not be group/world writable.
- Inputs must have been reviewed for secrets, provenance, native dependencies,
  completeness and licensing. The scanner rejects obvious private/state names,
  unsafe modes, special files, hardlinks, absolute/external symlinks, and changes
  to pinned bytes or modes. **It is not a content-based secret detector.**
  Internal relative links, including app framework links, are inventoried.
  Do not strip a signed app's files to bypass a refusal; review the input.

### Input inventory and approval

For each builder, prepare its exact input directory as described below. Generate
an inventory **outside** it:

```sh
python3 scripts/offline/core-release/packaging_inputs.py \
  --inputs "$REVIEWED_INPUT_DIRECTORY" --output "$NEW_INPUT_INVENTORY_JSON"
```

The output says `INVENTORIED_NOT_APPROVED`. Independently review and retain that
inventory and its SHA-256. Supply the externally retained digest to the builder.
An inventory produced beside unreviewed inputs does not create approval,
source-signature trust, or independently witnessed custody.

**Narrow opt-in public source files:** complete retained source may contain
public trust keys, environment examples or a noncredential `.npmrc`. The default
scanner still rejects these names. After reviewing each exact file, supply a
separate `--public-source-file 'relative/path=reviewed-lowercase-sha256'`
argument to `packaging_inputs.py` for each exception. The inventory records
`reviewedPublicSourceFiles`; its external digest binds the declarations as well
as the full file inventory. Only `.env.*.example`/`.sample`/`.template`,
noncredential `.npmrc` and structurally valid Ed25519 **public** `.pub.pem`
files are eligible. Operational `.env` files, private keys, other private/state
names, unsafe modes and links are still refused. Missing/changed declarations
fail. No blanket public-name exemption is enabled, and an attached public key
does not become a trusted release authority. Review template contents for real
credentials; these checks are not a general content-based secret detector.

## Pi kit

The input directory must contain exactly these two reviewed files, copied from
the approved source revision, with no operational configuration or identity:

```text
pi-fleet-agent.mjs
install-pi-fleet-agent.sh
```

They are maintained under `scripts/pi-telemetry/`. The builder syntax-checks
them without importing or executing either application/installer.

```sh
python3 scripts/offline/core-release/build_pi_fleet_kit.py \
  --inputs "$REVIEWED_PI_INPUTS" --manifest "$PI_INPUT_INVENTORY" \
  --expected-manifest "$INDEPENDENT_PI_INVENTORY_SHA256" \
  --output "$NEW_PI_CANDIDATE_DIRECTORY"
```

Output:

1. `pi-fleet-agent-linux-arm64.tar.gz`
2. `packaging-receipt.json` — `PACKAGED_NOT_RELEASE_ACCEPTED`

The archive is deterministic (sorted entries, fixed modes/owner/time, stable
gzip headers). It includes the original agent and installer, a guarded
`install.sh`, an internal checksum list, and prerequisites/scope instructions.
There are no keys, configured identities, runtime binaries, or synthetic fleet
records. No network is used by the builder.

The wrapper refuses non-Linux/non-ARM64 targets, non-native/older-than-22 Node,
missing declared prerequisites, missing/invalid role, unsupported options and
checksum changes before calling the maintained installer. Only `--api-url`,
`--role`, and `--node-id` are accepted. Passive-host diagnostics are not included.
The existing installer retains its role conflict and enrollment recovery gates.

**Offline is conditional:** the target must already have approved native ARM64
Node 22+, Bash, systemd, avahi-daemon, util-linux/flock, coreutils and their OS
dependencies. The kit does not provision or download them. The wrapper's
presence/version checks do not witness reboot, service Node resolution, network
authorization, enrollment, receipt replay or offline operation. Qualify each
existing role separately before customer delivery. Installation still requires
explicit host-change authority.

## Mac Hub package

Prepare a clean input tree:

```text
app/
  <reviewed Hub owner app>.app/
hub-runtime/
  scripts/offline/install-mac-hub.sh
  scripts/offline/start.sh
  scripts/offline/configure-mac-hub-startup.cjs
  scripts/offline/lib/hub-platform-sources.sh
  package.json
  pnpm-lock.yaml
  artifacts/api-server/dist/index.mjs
  lib/nucleus-sdk/dist/index.js
  artifacts/<each required Hub platform>/dist/public/index.html
  ...complete reviewed runtime and source dependencies...
```

Reuse the maintained isolated Mac build procedure and its retained build
receipt; do not rebuild in or copy private state from the working installation.
The builder requires all platforms named by the full-Hub source gate, not just
the Grid. The listed minimum files are a completeness floor, **not** proof of
dependency closure or a substitute for the retained native build inventory.
Include all reviewed dependencies and inspect relocatability and offline
prerequisites. Existing Node/pnpm, PostgreSQL, Ollama/model preparation,
supervision and readiness qualification remain governed by the manual.

The owner app must be signed using the established Mac process before packaging.
If no verified signed owner app is available, use **WI-SIGN-04** in the operations
manual and the [app-only supplement](APP_ONLY.md) to prepare a separate candidate
through the maintained Mac build entrypoint. Do not re-sign an installed LSOA
app or run the legacy DMG workflow as a substitute.
The builder requires an externally approved Apple signing policy and its SHA-256.
It verifies the exact Application certificate, Team ID, bundle ID, hardened runtime,
secure timestamp display and ARM64-only **declared** executable, both before and
after copying the signed app. A different valid Developer ID signer is rejected.
It never edits the signed app or derives a new signing identity.

```sh
python3 scripts/offline/core-release/build_mac_hub_pkg.py \
  --inputs "$REVIEWED_MAC_INPUTS" --manifest "$MAC_INPUT_INVENTORY" \
  --expected-manifest "$INDEPENDENT_MAC_INVENTORY_SHA256" \
  --apple-policy "$EXTERNAL_APPROVED_APPLE_POLICY_JSON" \
  --expected-apple-policy "$INDEPENDENT_APPLE_POLICY_SHA256" \
  --version "$APPROVED_NUMERIC_PACKAGE_VERSION" \
  --output "$NEW_MAC_CANDIDATE_DIRECTORY"
```

Output:

1. `mac-hub-arm64.pkg` — **unsigned package candidate**, containing the already
   signed app under `/Applications` and the reviewed runtime under
   `/Library/Application Support/GuardianPosse/Hub/releases/<version>`.
2. `packaging-receipt.json` — separate app/package signature and activation states.

The package has a refusal-only `preinstall`: it permits only the running system
volume, rejects symlinked target paths, and refuses existing app/version
destinations. It has **no postinstall** and never runs the Hub installer.
Do not remove an existing target to force it through; review cutover separately.
Installed runtime files are root-owned release staging, not a new mutable live
Hub. Under separately granted installation authority, use the maintained
installer/source-staging workflow to establish the operator-owned runtime.
Do not start the Hub from the root-owned release-media directory.

## Signing, release assembly and qualification

### Independent Apple signing policy

Use an independently reviewed JSON file outside the input/artifact/release tree:

```json
{
  "schema": "gp.mac-release.apple-policy.v1",
  "teamId": "<approved Guardian Posse Apple Team ID>",
  "applicationCertificateSha1": "<approved Application certificate SHA-1>",
  "installerCertificateSha256": "<approved Installer certificate SHA-256>",
  "bundleId": "<approved owner-app bundle identifier>"
}
```

This is a schema illustration, not an executable approval or real certificate
data. Obtain these **public** identifiers from the established, explicitly
approved signing process; do not infer them from the artifact being accepted,
use the Node.js vendor identity, export private keys, replace keys or change
certificate trust. Pin the exact reviewed policy bytes with a separately supplied
SHA-256. Policy files are bounded to 16 KiB, reject duplicate/unknown fields and
symlinked paths, and cannot reside inside the artifact/input tree. The checksum
binds approved bytes; it is not independently authenticated human approval.

### Exact final-package validation

After separately authorized Installer signing, notarization and stapling, validate
the **final signed bytes**, not the unsigned packaging candidate:

```sh
python3 -s -B scripts/offline/core-release/mac_release_signatures.py \
  --package "$FINAL_SIGNED_MAC_PKG" \
  --expected-package "$APPROVED_FINAL_PACKAGE_SHA256" \
  --policy "$EXTERNAL_APPROVED_APPLE_POLICY_JSON" \
  --expected-policy "$INDEPENDENT_APPLE_POLICY_SHA256"
```

Requires a non-root Apple Silicon Mac and Python 3.9+. This command verifies; it
does not sign, submit, install, launch the app or activate any runtime. It checks
the Installer leaf fingerprint (not an intermediate/root), approved Team ID and
trusted timestamp, validates the stapled notarization ticket and Gatekeeper's
install assessment, then expands the package in one fresh private temporary
directory. Package expansion does not run installer scripts. It requires exactly
one owner app, validates its pinned Application leaf/team/bundle, hardened runtime,
timestamp, `CFBundleExecutable` architecture and Gatekeeper execute assessment.
Native verification tools are restricted to fixed operations with closed stdin,
sanitized environment, 60-second calls, capped output and private process-group
termination. Both stdout and stderr are checked (codesign displays on stderr).
The final package is rehashed afterward. Failed extraction is retained; there is
no retry/repair, permission change, signing or activation fallback. OS trust
services may access Apple; this is not an OS-wide zero-network guarantee.

`APPLE_SIGNATURE_CHECKS_PASSED_NOT_RELEASE_ACCEPTED` establishes these signature
and OS-policy checks for those package bytes only. Lifecycle/recovery, dependency
closure, customer/offline installation, existing-Pi acceptance and publication
remain separately evidenced gates. This is not a production-ready declaration.

1. On the approved Mac, use the existing Developer ID **Installer** authority to
   sign the PKG candidate into a new location, then separately authorize
   notarization and stapling. App signing capability does not establish that
   Installer authority or notarization is configured. Do not replace keys.
2. Retain the final package bytes. Use the existing `sign-manifest.mjs` to copy
   that final package plus the final Pi kit into a fresh release directory,
   producing `manifest.json` and `manifest.sig`.
3. Retain packaging receipts outside that exact four-file release directory;
   the verifier intentionally rejects extra entries. Verify with the independent
   public-key fingerprint using `verify-release.mjs`. On macOS also supply
   `--apple-policy "$EXTERNAL_APPROVED_APPLE_POLICY_JSON"` and
   `--expected-apple-policy "$INDEPENDENT_APPLE_POLICY_SHA256"`; the verifier uses
   the same pinned-publisher Python validator, never PATH-selected Apple tools.
   Keep its Python helper and sibling source module available with the verifier.
   Linux verification performs integrity checks only, never Apple qualification.
   Large payload hashes stream in bounded chunks; manifest/signature sizes are
   checked before parsing rather than reading entire package payloads into RAM.
4. The existing verifier stays `NOT_RELEASE_READY`, even after integrity and
   Apple checks pass. Independently retain native Mac lifecycle/recovery and
   ARM64 Pi acceptance for both roles. Earlier bounded results remain historical
   evidence, not automatic acceptance of new bytes.
5. Only a separately authorized publication step may attach the four verified
   files to a release. These builders do not create or populate a GitHub release.

## Source regression command

```sh
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover \
  -s scripts/offline/core-release/tests -p test_packaging.py -v
node --test scripts/offline/core-release/tests/core-release.test.mjs
```

Apple-tool fixtures create only explicitly labeled synthetic package bytes in
temporary directories; those are never distribution media or native acceptance.
