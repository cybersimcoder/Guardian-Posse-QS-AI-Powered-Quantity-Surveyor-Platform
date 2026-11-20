# Core native Hub app — build source, not native acceptance

`build-native-app.mjs` adds an explicit Apple Silicon app construction step.
It compiles the pinned `native-app/GuardianPosseHub.swift` into a real AppKit
executable and assembles `mac/GuardianPosseHub.app` in a **new private output**.
It never invokes the legacy Electron installer/DMG/publisher.

This is an **existing-enrolled-Hub launcher**, not a replacement Hub supervisor,
first-time installer or offline account initializer. On first app launch it
shows a native address form. Only an explicit **Open enrolled Hub** click
invokes the separately bundled, unchanged maintained owner helper in `open`
mode. No automatic network or Keychain action occurs on app startup.

This build reference is not another installation SOP. The operator starting
point remains `docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md`,
with its ordered installation and configuration-management evidence checklist.

The helper proves the retained local owner identity against the existing API,
using the existing Keychain and pin protocol, then issues the one-use browser
handoff. The app does not receive or print the private key or capability URL.
Helper output and errors go to the null device; generic status distinguishes
refusal from handoff issuance, not verified browser login. HTTP root UI and
`/api` addresses need explicit ports and the same exact loopback hostname.
Remote URLs, credentials, queries, fragments and guest fallback are refused.

Only one helper runs at a time. Controls are disabled and quit/window-close
requests are refused while it is active; a 75-second timeout requests helper termination and keeps
retry disabled until it actually exits. This does not prove termination of
every descendant or revoke an already issued handoff. The maintained helper
also bounds its own API, Keychain and browser-open subprocess operations.

No server, installer, enrollment, password reset or new account is started.
If there is no existing enrolled Hub, stop and follow its independently
approved installation/recovery procedure. This app does not bootstrap one.
It does not adopt cloud records or grant rights across unrelated products.

**Check first-install prerequisites** is an optional read-only launcher action.
It checks metadata at the two conventional Hub roots in the user's home, the
Hub/tray LaunchAgent plist paths, the managed document custody location, five
expected runtime files and the frontend entry pages listed by the builder in
bundle metadata. Missing or invalid frontend metadata is reported as unknown,
not as successful inspection. The builder also records the reviewed resource
layout. The linked and isolated layouts require the compiled worker and runtime
license; the isolated layout also requires the Hub manifests and both lockfiles.
Missing or unknown layout metadata leaves those checks unverified. The preflight
does not read the inspected files or run any
helper. Linked or uninspectable paths remain unknown. A missing marker does not
rule out another root, user or live service. Bundled file presence proves
neither integrity nor dependency closure; PostgreSQL, Ollama/model bytes, proof
tooling, port ownership, enrollment and recovery remain unverified. The result
always says setup is not ready and never changes existing owner access.

## Exact prerequisites

- A clean, separate checkout at an independently reviewed **full source commit**.
  The maintained source inspector checks tracked bytes/modes, hidden index flags,
  full Git tree and clean status. It refuses the normal working Hub directory.
- Actual, already compiled API/SDK/all currently discovered frontends.
- An actual executable ARM64 Mac Node runtime and its complete reviewed closure.
  Node is **not downloaded, compiled, executed or resolved by this builder**.
- The unchanged maintained `mac-owner-access.mjs` and `macOwnerProtocol.cjs`
  bytes from that same pinned checkout. The builder checks their exact equality.
- A separate full resource-file inventory with an independently supplied hash,
  source pin, version and reviewed macOS system-library/runtime requirements.
- For `--build`, a non-root ARM64 Mac and approved Xcode command-line tools.
  Builds on Linux, Intel Macs or as root are refused before output creation.

These requirements are not fulfilled by the old source-only staging receipt.
The expected source must include this builder and launcher. Do not relabel an
older retained build, invent an approval or modify an existing working Hub.

## Resource inputs and review

Use [RESOURCE_PREPARATION.md](RESOURCE_PREPARATION.md) to inventory an already
materialized candidate and optionally copy it into a fresh private stage.
Its diagnostic report and proposal do not qualify dependency closure or grant
input approval; the proposal is deliberately incompatible with the review below.

```text
resources/
  runtime/bin/node
  hub/artifacts/api-server/dist/index.mjs
  hub/artifacts/<each current frontend>/dist/public/index.html
  hub/lib/nucleus-sdk/dist/index.js
  hub/scripts/offline/mac-owner-access.mjs
  hub/artifacts/api-server/src/lib/macOwnerProtocol.cjs
  ...the complete separately reviewed runtime closure...
```

