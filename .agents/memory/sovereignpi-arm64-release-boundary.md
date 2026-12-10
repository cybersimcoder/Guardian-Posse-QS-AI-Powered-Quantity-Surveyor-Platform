---
name: SovereignPi ARM64 release boundary
description: The supported-runtime rule for Raspberry Pi standalone bundles.
---

SovereignPi standalone archives contain an external production runtime and are only supported when the archive is staged on a matching ARM64 build host. An x64 artifact must be rejected before extraction or service startup, not advertised as a universal Pi installer.

**Why:** The shared build workspace is x64 while Raspberry Pi deployments are ARM64; allowing the archive to download or install would turn a native-runtime mismatch into a field failure.

**How to apply:** Keep the bundle metadata, authenticated download surface, and installer host checks aligned. A future ARM64 release pipeline must produce and validate the native archive before the Pi download is enabled.

Source-only fleet kits for already provisioned Pis are a separate packaging
case: they may be assembled on a non-ARM host, but must not be described as
bundled native-runtime media or a complete cold offline installation.

**Why:** The first core packaging work deliberately reuses the existing Pis'
approved Node/system prerequisites rather than copying a cloud-host runtime or
provisioning tools on working equipment. This preserves the existing runtime
and identity boundary without claiming clean-target readiness.

**How to apply:** Keep ARM64/Node checks at the target wrapper, disclose every
external prerequisite, and require actual installation/lifecycle evidence for
both existing roles. If a runtime binary is added later, the native ARM64
build/validation rule above applies again; source-only tests cannot qualify it.

Keep cold archive-construction latency separate from cached-download validation.
A passing warmed endpoint does not qualify the first download's response time.

**Why:** A real cold bundle build exceeded the unchanged 120-second smoke-request
budget even after its API and frontend provenance were current. The maintained
authenticated endpoint subsequently completed the archive, and the unchanged
check passed against that cache. This established cached delivery, not bounded
cold-start latency or ARM64 installation acceptance.

**How to apply:** State which delivery condition was tested. Do not weaken the
request deadline or treat cache warming as cold-build performance evidence;
retain separate exact-input, archive-integrity and target-architecture gates.