# Native Hub resource preparation — no approval or execution

## Before a candidate exists

`plan-native-bundle.mjs --plan --source <clean-checkout> --expected-source <full-commit>`
prints a source-bound assembly plan to stdout. It needs no compiled candidate.
It reads the pinned manifests, discovers every frontend through the maintained
discovery helper, records selected build-input hashes and describes the existing
isolated Mac build, the implemented production dependency producer, the
explicit-file-map runtime assembly step and
later resource inspection. These are descriptive steps, not executable commands
or permission to run them. It does not fetch, install, compile, copy or write files.
Only the maintained read-only Git probes run; supplied package scripts,
configuration, payloads and Node binaries are never executed.

Optional `--input <materialized-resources>` adds the existing read-only candidate
diagnostics. All unsafe-candidate refusals still apply. Without it, a missing
candidate is an explicit blocker. With it, even zero diagnostic gaps leave
closure, compiled-source binding, Node provenance/native compatibility, secret
content review and independent approval unqualified. Declared API dependency
names are not a static/dynamic import graph or proof that each package must be
shipped: some may already be bundled. Transitive dependencies, conditional
exports, peers, native libraries and data need separate resolution and review.

The current planner requires the pinned repository's `>=22.23.4 <23`/pnpm10.26.1 policy;
a change stops for review. It does not locate, execute or attest a toolchain.
`--build`, `--prepare`, `--output`, `--approve` and signing flags are refused.
Its `gp.native-hub-bundle-assembly-plan.v1` output is neither a resource-review
document nor a build receipt. A plan cannot qualify native media, supply the
backend's first-install path or change an existing enrolled Hub.

The dependency producer is documented in
[PRODUCTION_DEPENDENCIES.md](PRODUCTION_DEPENDENCIES.md). Its regular-file
`dependencies/node_modules` candidate and unapproved, hash-bound dependency
file map supply only the dependency input to the assembler below.
They are not an existing complete `hub/` plus `runtime/` candidate,
do not grant resource approval, and do not satisfy native/data closure alone.

## Assembling separate build, runtime and dependency inputs

`assemble-native-bundle.mjs` is the assembly producer, not a compiler, package
resolver or installer. Implementation approval is not permission to execute it
on an owner's Mac. First use its read-only `--plan`; separately approved
`--assemble` copies inputs into a **new** private stage. Neither mode fetches,
executes Node or payloads, runs pnpm/lifecycle scripts, builds, signs, enrolls,
connects to a database or changes installed services. The only child commands
are the existing read-only source inspector's Git probes.

It requires a clean, independently pinned source checkout, a separate compiled
output root with the repository's directory layout, a separate runtime root
with `bin/node` and its supplied libraries/data, and an explicit dependency
file map with an independently supplied SHA256. All compiled API `dist` files
(including split chunks, workers and assets), SDK `dist`, and **every** discovered
frontend's `dist/public` tree are collected in full. Helper/protocol and API/SDK
package metadata come from the pinned source, never retained substitutes.
Unrelated source files and build toolchains are not automatically copied.

The runtime's entire tree is copied under `runtime/`. Its Node must pass the
existing minimum executable ARM64 Mach-O header check, which is **not** Node
provenance, a signature check, native ABI qualification or a successful launch.
The compiled root is a supplied set of bytes, not independently attested build
provenance. A matching source pin in a map is a declaration, not proof that the
compiled inputs were built from that source. Preserve retained build receipts
and review source-to-output binding separately.

The map has exactly this structure (illustrative, not an installation handoff):

```json
{
  "schema": "gp.native-hub-dependency-file-map.v1",
  "sourceCommit": "<reviewed-full-40-hex-commit>",
  "files": [
    {
      "input": "/private/reviewed/package-files/alpha/package.json",
      "path": "hub/artifacts/api-server/node_modules/alpha/package.json",
      "size": 123,
      "sha256": "<exact-64-hex-file-hash>",
      "mode": 420
    }
  ]
}
```

Each file has an absolute, canonical, owned **regular-file** input, exact size,
SHA256 and normalized0644/0755 mode. Destinations must be below a `hub/.../node_modules/`
location. Include actual package code, metadata, conditional exports, peer and
transitive dependencies, native binaries and data under their explicitly
selected runtime resolution locations. Multiple versions may use distinct nested
locations. Workspace packages need explicit metadata/output mappings too.
An empty map is allowed for an independently reviewed fully bundled payload;
it does not waive closure review and missing declarations remain diagnostic.