Resources are data until a later approved native app execution. Input scanning
never imports or runs Node, API code, SDK, frontends or the owner helper.
By default links (including linked parents), nested apps, special files, empty directories,
case/Unicode collisions, foreign ownership, group/other writes and obvious
credential/installed-state paths are refused. This is a filename heuristic,
**not a content secret scanner or dependency-closure proof**. Operators must
review all bytes. An arbitrary pnpm symlink tree is not an acceptable resource
tree. The distinct reviewed-link path below admits only exact internal workspace
package links; never flatten arbitrary trees or drop dependencies to pass checks.

The separate review JSON has exactly these fields:

```json
{
  "schema": "gp.native-hub-resource-review.v1",
  "sourceCommit": "<independently reviewed full 40-hex commit>",
  "version": "1.0.0",
  "macOSRequirements": ["<reviewed macOS/system library/runtime requirements>"],
  "files": [
    {
      "path": "<relative file path, lexicographically sorted>",
      "size": 123,
      "sha256": "<exact 64-hex file hash>",
      "mode": 420
    }
  ]
}
```

Every file must be listed once, with no extra fields or omissions, and delivery
modes must be decimal420 (0644) or493 (0755). Read-only `inspectResources(input,
sourceCheckout)` returns this file list for review; it grants no approval.
The review must be outside the payload. A locally generated hash alone is not
an independent approval, build attestation, publisher identity or trust pin.
The source binding of compiled resource bytes remains an external declaration:
their presence/hashes do not prove which source or flags produced them.

Bounds are100,000 tree entries, depth64,512MiB per resource file,2GiB total,
32MiB review and240seconds per native tool command. Inputs must not change
concurrently. Checks detect observed drift, not a malicious same-user process;
this is not an OS sandbox or compiler/toolchain attestation.

## Separately reviewed mapped candidates

The source-only mapper/stager's proposal is still **not** an approval. A reviewer
can independently prepare a distinct `gp.native-hub-linked-resource-review.v1`
document with the same `sourceCommit`, `version`, `macOSRequirements` and sorted
`files` as above, plus `candidateInventorySha256` and sorted `links`. The external
review hash is still required. This is an external review declaration, not an
attestation of frozen installation, compilation, publisher identity or closure.

The `candidate` API option (`--candidate` when separately authorized) supplies the
unchanged external `candidate-inventory.json` emitted by `stage-mapped-bundle`.
Its exact bytes must match the review's candidate hash; source, every file and
every link must match actual resources and the separate review. Candidate schema,
non-approval flags and map hash are checked. It cannot approve itself, and merely
changing its schema does not supply the distinct resource review. Worker and
runtime LICENSE are required. The candidate and review must remain outside the
resource payload and any new output.

Each link has exactly `path`, `target`, `sha256`, `packageName` and
`targetManifestSha256`. Only canonical relative package-directory links beneath
`hub/**/node_modules/` are supported, with real owned workspace targets inside
`hub/` and outside every node_modules tree. Target manifest bytes/name must
match, be inventoried, and remain unchanged. Escapes, file/store links, cycles,
linked ancestors, arbitrary source aliases and unreviewed links are refused.
All normal file, ownership, privacy, architecture and source gates still apply.

Plan remains read-only. A separately approved build copies exact regular files,
recreates only the reviewed relative links, and rechecks input/output link and
file inventories plus review/candidate bytes. It does not execute resources.
The source-only integration fixture uses synthetic runtimes and mocked Apple
commands; no retained Mac candidate, native dependency graph, signing or target
startup was qualified. The old frozen-workspace native entry still refuses.
Future Mac execution requires its own reviewed source/tool closure and consent.

## Separately reviewed isolated-store resources

The source consumer also recognizes a **distinct**, externally hash-pinned
`gp.native-hub-isolated-resource-review.v1` review. It has exactly `schema`,
`sourceCommit`, `version`, `macOSRequirements`, `files`, `links` and
`rootLockSha256`. The root-lock hash must match both the clean pinned source's
`pnpm-lock.yaml` and the inventoried `hub/pnpm-lock.yaml`. This schema takes no
`candidate` option. It is a fresh full resource declaration, not a renamed
prototype, its receipt, or a grant inherited from PR123's store-copy approval.

Each link has the five fields described above plus `kind`, which is exactly
`WORKSPACE_PACKAGE` or `VIRTUAL_STORE_PACKAGE`. Workspace targets remain inside
the Hub and outside node_modules. Virtual-store targets must be real directories
at `hub/node_modules/.pnpm/<snapshot>/node_modules/<package>`; the package name,
manifest hash and semantic version must agree with the link and snapshot.
Peer-qualified snapshot suffixes are permitted but do not establish peer or
resolution correctness. Store-internal links cannot point back into workspace
packages. Linked ancestors, chains, cycles, arbitrary aliases, escapes and
hardlinked regular files are refused. All target manifests must be inventoried.

