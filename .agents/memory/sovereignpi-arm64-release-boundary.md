---
name: SovereignPi ARM64 release boundary
description: The supported-runtime rule for Raspberry Pi standalone bundles.
---

SovereignPi standalone archives contain an external production runtime and are only supported when the archive is staged on a matching ARM64 build host. An x64 artifact must be rejected before extraction or service startup, not advertised as a universal Pi installer.

**Why:** The shared build workspace is x64 while Raspberry Pi deployments are ARM64; allowing the archive to download or install would turn a native-runtime mismatch into a field failure.

**How to apply:** Keep the bundle metadata, authenticated download surface, and installer host checks aligned. A future ARM64 release pipeline must produce and validate the native archive before the Pi download is enabled.