No pnpm symlink tree is recursively flattened. To use files from a pnpm virtual
store, the reviewer must identify real regular-file paths and their intended
delivery locations explicitly; linked inputs or linked parents are refused.
This mapping mechanism does not discover, resolve, repair or validate Node's
import graph, conditional exports, semver, peers or native library loading.
It can preserve a chosen resolution layout, but cannot establish that it is
complete or correct. The supplied map hash binds selected bytes; it is **not**
the later independent resource approval or a publisher trust pin.

```sh
node scripts/offline/core-release/assemble-native-bundle.mjs \
  --plan \
  --source /private/reviewed/clean-checkout \
  --expected-source <reviewed-full-40-hex-commit> \
  --compiled /private/reviewed/compiled-products \
  --runtime /private/reviewed/selected-node-runtime \
  --map /private/reviewed/dependency-file-map.json \
  --map-sha256 <independently-supplied-64-hex-map-hash>
```

For separately approved copying, replace `--plan` with `--assemble` and supply
`--output /private/reviewed/new-assembly-stage`. The existing output parent
must be canonical, owned and not group/other writable. Occupied/linked outputs,
overlap with input files/roots, private-state filenames, unsafe permissions,
special files, links, empty trees and destination case/Unicode/file-directory
collisions are refused. Existing per-file, total-byte and entry bounds apply.
The output root is0700. Inputs are re-read before copying and afterward; complete
compiled/runtime directory membership is rechecked so observed new files also
invalidate the assembly. These drift checks are not a same-user sandbox or
power-loss/crash guarantee. Filename exclusions are not content secret scanning.

Output consists of `resources/hub/`, `resources/runtime/`, `bundle-assembly.json`
and `resource-review-proposal.json`. The receipt binds the source, supplied map
hash and exact delivered file inventory, and includes the existing resource
diagnostics. Its successful status is `BUNDLE_ASSEMBLED_FOR_REVIEW_NOT_APPROVED`,
not release readiness. Dependency closure, compiled-source binding, native
compatibility and secret-content review remain unqualified. The proposal still
has the deliberately incompatible proposal schema, null version and empty
macOS requirements; the native builder rejects it as an approval document.
Any observed copy/postcheck failure retains the new partial stage and writes a
stopped receipt when possible. Do not reuse a stopped stage or modify retained
inputs to make it pass.

No actual current Mac build, runtime dependency map or signed installer has
been qualified by the synthetic assembly tests. Independent closure review,
actual native execution and owner/lifecycle acceptance, source and Node
provenance, signing/notarization, packaging and real Mac/Pi acceptance remain
separate gates. The operator starting point is unchanged.

## Inspecting an existing candidate

`prepare-native-resources.mjs` inventories an **already materialized** candidate
and, only in explicit prepare mode, copies its exact bytes into a new private
stage. It does not create a target runtime from a pnpm store, flatten links,
fetch Node, compile products, run package scripts or resolve a full dependency
closure. A source checkout or an old source-only staging receipt is not that
candidate. Do not modify retained Mac build folders to make this tool pass.

This is a build-input reference, not a new installation procedure. The operator
starting point remains
`docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md`.
Use [NATIVE_APP.md](NATIVE_APP.md) for the later, separately approved app build.
Implementation and fixture tests do not authorize running commands on an
owner's Mac or changing installed services.

## Inputs

- A separate, clean checkout at the independently selected full source commit.
  The maintained inspector checks its Git tree, tracked bytes and modes, hidden
  flags and clean status. It refuses the normal working Hub directory.
- A separate owned, canonical directory whose exact top level is `hub/` and
  `runtime/`. Both trees must be nonempty.
- The complete supplied runtime files, including `runtime/bin/node`, the API
  output directory **including split chunks and assets**, SDK output, every
  current frontend output, and the maintained owner helper/protocol.
- Materialized production dependencies and data assets supplied for review,
  not a copied pnpm symlink tree. No automatic symlink dereference is allowed.

The scanner shares the native builder's existing file boundaries: regular
owned files, no links or linked parents, private-state filename exclusions,
no empty directories, special files, nested applications, group/other writes,
or case/Unicode collisions. Existing bounds apply: 100,000 entries, depth64,
512MiB per file and 2GiB total. Directory ownership/modes are checked as well.
This is a filename safety heuristic, **not a content secret scanner**. Inspect
all bytes separately; do not supply customer data, private identities, credentials,
installed state or signing material. Public dependency assets rejected by a
filename rule need review, not renaming or a safety bypass.

## Read-only plan

Substitute actual reviewed paths and a full immutable source pin. These
illustrative placeholders are not an executable installation handoff:

