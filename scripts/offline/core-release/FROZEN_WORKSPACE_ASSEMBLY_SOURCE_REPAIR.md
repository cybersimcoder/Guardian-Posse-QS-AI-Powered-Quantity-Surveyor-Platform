# Source-only frozen-workspace assembly adapter

**Implemented and source-tested; no native producer/CLI integration or execution
grant. A source-only exact-file mapping proposal is now available; qualified
customer projection, fresh content review and native acceptance remain blocked.
Preserve all retained builds and consumed attempts.**

The operator approved preparing this source-only assembly adapter. It does not
authorize another Mac preparation, installation, source promotion or signing.

## Implemented behavior

`frozen-workspace-assembly.mjs` provides a read-only inventory review and an
explicit, exclusive fresh-copy engine for already installed frozen workspaces.
The generic engine accepts externally pinned review bytes and separate copy
consent. These bind bytes, **not native authority or proof of frozen installation**.
The fixed `assembleReviewedMacWorkspace` entry always refuses, regardless of
caller-supplied approval labels. Direct CLI execution refuses too.

- Bind the root lock to a supplied SHA-256; require root package/workspace
  metadata and the installed modules lock. Compare the complete current
  file/directory/link inventory against an externally hash-bound review.
- Preserve the workspace layout, files/assets/licenses, empty directories and
  normalized 0644/0755 file modes. Do not flatten workspace packages into an
  unrelated node_modules layout.
- Admit only canonical relative workspace-package **directory** links beneath
  node_modules. Targets must remain in real workspace directories outside every
  node_modules tree; target package names and manifest hashes must match and
  appear in the inventory. Reject escapes, cycles, missing targets, linked
  ancestors, store/file links, wrong names and changed link text.
- Retain both root and modules lock bytes. Exclude only pnpm's
  `.modules.yaml` and `.pnpm-workspace-state-v1.json` files beneath node_modules,
  with their full input metadata recorded in the transformation. The real-pnpm
  fixture exposed host-absolute paths in these installer caches. Do not rewrite
  them or drop dependency lockfiles to bypass path checks.
- Keep strict private-name/private-key-marker and supported credential-metadata
  refusals. There are **no content exceptions** and the previous version-bound
  15-file proposal is not accepted here. This is not a universal secret detector.
- Bound scans to 100,000 entries, 512 MiB per ordinary file, 2 GiB total content
  reads (including repeated link-manifest reads), 2 MiB per link manifest and
  32 MiB per externally pinned review. Preserve case/NFC collision guards and
  reject embedded absolute input-root paths in delivered payloads.
- Claim a new private output exclusively, never resume or overwrite it.
  Recheck inputs, inventory bytes and copied output after assembly. Write an
  exclusive transformation binding the input/output inventories, retained links,
  metadata omissions and unchanged root lock. Guard the live receipt against
  replacement/hardlink overwrites. Any failure retains output and a bounded,
  sanitized stopped receipt when that receipt remains writable.

No manager, package code, application, service, key, signing or network operation
is performed by the assembly engine. The source integration fixture separately
uses the approved local synthetic-registry test to generate its disposable input.

## Verification

```sh
node --test scripts/offline/core-release/tests/frozen-workspace-assembly.test.mjs \
  scripts/offline/core-release/tests/locked-workspace-plan.test.mjs
```

**23 focused tests passed, none skipped**: 17 assembly tests and six plan/pipeline
tests. The extended real-pnpm 10.26.1 fixture reproduces legacy version drift,
performs a normal frozen install, and then assembles that actual workspace with
real internal package links and the locked dependency still at 1.0.0. No payload
code executes. Source fixtures cover mode/asset/lock preservation, changed inputs
and output, unsafe links, privacy refusals, inventory drift, occupied outputs,
read bounds and receipt hardlink replacement. This is source evidence, not a
claim that every project workflow or a native acceptance gate passed.

## Remaining production gates

1. A separately reviewed native wrapper must compose the existing exact source,
   retained build, compiled-mode policy, private Node, pnpm qualification,
   single-use approval, process-group cancellation and receipt gates. The generic
   inventory cannot self-grant any of these. Existing 13 procedures stay unchanged.