This lane additionally requires the API worker, runtime LICENSE, root package
and workspace manifests, and installed `.pnpm/lock.yaml`. These are presence and
exact-byte checks, not proof the installed lock matches the selected graph.
The existing file/privacy/architecture/limits/source/helper gates remain in
force, including forbidden private filenames and empty-directory refusal.
Consequently not every source-only prototype is an acceptable resource tree.
No content exception is automatically imported and no dependency is silently
dropped or flattened to pass. Review all retained content independently.

The same exact inventories are checked in the input and newly copied app after
the compiler returns. Reports retain `releaseReady=false` and do not claim
runtime compatibility, install provenance or authenticated human review.
Actual Mac build/launch needs separate approval. Synthetic tests preserve
package geometry across app assembly and separately reviewed core staging;
injected Apple tools and synthetic binaries are not native release media.
The old default and mapped-workspace review schemas still refuse store targets.

## Two modes; future Mac operations require separate approval

Implementation, CI and source review do not authorize running this on an owner's
Mac. Preserve all historical retained candidates and active services. Substitute
actual reviewed paths and pins, never the illustrative placeholders:

```sh
node scripts/offline/core-release/build-native-app.mjs \
  --plan \
  --source /private/reviewed/clean-source-checkout \
  --input /private/reviewed/resources \
  --review /private/reviewed/native-resource-review.json \
  --review-sha256 <independently-supplied-64-hex-review-hash> \
  --expected-source <reviewed-full-40-hex-source-commit>
```

Plan performs read-only Git/source/resource checks. It writes no output and
starts no native tool or payload. Git is used only to inspect the source;
there is no network fetch, push or repository modification.

```sh
node scripts/offline/core-release/build-native-app.mjs \
  --build \
  --source /private/reviewed/clean-source-checkout \
  --input /private/reviewed/resources \
  --review /private/reviewed/native-resource-review.json \
  --review-sha256 <independently-supplied-64-hex-review-hash> \
  --expected-source <reviewed-full-40-hex-source-commit> \
  --output /private/reviewed/new-native-app-stage
```

Build copies the reviewed resources, writes controlled bundle metadata, stages
the Git-bound Swift source and invokes `/usr/bin/xcrun --sdk macosx swiftc`
for `arm64-apple-macosx12.0`. It uses a private module cache and a minimal
tool environment, checks the ARM64 executable header and plutil lint, then
rechecks inputs, staged resources/source and source checkout. It does not run
the compiled app or its Node. Existing or overlapping output is refused.
Failure preserves the new output and a stopped receipt for investigation.

The result is **Developer-ID-unsigned and unexecuted**, not a signed native
release. The Apple linker may emit an automatic **ad-hoc** signature; that
is not Developer ID, notarization, identity consent or a distribution signature.
The builder calls no signing/Keychain/notary/stapler/installation/service tool.
It records `developerIdSigningPerformed=false`, `notarizationPerformed=false`,
`appExecuted=false`, `servicesChanged=false`, `installed=false`,
`published=false` and `releaseReady=false`.

`native-app-build-receipt.json` binds the launcher source hash, resource review
and resulting launcher hash, not an independent reproducible-build attestation.
The retained `build/` and receipt are **not package payload**. Do not publish
this stage or pass it wholesale to the core manifest signer.

## Later core packaging and acceptance

After separately approved app signing and actual native owner/browser/lifecycle
tests, assemble the exact reviewed Mac app and ARM64 Pi kit in a **different**
fresh input tree and follow [PACKAGING.md](PACKAGING.md). The complete combined
input review is separate from the resource-only review here. `prepare-packages`
still requires a valid deep strict app signature for native pkg creation;
this producer does not waive that gate. Package Developer ID signing,
notarization/stapling, independent Ed25519 manifest trust, Gatekeeper and real
Mac/Pi acceptance remain mandatory before any publication.

Source checks and a compiler accepting this file do not prove UI layout,
Keychain consent/refusal, owner/account preservation, browser redemption,
concurrency/timeout behavior, offline access, reboot or every product's rights.
All need explicit target qualification. The full offline backend/runtime
dependency closure and first-install procedure remain separate prerequisites.

## Automated evidence

```sh
node --test scripts/offline/core-release/tests/*.test.mjs
```

Linux fixtures exercise actual private file copying and source pin/review
refusals, with injected compiler commands and synthetic Mach-O output.
They never produce real native release media. A dedicated macOS Actions job
compiles the actual Swift source to ARM64 and checks architecture, **without
launching it, requesting identities or publishing binaries**. That result is
pending until the exact-head CI job passes. Native UI cannot be run in this
Linux sandbox; filesystem/command-boundary tests and a real compiler check are
more relevant than a mocked web recording pretending to be a Mac app.
