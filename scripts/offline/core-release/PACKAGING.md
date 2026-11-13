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
must have no links, special files, extra app bundles, case/Unicode collisions,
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