2. Qualify the Hub resource projection and entrypoint map. The adapter copies its
   entire reviewed input. The separate read-only mapper below binds an explicit
   selection, but neither component determines or approves runtime closure.
   Do not ship an unreviewed full repository or treat a hoisted filter as minimal closure.
3. Generate and independently review the correct-version content inventory.
   Known marker matches still fail; old vendor-file hashes/fixture omissions
   cannot authorize different correctly locked package versions.
4. Verify full selected dependency/import/data/native ABI closure and actual
   relocation/startup on the target. Internal-link byte equality is not runtime
   qualification. These source tests do not prove installed enforcement.
5. Keep `DEPLOYMENT_LOCK_BINDING_REVIEW_REQUIRED`, the inactive content proposal,
   working Hub and all consumed attempts unchanged. No new Mac command is supplied.

Implementation, regressions, the installer-cache finding and unresolved gates
are retained in `FINAL_PR_REPAIR_REGISTER.md`. The adapter's original source-only
work did not open or push a PR; subsequent protected source reviews do not grant
native authority.

## Source-only exact runtime mapper

`map-frozen-runtime.mjs` accepts only `--plan`. It reads a clean commit-pinned
source, a separate frozen workspace, a separate runtime and three externally
SHA-256-pinned JSON documents. It writes no files and executes no payload,
package manager or native tool. Its Git commands inspect source only.

- The workspace review must exactly equal the complete fresh
  `reviewFrozenWorkspace` result, including links, directories and installer
  metadata omissions. The root lock must also match the pinned source bytes.
- The runtime review has exactly `schema` =
  `gp.source-only.runtime-input-inventory.v1` and `files` equal to the safe
  regular-file inventory. This is a byte inventory, not publisher trust.
- The selection has exactly `schema` =
  `gp.source-only.frozen-runtime-selection.v1`, `sourceCommit`,
  `workspaceFiles`, `workspaceLinks` and `runtimeFiles`. Each list contains exact
  relative paths, not globs, directory shortcuts, absolute paths or approvals.
  Selection is explicit data review, **not execution or resource approval**.
- All selected workspace paths map unchanged beneath `hub/`; selected runtime
  paths map unchanged beneath `runtime/`. Hashes, sizes and modes bind the input
  and destination of every regular file. Package links retain their original
  relative text and must have their reviewed target package manifest selected.
- Require nonempty API index/worker, SDK index, every frontend index discovered
  from pinned source, owner/protocol helpers, root lock/package/workspace
  metadata and API/SDK package manifests. Require every inventoried file in the
  compiled API, SDK and frontend trees, plus every dependency file and package
  link throughout node_modules. No automatic pruning or silent asset omission.
  Source-tracked selected files must match their pinned Git bytes and modes.
- Require `runtime/bin/node` and `runtime/LICENSE`. Node's executable mode and
  thin ARM64 Mach-O executable header are structural checks only. A synthetic
  32-byte header fixture passes that check without being a runnable Node binary;
  this is deliberately not provenance, signature, notarization or ABI evidence.
- Recheck workspace/runtime inventories, review bytes and pinned source after
  mapping. Refuse unknown paths, changed inventories, unsafe links, private
  delivery names, case/NFC collisions, bad pins and bounded scan/map overflows.
  No content exceptions, linked-ancestor exceptions or new credentials are added.

The returned schema is `gp.source-only.frozen-runtime-map.v1`, deliberately
**not** the native assembler's dependency-file-map schema. Default native
resource and package inspection still reject links; the fixed frozen-workspace
native entry still refuses. The opt-in resource and core-package review schemas
in NATIVE_APP.md/PACKAGING.md now support exact reviewed package links in source
tests. Neither schema accepts this mapping proposal as approval. Native wrapper,
runtime closure and target execution remain unqualified; do not flatten links.

This mapper does not derive a package import graph, resolve exports/peers,
select native/data assets, prove compilation or frozen installation, or infer
the SDK's runtime consumers. Explicit selection of a file does not prove it is
needed or sufficient. Unselected file counts are reported. Every readiness,
approval and activation flag remains false or `NOT_GRANTED`.

