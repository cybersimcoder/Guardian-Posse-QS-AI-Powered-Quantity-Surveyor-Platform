---
name: LSOA macOS release acceptance
description: Native LSOA release policy for signing, notarization, clean-Mac validation, and credential isolation.
---

Tagged LSOA macOS releases must fail rather than fall back to an unsigned
artifact when Apple signing or notarization credentials are incomplete. Unsigned
artifacts are permitted only for explicitly requested manual QA builds.

**Why:** An unsigned release can trigger Gatekeeper's unidentified-developer
warning. Treating it as a publishable release would contradict the release
promise and pressure users toward unsafe bypass steps.

**How to apply:** Keep Apple Developer material in masked CI secrets only; do
not place it in source, packaged artifacts, renderer data, or application
configuration. Publish the clean-Mac smoke script beside the ZIP and checksum
manifest. The acceptance check must require arm64, codesign verification,
Gatekeeper assessment, and a valid notarization ticket before launch.