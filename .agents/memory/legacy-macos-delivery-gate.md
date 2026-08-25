---
name: Legacy macOS delivery gate
description: Distribution rules for the older Offline Edition macOS package and its Hub/USB update archives.
---

The legacy Offline Edition must not self-download or self-install application
updates. Its only in-app update action opens the fixed Guardian Posse GitHub
Releases page without carrying credentials. A customer DMG is arm64-only and
may be uploaded only after codesign verification, notarization, stapling,
Gatekeeper assessment, and the clean Apple Silicon acceptance script pass.

**Why:** The former delivery chain had an out-of-date Electron/tooling graph
and could publish an artifact before notarization. A self-updater also expands
the credential-forwarding and redirect trust boundary unnecessarily for an
offline product.

**How to apply:** Keep direct macOS package commands routed through the
controlled build script. Build with publishing disabled, validate the local
artifact, then upload that exact DMG. Hub and USB tarball updates must run
through the shared private-staging extractor; never restore direct `tar -x`
into a live install.