The strict workspace scanner also refuses non-package source aliases, even if
they are unselected. The repository's `artifacts/guardian-qs/public/kojie-tools`
source alias is not a node_modules package link. A complete raw workspace with
that alias cannot be admitted unchanged. The mapper does not remove or flatten
it; the separately scoped source-only projection below handles one exact
transformation without changing the ordinary scanner's acceptance contract.

Source-runner verification:

```sh
node --test scripts/offline/core-release/tests/frozen-runtime-map.test.mjs
```

Fifteen focused tests pass without skips, using disposable synthetic sources,
runtime bytes and inventories. They exercise exact mapping, all frontend
discovery, required entries, assets/dependency completeness, relative links,
unreviewed inputs, pins, privacy, architecture headers, post-scan drift and CLI
refusals. They do not qualify the real Mac, installed graph or customer release.

## Source-only public-alias projection

`project-source-alias.mjs` provides `planSourceAliasProjection` (read-only) and
`projectSourceAlias` (explicit-consent, fresh private source-fixture output).
Direct CLI execution refuses; no native handoff or producer is enabled.

The separate `reviewSourceAliasProjectionInput` inventory entry recognizes only
`artifacts/guardian-qs/public/kojie-tools` with the exact relative target
`../../kojie-tools/public`. It records that omission explicitly in a distinct
`gp.source-only.alias-projection-input.v1` schema. It rejects a missing link,
directory replacement, changed target, linked target ancestry or any other
non-package link. Ordinary `reviewFrozenWorkspace` still has no exclusion
option and rejects the raw input. The generic assembler rejects this new input
schema. Existing native entries and resource-link guards remain enforced.

Before any output, the projector requires a clean externally pinned source,
separate input/record roots, an externally hash-pinned exact projection-input
review and an externally hash-pinned retained build receipt. The receipt must
declare matching source, completed-but-not-accepted ARM64 Mac builds, disabled
hooks and unchanged original source. Its hash-bound complete artifact inventory
must have unique safe rows whose bytes are present in the input. These are
**operator-pinned declarations and bytes, not independent build attestation**.

The public target's complete tracked regular-file set must exactly match both
the input target directory and the built Guardian QS `dist/public/kojie-tools`
tree. Each asset's size, SHA-256 and normalized 0644 mode must match pinned
source; built bytes must also appear in the retained artifact inventory. Missing,
extra, changed or linked assets refuse. No fixed count of 89 is hardcoded:
89 was the reviewed baseline's asset count, and a disposable installed-Vite
public-copy fixture matched all 89 byte-for-byte. That fixture was not a full
customer build.

Projection needs separate `EXPLICIT_FRESH_SOURCE_ALIAS_PROJECTION` consent.
It claims a new private output exclusively and copies regular input files,
directories and reviewed workspace-package links without executing them.
Only the exact source alias and the already documented two installer-cache
metadata classes are omitted. The source, original frozen input, alias, lock
and build records remain untouched. No arbitrary omission list, link following,
flattening, content exception, manager action or fallback is accepted.

After copying, recheck original inputs, source and record pins, then run the
**ordinary unmodified acceptance rules** on the projected workspace. Compare
its complete review against the expected transformation. The output contains
`workspace-review.json`, `alias-transformation.json` and a guarded
`projection-receipt.json`, binding source/input/build/artifact/output hashes,
matched assets, the exact omitted alias, excluded installer metadata and retained
package links. This review composes with the unchanged PR90 mapper.
Failures retain stopped output; occupied paths/records are not overwritten.
Receipt replacement or hardlink attempts cannot redirect writes to input files.
`copyAttempted` and `copyCompleted` distinguish copy activity from verification.
This assumes an idle trusted host; it is not an OS sandbox or crash/power-loss
recovery protocol and does not defeat a malicious same-user process.

Source-only verification:

```sh
node --test scripts/offline/core-release/tests/source-alias-projection.test.mjs
```

