---
name: LSOA macOS release acceptance
description: Native LSOA release policy for signing, notarization, clean-Mac validation, and credential isolation.
---

Tagged LSOA macOS releases must fail rather than fall back to an unsigned
artifact when Apple signing or notarization credentials are incomplete. Unsigned
artifacts are permitted only for explicitly requested manual QA builds.

Local LSOA packaging must not depend on GitHub publish metadata. The release
workflow, not Electron Builder, owns uploading accepted packages. In
Electron Builder 26.15.3 a downloaded source folder without detectable Git
repository metadata can make a declared GitHub publisher resolve to null and
crash Mac ZIP packaging while computing the update channel, even with
`--publish never`.

**Why:** An unsigned release can trigger Gatekeeper's unidentified-developer
warning. Treating it as a publishable release would contradict the release
promise and pressure users toward unsafe bypass steps. A no-publish local
command is not by itself sufficient to prevent Builder from attempting
publisher-derived update metadata.

**How to apply:** Keep Apple Developer material in masked CI secrets only; do
not place it in source, packaged artifacts, renderer data, or application
configuration. Keep Builder publishing explicitly disabled for local LSOA
packages and let the separate tagged workflow attach release files. Publish
the clean-Mac smoke script beside the ZIP and checksum manifest. The
acceptance check must require arm64, codesign verification, Gatekeeper
assessment, and a valid notarization ticket before launch.

Never resolve a native-archive checksum mismatch by merely accepting the
archive's current digest. Verify the packaged application source against the
current compiled source before refreshing an unsigned QA inventory, and
preserve native framework symlinks when creating the archive. Source parity
requires nonempty expected build inputs, a real compiled entrypoint, and an
exact runtime file set; an empty traversal cannot prove freshness.

**Why:** A structurally valid ARM64 Mac ZIP contained older application logic
than the current compiled runtime. A replacement checksum alone would have
made stale code pass the delivered-byte gate; flattened symlinks also enlarged
the archive unnecessarily.

**How to apply:** Rebuild and inspect the app payload first, retain explicit
unsigned QA classification, and regenerate the full runtime inventory only
after the final builds. Source freshness and signed customer acceptance are
separate checks.

Allow validated relative framework links that resolve within the application;
do not impose a blanket no-symlink requirement on native release ZIPs.

**Why:** Electron's normal signed framework layout uses internal version links.
Rejecting every link blocks legitimate Apple Silicon releases rather than
providing a useful trust boundary.

**How to apply:** Validate archive and extracted link graphs, reject escaping,
cyclic, dangling, or link-ancestor writes, and retain the native Apple trust
checks. Treat application and launcher activation as one recoverable change;
retain their previous versions until final verification succeeds.

Node worker threads in a packaged native app must load a dependency-complete
real file rather than rely on Electron's main-process ASAR filesystem patch.
Unpacked worker payloads remain subject to exact source parity and runtime
fingerprinting.

**Why:** The spreadsheet parser adds an isolated worker to a previously
ASAR-contained application. Source-directory success alone cannot establish
packaged worker availability or module resolution.

**How to apply:** Verify the standalone worker with no neighboring node_modules,
compare its delivered bytes with the source build, and keep actual Electron/Mac
execution acceptance separate from that portable Node test.

Use the existing GitHub native-release workflow for the LSOA production handoff.
Manual signed builds are review/test artifacts, not production registry
admission or a reason to publish automatically.

**Why:** The user selected the GitHub native-release process, not a replacement
local Mac signing process. Its default branch can lag the workspace source.

**How to apply:** Verify live repository/workflow and exact reviewed source ref;
retain existing Apple authorities, stage separately from the default branch,
and obtain authorization before remote source staging or dispatch.

Match the native Mac CI pnpm generation to the source lockfile generator while
retaining frozen installation. Direct dependency specifiers must also agree
with exact root overrides and their locked importer specifiers.

**Why:** Both pnpm 9 in CI and pnpm 10 locally rejected a caret esbuild importer
specifier while the exact root override required the manifest's effective
specifier to be `0.28.2`. Changing the CI tool version alone did not solve it.

**How to apply:** Pin the verified workspace pnpm version in the Mac setup step;
align manifest/importer specifiers without changing the already approved resolved
version, then verify a frozen lockfile-only install. Existing node_modules and a
passing source build do not establish fresh-checkout installability. Never drop
`--frozen-lockfile` or weaken native acceptance to make a build pass.

The canonical registry's unsigned QA archive hash cannot be reused as the
expected digest of a newly signed/notarized Mac release.

**Why:** Native signing changes delivered bytes, and the tagged workflow still
requires exact registry-hash admission rather than an automatically self-issued
production approval.

**How to apply:** Register final signed bytes through the established release
authority before tagged publication; preserve the hash gate and keep Apple
acceptance separate from independent payload signatures.

Large native ZIPs may require numbered transport parts rather than a single
Library attachment. Never remove Electron runtime components merely to fit a
download-card limit.

**Why:** The asset registration service rejected the native Mac ZIP above its
observed 100 MiB limit on 2026-10-09.

**How to apply:** Preserve the canonical archive and its registry digest. Deliver
bounded transport parts, require exact ordered reconstruction, verify that the
reassembled bytes match the canonical hash, and label every part as transport
only—not an independently installable or production-accepted package.