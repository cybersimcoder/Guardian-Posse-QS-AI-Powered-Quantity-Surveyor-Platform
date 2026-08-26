---
name: SpiderClaw first-boot governance gate
description: Ordering and readiness rules for the offline Pi installation path.
---

The first-boot path must authenticate and extract the local ARM64 bundle before it provisions
the database, because the verified bundle supplies the schema helper that initializes governed
event storage. It may write `READY` only after database access, metadata-only log readiness,
API health, and field status all succeed, with a local installation receipt bound to the bundle
hash and manifest.

**Why:** Systemd enabling a Node service does not mean its HTTP routes are ready. Checking
immediately creates a field-only startup race, while using bundle helpers before extraction
causes a guaranteed first-boot failure.

**How to apply:** Keep a bounded readiness retry for both direct and SD-card installation paths,
exercise the first-boot flow with a delayed-readiness fixture, and accept a tar archive's benign
`./` root member while rejecting absolute paths and `..` traversal. Manifest parsing must not
depend on JSON whitespace formatting.