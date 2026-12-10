# Prepare the signed app prerequisite, without a DMG or installation

## Unified Jacob source candidate

The current release contract selects **one delivered frontend**, including all
ten integrated modules. The eleven historical platform identifiers remain a
capability inventory, not eleven independently built web applications. Sources
without this new contract retain their historical checks; old receipts/pins
are never rewritten to authorize the new layout.

The maintained builder requires exact canonical source aliases, all module
public resources, a local/loopback frontend build record, matching source and
artifact inventories, the required SpiderClaw scripts, compiled SDK CLI and
governance monitor. It checks declared API/SDK/Vite transitive dependencies
without executing retained source. Optional/peer/native runtime behavior remains
separately unverified. A source-only stage does not automatically contain runtime
dependencies and cannot be promoted by removing those checks.

Customer-facing display and icons are Jacob; `Guardian Posse.app`, its existing
bundle ID, user state locations and independent supervisor ownership remain
unchanged. The review/staging handoffs carry the same runtime validator. Exact
native artifact execution, signing, notarization and target acceptance still
require the separate approved Mac procedure. Linux checks are not Mac acceptance.

Start with **WI-SIGN-04** in
[`GUARDIAN_POSSE_OPERATIONS_MANUAL.md`](../../../docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md#wi-sign-04--prepare-an-isolated-signed-app-candidate).
This is its release-engineering supplement, not a second installation SOP.

## Boundary

### One Jacob entry, modular Hub runtime

Newly prepared Jacob shells open the existing authenticated Hub at `/jacob`
within its commissioned base path. The display name is **Jacob**; the bundle
identifier, `Guardian Posse.app` filesystem name, signing authority, state
locations and existing native Jacob installation are unchanged. This is a
full-app candidate. The v1.1 contract additionally requires an inventoried,
platform-matching native agent in `desktop/jacob-native-agent/app`, with its
own original bundle identity and state. The native **Open native agent skills…**
menu verifies and launches those bundled bytes in a separate Electron process.
No installed companion is automatically adopted and no IPC/session authority
is shared with ordinary Hub pages.

The complete Hub includes eleven web modules, not eleven independently signed
Apple apps. See the canonical release inventory at
`lib/verigate-contract/src/jacob-release.json`; `pnpm check:jacob-release` checks
its source coverage against the actual full-Hub packaging floor. The legacy
release gate runs this same check. The app-only builder requires this metadata
in the reviewed runtime for a new Jacob shell, checks shell-version and candidate
pairing, and embeds its release ID in the app's Info.plist. Old retained builds
without that input are **not** silently relabeled or changed to make them fit.

The record describes a source candidate. It does not attest the running
installation, exact deployed cloud build, native signing or compatibility
qualification. `/api/jacob-release` exposes only this public metadata; absent
desktop observations remain unknown. Candidate version matches never become
qualified merely by comparing version strings.

The app-only and final-package app checks additionally discover regular Mach-O
files under the app, including helpers, libraries and native modules in Resources,
and run individual strict signature verification. Parent deep/seal verification
remains mandatory. Internal aliases are not followed by discovery; the existing
whole-input link/integrity checks remain in force. This neither signs those files
nor grants vendor publisher acceptance. If signing would alter approved runtime
bytes, stop for separately reviewed pre-signing; never bypass byte inventories.

The maintained entrypoint is `scripts/offline/build-macos-app.sh --app-only`.
It dispatches to the app-only helper **before** any legacy DMG setup, temporary
marker, dependency installation, notarization or upload. The legacy no-argument
DMG workflow and its release gate are unchanged.

The app-only mode assembles the maintained Electron shell and embeds a separate
reviewed built Hub runtime at `Contents/Resources/app`, as required by that
shell. It does not compile the twelve frontends again or adopt the installed
LSOA app. It never launches its output, runs an installer, enrolls an owner,
starts services, modifies system trust, creates a signing key or exports one.

Managed-Hub attachment and supervisor ownership remain unchanged. New standalone
v1.1 launches require a runtime-input binding embedded by the controlled builder
and explicit user confirmation before preparing a fresh private working copy in
application data. Setup must not write `.env.offline` or build output inside the
signed Resources tree. A differently bound or partial existing copy is not
replaced or migrated. Windows supervisor discovery remains unqualified.
App creation does not authorize launch, setup provisioning or migration.
Existing supervisor attachment is not proof of functional owner access.

The old whole-checkout DMG path and direct Windows build command are blocked for
v1.1. Use **WI-SIGN-41** in the canonical operator manual for the full-candidate
assembly, read-only preflight, separate signed-app review, notarization and
Azure Windows path. Input inventories are proposals until separately approved;
they are not production release signatures.

**Source preparation only:** this helper has Linux-hosted synthetic regressions.
It has not produced or qualified a native signed app. Apple signing, secure
timestamp service access, dependency closure, packaged runtime relocatability
and clean-Mac behavior remain native qualification gates.

## Reviewed inputs

For an already retained build, use **WI-SIGN-05** in the operator manual to
generate a one-phase staging handoff with `render_mac_app_staging.py`. It carries
the current preparation helpers directly, bound by per-file and payload hashes,
without updating a Mac checkout or claiming a live GitHub revision. Its one
command copies only the selected retained source/build inventory into a new
private stage. It starts no build/signing tools and does not stage dependencies.
It produces a **review proposal**, not a builder-compatible input inventory or
public-source approval. Preserve the original build; review exact copied
inputs, public-source declarations and dependency closure separately.

After staging succeeds, **WI-SIGN-06** provides a one-phase read-only handoff via
`render_mac_app_review.py --staging-report <returned-report.json> --output <new.html>`.
It binds the operator-returned stage path, source, proposal and record hashes,
checks the complete proposed input inventory and retained bytes, and returns
bounded public-file path/hash metadata plus root/API/SDK dependency counts.
It never imports staged code, writes approval inventories, follows dependency
stores or runs Node. Manifest observations do not establish runtime closure;
public content review and native-tool preparation remain separate gates.

**WI-SIGN-07** extends that same renderer with
`--dependency-review-report <returned-stage-review.json>`. It adds bounded
inventoried dependency-directory/file/byte counts, top-level samples, direct
manifest-path checks for declared root/API/SDK dependencies, and an unchecked
local public-file checklist bound to the returned public paths/hashes.
It never follows package links/stores or executes Node, dependencies or package
scripts. Missing direct manifests do not by themselves prove a runtime failure
(dependencies may be bundled). No transitive closure, native-module acceptance,
content approval or signing authority is established.

If the app stage lacks dependencies, **WI-SIGN-08** uses
`render_retained_mac_dependencies.py --staging-report <original-result.json>
--retained-folder <selected-retained-folder> --output <new.html>`.
It checks the externally pinned retained records/bytes and observes bounded
in-build dependency availability without changing the stage or retained build.
Internal relative aliases can supply package metadata observations; absolute,
escaped/private/unsafe paths and hardlinked metadata are not read. It never
scans global caches, executes Node/package code, installs or copies dependencies.
Uninventoried dependency metadata is availability evidence, not approved release
input or lockfile/transitive/native-module qualification.

**WI-SIGN-09** uses the retained renderer's `--external-imports` mode to scan
every inventoried API `.js`/`.mjs`/`.cjs` output, including API and worker
entrypoints and lazy chunks. This standard-library lexical scanner returns
literal candidates, not syntax-verified imports or complete dependency closure.
Opaque templates, computed/aliased loaders and regex/division ambiguities remain
explicit limitations even when counters are zero. No JavaScript, package code
or build tool is executed; no dependencies are copied/installed and no import
candidate alone grants approval to include or omit a package.

**WI-SIGN-10** uses `render_retained_mac_dependencies.py` with
`--syntax-aware-parser <exact-local-acorn-package-root>`, instead of
`--external-imports`. The renderer verifies the pinned Acorn 8.16.0 ESM source
and MIT license, then embeds both with the trusted driver. There is no parser
installation or native dependency-provisioning fallback.

This phase explicitly **executes existing native ARM64 Node and the embedded
parser/driver**, not the API or its dependency code. It selects only an existing
Node at `/opt/homebrew/bin/node` or `/usr/local/bin/node`, requires Node 22+,
checks native header/ownership/modes and records the executable hash.
Unusual/nvm/universal/wrapped executables stop for review rather than triggering
an installation, global relink or trust repair. Node runs with a restricted
environment, no inherited app credentials/Node overrides, no addons, a bounded
heap and subprocess deadline; source/parser text stays in pipes/memory.
This is not an OS sandbox or zero-egress attestation.

The parser visits template expressions and regex syntax, reports literal
ESM/export/dynamic/require facts and nonliteral loader gaps, and reports parse
failures per file without echoing source. Full parsing never implies complete
runtime closure, require-binding/optionality analysis or transitive/native
dependency acceptance. Parser provenance is an exact installed distribution
plus source/license hashes and regression tests, not an independent security
audit or release signature. Keep all prior lexical reports as historical output.

If that syntax review returns a generic refusal, **WI-SIGN-11** uses
`render_mac_node_prerequisites.py --output <new.html>` for a separate
Python-only observation. It does not retry the parser or reread retained
inventories/code. It observes only the two fixed Node locations, bounded link
resolution/ancestor metadata and at most eight header bytes per safe executable.
No Node/parser/package-manager execution, executable hashing, directory listing,
PATH/cache/nvm search, permission change, trust repair or tool installation occurs.
Per-location phases/reasons remain sanitized; out-of-prefix paths are withheld
and not followed. First-present-target behavior is separate from the later
single-link hash prerequisite. Even compatible metadata/header observations
do not establish Node version/startup, parser behavior or the prior stopping point.

**WI-SIGN-12** uses `render_mac_node_alternatives.py --output <new.html>` to
locate existing alternative candidates without executing or copying them.
Its explicit scope is eight Homebrew version aliases plus bounded version-name
samples from NVM, two common fnm locations and Volta. It returns no executable
bytes/headers and performs no PATH, project, recursive-disk or package-cache
search. Unsafe or link-redirected manager roots are not listed. Samples examine
at most 25 entries/root, return at most 24 version candidates/root and remain
explicitly incomplete when truncated. Path labels never establish actual Node
version, retained-build provenance, architecture or execution qualification.
No candidate is automatically selected and no global permission/link changes
or weakening of the original parser gate is authorized.

**WI-SIGN-13** uses `render_mac_node_candidate.py --output <new.html>` for
read-only byte inspection of the exact Node candidate found by WI-SIGN-12.
It hashes the fixed `node@22/22.23.1/bin/node`, parses bounded thin-ARM64
Mach-O declarations and observes the exact local installation receipt without
executing any native tool. The known writable Cellar ancestor is diagnostic
evidence only, never accepted by the original selector. Library targets are
not read; hashes/local receipts and signature-command presence do not establish
publisher trust, actual runtime version, signature validity or dependency closure.
No copy, permission repair, private-runtime approval or parser retry occurs.

**WI-SIGN-14** uses `render_mac_node_acquisition.py --output <new.html>` to
prepare a separate download-and-verification-only handoff. Running it explicitly
contacts the exact official Node 22.23.5 Darwin ARM64 archive URL and creates one
new private archive-review directory. The Mac hashes the archive and rechecks saved
bytes against the pin from the preceding workspace signature-verified manifest;
it does not repeat PGP verification or install GPG. No extraction, native startup,
package manager, global relink, permission repair or application change occurs.
Failures retain partial files and a local receipt without automatic retries.
Archive acquisition is not approval of its contents, runtime closure or execution.

**WI-SIGN-15** uses `render_mac_node_archive_inspection.py --output <new.html>`
to inspect the exact saved vendor archive without another download or any
filesystem extraction. It rechecks the compressed pin before and after bounded
streaming gzip/tar inspection and reads the exact Node member for its hash and
Mach-O declarations. Unsupported entries, unsafe paths and declared bounds stop
review. Link observations do not resolve the full graph or authorize extraction.
Apple signatures, startup, transitive library closure, private-runtime staging
and selector integration remain separate. No Node/parser or system tool is run.

Its historical native report contained populated entries but a zero header
counter, so the relied-on header guard was not established. Preserve that
report; **WI-SIGN-16** is the corrected attempt produced by the maintained
renderer. It explicitly reads/counts physical headers before metadata bodies,
runs a pre-archive in-memory self-test, reports Python version/implementation
and refuses inconsistent counters. It does not depend on TarFile iteration or
subclass callbacks. The exact archive and read-only authority remain unchanged.
Source fixtures do not establish why the earlier native counter was zero.

**WI-SIGN-17** uses `render_mac_node_signature.py --output <new.html>` to prepare
a Node-only staging and existing-signature inspection handoff. Preparation is
not Mac-side execution approval. If separately approved, it first revalidates
the same saved archive and exact Node member, then creates one fresh private
`GuardianPosse-Node-signature-review.<random>` directory (`0700`), one pinned
Node file as non-executable data (`0600`) and an unsigned evidence receipt (`0600`).
Only that member is streamed; no archive links or package-manager files are made.
The staged write cannot exceed the pinned member size. Both guarded archive scans
must agree; archive/staged hashes and ancestry are rechecked. Expected home
directory metadata changes caused by creating the stage do not relax owner,
mode or identity checks. No existing permission is changed.

Only the root-owned system `codesign` display and strict-verification operations
are invoked, each with a 20-second deadline, 64 KiB output bound, restricted
environment and process-group termination. No Node or parser execution occurs.
Returned fields distinguish absent, invalid, ad-hoc and identity-bearing findings;
passing strict verification does not establish the expected publisher, notarization,
dependency closure, startup, selector integration or release acceptance. Only
sanitized diagnostics are retained, not raw tool output. OS trust services/caches
may be used; there is no OS-wide zero-network/zero-write claim. Failures preserve
partial staging without retry/repair/cleanup; receipt failures remain explicit.
The canonical numbered SOP and evidence checklist are in the operator manual.

**WI-SIGN-18** uses `render_mac_node_qualification.py --output <new.html>` to
prepare a read-only review of the exact existing Node signature stage and pinned
unsigned receipt. Preparation does not grant Mac-side execution authority.
It never re-downloads/stages Node, reads the archive, enumerates directories,
changes execute bits, invokes a subprocess or writes a new receipt.
It hashes and validates the prior receipt before parsing and binds its historical
signature result separately from a fresh signature check. Node/receipt are each
rehashed after review. Public host OS-version metadata is the only other file read.

The embedded `NODE_PUBLISHER_SOURCE_REVIEW.json` records reviewed official
Node/Apple sources and an UNRESOLVED expected publisher identity: the observed
Team ID is not its own authority. No independent expected-identity pin was
established in the reviewed sources; this is not a claim that none exists.
No repeated codesign check or invented identity requirement is performed.
Thin ARM64 executable metadata, bounded minimum-OS/SDK commands and declared
library/rpath references are interpreted without running or loading Node.
A version predicate may be MET/NOT_MET/UNRESOLVED; documentation is not substituted
for missing binary metadata. Apple shared-cache libraries are not declared
missing merely because a standalone path is absent. Targets/transitive closure
stay UNVERIFIED. `READ_ONLY_REVIEW_FINISHED_WITH_UNRESOLVED_GATES` is a review
completion status, not execution approval or release acceptance. The canonical
numbered procedure, limits and evidence checklist are in the operator manual.

Python 3.9+ and a non-root Apple Silicon build operator are required.
For **offline-build signature validation (WI-SIGN-19)**, use the shared
`mac_release_signatures.py` validator and externally approved Apple signing
policy described in `PACKAGING.md`. The package builder now refuses missing
policy and pins the GP Application leaf, Team ID and bundle ID before and after
copying. Final-package verification separately pins the Installer leaf and checks
notarization/Gatekeeper; it never substitutes the Node vendor identity or an
installed LSOA app. Policy identifiers are public, but must be independently
approved rather than derived from the candidate. Native results, not mocked
Apple-tool fixtures, are required for actual signature acceptance.

Prepare a **new** private input tree, never in a working Hub or retained build:

```text
inputs/
  shell/
    main.js
    managed-hub.cjs
    owner-window.cjs
    owner-access-error.html
    preload.js
    setup.html
    model-switcher.html
    reconnecting.html
    package.json
    electron-builder.json
    assets/...
  hub-runtime/...
  build-records/
    build-receipt.json
    build-artifact-inventory.json
    postbuild-source-inventory.json
```

1. Copy the reviewed maintained shell files and assets from
   `scripts/offline/macos-app/`, not the installed LSOA bundle. Do not copy its
   `node_modules`, private files, tests or caches into `shell/`.
2. Prepare a reviewed runtime from the retained build's `source/`. Preserve
   all bytes named in both final inventories and include reviewed offline
   runtime dependencies. Follow the full-Hub completeness floor in
   [PACKAGING.md](PACKAGING.md), plus the shell's owner-access module and its
   protocol dependency. There is no dependency-provisioning fallback.
3. Copy the **matching completed** receipt and inventories to `build-records/`.
   For resumed builds, use the matching completion record, retaining the
   historical failure separately. Do not edit or relabel either receipt.
4. The helper binds the explicitly approved source commit, completed Darwin/ARM64
   receipt, recorded artifact count, inventory digests and every retained
   artifact/postbuild-source byte. This is consistency with independently
   approved inputs, **not a signed historical build attestation**. Recorded Node
   22+ is accepted; a retained build on a compatible newer Node is not rejected
   merely to force a rebuild on Node 22.
5. The whole prepared tree also needs the external SHA-256 inventory pin from
   `packaging_inputs.py`. The scanner's private-name/mode/link restrictions still
   apply. Retained public `.pub.pem` trust keys, environment templates and
   noncredential `.npmrc` files require the individually reviewed path+digest
   declarations in [PACKAGING.md](PACKAGING.md#input-inventory-and-approval).
   No default private-name exemption is enabled. The scanner is not a
   content-based secret detector. For any other conflict, stop for review; do
   not delete an inventoried file, relax the gate, or regenerate historical
   receipts to force success.

The runtime in the app is intentional: existing owner/installer code resolves
resources from there. The PKG builder separately stages the reviewed runtime
outside the app. This duplication is **not** an approved cutover, an assurance
that the runtime can operate in a signed/root-owned directory, or a reason to
start it from release-media storage.

## Pre-provisioned toolchain

Use a separate, private, reviewed tree:

```text
tools/
  node
  builder/
    node_modules/
      electron-builder/
        cli.js
        package.json
        ...materialized entry package...
      ...complete approved dependency closure, including native Mac tools...
  electron/
    Electron.app/...
```

- `node` must be an executable native ARM64 Node 22+.
- `electron-builder` must be 26.15.3 or newer, with its complete approved
  dependency closure. The entry package/CLI must not be a linked path; internal
  dependency links must resolve inside this tool tree.
- The pre-downloaded Electron distribution must be ARM64-only, match the exact
  supplied `--electron-version`, and be at least 39.8.10. These are minimum
  version floors, **not security review or blanket approval of every newer
  version**. Retain vendor provenance and qualified exact versions separately.
- The tool inventory is generated and externally pinned in the same way as the
  app inputs. A copied Linux toolchain or a link into a global package cache
  cannot satisfy the native toolchain requirement.
- This mode has **no** `npm install`, `pnpm install`, `npx`, rebuild, tool download,
  notarization submission or publisher call. Tools must be prepared under
  separate authority. It uses explicit `electronDist`/`electronVersion`,
  app-only `--dir`, `--publish never`, no package scripts/dependencies, no
  configurable hooks, and disabled rebuilds.
- It copies tools/runtime into a new private stage before packaging. The build
  child has a private HOME/cache/TMPDIR and a restricted environment; application
  credentials, token variables, Node overrides, certificate import settings and
  notarization credentials are not inherited.
- The pre-provisioned build tools are trusted executable inputs, **not
  sandboxed**. They and Apple OS services may perform ordinary OS bookkeeping
  and network activity. These controls are not a zero-egress attestation.

## Explicit native signing invocation

Use the existing Developer ID **Application** authority. Its public 40-hex
certificate SHA-1 selector and 10-character Team ID are not private keys.
No identity name, password or certificate file is accepted as a substitute.
The helper uniquely matches the existing identity/team, passes the certificate
hash qualifier to electron-builder, and verifies the exact leaf certificate and
team in the final code-signing requirement. It does not repeat a disposable
probe or repair Keychain trust.

The following variables denote reviewed operator-supplied values, **not a
copy/paste-ready Mac handoff**. Do not invent inventory pins, tool versions,
approval records or paths. Generate and retain the two inventories outside
their trees first, following [PACKAGING.md](PACKAGING.md#input-inventory-and-approval).

```sh
bash scripts/offline/build-macos-app.sh --app-only \
  --inputs "$REVIEWED_APP_INPUTS" \
  --manifest "$APP_INPUT_INVENTORY" \
  --expected-manifest "$INDEPENDENT_APP_INVENTORY_SHA256" \
  --tools "$REVIEWED_NATIVE_TOOLS" \
  --tools-manifest "$TOOL_INPUT_INVENTORY" \
  --expected-tools-manifest "$INDEPENDENT_TOOL_INVENTORY_SHA256" \
  --expected-source-commit "$APPROVED_RETAINED_SOURCE_COMMIT" \
  --identity-sha1 "$APPROVED_APPLICATION_CERTIFICATE_SHA1" \
  --team-id "$APPROVED_APPLE_TEAM_ID" \
  --electron-version "$APPROVED_EXACT_ELECTRON_VERSION" \
  --output "$NEW_APP_CANDIDATE_DIRECTORY" \
  --approve-app-signing-and-timestamp-network
```

This is an actual build/sign operation on the approved Mac, not a dry run.
It uses existing signing authority and Apple's timestamp service. The consent
flag is local CLI consent, **not independently authenticated authorization**.
Stop on unexpected credential prompts, identity errors or trust failures;
do not rotate keys, import certificates or select Always Trust to bypass them.

The native tool runner kills leftover process-group descendants after each
command, including failure/timeout. It refuses an unconfirmed exit rather than
retrying while a signer may still be running. This is not OS/power-loss
qualification. Failures retain a private `.gp-app-only-*` stage beside the
requested output, with a sanitized failure receipt. Do not auto-delete it,
reuse it or restart the build to bypass a refusal.

## Result and next boundary

The new output directory contains only:

1. `Guardian Posse.app`
2. `app-inventory.json`
3. `app-build-receipt.json`

Success is `SIGNED_APP_CANDIDATE_NOT_RELEASE_ACCEPTED`, with `releaseReady: false`.
The helper checks the Developer ID leaf/team, strict deep signature, hardened
runtime, secure timestamp display, ARM64 executable and byte-for-byte embedded
runtime. It checks copied output bytes/modes and re-verifies original input/tool
pins before publishing the **local candidate directory**. This does not mean
publication to a service or release. The inventory/receipt are unsigned local
records; they do not replace Apple signature verification or external approval.

Native signing can change embedded native dependency bytes. If they no longer
equal the approved runtime, the helper deliberately refuses. Do not exempt them
from the inventory; separately review/pre-sign those exact runtime inputs.

After independent review, copy only the verified `.app` into a fresh PKG
input's `app/` directory and provide the reviewed runtime separately as
`hub-runtime/`. Generate a **new packaging input inventory** for that exact
two-directory tree; an app-build inventory is not a PKG input inventory.
Keep all app-build receipts and tool records outside the package payload.

Then follow [PACKAGING.md](PACKAGING.md#mac-hub-package). The resulting
`mac-hub-arm64.pkg` is still **unsigned** until the separate Developer ID
**Installer** signing operation. App signing does not prove Installer authority,
PKG notarization/stapling, customer installation, recovery, Pi acceptance or
publication. None is performed here.

## Source regression command

```sh
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover \
  -s scripts/offline/core-release/tests -p test_mac_app.py -v
node --test scripts/offline/macos-app/release-gate.test.mjs
```

All successful Apple operations in these tests are explicitly synthetic
fixtures. They are not signed distribution apps or native acceptance evidence.
