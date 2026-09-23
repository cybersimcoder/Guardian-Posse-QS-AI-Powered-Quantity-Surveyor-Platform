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