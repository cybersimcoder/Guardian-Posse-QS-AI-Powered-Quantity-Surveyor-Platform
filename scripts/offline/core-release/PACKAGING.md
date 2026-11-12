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
The builder verifies its existing Developer ID Application signature (rejecting
ad-hoc signing) and ARM64-only declared executable.
It never edits the signed app or derives a new signing identity.

```sh
python3 scripts/offline/core-release/build_mac_hub_pkg.py \
  --inputs "$REVIEWED_MAC_INPUTS" --manifest "$MAC_INPUT_INVENTORY" \
  --expected-manifest "$INDEPENDENT_MAC_INVENTORY_SHA256" \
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

1. On the approved Mac, use the existing Developer ID **Installer** authority to
   sign the PKG candidate into a new location, then separately authorize
   notarization and stapling. App signing capability does not establish that
   Installer authority or notarization is configured. Do not replace keys.
2. Retain the final package bytes. Use the existing `sign-manifest.mjs` to copy
   that final package plus the final Pi kit into a fresh release directory,
   producing `manifest.json` and `manifest.sig`.
3. Retain packaging receipts outside that exact four-file release directory;
   the verifier intentionally rejects extra entries. Verify with the independent
   public-key fingerprint using `verify-release.mjs`.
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