Fifteen focused synthetic tests pass without skips, covering plans, exact copying,
ordinary scanner/assembler refusal, altered/missing/lookalike aliases, missing/
changed/extra assets, record/source/hash bindings, unexpected links/private
content, separate consent, output containment, drift, occupied records, receipt
hardlinks, mapper composition and CLI refusal.

No actual retained Mac build or installed Hub was projected in this work.
The new helper is not wired into a native producer. Existing private-content
matches still fail, and full selected import/export/peer/data/native ABI
qualification is still missing. All approval and release flags remain
`NOT_GRANTED` or false. A successful source-fixture projection is not permission
to replay a consumed procedure, access keys, sign, notarize, install or publish.

## Source-only mapped-bundle staging

`stage-mapped-bundle.mjs` bridges the mapper's explicit `files` and package
`links` to a new private candidate. It does not change the native file-only
assembler, resource inspector or production producer. This separate data-only
entry is necessary because silently flattening package links or relabeling the
map as a native approval would discard reviewed layout and authority boundaries.

The library function `stageMappedBundle` accepts the mapper's ten input
properties (without `mode`), an external `mapFile` and `mapSha256`, a canonical
absolute fresh `output`, and `executionConsent` equal to exported
`STAGING_CONSENT` (`EXPLICIT_FRESH_SOURCE_ONLY_MAPPED_BUNDLE`). The pinned map
must exactly equal a fresh `mapFrozenRuntime` result from those same inputs.
A caller-supplied map alone, even with a matching checksum, is insufficient.
Unknown options, including approval or execution flags, refuse. Direct CLI
execution refuses; this is not a new Mac operator command.

The helper exclusively creates an owned mode-0700 output, copies only mapped
regular files to unchanged `resources/hub/` and `resources/runtime/` geometry
with normalized 0644/0755 modes, then recreates only reviewed relative package
links. Original source, workspace, runtime and externally pinned review/map
inputs are reverified. A bounded, no-follow delivered-tree check requires exact
files, directories, link text, target package name and manifest hash. Missing,
extra, changed or shared-hardlink files, altered modes/links, unexpected sidecars
and replaced private output roots fail. No unselected source, installer-cache
metadata, package manager or application code is executed or copied implicitly.

The output contains `candidate-inventory.json` with the distinct
`gp.source-only.mapped-bundle-candidate.v1` schema and a guarded
`staging-receipt.json`. The receipt binds source and all input-review/map hashes,
counts completed copies, and hashes the reread candidate inventory. Only final
input and delivered-byte verification produces
`MAPPED_BUNDLE_STAGED_VERIFIED_NOT_QUALIFIED`. Failure retains partial output and
a stopped receipt where it can safely write one. Receipt replacement, hardlink,
short-write or flush errors never return verified success. Occupied destinations
are never resumed, replaced or removed.

The synthetic suites exercise the complete exact-alias projection → mapper →
staging chain, repeat staging into two fresh destinations with identical
inventory bytes/receipts, and inject input/output/record/copy failures. These
are source-runner observations, not repeatability evidence for a native
application, runtime dependency graph, OS filesystem failure or physical Mac.

```sh
node --test scripts/offline/core-release/tests/frozen-runtime-map.test.mjs scripts/offline/core-release/tests/source-alias-projection.test.mjs
```

The default native resource inspector still rejects these links and the native
workspace entry still refuses. The separately reviewed candidate/resource and
core-package paths described in NATIVE_APP.md/PACKAGING.md now preserve exact
internal package geometry through source-tested construction. They require
distinct externally pinned reviews; no proposal is automatically promoted.
`inputApproval` remains `NOT_GRANTED` in the source-only candidate; graph,
build/install binding, native integration, execution, signing, installation,
publication and release-ready flags stay false. Full import/export/peer/data/
native ABI qualification, independent content/resource approval, runtime trust,
Mac signing/notarization and installed/reboot/customer acceptance remain open.
This assumes an idle trusted host, not an OS sandbox, hostile same-user defense,
atomic power-loss recovery or permission to operate on a retained Mac input.
WI-SIGN-40 remains the sole operator starting point.
