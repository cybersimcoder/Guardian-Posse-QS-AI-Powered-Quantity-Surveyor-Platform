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