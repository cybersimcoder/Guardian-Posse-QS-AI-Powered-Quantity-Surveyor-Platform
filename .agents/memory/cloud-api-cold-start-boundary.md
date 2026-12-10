---
name: Packaged cloud API qualification
description: Isolated cold starts, network-namespace quirks, and delivered metadata versus canonical source authority
---

Qualify cloud API boot using delivered bytes outside the workspace, with an explicit disposable-database identity, a DDL-restricted runtime role, synthetic accounts, a clean environment, and no external route. A workspace server or open health port is not evidence that a portable archive loads its application graph.

**Why:** A complete successful build and archive checks did not expose a workspace-only manifest lookup, import-time DDL, or automatic demo seeding.

**How to apply:** Check real authenticated routes, rejection paths, identities after restart, and schema/known-seed stability. Treat fixture success separately from publisher signing, target secrets/schema admission, and live Google acceptance.

Namespace checks must use kernel socket interfaces rather than inherited sysfs mounts. A fresh namespace can contain down `sit0`, return an empty route file, and disable IPv6 entirely. Reading a parent process's namespace symlink may be forbidden after entering a user namespace.

**Why:** All these cases occurred in the Replit Linux environment and initially blocked the qualification harness before API execution.

**How to apply:** Open the parent's read-only network-namespace descriptor before unsharing, compare inode identity inside, then close it before executing application code. Reject up non-loopback interfaces and route entries; independently require external IPv4/IPv6 attempts to be unavailable. Only IPv6's unsupported-family error is an acceptable substitute for its no-route result. Never fall back to the host namespace.

Packaged manifest metadata does not authorize canonical native-source delivery. Preserve approved source custody and existing native Hub behavior when adding portable metadata.

**Why:** A standalone cloud archive needs manifest metadata to boot, but that does not make its delivered snapshot an approved source repository.

**How to apply:** Retain canonical-root and exact-file verification on native delivery independently of read-only metadata loading.

An integrity inventory must not hash an embedded snapshot that contains its own digest. Bind those delivery snapshots with the outer publisher-signed archive instead.

**Why:** Adding portable manifest snapshots created a self-reference and broke otherwise valid native artifact-hash verification.

**How to apply:** Keep the exact self-referential snapshots out of their inner inventory, without excluding unrelated runtime files or weakening the outer archive verification.