```sh
node scripts/offline/core-release/prepare-native-resources.mjs \
  --plan \
  --source /private/reviewed/clean-source \
  --expected-source <reviewed-full-40-hex-commit> \
  --input /private/reviewed/materialized-resources
```

Plan reads files and runs only the maintained read-only Git probes. It does not
write a stage, import/execute the supplied JavaScript, run the supplied Node,
contact a service or invoke a native compiler. Unsafe trees and invalid package
manifests are refused before output creation.

Diagnostics contain:

- Missing required, nonempty API/SDK/frontend/helper/runtime entry files.
- Helper/protocol bytes that differ from the pinned source.
- The existing minimum ARM64 Node header/executable-mode check when all entries
  exist. A header check is not Node provenance or proof the executable runs.
- A conservative walk of **declared** API production and optional dependencies,
  including nested/hoisted package manifests and transitive manifest edges.
  Missing optional packages remain distinguished from required declarations.

The package walk checks presence and matching manifest package names only.
Its `declaredPackagesNotMaterialized` list is **not a definitive list of
unresolved runtime imports**: esbuild may already bundle a declared package.
Conversely, an empty list proves neither complete runtime inputs nor an
executable application. It does not resolve import/require entry points,
conditional exports, semver, peer dependencies, dynamic imports, downloaded
data, native ABIs, linked libraries or macOS compatibility. It never loads
package entry points or trusts lifecycle scripts. Optional dependencies inherited
through an optional edge remain advisory. Graph processing is bounded to
20,000 queued edges; each manifest is capped at2MiB and2,000 declarations per
dependency field. Excessive or malformed graphs stop preparation.

## Fresh private staging

```sh
node scripts/offline/core-release/prepare-native-resources.mjs \
  --prepare \
  --source /private/reviewed/clean-source \
  --expected-source <reviewed-full-40-hex-commit> \
  --input /private/reviewed/materialized-resources \
  --output /private/reviewed/new-resource-stage
```

The output's existing parent must be owned, canonical and not group/other
writable. Output must be new and separate from the source/input and their
ancestors. Occupied destinations are refused without overwriting them.
The tool copies exact bytes with normalized0644/0755 delivery modes under a
0700 output root. The input remains unchanged. It checks each observed hash
before copy, compares full input/output inventories afterward, reruns diagnostics
and rechecks source integrity before completing.

The stage contains:

```text
resources/hub/...
resources/runtime/...
resource-preparation.json
resource-review-proposal.json
```

The report always retains `inputApproval=NOT_GRANTED`,
`dependencyClosure=NOT_QUALIFIED`, `compiledArtifactSourceBinding=NOT_ESTABLISHED`
and `releaseReady=false`. Missing entries or helper mismatches are preserved as
diagnostics, not silently repaired or waived. A completed copy says only
`RESOURCES_STAGED_FOR_REVIEW_NOT_APPROVED`. The proposal includes the exact
sorted file inventory and source pin, but uses
`gp.native-hub-resource-review-proposal.v1`, null version and empty system
requirements. **The native builder rejects it as an approval document**, even
with its correct locally computed SHA256.

If copying or postchecks fail, the tool preserves the partial new stage and a
stopped receipt when receipt writing remains possible. Do not reuse that stage.
Review it without modifying retained inputs; use a separately approved fresh
destination for another attempt. Observed-drift checks are not protection
against a malicious same-user process, an OS sandbox or crash/power-loss proof.

## Required next review

A reviewer must separately establish the actual source/build provenance of
compiled inputs, runtime import/dependency/data closure, target Node and native
library compatibility, macOS/system requirements, version and secret exclusions.
The operator must supply an independent approval basis and exact review hash
for the distinct `gp.native-hub-resource-review.v1` document described in
NATIVE_APP.md. Merely changing a proposal's schema or hashing it is not approval.

There is no automatic conversion, independent trust pin, signing, publication,
account enrollment, Keychain access, installer, schema migration, database
connection or service action here. The later native build, owner/browser
acceptance, Developer ID signing/notarization, core packaging and real Mac/Pi
acceptance remain separate gates. No production-ready flag is flipped.

## Tests

```sh
node --test scripts/offline/core-release/tests/*.test.mjs
```

Linux fixtures exercise real file copying and refusal paths with synthetic
Mach-O headers, package manifests and product outputs. They do not qualify an
actual Mac runtime bundle or create signed media. No GUI changed; direct
filesystem/CLI evidence is more relevant than a mocked native-app recording.
